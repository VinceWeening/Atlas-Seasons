import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const tmp=mkdtempSync(join(tmpdir(),'atlas-mod-'));
process.env.DATA_DIR=tmp;
test.after(()=>rmSync(tmp,{recursive:true,force:true}));
const {open,config}=await import('./store.js');
const {expand,editAgenda,publicIP,subscription,googleList}=await import('./collect/agenda.js');
const {defaults,settings,save}=await import('./collect/settings.js');
const {calendar}=await import('./collect/providers.js');
const {home,inventory,normalize,originKey}=await import('./collect/home.js');
const {api}=await import('./server.js');
const db=t=>{
  const d=open(':memory:',()=>config('routines.json'));
  t.after(()=>d.close());
  return d;
};
const steps={entity_id:'sensor.steps',state:'0',attributes:{friendly_name:'Stappen',latitude:42,access_token:'excluded secret'}};
const lamp={entity_id:'light.room',state:'on'};
const homeConfig={...defaults.home,url:'https://test.invalid',token:'fake',enabled:true};
test('Discover without storing, opt in, exclude, deduplicate quarter-hour samples and retain mappings',async t=>{
  const d=db(t);
  t.mock.method(global,'fetch',async()=>Response.json([steps,lamp,{entity_id:'camera.drive',state:'streaming'}]));
  const c={home:structuredClone(homeConfig)},date='2026-01-03';
  const collect=async()=>{const r=await home(c,date);d.storage.ingest('home',r,{});return r;};
  assert.equal((await collect()).samples.length,0);
  assert.deepEqual(d.storage.daily(date),{});
  c.home.history=['Verlichting','Gezondheid'];
  c.home.excluded=['light.room'];
  c.home.entities={steps:'sensor.steps'};
  assert.deepEqual((await collect()).samples,[['sensor.steps',0,'']]);
  await collect();
  assert.equal(d.storage.homeHistory(originKey(c.home),'sensor.steps').length,1);
  assert.equal(d.storage.homeHistory('other','sensor.steps').length,0);
  assert.equal(d.today(date).context.steps,0);
  assert.ok(!JSON.stringify(normalize(steps)).includes('excluded secret'));
  assert.equal(normalize({entity_id:'input_text.password',state:'test'}).state,'Afgeschermd');
});
test('Socket updates, room metadata, removal and read-only operations',async t=>{
  let ws;const calls=[];
  class Socket{constructor(){ws=this;}send(v){calls.push(JSON.parse(v));}close(){this.closed=true;}}
  const hub=inventory(Socket);
  t.after(()=>hub.reset());
  t.mock.method(global,'fetch',async()=>Response.json([lamp]));
  assert.equal((await hub.view(homeConfig)).live,false);
  const emit=m=>ws.onmessage({data:JSON.stringify(m)});
  emit({type:'auth_required'});emit({type:'auth_ok'});
  assert.deepEqual(calls.map(x=>x.type),['auth','subscribe_events','config/entity_registry/list','config/device_registry/list','config/area_registry/list','get_states']);
  [null,[{entity_id:'sensor.steps',device_id:'d'}],[{id:'d',name:'Watch',area_id:'r'}],[{area_id:'r',name:'Bedroom'}],[lamp]].forEach((result,i)=>emit({type:'result',id:i+1,result,success:true}));
  emit({type:'event',id:1,event:{data:{new_state:steps}}});
  emit({type:'event',id:1,event:{data:{new_state:null,entity_id:'light.room'}}});
  const result=await hub.view(homeConfig);
  assert.equal(result.live,true);
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].area,'Bedroom');
  assert.equal(result.items[0].device,'Watch');
  hub.reset();assert.equal(ws.closed,true);
});
test('Restricted socket falls back to REST without room permissions',async t=>{
  const hub=inventory(class {constructor(){throw Error();}});
  t.after(()=>hub.reset());
  t.mock.method(global,'fetch',async()=>Response.json([lamp]));
  const r=await hub.view(homeConfig);
  assert.equal(r.live,false);assert.equal(r.registry,false);assert.equal(r.items[0].state,'on');
});
test('Subscription URLs require HTTPS and public network destinations',()=>{
  assert.equal(subscription('webcal://example.org/a.ics'),'https://example.org/a.ics');
  for(const x of ['http://example.org','https://127.0.0.1','https://[::1]','https://name:secret@example.com'])assert.throws(()=>subscription(x));
  for(const ip of ['127.0.0.1','10.1.1.1','192.168.3.5','169.254.169.254','100.88.2.3','::1'])assert.equal(publicIP(ip),false);
  assert.equal(publicIP('1.1.1.1'),true);
});
test('Recurring events, exceptions, Amsterdam DST and overlapping calendars',async()=>{
  const text=`BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:abc
DTSTART;TZID=Europe/Amsterdam:20260322T180000
DTEND;TZID=Europe/Amsterdam:20260322T190000
RRULE:FREQ=WEEKLY;COUNT=3
EXDATE;TZID=Europe/Amsterdam:20260405T180000
SUMMARY:private
END:VEVENT
END:VCALENDAR`;
  const events=await expand(text,0,Date.parse('2027-01-01'));
  assert.deepEqual(events.map(x=>new Date(x.start).toISOString()),['2026-03-22T17:00:00.000Z','2026-03-29T16:00:00.000Z']);
  assert.ok(!JSON.stringify(events).includes('private'));
  const c={calendar:{enabled:false,feeds:[{busy:true},{busy:true},{busy:false}]}};
  let calls=0;
  const r=await calendar(c,'2026-03-22',null,async()=>{
    calls++;return [...events,{...events[0],end:events[0].end+600000,free:true},{...events[0],end:events[0].end+900000,allDay:true}];
  });
  assert.equal(calls,2);assert.equal(r['2026-03-29'].busyMinutes,60);
  assert.equal(r['2026-03-22'].busyMinutes,60);
});
test('Private feed is never returned, disabled by default, removable and hidden behind authentication',async t=>{
  const c=structuredClone(defaults);
  save('sources',c);
  const input={action:'add',name:'Tennis',url:'webcal://calendar.example.com/private-key'};
  const info=await editAgenda(input,async()=>[]);
  assert.equal(info.feeds[0].busy,false);
  assert.ok(!JSON.stringify(info).includes('private-key'));
  await assert.rejects(editAgenda(input,async()=>[]));
  const d=db(t),server=api(d,'example');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  for(const path of ['/ui/agendas','/ui/home','/ui/home-history','/ui/feed'])assert.equal((await fetch(base+path)).status,401);
  const {createHash}=await import('node:crypto');
  save('pair',{hash:createHash('sha256').update('unit').digest('hex'),until:Date.now()+5000});
  const {id}=await (await fetch(base+'/ui/pair',{method:'POST',headers:{'content-type':'application/json'},body:'{"code":"unit"}'})).json();
  for(const path of ['/ui/agendas','/ui/settings']){
    const r=await fetch(base+path,{headers:{authorization:'Bearer '+id}});
    assert.equal(r.status,200);assert.ok(!(await r.text()).includes('private-key'));
  }
  await editAgenda({action:'remove',id:info.feeds[0].id});
  assert.equal(settings().calendar.feeds.length,0);
});
test('Google calendar list supports primary and pagination',async t=>{
  const c=structuredClone(defaults);
  c.google={clientId:'example',clientSecret:'unit'};
  save('oauth-google',{client_id:'example',refresh_token:'example'});
  t.mock.method(global,'fetch',async url=>{
    if(url.endsWith('/token'))return Response.json({access_token:'test',expires_in:3600});
    return Response.json(url.includes('pageToken=next')?{items:[{id:'work',summary:'Work'}]}:{items:[{id:'personal',primary:true,summary:'Me'}],nextPageToken:'next'});
  });
  assert.deepEqual((await googleList(c)).map(x=>x.id),['primary','work']);
});

