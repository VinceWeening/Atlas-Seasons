import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'atlas-planning-'));
process.env.DATA_DIR=dir;
test.after(()=>rmSync(dir,{recursive:true,force:true}));
const {defaults,save,read,authorize}=await import('./collect/settings.js');
const {event,eventId,planner}=await import('./collect/planning.js');
const {googleList}=await import('./collect/agenda.js');
const {open,config,local}=await import('./store.js');
const {add}=await import('./base.js');
const today=local()[0],tomorrow=add(today,1);

// Nagebootste Google Agenda. 'fail' geeft een vaste foutcode, 'log' bewaart elke schrijfactie.
function google(t){
  const g={calendars:new Map(),log:[],fail:0,n:0,clock:0,expired:false};
  const real=global.fetch;t.after(()=>{global.fetch=real;});
  global.fetch=async(url,opts={})=>{
    const u=new URL(url),body=typeof opts.body==='string'?JSON.parse(opts.body):null,method=opts.method||'GET';
    if(u.hostname==='oauth2.googleapis.com')return Response.json({access_token:'test',expires_in:3600});
    const status=n=>new Response(n===204?null:'{}',{status:n});
    if(u.pathname.endsWith('/calendarList'))return Response.json({items:[{id:'me',primary:true,summary:'Ik'},...[...g.calendars].map(([id,c])=>({id,summary:c.summary,selected:true}))]});
    g.log.push(method+' '+u.pathname.split('/calendars')[1]);
    if(g.fail)return status(g.fail);
    const [id,,eid]=u.pathname.split('/calendars')[1].split('/').slice(1);
    const stamp=e=>{e.seen=++g.clock;return e;};
    if(!id){const key='atlas-'+(++g.n);g.calendars.set(key,{...body,events:new Map()});return Response.json({id:key});}
    const cal=g.calendars.get(id);if(!cal)return status(404);
    if(method==='GET'){
      const since=Number(u.searchParams.get('syncToken')??0);
      assert.equal(u.searchParams.get('timeMin'),null,'een sync-token verdraagt geen tijdvenster');
      if(since&&g.expired){g.expired=false;return status(410);}
      return Response.json({items:[...cal.events.values()].filter(e=>e.seen>since).map(({id,status,start})=>({id,status,start})),nextSyncToken:String(g.clock)});
    }
    const old=cal.events.get(eid??body?.id);
    if(method==='POST'){if(old)return status(409);cal.events.set(body.id,stamp(body));return Response.json(body);}
    if(!old||method==='DELETE'&&old.status==='cancelled')return status(old?410:404);
    if(method==='DELETE'){stamp(old).status='cancelled';return status(204);}
    cal.events.set(eid,stamp({id:eid,...body}));return Response.json(body);
  };
  // Wat jij zelf in de Google-app doet.
  g.drag=(name,start)=>{const e=g.live().find(e=>e.summary.startsWith(name));e.start=start;e.seen=++g.clock;return e.id;};
  g.trash=name=>{const e=g.live().find(e=>e.summary.startsWith(name));e.status='cancelled';e.seen=++g.clock;};
  g.live=()=>[...g.calendars.values()].flatMap(c=>[...c.events.values()]).filter(e=>e.status==='confirmed');
  return g;
}
function setup(t,calendar={},every){
  save('planning',{});
  save('oauth-google',{client_id:'unit',refresh_token:'unit'});
  const g=google(t),db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());
  const c=structuredClone(defaults);
  c.google={clientId:'unit',clientSecret:'unit'};Object.assign(c.calendar,{enabled:true,write:true},calendar);
  return {g,db,c,p:planner(db.outbox,{config:()=>c,every})};
}
const plan=(db,routine,at,date=tomorrow)=>db.record({date,routine,action:'accept',reason:at?'om '+at:''});

