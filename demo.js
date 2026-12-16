import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {open,config,local} from './store.js';
import {add,monday} from './base.js';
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
function agenda(from){
  const sources=['Persoonlijk','School en stage','Sport'].map((name,i)=>({id:'demo-'+i,name,busy:true,events:[]}));
  for(let i=0;i<7;i++){
    const d=add(from,i),start=midnight(d);
    for(const [title,a,b,s] of week[(new Date(d).getUTCDay()+6)%7])sources[s].events.push({title,start:start+a*3600000,end:start+b*3600000});
  }
  return {sources,warnings:[]};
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
  const server=api(db,randomBytes(32).toString('hex'),{status:()=>({sources}),agenda:d=>agenda(monday(d))},'demo');
  server.once('close',()=>db.close());
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=preview();
  server.once('error',e=>{console.error(e.code==='EADDRINUSE'?'Poort 8793 is al bezet. Sluit de vorige demo.':e.message);process.exitCode=1;});
  server.listen(8793,'127.0.0.1',()=>console.log('Atlas Demo met fictieve gegevens op http://127.0.0.1:8793'));
}
