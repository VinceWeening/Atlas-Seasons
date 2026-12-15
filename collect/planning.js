// Zet geplande challenges in een eigen Google-agenda. Atlas vraagt alleen toegang tot agenda's
// die het zelf maakt. Je andere afspraken kan het dus niet wijzigen.
import {createHash} from 'node:crypto';
import {bearer,ensure,read,save,settings} from './settings.js';
import {dateOf,shift} from './providers.js';
import {planTime} from '../base.js';

const root='https://www.googleapis.com/calendar/v3/calendars';
const timeZone='Europe/Amsterdam';
const hash=text=>createHash('sha256').update(text).digest('hex');
// Vaste id per challenge en dag, zodat een herhaalde poging nooit een dubbele afspraak geeft.
export const eventId=(day,routine)=>'atlas'+hash(day+'|'+routine).slice(0,40);

export function event({day,at,label,minutes,xp,skill}){
  const stamp=n=>({dateTime:shift(day,Math.floor(n/1440))+'T'+[n/60%24,n%60].map(x=>String(Math.floor(x)).padStart(2,'0')).join(':')+':00',timeZone});
  const from=at&&at.split(':').reduce((h,m)=>Number(h)*60+Number(m));
  return {summary:label,description:'Ingepland met Atlas Seasons. Goed voor '+xp+' XP '+skill+'.',status:'confirmed',
    // Zonder tijd wordt het een hele dag die je beschikbaarheid niet blokkeert.
    ...(at?{start:stamp(from),end:stamp(from+minutes),transparency:'opaque'}:{start:{date:day},end:{date:shift(day,1)},transparency:'transparent'})};
}

// Wat er vanaf vandaag in Google hoort te staan, vergeleken met wat er al is verstuurd.
export function outbox(db,list){
  db.exec('CREATE TABLE IF NOT EXISTS exported(day TEXT,routine TEXT,hash TEXT NOT NULL,PRIMARY KEY(day,routine)) WITHOUT ROWID;');
  function jobs(today){
    const known=new Map(db.prepare('SELECT * FROM exported WHERE day>=?').all(today).map(x=>[x.day+'|'+x.routine,x]));
    const routines=new Map(list(true).map(r=>[r.id,r])),out=[];
    for(const {day,routine,action,reason} of db.prepare('SELECT day,routine,action,reason FROM latest WHERE day>=? ORDER BY day,seq').all(today)){
      const key=day+'|'+routine,r=routines.get(routine),old=known.get(key);
      if(action==='done'){known.delete(key);continue;} // Wat je gedaan hebt, blijft in je agenda staan.
      if(action!=='accept'||!r||r.archived)continue;
      known.delete(key);
      const body=event({day,at:planTime(reason),label:r.label,minutes:r.minutes,xp:r.xp,skill:r.skill}),print=hash(JSON.stringify(body));
      if(old?.hash!==print)out.push({day,routine,id:eventId(day,routine),body,hash:print,known:!!old});
    }
    for(const {day,routine} of known.values())out.push({day,routine,id:eventId(day,routine),body:null,known:true});
    return out;
  }
  return {jobs,
    sent({day,routine,body,hash}){
      if(body)db.prepare('INSERT OR REPLACE INTO exported VALUES(?,?,?)').run(day,routine,hash);
      else db.prepare('DELETE FROM exported WHERE day=? AND routine=?').run(day,routine);
    },
    forget(today){db.prepare('DELETE FROM exported WHERE day>=?').run(today);}};
}

async function call(method,path,token,body){
  const r=await fetch(root+path,{method,headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000),redirect:'error'});
  return {status:r.status,ok:r.ok,data:r.ok&&r.status!==204?await r.json():null};
}
const must=r=>{ensure(r.ok,'HTTP '+r.status);return r;};

export function planner(box,{name='Atlas Seasons',config=settings}={}){
  let running=null,timer=null,failures=0,next=0,error=null,success=null;
  const active=()=>{try{const c=config();return c.calendar.enabled&&c.calendar.write===true?c:null;}catch{return null;}};
  async function push(c){
    const today=dateOf(Date.now());
    // Verdwijnt de Atlas-agenda in Google, dan maakt Atlas hem één keer opnieuw.
    for(let round=0;round<3;round++){
      let calendar=read('planning')?.calendar;
      const jobs=box.jobs(today);
      if(calendar&&!jobs.length&&!error)return;
      const token=await bearer('google',c);
      if(!calendar){
        calendar=must(await call('POST','',token,{summary:name,timeZone,description:'Geplande challenges uit Atlas Seasons. Wijzig ze in Atlas, dan loopt deze agenda mee.'})).data.id;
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