test('afspraak: tijd, middernacht, hele dag en geldige id',()=>{
  const base={day:'2026-12-31',label:'Krachttraining',minutes:75,xp:100,skill:'Strength'};
  assert.deepEqual(event({...base,at:'18:30'}).end,{dateTime:'2026-12-31T19:45:00',timeZone:'Europe/Amsterdam'});
  assert.equal(event({...base,at:'23:30'}).end.dateTime,'2027-01-01T00:45:00');
  const whole=event({...base,at:null});
  assert.deepEqual([whole.start,whole.end,whole.transparency],[{date:'2026-12-31'},{date:'2027-01-01'},'transparent']);
  assert.match(eventId('2026-12-31','c-0123456789'),/^[0-9a-v]{5,1024}$/);
  assert.notEqual(eventId('2026-12-31','gym'),eventId('2026-12-30','gym'));
});

test('toestemming vraagt alleen een eigen agenda en alleen als je het aanzet',()=>{
  const c=structuredClone(defaults);c.google={clientId:'unit',clientSecret:'unit'};c.calendar.enabled=true;
  const scopes=()=>new URL(authorize('google',c).url).searchParams.get('scope').split(' ').map(s=>s.split('/').pop());
  assert.equal(scopes().includes('calendar.app.created'),false);
  c.calendar.write=true;
  assert.equal(scopes().includes('calendar.app.created'),true);
  assert.equal(scopes().some(s=>['calendar','calendar.events','calendar.events.owned'].includes(s)),false);
});

test('inplannen, verplaatsen, afronden en terugdraaien lopen mee in Google',async t=>{
  const {g,db,p}=setup(t);
  plan(db,'gym','18:30');plan(db,'learn');
  await p.sync(true);
  assert.deepEqual([g.calendars.size,[...g.calendars.values()][0].summary],[1,'Atlas Seasons']);
  assert.deepEqual(g.live().map(e=>[e.summary,e.start.dateTime??e.start.date]),[['Krachttraining',tomorrow+'T18:30:00'],['10 kennisvragen',tomorrow]]);
  const n=g.log.length;
  await p.sync(true);assert.equal(g.log.length,n,'zonder wijziging geen verkeer');
  plan(db,'gym','20:00');db.record({date:tomorrow,routine:'learn',action:'defer'});
  await p.sync(true);
  assert.deepEqual(g.live().map(e=>e.start.dateTime),[tomorrow+'T20:00:00']);
  // Opnieuw inplannen van iets dat eerder is weggehaald geeft geen dubbele afspraak.
  plan(db,'learn','09:00');await p.sync(true);
  assert.equal(g.live().length,2);
  plan(db,'build','10:00',today);await p.sync(true);
  db.record({date:today,routine:'build',action:'done'});await p.sync(true);
  assert.equal(g.live().length,3,'gedaan blijft staan');
  db.record({date:today,routine:'build',action:'undo'});await p.sync(true);
  assert.equal(g.live().length,2);
  assert.deepEqual([p.status().enabled,p.status().error],[true,null]);
});

test('een aangepaste of gearchiveerde challenge werkt de afspraak bij',async t=>{
  const {g,db,p}=setup(t);
  const q=db.quests.save({label:'Hardlopen',skill:'Endurance',effort:2,cadence:'week',times:2,minutes:45});
  plan(db,q.id,'07:00');await p.sync(true);
  db.quests.save({...q,label:'Rustig hardlopen',times:2,minutes:60});await p.sync(true);
  assert.deepEqual(g.live().map(e=>[e.summary,e.end.dateTime]),[['Rustig hardlopen',tomorrow+'T08:00:00']]);
  db.quests.archive(q.id,true);await p.sync(true);
  assert.equal(g.live().length,0);
});

