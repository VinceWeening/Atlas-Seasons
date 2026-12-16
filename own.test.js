import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';

const dir=mkdtempSync(join(tmpdir(),'atlas-own-'));
process.env.DATA_DIR=dir;
test.after(()=>rmSync(dir,{recursive:true,force:true}));
const {defaults,save,authorize}=await import('./collect/settings.js');
const {editEvent}=await import('./collect/events.js');
const {event}=await import('./collect/planning.js');
const {schedule}=await import('./collect/agenda.js');
const {moment,period}=await import('./own.js');
const {open,config}=await import('./store.js');

test('reistijd: vertrek en omkleden moeten ook in je vrije tijd passen',()=>{
  const p=vm.runInNewContext(readFileSync(new URL('./web/plan.js',import.meta.url),'utf8')+';({gaps,taken,fitting,startIn,bestStart,clashWith,spent})');
  const gym={minutes:75,travel:15,prep:15,effort:3},busy=(from,to,x={})=>({busy:true,from,to,...x});
  assert.equal(p.spent(gym),120);
  // Precies twee uur vrij: dan begint de training een kwartier na je vertrek.
  assert.equal(p.bestStart([busy(0,900),busy(1020,1440)],gym,540).at,915);
  assert.equal(p.bestStart([busy(0,905),busy(1020,1440)],gym,540),null);
  // Reistijd van een agenda telt ook: werk om 17.00 met een half uur reizen begint eigenlijk om 16.30.
  assert.equal(p.bestStart([busy(0,900),busy(1020,1440,{before:30,after:30})],gym,540),null);
  assert.equal(p.bestStart([busy(0,900),busy(1020,1440,{allDay:true})],gym,540).at>=915,true);
  assert.equal(p.clashWith([busy(1000,1060)],gym,900).from,1000);
  assert.equal(p.clashWith([busy(1005,1060)],gym,900),undefined);
  assert.equal(p.clashWith([{...busy(900,1060),busy:false}],gym,900),undefined);
});

test('challenge bewaart reistijd, ook als een oude app het veld niet meestuurt',t=>{
  const db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());
  const of=id=>db.weekly.view('2026-12-14','2026-12-16').routines.find(r=>r.id===id);
  assert.deepEqual([of('gym').travel,of('gym').prep,of('learn').travel],[15,15,0]);
  const x={label:'Zwemmen',skill:'Endurance',effort:2,cadence:'week',times:1,minutes:45},{id}=db.quests.save({...x,travel:25,prep:10},'2026-12-14');
  db.quests.save({...x,id,label:'Baantjes'},'2026-12-14');
  assert.deepEqual([of(id).label,of(id).travel,of(id).prep],['Baantjes',25,10]);
  assert.throws(()=>db.quests.save({...x,travel:181},'2026-12-14'));
  const e=event({day:'2026-12-16',at:'18:00',label:'Krachttraining',minutes:75,xp:100,skill:'Strength',travel:15});
  assert.match(e.description,/Vertrek om 17\.45/);
});

