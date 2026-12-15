import {readFileSync} from 'node:fs';

export const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
export function check(ok, message, status=400) {
  if (!ok) throw Object.assign(new Error(message), {status});
}
export const number=(v,max)=>Number.isInteger(v) && v>=0 && v<=max;
export function day(s) {
  check(typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s,'Gebruik een geldige datum (YYYY-MM-DD)');
  return s;
}
export function local(now=new Date()) {
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'}).format(now);
  return parts.split(' ');
}
export const add=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
export const monday=d=>add(d,-((new Date(d).getUTCDay()+6)%7));
export const between=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
// De geplande tijd staat als 'om 17:15' in de reden van een keuze.
export const planTime=reason=>/^om ([01]\d|2[0-3]):[0-5]\d$/.test(reason)?reason.slice(3):null;
// Eén regel tekst van de gebruiker, zonder dubbele spaties.
export function line(value,max,message){
  const s=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
  check(s.length>0&&s.length<=max,message);
  return s;
}