test('wat je in Google zelf verwijdert komt niet vanzelf terug, een verwijderde agenda wel',async t=>{
  const {g,db,p}=setup(t);
  plan(db,'gym','18:30');await p.sync(true);
  g.live()[0].status='cancelled';
  await p.sync(true);assert.equal(g.live().length,0);
  plan(db,'gym','19:00');await p.sync(true);assert.equal(g.live().length,1);
  g.calendars.clear();
  plan(db,'learn','09:00');await p.sync(true);
  assert.deepEqual([g.calendars.size,g.live().length,p.status().error],[1,2,null]);
});

test('uitval en ontbrekende rechten raken je planning niet en worden later ingehaald',async t=>{
  const {g,db,p}=setup(t);
  g.fail=403;plan(db,'gym','18:30');await p.sync();
  assert.equal(p.status().error,'consent');
  assert.equal(db.today(tomorrow).current[0].at,'18:30');
  const n=g.log.length;
  await p.sync();assert.equal(g.log.length,n,'de minuuttik wacht na een fout');
  g.fail=503;await p.sync(true);assert.equal(p.status().error,'offline');
  g.fail=0;await p.sync(true);
  assert.deepEqual([p.status().error,g.live().length],[null,1]);
});

test('uitgeschakeld verstuurt Atlas niets en de eigen agenda telt nergens mee',async t=>{
  const off=setup(t,{write:false});
  plan(off.db,'gym','18:30');await off.p.sync(true);
  assert.deepEqual([off.g.log.length,off.p.status().enabled],[0,false]);
  const {db,p,c,g}=setup(t);
  plan(db,'gym','18:30');await p.sync(true);
  assert.equal(read('planning').calendar,[...g.calendars.keys()][0]);
  assert.deepEqual((await googleList(c)).map(x=>x.id),['primary']);
});

const at=(d,time)=>({dateTime:d+'T'+time+':00+01:00'}),later=add(today,3);
const spot=(db,d)=>db.today(d).current.filter(x=>x.action==='accept').map(x=>[x.routine,x.at]);
test('verschuiven in Google verschuift de challenge in Atlas, met dezelfde afspraak',async t=>{
  const {g,db,p}=setup(t,{},0);
  plan(db,'gym','18:30');await p.sync(true);
  db.weekly.move({date:tomorrow,routine:'gym',note:'Benen en rug'});await p.sync(true);
  assert.deepEqual(g.live().map(e=>e.summary),['Krachttraining · Benen en rug']);
  const id=g.drag('Kracht',at(tomorrow,'20:15')),writes=()=>g.log.filter(x=>!x.startsWith('GET')).length,n=writes();
  await p.sync();
  assert.deepEqual(spot(db,tomorrow),[['gym','20:15']]);
  g.drag('Kracht',at(later,'07:45'));await p.sync();
  assert.deepEqual([spot(db,tomorrow),spot(db,later),db.today(later).current[0].note],[[],[['gym','07:45']],'Benen en rug']);
  await p.sync();
  assert.equal(writes(),n,'Atlas schrijft jouw eigen verschuiving niet terug');
  // Op de oude dag opnieuw inplannen geeft een tweede afspraak en raakt de eerste niet.
  plan(db,'gym','12:00');await p.sync(true);
  assert.deepEqual(g.live().map(e=>[e.id===id,e.start.dateTime.slice(0,16)]).sort(),[[false,tomorrow+'T12:00'],[true,later+'T07:45']].sort());
  // Ook een dag zonder tijd werkt.
  g.calendars.values().next().value.events.get(id).start={date:later};g.calendars.values().next().value.events.get(id).seen=++g.clock;
  await p.sync();assert.deepEqual(spot(db,later),[['gym',null]]);
});

test('verwijderen in Google haalt het van je planning, gedaan blijft gedaan',async t=>{
  const {g,db,p}=setup(t,{},0);
  plan(db,'gym','18:30');plan(db,'build','10:00',today);await p.sync(true);
  db.record({date:today,routine:'build',action:'done'});await p.sync(true);
  g.trash('Kracht');g.trash('30 minuten');await p.sync();
  assert.deepEqual([spot(db,tomorrow),db.today(today).current.find(x=>x.routine==='build').action],[[],'done']);
  await p.sync();assert.equal(g.live().length,0,'een verwijderde afspraak komt niet terug');
});

