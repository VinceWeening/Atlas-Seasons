import {readFileSync} from 'node:fs';
const [route='day',...args]=process.argv.slice(2);
const body=Object.fromEntries(args.map(pair=>{
  const [field,...rest]=pair.split('=');
  const raw=rest.join('=');
  return [field,(route==='metrics'&&field!=='date')||/^(energy|bodyBattery|sleepMinutes|busyMinutes)$/.test(field)?JSON.parse(raw):raw];
}));
const post=['context','checkin','sync','metrics'].includes(route);
const key=process.env.ATLAS_TOKEN||readFileSync((process.env.DATA_DIR||'data')+'/token','utf8').trim();
const response=await fetch('http://127.0.0.1:'+(process.env.PORT||8791)+'/v1/'+route+(post?'':'?'+new URLSearchParams(body)),{
  headers:{authorization:'Bearer '+key,'content-type':'application/json'},
  method:post?'POST':'GET',body:post?JSON.stringify(body):undefined,redirect:'error'
});
console.log(JSON.stringify(await response.json(),null,2));
if(!response.ok) process.exitCode=1;
