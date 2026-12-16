import {createHash} from 'node:crypto';
import {add} from '../base.js';
import {ensure,read,save} from './settings.js';

// Garmin Connect Personal API: alleen je eigen gegevens, alleen lezen.
// Documentatie: https://developer.garmin.com/gc-developer-program/personal/swagger-docs/
const host='https://personal.connectapi.garmin.com';
const span=28; // Dagen per ronde. Stappen en slaap gaan bij Garmin niet verder dan 28 en 31 dagen per aanvraag.
const ask=(path,authorization,method='GET')=>fetch(host+path,
  {method,headers:{accept:method==='GET'?'application/json':'*/*',authorization},signal:AbortSignal.timeout(20000),redirect:'error'});

// Je sleutel levert een toegangstoken op dat hooguit 24 uur werkt. Atlas bewaart het, want Garmin begrenst het aantal aanvragen.
async function access(key,renew=false){
  ensure(typeof key==='string'&&/^[\x21-\x7e]+$/.test(key),'garmin_key');
  const fingerprint=createHash('sha256').update(key).digest('hex'),old=read('garmin');
  if(!renew&&old?.fingerprint===fingerprint&&old.until-Date.now()>3600000)return old.token;
  const r=await ask('/personalapitoken-service/personal-api/personal-api-key/token','ApiKey '+key,'POST');
  if([400,401,403].includes(r.status))throw Error('garmin_key');
  const token=(await r.text()).trim();
  // Een lege 500 geeft Garmin aan servers in een datacenter of achter een VPN, ook als je sleutel klopt.
  if(r.status===500&&!token)throw Error('garmin_network');
  ensure(r.ok,'HTTP '+r.status);
  let until;
  try{until=1000*JSON.parse(Buffer.from(token.split('.')[1],'base64url')).exp;}catch{}
  ensure(Number.isFinite(until));
  save('garmin',{fingerprint,token,until});
  return token;
}
async function client(key){
  let token=await access(key),renewed=false;
  return async(path,optional=false)=>{
    let r=await ask(path,'Bearer '+token);
    if(r.status===401&&!renewed){
      renewed=true;token=await access(key,true);
      r=await ask(path,'Bearer '+token);
    }
    if(optional&&[403,404].includes(r.status))return null;
    ensure(r.ok,'HTTP '+r.status);
    const body=await r.text();
    return body?JSON.parse(body):null;
  };
}
// Wandelen telt al via je stappen en ademhaling is geen sport. Korter dan tien minuten is meestal een vergissing.
const isSport=(type,seconds)=>seconds>=600&&!/walk|breath|meditat/.test(type);

export async function garmin(c,today){
  const load=await client(c.garmin.key),from=add(today,1-span);
  const out=Object.fromEntries(Array.from({length:span},(_,i)=>[add(from,i),{activities:0,sports:0,distanceM:0,trainingSeconds:0}]));
  const put=(day,name,value)=>{if(out[day]&&Number.isFinite(value)&&value>=0)out[day][name]=Math.round(value);};
  const dates='startDate='+from+'&endDate='+today,seen=new Set();
  for(let start=0;;start+=99){
    ensure(start<990,'pagination');
    const rows=await load('/activitylist-service/activities/search/activities?'+dates+'&limit=99&start='+start)??[];
    ensure(Array.isArray(rows));
    for(const a of rows){
      const o=out[String(a.startTimeLocal).slice(0,10)];
      if(!o||seen.has(a.activityId))continue;
      seen.add(a.activityId);
      const type=String(a.activityType?.typeKey||'other').toLowerCase().replace(/[^a-z0-9_]/g,'').replace(/_v\d+$/,'').slice(0,50),seconds=Math.round(a.duration||0);
      o.activities++;
      o.distanceM+=Math.round(a.distance||0);
      if(!isSport(type,seconds))continue;
      o.sports++;
      o.trainingSeconds+=seconds;
      o['sport_'+type]=(o['sport_'+type]||0)+1;
    }
    if(rows.length<99)break;
  }
  const daily=await load('/usersummary-service/v2/dailysummaries?'+dates);
  ensure(daily===null||Array.isArray(daily.data));
  for(const x of daily?.data??[]){
    if(x.includesWellnessData===false||!/^garmin$/i.test(x.source??'garmin'))continue;
    put(x.calendarDate,'steps',x.movement?.steps?.value);
    put(x.calendarDate,'bodyBattery',x.bodyBattery?.latestValue);
    put(x.calendarDate,'restingBpm',x.heartRate?.restingValue);
    put(x.calendarDate,'stress',x.stress?.avgLevel);
    put(x.calendarDate,'activeKcal',x.calories?.burnedActive);
  }
  const sleep=await load('/sleep-service/sleep/dailySleepSummariesByDate?'+dates)??[];
  ensure(Array.isArray(sleep));
  for(const x of sleep){
    // Nul betekent niet gemeten, niet wakker gebleven.
    put(x.calendarDate,'sleepMinutes',x.sleepTimeSeconds>0?x.sleepTimeSeconds/60:null);
    put(x.calendarDate,'sleepScore',x.sleepScores?.overall?.value);
  }
  // Niet elk horloge meet HRV.
  const hrv=await load('/hrv-service/hrv/daily/'+from+'/'+today,true);
  for(const x of hrv?.hrvSummaries??[])put(x.calendarDate,'hrvMs',x.lastNightAvg);
  return out;
}
