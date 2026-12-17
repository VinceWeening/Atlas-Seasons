import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config,open} from './store.js';
import {add} from './base.js';
import {cost,level,rankOf,season,totalFor} from './rules.js';
import {streak} from './season.js';
import {applyRestore,backups,daily} from './backup.js';
import {weekGoal} from './week.js';
import {period,weekNumber} from './recap.js';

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

test('weekdoelen per modus blijven tussen herstel en push',()=>{
  const gym={targets:[2,3,4],effort:3,cadence:'week'},read={targets:[7,7,7],effort:1,cadence:'day'};
  for(const r of [gym,read,{targets:[0,1,2],effort:2,cadence:'week'}])for(const i of [0,1,2]){
    const [low,mid,high]=['recovery','balanced','push'].map(m=>weekGoal(m,r,i));
    assert.ok(low<=mid&&mid<=high);
    assert.equal(weekGoal('vacation',r,i),0);
  }
  assert.deepEqual([weekGoal('push',gym,0),weekGoal('balanced',gym,0),weekGoal('recovery',gym,1),weekGoal('recovery',read,1)],[3,2,1,5]);
});

test('een weekplan bepaalt je doelen, zet challenges klaar en is te wissen',()=>{
  const db=fresh(),today='2026-12-16',week='2026-12-14',next='2026-12-21';
  const goals=d=>Object.fromEntries(db.plan(d).routines.map(r=>[r.id,r.target]));
  const normal=goals(today);
  assert.deepEqual([normal.gym,db.plan(today).choice],[3,null]);
  const v=db.weekly.choose({week:next,mode:'push',items:[{date:'2026-12-22',routine:'gym',at:'18:30'}]},today);
  assert.deepEqual([v.choice,goals(next).gym,goals(today).gym],['push',4,3]);
  assert.equal(db.today('2026-12-22').current.find(x=>x.routine==='gym').at,'18:30');
  assert.deepEqual(v.planned,[{date:'2026-12-22',routine:'gym',at:'18:30',action:'accept',note:null}]);
  // Wie de challenge zelf aanpast, krijgt het nieuwe aantal te zien.
  db.quests.save({id:'gym',label:'Krachttraining',skill:'Strength',effort:3,cadence:'week',times:5,minutes:60},today);
  assert.equal(goals(next).gym,5);
  db.weekly.choose({week,mode:'custom',goals:{learn:0,build:6}},today);
  assert.deepEqual([goals(today).learn,goals(today).build],[0,6]);
  assert.equal(db.today(today).suggestions.includes('learn'),false);
  db.weekly.choose({week,mode:null},today);
  assert.equal(goals(today).learn,normal.learn);
  db.weekly.choose({week,mode:'vacation'},today);
  assert.deepEqual(db.today(today).suggestions,[]);
  db.close();
});

test('een weekplan weigert onzin en laat dan niets half achter',()=>{
  const db=fresh(),today='2026-12-16',week='2026-12-14';
  const item=(date,routine='gym',at='18:00')=>({date,routine,at});
  for(const b of [{week:'2026-12-15',mode:'push'},{week:'2026-12-28',mode:'push'},{week:'2026-12-07',mode:'push'},{week,mode:'turbo'},{week},
    {week,mode:'custom',goals:{gym:8}},{week,mode:'push',items:[item('2026-12-15')]},{week,mode:'push',items:[item('2026-12-22')]},
    {week,mode:'push',items:[item('2026-12-18','gym','24:00')]},{week,mode:'push',items:[item('2026-12-18'),item('2026-12-18','nope')]},
    {week,mode:'push',items:'x'},{week,mode:'push',items:[null]}])
    assert.throws(()=>db.weekly.choose(b,today));
  assert.equal(db.plan(today).choice,null);
  assert.equal(db.history('2026-12-18').length,0);
  // Wat al voltooid is, blijft voltooid als je dezelfde dag opnieuw inplant.
  db.record({date:today,routine:'gym',action:'done'});
  db.weekly.choose({week,mode:'push',items:[item(today)]},today);
  assert.equal(db.today(today).current.find(x=>x.routine==='gym').action,'done');
  db.close();
});

