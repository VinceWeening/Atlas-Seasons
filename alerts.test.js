import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecipheriv,createECDH,createPublicKey,hkdfSync,randomBytes,verify} from 'node:crypto';
import {alerts,dayEvents,encrypt,ticket} from './alerts.js';
import {open,config} from './store.js';

const raw=s=>Buffer.from(s,'base64url');
// Een nagebootst toestel dat zijn eigen meldingen kan ontsleutelen.
function phone(host='web.push.apple.com'){
  const ec=createECDH('prime256v1');ec.generateKeys();
  const auth=randomBytes(16),pub=ec.getPublicKey();
  return {endpoint:'https://'+host+'/'+randomBytes(20).toString('hex'),keys:{p256dh:pub.toString('base64url'),auth:auth.toString('base64url')},
    open(body){
      const salt=body.subarray(0,16),theirs=body.subarray(21,86),data=body.subarray(86);
      const derive=(k,s,i,n)=>Buffer.from(hkdfSync('sha256',k,s,i,n));
      const key=derive(ec.computeSecret(theirs),auth,Buffer.concat([Buffer.from('WebPush: info\0'),pub,theirs]),32);
      const d=createDecipheriv('aes-128-gcm',derive(key,salt,'Content-Encoding: aes128gcm\0',16),derive(key,salt,'Content-Encoding: nonce\0',12));
      d.setAuthTag(data.subarray(-16));
      const text=Buffer.concat([d.update(data.subarray(0,-16)),d.final()]);
      assert.equal(text.at(-1),2);return JSON.parse(text.subarray(0,-1));
    }};
}
function setup(t,agenda=async()=>[]){
  const db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());
  const files={},log=[],net={status:201};
  const a=alerts(db,{read:k=>files[k]?JSON.parse(files[k]):null,save:(k,v)=>{files[k]=JSON.stringify(v);},agenda,
    post:async(url,o)=>{if(net.status===0)throw Error('weg');log.push({url,...o});return new Response(null,{status:net.status});}});
  return {db,a,log,net,files};
}
const at=(d,t)=>new Date(d+'T'+t+':00+01:00'); // december, Nederlandse tijd

