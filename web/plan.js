'use strict';
// Rekent met vrije tijd. Reistijd en omkleden horen bij een challenge, reistijd ook bij een agenda.
const around=r=>({before:r.travel||0,after:(r.travel||0)+(r.prep||0)});
const spent=r=>around(r).before+r.minutes+around(r).after;
// Vrije tijd tussen gesorteerde afspraken, van 'at' tot 'end' in minuten.
function gaps(rows,at,end){
  const out=[];
  for(const e of rows){
    if(e.from>at)out.push([at,Math.min(e.from,end)]);
    at=Math.max(at,e.to);
  }
  if(at<end)out.push([at,end]);
  return out.filter(([a,b])=>b-a>=15);
}
// Wat je dag echt kost: elke bezette afspraak en geplande challenge, met de reis eromheen.
const taken=rows=>rows.filter(e=>e.busy&&!e.allDay).map(e=>({from:Math.max(0,e.from-(e.before||0)),to:Math.min(1440,e.to+(e.after||0))})).sort((a,b)=>a.from-b.from);
const fitting=(slots,r)=>slots.filter(([a,b])=>b-a>=spent(r));
// Begintijd in een vrij vak. 'air' is wat lucht na je vorige afspraak, als daar ruimte voor is.
function startIn([a,b],r,air=0){
  const low=a+around(r).before,high=b-around(r).after-r.minutes,at=Math.ceil((low+air)/5)*5;
  return at<=high?at:Math.max(low,Math.floor(high/5)*5);
}
// Beste moment op een dag: een lichte challenge zo vroeg mogelijk, een zwaardere in het ruimste vak.
function bestStart(rows,r,from,end=1320){
  const slots=fitting(gaps(taken(rows),from,end),r);
  if(r.effort>1)slots.sort((x,y)=>(y[1]-y[0])-(x[1]-x[0]));
  return slots.length?{at:startIn(slots[0],r,slots[0][0]>from?15:0),slot:slots[0]}:null;
}
// Valt een geplande challenge, inclusief de reis, samen met iets anders in je agenda?
const clashWith=(rows,r,at)=>rows.find(e=>e.busy&&!e.allDay&&e.from<at+r.minutes+around(r).after&&e.to>at-around(r).before);
