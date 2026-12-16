import {get as httpsGet} from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {Worker} from 'node:worker_threads';
import {randomUUID} from 'node:crypto';
import {bearer,ensure,get,read,save,settings} from './settings.js';
import {eventFields,locked} from './events.js';

export function subscription(value){
  ensure(typeof value==='string'&&value.length<=4096,'calendar');
  const url=new URL(value.trim().replace(/^webcal:\/\//i,'https://'));
  ensure(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&!url.hash&&!isIP(url.hostname)&&!url.hostname.startsWith('[')&&url.hostname.includes('.'),'calendar');
  return url.href;
}
export function publicIP(ip){
  const [a,b,c]=ip.split('.').map(Number);
  return isIP(ip)===4&&a!==0&&a!==10&&a!==127&&a<224&&
    !(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&
    !(a===192&&(b===168||b===0||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&
    !(a===203&&b===0&&c===113);
}
async function download(value,signal,hops=0){
  const url=subscription(value);
  ensure(hops<=3,'calendar');
  return new Promise((resolve,reject)=>{
    const req=httpsGet(url,{signal,agent:false,family:4,autoSelectFamily:false,headers:{accept:'text/calendar, */*;q=0.1'},
      lookup(host,opts,done){
        lookup(host,{family:4}).then(({address})=>{
          if(!publicIP(address))return done(Error('calendar'));
          done(null,address,4);
        },done);
      }},res=>{
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        res.destroy();
        try{resolve(download(new URL(res.headers.location,url).href,signal,hops+1));}catch{reject(Error('calendar'));}
        return;
      }
      if(res.statusCode!==200){res.destroy();reject(Error('calendar'));return;}
      let size=0;const chunks=[];
      res.on('data',chunk=>{
        size+=chunk.length;
        if(size>4*1024*1024)res.destroy(Error('calendar'));else chunks.push(chunk);
      });
      res.on('error',reject);res.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8').trim()));
    });
    req.on('error',reject);
  });
}
export function expand(body,from,until,titles=false){
  ensure(/^BEGIN:VCALENDAR\s/im.test(body)&&/END:VCALENDAR$/i.test(body.trim()),'calendar');
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./ics-worker.js',import.meta.url),{workerData:{body,from,until,titles},execArgv:[],resourceLimits:{maxOldGenerationSizeMb:96}});
    const fail=()=>reject(Error('calendar'));
    const timer=setTimeout(()=>{fail();worker.terminate();},5000);
    worker.once('message',rows=>Array.isArray(rows)?resolve(rows):fail());
    worker.once('error',fail);
    worker.once('exit',()=>{clearTimeout(timer);fail();});
  });
}
export async function readFeed(url,from,until,titles=false){
  try{return await expand(await download(url,AbortSignal.timeout(12000)),from,until,titles);}
  catch{throw Error('calendar');}
}
export const feeds=c=>c.calendar.feeds||[];
export function agendaInfo(c){
  return {google:c.calendar.enabled,ids:c.calendar.ids,feeds:feeds(c).map(({id,name,busy})=>({id,name,busy}))};
}
export async function googleList(c){
  const access=await bearer('google',c);
  // De eigen agenda met geplande challenges telt niet mee: Atlas toont die planning zelf al.
  let pageToken;const items=[],own=read('planning')?.calendar;
  for(let i=0;i<10;i++){
    const query=new URLSearchParams({maxResults:250,fields:'items(id,primary,summary,summaryOverride,selected,accessRole),nextPageToken'});
    if(pageToken)query.set('pageToken',pageToken);
    const data=await get('https://www.googleapis.com/calendar/v3/users/me/calendarList?'+query,{headers:{authorization:'Bearer '+access}});
    for(const entry of data.items||[])if(!own||entry.id!==own)items.push({id:entry.primary?'primary':entry.id,name:entry.summaryOverride||entry.summary||entry.id,raw:entry.id,visible:entry.selected===true,owner:entry.accessRole==='owner'});
    pageToken=data.nextPageToken;
    if(!pageToken)return items;
  }
  throw Error('pagination');
}
export async function editAgenda(b,load=readFeed){
  let extra;
  if(b.action==='add'){
    ensure(typeof b.name==='string'&&b.name.trim()&&b.name.length<=70,'calendar');
    const url=subscription(b.url);
    await load(url,Date.now(),Date.now()+15*86400000);
    extra={id:randomUUID(),name:b.name.trim(),url,busy:b.busy===true};
  }
  const c=settings(),list=feeds(c);
  if(extra){
    ensure(list.length<12&&!list.some(f=>f.url===extra.url),'calendar');
    c.calendar.feeds=[...list,extra];
  }else if(b.action==='google'){
    ensure(Array.isArray(b.ids)&&b.ids.length<=50&&b.ids.every(id=>typeof id==='string'&&id.trim()&&id.length<=512),'calendar');
    if(b.ids.length)c.calendar.ids=[...new Set(b.ids)];
    c.calendar.enabled=b.ids.length>0;
  }else{
    const item=list.find(f=>f.id===b.id);ensure(item,'calendar');
    if(b.action==='remove')c.calendar.feeds=list.filter(f=>f!==item);
    else if(b.action==='busy')item.busy=b.busy===true;
    else throw Error('calendar');
  }
  save('sources',c);
  return agendaInfo(c);
}

export async function googleTimes(c,id){
  ensure(typeof id==='string'&&id.length>0&&id.length<=512,'calendar');
  const access=await bearer('google',c);
  const start=Date.now();
  const data=await get('https://www.googleapis.com/calendar/v3/freeBusy',{
    method:'POST',headers:{authorization:'Bearer '+access,'content-type':'application/json'},
    body:JSON.stringify({timeMin:new Date(start).toISOString(),timeMax:new Date(start+15*86400000).toISOString(),
      timeZone:'Europe/Amsterdam',items:[{id}]})
  });
  const result=Object.values(data.calendars)[0];
  ensure(result&&!result.errors?.length&&Array.isArray(result.busy),'calendar');
  return result.busy.slice(0,50).map(e=>({start:Date.parse(e.start),end:Date.parse(e.end)}));
}

// A week is read on demand. Only the existing daily free/busy totals go to SQLite.
export async function schedule(c,from,until,load=readFeed){
  const sources=[],warnings=[];
  const selected=c.calendar.enabled?c.calendar.ids:[];
  const timeMin=new Date(from).toISOString(),timeMax=new Date(until).toISOString();
  if(selected.length){
    let names=[];
    try{names=await googleList(c);}catch{warnings.push('Google-agendanamen ontbreken. Verbind Google opnieuw.');}
    const calendars=selected.map(id=>{
      const n=names.find(n=>n.id===id||n.raw===id);
      return {id,kind:'google',name:n?.name||(id==='primary'?'Google Agenda':id),owner:n?.owner===true,busy:true,events:[]};
    });
    // Calendars checked in Google are visible even when excluded from Atlas targets.
    for(const n of names){
      if(n.visible&&!selected.includes(n.id)&&!selected.includes(n.raw))
        calendars.push({id:n.id,kind:'google',name:n.name,owner:n.owner,busy:false,events:[]});
    }
    sources.push(...calendars);
    try{
      const headers={authorization:'Bearer '+await bearer('google',c)};
      const fallback=[];
      for(const source of calendars){
        if(!c.calendar.titles&&!c.calendar.edit){fallback.push(source);continue;}
        try{
          const q=new URLSearchParams({timeMin,timeMax,singleEvents:'true',orderBy:'startTime',maxResults:500,timeZone:'Europe/Amsterdam',
            fields:'nextPageToken,items('+eventFields+')'});
          const data=await get('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(source.id)+'/events?'+q,{headers});
          if(data.nextPageToken)warnings.push(source.name+' · alleen de eerste 500 afspraken.');
          const stamp=x=>Date.parse(x.dateTime||x.date+'T00:00:00Z');
          source.edit=source.owner&&c.calendar.edit===true;
          source.events=(data.items||[]).filter(e=>e.status!=='cancelled'&&e.start&&e.end).map(e=>({
            id:e.id,lock:locked(e),series:!!e.recurringEventId,
            title:String(e.summary||'').slice(0,200),start:stamp(e.start),end:stamp(e.end),
            dayStart:e.start.date,dayEnd:e.end.date,allDay:!!e.start.date,free:e.transparency==='transparent'
          }));
        }catch{fallback.push(source);}
      }
      for(let offset=0;offset<fallback.length;offset+=50){
        const batch=fallback.slice(offset,offset+50);
        warnings.push('Google toont bezette tijden. Voor titels kies je bij Google koppelen ook ‘Afspraaktitels lezen’ en daarna Verbinden.');
        const data=await get('https://www.googleapis.com/calendar/v3/freeBusy',{method:'POST',headers:{...headers,'content-type':'application/json'},
          body:JSON.stringify({timeMin,timeMax,timeZone:'Europe/Amsterdam',items:batch.map(({id})=>({id}))})});
        for(const source of batch){
          const result=data.calendars?.[source.id]||data.calendars?.[names.find(n=>n.id===source.id)?.raw]||
            (batch.length===1&&Object.keys(data.calendars||{}).length===1?Object.values(data.calendars)[0]:null);
          if(!Array.isArray(result?.busy)||result.errors?.length){source.failed=true;warnings.push(source.name+' · geen toegang tot bezette tijden.');continue;}
          source.blind=true; // Google geeft zonder titelrecht alleen tijden. Atlas toont dan de naam van de agenda.
          source.events=result.busy.map(e=>({title:'',start:Date.parse(e.start),end:Date.parse(e.end)}));
        }
      }
    }catch{for(const s of calendars)if(!s.events.length)s.failed=true;warnings.push('Google Agenda kon niet volledig worden gelezen. Controleer de koppeling.');}
  }
  for(const feed of feeds(c)){
    const source={id:feed.id,kind:'feed',name:feed.name,busy:feed.busy,events:[]};
    sources.push(source);
    try{source.events=await load(feed.url,from,until,true);}
    catch{source.failed=true;warnings.push(feed.name+' · abonnement niet bereikbaar.');}
  }
  return {sources:sources.map(({id,kind,name,busy,events,failed,blind,owner,edit})=>({id,kind,name,busy,events,failed:!!failed,blind:!!blind,owner:!!owner,edit:!!edit})),warnings:[...new Set(warnings)]};
}
