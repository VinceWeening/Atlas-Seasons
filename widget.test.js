import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preview} from './demo.js';
import {open,config,local} from './store.js';
import {widget} from './widget.js';

const fresh=t=>{const db=open(':memory:',()=>config('routines.json'));t.after(()=>db.close());return db;};

test('widget: geplande challenge eerst, met begin en einde in Nederlandse tijd',t=>{
  const db=fresh(t),d='2026-07-08';
  const r=db.today(d).week.routines[0];
  db.record({date:d,routine:r.id,action:'accept',reason:'om 17:15'});
  const w=widget(db,db.today(d),new Date('2026-07-08T10:00:00Z'));
  const item=w.items[0];
  assert.equal(w.next,r.id);
  assert.equal(item.state,'planned');
  assert.equal(item.start,'2026-07-08T15:15:00.000Z');
  assert.equal(Date.parse(item.end)-Date.parse(item.start),r.minutes*60000);
  // Is het moment voorbij, dan schuift de widget door naar iets anders.
  assert.notEqual(widget(db,db.today(d),new Date('2026-07-08T21:30:00Z')).next,r.id);
});
test('widget: voltooid telt mee en een notitie lekt niet naar het vergrendelscherm',t=>{
  const db=fresh(t),d=local()[0];
  const [a,b]=db.today(d).week.routines;
  db.record({date:d,routine:a.id,action:'done'});
  db.record({date:d,routine:b.id,action:'accept',reason:'om 23:00'});
  db.weekly.move({date:d,routine:b.id,note:'geheime notitie'});
  const w=widget(db,db.today(d));
  assert.equal(w.done,1);
  assert.equal(w.xp>=a.xp,true);
  assert.equal(w.items.at(-1).id,a.id);
  assert.equal(JSON.stringify(w).includes('geheime'),false);
  assert.equal(w.health.steps,null);
});
test('widget: alleen met toegang, en afvinken mag twee keer aankomen',async t=>{
  const server=preview();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port,headers={authorization:'Bearer demo','content-type':'application/json'};
  assert.equal((await fetch(base+'/v1/widget')).status,401);
  const read=async()=>(await fetch(base+'/v1/widget',{headers})).json();
  const before=await read(),open=before.items.find(x=>x.state!=='done');
  const tick=()=>fetch(base+'/v1/checkin',{method:'POST',headers,body:JSON.stringify({routine:open.id,action:'done'})});
  assert.equal((await tick()).status,200);
  assert.equal((await tick()).status,200);
  const after=await read();
  assert.equal(after.done,before.done+1);
  // Een achievement kan er nog bonus-XP bij geven.
  assert.ok(after.xp>=before.xp+open.xp);
});
