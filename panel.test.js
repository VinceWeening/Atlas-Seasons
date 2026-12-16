import test from 'node:test';
import assert from 'node:assert/strict';
import {panel} from './panel.js';

const at=(d,t)=>new Date(d+'T'+t+':00+01:00');
function setup(linked=true){
  const files=linked?{led:{url:'http://led:18746/seasons',key:'k'.repeat(64)}}:{},sent=[],net={status:200,reply:{power:true,bridge:true}};
  const me={level:3,into:120,need:500,xp:25,medals:['a']};
  const store={game:()=>({level:me.level,into:me.into,need:me.need}),series:()=>[{xp:me.xp}],
    medals:{overview:()=>[...me.medals.map(id=>({id,name:'Naam '+id,rarity:'rare',day:'2026-12-16'})),{id:'nog-niet',name:'Nog niet',day:null}]}};
  const p=panel(store,{read:k=>files[k]?structuredClone(files[k]):null,save:(k,v)=>{files[k]=structuredClone(v);},
    post:async(url,o)=>{if(!net.status)throw Error('weg');sent.push({url,auth:o.headers.authorization,...JSON.parse(o.body)});return new Response(JSON.stringify(net.reply),{status:net.status});}});
  return {p,me,sent,net,files};
}

test('overdag je stand, s nachts niets, en alleen een feest bij iets nieuws',async()=>{
  const {p,me,sent}=setup();
  await p.tick(at('2026-12-16','12:00'));
  assert.deepEqual(sent.at(-1),{url:'http://led:18746/seasons',auth:'Bearer '+'k'.repeat(64),xp:{level:3,into:120,need:500,today:25},events:[]});
  me.level=4;me.medals.push('b');
  await p.tick(at('2026-12-16','12:01'));await p.tick(at('2026-12-16','12:02'));
  assert.deepEqual(sent.slice(-2).map(x=>x.events),[[{kind:'level',level:4},{kind:'medal',name:'Naam b',rarity:'rare'}],[]]);
  await p.tick(at('2026-12-16','22:00'));assert.equal(sent.at(-1).xp,null);
  // Om 23 uur door een synchronisatie: wachten tot de ochtend. Door jouzelf: meteen.
  me.medals.push('c');await p.tick(at('2026-12-16','23:00'));assert.deepEqual(sent.at(-1).events,[]);
  await p.tick(at('2026-12-17','08:00'));assert.equal(sent.at(-1).events.length,1);
  me.medals.push('d','e','f','g');await p.tick(at('2026-12-17','23:00'),true);
  assert.deepEqual([sent.at(-1).events,sent.at(-1).xp],[[{kind:'medals',count:4}],null]);
});

test('terugdraaien, een nieuw seizoen en uitval geven geen vals of verloren feest',async()=>{
  const {p,me,sent,net}=setup();
  await p.tick(at('2026-12-16','12:00'));
  net.status=0;me.level=4;await p.tick(at('2026-12-16','12:01'));assert.equal(p.info().status,'weg');
  net.status=200;await p.tick(at('2026-12-16','12:02'));assert.equal(sent.at(-1).events.length,1);
  me.level=3;await p.tick(at('2026-12-16','12:03'));assert.deepEqual(sent.at(-1).events,[]);
  me.level=1;await p.tick(at('2027-01-01','12:00'));assert.deepEqual(sent.at(-1).events,[]);
});

test('keuzes, status en zonder koppeling gebeurt er niets',async()=>{
  const {p,me,sent,net}=setup();
  p.edit({xp:false,party:false});await p.tick(at('2026-12-16','12:00'));me.level=9;await p.tick(at('2026-12-16','12:01'));
  assert.deepEqual([sent.at(-1).xp,sent.at(-1).events],[null,[]]);
  p.edit({xp:true,party:true});await p.tick(at('2026-12-16','12:02'));
  assert.deepEqual(sent.at(-1).events,[],'geen achterstallig feest na aanzetten');
  net.reply={power:true,bridge:false};await p.tick(at('2026-12-16','12:03'));assert.equal(p.info().status,'laptop');
  assert.ok(!JSON.stringify(p.info()).includes('kkk'));
  assert.throws(()=>p.edit({xp:1,party:true}));
  const none=setup(false);await none.p.tick();assert.equal(none.sent.length,0);assert.equal(none.p.info().linked,false);
  await assert.rejects(none.p.test(),/nog niet gekoppeld/);
});

test('aan en uit vanuit de app, met een duidelijke melding als de laptop uit staat',async()=>{
  const {p,sent,net}=setup(),night=at('2026-12-16','23:00');
  net.reply={power:true,bridge:true};
  assert.equal((await p.power({on:true},night)).on,true);
  assert.equal(sent.at(-2).power,true);
  assert.ok(sent.at(-1).xp,'na het aanzetten zie je je stand meteen');
  await p.tick(at('2026-12-17','00:30'));assert.ok(sent.at(-1).xp);
  await p.tick(at('2026-12-17','01:30'));assert.equal(sent.at(-1).xp,null,'na twee uur weer donker');
  net.reply={power:false,bridge:true};assert.equal((await p.power({on:false},night)).status,'uit');
  net.reply={power:false,bridge:false};await assert.rejects(p.power({on:true},night),/laptop/);
  net.reply={power:false,bridge:true};await assert.rejects(p.power({on:true},night),/stekker/);
  net.status=0;await assert.rejects(p.power({on:true},night),/LED Studio/);
  await assert.rejects(p.power({on:'aan'}));
});
