import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';

const directory=mkdtempSync(tmpdir()+'/atlas-garmin-');
process.env.DATA_DIR=directory;
const {open,config}=await import('./store.js');
const {providers}=await import('./collect/providers.js');
const {collector}=await import('./collect/sync.js');
const {defaults,read,save}=await import('./collect/settings.js');
const {evidence}=await import('./rules.js');
const {add}=await import('./base.js');
test.after(()=>rmSync(directory,{recursive:true,force:true}));

const today='2027-01-20',key='test-sleutel';
const jwt=(hours,id='')=>['kop',Buffer.from(JSON.stringify({exp:Math.round(Date.now()/1000+hours*3600),id})).toString('base64url'),'hand'].join('.');
const activity=(activityId,day,typeKey,minutes,distance=0)=>({activityId,activityName:'Geheim rondje',locationName:'Geheim dorp',
  startTimeLocal:day+' 23:30:00',startTimeGMT:day+' 22:30:00',activityType:{typeId:1,typeKey},duration:minutes*60+.4,distance});
// Nagebootste Garmin met de paden en veldnamen uit de documentatie.
function fake(t,over={}){
  save('garmin',null);
  const g={calls:[],tokens:0,valid:null,activities:[],daily:[],sleep:[],hrv:null,...over};
  const real=global.fetch;t.after(()=>{global.fetch=real;});
  global.fetch=async(url,o)=>{
    const u=new URL(url),p=u.pathname;
    assert.equal(u.origin,'https://personal.connectapi.garmin.com');
    assert.equal(o.redirect,'error');
    g.calls.push(o.method+' '+p);
    if(p.endsWith('/personal-api-key/token')){
      assert.equal(o.method,'POST');assert.equal(o.headers.authorization,'ApiKey '+key);
      if(g.refuse)return g.refuse();
      g.valid=jwt(24,String(++g.tokens));
      return new Response(g.valid+'\n');
    }
    assert.equal(o.method,'GET');
    if(g.valid&&o.headers.authorization!=='Bearer '+g.valid)return new Response('',{status:401});
    const from=u.searchParams.get('startDate')??p.split('/').at(-2),to=u.searchParams.get('endDate')??p.split('/').at(-1);
    assert.equal(from,add(today,-27));assert.equal(to,today);
    if(p.endsWith('/search/activities')){
      const start=Number(u.searchParams.get('start'));
      return Response.json(g.activities.slice(start,start+Number(u.searchParams.get('limit'))));
    }
    if(p.endsWith('/v2/dailysummaries'))return Response.json({data:g.daily});
    if(p.endsWith('/dailySleepSummariesByDate'))return g.sleepStatus?new Response('',{status:g.sleepStatus}):Response.json(g.sleep);
    if(p.startsWith('/hrv-service/hrv/daily/'))return g.hrv?Response.json(g.hrv):new Response(null,{status:g.hrvStatus??204});
    throw Error('onverwacht pad '+p);
  };
  return g;
}
const settings=()=>{const c=structuredClone(defaults);c.garmin={enabled:true,key};return c;};
const fresh=t=>{const s=open(':memory:',()=>config('routines.json'));t.after(()=>s.close());return s;};

