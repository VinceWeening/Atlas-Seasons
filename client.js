import {readFileSync} from 'node:fs';
const [route='day',...args]=process.argv.slice(2);
const body=Object.fromEntries(args.map(pair=>{
  const [field,...rest]=pair.split('=');
  const raw=rest.join('=');
  return [field,(route==='metrics'&&field!=='date')||/^(steps|energy|bodyBattery|sleepMinutes|busyMinutes)$/.test(field)?JSON.parse(raw):raw];
}));
const post=['context','checkin','sync','metrics'].includes(route);
const key=process.env.ATLAS_TOKEN||readFileSync((process.env.DATA_DIR||'data')+'/token','utf8').trim();
if(route==='check'){
  const url='http://127.0.0.1:'+(process.env.PORT||8791)+'/v1/';
  const get=async path=>{
    const r=await fetch(url+path,{headers:{authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('HTTP '+r.status);
    return r.json();
  };
  try{
    const [day,status]=await Promise.all([get('day'),get('sources')]);
    const home=status.sources.home,cal=status.sources.calendar;
    console.log('Atlas '+day.version+' | HA '+(home?.enabled?day.health?.connection||home.error||'onbekend':'uit')+
      ' | Stappen '+(day.health?.fields?.steps?.status||'geen signaal')+
      ' | Agenda '+(cal?.enabled?cal.error||(cal.success?'sync OK':'wacht op sync'):'planning uit'));
  }catch{console.log('Atlas controle niet bereikbaar');}
  process.exit(0);
}
if(route==='diagnose'){
  const url='http://127.0.0.1:'+(process.env.PORT||8791)+'/v1/';
  async function query(trigger=false){
    const r=await fetch(url+(trigger?'sync?scope=diagnose':'sources'),{method:trigger?'POST':'GET',
      headers:{authorization:'Bearer '+key},redirect:'error'});
    if(!r.ok)throw Error('HTTP '+r.status);
    return r.json();
  }
  async function wait(s){
    for(let i=0;s.active&&i<90;i++){
      await new Promise(resolve=>setTimeout(resolve,1000));s=await query();
    }
    return s;
  }
  const state=await wait(await query());
  if(state.active||state.configError){console.log('Synchronisatie bezig of configuratiefout');process.exit(1);}
  const result=await wait(await query(true));
  if(result.active){console.log('Synchronisatie nog bezig. Controleer later met node client.js sources');process.exit(1);}
  for(const name of ['home','gmail','jellyfin']){
    const s=result.sources[name];
    console.log(name,!s.enabled?'uit':s.error||(s.success?'OK':'onbekend'));
  }
  process.exit(0);
}
const response=await fetch('http://127.0.0.1:'+(process.env.PORT||8791)+'/v1/'+route+(post?'':'?'+new URLSearchParams(body)),{
  headers:{authorization:'Bearer '+key,'content-type':'application/json'},
  method:post?'POST':'GET',body:post?JSON.stringify(body):undefined,redirect:'error'
});
console.log(JSON.stringify(await response.json(),null,2));
if(!response.ok) process.exitCode=1;
