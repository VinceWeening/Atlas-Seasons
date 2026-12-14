import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {open,config,local} from './store.js';
import {api} from './server.js';
const rules=()=>config('routines.json');
function fresh(t){
  const s=open(':memory:',rules);
  t.after(()=>s.close());
  return s;
}
test('Amsterdam zomer, winter en vrijdagplanning',t=>{
  const s=fresh(t);
  assert.equal(local(new Date('2026-07-01T22:15Z'))[0],'2026-07-02');
  s.tick(new Date('2026-12-11T16:59Z'));
  assert.equal(s.original('2026-12-14'),null);
  s.tick(new Date('2026-12-11T17:00Z'));
  assert.equal(s.original('2026-12-14').mode,'normal');
  for(let i=14;i<=20;i++) s.update('2026-12-'+i,{busyMinutes:60});
  assert.equal(s.plan('2026-12-14').mode,'quiet');
  for(let i=14;i<=20;i++) s.update('2026-12-'+i,{busyMinutes:360});
  s.tick(new Date('2026-12-12T08:00Z'));
  assert.equal(s.plan('2026-12-14').routines[0].target,2);
  assert.equal(s.original('2026-12-14').mode,'normal');
});
test('keuzes, dubbeltelling, jaargrens en undo',t=>{
  const s=fresh(t);
  const entry={date:'2024-12-31',routine:'gym',action:'done'};
  s.record(entry);s.record(entry);
  s.record({...entry,date:'2025-01-01'});
  assert.equal(s.wrapped('2024').xp,100);
  assert.equal(s.wrapped('2025').lifetimeXP,200);
  assert.equal(s.plan('2025-01-01').routines[0].count,2);
  s.record({...entry,action:'undo'});
  assert.equal(s.wrapped('2024').xp,0);
  assert.equal(s.history(entry.date).length,2);
});
test('eigen energie en invoercontrole',t=>{
  const s=fresh(t),d='2025-01-06';
  s.update(d,{bodyBattery:12});
  assert.equal(s.today(d).suggestions.length,1);
  s.update(d,{energy:82});
  assert.equal(s.today(d).lighter,false);
  assert.throws(()=>s.update(d,{energy:110}));
  assert.throws(()=>s.today('2026-02-29'));
});
test('gegevens overleven herstart',t=>{
  const dir=mkdtempSync(tmpdir()+'/atlas-');
  t.after(()=>rmSync(dir,{recursive:true}));
  let s=open(dir+'/db',rules);
  s.record({date:'2025-01-06',routine:'learn',action:'done'});
  s.close();s=open(dir+'/db',rules);
  assert.equal(s.wrapped('2025').xp,25);
  s.close();
});
test('HTTP token, checkin en Wrapped',async t=>{
  const server=api(fresh(t),'test');
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const headers={authorization:'Bearer test','content-type':'application/json'};
  assert.equal((await fetch(base+'/v1/day')).status,401);
  assert.equal((await fetch(base+'/v1/checkin',{headers,method:'POST',body:'{}'})).status,400);
  const r=await fetch(base+'/v1/checkin',{headers,method:'POST',body:JSON.stringify({date:'2025-01-06',routine:'build',action:'done'})});
  assert.equal(r.status,200);
  assert.equal((await (await fetch(base+'/v1/wrapped?year=2025',{headers})).json()).xp,60);
});
test('voorkeur vanaf vier keuzes, geen gebruik van latere keuzes',t=>{
  const s=fresh(t);
  for(const date of ['2024-12-10','2024-12-15','2024-12-21','2024-12-28'])
    s.record({date,routine:'gym',action:'defer'});
  assert.equal(s.today('2024-12-28').insights[0].score,null);
  assert.equal(s.today('2025-01-06').suggestions.at(-1),'gym');
  assert.equal(s.today('2025-04-07').insights[0].samples,0);
  s.record({date:'2024-12-28',routine:'gym',action:'undo'});
  assert.equal(s.today('2025-01-06').insights[0].score,null);
});
test('Wrapped rekent per unieke actieve dag en respecteert ontbrekende metingen',t=>{
  const s=fresh(t);
  for(const date of ['2024-02-28','2024-02-29','2024-03-01'])
    s.record({date,routine:'gym',action:'done'});
  s.record({date:'2024-02-28',routine:'learn',action:'done'});
  s.update('2024-02-29',{energy:0});
  s.update('2024-03-01',{energy:80});
  const w=s.wrapped('2024');
  assert.equal(w.bestMonth.month,'2024-02');
  assert.equal(w.longestActiveRun.days,3);
  assert.deepEqual(w.averages.energy,{days:2,mean:40});
  assert.equal(w.averages.sleepMinutes.mean,null);
});