test('activiteiten, dagwaarden, slaap en HRV komen op de juiste dag',async t=>{
  fake(t,{
    activities:[activity(1,today,'strength_training',55),activity(2,today,'running',32,5210.6),activity(2,today,'running',32,5210.6),
      activity(3,add(today,-1),'walking',45,3900),activity(4,add(today,-1),'running',4,600),activity(5,add(today,-2),'breathwork',15),
      activity(7,add(today,-4),'tennis_v2',90),activity(6,add(today,-40),'running',60,9000)],
    daily:[{calendarDate:today,source:'garmin',includesWellnessData:true,movement:{steps:{value:8123,goal:9000}},bodyBattery:{latestValue:61},heartRate:{restingValue:52},stress:{avgLevel:28},calories:{burnedActive:640}},
      {calendarDate:add(today,-1),source:'GARMIN',movement:{steps:{value:0}},stress:{avgLevel:-1}},
      {calendarDate:add(today,-2),source:'fitbit',movement:{steps:{value:999}}},
      {calendarDate:add(today,-3),includesWellnessData:false,movement:{steps:{value:0}}}],
    sleep:[{calendarDate:today,sleepTimeSeconds:27000,sleepScores:{overall:{value:81,qualifierKey:'GOOD'}}},{calendarDate:add(today,-1),sleepTimeSeconds:0}],
    hrv:{hrvSummaries:[{calendarDate:today,lastNightAvg:58}]}
  });
  const out=await providers.garmin(settings(),today);
  assert.equal(Object.keys(out).length,28);
  assert.deepEqual(out[today],{activities:2,sports:2,distanceM:5211,trainingSeconds:5220,sport_strength_training:1,sport_running:1,
    steps:8123,bodyBattery:61,restingBpm:52,stress:28,activeKcal:640,sleepMinutes:450,sleepScore:81,hrvMs:58});
  // Wandelen en een vergissing van vier minuten tellen wel als activiteit en afstand, niet als sport.
  assert.deepEqual(out[add(today,-1)],{activities:2,sports:0,distanceM:4500,trainingSeconds:0,steps:0});
  assert.deepEqual(out[add(today,-2)],{activities:1,sports:0,distanceM:0,trainingSeconds:0});
  assert.equal(out[add(today,-4)].sport_tennis,1);
  assert.equal(out[add(today,-3)].steps,undefined);
  assert.equal(JSON.stringify(out).includes('Geheim'),false);
});
test('meer dan 99 activiteiten komen in stukken binnen',async t=>{
  const g=fake(t,{activities:Array.from({length:120},(_,i)=>activity(i+1,add(today,-(i%28)),'running',20,1000))});
  const out=await providers.garmin(settings(),today);
  assert.equal(Object.values(out).reduce((n,x)=>n+x.sports,0),120);
  assert.equal(g.calls.filter(c=>c.endsWith('/search/activities')).length,2);
});
test('het token wordt hergebruikt, vernieuwd en hoort bij één sleutel',async t=>{
  const g=fake(t);
  await providers.garmin(settings(),today);await providers.garmin(settings(),today);
  assert.equal(g.tokens,1);
  assert.equal(JSON.stringify(read('garmin')).includes(key),false);
  // Ingetrokken: één keer vernieuwen en doorgaan.
  g.valid='ingetrokken';await providers.garmin(settings(),today);
  assert.equal(g.tokens,2);
  // Minder dan een uur geldig.
  save('garmin',{...read('garmin'),until:Date.now()+600000});await providers.garmin(settings(),today);
  assert.equal(g.tokens,3);
  save('garmin',{...read('garmin'),fingerprint:'andere sleutel'});await providers.garmin(settings(),today);
  assert.equal(g.tokens,4);
});
test('foute sleutel, geweigerd netwerk en storing geven elk een eigen melding zonder sleutel',async t=>{
  const g=fake(t),s=fresh(t),sync=collector(s.storage,settings,{garmin:c=>providers.garmin(c,today)});
  const error=async()=>{await sync.sync(true);assert.equal(JSON.stringify(sync.status()).includes(key),false);return sync.status().sources.garmin.error;};
  g.refuse=()=>new Response('',{status:401});assert.equal(await error(),'garmin_key');
  g.refuse=()=>new Response('',{status:500});assert.equal(await error(),'garmin_network');
  g.refuse=()=>new Response('storing',{status:500});assert.equal(await error(),'HTTP 500');
  g.refuse=()=>new Response('',{status:429});assert.equal(await error(),'HTTP 429');
  g.refuse=()=>new Response('geen token');assert.equal(await error(),'format');
  g.refuse=null;assert.equal(await error(),undefined);
  await assert.rejects(providers.garmin({garmin:{key:'met spatie'}},today),/garmin_key/);
  await assert.rejects(providers.garmin({garmin:{key:''}},today),/garmin_key/);
});
test('een storing laat eerdere gegevens staan, een horloge zonder HRV is geen fout',async t=>{
  const g=fake(t,{sleep:[{calendarDate:today,sleepTimeSeconds:25200}],hrvStatus:403});
  const s=fresh(t),sync=collector(s.storage,settings,{garmin:c=>providers.garmin(c,today)});
  await sync.sync(true);
  assert.equal(sync.status().sources.garmin.error,undefined);
  assert.equal(s.storage.daily(today).garmin.sleepMinutes,420);
  g.sleepStatus=503;await sync.sync(true);
  assert.equal(sync.status().sources.garmin.error,'HTTP 503');
  assert.equal(s.storage.daily(today).garmin.sleepMinutes,420);
});
test('Garmin vult gemiste dagen aan, gaat voor Home Assistant en vinkt een training af',async t=>{
  const day='2027-01-19';
  fake(t,{activities:[activity(1,day,'strength_training',50)],daily:[{calendarDate:day,movement:{steps:{value:11200}}}],sleep:[{calendarDate:day,sleepTimeSeconds:28800}]});
  const s=fresh(t);
  s.storage.ingest('home',{[day]:{steps:9000,bodyBattery:40}},{});
  const id=s.quests.save({label:'Kracht',skill:'Strength',effort:2,cadence:'day',minutes:60,metric:'strength',min:1},'2027-01-01').id;
  s.storage.ingest('garmin',await providers.garmin(settings(),today),{});
  assert.deepEqual({...s.storage.context(day)},{sleepMinutes:480,bodyBattery:40,steps:11200});
  s.settle(today);
  const done=s.today(day).current.find(x=>x.routine===id);
  assert.equal(done.action,'done');assert.equal(done.via,'Garmin');
  // Dezelfde training via Hevy telt niet dubbel.
  const m=s.storage.daily(day);
  assert.equal(evidence.strength.read({...m,hevy:{workouts:1}}).value,1);
  assert.equal(evidence.sport.read(m).via,'Garmin');
  assert.equal(evidence.strength.read({garmin:{sports:1,sport_running:1}}).value,0);
});
