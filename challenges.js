import {randomBytes} from 'node:crypto';
import {add,check,line,local,number} from './base.js';
import {evidence,seasonStart,betaYear,skills,xpByEffort} from './rules.js';

// Aanvulling op de drie routines uit routines.json.
const extra={
  // Reistijd is een enkele reis. Na afloop komt er tijd bij voor omkleden en douchen.
  gym:{minutes:75,travel:15,prep:15,verify:{metric:'strength',min:1}},
  build:{minutes:30,verify:{metric:'code',min:1}},
  learn:{minutes:10,verify:{metric:'questions',min:10}}
};
// Wat je concreet doet. Zonder eigen tekst zegt Atlas wanneer de challenge telt.
const steps={
  strength:()=>'Doe je training en log hem in Hevy of Strava.',
  sport:()=>'Ga sporten en log het in Hevy of Strava.',
  distance:n=>'Leg minstens '+n+' km af en log het in Strava.',
  steps:n=>'Zet minstens '+n.toLocaleString('nl-NL')+' stappen.',
  sleep:n=>'Slaap minstens '+Math.floor(n/60)+' u'+(n%60?' '+n%60+' min':'')+'.',
  code:()=>'Werk aan je project en push je code naar GitHub.',
  questions:n=>'Beantwoord minstens '+n+' vragen.',
  study:n=>'Studeer minstens '+n+' minuten.'
};
export const task=r=>r.todo||steps[r.verify?.metric]?.(r.verify.min)||'Neem er '+(r.minutes%60?r.minutes+' minuten':r.minutes/60+' uur')+' voor en vink hem daarna af.';
const spread=n=>[Math.max(1,n-1),n,Math.min(7,n+1)]; // druk, normaal, rustig

export function challenges(db,storage,base,context){
  db.exec(`CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY,data TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0,created TEXT DEFAULT CURRENT_TIMESTAMP);`);
  const write=db.prepare('INSERT INTO challenges(id,data,archived) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,archived=excluded.archived');
  function list(everything=false){
    const own=new Map(db.prepare('SELECT id,data,archived FROM challenges ORDER BY rowid').all()
      .map(r=>[r.id,{...JSON.parse(r.data),id:r.id,archived:r.archived===1}]));
    const out=base().routines.map(r=>{
      const item={cadence:'week',minutes:30,travel:0,prep:0,verify:null,since:seasonStart(betaYear),...extra[r.id],effort:2,...r,...own.get(r.id)};
      own.delete(r.id);
      return item;
    });
    out.push(...[...own.values()].filter(x=>x.label).map(x=>({travel:0,prep:0,...x,custom:true})));
    for(const r of out)r.task=task(r);
    return everything?out:out.filter(x=>!x.archived);
  }
  function save(b,today=local()[0]){
    const old=b.id===undefined?null:list(true).find(x=>x.id===b.id);
    check(b.id===undefined||old,'Onbekende challenge',404);
    const label=line(b.label,60,'Geef een naam van maximaal 60 tekens');
    check(typeof b.skill==='string'&&Object.hasOwn(skills,b.skill),'Kies een skill');
    check([1,2,3].includes(b.effort),'Kies een moeilijkheid');
    check(['day','week'].includes(b.cadence),'Kies elke dag of per week');
    check(b.cadence==='day'||number(b.times,7)&&b.times>0,'Kies 1 tot en met 7 keer per week');
    check(number(b.minutes,600)&&b.minutes>0,'Kies een duur van 1 tot en met 600 minuten');
    const around=(value,before)=>{const n=value===undefined?before??0:value;check(number(n,180),'Kies een reistijd en omkleedtijd van maximaal 180 minuten');return n;};
    const travel=around(b.travel,old?.travel),prep=around(b.prep,old?.prep);
    const todo=b.todo===undefined?old?.todo??'':b.todo===''?'':line(b.todo,140,'Beschrijf in maximaal 140 tekens wat je gaat doen');
    let verify=null;
    if(b.metric){
      check(typeof b.metric==='string'&&Object.hasOwn(evidence,b.metric),'Onbekende controle');
      check(number(b.min,evidence[b.metric].max)&&b.min>0,'Kies een minimum van 1 tot en met '+evidence[b.metric].max);
      verify={metric:b.metric,min:b.min};
    }
    check(old||list().length<40,'Je hebt al 40 actieve challenges. Archiveer er eerst een.');
    const keep=old&&JSON.stringify(old.verify)===JSON.stringify(verify);
    const id=old?.id??'c-'+randomBytes(5).toString('hex');
    write.run(id,JSON.stringify({label,skill:b.skill,effort:b.effort,xp:old?.effort===b.effort?old.xp:xpByEffort[b.effort],
      cadence:b.cadence,minutes:b.minutes,travel,prep,verify,todo,
      // Een nieuwe controle telt vanaf vandaag, zodat je niet met terugwerkende kracht XP krijgt.
      since:keep?old.since:today,
      targets:b.cadence==='day'?[7,7,7]:old?.cadence==='week'&&old.targets[1]===b.times?old.targets:spread(b.times)}),old?.archived?1:0);
    return list(true).find(x=>x.id===id);
  }
  function archive(id,archived){
    const item=list(true).find(x=>x.id===id);
    check(item&&typeof archived==='boolean','Onbekende challenge',404);
    check(archived||!item.archived||list().length<40,'Je hebt al 40 actieve challenges. Archiveer er eerst een.');
    const data=db.prepare('SELECT data FROM challenges WHERE id=?').get(id)?.data??'{}';
    write.run(id,data,archived?1:0);
    return list(true).find(x=>x.id===id);
  }
  function proof(item,metrics,c){
    if(!item.verify||!Object.hasOwn(evidence,item.verify.metric))return null;
    const hit=evidence[item.verify.metric].read(metrics,c);
    return {value:hit?.value??null,via:hit?.via??null,ok:hit!=null&&hit.value>=item.verify.min};
  }
  // Vinkt af wat je koppelingen aantonen. Per challenge en dag hooguit één keer,
  // dus als jij het terugdraait blijft het open.
  function verify(today=local()[0],live={}){
    const added=[];
    const insert=db.prepare("INSERT INTO log(day,routine,action,reason,xp,skill) VALUES(?,?,'done',?,?,?)");
    const before=db.prepare("SELECT 1 FROM log WHERE day=? AND routine=? AND reason LIKE 'auto:%'");
    const last=db.prepare('SELECT action FROM log WHERE day=? AND routine=? ORDER BY seq DESC LIMIT 1');
    const items=list().filter(x=>x.verify);
    for(let i=0;i<30&&items.length;i++){
      const d=add(today,-i),metrics=storage.daily(d),c={...context(d),...(i?{}:live)};
      for(const item of items){
        if(item.since>d)continue;
        const p=proof(item,metrics,c);
        if(!p?.ok||last.get(d,item.id)?.action==='done'||before.get(d,item.id))continue;
        insert.run(d,item.id,'auto:'+p.via,item.xp,item.skill);
        added.push({day:d,id:item.id,label:item.label,xp:item.xp,via:p.via});
      }
    }
    return added;
  }
  return {list,save,archive,proof,verify};
}