test('Atlas stelt herstel voor na korte nachten en push na een goede week',()=>{
  const db=fresh(),today='2026-12-11',next='2026-12-14';
  assert.equal(db.weekly.view(next,today).proposal.mode,'balanced');
  for(const d of ['2026-12-07','2026-12-08','2026-12-09','2026-12-10'])for(const routine of ['gym','build','learn'])db.record({date:d,routine,action:'done'});
  assert.equal(db.weekly.view(next,today).proposal.mode,'push');
  for(const d of ['2026-12-08','2026-12-09','2026-12-10'])db.update(d,{sleepMinutes:300});
  const tired=db.weekly.view(next,today).proposal;
  assert.equal(tired.mode,'recovery');
  assert.match(tired.reasons.join(' '),/5 u/);
  db.close();
});

test('terugblik: periodes, cijfers en wat nog niet begonnen is',()=>{
  assert.deepEqual([weekNumber('2026-12-31'),weekNumber('2027-01-01'),weekNumber('2027-01-04')],[53,53,1]);
  assert.deepEqual([period('month','2027-02').to,period('month','2027-01').before[0],period('season','2026').from],['2027-02-28','2026-12-01','2026-12-01']);
  for(const [kind,key] of [['week','2026-12-15'],['month','2026-13'],['season','x'],['dag','2026-12-14'],['','']])assert.throws(()=>period(kind,key),/Onbekende/);
  const db=fresh(),today='2026-12-16';
  db.storage.ingest('hevy',{'2026-12-08':{workouts:1,volumeKg:5000},'2026-12-10':{workouts:1,volumeKg:6000}},{});
  db.update('2026-12-08',{sleepMinutes:420,steps:8000});db.update('2026-12-09',{sleepMinutes:480});db.update('2026-12-02',{sleepMinutes:400});
  db.settle(today);
  db.record({date:'2026-12-09',routine:'learn',action:'defer'});
  db.record({date:'2026-12-14',routine:'build',action:'done'});
  const r=db.recap.build('week','2026-12-07',today);
  assert.deepEqual([r.name,r.closed,r.completed,r.activeDays,r.verified],['Week 50',true,2,2,2]);
  assert.deepEqual([r.sport.sessions,r.sport.volumeKg,r.health.sleep,r.healthBefore.sleep,r.health.steps],[2,11000,450,400,8000]);
  assert.deepEqual([r.favorite,r.postponed],[{label:'Krachttraining',count:2},{label:'10 kennisvragen',count:1}]);
  assert.equal(r.bars.reduce((n,b)=>n+b.xp,0),r.xp);
  const s=db.recap.build('season','2026',today);
  assert.equal(s.xp,db.wrapped('2026').xp);
  assert.equal(s.levelTo,db.wrapped('2026').level);
  assert.equal(s.closed,false);
  assert.throws(()=>db.recap.build('season','2027',today),/nog niet begonnen/);
  const shelf=db.recap.shelf(today);
  assert.deepEqual([shelf.season.map(x=>x.key),shelf.month.map(x=>x.key),shelf.week.map(x=>x.key)],[['2026'],['2026-12'],['2026-12-14','2026-12-07']]);
  db.close();
});