test('versleuteling volgt het voorbeeld uit RFC 8291',()=>{
  const body=encrypt('When I grow up, I want to be a watermelon',{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},
    'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',raw('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(body.toString('base64url'),'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('het aanvraagbewijs klopt en bevat geen persoonsgegevens',t=>{
  const {a,files}=setup(t),{key}=a.info(),secret=JSON.parse(files.push).key;
  const [,jwt,k]=ticket('https://web.push.apple.com/abc',secret).match(/^vapid t=(\S+), k=(\S+)$/),[h,p,s]=jwt.split('.');
  assert.equal(k,key);
  const {d,...pub}=secret;
  assert.ok(d&&verify('sha256',Buffer.from(h+'.'+p),{key:createPublicKey({key:pub,format:'jwk'}),dsaEncoding:'ieee-p1363'},raw(s)));
  const claims=JSON.parse(raw(p));
  assert.deepEqual([claims.aud,claims.sub],['https://web.push.apple.com','mailto:atlas@example.com']);
  assert.ok(!JSON.stringify(a.info()).includes(d),'de privésleutel blijft op de server');
});

test('ochtend, vlak voor een challenge en vrijdag: elk één keer',async t=>{
  const {db,a,log}=setup(t,async()=>[{at:'09:00',title:'Stage'}]),p=phone(),text=i=>p.open(log.at(i).body);
  a.subscribe({subscription:p,label:'iPhone'},at('2026-12-15','20:00'));
  db.record({date:'2026-12-16',routine:'gym',action:'accept',reason:'om 18:30'});
  db.weekly.move({date:'2026-12-16',routine:'gym',note:'Benen en rug'},'2026-12-16');
  await a.tick(at('2026-12-16','07:59'));assert.equal(log.length,0);
  await a.tick(at('2026-12-16','08:00'));await a.tick(at('2026-12-16','08:01'));
  assert.equal(log.length,1);
  const m=text(-1);
  assert.match(m.body,/^09\.00 Stage\n18\.30 Krachttraining: Benen en rug\nTip: /);
  // Een kwartier reizen: het seintje komt een kwartier voor vertrek.
  await a.tick(at('2026-12-16','17:59'));assert.equal(log.length,1);
  await a.tick(at('2026-12-16','18:00'));await a.tick(at('2026-12-16','18:05'));
  assert.equal(log.length,2);
  assert.deepEqual([text(-1).title,text(-1).body.split('\n').slice(0,2).join('|').replace(/ · .*/,''),log.at(-1).headers.urgency,log.at(-1).headers.ttl],['Over 15 minuten vertrekken: Krachttraining','Benen en rug|Begint om 18.30','high','900']);
  // Verplaatst: dan hoort er een nieuwe herinnering bij. Afgerond: geen herinnering.
  db.weekly.move({date:'2026-12-16',routine:'gym',at:'20:00'},'2026-12-16');
  await a.tick(at('2026-12-16','19:35'));assert.equal(log.length,3);
  db.record({date:'2026-12-16',routine:'learn',action:'accept',reason:'om 21:00'});
  db.record({date:'2026-12-16',routine:'learn',action:'skip'});
  await a.tick(at('2026-12-16','20:50'));assert.equal(log.length,3);
  await a.tick(at('2026-12-18','16:59'));await a.tick(at('2026-12-18','17:00'));await a.tick(at('2026-12-18','17:01'));
  assert.equal(log.length,4);assert.match(text(-1).title,/week 52/);assert.equal(text(-1).page,'week');
});

test('afspraken in de briefing: alleen van vandaag, met agendanaam als de titel ontbreekt',async()=>{
  const ms=t=>Date.parse(t+':00+01:00'),d='2026-12-16';
  const items=await dayEvents(d,async()=>({sources:[
    {name:'Stage',busy:true,events:[{title:'',start:ms(d+'T09:00'),end:ms(d+'T17:00')},{title:'Nacht',start:ms('2026-12-15T22:00'),end:ms(d+'T06:00')}]},
    {name:'iemand@example.com',busy:true,events:[{title:'',start:ms(d+'T18:00'),end:ms(d+'T19:00')},{title:'Vrij blok',free:true,start:ms(d+'T12:00'),end:ms(d+'T13:00')}]},
    {name:'Feestdagen',busy:false,events:[{title:'Feest',allDay:true,dayStart:d,dayEnd:'2026-12-17'}]},
    {name:'Thuis',busy:true,events:[{title:'Jarig',allDay:true,dayStart:d,dayEnd:'2026-12-17'}]}]}));
  assert.deepEqual(items,[{at:'09:00',title:'Stage'},{at:'18:00',title:'Persoonlijk'},{at:null,title:'Jarig'}]);
});

test('elke soort apart uit te zetten en geen vrijdagbericht als je plan al klaarstaat',async t=>{
  const {db,a,log}=setup(t);
  a.subscribe({subscription:phone()},at('2026-12-15','20:00'));
  a.edit({morning:false,before:false,friday:true,at:'07:30',lead:30});
  db.record({date:'2026-12-16',routine:'gym',action:'accept',reason:'om 18:30'});
  await a.tick(at('2026-12-16','08:00'));await a.tick(at('2026-12-16','18:20'));
  db.weekly.choose({week:'2026-12-21',mode:'balanced'},'2026-12-18');
  await a.tick(at('2026-12-18','17:00'));
  assert.equal(log.length,0);
  for(const wrong of [{at:'7:30'},{lead:0},{lead:500},{morning:'ja'}])assert.throws(()=>a.edit({morning:true,before:true,friday:true,at:'08:00',lead:15,...wrong}));
});

test('uitval wordt opnieuw geprobeerd en een verdwenen toestel verdwijnt uit de lijst',async t=>{
  const {a,log,net}=setup(t);
  a.subscribe({subscription:phone()},at('2026-12-15','20:00'));
  net.status=0;await a.tick(at('2026-12-16','08:00'));assert.equal(a.info().devices[0].error,'offline');
  net.status=503;await a.tick(at('2026-12-16','08:01'));
  net.status=201;await a.tick(at('2026-12-16','08:02'));await a.tick(at('2026-12-16','08:03'));
  assert.deepEqual([log.length,a.info().devices[0].error],[2,null]);
  net.status=410;await assert.rejects(a.test({}),/Zet ze opnieuw aan/);
  assert.equal(a.info().devices.length,0);
  await a.tick(at('2026-12-17','08:00'));assert.equal(log.length,3);
});

test('alleen echte pushdiensten en geldige sleutels',t=>{
  const {a}=setup(t),good=phone();
  for(const endpoint of ['http://web.push.apple.com/a','https://127.0.0.1/a','https://web.push.apple.com.kwaad.nl/a','https://kwaad.nl/push.apple.com/a','https://x@web.push.apple.com/a',5])
    assert.throws(()=>a.subscribe({subscription:{...good,endpoint}}),e=>e.status===400,String(endpoint));
  assert.throws(()=>a.subscribe({subscription:{...good,keys:{...good.keys,p256dh:Buffer.alloc(65,4).toString('base64url')}}}),e=>e.status===400);
  a.subscribe({subscription:good});a.subscribe({subscription:good});
  a.subscribe({subscription:phone('updates.push.services.mozilla.com')});
  assert.equal(a.info().devices.length,2,'hetzelfde toestel telt één keer');
  assert.equal(a.unsubscribe({id:a.info().devices[0].id}).devices.length,1);
});
