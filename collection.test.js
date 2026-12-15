import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';

const directory=mkdtempSync(tmpdir()+'/atlas-sources-');
process.env.DATA_DIR=directory;
const {open,config}=await import('./store.js');
const {providers,midnight,busy}=await import('./collect/providers.js');
const {collector}=await import('./collect/sync.js');
const {appleXML}=await import('./collect/import.js');
const {defaults,save,read,authorize,dir}=await import('./collect/settings.js');
assert.equal(dir,directory);
test.after(()=>rmSync(directory,{recursive:true,force:true}));
function fresh(t){
  const s=open(':memory:',()=>config('routines.json'));
  t.after(()=>s.close());return s;
}
test('Dutch DST and overlapping busy blocks',()=>{
  assert.equal(midnight('2026-03-30')-midnight('2026-03-29'),23*3600000);
  assert.equal(midnight('2026-10-26')-midnight('2026-10-25'),25*3600000);
  assert.equal(busy(0,600000,[[-1000,120000],[60000,240000],[420000,660000]]),7);
});
test('atomic imports, source priority and manual overrides',t=>{
  const s=fresh(t),d='2025-01-01',a=s.storage;
  a.ingest('apple',{snapshot:{[d]:{steps:5000,sleepMinutes:310}}},{});
  a.ingest('home',{[d]:{steps:0}},{});
  a.ingest('calendar',{[d]:{busyMinutes:70}},{});
  assert.equal(s.today(d).context.steps,0);
  assert.equal(s.today(d).lighter,true);
  s.update(d,{busyMinutes:100});
  assert.equal(s.today(d).context.busyMinutes,100);
  s.update(d,{busyMinutes:null});
  assert.equal(s.today(d).context.busyMinutes,70);
  assert.throws(()=>a.ingest('home',{[d]:{steps:42},'2025-02-30':{steps:2}},{}));
  assert.equal(s.wrapped('2025').steps,0);
  assert.equal(s.wrapped('2025').collected.apple.steps.total,5000);
});
test('duplicate API events count once across repeated pulls',t=>{
  const s=fresh(t);
  for(let i=0;i<2;i++)s.storage.ingest('spotify',{events:[['2024-01-01','123','plays']]},{});
  assert.equal(s.wrapped('2024').collected.spotify.plays.total,1);
});
test('Apple XML separates overlapping devices and merges sleep phases',async()=>{
  const path=directory+'/export.xml';
  const record=(type,value,start,end,device='iPhone')=>'<Record type="HK'+type+'" sourceName="'+device+'" startDate="'+start+' +0100" endDate="'+end+' +0100" value="'+value+'"/>';
  const a='2025-01-01 23:00:00',b='2025-01-02 07:00:00';
  writeFileSync(path,['<HealthData>',record('QuantityTypeIdentifierStepCount',123,a,a),
    record('QuantityTypeIdentifierStepCount',234,a,a,'watch'),
    record('CategoryTypeIdentifierSleepAnalysis','HKCategoryValueSleepAnalysisAsleepCore',a,b),
    record('CategoryTypeIdentifierSleepAnalysis','HKCategoryValueSleepAnalysisAsleepDeep',a,b),
    '</HealthData>'].join('\n'));
  const r=await appleXML(path,'iPhone');
  assert.equal(r['2025-01-01'].steps,123);
  assert.equal(r['2025-01-02'].sleepMinutes,480);
});
test('failure isolation, retry protection and secret redaction',async t=>{
  const s=fresh(t);let n=0;
  const sync=collector(s.storage,()=>({hevy:{enabled:true},home:{enabled:true}}),{
    hevy:()=>{n++;throw Error('private token');},home:()=>({'2025-01-02':{steps:89}})});
  await sync.sync();await sync.sync();
  assert.equal(n,1);assert.equal(s.today('2025-01-02').context.steps,89);
  assert.ok(!JSON.stringify(sync.status()).includes('private'));
});
test('mocked training, library, sensors, music and calendar',async t=>{
  const c=structuredClone(defaults),d='2025-03-03';
  for(const name of ['google','strava','spotify']){
    c[name].clientId='test';c[name].clientSecret='secret';
    save('oauth-'+name,{client_id:'test',refresh_token:'initial'});
  }
  c.calendar.enabled=true;
  const flow=authorize('google',c);
  await assert.rejects(flow.finish('http://127.0.0.1:53682/callback?code=foo&state=bad'));
  c.hevy.key='test';c.github.user='example';
  c.home={url:'http://local',token:'test',entities:{steps:'sensor.steps'}};
  c.immich={url:'http://local',key:'test'};
  c.jellyfin={url:'http://local',key:'test',userId:'0'.repeat(32)};
  c.weather={latitude:52,longitude:5};
  const real=global.fetch;t.after(()=>{global.fetch=real;});
  let mailCalls=0;
  global.fetch=async(url,options)=>{
    const u=new URL(url),p=u.pathname;
    assert.equal(options.redirect,'error');
    if(p.endsWith('/token'))return Response.json({refresh_token:'rotated',access_token:'access',expires_in:3600});
    if(p.endsWith('/freeBusy'))return Response.json({calendars:{primary:{busy:[{start:d+'T10:00:00Z',end:d+'T11:00:00Z'}]}}});
    if(p.endsWith('/messages')){mailCalls++;return Response.json({messages:[{id:'xyz'}],nextPageToken:mailCalls===1?'next':undefined});}
    if(p.endsWith('/activities'))return Response.json(u.searchParams.get('page')==='1'?[{id:1,start_date:d,distance:250,sport_type:'Walk'}]:[]);
    if(p.endsWith('/workouts'))return Response.json({page_count:1,workouts:[{id:'a',start_time:d,end_time:d+'T01:00Z',exercises:[{sets:[{weight_kg:50,reps:5}]}]}]});
    if(p.endsWith('recently-played'))return Response.json({items:[{played_at:d}]});
    if(p.endsWith('events'))return Response.json([{created_at:d,id:'1234',type:'PushEvent'}]);
    if(p.endsWith('/states'))return Response.json([{entity_id:'sensor.steps',state:'1234'}]);
    if(p.endsWith('statistics'))return Response.json({images:1,videos:3});
    if(p.endsWith('Items'))return Response.json({TotalRecordCount:5});
    if(p.endsWith('forecast'))return Response.json({daily:{time:[d],temperature_2m_max:[12],precipitation_sum:[1]}});
    throw Error('unexpected');
  };
  const s=fresh(t);
  for(const name of ['calendar','gmail','hevy','strava','home','immich','jellyfin','github','spotify','weather']){
    s.storage.ingest(name,await providers[name](c,d),{});
  }
  const m=s.today(d).metrics;
  assert.equal(m.calendar.busyMinutes,60);assert.equal(m.hevy.volumeKg,250);
  assert.equal(m.strava.distanceM,250);assert.equal(m.home.steps,1234);
  assert.equal(m.github.PushEvent,1);assert.equal(m.spotify.plays,1);
  assert.equal(m.gmail.received,1);assert.equal(mailCalls,5);
  assert.equal(read('oauth-google').refresh_token,'rotated');
  assert.equal(m.jellyfin.playedEpisodes,5);assert.equal(m.immich.libraryVideos,3);
  assert.equal(m.weather.rainMm,1);
});
test('authenticated metrics retries replace values, bad input cannot write',async t=>{
  const s=fresh(t);
  const {api}=await import('./server.js');
  const srv=api(s,'private');
  await new Promise(resolve=>srv.listen(0,'127.0.0.1',resolve));
  t.after(()=>srv.close());
  const post=(steps,token='private')=>fetch('http://127.0.0.1:'+srv.address().port+'/v1/metrics',{
    method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({date:'2025-01-03',steps})});
  assert.equal((await post(13,'incorrect')).status,401);
  assert.equal((await post(-10)).status,400);
  await post(300);await post(410);
  assert.equal(s.wrapped('2025').steps,410);
});
test('Gmail retries broken JSON without treating errors as zero and authenticates Jellyfin',async t=>{
  const c=structuredClone(defaults);
  c.google={clientId:'test',clientSecret:'test'};
  save('oauth-google',{client_id:'test',refresh_token:'initial'});
  c.jellyfin={url:'http://local',key:'fake',userId:'0'.repeat(32)};
  const real=global.fetch;t.after(()=>{global.fetch=real;});
  let attempts=0;
  global.fetch=async(url,opts)=>{
    const u=new URL(url);
    if(u.pathname.endsWith('/token'))return Response.json({access_token:'test'});
    if(u.pathname==='/Items'){
      assert.match(opts.headers.Authorization,/^MediaBrowser .*Token="fake"/);
      return Response.json({TotalRecordCount:0});
    }
    attempts++;
    return u.searchParams.has('fields')?new Response(''):Response.json({resultSizeEstimate:0});
  };
  assert.equal((await providers.gmail(c,'2025-01-02'))['2025-01-02'].sent,0);
  assert.equal(attempts,8);
  await providers.jellyfin(c,'2025-01-02');
  global.fetch=async()=>new Response('broken');
  await assert.rejects(providers.gmail(c,'2025-01-02'),/gmail_response/);
});
test('Home Assistant distinguishes missing token and accepts discovery without mapping',async t=>{
  const c=structuredClone(defaults);
  await assert.rejects(providers.home(c,'2025-01-01'),/home_token/);
  c.home={url:'http://local',token:'test',entities:{}};

  const real=global.fetch;t.after(()=>{global.fetch=real;});
  global.fetch=async()=>Response.json([{entity_id:'sensor.steps',state:'12'},{entity_id:'light.room'}]);
  assert.equal((await providers.home(c,'2025-01-01')).discovered,2);
  const {sensorIds}=await import('./collect/providers.js');
  assert.deepEqual(await sensorIds(c.home),['sensor.steps']);
});
