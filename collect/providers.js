import {statfsSync} from 'node:fs';
import {bearer,dir,ensure,get} from './settings.js';
import {imports} from './import.js';

const zone='Europe/Amsterdam';
const dateFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,dateStyle:'short'});
export const dateOf=t=>dateFmt.format(new Date(t));
export const shift=(d,i)=>new Date(Date.parse(d)+86400000*i).toISOString().slice(0,10);
export function midnight(d){
  // Offset at midnight can differ from noon on DST transition days.
  const utc=Date.parse(d);
  return utc-(dateOf(utc-7200000)===d?7200000:3600000);
}
export function busy(start,end,blocks){
  let cursor=start,total=0;
  for(const [a,b] of blocks.slice().sort((x,y)=>x[0]-y[0])){
    ensure(Number.isFinite(a)&&Number.isFinite(b)&&a<=b);
    const stop=Math.min(end,b);
    total+=Math.max(0,stop-Math.max(cursor,a));
    cursor=Math.max(stop,cursor);
  }
  return Math.min(1440,Math.round(total/60000));
}
const dates=(d,n)=>Array.from({length:n},(_,i)=>shift(d,i));
const empty=(days,initial)=>Object.fromEntries(days.map(day=>[day,{...initial}]));
function base(v){
  const u=new URL(v);
  ensure(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash,'config');
  return u.href.replace(/\/$/,'');
}
const auth=token=>({authorization:'Bearer '+token});
async function google(c){return auth(await bearer('google',c));}
export async function calendar(c,today){
  const days=dates(shift(today,-1),16);
  const ids=c.calendar.ids;
  ensure(Array.isArray(ids)&&ids.length&&ids.length<=50,'config');
  const data=await get('https://www.googleapis.com/calendar/v3/freeBusy',{
    method:'POST',headers:{...await google(c),'content-type':'application/json'},
    body:JSON.stringify({timeMin:new Date(midnight(days[0])).toISOString(),
      timeMax:new Date(midnight(shift(today,15))).toISOString(),timeZone:zone,items:ids.map(id=>({id}))})});
  const calendars=Object.values(data.calendars);
  ensure(calendars.length===new Set(ids).size && calendars.every(x=>!x.errors?.length && Array.isArray(x.busy)),'calendar');
  const blocks=calendars.flatMap(x=>x.busy.map(e=>[Date.parse(e.start),Date.parse(e.end)]));
  return Object.fromEntries(days.map(d=>[d,{busyMinutes:busy(midnight(d),midnight(shift(d,1)),blocks)}]));
}
async function mailCount(headers,q){
  let count=0,pageToken;
  for(let i=0;i<20;i++){
    const p=new URLSearchParams({q,maxResults:500,fields:'messages(id),nextPageToken,resultSizeEstimate'});
    if(pageToken)p.set('pageToken',pageToken);
    const endpoint='https://gmail.googleapis.com/gmail/v1/users/me/messages?';
    let data;
    try{data=await get(endpoint+p,{headers});}
    catch(e){
      if(!(e instanceof SyntaxError))throw e;
      // The unfiltered list only returns IDs, pagination and the size estimate.
      p.delete('fields');
      try{data=await get(endpoint+p,{headers});}
      catch(retry){if(retry instanceof SyntaxError)throw Error('gmail_response');throw retry;}
    }
    ensure(data && (Array.isArray(data.messages)||data.resultSizeEstimate===0),'gmail_response');
    count+=data.messages?.length||0;
    pageToken=data.nextPageToken;
    if(!pageToken)return count;
  }
  throw Error('pagination');
}
async function gmail(c,today){
  const headers=await google(c),out={};
  for(const d of [shift(today,-1),today]){
    const range='after:'+midnight(d)/1000+' before:'+midnight(shift(d,1))/1000;
    out[d]={received:await mailCount(headers,range+' -in:sent -in:drafts -in:chats'),
      sent:await mailCount(headers,range+' in:sent')};
  }
  return out;
}
async function strava(c,today){
  const headers=auth(await bearer('strava',c));
  const days=dates(shift(today,-29),30);
  const out=empty(days,{activities:0,distanceM:0,movingSeconds:0,elevationM:0});
  const ids=new Set();
  for(let page=1;page<=10;page++){
    const p=new URLSearchParams({after:midnight(days[0])/1000-1,page,per_page:100});
    const rows=await get('https://www.strava.com/api/v3/athlete/activities?'+p,{headers});
    ensure(Array.isArray(rows));
    for(const r of rows){
      const o=out[dateOf(r.start_date)];
      if(!o||ids.has(r.id)||(!c.strava.includePrivate&&r.private))continue;
      ids.add(r.id);
      o.activities++;
      o.distanceM+=Math.round(r.distance||0);
      o.movingSeconds+=r.moving_time||0;
      o.elevationM+=Math.round(r.total_elevation_gain||0);
      const sport='sport_'+String(r.sport_type||r.type||'Other').replace(/[^a-zA-Z0-9]/g,'');
      o[sport]=(o[sport]||0)+1;
    }
    if(!rows.length)return out;
  }
  throw Error('pagination');
}
async function hevy(c,today){
  ensure(c.hevy.key,'config');
  const days=dates(shift(today,-29),30);
  const out=empty(days,{workouts:0,volumeKg:0,sets:0,reps:0,trainingSeconds:0});
  const ids=new Set();
  for(let page=1;page<=40;page++){
    const data=await get('https://api.hevyapp.com/v1/workouts?page='+page+'&pageSize=10',{headers:{'api-key':c.hevy.key}});
    ensure(Array.isArray(data.workouts));
    for(const w of data.workouts){
      const o=out[dateOf(w.start_time)];
      if(!o||ids.has(w.id))continue;
      ids.add(w.id);
      o.workouts++;
      o.trainingSeconds+=Math.max(0,Math.round((Date.parse(w.end_time)-Date.parse(w.start_time))/1000));
      for(const ex of w.exercises)for(const set of ex.sets){
        o.sets++;
        o.reps+=set.reps||0;
        o.volumeKg+=Math.max(0,set.weight_kg||0)*(set.reps||0);
      }
    }
    if(!data.workouts.length||page>=data.page_count||data.workouts.every(w=>dateOf(w.start_time)<days[0]))return out;
  }
  throw Error('pagination');
}
async function spotify(c,today){
  const headers=auth(await bearer('spotify',c));
  const result=await get('https://api.spotify.com/v1/me/player/recently-played?limit=50',{headers});
  ensure(Array.isArray(result.items));
  return {events:result.items.map(x=>[dateOf(x.played_at),String(Date.parse(x.played_at)),'plays'])};
}
async function github(c,today){
  const {user,token}=c.github;
  ensure(typeof user==='string' && /^[a-z\d-]{1,39}$/i.test(user),'config');
  const events=[];
  for(let page=1;page<=3;page++){
    const rows=await get('https://api.github.com/users/'+user+'/events?per_page=100&page='+page,
      {headers:token?auth(token):{}});
    ensure(Array.isArray(rows));
    for(const e of rows)events.push([dateOf(e.created_at),String(e.id),e.type]);
    if(rows.length<100)break;
  }
  return {events};
}
export function homeHeaders(c){
  ensure(typeof c.token==='string'&&c.token.trim(),'home_token');
  ensure(typeof c.url==='string'&&/^https?:\/\//i.test(c.url),'home_url');
  return {url:base(c.url)+'/api/states',headers:auth(c.token.trim())};
}
export async function sensorIds(c){
  const {url,headers}=homeHeaders(c);
  const items=await get(url,{headers});
  ensure(Array.isArray(items));
  return items.filter(x=>/^sensor\.[a-z0-9_]+$/.test(x.entity_id)).map(x=>x.entity_id).sort();
}
async function home(c,today){
  const {entities}=c.home;
  const {url,headers}=homeHeaders(c.home);
  ensure(entities&&typeof entities==='object'&&!Array.isArray(entities)&&Object.keys(entities).length,'home_entities');
  const out={};
  for(const [metric,id] of Object.entries(entities)){
    ensure(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(metric)&&/^sensor\.[a-zA-Z0-9_]+$/.test(id),'home_mapping');
    const data=await get(url+'/'+id,{headers});
    if(data.state!=null && String(data.state).trim() && Number.isFinite(Number(data.state)))out[metric]=Number(data.state);
  }
  ensure(Object.keys(out).length,'unavailable');
  return {[today]:out};
}
async function immich(c,today){
  const {url,key}=c.immich;
  ensure(key,'config');
  const {images,videos}=await get(base(url)+'/api/assets/statistics',{headers:{'x-api-key':key}});
  ensure(Number.isInteger(images)&&Number.isInteger(videos));
  return {[today]:{libraryImages:images,libraryVideos:videos}};
}
async function jellyfin(c,today){
  const {url,key,userId}=c.jellyfin;
  ensure(key&&/^[a-f0-9-]{32,36}$/i.test(userId),'config');
  ensure(typeof key==='string' && /^[a-zA-Z0-9._~-]+$/.test(key),'jellyfin_key');
  const headers={Authorization:'MediaBrowser Client="Atlas Seasons", Device="ZimaOS", DeviceId="atlas-seasons", Version="0.3.1", Token="'+key+'"'};
  const result={};
  for(const [type,metric] of [['Movie','playedMovies'],['Episode','playedEpisodes']]){
    const p=new URLSearchParams({userId,recursive:true,includeItemTypes:type,isPlayed:true,limit:1,enableTotalRecordCount:true});
    const r=await get(base(url)+'/Items?'+p,{headers});
    ensure(Number.isInteger(r.TotalRecordCount));
    result[metric]=r.TotalRecordCount;
  }
  return {[today]:result};
}
async function weather(c,today){
  const {latitude,longitude}=c.weather;
  ensure(Number.isFinite(latitude)&&Number.isFinite(longitude),'config');
  const p=new URLSearchParams({latitude,longitude,timezone:zone,daily:'temperature_2m_max,precipitation_sum',past_days:1,forecast_days:7});
  const {daily}=await get('https://api.open-meteo.com/v1/forecast?'+p);
  return Object.fromEntries(daily.time.map((d,i)=>[d,{maxTempC:daily.temperature_2m_max[i],rainMm:daily.precipitation_sum[i]}]));
}
function system(c,today){
  const s=statfsSync(dir);
  return {[today]:{freeGiB:Math.round(s.bavail*s.bsize/1073741824),totalGiB:Math.round(s.blocks*s.bsize/1073741824)}};
}
export const providers={system,calendar,gmail,strava,hevy,spotify,github,home,immich,jellyfin,weather,...imports};
export const minutes={system:60,calendar:30,gmail:60,strava:60,hevy:60,spotify:15,github:60,home:15,immich:360,jellyfin:120,weather:180,apple:60,manual:10};
