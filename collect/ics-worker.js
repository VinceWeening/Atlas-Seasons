import {parentPort,workerData} from 'node:worker_threads';
import ICAL from './ical.min.js';

// Missing VTIMEZONE definitions and floating times occur often in webcal feeds.
const clocks=new Map();
function millis(t,zone){
  if(t.zone.tzid==='UTC'||t.zone.component)return t.toJSDate().getTime();
  if(!clocks.has(zone))clocks.set(zone,new Intl.DateTimeFormat('sv-SE',{
    timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
  }));
  const wall=Date.UTC(t.year,t.month-1,t.day,t.hour,t.minute,t.second);
  let stamp=wall;
  for(let i=0;i<3;i++){
    const displayed=Date.parse(clocks.get(zone).format(stamp).replace(' ','T')+'Z');
    if(displayed===wall)break;
    stamp+=wall-displayed;
  }
  return stamp;
}
function parse({body,from,until,titles}){
  const root=new ICAL.Component(ICAL.parse(body));
  if(root.name!=='vcalendar')throw Error('format');
  const fallback=root.getFirstPropertyValue('x-wr-timezone')||'Europe/Amsterdam';
  const events=root.getAllSubcomponents('vevent'),exceptions=new Map(),blocks=[];
  for(const event of events){
    if(!event.hasProperty('recurrence-id'))continue;
    const uid=event.getFirstPropertyValue('uid');
    if(!exceptions.has(uid))exceptions.set(uid,[]);
    exceptions.get(uid).push(event);
  }
  let remaining=120000;
  for(const component of events){
    if(component.hasProperty('recurrence-id')||component.getFirstPropertyValue('status')==='CANCELLED')continue;
    const event=new ICAL.Event(component,{exceptions:exceptions.get(component.getFirstPropertyValue('uid'))||[]});
    const iter=event.iterator();
    for(let time;(time=iter.next());){
      if(--remaining<0||blocks.length>12000)throw Error('limit');
      const {startDate,endDate,item}=event.getOccurrenceDetails(time);
      const zone=item.component.getFirstProperty('dtstart')?.getParameter('tzid')||fallback;
      if(millis(time,zone)>until+86400000)break;
      if(item.component.getFirstPropertyValue('status')==='CANCELLED')continue;
      const start=millis(startDate,zone),end=millis(endDate,zone);
      if(!Number.isFinite(start)||!Number.isFinite(end))throw Error('format');
      if(start<until&&end>from)blocks.push({start,end,...(titles?{title:String(item.component.getFirstPropertyValue('summary')||'').slice(0,200)}:{}),allDay:startDate.isDate,free:item.component.getFirstPropertyValue('transp')==='TRANSPARENT'});
    }
  }
  return blocks.sort((a,b)=>a.start-b.start);
}
try{parentPort.postMessage(parse(workerData));}catch{parentPort.postMessage(null);}
