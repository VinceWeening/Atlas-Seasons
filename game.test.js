import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config,open} from './store.js';
import {add} from './base.js';
import {cost,level,rankOf,season,totalFor} from './rules.js';
import {applyRestore,backups,daily} from './backup.js';

const rules=config('routines.json');
const fresh=()=>open(':memory:',()=>rules);
const walk={label:'Wandelen',skill:'Endurance',effort:1,cadence:'day',minutes:30,metric:'steps',min:10000};
const medal=(db,id,today)=>db.medals.overview(today).find(a=>a.id===id);

test('levels lopen op en de rang volgt het level',()=>{
  assert.deepEqual([cost(1),cost(10),cost(28),cost(60)],[300,1200,3000,3000]);
  assert.deepEqual(level(0),{level:1,into:0,need:300});
  assert.deepEqual(level(299),{level:1,into:299,need:300});
  assert.deepEqual(level(300),{level:2,into:0,need:400});
  assert.equal(level(totalFor(20)).level,20);
  assert.equal(level(totalFor(20)-1).level,19);
  assert.deepEqual([1,9,10,20,70,200].map(n=>rankOf(n).name),['Brons','Brons','Zilver','Goud','Mythic','Mythic']);
});

test('Season 0 is december 2026 en Season 2027 heeft vier chapters',()=>{
  const zero=season('2026','2026-12-15'),next=season('2027','2026-12-15');
  assert.deepEqual([zero.name,zero.days,zero.day,zero.left],['Season 0',31,15,16]);
  assert.deepEqual([next.name,next.days,next.day,next.startsIn],['Season 2027',365,0,17]);
  assert.equal(season('2027','2027-04-01').chapters.find(c=>c.current).name,'Outside Again');
});

test('een meting vinkt af, telt één keer en respecteert jouw correctie',()=>{
  const db=fresh(),today='2026-12-14';
  const item=db.quests.save(walk,'2026-12-10');
  db.storage.ingest('home',{'2026-12-09':{steps:12000},'2026-12-12':{steps:11000},'2026-12-13':{steps:9999}},{});
  const added=db.settle(today);
  // 9 december ligt vóór de aanmaak, 13 december haalt het minimum niet.
  assert.deepEqual(added.map(a=>[a.day,a.id,a.via]),[['2026-12-12',item.id,'meting']]);
  assert.equal(db.settle(today).length,0);
  assert.equal(db.today('2026-12-12').current.find(x=>x.routine===item.id).via,'meting');
  db.record({date:'2026-12-12',routine:item.id,action:'undo'});
  assert.equal(db.settle(today).length,0);
  assert.equal(db.today('2026-12-12').current.find(x=>x.routine===item.id).action,'undo');
  assert.throws(()=>db.record({date:'2026-12-12',routine:item.id,action:'done',reason:'auto:Hevy'}),/Ongeldige/);
  // Live stappen van vandaag tellen mee zonder dat ze zijn opgeslagen.
  assert.deepEqual(db.settle(today,{steps:10500}).map(a=>a.day),[today]);
  db.close();
});

test('dezelfde training in Hevy en Strava telt één keer',()=>{
  const db=fresh(),day='2026-12-08';
  db.storage.ingest('hevy',{[day]:{workouts:1,volumeKg:5000}},{});
  db.storage.ingest('strava',{[day]:{activities:1,sport_WeightTraining:1,distanceM:0}},{});
  assert.deepEqual(db.settle('2026-12-09').map(a=>a.id),['gym']);
  assert.equal(db.play.goals('2026','2026-12-09').length,0);
  db.play.saveGoal({year:'2026',label:'Trainen',skill:'Strength',kind:'metric',ref:'strength',target:1},'2026-12-09');
  assert.equal(db.play.goals('2026','2026-12-09')[0].value,1);
  db.close();
});

