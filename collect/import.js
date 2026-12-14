import {createReadStream,existsSync,readFileSync,statSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {ensure,dir} from './settings.js';
import {dateOf,busy} from './providers.js';

const hour=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',hourCycle:'h23'});
const rules={
  StepCount:['steps','sum'],DistanceWalkingRunning:['walkingKm','sum'],
  ActiveEnergyBurned:['activeKcal','sum'],AppleExerciseTime:['exerciseMinutes','sum'],
  RestingHeartRate:['restingBpm','mean'],HeartRateVariabilitySDNN:['hrvMs','mean'],
  BodyMass:['weightKg','last'],SleepAnalysis:['sleepMinutes','sleep']
};
const parseTime=s=>Date.parse(s?.replace(' ','T').replace(/ ([+-]\d\d)(\d\d)$/,'$1:$2'));
export async function appleXML(file,source){
  const groups=new Map();
  let end=false;
  const lines=createInterface({input:createReadStream(file),crlfDelay:Infinity});
  for await(const line of lines){
    if(line.includes('</HealthData>'))end=true;
    if(!line.includes('<Record '))continue;
    const a=Object.fromEntries(Array.from(line.matchAll(/([A-Za-z]+)="([^"]*)"/g),m=>[m[1],m[2]]));
    const rule=Object.hasOwn(rules,a.type?.replace(/^HK(Quantity|Category)TypeIdentifier/,''))?
      rules[a.type.replace(/^HK(Quantity|Category)TypeIdentifier/,'')]:null;
    if(!rule||!a.sourceName||source&&source!==a.sourceName)continue;
    const [metric,kind]=rule;
    const start=parseTime(a.startDate),stop=parseTime(a.endDate);
    if(!Number.isFinite(start)||!Number.isFinite(stop)||start>stop)continue;
    let v=Number(a.value);
    if(kind==='sleep'){
      if(!/^HKCategoryValueSleepAnalysisAsleep/.test(a.value))continue;
    }else{
      if(!Number.isFinite(v))continue;
      if(metric==='walkingKm'){
        if(!['km','mi','m'].includes(a.unit))continue;
        v*=a.unit==='mi'?1.609344:a.unit==='m'?0.001:1;
      }
      if(metric==='weightKg'){
        if(!['kg','lb'].includes(a.unit))continue;
        if(a.unit==='lb')v*=0.45359237;
      }
      if(metric==='activeKcal'){
        if(!['kcal','kJ'].includes(a.unit))continue;
        if(a.unit==='kJ')v/=4.184;
      }
    }
    const d=dateOf(kind==='sleep' ? stop+(Number(hour.format(stop))>=18?7*3600000:0) : start);
    const key=d+':'+metric;
    if(!groups.has(key))groups.set(key,new Map());
    const sources=groups.get(key);
    if(!sources.has(a.sourceName))sources.set(a.sourceName,{sum:0,n:0,at:0,segments:[]});
    const g=sources.get(a.sourceName);
    if(kind==='sleep')g.segments.push([start,stop]);
    else if(kind==='last'){if(stop>=g.at){g.sum=v;g.at=stop;}}
    else g.sum+=v;
    g.n++;
  }
  ensure(end&&groups.size,'xml');
  const out={};
  for(const [key,sources] of groups){
    const [d,metric]=key.split(':');
    const g=[...sources.values()].sort((a,b)=>b.n-a.n)[0];
    const v=g.segments.length?busy(0,Infinity,g.segments):
      ['restingBpm','hrvMs'].includes(metric)?g.sum/g.n:g.sum;
    (out[d]??={})[metric]=Math.round(v*100)/100;
  }
  return out;
}
export const imports={
  apple:async(c,today,last)=>{
    const file=dir+'/export.xml';
    ensure(existsSync(file),'file');
    const fingerprint=String(statSync(file).mtimeMs)+'/'+c.apple.source;
    if(last?.fingerprint===fingerprint)return {unchanged:true};
    return {snapshot:await appleXML(file,c.apple.source),fingerprint};
  },
  manual:()=>{
    const file=dir+'/daily.json';
    ensure(existsSync(file),'file');
    return JSON.parse(readFileSync(file,'utf8'));
  }
};
