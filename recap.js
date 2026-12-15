import {add,between,check,local,monday} from './base.js';
import {evidence,level,rankOf,season,seasonStart,skills} from './rules.js';

// Terugblik op een week, maand of seizoen. Alles komt uit je eigen gegevens.
const monthName=['Januari','Februari','Maart','April','Mei','Juni','Juli','Augustus','September','Oktober','November','December'];
const nextMonth=m=>m.slice(5)==='12'?Number(m.slice(0,4))+1+'-01':m.slice(0,5)+String(Number(m.slice(5))+1).padStart(2,'0');
export function weekNumber(d){
  const thursday=add(monday(d),3);
  return Math.floor(between(thursday.slice(0,4)+'-01-01',thursday)/7)+1;
}
export function period(kind,key){
  if(kind==='week'&&/^\d{4}-\d\d-\d\d$/.test(key)&&monday(key)===key)return {name:'Week '+weekNumber(key),from:key,to:add(key,6),before:[add(key,-7),add(key,-1)]};
  if(kind==='month'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(key)){
    const last=add(key+'-01',-1).slice(0,7);
    return {name:monthName[Number(key.slice(5))-1]+' '+key.slice(0,4),from:key+'-01',to:add(nextMonth(key)+'-01',-1),before:[last+'-01',add(key+'-01',-1)]};
  }
  if(kind==='season'&&/^20\d\d$/.test(key)){
    const s=season(key,key+'-12-31'),old=String(key-1);
    return {name:s.name,from:s.start,to:s.end,before:[seasonStart(old),old+'-12-31']};
  }
  check(false,'Onbekende periode');
}
const mean=list=>list.length?Math.round(list.reduce((a,b)=>a+b,0)/list.length):null;

export function recaps(db,{facts,list,xpBetween,medals,play}){
  const all=(sql,...params)=>db.prepare(sql).all(...params);
  const one=(sql,...params)=>db.prepare(sql).get(...params);
  function health(from,to){
    const c=[...facts(from,to).values()].map(x=>x.c),pick=k=>c.map(x=>x[k]).filter(Number.isInteger);
    return {sleep:mean(pick('sleepMinutes')),battery:mean(pick('bodyBattery')),steps:mean(pick('steps')),totalSteps:pick('steps').reduce((a,b)=>a+b,0),nights:pick('sleepMinutes').length};
  }
  function build(kind,key,today=local()[0]){
    const p=period(kind,key);
    check(p.from<=today,'Deze periode is nog niet begonnen');
    const to=p.to<today?p.to:today,year=to.slice(0,4),start=year+'-01-01';
    const rows=all('SELECT day,routine,action,xp,skill,reason FROM latest WHERE day BETWEEN ? AND ? ORDER BY day,seq',p.from,to),done=rows.filter(r=>r.action==='done');
    const perDay=new Map();
    for(const r of [...done,...all('SELECT day,xp FROM awards WHERE day BETWEEN ? AND ?',p.from,to)])perDay.set(r.day,(perDay.get(r.day)??0)+r.xp);
    const xp=[...perDay.values()].reduce((a,b)=>a+b,0),days=between(p.from,p.to)+1;
    const bars=days<=31?Array.from({length:days},(_,i)=>add(p.from,i)).map(d=>({day:d,xp:perDay.get(d)??0})):
      Array.from({length:12},(_,i)=>p.from.slice(0,5)+String(i+1).padStart(2,'0')).map(m=>({month:m,xp:[...perDay].filter(([d])=>d.startsWith(m)).reduce((n,[,x])=>n+x,0)}));
    const best=[...perDay].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
    const tally=(items,key)=>{const out=new Map();for(const r of items)out.set(r[key],(out.get(r[key])??0)+1);return [...out].sort((a,b)=>b[1]-a[1]);};
    const names=new Map(list(true).map(r=>[r.id,r.label]));
    const top=items=>{const hit=tally(items,'routine')[0];return hit?{label:names.get(hit[0])??hit[0],count:hit[1]}:null;};
    const bySkill=new Map();
    for(const r of done)bySkill.set(r.skill,(bySkill.get(r.skill)??0)+r.xp);
    const ranked=[...bySkill].sort((a,b)=>b[1]-a[1]).map(([name,n])=>({name,xp:n}));
    const measured=[...facts(p.from,to).values()];
    const add2=fn=>measured.reduce((n,x)=>n+(fn(x)??0),0);
    const before=level(p.from>start?xpBetween(start,add(p.from,-1)):0).level,now=level(xpBetween(start,to)).level;
    return {kind,key,name:p.name,from:p.from,to:p.to,closed:p.to<today,days:between(p.from,to)+1,xp,xpBefore:xpBetween(...p.before),
      completed:done.length,activeDays:new Set(done.map(r=>r.day)).size,verified:done.filter(r=>r.reason.startsWith('auto:')).length,
      levelFrom:before,levelTo:now,rank:rankOf(now).name,title:skills[ranked[0]?.name]?.title??null,
      bars,best:best?{day:best[0],xp:best[1]}:null,skills:ranked,favorite:top(done),postponed:top(rows.filter(r=>['skip','defer'].includes(r.action))),
      sport:{sessions:add2(x=>evidence.sport.read(x.m,x.c)?.value),volumeKg:Math.round(add2(x=>x.m.hevy?.volumeKg)),distanceKm:Math.round(add2(x=>evidence.distance.read(x.m,x.c)?.value))},
      health:health(p.from,to),healthBefore:health(...p.before),
      medals:medals.overview(today).filter(a=>a.day&&a.day>=p.from&&a.day<=to).map(({id,name,rarity,icon,text,day})=>({id,name,rarity,icon,text,day})),
      goals:kind==='season'?play.goals(key,today).map(({label,status})=>({label,done:status==='done'})):[]};
  }
  // Wat er te bekijken valt: seizoenen, maanden en de laatste weken waarin je iets deed.
  function shelf(today=local()[0]){
    const days=all("SELECT DISTINCT day FROM latest WHERE action='done' AND day<=? ORDER BY day DESC",today).map(r=>r.day);
    const card=(kind,key)=>{
      const p=period(kind,key),to=p.to<today?p.to:today;
      return {kind,key,name:p.name,from:p.from,to:p.to,closed:p.to<today,xp:xpBetween(p.from,to),
        completed:one("SELECT count(*) AS n FROM latest WHERE action='done' AND day BETWEEN ? AND ?",p.from,to).n};
    };
    const unique=fn=>[...new Set(days.map(fn))];
    return {season:unique(d=>d.slice(0,4)).filter(y=>days.some(d=>d.startsWith(y)&&d>=seasonStart(y))).map(k=>card('season',k)),
      month:unique(d=>d.slice(0,7)).slice(0,12).map(k=>card('month',k)),week:unique(monday).slice(0,8).map(k=>card('week',k))};
  }
  return {build,shelf};
}
