// Wijzigt losse afspraken in je eigen Google-agenda's. Een abonnement, een agenda van iemand anders
// en een afspraak met genodigden blijven van slot: daar kijkt Atlas alleen naar.
import {bearer} from './settings.js';
import {googleList} from './agenda.js';
import {add,check,day,line} from '../base.js';
import {period} from '../own.js';

const root='https://www.googleapis.com/calendar/v3/calendars/';
const timeZone='Europe/Amsterdam';
export const eventFields='id,status,summary,start,end,transparency,eventType,locked,recurringEventId,organizer/self,attendees(self)';
// Waarom je een afspraak niet hier kunt aanpassen. null = dat kan wel.
export function locked(e){
  if(e.eventType&&e.eventType!=='default'||e.locked)return 'type';
  if(e.attendees?.some(a=>!a.self)||e.attendees?.length&&!e.organizer?.self)return 'guests';
  if(e.start?.dateTime&&Date.parse(e.end?.dateTime)-Date.parse(e.start.dateTime)>=86400000)return 'long';
  return null;
}
const why={type:'Deze soort afspraak wijzig je in Google Agenda.',guests:'Aan deze afspraak doen anderen mee. Wijzig hem in Google Agenda.',
  long:'Deze afspraak duurt langer dan een dag. Wijzig hem in Google Agenda.'};
const again='Atlas mag deze agenda nog niet aanpassen. Verbind Google opnieuw en laat alle vinkjes aan.';

async function call(c,method,path,body){
  let token,r;
  try{token=await bearer('google',c);}catch{check(false,again,409);}
  try{
    r=await fetch(root+path,{method,headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000),redirect:'error'});
  }catch{check(false,'Google Agenda reageert niet. Probeer het zo opnieuw.',502);}
  check(![401,403].includes(r.status),again,409);
  check(![404,410].includes(r.status),'Deze afspraak bestaat niet meer in Google Agenda',404);
  check(r.ok,'Google Agenda nam de wijziging niet aan. Probeer het zo opnieuw.',502);
  return r.status===204?null:r.json();
}
const stamp=(d,m)=>({dateTime:add(d,Math.floor(m/1440))+'T'+[Math.floor(m%1440/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')+':00',timeZone});
function times(b,whole){
  const d=day(b.date);
  if(whole)return {start:{date:d},end:{date:add(d,Math.max(1,Math.round((Date.parse(whole.end.date)-Date.parse(whole.start.date))/86400000)))}};
  const {start,stop}=period(b);
  return {start:stamp(d,start),end:stamp(d,stop)};
}
export async function editEvent(c,b){
  check(c.calendar.enabled&&c.calendar.edit,again,409);
  check(typeof b.source==='string'&&['add','change','remove'].includes(b.action),'Onbekende wijziging');
  let list;
  try{list=await googleList(c);}catch{check(false,again,409);}
  const home=list.find(x=>x.id===b.source||x.raw===b.source);
  check(home?.owner,'Deze agenda kun je alleen bekijken. Het is een abonnement of een agenda van iemand anders.',403);
  const path=encodeURIComponent(home.id)+'/events',title=()=>line(b.title,200,'Geef een titel van maximaal 200 tekens');
  if(b.action==='add')return {ok:true,id:(await call(c,'POST',path,{summary:title(),...times(b)})).id};
  check(typeof b.id==='string'&&/^[\w-]{1,1024}$/.test(b.id),'Onbekende afspraak');
  const own=path+'/'+encodeURIComponent(b.id),old=await call(c,'GET',own+'?fields='+encodeURIComponent(eventFields));
  check(old.status!=='cancelled','Deze afspraak bestaat niet meer in Google Agenda',404);
  const lock=locked(old);
  check(!lock,why[lock],403);
  if(b.action==='remove'){await call(c,'DELETE',own);return {ok:true};}
  // Alleen wat je zelf wijzigt gaat naar Google. Locatie, notities en herinneringen blijven zoals ze zijn.
  await call(c,'PATCH',own,{...(b.title===undefined?{}:{summary:title()}),...(b.date===undefined?{}:times(b,old.start.date?old:null))});
  return {ok:true};
}