test('eigen afspraken: bezette tijd, over middernacht, rust en de zomertijd',t=>{
  const db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());
  const {own}=db,d='2026-12-16',id=own.save({date:d,from:'23:00',to:'01:00',title:'Vergadering'}).id;
  assert.deepEqual([own.busy(d),own.busy('2026-12-17')],[60,60]);
  own.save({date:d,from:'20:00',title:'Ziek',kind:'rest'});assert.equal(own.busy(d),60,'rust is geen drukte');
  assert.equal(db.today(d).context.busyMinutes,undefined,'zonder agenda blijft drukte onbekend');
  db.storage.ingest('calendar',{[d]:{busyMinutes:120}},{});assert.equal(db.today(d).context.busyMinutes,180);
  const view=own.join({sources:[{id:'x',events:[]}]},'2026-12-14','2026-12-21');
  assert.deepEqual(view.sources.map(s=>[s.id,s.trip]),[['x',0],['atlas',0]]);
  own.setTrip({source:'x',minutes:20});assert.equal(own.join({sources:[{id:'x',events:[]}]},'2027-01-04','2027-01-11').sources.length,1);
  assert.equal(own.trips().get('x'),20);own.setTrip({source:'x',minutes:0});assert.equal(own.trips().size,0);
  own.save({id,date:d,from:'10:00',to:'11:00',title:'Overleg'});assert.equal(own.events(d,d).length,2);
  own.remove(id);assert.throws(()=>own.remove(id));
  for(const b of [{from:'10:00',to:'10:00'},{from:'25:00',to:'26:00'},{from:'10:00'},{from:'10:00',to:'11:00',kind:'x'},{from:'10:00',to:'11:00',title:''}])assert.throws(()=>own.save({date:d,title:'X',...b}));
  // Op de dagen dat de klok verspringt blijft 18.00 gewoon 18.00.
  assert.equal(new Date(moment('2026-03-29',1080)).toISOString(),'2026-03-29T16:00:00.000Z');
  assert.equal(new Date(moment('2026-10-25',1080)).toISOString(),'2026-10-25T17:00:00.000Z');
  assert.equal(new Date(moment('2026-10-25',60)).toISOString(),'2026-10-24T23:00:00.000Z');
  assert.deepEqual(period({from:'23:00',to:'01:00'}),{start:1380,stop:1500});
});

test('Google: alleen losse afspraken in je eigen agenda zijn aan te passen',async t=>{
  const real=global.fetch;t.after(()=>{global.fetch=real;});
  const log=[],time=(a,b)=>({start:{dateTime:'2026-12-16T'+a+':00+01:00'},end:{dateTime:'2026-12-16T'+b+':00+01:00'}});
  const items={eigen:{id:'eigen',summary:'Sport',...time('18:00','19:00')},gast:{id:'gast',...time('09:00','10:00'),organizer:{self:true},attendees:[{self:true},{}]},
    dag:{id:'dag',start:{date:'2026-12-16'},end:{date:'2026-12-18'}},focus:{id:'focus',eventType:'focusTime',...time('11:00','12:00')}};
  let fail=0;
  global.fetch=async(url,o={})=>{
    const u=new URL(url),method=o.method||'GET';
    if(u.hostname==='oauth2.googleapis.com')return Response.json({access_token:'test',expires_in:3600});
    if(u.pathname.endsWith('/calendarList'))return Response.json({items:[{id:'me',primary:true,summary:'Ik',accessRole:'owner',selected:true},{id:'rooster',summary:'Rooster',accessRole:'reader',selected:true}]});
    if(method!=='GET')log.push([method,u.pathname.split('/calendars/')[1],o.body?JSON.parse(o.body):null]);
    if(fail)return new Response('{}',{status:fail});
    const eid=u.pathname.split('/events/')[1];
    if(method==='DELETE')return new Response(null,{status:204});
    if(eid)return items[eid]?Response.json(items[eid]):new Response('{}',{status:404});
    return Response.json(method==='POST'?{id:'nieuw'}:{items:u.pathname.includes('rooster')?[{id:'les',summary:'Les',...time('13:00','14:00')}]:Object.values(items)});
  };
  const c=structuredClone(defaults);c.google={clientId:'a.apps.googleusercontent.com',clientSecret:'x'};
  Object.assign(c.calendar,{enabled:true,ids:['primary'],titles:true,edit:false});
  save('oauth-google',{refresh_token:'r',client_id:c.google.clientId});
  const change=b=>editEvent(c,{action:'change',source:'primary',id:'eigen',...b});
  await assert.rejects(change({title:'X'}),/opnieuw/);
  const asks=()=>authorize('google',c).url.includes('calendar.events.owned');
  assert.equal(asks(),false);
  c.calendar.edit=true;assert.equal(asks(),true);
  const week=await schedule(c,Date.parse('2026-12-14'),Date.parse('2026-12-21')),[mine,feed]=week.sources;
  assert.deepEqual([mine.edit,feed.edit,feed.owner],[true,false,false]);
  assert.deepEqual(Object.fromEntries(mine.events.map(e=>[e.id,e.lock])),{eigen:null,gast:'guests',dag:null,focus:'type'});
  await change({date:'2026-12-17',from:'23:00',to:'00:30'});
  assert.deepEqual(log.pop(),['PATCH','primary/events/eigen',{start:{dateTime:'2026-12-17T23:00:00',timeZone:'Europe/Amsterdam'},end:{dateTime:'2026-12-18T00:30:00',timeZone:'Europe/Amsterdam'}}]);
  await change({title:'Tennis'});assert.deepEqual(log.pop()[2],{summary:'Tennis'});
  await change({id:'dag',date:'2026-12-20'});assert.deepEqual(log.pop()[2],{start:{date:'2026-12-20'},end:{date:'2026-12-22'}});
  assert.equal((await editEvent(c,{action:'add',source:'primary',date:'2026-12-16',from:'10:00',to:'11:00',title:'Overleg'})).id,'nieuw');log.pop();
  await editEvent(c,{action:'remove',source:'primary',id:'eigen'});assert.equal(log.pop()[0],'DELETE');
  await assert.rejects(change({id:'gast',title:'X'}),/anderen/);
  await assert.rejects(change({id:'focus',title:'X'}));
  await assert.rejects(change({source:'rooster',id:'les',title:'X'}),/abonnement/);
  await assert.rejects(change({source:'vreemd',title:'X'}));
  await assert.rejects(change({id:'../x',title:'X'}));
  await assert.rejects(change({id:'weg',title:'X'}),/bestaat niet meer/);
  assert.equal(log.length,0,'een geweigerde wijziging bereikt Google nooit');
  fail=403;await assert.rejects(change({title:'X'}),e=>e.status!==401&&/opnieuw/.test(e.message));
});

