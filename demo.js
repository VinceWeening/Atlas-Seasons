import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {open,config,local} from './store.js';
import {api} from './server.js';

// No collector, settings, credentials or on-disk database in preview mode.
export function preview(){
  const rules=config('routines.json');
  const db=open(':memory:',()=>rules);
  const today=Date.parse(local()[0]);
  for(let i=-34;i<=6;i++){
    const date=new Date(today+i*86400000).toISOString().slice(0,10);
    const n=i+35;
    db.storage.ingest('calendar',{[date]:{busyMinutes:[240,390,180,310,345,60,95][n%7]}},{});
    if(i>0)continue;
    db.storage.ingest('home',{[date]:{
      steps:i===0?6840:3400+n*1499%9700,
      sleepMinutes:395+n*41%125,bodyBattery:42+n*13%52
    }},{});
    if(i<0){
      const routine=rules.routines[n%rules.routines.length].id;
      db.record({date,routine,action:n%6?'done':'defer'});
    }
  }
  const sources={calendar:{enabled:true},home:{enabled:true},hevy:{enabled:false},spotify:{enabled:false}};
  const server=api(db,randomBytes(32).toString('hex'),{status:()=>({sources})},'demo');
  server.once('close',()=>db.close());
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=preview();
  server.once('error',e=>{console.error(e.code==='EADDRINUSE'?'Poort 8793 is al bezet. Sluit de vorige demo.':e.message);process.exitCode=1;});
  server.listen(8793,'127.0.0.1',()=>console.log('Atlas Demo met fictieve gegevens op http://127.0.0.1:8793'));
}