test('Live body battery skips high/low summaries, respects a zero, avoids guessing and recomputes advice',async t=>{
  const {detectHealth,liveHealth}=await import('./collect/home.js');
  const cfg=structuredClone(homeConfig);
  const battery=normalize({entity_id:'sensor.garmin_body_battery_most_recent',state:'0',attributes:{unit_of_measurement:'%'}});
  const sensors=[battery,normalize({entity_id:'sensor.body_battery_highest',state:'90'}),
    normalize({entity_id:'sensor.body_battery_charged',state:'60'}),
    normalize({entity_id:'sensor.sleep_duration',state:'25200',attributes:{unit_of_measurement:'s'}}),normalize(steps)];
  const detect=()=>detectHealth(cfg,sensors);
  assert.equal(detect().bodyBattery.value,0);
  assert.equal(detect().sleepMinutes.value,420);
  assert.equal(detect().steps.value,0);
  const d=db(t),date='2026-12-15';
  d.update(date,{bodyBattery:88});
  let error;
  const live=liveHealth({view:async()=>{if(error)throw Error(error);return {items:sensors,live:true};}});
  const report=d.today(date,await live(cfg,date));
  assert.equal(report.context.bodyBattery,0);
  assert.ok(report.reasons.includes('low_battery'));
  assert.deepEqual(d.storage.daily(date),{});
  error='offline';
  const fallback=await live(cfg,date);
  assert.equal(fallback.connection,'offline');
  assert.equal(fallback.fields.bodyBattery.value,0);
  assert.equal(d.today(date,fallback).lighter,false);
  assert.equal((await live(cfg,'2026-12-16')).fields.bodyBattery,undefined);
  error=undefined;
  battery.value=74;
  assert.equal((await live(cfg,date)).fields.bodyBattery.value,74);
  error='HTTP 401';
  assert.deepEqual((await live(cfg,date)).fields,{});
  sensors.push(normalize({entity_id:'sensor.other_body_battery',state:'50'}));
  assert.equal(detect().bodyBattery.status,'ambiguous');
  cfg.entities.bodyBattery=battery.id;
  assert.equal(detect().bodyBattery.value,74);
  cfg.excluded=[battery.id];
  assert.equal(detect().bodyBattery.status,'unavailable');
});