test('wat niet kan zet Atlas terug, en een nieuwere keuze in Atlas wint',async t=>{
  const {g,db,p}=setup(t,{},0);
  plan(db,'gym','18:30');await p.sync(true);
  g.drag('Kracht',at(add(today,-1),'18:30'));await p.sync();
  assert.deepEqual([spot(db,tomorrow),g.live()[0].start.dateTime],[[['gym','18:30']],tomorrow+'T18:30:00']);
  plan(db,'gym','09:00',later);await p.sync(true);
  g.live().find(e=>e.start.dateTime.startsWith(tomorrow)).start=at(later,'21:00');g.clock++;
  [...g.calendars.values()][0].events.forEach(e=>{if(e.start.dateTime.startsWith(later+'T21'))e.seen=g.clock;});
  await p.sync();
  assert.deepEqual([spot(db,tomorrow),spot(db,later)],[[['gym','18:30']],[['gym','09:00']]],'twee keer op één dag kan niet');
  g.live().find(e=>e.start.dateTime.startsWith(later)).start=at(later,'22:00');
  [...g.calendars.values()][0].events.forEach(e=>{e.seen=++g.clock;});
  plan(db,'gym','08:00',later);await p.sync(true);
  assert.deepEqual([spot(db,later),g.live().map(e=>e.start.dateTime.slice(0,16)).sort()],[[['gym','08:00']],[tomorrow+'T18:30',later+'T08:00']]);
});

test('een verlopen sync-token en een planning uit versie 0.8 blijven werken',async t=>{
  const {g,db,p}=setup(t,{},0);
  plan(db,'gym','18:30');await p.sync(true);
  g.expired=true;g.drag('Kracht',at(tomorrow,'19:00'));await p.sync();
  assert.deepEqual([spot(db,tomorrow),p.status().error],[[['gym','19:00']],null]);
  const file=join(dir,'oud.sqlite'),{DatabaseSync}=await import('node:sqlite'),raw=new DatabaseSync(file);
  raw.exec("CREATE TABLE exported(day TEXT,routine TEXT,hash TEXT NOT NULL,PRIMARY KEY(day,routine)) WITHOUT ROWID;INSERT INTO exported VALUES('"+tomorrow+"','gym','oud')");raw.close();
  const old=open(file,()=>config('routines.json'));t.after(()=>old.close());
  plan(old,'gym','18:30');
  assert.deepEqual(old.outbox.jobs(today).map(j=>[j.id,j.known]),[[eventId(tomorrow,'gym'),true]]);
});

test('een gepland moment verplaatsen en beschrijven',t=>{
  const db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());
  plan(db,'gym','18:30');
  db.weekly.move({date:tomorrow,routine:'gym',to:later,at:'10:00',note:'  Borst   en schouders '});
  assert.deepEqual(db.today(later).current.map(x=>[x.action,x.at,x.note]),[['accept','10:00','Borst en schouders']]);
  assert.equal(db.today(tomorrow).current[0].action,'undo');
  for(const wrong of [{date:tomorrow},{date:later,to:add(today,-1)},{date:later,at:'25:00'},{date:later,note:'x'.repeat(141)},{date:later,note:5}])
    assert.throws(()=>db.weekly.move({routine:'gym',...wrong}),e=>e.status>=400);
  assert.match(db.quests.list()[0].task,/Hevy/);
  const own=db.quests.save({...db.quests.list().find(r=>r.id==='gym'),times:2,todo:'Volledig schema uit de app'});
  assert.equal(own.task,'Volledig schema uit de app');
  assert.match(db.quests.save({...own,times:2,todo:'',metric:'strength',min:1}).task,/Hevy/);
});
