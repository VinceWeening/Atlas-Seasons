import {createHash} from 'node:crypto';
export const originKey=c=>createHash('sha256').update(c.url).digest('hex');
import {ensure,get} from './settings.js';

export const categories=['Gezondheid','Aanwezigheid','Klimaat','Energie','Verlichting','Media','Telefoon','Homelab','Beweging','Camera’s','Automatisering','Overig'];
export const entityId=/^[a-z0-9_]+\.[a-z0-9_]+$/;
const short=v=>typeof v==='string'?v.slice(0,160):'';
export function homeHeaders(c){
  ensure(typeof c.token==='string'&&c.token.trim(),'home_token');
  ensure(typeof c.url==='string'&&/^https?:\/\//i.test(c.url),'home_url');
  const u=new URL(c.url);
  ensure(!u.username&&!u.password&&!u.search&&!u.hash,'home_url');
  return {url:u.href.replace(/\/+$/,'')+'/api/states',headers:{authorization:'Bearer '+c.token.trim()}};
}
function category(domain,words){
  if(domain==='camera')return 'Camera’s';
  if(['person','device_tracker','zone'].includes(domain))return 'Aanwezigheid';
  if(['automation','script','scene'].includes(domain))return 'Automatisering';
  if(domain==='light')return 'Verlichting';
  if(['media_player','remote'].includes(domain))return 'Media';
  if(/body.battery|sleep|slaap|steps|stappen|heart.rate|hartslag|hrv|weight|stress|calories/.test(words))return 'Gezondheid';
  if(/motion|occupancy|beweging|presence/.test(words))return 'Beweging';
  if(/iphone|android|telefoon|mobile.phone/.test(words))return 'Telefoon';
  if(/power|energy|energie|voltage|electric|verbruik|vermogen/.test(words))return 'Energie';
  if(/climate|humidity|temperature|temperatuur|carbon.dioxide|co2|luchtvocht/.test(words))return 'Klimaat';
  if(/server|cpu|disk|memory|storage|zima|docker|nas_/.test(words))return 'Homelab';
  return 'Overig';
}
export function normalize(raw){
  const id=raw?.entity_id;
  if(typeof id!=='string'||!entityId.test(id))return null;
  const domain=id.split('.')[0],a=raw.attributes||{},name=short(a.friendly_name)||id;
  const group=category(domain,(id+' '+name+' '+short(a.device_class)).toLowerCase());
  // Keep only display fields. Never forward HA attributes, coordinates or camera access URLs.
  const hidden=['input_text','text','notify','conversation','event'].includes(domain);
  const state=hidden?'Afgeschermd':short(String(raw.state??'unknown'));
  const value=['sensor','number','input_number','counter'].includes(domain)&&state.trim()&&Number.isFinite(Number(state))
    ?Number(state):['on','off','home','not_home','playing','paused','idle'].includes(state)&&
    ['binary_sensor','switch','light','person','device_tracker','media_player'].includes(domain)
      ?Number(['on','home','playing'].includes(state)):null;
  return {id,domain,name,group,state,value,unit:short(a.unit_of_measurement),updated:short(raw.last_updated)};
}
export async function states(c){
  const {url,headers}=homeHeaders(c);
  const data=await get(url,{headers});
  ensure(Array.isArray(data));
  return data.map(normalize).filter(Boolean);
}
export function selected(c,x){
  return c.history?.includes(x.group)&&!c.excluded?.includes(x.id)&&x.group!=='Camera’s';
}
export async function home(c,today){
  const cfg=c.home,items=await states(cfg),lookup=new Map(items.map(x=>[x.id,x]));
  const metrics={},samples=[];
  for(const [key,id] of Object.entries(cfg.entities||{})){
    ensure(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/.test(key)&&/^sensor\.[a-zA-Z0-9_]+$/.test(id),'home_mapping');
    const x=lookup.get(id);
    if(x?.value!=null&&!cfg.excluded?.includes(id))metrics[key]=x.value;
  }
  for(const x of items)if(selected(cfg,x)&&x.value!=null)samples.push([x.id,x.value,x.unit]);
  return {origin:originKey(cfg),snapshot:Object.keys(metrics).length?{[today]:metrics}:{},samples,discovered:items.length};
}
export async function pastDay(c,item){
  ensure(selected(c,item)&&entityId.test(item.id),'config');
  const {url,headers}=homeHeaders(c);
  const since=new Date(Date.now()-86400000).toISOString();
  const data=await get(url.slice(0,-6)+'history/period/'+since+'?filter_entity_id='+encodeURIComponent(item.id)+'&no_attributes',{headers});
  ensure(Array.isArray(data));
  const points=[];
  for(const row of data[0]||[]){
    if(row.entity_id!==item.id)continue;
    const value=normalize(row)?.value,at=Date.parse(row.last_changed||row.last_updated);
    if(value!=null&&Number.isFinite(at))points.push({at,value});
  }
  return points.slice(-5000);
}

// A single, short-lived, read-only socket shared by the authenticated viewers.
export function inventory(Socket=WebSocket){
  let connection;
  function reset(){
    const prev=connection;connection=null;
    if(prev){clearTimeout(prev.idle);clearTimeout(prev.timeout);prev.socket?.close();}
  }
  function connect(s,c){
    if(s.socket||Date.now()<s.retry)return;
    const url=homeHeaders(c).url.replace(/^http/,'ws').replace(/states$/,'websocket');
    const ws=s.socket=new Socket(url);
    const send=m=>ws.send(JSON.stringify(m));
    s.timeout=setTimeout(()=>{if(!s.live)ws.close();},10000).unref();
    ws.onclose=()=>{
      clearTimeout(s.timeout);
      s.live=false;s.socket=null;s.retry=Date.now()+30000;s.timestamp=0;s.rev++;
    };
    ws.onerror=()=>ws.close();
    ws.onmessage=e=>{
      if(connection!==s||ws!==s.socket)return;
      try{
        const m=JSON.parse(e.data);
        if(m.type==='auth_required')send({type:'auth',access_token:c.token.trim()});
        if(m.type==='auth_invalid')ws.close();
        if(m.type==='auth_ok'){
          send({id:1,type:'subscribe_events',event_type:'state_changed'});
          ['entity','device','area'].forEach((kind,i)=>send({id:i+2,type:'config/'+kind+'_registry/list'}));
          send({id:5,type:'get_states'});
        }
        if(m.type==='result'&&m.success){
          if(m.id===1)s.live=true;
          if(m.id===2)s.entities=new Map(m.result.map(x=>[x.entity_id,{device:x.device_id,area:x.area_id}]));
          if(m.id===3)s.devices=new Map(m.result.map(x=>[x.id,{name:short(x.name_by_user||x.name),area:x.area_id}]));
          if(m.id===4)s.areas=new Map(m.result.map(x=>[x.area_id,short(x.name)]));
          if(m.id===5)s.items=new Map(m.result.map(normalize).filter(Boolean).map(x=>[x.id,x]));
          s.rev++;
        }
        if(m.type==='event'&&m.id===1){
          const d=m.event.data,x=normalize(d.new_state);
          if(x)s.items.set(x.id,x);else s.items.delete(d.entity_id);
          s.rev++;
        }
      }catch{ws.close();}
    };
  }
  async function view(c,force=false){
    ensure(c.enabled,'config');
    const key=c.url+'\n'+c.token;
    if(force||connection?.key!==key)reset();
    const s=connection??={key,rev:Date.now(),items:new Map(),timestamp:0,retry:0,live:false};
    clearTimeout(s.idle);s.idle=setTimeout(reset,45000).unref();
    if(!s.live&&Date.now()-s.timestamp>15000){
      s.loading??=states(c).finally(()=>{s.loading=null;});
      const items=await s.loading;
      ensure(s===connection,'config');
      if(!s.live){s.items=new Map(items.map(x=>[x.id,x]));s.timestamp=Date.now();s.rev++;}
    }
    try{connect(s,c);}catch{s.retry=Date.now()+30000;s.socket=null;}
    const items=[...s.items.values()].map(x=>{
      const ref=s.entities?.get(x.id),device=s.devices?.get(ref?.device);
      return {...x,device:device?.name||'',deviceId:ref?.device||'',area:s.areas?.get(ref?.area||device?.area)||''};
    });
    return {items,live:s.live,registry:!!(s.entities&&s.devices&&s.areas),rev:s.rev};
  }
  return {view,reset};
}
