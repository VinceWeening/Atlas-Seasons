import {ensure} from './settings.js';

const dateOk=d=>/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
function validate(d,m){
  ensure(dateOk(d)&&m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length);
  for(const [k,v] of Object.entries(m)){
    ensure(/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(k)&&Number.isFinite(v));
    if(['steps','sleepMinutes','busyMinutes','bodyBattery','energy'].includes(k))
      ensure(Number.isInteger(v)&&v>=0&&v<=({steps:1000000,sleepMinutes:1440,busyMinutes:1440,bodyBattery:100,energy:100})[k]);
  }
}
export function tables(db){
  db.exec(`CREATE TABLE IF NOT EXISTS collected(
    source TEXT, day TEXT, metrics TEXT NOT NULL, PRIMARY KEY(source,day));
    CREATE INDEX IF NOT EXISTS collected_day ON collected(day);
    CREATE TABLE IF NOT EXISTS collector_events(
      source TEXT,id TEXT,day TEXT,kind TEXT,PRIMARY KEY(source,id));
    CREATE INDEX IF NOT EXISTS collector_day ON collector_events(source,day);
    CREATE TABLE IF NOT EXISTS home_samples(
      origin TEXT,id TEXT,at INTEGER,value REAL,unit TEXT,PRIMARY KEY(origin,id,at));
    CREATE INDEX IF NOT EXISTS home_age ON home_samples(at);
    CREATE TABLE IF NOT EXISTS sync_status(source TEXT PRIMARY KEY,info TEXT NOT NULL);`);
  const put=db.prepare('INSERT OR REPLACE INTO collected VALUES(?,?,?)');
  const status=db.prepare('INSERT OR REPLACE INTO sync_status VALUES(?,?)');
  const lookup=db.prepare('SELECT info FROM sync_status WHERE source=?');
  const info=s=>JSON.parse(lookup.get(s)?.info||'{}');
  const mark=(s,v)=>status.run(s,JSON.stringify(v));
  const sample=db.prepare('INSERT OR REPLACE INTO home_samples VALUES(?,?,?,?,?)');
  const pruneHome=()=>db.prepare('DELETE FROM home_samples WHERE at<?').run(Date.now()-30*86400000);
  const homeHistory=(origin,id)=>db.prepare('SELECT at,value,unit FROM home_samples WHERE origin=? AND id=? AND at>=? ORDER BY at')
    .all(origin,id,Date.now()-30*86400000);
  function ingest(source,result,meta){
    db.exec('BEGIN IMMEDIATE');
    try{
      let count=0;
      if(result.unchanged===true&&source==='apple')count=info(source).rows;
      else if(['spotify','github'].includes(source)){
        const insert=db.prepare('INSERT OR IGNORE INTO collector_events VALUES(?,?,?,?)');
        const group=db.prepare('SELECT kind,count(*) AS n FROM collector_events WHERE source=? AND day=? GROUP BY kind');
        const days=new Set();
        for(const [d,id,kind] of result.events){
          ensure(dateOk(d)&&/^\d+$/.test(id)&&/^[A-Za-z]+$/.test(kind));
          insert.run(source,id,d,kind);
          days.add(d);
        }
        for(const d of days)put.run(source,d,JSON.stringify(Object.fromEntries(group.all(source,d).map(x=>[x.kind,x.n]))));
        count=days.size;
      }else{
        const ha=source==='home'&&Array.isArray(result.samples);
        if(ha){
          const at=Math.floor(Date.now()/900000)*900000;
          for(const [id,value,unit] of result.samples)sample.run(result.origin,id,at,value,unit);
        }
        const data=source==='apple'||ha?result.snapshot:result;
        ensure(data&&typeof data==='object'&&!Array.isArray(data));
        for(const [d,metrics] of Object.entries(data)){
          validate(d,metrics);
          put.run(source,d,JSON.stringify(metrics));
          count++;
        }
      }
      mark(source,{...meta,rows:source==='home'?(result.discovered??count):count,fingerprint:source==='apple'?result.fingerprint||info(source).fingerprint:undefined});
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  const byDay=db.prepare('SELECT source,metrics FROM collected WHERE day=?');
  const daily=d=>Object.fromEntries(byDay.all(d).map(x=>[x.source,JSON.parse(x.metrics)]));
  const context=d=>merge(daily(d));
  // Eén leesactie voor een hele periode. Geeft per dag de waarden per bron.
  function range(from,to){
    const out=new Map();
    for(const r of db.prepare('SELECT source,day,metrics FROM collected WHERE day BETWEEN ? AND ? ORDER BY day').all(from,to)){
      if(!out.has(r.day))out.set(r.day,{});
      out.get(r.day)[r.source]=JSON.parse(r.metrics);
    }
    return out;
  }
  function merge(m){
    const out={};
    for(const field of ['sleepMinutes','bodyBattery','busyMinutes','energy','steps']){
      const value=m.manual?.[field]??m.phone?.[field]??m.calendar?.[field]??m.garmin?.[field]??m.home?.[field]??m.apple?.[field];
      if(value!=null)out[field]=value;
    }
    return out;
  }
  function annual(year,until){
    const out=Object.create(null);
    const rows=db.prepare('SELECT * FROM collected WHERE day BETWEEN ? AND ? AND day<=? ORDER BY day')
      .all(year+'-01-01',year+'-12-31',until);
    for(const r of rows){
      const metrics=out[r.source]??=Object.create(null);
      for(const [key,value] of Object.entries(JSON.parse(r.metrics))){
        const x=metrics[key]??={days:0,last:0,total:0};
        x.days++; x.total+=value;x.last=value;x.lastDay=r.day;
      }
    }
    for(const [source,metrics] of Object.entries(out))for(const [key,x] of Object.entries(metrics)){
      x.mean=Math.round(x.total*100/x.days)/100;
      if(['system','immich','jellyfin','weather'].includes(source)||
        ['bodyBattery','energy','restingBpm','hrvMs','weightKg','stress','sleepScore'].includes(key)||
        (['home','manual','phone'].includes(source)&&!['steps','sleepMinutes','busyMinutes','activeKcal','exerciseMinutes','walkingKm'].includes(key)))delete x.total;
    }
    return out;
  }
  function phone(d,values){
    const metrics={...daily(d).phone,...values};
    validate(d,metrics);
    put.run('phone',d,JSON.stringify(metrics));
    return metrics;
  }
  function resetCalendar(today){
    db.prepare("DELETE FROM collected WHERE source='calendar' AND day>=?").run(today);
    mark('calendar',{});
  }
  return {resetCalendar,homeHistory,pruneHome,ingest,mark,info,daily,annual,context,merge,range,phone};
}
