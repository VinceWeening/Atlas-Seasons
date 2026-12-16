import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';

export const dir=process.env.DATA_DIR||'data';
export const defaults={
  system:{enabled:true},
  calendar:{enabled:false,ids:['primary'],titles:false,write:false,edit:false},gmail:{enabled:false},
  google:{clientId:'',clientSecret:''},
  strava:{enabled:false,clientId:'',clientSecret:'',includePrivate:false},
  spotify:{enabled:false,clientId:''},
  hevy:{enabled:false,key:''},
  garmin:{enabled:false,key:''},
  github:{enabled:false,user:'',token:''},
  home:{enabled:false,url:'',token:'',entities:{},history:[],excluded:[]},
  immich:{enabled:false,url:'',key:''},
  jellyfin:{enabled:false,url:'',key:'',userId:''},
  weather:{enabled:false,latitude:null,longitude:null},
  apple:{enabled:false,source:''},manual:{enabled:false}
};
export function save(name,value){
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=dir+'/'+name+'.json';
  const tmp=path+'.'+randomBytes(8).toString('hex');
  writeFileSync(tmp,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
  renameSync(tmp,path);
}
export function read(name){
  const path=dir+'/'+name+'.json';
  return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null;
}
export function settings(){
  if(!existsSync(dir+'/sources.json'))save('sources',defaults);
  const c=read('sources');
  if(!c||typeof c!=='object'||Array.isArray(c))throw Error('config');
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,{...v,...c[k]}]));
}
export function ensure(ok,message='format'){if(!ok)throw Error(message);}
export async function get(url,options={}){
  const r=await fetch(url,{...options,signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
}
const oauth={
  google:['https://accounts.google.com/o/oauth2/v2/auth','https://oauth2.googleapis.com/token'],
  spotify:['https://accounts.spotify.com/authorize','https://accounts.spotify.com/api/token'],
  strava:['https://www.strava.com/oauth/authorize','https://www.strava.com/oauth/token']
};
const redirect='http://127.0.0.1:53682/callback';
function identity(k,c){
  const id=c[k].clientId;
  ensure(id && (k==='spotify'||c[k].clientSecret),'config');
  return {client_id:id,...(k==='spotify'?{}:{client_secret:c[k].clientSecret})};
}
async function exchange(k,c,fields){
  return get(oauth[k][1],{method:'POST',body:new URLSearchParams({...identity(k,c),...fields})});
}
export function authorize(k,c){
  const {client_id}=identity(k,c);
  let scope=k==='spotify'?'user-read-recently-played':c.strava.includePrivate?'activity:read_all':'activity:read';
  if(k==='google')scope=[c.calendar.enabled?'calendar.events.freebusy':'',c.calendar.enabled?'calendar.calendarlist.readonly':'',c.calendar.enabled&&(c.calendar.titles||c.calendar.edit)?'calendar.events.readonly':'',c.calendar.enabled&&c.calendar.edit?'calendar.events.owned':'',c.calendar.enabled&&c.calendar.write?'calendar.app.created':'',c.gmail.enabled?'gmail.readonly':'']
    .filter(Boolean).map(s=>'https://www.googleapis.com/auth/'+s).join(' ');
  ensure(scope,'config');
  const state=randomBytes(24).toString('hex');
  const verifier=randomBytes(40).toString('base64url');
  const pkce=k==='strava'?{}:{code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')};
  const query=new URLSearchParams({response_type:'code',redirect_uri:redirect,client_id,scope,state,...pkce,
    ...(k==='google'?{access_type:'offline',prompt:'consent'}:{})});
  return {url:oauth[k][0]+'?'+query,finish:async input=>{
    const u=new URL(input);
    ensure(u.origin+u.pathname===redirect && u.searchParams.get('state')===state && u.searchParams.get('code'),'callback');
    const t=await exchange(k,c,{grant_type:'authorization_code',code:u.searchParams.get('code'),
      ...(k==='strava'?{}:{redirect_uri:redirect,code_verifier:verifier})});
    ensure(t.refresh_token && t.access_token,'consent');
    save('oauth-'+k,{client_id,refresh_token:t.refresh_token});
  }};
}
const cache=new Map();
export async function bearer(k,c){
  const prev=read('oauth-'+k);
  ensure(prev?.refresh_token && prev.client_id===c[k].clientId,'consent');
  const hit=cache.get(k);
  if(hit?.refresh===prev.refresh_token && hit.until>Date.now())return hit.access;
  const t=await exchange(k,c,{grant_type:'refresh_token',refresh_token:prev.refresh_token});
  ensure(t.access_token,'consent');
  if(t.refresh_token && t.refresh_token!==prev.refresh_token){
    prev.refresh_token=t.refresh_token;
    save('oauth-'+k,prev);
  }
  cache.set(k,{access:t.access_token,refresh:prev.refresh_token,until:Date.now()+1000*(Number(t.expires_in||3600)-120)});
  return t.access_token;
}