test('Individual Google calendar preview only returns time blocks and leaves the selection alone',async t=>{
  const {googleTimes}=await import('./collect/agenda.js');
  const c=structuredClone(defaults);
  c.google={clientId:'example',clientSecret:'unit'};
  save('oauth-google',{client_id:'example',refresh_token:'example'});
  t.mock.method(global,'fetch',async(url,options)=>{
    if(url.endsWith('/token'))return Response.json({access_token:'test',expires_in:3600});
    assert.equal(JSON.parse(options.body).items[0].id,'work');
    return Response.json({calendars:{work:{busy:[{start:'2026-12-15T10:00Z',end:'2026-12-15T11:00Z',title:'private'}]}}});
  });
  const rows=await googleTimes(c,'work');
  assert.equal(rows[0].end-rows[0].start,3600000);
  assert.deepEqual(Object.keys(rows[0]),['start','end']);
  assert.deepEqual(c.calendar.ids,['primary']);
});

test('Pick a valid step sensor among unavailable and goal sensors, require a choice for two real counters',async()=>{
  const {detectHealth,healthOptions}=await import('./collect/home.js');
  const rows=[
    {entity_id:'sensor.iphone_steps',state:'unavailable'},
    {entity_id:'sensor.garmin_totalsteps',state:'8213',attributes:{unit_of_measurement:'steps/day'}},
    {entity_id:'sensor.steps_goal',state:'10000',attributes:{unit_of_measurement:'steps'}},
    {entity_id:'sensor.stappen_resterend',state:'500'}
  ].map(normalize);
  assert.equal(detectHealth(homeConfig,rows).steps.value,8213);
  rows.push(normalize({entity_id:'sensor.stappenteller',state:'7612'}));
  assert.equal(detectHealth(homeConfig,rows).steps.status,'ambiguous');
  const cfg={...homeConfig,entities:{steps:'sensor.stappenteller'}};
  assert.equal(detectHealth(cfg,rows).steps.value,7612);
  assert.equal(healthOptions(cfg,rows,'steps').items.filter(x=>x.likely&&x.value!=null).length,2);
});
test('Week calendar preserves Google busy times when titles denied and isolates an unavailable feed',async t=>{
  const {schedule}=await import('./collect/agenda.js');
  const c=structuredClone(defaults);
  c.google={clientId:'example',clientSecret:'unit'};
  c.calendar={enabled:true,ids:['primary'],titles:true,feeds:[{name:'Tennis',busy:false,url:'hidden'},{name:'School',url:'failed'}]};
  save('oauth-google',{client_id:'example',refresh_token:'example'});
  t.mock.method(global,'fetch',async url=>{
    if(url.endsWith('/token'))return Response.json({access_token:'test',expires_in:3600});
    if(url.includes('calendarList'))return Response.json({items:[{id:'home',primary:true,summary:'Thuis'}]});
    if(url.includes('/events?'))return new Response('',{status:403});
    return Response.json({calendars:{home:{busy:[{start:'2026-12-15T10:00Z',end:'2026-12-15T11:00Z'}]}}});
  });
  const result=await schedule(c,Date.parse('2026-12-14'),Date.parse('2026-12-21'),async url=>{
    if(url==='failed')throw Error('offline');
    return [{title:'Wedstrijd'}];
  });
  assert.equal(result.sources[0].name,'Thuis');
  assert.deepEqual([result.sources[0].events[0].title,result.sources[0].blind,result.sources[1].blind],['',true,false]);
  assert.equal(result.sources[1].events[0].title,'Wedstrijd');
  assert.equal(result.warnings.length,2);
  assert.ok(!JSON.stringify(result).includes('hidden'));
});
test('iCal titles only included in the interactive agenda request',async()=>{
  const input='BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:1\nDTSTART:20261215T200000Z\nDTEND:20261215T210000Z\nSUMMARY:Tennis\nEND:VEVENT\nEND:VCALENDAR';
  const end=Date.parse('2027-01-01');
  assert.equal((await expand(input,0,end))[0].title,undefined);
  assert.equal((await expand(input,0,end,true))[0].title,'Tennis');
});

