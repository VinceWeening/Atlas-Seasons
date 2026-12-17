// Korte samenvatting voor widgets en Live-activiteiten op je iPhone.
// Bewust zonder agendatitels en notities: een widget staat ook op een vergrendeld scherm.
import {local} from './base.js';
import {moment} from './own.js';

export function widget(store,daily,now=new Date()){
  const d=daily.day,game=store.game(d),choice=new Map(daily.current.filter(x=>x.action!=='undo').map(x=>[x.routine,x]));
  // Dezelfde keuze en volgorde als de lijst op Vandaag.
  const order={accept:0,done:3,skip:2,defer:2},rank=r=>order[choice.get(r.id)?.action]??1;
  const items=daily.week.routines.filter(r=>r.cadence==='day'||daily.suggestions.includes(r.id)||choice.has(r.id))
    .sort((a,b)=>rank(a)-rank(b)).map(r=>{
      const c=choice.get(r.id),start=c?.at?moment(d,Number(c.at.slice(0,2))*60+Number(c.at.slice(3))):null;
      return {id:r.id,label:r.label,skill:r.skill,xp:r.xp,minutes:r.minutes,
        state:{accept:'planned',done:'done',skip:'skipped',defer:'skipped'}[c?.action]??'open',
        start:start===null?null:new Date(start).toISOString(),end:start===null?null:new Date(start+r.minutes*60000).toISOString()};
    });
  // Eerst wat op de klok staat en nog niet voorbij is, daarna het voorstel van Atlas.
  const planned=items.filter(x=>x.state==='planned'&&x.end&&Date.parse(x.end)>now).sort((a,b)=>a.start.localeCompare(b.start))[0];
  const next=planned??items.find(x=>x.state==='planned'&&!x.start)??daily.suggestions.map(id=>items.find(x=>x.id===id&&x.state==='open')).find(Boolean)??null;
  const value=k=>Number.isFinite(daily.context[k])?daily.context[k]:null;
  return {format:1,day:d,updated:now.toISOString(),
    level:game.level,into:game.into,need:game.need,rank:game.rank,streak:game.streak,season:game.season.name,
    xp:store.series(d,d)[0]?.xp??0,done:items.filter(x=>x.state==='done').length,total:items.length,
    health:{bodyBattery:value('bodyBattery'),sleepMinutes:value('sleepMinutes'),steps:value('steps')},
    next:next?.id??null,items};
}
export const widgetNow=async(store,report)=>widget(store,await report(local()[0]));
