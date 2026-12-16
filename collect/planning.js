// Houdt geplande challenges en een eigen Google-agenda gelijk, in beide richtingen. Atlas vraagt alleen
// toegang tot agenda's die het zelf maakt. Je andere afspraken kan het dus niet wijzigen.
import {createHash} from 'node:crypto';
import {bearer,ensure,read,save,settings} from './settings.js';
import {dateOf,shift} from './providers.js';
import {local,planTime} from '../base.js';

const root='https://www.googleapis.com/calendar/v3/calendars';
const timeZone='Europe/Amsterdam';
const hash=text=>createHash('sha256').update(text).digest('hex');
// Vaste id per challenge en dag, zodat een herhaalde poging nooit een dubbele afspraak geeft.
export const eventId=(day,routine,n=0)=>'atlas'+hash(day+'|'+routine+(n?'|'+n:'')).slice(0,40);

export function event({day,at,label,minutes,xp,skill,task='',note='',travel=0}){
  const stamp=n=>({dateTime:shift(day,Math.floor(n/1440))+'T'+[n/60%24,n%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':')+':00',timeZone});
  const from=at&&at.split(':').reduce((h,m)=>Number(h)*60+Number(m));
  const leave=at&&travel?'Vertrek om '+stamp(Math.max(0,from-travel)).dateTime.slice(11,16).replace(':','.')+' ('+travel+' min reizen).\n\n':'';
  return {summary:note?label+' · '+note:label,status:'confirmed',
    description:leave+(note||task?(note||task)+'\n\n':'')+'Goed voor '+xp+' XP '+skill+'. Ingepland met Atlas Seasons. Verschuif je deze afspraak hier, dan schuift hij in Atlas mee.',
    // Zonder tijd wordt het een hele dag die je beschikbaarheid niet blokkeert.
    ...(at?{start:stamp(from),end:stamp(from+minutes),transparency:'opaque'}:{start:{date:day},end:{date:shift(day,1)},transparency:'transparent'})};
}

// Wat er vanaf vandaag in Google hoort te staan, vergeleken met wat er al is verstuurd.
export function outbox(db,list,{move,drop}){
  db.exec('CREATE TABLE IF NOT EXISTS exported(day TEXT,routine TEXT,hash TEXT NOT NULL,event TEXT,PRIMARY KEY(day,routine)) WITHOUT ROWID;');
  if(!db.prepare('PRAGMA table_info(exported)').all().some(c=>c.name==='event'))db.exec('ALTER TABLE exported ADD COLUMN event TEXT');
  const idOf=row=>row.event??eventId(row.day,row.routine);
  const put=(day,routine,print,id)=>db.prepare('INSERT OR REPLACE INTO exported(day,routine,hash,event) VALUES(?,?,?,?)').run(day,routine,print,id);
  const remove=(day,routine)=>db.prepare('DELETE FROM exported WHERE day=? AND routine=?').run(day,routine);
  const body=(day,r,reason,note)=>event({day,at:planTime(reason),note:note??'',...r});
  const choice=db.prepare('SELECT action,reason,(SELECT note FROM moments m WHERE m.day=latest.day AND m.routine=latest.routine) AS note FROM latest WHERE day=? AND routine=?');
  function jobs(today){
    const known=new Map(db.prepare('SELECT * FROM exported WHERE day>=?').all(today).map(x=>[x.day+'|'+x.routine,x]));
    const routines=new Map(list(true).map(r=>[r.id,r])),out=[],taken=new Set([...known.values()].map(idOf));
    // Een afspraak die je verschoof houdt zijn id. Dat id is dan bezet voor de oude dag.
    const fresh=(day,routine)=>{for(let n=0;;n++){const id=eventId(day,routine,n);if(!taken.has(id)){taken.add(id);return id;}}};
    for(const {day,routine} of db.prepare('SELECT day,routine FROM latest WHERE day>=? ORDER BY day,seq').all(today)){
      const {action,reason,note}=choice.get(day,routine);
      const key=day+'|'+routine,r=routines.get(routine),old=known.get(key);
      if(action==='done'){known.delete(key);continue;} // Wat je gedaan hebt, blijft in je agenda staan.
      if(action!=='accept'||!r||r.archived)continue;
      known.delete(key);
      const next=body(day,r,reason,note),print=hash(JSON.stringify(next));
      if(old?.hash!==print)out.push({day,routine,id:old?idOf(old):fresh(day,routine),body:next,hash:print,known:!!old});
    }
    for(const row of known.values())out.push({day:row.day,routine:row.routine,id:idOf(row),body:null,known:true});
    return out;
  }
  // Neemt over wat je in Google hebt verschoven of verwijderd. Koos je in Atlas net iets anders, dan wint Atlas.
  function take(events,today){
    const rows=new Map(db.prepare('SELECT * FROM exported WHERE day>=?').all(today).map(x=>[idOf(x),x]));
    const waiting=new Set(jobs(today).map(j=>j.day+'|'+j.routine));
    let changed=0;
    for(const e of events){
      const row=rows.get(e.id);
      if(!row||waiting.has(row.day+'|'+row.routine))continue;
      const {day,routine}=row,now=choice.get(day,routine);
      if(now?.action!=='accept')continue; // Wat je gedaan hebt, verandert niet meer.
      if(e.status==='cancelled'){drop(day,routine);remove(day,routine);changed++;continue;}
      const start=e.start?.dateTime,at=planTime(now.reason);
      const [to,time]=start?/(Z|[+-]\d\d:\d\d)$/.test(start)?local(new Date(start)):[start.slice(0,10),start.slice(11,16)]:[e.start?.date,null];
      if(!to||to===day&&time===at)continue;
      try{
        move({date:day,to,at:time,routine});
        const after=choice.get(to,routine);
        remove(day,routine);
        put(to,routine,hash(JSON.stringify(body(to,list(true).find(r=>r.id===routine),after.reason,after.note))),e.id);
        changed++;
      }catch(err){
        if(!err.status)throw err;
        put(day,routine,'',e.id); // Dat kan niet, bijvoorbeeld naar gisteren. Atlas zet de afspraak terug.
      }
    }
    return changed;
  }
  return {jobs,take,
    sent({day,routine,body,hash,id}){if(body)put(day,routine,hash,id);else remove(day,routine);},
    forget(today){db.prepare('DELETE FROM exported WHERE day>=?').run(today);}};
}

