import {tables} from './collect/storage.js';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

export const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;
export function check(ok, message, status=400) {
  if (!ok) throw Object.assign(new Error(message), {status});
}
const number = (v,max) => Number.isInteger(v) && v>=0 && v<=max;
export function day(s) {
  check(typeof s==='string' && /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s,'Gebruik een geldige datum (YYYY-MM-DD)');
  return s;
}
export function local(now=new Date()) {
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'}).format(now);
  return parts.split(' ');
}
const add=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10);
export const monday=d=>add(d,-((new Date(d).getUTCDay()+6)%7));
export function config(path) {
  const c=JSON.parse(readFileSync(path,'utf8'));
  check(number(c.busyWeekHours,168) && number(c.quietWeekHours,168) &&
    c.quietWeekHours<c.busyWeekHours && number(c.lowEnergy,100) && number(c.shortSleepMinutes,1440),
    'Ongeldige drempels');
  check(Array.isArray(c.routines) && c.routines.length>0,'Geen routines');
  check(c.personalize===undefined || typeof c.personalize==='boolean','personalize moet true of false zijn');
  const ids=new Set();
  for (const r of c.routines) {
    check(typeof r?.id==='string' && /^[a-z][a-z0-9_-]{0,39}$/.test(r.id) && !ids.has(r.id) &&
      [r.label,r.skill].every(x=>typeof x==='string' && x.trim().length && x.length<=100) &&
      number(r.effort??2,3) && number(r.xp,10000) && Array.isArray(r.targets) && r.targets.length===3 &&
      r.targets.every((n,i)=>number(n,7) && (!i || n>=r.targets[i-1])), 'Ongeldige of dubbele routine');
    ids.add(r.id);
  }
  return c;
}

