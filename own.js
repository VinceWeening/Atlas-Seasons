// Wat niet in je agenda's staat: eigen afspraken met een reden, en de reistijd rond elke agenda.
import {randomBytes} from 'node:crypto';
import {add,check,day,line,local,number} from './base.js';
import {midnight} from './collect/providers.js';

export const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
// Minuten vanaf middernacht naar een tijdstip. Ook op de dag dat de klok verspringt blijft 18.00 gewoon 18.00.
export function moment(d,m){
  const on=add(d,Math.floor(m/1440)),rest=m%1440,guess=midnight(on)+rest*60000,[shown,time]=local(new Date(guess));
  return guess+(rest-minutes(time)+(shown===on?0:shown>on?-1440:1440))*60000;
}
// Van en tot in minuten. Ligt 'tot' niet na 'van', dan loopt de afspraak door na middernacht.
export function period(b){
  check([b.from,b.to].every(t=>typeof t==='string'&&clock.test(t)),'Kies een geldige begin- en eindtijd');
  const start=minutes(b.from),stop=minutes(b.to);
  check(start!==stop,'Begin en einde zijn gelijk');
  return {start,stop:stop>start?stop:stop+1440};
}

export const ownSource='atlas';
export function ownAgenda(db){
  db.exec(`CREATE TABLE IF NOT EXISTS blocks(id TEXT PRIMARY KEY,day TEXT NOT NULL,start INTEGER NOT NULL,stop INTEGER NOT NULL,
      title TEXT NOT NULL,kind TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS blockdays ON blocks(day);
    CREATE TABLE IF NOT EXISTS trips(source TEXT PRIMARY KEY,minutes INTEGER NOT NULL) WITHOUT ROWID;`);
  const get=id=>typeof id==='string'?db.prepare('SELECT * FROM blocks WHERE id=?').get(id):undefined;
  // 'event' is bezette tijd. 'rest' betekent: plan hier niets, maar het telt niet als drukte.
  function save(b){
    const old=b.id===undefined?null:get(b.id);
    check(b.id===undefined||old,'Deze afspraak bestaat niet meer',404);
    const d=day(b.date),title=line(b.title,100,'Geef een omschrijving van maximaal 100 tekens'),kind=b.kind??old?.kind??'event';
    check(['event','rest'].includes(kind),'Onbekende soort');
    check(kind==='event'||typeof b.from==='string'&&clock.test(b.from),'Kies een geldige begintijd');
    const {start,stop}=kind==='rest'?{start:minutes(b.from),stop:1440}:period(b);
    check(old||db.prepare('SELECT count(*) AS n FROM blocks WHERE day=?').get(d).n<20,'Je hebt die dag al 20 eigen afspraken');
    const id=old?.id??'b-'+randomBytes(6).toString('hex');
    db.prepare(`INSERT INTO blocks(id,day,start,stop,title,kind) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      day=excluded.day,start=excluded.start,stop=excluded.stop,title=excluded.title,kind=excluded.kind`).run(id,d,start,stop,title,kind);
    return {ok:true,id};
  }
  function remove(id){
    check(get(id),'Deze afspraak bestaat niet meer',404);
    db.prepare('DELETE FROM blocks WHERE id=?').run(id);
    return {ok:true};
  }
  const list=(from,to)=>db.prepare('SELECT * FROM blocks WHERE day BETWEEN ? AND ? ORDER BY day,start').all(from,to);
  // Bezette minuten op een dag. Een stuk na middernacht hoort bij de volgende dag.
  function busy(d){
    let sum=0;
    for(const b of list(add(d,-1),d))if(b.kind==='event')sum+=b.day===d?Math.min(1440,b.stop)-b.start:Math.max(0,b.stop-1440);
    return sum;
  }
  const trips=()=>new Map(db.prepare('SELECT source,minutes FROM trips').all().map(r=>[r.source,r.minutes]));
  function setTrip(b){
    check(typeof b.source==='string'&&b.source.length>0&&b.source.length<=512,'Onbekende agenda');
    check(number(b.minutes,180),'Kies een reistijd tot en met 180 minuten');
    if(b.minutes)db.prepare('INSERT OR REPLACE INTO trips VALUES(?,?)').run(b.source,b.minutes);
    else db.prepare('DELETE FROM trips WHERE source=?').run(b.source);
    return {ok:true};
  }
  const events=(from,to)=>list(add(from,-1),to).map(b=>({id:b.id,title:b.title,start:moment(b.day,b.start),end:moment(b.day,b.stop),kind:b.kind}));
  // Voegt je eigen afspraken en de reistijden toe aan wat er uit je agenda's komt. 'to' telt niet meer mee.
  function join(data,from,to){
    const trip=trips(),a=midnight(from),b=midnight(to),mine=events(from,to).filter(e=>e.start<b&&e.end>a);
    const extra=mine.length?[{id:ownSource,kind:'own',name:'Zelf toegevoegd',busy:true,owner:true,edit:true,failed:false,blind:false,events:mine}]:[];
    return {...data,sources:[...data.sources,...extra].map(s=>({...s,trip:trip.get(s.id)??0}))};
  }
  return {save,remove,busy,trips,setTrip,events,join};
}