async function call(method,path,token,body){
  const r=await fetch(root+path,{method,headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000),redirect:'error'});
  return {status:r.status,ok:r.ok,data:r.ok&&r.status!==204?await r.json():null};
}
const must=r=>{ensure(r.ok,'HTTP '+r.status);return r;};

export function planner(box,{name='Atlas Seasons',config=settings,every=110000}={}){
  let running=null,timer=null,failures=0,next=0,pulled=0,error=null,success=null;
  const active=()=>{try{const c=config();return c.calendar.enabled&&c.calendar.write===true?c:null;}catch{return null;}};
  // Vraagt alleen op wat er sinds de vorige keer in de Atlas-agenda is veranderd.
  async function pull(token,today){
    const {calendar,sync:since}=read('planning');
    let sync=since,page,items=[];
    for(let i=0;i<40;i++){
      const q=new URLSearchParams({maxResults:'250',showDeleted:'true',timeZone,fields:'nextPageToken,nextSyncToken,items(id,status,start)'});
      if(sync)q.set('syncToken',sync);
      if(page)q.set('pageToken',page);
      const r=await call('GET','/'+encodeURIComponent(calendar)+'/events?'+q,token);
      if(r.status===410&&sync){sync=page=undefined;items=[];continue;} // Te lang geleden: alles opnieuw.
      if(r.status===404)return; // De agenda is weg. Bij de volgende wijziging maakt Atlas hem opnieuw.
      items.push(...must(r).data.items??[]);
      page=r.data.nextPageToken;
      if(page)continue;
      box.take(items,today);
      if(r.data.nextSyncToken!==since)save('planning',{calendar,sync:r.data.nextSyncToken});
      return;
    }
    throw Error('pagination');
  }
  async function push(c){
    const today=dateOf(Date.now());
    // Verdwijnt de Atlas-agenda in Google, dan maakt Atlas hem één keer opnieuw.
    for(let round=0;round<3;round++){
      let calendar=read('planning')?.calendar;
      let jobs=box.jobs(today);
      const due=Date.now()-pulled>=every;
      if(calendar&&!jobs.length&&!error&&!due)return;
      const token=await bearer('google',c);
      // Eerst ophalen, dan versturen. Zo gaat een verschuiving in Google niet verloren.
      if(calendar&&(due||jobs.length)){await pull(token,today);pulled=Date.now();jobs=box.jobs(today);}
      if(!calendar){
        calendar=must(await call('POST','',token,{summary:name,timeZone,description:'Geplande challenges uit Atlas Seasons. Verschuif je er hier een, dan schuift hij in Atlas mee.'})).data.id;
        ensure(typeof calendar==='string'&&calendar,'format');
        save('planning',{calendar});
        box.forget(today);
        continue;
      }
      const events='/'+encodeURIComponent(calendar)+'/events';
      let gone=false;
      for(const job of jobs){
        const own=events+'/'+job.id;
        if(!job.body){
          const r=await call('DELETE',own,token);
          if(![404,410].includes(r.status))must(r);
        }else{
          let r=job.known?await call('PUT',own,token,job.body):await call('POST',events,token,{id:job.id,...job.body});
          if(job.known&&[404,410].includes(r.status))r=await call('POST',events,token,{id:job.id,...job.body});
          // 409: deze afspraak bestond al, bijvoorbeeld na een onderbroken poging of nadat je hem verwijderde.
          else if(!job.known&&r.status===409)r=await call('PUT',own,token,job.body);
          if(r.status===404){gone=true;break;}
          must(r);
        }
        box.sent(job);
      }
      if(!gone)return;
      save('planning',{});
    }
    if(box.jobs(today).length)throw Error('calendar');
  }
  // Eén ronde tegelijk. Na een fout wacht de minuuttik steeds langer, jouw eigen acties niet.
  async function sync(now=false){
    const c=active();
    if(!c||running||(!now&&Date.now()<next))return running;
    running=(async()=>{
      try{await push(c);error=null;failures=0;next=0;success=new Date().toISOString();}
      catch(e){
        error=/^(HTTP (400|401|403)|consent|config)$/.test(e.message)?'consent':'offline';
        next=Date.now()+Math.min(360,5*2**failures++)*60000;
      }
    })();
    try{await running;}finally{running=null;}
  }
  return {sync,
    soon(){clearTimeout(timer);timer=setTimeout(async()=>{await running;await sync(true);},800);timer.unref();},
    status:()=>({enabled:!!active(),error:active()?error:null,success})};
}