export function open(file,settings) {
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS context(day TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS plans(week TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS log(seq INTEGER PRIMARY KEY,day TEXT,routine TEXT,action TEXT,
      reason TEXT,xp INTEGER,skill TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS history ON log(day,routine,seq);
    CREATE VIEW IF NOT EXISTS latest AS SELECT * FROM log WHERE seq IN
      (SELECT max(seq) FROM log GROUP BY day,routine);`);
  const all=(sql,...params)=>db.prepare(sql).all(...params);
  const storage=tables(db);
  const context=d=>({...storage.context(d),...manual(d)});
  function manual(d) {
    return JSON.parse(db.prepare('SELECT data FROM context WHERE day=?').get(d)?.data??'{}');
  }
  function update(d,b) {
    day(d);
    const limits={steps:1000000,busyMinutes:1440,sleepMinutes:1440,bodyBattery:100,energy:100};
    const next=manual(d);
    check(Object.keys(b).length,'Lege context');
    for (const [k,v] of Object.entries(b)) {
      check(Object.hasOwn(limits,k) && (v===null || number(v,limits[k])),'Ongeldig veld: '+k);
      if(v===null) delete next[k]; else next[k]=v;
    }
    db.prepare('INSERT OR REPLACE INTO context VALUES(?,?)').run(d,JSON.stringify(next));
    return context(d);
  }
  function plan(d) {
    const week=monday(day(d));
    const days=Array.from({length:7},(_,i)=>add(week,i));
    const known=days.map(x=>context(x).busyMinutes).filter(Number.isInteger);
    const minutes=known.reduce((a,b)=>a+b,0);
    const c=settings();
    const mode=minutes>=60*c.busyWeekHours ? 0 : known.length===7 && minutes<=60*c.quietWeekHours ? 2 : 1;
    const done=all("SELECT day,routine FROM latest WHERE action='done' AND day BETWEEN ? AND ?",week,days[6]);
    return {week,knownDays:known.length,busyMinutes:minutes,mode:['busy','normal','quiet'][mode],
      routines:c.routines.map(r=>{
        const count=done.filter(x=>x.routine===r.id).length;
        const target=r.targets[mode];
        return {...r,target,count,remaining:Math.max(0,target-count)};
      })};
  }
  // Alleen afgesloten keuzes tellen. Recente en gelijknamige weekdagen wegen zwaarder.
  function preferences(d) {
    const rows=all(`SELECT day,routine,action FROM latest WHERE day>=? AND day<?
      AND action IN ('done','skip','defer')`,add(d,-56),d);
    return settings().routines.map(({id})=>{
      const history=rows.filter(row=>row.routine===id);
      let weight=0,positive=0;
      for(const row of history) {
        const age=(Date.parse(d)-Date.parse(row.day))/86400000;
        const w=(age%7===0?2:1)*Math.pow(0.5,age/28);
        weight+=w;
        if(row.action==='done') positive+=w;
      }
      return {id,samples:history.length,done:history.filter(x=>x.action==='done').length,
        skipped:history.filter(x=>x.action==='skip').length,deferred:history.filter(x=>x.action==='defer').length,
        score:history.length<4?null:Math.round(100*(positive+2)/(weight+4))};
    });
  }
  function today(d,health) {
    const p=plan(d), info=context(d), c=settings();
    if(health){
      for(const field of ['bodyBattery','sleepMinutes','steps']){
        const metric=health.fields[field];
        if(metric?.status==='ok'&&['live','rest'].includes(health.connection))info[field]=metric.value;
        else if(metric?.status!=='missing'||storage.daily(d).home?.[field]!=null)delete info[field];
      }
    }
    const reasons=[];
    if(info.energy!=null) {
      if(info.energy<=c.lowEnergy) reasons.push('low_energy');
    } else {
      if(info.bodyBattery<=c.lowEnergy) reasons.push('low_battery');
      if(info.sleepMinutes<c.shortSleepMinutes) reasons.push('short_sleep');
    }
    const lighter=reasons.length>0;
    const current=all('SELECT routine,action,xp FROM latest WHERE day=?',d);
    const index=(new Date(d).getUTCDay()+6)%7;
    const insights=preferences(d);
    const score=r=>insights.find(x=>x.id===r.id).score??50;
    const candidates=p.routines.filter(r=>r.remaining>0 &&
      r.count<Math.ceil((index+1)*r.target/7) &&
      !current.some(x=>x.routine===r.id && x.action!=='undo') &&
      (!lighter || (r.effort??2)<=1));
    if(c.personalize!==false) candidates.sort((a,b)=>score(b)-score(a));
    const suggestions=candidates.slice(0,lighter?1:3).map(r=>r.id);
    return {version,health,metrics:storage.daily(d),day:d,context:info,lighter,reasons,week:p,current,suggestions,
      accepted:current.filter(x=>x.action==='accept').map(x=>x.routine),
      insights,personalize:c.personalize!==false};
  }
  function record({date,routine,action,reason=''}) {
    day(date);
    check(['done','skip','defer','accept','undo'].includes(action) &&
      typeof reason==='string' && reason.length<=300,'Ongeldige keuze of reden');
    check(action!=='done'||date<=local()[0],'Toekomstige activiteit');
    const r=settings().routines.find(x=>x.id===routine);
    check(r,'Onbekende routine',404);
    const prev=db.prepare('SELECT * FROM log WHERE day=? AND routine=? ORDER BY seq DESC LIMIT 1').get(date,routine);
    if(prev?.action===action && prev.reason===reason) return prev;
    check(prev?.action!=='done'||action==='undo','Gebruik eerst undo',409);
    db.prepare('INSERT INTO log(day,routine,action,reason,xp,skill) VALUES(?,?,?,?,?,?)')
      .run(date,routine,action,reason,action==='done'?r.xp:0,r.skill);
    return db.prepare('SELECT * FROM log WHERE seq=last_insert_rowid()').get();
  }
  function wrapped(year) {
    check(/^20\d\d$/.test(year),'Ongeldig seizoen');
    const rows=all("SELECT * FROM latest WHERE day BETWEEN ? AND ? ORDER BY day,seq",year+'-01-01',year+'-12-31');
    const done=rows.filter(x=>x.action==='done');
    function totals(key) {
      const out=Object.create(null);
      for(const row of done) {
        const name=key==='month'?row.day.slice(0,7):row[key];
        const item=out[name]??={count:0,xp:0};
        item.count++;item.xp+=row.xp;
      }
      return out;
    }
    const xp=done.reduce((sum,x)=>sum+x.xp,0);
    const lifetimeXP=all("SELECT coalesce(sum(xp),0) AS xp FROM latest WHERE action='done'")[0].xp;
    const dates=[...new Set(done.map(x=>x.day))];
    let longest=0,run=0,previous=null,end=null;
    for(const date of dates) {
      run=previous && add(previous,1)===date ? run+1 : 1;
      if(run>longest) {longest=run; end=date;}
      previous=date;
    }
    const collected=storage.annual(year,local()[0]);
    const recorded=all('SELECT day FROM (SELECT day FROM context UNION SELECT day FROM collected) WHERE day BETWEEN ? AND ? AND day<=?',year+'-01-01',year+'-12-31',local()[0])
      .map(row=>context(row.day));
    const averages=Object.fromEntries(['sleepMinutes','bodyBattery','energy','busyMinutes','steps'].map(k=>{
      const values=recorded.map(r=>r[k]).filter(Number.isInteger);
      return [k,{days:values.length,mean:values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null}];
    }));
    const bestMonth=Object.entries(totals('month')).sort((a,b)=>b[1].xp-a[1].xp)[0];
    return {year,collected,steps:recorded.filter(r=>r.steps!=null).reduce((n,r)=>n+r.steps,0),longestActiveRun:{days:longest,end},averages,
      bestMonth:bestMonth?{month:bestMonth[0],...bestMonth[1]}:null,
      deferred:rows.filter(r=>r.action==='defer').length,xp,level:1+Math.floor(xp/500),lifetimeXP,lifetimeLevel:1+Math.floor(lifetimeXP/500),
      completed:done.length,activeDays:new Set(done.map(r=>r.day)).size,
      skipped:rows.filter(r=>r.action==='skip').length,byRoutine:totals('routine'),
      bySkill:totals('skill'),byMonth:totals('month'),
      achievements:[1,10,50,100].filter(n=>done.length>=n).map(n=>({id:'complete-'+n,date:done[n-1].day}))};
  }
  function tick(now=new Date()) {
    const [d,time]=local(now);
    const weekday=(new Date(d).getUTCDay()+6)%7;
    const week=monday(d);
    const weeks=[week];
    if(weekday>4||weekday===4 && time>='18:00') weeks.push(add(week,7));
    for(const w of weeks) {
      if(!db.prepare('SELECT 1 FROM plans WHERE week=?').get(w))
        db.prepare('INSERT OR IGNORE INTO plans VALUES(?,?)').run(w,JSON.stringify({created:now.toISOString(),...plan(w)}));
    }
  }
  return {manual,storage,plan,record,update,today,wrapped,tick,
    original:d=>JSON.parse(db.prepare('SELECT data FROM plans WHERE week=?').get(monday(day(d)))?.data??'null'),
    history:d=>all('SELECT * FROM log WHERE day=? ORDER BY seq',day(d)),close:()=>db.close()};
}