test('reeks: één rustdag per week redt je reeks, twee niet',()=>{
  // Woensdag 16 december 2026. Maandag gemist, de rest gedaan: rustdag op maandag.
  assert.deepEqual(streak(['2026-12-11','2026-12-12','2026-12-13','2026-12-15','2026-12-16'],'2026-12-16'),{days:5,rest:['2026-12-14']});
  // Vandaag nog open en gisteren gemist: gisteren is je rustdag, de reeks staat nog.
  assert.deepEqual(streak(['2026-12-13','2026-12-14'],'2026-12-16'),{days:2,rest:['2026-12-15']});
  // Twee gaten in dezelfde week breken de reeks bij het tweede gat.
  assert.equal(streak(['2026-12-14','2026-12-16','2026-12-18'],'2026-12-18').days,2);
  // In een nieuwe week mag het weer.
  assert.deepEqual(streak(['2026-12-11','2026-12-13','2026-12-15'],'2026-12-15'),{days:3,rest:['2026-12-14','2026-12-12']});
  assert.equal(streak([],'2026-12-16').days,0);
  assert.equal(streak(['2026-12-10'],'2026-12-16').days,0);
});

test('weekbaas: bonus bij je weekdoel, één keer, en terug bij ongedaan maken',()=>{
  const db=fresh(),week='2026-12-14';
  const boss=db.today(week).week.routines.find(r=>r.boss);
  assert.equal(boss.id,'gym');
  assert.equal(db.today(week).week.routines.filter(r=>r.boss).length,1);
  const count=()=>db.wrapped('2026').bonus;
  const before=count();
  for(let i=0;i<boss.target;i++)db.record({date:add(week,i),routine:'gym',action:'done'});
  const day=add(week,boss.target-1);
  db.settle(day);db.settle(day);
  assert.equal(db.today(day).week.routines.find(r=>r.boss).reached,day);
  const bonus=count()-before;
  assert.ok(bonus>=100);
  db.record({date:day,routine:'gym',action:'undo'});db.settle(day);
  assert.ok(count()-before<=bonus-100);
  db.close();
});

test('bijna binnen toont alleen open achievements boven 60 procent',()=>{
  const db=fresh(),g=db.game('2026-12-16');
  assert.ok(Array.isArray(g.nearly)&&g.nearly.length<=2);
  for(const a of g.nearly)assert.ok(a.value<a.need&&a.value/a.need>=.6);
  assert.ok(Array.isArray(g.rest));
  db.close();
});

test('achievementreeksen: werk en festivals tellen op naam, over jaren heen',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2028-06-03T12:00:00')});
  const db=fresh(),today='2028-06-03';
  const make=label=>db.quests.save({...walk,label,skill:'Social',metric:undefined,min:undefined},'2026-12-10').id;
  const shift=make('Dienst bij de bijbaan'),homework=make('Huiswerk maken'),party=make('Festival');
  for(const d of ['2026-12-20','2027-03-01'])db.record({date:d,routine:shift,action:'done'});
  db.record({date:'2027-04-01',routine:homework,action:'done'});
  for(const d of ['2027-07-10','2027-07-11','2027-07-12','2028-06-01'])db.record({date:d,routine:party,action:'done'});
  db.settle(today);
  const get=id=>medal(db,id,today);
  // Huiswerk telt niet als werk.
  assert.equal(get('work-1').value,1);assert.ok(get('work-1').day);
  assert.equal(get('work-10').value,2);assert.equal(get('work-10').day,null);
  assert.deepEqual([get('work-10').tier,get('work-10').tiers,get('work-10').series],[2,10,'work']);
  assert.equal(get('workyears-2').day,today);
  // Drie dagen op rij is een driedaagse, en twee jaren met een festival.
  assert.ok(get('fest-3').day);assert.equal(get('festrun-3').value,3);assert.ok(get('festrun-3').day);
  assert.equal(get('festyears-2').value,2);assert.equal(get('festyear-3').value,3);
  // Elke trede is zeldzamer dan de vorige.
  const order=['common','uncommon','rare','epic','legendary','mythic'],fest=db.medals.overview(today).filter(a=>a.series==='fest');
  assert.ok(fest.every((a,i)=>!i||order.indexOf(a.rarity)>=order.indexOf(fest[i-1].rarity)));
  assert.equal(order.indexOf(fest.at(-1).rarity),5);
});
