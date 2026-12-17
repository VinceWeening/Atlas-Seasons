import {tables} from './collect/storage.js';
import {outbox} from './collect/planning.js';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {add,check,day,local,monday,number,planTime,version} from './base.js';
import {level,rankOf,ranks,rewards,season,skillCost,skills} from './rules.js';
import {challenges} from './challenges.js';
import {seasons,streak} from './season.js';
import {achievements} from './achievements.js';
import {backups,daily as backup} from './backup.js';
import {weekplans} from './week.js';
import {recaps} from './recap.js';
import {ownAgenda} from './own.js';

export {check,day,local,monday,version};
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
  const own=ownAgenda(db);
  // Een eigen afspraak stond niet in je agenda, dus die tijd komt erbij. Je eigen invoer gaat voor.
  const context=d=>{
    const mine=manual(d),c={...storage.context(d),...mine},extra=own.busy(d);
    if(extra&&Number.isInteger(c.busyMinutes)&&mine.busyMinutes===undefined)c.busyMinutes=Math.min(1440,c.busyMinutes+extra);
    return c;
  };
  const quests=challenges(db,storage,settings,context);
  const play=seasons(db,{facts,list:quests.list});
  const medals=achievements(db,{facts,list:quests.list,xpBetween:play.xpBetween});
  // Alle dagen met gegevens in een periode: m per bron, c samengevat met je eigen invoer.
  const weekly=weekplans(db,{list:quests.list,context,settings,agenda,plan,record,today:current});
  const recap=recaps(db,{facts,list:quests.list,xpBetween:play.xpBetween,medals,play});
  function facts(from,to){
    const days=storage.range(from,to);
    const own=new Map(all('SELECT day,data FROM context WHERE day BETWEEN ? AND ?',from,to).map(r=>[r.day,JSON.parse(r.data)]));
    return new Map([...new Set([...days.keys(),...own.keys()])].sort().map(d=>{
      const m=days.get(d)??{};
      return [d,{m,c:{...storage.merge(m),...own.get(d)}}];
    }));
  }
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
  // De weekbaas is je zwaarste challenge van een paar keer per week. Haal je het weekdoel, dan krijg je een bonus.
  function bossOf(list) {
    return list.filter(r=>r.cadence!=='day').sort((a,b)=>b.effort-a.effort||b.xp-a.xp||a.id.localeCompare(b.id))[0]?.id??null;
  }
  function bosses(today) {
    const out=[];
    for(let w=monday(today.slice(0,4)+'-01-01');w<=today;w=add(w,7)){
      const b=plan(w).routines.find(r=>r.boss);
      if(b?.reached&&b.reached<=today&&b.reached.slice(0,4)===today.slice(0,4))out.push({id:'boss:'+w,kind:'boss',day:b.reached,xp:rewards.boss,skill:b.skill});
    }
    return out;
  }
  function agenda(week) {
    const known=Array.from({length:7},(_,i)=>context(add(week,i)).busyMinutes).filter(Number.isInteger);
    const minutes=known.reduce((a,b)=>a+b,0),c=settings();
    return {known:known.length,minutes,index:minutes>=60*c.busyWeekHours?0:known.length===7&&minutes<=60*c.quietWeekHours?2:1};
  }
  function plan(d) {
    const week=monday(day(d)),{known,minutes,index}=agenda(week),choice=weekly.get(week);
    const done=all("SELECT day,routine FROM latest WHERE action='done' AND day BETWEEN ? AND ?",week,add(week,6));
    const list=quests.list(),boss=bossOf(list);
    return {week,knownDays:known,busyMinutes:minutes,mode:['busy','normal','quiet'][index],choice:choice?.mode??null,
      routines:list.map(r=>{
        const mine=done.filter(x=>x.routine===r.id),count=mine.length;
        const target=weekly.goal(choice,r)??r.targets[index];
        return {...r,target,count,remaining:Math.max(0,target-count),...(r.id===boss?{boss:true,reached:target>0&&count>=target?mine.map(x=>x.day).sort()[target-1]:null}:{})};
      })};
  }
  // Alleen afgesloten keuzes tellen. Recente en gelijknamige weekdagen wegen zwaarder.
  function preferences(d) {
    const rows=all(`SELECT day,routine,action FROM latest WHERE day>=? AND day<?
      AND action IN ('done','skip','defer')`,add(d,-56),d);
    return quests.list().map(({id})=>{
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
  // Je laatste keuze per challenge op een dag, met de bron of de geplande tijd.
  function current(d) {
    return all('SELECT routine,action,xp,reason,(SELECT note FROM moments m WHERE m.day=latest.day AND m.routine=latest.routine) AS note FROM latest WHERE day=?',d).map(({reason,...x})=>({...x,via:x.action==='done'&&reason.startsWith('auto:')?reason.slice(5):null,
      at:x.action==='accept'?planTime(reason):null}));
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
    const metrics=storage.daily(d);
    const choices=current(d);
    for(const r of p.routines)r.proof=quests.proof(r,metrics,info);
    const index=(new Date(d).getUTCDay()+6)%7;
    const insights=preferences(d);
    const score=r=>insights.find(x=>x.id===r.id).score??50;
    const candidates=p.routines.filter(r=>r.remaining>0 &&
      r.count<Math.ceil((index+1)*r.target/7) &&
      !choices.some(x=>x.routine===r.id && x.action!=='undo') &&
      (!lighter || (r.effort??2)<=1));
    if(c.personalize!==false) candidates.sort((a,b)=>score(b)-score(a));
    const suggestions=candidates.slice(0,lighter?1:3).map(r=>r.id);
    return {version,health,metrics,day:d,context:info,lighter,reasons,week:p,current:choices,suggestions,
      accepted:choices.filter(x=>x.action==='accept').map(x=>x.routine),
      insights,personalize:c.personalize!==false};
  }
  function record({date,routine,action,reason=''}) {
    day(date);
    check(['done','skip','defer','accept','undo'].includes(action) &&
      typeof reason==='string' && reason.length<=300 && !reason.startsWith('auto:'),'Ongeldige keuze of reden');
    check(action!=='done'||date<=local()[0],'Toekomstige activiteit');
    const r=quests.list(true).find(x=>x.id===routine);
    check(r&&(!r.archived||action==='undo'),'Onbekende routine',404);
    const prev=db.prepare('SELECT * FROM log WHERE day=? AND routine=? ORDER BY seq DESC LIMIT 1').get(date,routine);
    if(prev?.action===action && (prev.reason===reason||prev.reason.startsWith('auto:'))) return prev;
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
    const prizes=all('SELECT day,xp,skill FROM awards WHERE day BETWEEN ? AND ?',year+'-01-01',year+'-12-31');
    const months=totals('month'),bySkill=totals('skill');
    for(const a of prizes){
      (months[a.day.slice(0,7)]??={count:0,xp:0}).xp+=a.xp;
      if(a.skill)(bySkill[a.skill]??={count:0,xp:0}).xp+=a.xp;
    }
    const bonus=prizes.reduce((sum,x)=>sum+x.xp,0);
    const xp=done.reduce((sum,x)=>sum+x.xp,0)+bonus;
    const lifetimeXP=play.xpBetween('2000-01-01','2099-12-31');
    const now=level(xp),life=level(lifetimeXP);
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
    const bestMonth=Object.entries(months).sort((a,b)=>b[1].xp-a[1].xp)[0];
    return {year,collected,steps:recorded.filter(r=>r.steps!=null).reduce((n,r)=>n+r.steps,0),longestActiveRun:{days:longest,end},averages,
      bestMonth:bestMonth?{month:bestMonth[0],...bestMonth[1]}:null,
      deferred:rows.filter(r=>r.action==='defer').length,xp,bonus,level:now.level,into:now.into,need:now.need,rank:rankOf(now.level).name,
      lifetimeXP,lifetimeLevel:life.level,lifetimeInto:life.into,lifetimeNeed:life.need,
      completed:done.length,activeDays:new Set(done.map(r=>r.day)).size,
      skipped:rows.filter(r=>r.action==='skip').length,byRoutine:totals('routine'),
      bySkill,byMonth:months,
      achievements:[1,10,50,100].filter(n=>done.length>=n).map(n=>({id:'complete-'+n,date:done[n-1].day}))};
  }
  // Vinkt af, rekent beloningen bij en haalt beloningen weg die niet meer kloppen.
  function settle(today=local()[0],live={}) {
    db.exec('BEGIN IMMEDIATE');
    try{
      const added=quests.verify(today,live);
      const reconcile=(want,removable)=>{
        const have=new Map(all('SELECT id,kind,made FROM awards').map(r=>[r.id,r]));
        const ids=new Set(want.map(a=>a.id));
        for(const a of want)if(!have.has(a.id))
          db.prepare('INSERT INTO awards(id,kind,day,xp,skill,made) VALUES(?,?,?,?,?,?)').run(a.id,a.kind,a.day,a.xp,a.skill,today);
        for(const r of have.values())if(!ids.has(r.id)&&removable(r))db.prepare('DELETE FROM awards WHERE id=?').run(r.id);
      };
      const open=play.open(today);
      reconcile(play.earned(today),r=>!['achievement','boss'].includes(r.kind)&&open.includes(r.id.split(':')[1]));
      reconcile(bosses(today),r=>r.kind==='boss'&&r.id.slice(5)<=today);
      // Een achievement blijft van jou. Alleen een vergissing van vandaag draait weer terug.
      reconcile(medals.earned(today),r=>r.kind==='achievement'&&r.made===today);
      db.exec('COMMIT');
      return added;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  function seen(ids) {
    check(Array.isArray(ids)&&ids.length<=100&&ids.every(x=>typeof x==='string'),'Ongeldige lijst');
    for(const id of ids)db.prepare('UPDATE awards SET seen=1 WHERE id=?').run('achievement:'+id);
    return {ok:true};
  }
  function skillList(d) {
    const rows=all("SELECT day,skill,xp FROM latest WHERE action='done' AND day<=? UNION ALL SELECT day,skill,xp FROM awards WHERE skill IS NOT NULL AND day<=?",d,d);
    const year=d.slice(0,4),week=monday(d);
    return [...new Set([...Object.keys(skills),...rows.map(r=>r.skill)])].map(name=>{
      const own=rows.filter(r=>r.skill===name),xp=own.reduce((n,r)=>n+r.xp,0);
      const before=own.filter(r=>r.day<year+'-01-01').reduce((n,r)=>n+r.xp,0);
      return {name,about:skills[name]?.about??'Eigen skill',title:skills[name]?.title??null,xp,...level(xp,skillCost),season:xp-before,lastSeason:level(before,skillCost).level,
        weeks:Array.from({length:8},(_,i)=>own.filter(r=>monday(r.day)===add(week,(i-7)*7)).reduce((n,r)=>n+r.xp,0))};
    });
  }
  function game(d) {
    const year=d.slice(0,4),w=wrapped(year),list=medals.overview();
    const days=streak(all("SELECT DISTINCT day FROM latest WHERE action='done' AND day<=? ORDER BY day",d).map(r=>r.day),d);
    const best=skillList(d).sort((a,b)=>b.xp-a.xp)[0];
    return {season:season(year,d),next:d.slice(5)>='11-01'?season(String(Number(year)+1),d):null,
      level:w.level,into:w.into,need:w.need,xp:w.xp,rank:w.rank,nextRank:ranks.find(r=>r.from>w.level)??null,
      lifetime:{level:w.lifetimeLevel,into:w.lifetimeInto,need:w.lifetimeNeed,xp:w.lifetimeXP},
      title:best?.xp?best.title:null,streak:days.days,rest:days.rest.filter(x=>x>=monday(d)),
      won:list.filter(a=>a.day).length,total:list.length,latest:list.filter(a=>a.day).sort((a,b)=>b.day.localeCompare(a.day)).slice(0,4),
      fresh:list.filter(a=>a.fresh),
      // Wat bijna binnen is, voor Vandaag. Geheime en verlopen achievements blijven erbuiten.
      nearly:list.filter(a=>!a.day&&!a.expired&&a.need&&a.value<a.need&&a.value/a.need>=.6).sort((a,b)=>b.value/b.need-a.value/a.need).slice(0,2)};
  }
  function series(from,to) {
    const out=new Map();
    const at=d=>{if(!out.has(d))out.set(d,{date:d,xp:0,done:0});return out.get(d);};
    for(const r of all("SELECT day,sum(xp) AS xp,count(*) AS n FROM latest WHERE action='done' AND day BETWEEN ? AND ? GROUP BY day",day(from),day(to)))Object.assign(at(r.day),{xp:r.xp,done:r.n});
    for(const r of all('SELECT day,sum(xp) AS xp FROM awards WHERE day BETWEEN ? AND ? GROUP BY day',from,to))at(r.day).xp+=r.xp;
    for(const [d,{c}] of facts(from,to))Object.assign(at(d),{steps:c.steps,sleepMinutes:c.sleepMinutes,bodyBattery:c.bodyBattery,busy:c.busyMinutes});
    return [...out.values()].sort((a,b)=>a.date.localeCompare(b.date));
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
    settle(d);
    if(file!==':memory:')try{backup(dirname(file),path=>db.prepare('VACUUM INTO ?').run(path),d);}
    catch(e){console.error('Back-up mislukt:',e.message);}
  }
  return {manual,storage,own,outbox:outbox(db,quests.list,{move:weekly.move,drop:(date,routine)=>record({date,routine,action:'undo'})}),plan,record,update,today,wrapped,tick,settle,seen,game,series,quests,play,medals,weekly,recap,skills:skillList,
    backups:()=>file===':memory:'?[]:backups(dirname(file)),
    original:d=>JSON.parse(db.prepare('SELECT data FROM plans WHERE week=?').get(monday(day(d)))?.data??'null'),
    history:d=>all('SELECT * FROM log WHERE day=? ORDER BY seq',day(d)),close:()=>db.close()};
}