test('nieuwe afspraak: begint waar je drukt en loopt tot waar je loslaat',()=>{
  const newTime=vm.runInNewContext(readFileSync(new URL('./web/drag.js',import.meta.url),'utf8').split('let drag=null')[0]+';newTime');
  const day=[420,1380],is=(x,from,to)=>assert.deepEqual({...x},{from,to});
  // Een tik geeft een uur, vanaf het halve uur of kwartier waar je drukt.
  is(newTime(859,null,30,day),840,900);
  is(newTime(859,null,15,day),855,915);
  // Net boven de lijn van 8.00 is gewoon 8.00, halverwege niet.
  is(newTime(472,null,30,day),480,540);
  is(newTime(465,null,30,day),450,510);
  // Doorslepen omlaag verlengt, omhoog begint eerder. Minstens één stap.
  is(newTime(850,961,30,day),840,960);
  is(newTime(850,845,30,day),840,870);
  is(newTime(850,722,30,day),720,870);
  // Aan de randen blijft hij binnen het raster.
  is(newTime(1379,null,30,day),1350,1380);
  is(newTime(1390,5000,30,day),1350,1380);
  is(newTime(400,100,30,day),420,450);
});

test('slepen: op hele kwartieren, binnen het raster en met dezelfde duur',()=>{
  const dragTime=vm.runInNewContext(readFileSync(new URL('./web/drag.js',import.meta.url),'utf8').split('let drag=null')[0]+';dragTime');
  const day=[420,1380],is=(x,from,to)=>assert.deepEqual({...x},{from,to});
  // Een uur vastgepakt op 20 minuten na het begin.
  is(dragTime({kind:'move',from:600,to:660},747,20,day),720,780);
  is(dragTime({kind:'move',from:600,to:660},100,0,day),420,480);
  is(dragTime({kind:'move',from:600,to:660},2000,0,day),1320,1380);
  // Een rare begintijd komt op een heel kwartier, de duur blijft gelijk.
  is(dragTime({kind:'move',from:610,to:665},640,0,day),645,700);
  // Korter en langer, met minstens een kwartier over.
  is(dragTime({kind:'to',from:600,to:660},722,0,day),600,720);
  is(dragTime({kind:'to',from:600,to:660},300,0,day),600,615);
  is(dragTime({kind:'from',from:600,to:660},900,0,day),645,660);
  is(dragTime({kind:'from',from:600,to:660},100,0,day),420,660);
  // Een nachtdienst loopt na middernacht door en mag dus laat beginnen.
  is(dragTime({kind:'move',from:1320,to:1740},1500,0,day),1350,1770);
});