test('eigen challenges: controleren, aanpassen en archiveren',()=>{
  const db=fresh();
  for(const bad of [{...walk,label:' '},{...walk,skill:'Koken'},{...walk,effort:4},{...walk,cadence:'week',times:0},{...walk,minutes:0},{...walk,min:0},{...walk,metric:'constructor'}])
    assert.throws(()=>db.quests.save(bad,'2026-12-10'));
  const item=db.quests.save({...walk,cadence:'week',times:3},'2026-12-10');
  assert.deepEqual([item.targets,item.xp,item.custom],[[2,3,4],25,true]);
  db.record({date:'2026-12-11',routine:item.id,action:'done'});
  const changed=db.quests.save({id:item.id,label:'Lang wandelen',skill:'Endurance',effort:3,cadence:'week',times:2,minutes:60,metric:'steps',min:15000},'2026-12-12');
  assert.deepEqual([changed.label,changed.xp,changed.since],['Lang wandelen',100,'2026-12-12']);
  assert.equal(db.wrapped('2026').xp,25); // eerder verdiende XP verandert niet mee
  db.quests.archive(item.id,true);
  assert.equal(db.today('2026-12-12').week.routines.some(r=>r.id===item.id),false);
  assert.throws(()=>db.record({date:'2026-12-12',routine:item.id,action:'done'}),/Onbekende/);
  assert.equal(db.wrapped('2026').completed,1);
  db.quests.archive(item.id,false);
  assert.equal(db.quests.list().some(r=>r.id===item.id),true);
  // Een vaste routine uit routines.json kun je ook aanpassen.
  assert.equal(db.quests.save({id:'learn',label:'Vijf vragen',skill:'Knowledge',effort:1,cadence:'day',minutes:5}).label,'Vijf vragen');
  assert.equal(db.quests.list().length,rules.routines.length+1);
  db.close();
});

test('jaardoelen geven één keer XP en draaien mee terug',()=>{
  const db=fresh(),today='2026-12-14';
  const {id}=db.play.saveGoal({year:'2026',label:'Drie boeken',skill:'Knowledge',kind:'manual',target:3,unit:'boeken'},today);
  assert.equal(db.play.goals('2026',today)[0].status,'new');
  db.play.stepGoal(id,1,today);
  assert.equal(db.play.goals('2026',today)[0].status,'behind');
  db.play.stepGoal(id,3,today);db.settle(today);db.settle(today);
  const goalXP=()=>db.play.earned(today).filter(a=>a.kind==='goal').length;
  assert.equal(goalXP(),1);
  const before=db.wrapped('2026').bonus;
  assert.ok(before>=500);
  db.play.stepGoal(id,2,today);db.settle(today);
  assert.equal(before-db.wrapped('2026').bonus,700); // doel (500) en het achievement van vandaag (200)
  assert.throws(()=>db.play.saveGoal({year:'2031',label:'x',skill:'Social',kind:'manual',target:1},today),/seizoen/);
  const next=db.play.saveGoal({year:'2027',label:'Level 30',skill:'Discipline',kind:'level',target:30},today);
  assert.equal(db.play.goals('2027',today)[0].status,'later');
  assert.throws(()=>db.play.stepGoal(next.id,2,today),/zelf bij/);
  db.close();
});

test('bingo en tijdcapsule houden zich aan het seizoen',()=>{
  const db=fresh(),before='2026-12-14',after='2027-01-10';
  assert.equal(db.play.bingo('2026',before),null);
  db.play.setBingo({year:'2027',pos:0,label:'Sauna'},before);
  assert.throws(()=>db.play.setBingo({year:'2027',pos:0,done:true},before),/nog niet begonnen/);
  assert.throws(()=>db.play.setBingo({year:'2027',pos:12,done:true},after),/Onbekend/);
  for(const pos of [10,11,13,14])db.play.setBingo({year:'2027',pos,done:true},after);
  assert.equal(db.play.bingo('2027',after).lines.length,1);
  db.settle(after);
  assert.equal(db.wrapped('2027').bonus>=4*150+500,true);
  assert.equal(medal(db,'bingo',after).day,after);

  db.play.addCapsule({year:'2027',kind:'brief',text:'Geheim'},after);
  const closed=db.play.capsule('2027','2027-12-30');
  assert.equal(closed.letters,1);
  assert.equal(JSON.stringify(closed).includes('Geheim'),false);
  assert.equal(db.play.capsule('2027','2027-12-31').items[0].text,'Geheim');
  assert.throws(()=>db.play.addCapsule({year:'2027',kind:'brief',text:'Te laat'},'2027-12-31'),/al open/);
  db.close();
});