test('Google-visible calendars appear without adding busy minutes to the plan',async t=>{
  const {schedule}=await import('./collect/agenda.js');
  const c=structuredClone(defaults);
  c.google={clientId:'example',clientSecret:'unit'};
  c.calendar.enabled=true;
  save('oauth-google',{client_id:'example',refresh_token:'example'});
  t.mock.method(global,'fetch',async url=>{
    if(url.endsWith('/token'))return Response.json({access_token:'test',expires_in:3600});
    if(url.includes('calendarList'))return Response.json({items:[{id:'me',primary:true,selected:true},{id:'extra',selected:true},{id:'hidden'}]});
    return Response.json({calendars:{me:{busy:[]},extra:{busy:[{start:'2026-12-15T10:00Z',end:'2026-12-15T11:00Z'}]}}});
  });
  const result=await schedule(c,Date.parse('2026-12-14'),Date.parse('2026-12-21'));
  assert.equal(result.sources.length,2);
  assert.equal(result.sources[1].busy,false);
  assert.equal(result.sources[1].events.length,1);
  assert.deepEqual(c.calendar.ids,['primary']);
});
test('Recognize explicit daily step attributes without treating goals or totals twice',async()=>{
  const {detectHealth}=await import('./collect/home.js');
  const x=normalize({entity_id:'sensor.garmin_summary',state:'online',attributes:{totalSteps:'4051',goal:10000}});
  assert.equal(detectHealth(homeConfig,[x]).steps.value,4051);
  assert.equal(detectHealth(homeConfig,[x,normalize(steps)]).steps.value,0);
  assert.equal(detectHealth(homeConfig,[normalize({...steps,state:'unavailable',attributes:{totalSteps:99}})]).steps.status,'unavailable');
});
