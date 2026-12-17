import {randomBytes} from 'node:crypto';
import {add,check,line,local,monday,number} from './base.js';
import {betaYear,evidence,level,rankOf,rewards,season,seasonName,skills,totalFor} from './rules.js';

// Wat een jaardoel zelf kan bijhouden uit je koppelingen.
export const goalMetrics={strength:'trainingen',sport:'activiteiten',distance:'km',steps:'stappen',code:'keer',questions:'vragen',study:'minuten'};
const starter=['Zonsopgang zien','Nieuw land','Festival','Halve marathon','Museum','Concert','Zelf brood bakken','Tien boeken','Zwemmen in zee','Nacht onder de sterren',
  'Bergtop','Vrijwilligerswerk','','Escaperoom','Proefles kickboksen','Dagje Utrecht','Nieuwe sport','Fotowandeling','Homelab upgraden','Theater',
  'Kamperen','Cursus volgen','Vriendenweekend','Sauna','Iets verkopen dat je maakte'];
const centre=12;
const five=[0,1,2,3,4];
const lines=[...five.map(r=>five.map(c=>r*5+c)),...five.map(c=>five.map(r=>r*5+c)),five.map(i=>i*6),five.map(i=>i*4+4)];

export function seasons(db,{facts,list}){
  db.exec(`CREATE TABLE IF NOT EXISTS goals(id TEXT PRIMARY KEY,year TEXT NOT NULL,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bingo(year TEXT,pos INTEGER,label TEXT NOT NULL,day TEXT,PRIMARY KEY(year,pos));
    CREATE TABLE IF NOT EXISTS capsule(id INTEGER PRIMARY KEY,year TEXT NOT NULL,kind TEXT NOT NULL,text TEXT NOT NULL,created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS awards(id TEXT PRIMARY KEY,kind TEXT NOT NULL,day TEXT NOT NULL,xp INTEGER NOT NULL,skill TEXT,
      made TEXT NOT NULL,seen INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS award_day ON awards(day);`);
  const all=(sql,...params)=>db.prepare(sql).all(...params);
  const one=(sql,...params)=>db.prepare(sql).get(...params);
  const bounds=year=>[year+'-01-01',year+'-12-31'];
  function yearOk(year,today){
    const now=Number(today.slice(0,4));
    check(typeof year==='string'&&/^20\d\d$/.test(year)&&Number(year)>=now&&Number(year)<=now+1,'Kies het huidige of het volgende seizoen');
    return year;
  }
  // XP uit challenges en uit doelen, bingo en achievements samen.
  const xpBetween=(from,to)=>one("SELECT coalesce(sum(xp),0) AS n FROM latest WHERE action='done' AND day BETWEEN ? AND ?",from,to).n+
    one('SELECT coalesce(sum(xp),0) AS n FROM awards WHERE day BETWEEN ? AND ?',from,to).n;

  function goals(year,today=local()[0]){
    const rows=all('SELECT id,data FROM goals WHERE year=? ORDER BY rowid',year);
    if(!rows.length)return [];
    const s=season(year,today),until=today<s.end?today:s.end;
    let range;
    const measured=()=>range??=s.startsIn?[]:[...facts(s.start,until).values()];
    const xp=xpBetween(...bounds(year));
    return rows.map(r=>{
      const g={...JSON.parse(r.data),id:r.id,year};
      let value=g.value??0,share;
      if(s.startsIn)value=0;
      else if(g.kind==='challenge')value=one("SELECT count(*) AS n FROM latest WHERE action='done' AND routine=? AND day BETWEEN ? AND ?",g.ref,s.start,s.end).n;
      else if(g.kind==='metric')value=Math.floor(measured().reduce((n,{m,c})=>n+(evidence[g.ref].read(m,c)?.value??0),0));
      else if(g.kind==='level'){value=level(xp).level;share=Math.min(1,xp/totalFor(g.target));}
      share??=Math.min(1,value/g.target);
      const pace=s.day/s.days;
      const status=s.startsIn?'later':value>=g.target?'done':value===0||(g.kind==='level'&&xp===0)?'new':share>=pace*1.1?'ahead':share>=pace*.85?'on':'behind';
      return {...g,value,share,status};
    });
  }
  function saveGoal(b,today=local()[0]){
    const old=b.id===undefined?null:one('SELECT year,data FROM goals WHERE id=?',String(b.id));
    check(b.id===undefined||old,'Onbekend doel',404);
    const year=yearOk(old?.year??b.year,today);
    const label=line(b.label,80,'Geef je doel een naam van maximaal 80 tekens');
    check(typeof b.skill==='string'&&Object.hasOwn(skills,b.skill),'Kies een skill');
    check(['challenge','metric','level','manual'].includes(b.kind),'Kies hoe Atlas dit doel bijhoudt');
    check(number(b.target,b.kind==='level'?100:100000000)&&b.target>(b.kind==='level'?1:0),'Vul een doel in van 1 of meer');
    if(b.kind==='challenge')check(list(true).some(x=>x.id===b.ref),'Kies een challenge');
    if(b.kind==='metric')check(typeof b.ref==='string'&&Object.hasOwn(goalMetrics,b.ref),'Kies een meting');
    check(old||one('SELECT count(*) AS n FROM goals WHERE year=?',year).n<12,'Je hebt al 12 doelen. Verwijder er eerst een.');
    const unit=b.kind==='manual'?line(b.unit||'keer',20,'Houd de eenheid kort'):b.kind==='metric'?goalMetrics[b.ref]:b.kind==='level'?'level':'keer';
    const before=old?JSON.parse(old.data):{};
    const id=old?b.id:'g-'+randomBytes(5).toString('hex');
    const data=JSON.stringify({label,skill:b.skill,kind:b.kind,ref:['challenge','metric'].includes(b.kind)?b.ref:null,target:b.target,unit,
      value:b.kind==='manual'?before.value??0:0});
    db.prepare('INSERT INTO goals VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id,year,data);
    return {id};
  }
  function stepGoal(id,value,today=local()[0]){
    const row=one('SELECT year,data FROM goals WHERE id=?',String(id));
    check(row,'Onbekend doel',404);
    yearOk(row.year,today);
    const g=JSON.parse(row.data);
    check(g.kind==='manual','Atlas houdt dit doel zelf bij');
    check(!season(row.year,today).startsIn,'Dit seizoen is nog niet begonnen');
    check(number(value,100000000),'Vul een getal in');
    db.prepare('UPDATE goals SET data=? WHERE id=?').run(JSON.stringify({...g,value}),id);
    return {id,value};
  }
  function removeGoal(id,today=local()[0]){
    const row=one('SELECT year FROM goals WHERE id=?',String(id));
    check(row,'Onbekend doel',404);
    yearOk(row.year,today);
    db.prepare('DELETE FROM goals WHERE id=?').run(id);
    return {id};
  }

  function bingo(year,today=local()[0]){
    if(year===betaYear)return null;
    const own=new Map(all('SELECT pos,label,day FROM bingo WHERE year=?',year).map(r=>[r.pos,r]));
    const started=!season(year,today).startsIn;
    const squares=starter.map((label,pos)=>pos===centre?{pos,label:seasonName(year),free:true,day:started?year+'-01-01':null}:
      {pos,label:own.get(pos)?.label??label,day:own.get(pos)?.day??null});
    const full=started?lines.map((cells,i)=>({i,cells,day:cells.every(p=>squares[p].day)?cells.map(p=>squares[p].day).sort().at(-1):null})).filter(l=>l.day):[];
    return {year,squares,lines:full,done:squares.filter(s=>s.day&&!s.free).length,total:24};
  }
  function setBingo({year,pos,label,done},today=local()[0]){
    yearOk(year,today);
    check(year!==betaYear,'De bingokaart begint in Season 2027');
    check(number(pos,24)&&pos!==centre,'Onbekend vakje');
    const now=bingo(year,today).squares[pos];
    let next={label:now.label,day:now.day};
    if(label!==undefined){
      check(!now.day,'Dit vakje is al gehaald');
      next.label=line(label,40,'Houd het vakje op maximaal 40 tekens');
    }
    if(done!==undefined){
      check(typeof done==='boolean','Ongeldige keuze');
      check(!done||!season(year,today).startsIn,'Dit seizoen is nog niet begonnen');
      next.day=done?now.day??today:null;
    }
    db.prepare('INSERT OR REPLACE INTO bingo VALUES(?,?,?,?)').run(year,pos,next.label,next.day);
    return {pos,...next};
  }

  // Wat je hier schrijft blijft dicht tot 31 december. De server geeft de tekst eerder ook niet prijs.
  function capsule(year,today=local()[0]){
    const rows=all('SELECT kind,text,created FROM capsule WHERE year=? ORDER BY id',year);
    const open=today>=year+'-12-31';
    return {year,opens:year+'-12-31',open,letters:rows.filter(r=>r.kind==='brief').length,guesses:rows.filter(r=>r.kind==='voorspelling').length,
      items:open?rows.map(r=>({...r})):null};
  }
  function addCapsule({year,kind,text},today=local()[0]){
    yearOk(year,today);
    check(today<year+'-12-31','Deze tijdcapsule is al open');
    check(['brief','voorspelling'].includes(kind),'Kies een brief of een voorspelling');
    check(typeof text==='string'&&text.trim().length>0&&text.length<=4000,'Schrijf een tekst van maximaal 4000 tekens');
    check(one('SELECT count(*) AS n FROM capsule WHERE year=?',year).n<50,'Deze tijdcapsule is vol');
    db.prepare('INSERT INTO capsule(year,kind,text,created) VALUES(?,?,?,?)').run(year,kind,text.trim(),today);
    return capsule(year,today);
  }

  function records(year,today=local()[0]){
    const [from,to]=bounds(year),out=[];
    const best=one(`SELECT day,sum(xp) AS n FROM (SELECT day,xp FROM latest WHERE action='done' UNION ALL SELECT day,xp FROM awards)
      WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY n DESC,day LIMIT 1`,from,to);
    if(best)out.push({label:'Meeste XP op één dag',value:best.n,unit:'XP',day:best.day});
    const streak=run(all("SELECT DISTINCT day FROM latest WHERE action='done' AND day BETWEEN ? AND ? ORDER BY day",from,to).map(r=>r.day));
    if(streak.longest)out.push({label:'Langste reeks',value:streak.longest,unit:streak.longest===1?'dag':'dagen',day:streak.end,running:streak.end>=add(today,-1)});
    const days=[...facts(from,today<to?today:to)];
    const top=(label,unit,pick)=>{
      const hit=days.map(([day,f])=>({day,value:pick(f)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value)[0];
      if(hit)out.push({label,unit,...hit});
    };
    top('Meeste stappen','stappen',f=>f.c.steps);
    top('Langste nacht','minuten',f=>f.c.sleepMinutes);
    top('Verste dag','km',f=>evidence.distance.read(f.m,f.c)?.value);
    top('Zwaarste training','kg',f=>f.m.hevy?.volumeKg);
    return out;
  }
  function archive(today=local()[0]){
    return all("SELECT DISTINCT substr(day,1,4) AS year FROM latest WHERE action='done' ORDER BY year DESC").map(({year})=>{
      const xp=xpBetween(...bounds(year)),n=level(xp).level;
      const best=one("SELECT skill,sum(xp) AS n FROM latest WHERE action='done' AND day BETWEEN ? AND ? GROUP BY skill ORDER BY n DESC LIMIT 1",...bounds(year));
      return {year,name:seasonName(year),xp,level:n,rank:rankOf(n).name,title:skills[best?.skill]?.title??null,current:year===today.slice(0,4),
        completed:one("SELECT count(*) AS n FROM latest WHERE action='done' AND day BETWEEN ? AND ?",...bounds(year)).n};
    });
  }

  // Wat je nu verdiend hebt met doelen en bingo. In januari telt december nog mee voor late metingen.
  const open=today=>today.slice(5,7)==='01'?[String(today.slice(0,4)-1),today.slice(0,4)]:[today.slice(0,4)];
  function earned(today){
    const out=[];
    for(const year of open(today)){
      const s=season(year,today),day=today<s.end?today:s.end;
      for(const g of goals(year,today))if(g.status==='done')out.push({id:'goal:'+year+':'+g.id,kind:'goal',day,xp:rewards.goal,skill:g.skill});
      const card=bingo(year,today);
      for(const q of card?.squares??[])if(q.day&&!q.free)out.push({id:'bingo:'+year+':'+q.pos,kind:'bingo',day:q.day,xp:rewards.bingo,skill:null});
      for(const l of card?.lines??[])out.push({id:'line:'+year+':'+l.i,kind:'line',day:l.day,xp:rewards.bingoLine,skill:null});
    }
    return out;
  }
  return {goals,saveGoal,stepGoal,removeGoal,bingo,setBingo,capsule,addCapsule,records,archive,earned,open,xpBetween};
}
// Je reeks mag één dag per week overslaan: een rustdag. Vandaag telt pas mee als je iets afrondt.
export function streak(days,today){
  const have=new Set(days),rest=[],used=new Set();
  let at=have.has(today)?today:add(today,-1),n=0;
  while(true){
    if(have.has(at)){n++;at=add(at,-1);continue;}
    const week=monday(at);
    if((n||at===add(today,-1))&&!used.has(week)&&have.has(add(at,-1))){used.add(week);rest.push(at);at=add(at,-1);continue;}
    break;
  }
  return {days:n,rest};
}
export function run(days){
  let longest=0,now=0,previous=null,end=null;
  for(const d of days){
    now=previous&&add(previous,1)===d?now+1:1;
    if(now>=longest){longest=now;end=d;}
    previous=d;
  }
  return {longest,end,last:previous,current:now};
}
export function byWeek(days){
  const out=new Map();
  for(const d of days)out.set(monday(d),(out.get(monday(d))??0)+1);
  return out;
}
