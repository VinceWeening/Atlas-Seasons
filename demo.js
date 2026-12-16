import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {open,config,local} from './store.js';
import {add,check,day,line,monday} from './base.js';
import {moment,period} from './own.js';
import {midnight} from './collect/providers.js';
import {api} from './server.js';

// Fictieve agenda. Per weekdag: titel, begin, einde, agenda.
const week=[
  [['College algoritmen',9,11,1],['Projectwerk',13,16,1]],
  [['Werk',10,14,0],['Tennis',19,20.5,2]],
  [['College databases',11,13,1],['Lunch met Sam',13,14,0],['Werk',17,21,0]],
  [['Stage',9,17,1]],
  [['Stage',9,16,1],['Werk',17.5,22,0]],
  [['Werk',16,22,0]],
  [['Koffie bij oma',14,16,0]]
];
// School is een abonnement, dus die afspraken staan vast. De rest kun je aanpassen, tot je de demo opnieuw start.
function calendars(){
  const weeks=new Map(),added=[];
  const names=['Persoonlijk','School en stage','Sport'];
  function rows(from){
    if(!weeks.has(from))weeks.set(from,Array.from({length:7},(_,i)=>add(from,i)).flatMap(d=>week[(new Date(d).getUTCDay()+6)%7]
      .map(([title,a,b,s],i)=>({id:d+'-'+i,source:s,title,start:moment(d,a*60),end:moment(d,b*60)}))));
    return weeks.get(from);
  }
  function agenda(from){
    const a=midnight(from),b=midnight(add(from,7));
    // Wat je naar een andere week verschuift, komt daar ook terecht.
    const all=[rows(add(from,-7)),rows(from),rows(add(from,7)),added].flat().filter(e=>e.start<b&&e.end>a);
    return {sources:names.map((name,i)=>({id:'demo-'+i,kind:i===1?'feed':'google',name,busy:true,owner:i!==1,edit:i!==1,
      events:all.filter(e=>e.source===i).map(({source,...e})=>e).sort((x,y)=>x.start-y.start)})),warnings:[]};
  }
  function edit(b){
    const i=names.findIndex((_,i)=>'demo-'+i===b.source);
    check(i>=0&&i!==1,'Deze agenda kun je alleen bekijken. Het is een abonnement.',403);
    const at=b.date===undefined?{}:(({start,stop})=>({start:moment(day(b.date),start),end:moment(b.date,stop)}))(period(b));
    if(b.action==='add'){const id='extra-'+added.length;added.push({id,source:i,title:line(b.title,200,'Geef een titel'),...at});return {ok:true,id};}
    const list=[added,...weeks.values()].find(l=>l.some(e=>e.id===b.id&&e.source===i)),e=list?.find(e=>e.id===b.id);
    check(e,'Deze afspraak bestaat niet meer',404);
    if(b.action==='remove')list.splice(list.indexOf(e),1);
    else Object.assign(e,at,b.title===undefined?{}:{title:line(b.title,200,'Geef een titel')});
    return {ok:true};
  }
  return {agenda:d=>agenda(monday(d)),edit};
}
// Een ledpaneel dat niet bestaat, zodat je de knoppen kunt proberen.
function fakePanel(){
  let s={xp:true,party:true,on:false};
  const info=()=>({linked:true,...s,status:s.on?'ok':'uit'});
  return {info,edit(b){s={...s,xp:b.xp===true,party:b.party===true};return info();},async power(b){s.on=b.on===true;return info();},async test(){return info();},soon(){}};
}
// No collector, settings, credentials or on-disk database in preview mode.
export function preview(){
  const rules=config('routines.json');
  const db=open(':memory:',()=>rules);
  const today=local()[0],year=today.slice(0,4);
  const walk=db.quests.save({label:'10.000 stappen',skill:'Endurance',effort:1,cadence:'day',minutes:60,todo:'Na het eten een rondje door het park',metric:'steps',min:10000},add(today,-34));
  const read=db.quests.save({label:'20 minuten lezen',skill:'Knowledge',effort:1,cadence:'day',minutes:20,todo:'Twee hoofdstukken uit je boek, telefoon weg'},add(today,-34));
  const friends=db.quests.save({label:'Iets doen met vrienden',skill:'Social',effort:2,cadence:'week',times:1,minutes:120,todo:'Samen koken of naar de film'},add(today,-34));
  for(let i=-34;i<=13;i++){
    const date=add(today,i),n=i+35,weekday=(new Date(date).getUTCDay()+6)%7;
    db.storage.ingest('calendar',{[date]:{busyMinutes:[300,330,420,480,660,360,120][weekday]}},{});
    if(i>0)continue;
    db.storage.ingest('home',{[date]:{
      steps:i===0?6840:3400+n*1499%9700,
      sleepMinutes:395+n*41%125,bodyBattery:i===0?82:42+n*13%52
    }},{});
    if(i<0&&[0,2,5].includes(weekday))db.storage.ingest('hevy',{[date]:{workouts:1,volumeKg:6200+n*211,sets:18,reps:150,trainingSeconds:3900}},{});
    if(i<=0&&n%3)db.storage.ingest('github',{events:[[date,String(1000+n),'PushEvent']]},{});
    if(i<0){
      db.record({date,routine:'learn',action:n%4?'done':'defer'});
      if(n%3)db.record({date,routine:read.id,action:'done'});
      if(weekday===5)db.record({date,routine:friends.id,action:'done'});
      db.settle(date);
    }
  }
  const next=String(Number(year)+1);
  for(const [y,label,skill,kind,ref,target,unit] of [
    [year,'Level 10 halen','Discipline','level',null,10],
    [year,'12 krachttrainingen','Strength','metric','strength',12],
    [year,'Drie boeken lezen','Knowledge','manual',null,3,'boeken'],
    [next,'100 krachttrainingen','Strength','metric','strength',100],
    [next,'Halve marathon lopen','Endurance','manual',null,1,'race'],
    [next,'12 boeken lezen','Knowledge','manual',null,12,'boeken']
  ])db.play.saveGoal({year:y,label,skill,kind,ref,target,unit});
  const books=db.play.goals(year).find(g=>g.kind==='manual');
  if(year!=='2026'||today>='2026-12-01')db.play.stepGoal(books.id,1);
  // Twee momenten staan al op de planning, met wat er precies gebeurt.
  const soon=add(today,1);
  db.record({date:soon,routine:read.id,action:'accept',reason:'om 21:15'});
  db.record({date:soon,routine:'learn',action:'accept',reason:'om 08:15'});
  db.weekly.move({date:soon,routine:'learn',note:'Tien vragen over databases'});
  db.settle(today,{steps:6840});
  // Eén achievement blijft ongezien, zodat je de onthulling kunt bekijken.
  db.seen(db.medals.overview().filter(a=>a.fresh).map(a=>a.id).slice(0,-1));
  const on=at=>({enabled:true,success:new Date(Date.now()-at*60000).toISOString(),rows:7});
  const sources={calendar:on(4),home:on(1),hevy:on(22),github:on(22),garmin:{enabled:false},strava:{enabled:false},spotify:{enabled:false}};
  const server=api(db,randomBytes(32).toString('hex'),{status:()=>({sources}),...calendars()},'demo',null,null,fakePanel());
  server.once('close',()=>db.close());
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=preview();
  server.once('error',e=>{console.error(e.code==='EADDRINUSE'?'Poort 8793 is al bezet. Sluit de vorige demo.':e.message);process.exitCode=1;});
  server.listen(8793,'127.0.0.1',()=>console.log('Atlas Demo met fictieve gegevens op http://127.0.0.1:8793'));
}