test('op 1 januari begint je seizoenslevel opnieuw en loopt lifetime door',()=>{
  const db=fresh();
  for(let i=0;i<7;i++)db.storage.ingest('hevy',{[add('2026-12-25',i)]:{workouts:1}},{});
  db.settle('2026-12-31');
  const old=db.wrapped('2026');
  assert.ok(old.level>1);
  assert.deepEqual([db.wrapped('2027').xp,db.wrapped('2027').level],[0,1]);
  assert.equal(db.game('2027-01-01').level,1);
  assert.equal(db.game('2027-01-01').lifetime.xp,old.xp);
  // Een training van 31 december die later binnenkomt, telt nog mee in het oude seizoen.
  db.storage.ingest('github',{events:[['2026-12-31','1','PushEvent']]},{});
  db.settle('2027-01-02');
  assert.equal(db.wrapped('2026').completed,old.completed+1);
  assert.equal(db.wrapped('2027').completed,0);
  db.storage.ingest('hevy',{'2027-01-03':{workouts:1}},{});
  db.settle('2027-01-03');
  assert.equal(db.wrapped('2027').completed,1);
  assert.equal(db.play.archive('2027-01-03').length,2);
  db.close();
});

test('achievements: geheim blijft geheim, limited verloopt en gezien blijft gezien',()=>{
  const db=fresh(),today='2026-12-12';
  db.record({date:today,routine:'learn',action:'done'});
  db.settle(today);
  assert.equal(medal(db,'first',today).day,today);
  assert.equal(medal(db,'beta',today).day,today);
  const secret=medal(db,'back',today);
  assert.deepEqual([secret.name,secret.need,secret.icon],['Verborgen',null,null]);
  assert.equal(medal(db,'start-2027','2027-01-20').expired,true);
  assert.equal(medal(db,'first',today).fresh,true);
  db.seen(['first']);
  assert.equal(medal(db,'first',today).fresh,false);
  // Een vergissing van vandaag draait terug, morgen staat een achievement vast.
  db.record({date:today,routine:'learn',action:'undo'});
  db.settle(today);
  assert.equal(medal(db,'first',today).day,null);
  db.record({date:today,routine:'learn',action:'done'});
  db.settle(today);
  db.record({date:today,routine:'learn',action:'undo'});
  db.settle(add(today,1));
  assert.equal(medal(db,'first',today).day,today);
  db.close();
});

test('een ingeplande tijd komt terug in je dag',()=>{
  const db=fresh(),date='2026-12-14';
  db.record({date,routine:'gym',action:'accept',reason:'om 15:30'});
  db.record({date,routine:'learn',action:'accept',reason:'om 25:99'});
  const at=id=>db.today(date).current.find(x=>x.routine===id).at;
  assert.deepEqual([at('gym'),at('learn')],['15:30',null]);
  db.close();
});

test('dagelijkse back-up, opschonen en terugzetten',()=>{
  const dir=mkdtempSync(join(tmpdir(),'seasons-backup-')),file=join(dir,'seasons.sqlite');
  try{
    let db=open(file,()=>rules);
    db.record({date:'2026-12-10',routine:'learn',action:'done'});
    db.tick(new Date('2026-12-12T10:00:00Z'));
    assert.deepEqual(db.backups().map(b=>b.date),['2026-12-12']);
    db.record({date:'2026-12-11',routine:'learn',action:'done'});
    db.tick(new Date('2026-12-12T18:00:00Z')); // één kopie per dag
    assert.equal(db.backups().length,1);
    db.close();
    const run=(...args)=>execFileSync(process.execPath,['restore.js',...args],{env:{...process.env,DATA_DIR:dir},encoding:'utf8',stdio:'pipe'});
    assert.match(run(),/2026-12-12/);
    assert.throws(()=>run('2026-12-01'));
    assert.match(run('2026-12-12'),/1 keuzes/);
    const old=applyRestore(dir,new Date('2026-12-13T09:00:00Z'));
    assert.ok(existsSync(join(dir,old)));
    db=open(file,()=>rules);
    assert.equal(db.history('2026-12-10').length,1);
    assert.equal(db.history('2026-12-11').length,0);
    db.close();
    assert.equal(applyRestore(dir),null);

    for(let i=0;i<80;i++)daily(dir,part=>writeFileSync(part,'x'),add('2027-01-01',i));
    const dates=backups(dir).map(b=>b.date);
    assert.deepEqual(dates.slice(0,14),Array.from({length:14},(_,i)=>add('2027-03-21',-i)));
    assert.deepEqual(dates.slice(14),['2027-03-01','2027-02-01','2027-01-01','2026-12-12']);
    assert.equal(readdirSync(join(dir,'backups')).length,18);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
