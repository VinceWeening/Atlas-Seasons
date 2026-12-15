import {add,check,local,monday,number} from './base.js';

// Weekplan: jij kiest een modus, Atlas rekent de doelen uit. Zonder keuze volgen je doelen je agenda.
export const modes=['push','balanced','recovery','vacation','custom'];
// index: 0 druk, 1 normaal, 2 rustig. Herstel ligt nooit boven gewoon en push nooit eronder.
export function weekGoal(mode,r,index){
  const normal=r.targets[index];
  if(mode==='vacation')return 0;
  if(mode==='push')return r.targets[Math.min(2,index+1)];
  if(mode!=='recovery')return normal;
  const light=(r.effort??2)<=1;
  return Math.min(normal,r.cadence==='day'?(light?5:3):light?r.targets[0]:Math.min(1,r.targets[0]));
}
const text=m=>Math.floor(m/60)+' u'+(m%60?' '+m%60+' min':'');
const mean=list=>list.length<2?null:Math.round(list.reduce((a,b)=>a+b,0)/list.length);

export function weekplans(db,{list,context,settings,agenda,plan,record,today:dayOf}){
  db.exec('CREATE TABLE IF NOT EXISTS weekplans(week TEXT PRIMARY KEY,mode TEXT NOT NULL,goals TEXT NOT NULL,made TEXT NOT NULL);');
  function get(week){
    const row=db.prepare('SELECT mode,goals FROM weekplans WHERE week=?').get(week);
    return row?{mode:row.mode,goals:JSON.parse(row.goals)}:null;
  }
  // Een doel geldt zolang de challenge zelf niet is aangepast.
  const goal=(choice,r)=>{const g=choice?.goals[r.id];return g&&g.base===r.targets.join()?g.n:null;};
  function advice(week,today){
    const {known,minutes,index}=agenda(week),c=settings(),reasons=[];
    reasons.push(!known?'Je agenda is voor deze week nog niet bekend. Atlas houdt daarom normale doelen aan.':
      'Je agenda bevat '+text(Math.round(minutes/30)*30)+' aan afspraken. '+['Dat is druk, dus Atlas stelt iets lagere doelen voor.','Dat is een gewone week.','Dat is rustig, dus er is ruimte voor iets extra’s.'][index]);
    const days=[1,2,3].map(i=>context(add(today,-i)));
    const sleep=mean(days.map(x=>x.sleepMinutes).filter(Number.isInteger)),battery=mean(days.map(x=>x.bodyBattery).filter(Number.isInteger));
    const tired=sleep!=null&&sleep<c.shortSleepMinutes?'Je sliep de laatste nachten gemiddeld '+text(sleep)+'.':battery!=null&&battery<=c.lowEnergy?'Je Body Battery was de laatste dagen gemiddeld '+battery+'.':'';
    if(tired)return {mode:'recovery',reasons:[...reasons,tired+' Daarom stelt Atlas een herstelweek voor.']};
    // De vorige week kan nog lopen. Dan telt alleen wat je tot nu toe gedaan kon hebben.
    const before=add(week,-7),share=Math.min(1,(Math.max(0,(Date.parse(today)-Date.parse(before))/86400000))/7);
    const rows=plan(before).routines.filter(r=>r.target>0&&Math.floor(r.target*share)>0),hit=rows.filter(r=>r.count>=Math.floor(r.target*share)).length;
    const done=rows.some(r=>r.count>0);
    const goals=hit+' van de '+rows.length+(rows.length===1?' weekdoel':' weekdoelen'),past=share<1?'Deze week lig je bij '+goals+' op schema.':'De week ervoor haalde je '+goals+'.';
    if(done&&index>0&&hit/rows.length>=.8)return {mode:'push',reasons:[...reasons,past+' Je kunt een stap extra aan.']};
    if(done)reasons.push(past);
    return {mode:'balanced',reasons};
  }
  function view(week,today=local()[0]){
    check(monday(week)===week,'Kies een maandag');
    const choice=get(week),p=plan(week),{index}=agenda(week);
    const days=Array.from({length:7},(_,i)=>add(week,i));
    return {week,now:today,open:add(week,6)>=today,choice:choice?.mode??null,proposal:advice(week,today),
      knownDays:p.knownDays,busyMinutes:p.busyMinutes,level:p.mode,
      days:days.map(d=>({date:d,busy:context(d).busyMinutes??null})),
      planned:days.flatMap(d=>dayOf(d).filter(x=>x.action==='accept'||x.action==='done').map(x=>({date:d,routine:x.routine,at:x.at,action:x.action}))),
      routines:p.routines.map(({id,label,skill,xp,effort,cadence,minutes,count,target})=>({id,label,skill,xp,effort,cadence,minutes,count,target,
        goals:Object.fromEntries(modes.slice(0,4).map(m=>[m,weekGoal(m,list().find(r=>r.id===id),index)]))}))};
  }
  function choose(b,today=local()[0]){
    const now=monday(today);
    check([now,add(now,7)].includes(b.week),'Je kunt alleen deze en de volgende week plannen');
    check(b.mode===null||modes.includes(b.mode),'Kies een weekmodus');
    const items=b.items??[];
    check(Array.isArray(items)&&items.length<=60,'Ongeldig weekplan');
    const routines=list(),{index}=agenda(b.week),goals={};
    if(b.mode)for(const r of routines){
      const n=b.mode==='custom'?b.goals?.[r.id]??r.targets[index]:weekGoal(b.mode,r,index);
      check(number(n,7),'Kies 0 tot en met 7 keer per week');
      goals[r.id]={n,base:r.targets.join()};
    }
    for(const i of items)check(i&&typeof i.date==='string'&&i.date>=today&&i.date>=b.week&&i.date<=add(b.week,6)&&monday(i.date)===b.week&&
      typeof i.at==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(i.at)&&routines.some(r=>r.id===i.routine),'Controleer de ingeplande challenges');
    db.exec('BEGIN IMMEDIATE');
    try{
      if(b.mode)db.prepare('INSERT OR REPLACE INTO weekplans VALUES(?,?,?,?)').run(b.week,b.mode,JSON.stringify(goals),today);
      else db.prepare('DELETE FROM weekplans WHERE week=?').run(b.week);
      for(const i of items)if(dayOf(i.date).find(x=>x.routine===i.routine)?.action!=='done')
        record({date:i.date,routine:i.routine,action:'accept',reason:'om '+i.at});
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    return view(b.week,today);
  }
  return {get,goal,view,choose};
}
