import {settings} from './settings.js';
import {providers,minutes,dateOf} from './providers.js';

function enabled(c,name){
  return c[name]?.enabled===true||(name==='calendar'&&c.calendar?.feeds?.some(f=>f.busy)===true);
}
export function collector(storage,read=settings,sources=providers){
  let active=false,configError=false,cleaned=0;
  function config(){
    try{const c=read();configError=false;return c;}
    catch{configError=true;return {};}
  }
  function status(){
    const c=config();
    return {active,configError,sources:Object.fromEntries(Object.keys(sources).map(name=>{
      const {fingerprint,...state}=storage.info(name);
      return [name,{enabled:enabled(c,name),intervalMinutes:minutes[name],...state}];
    }))};
  }
  async function sync(force=false,only=null){
    if(active)return;
    active=true;
    try{
      if(Date.now()-cleaned>3600000){storage.pruneHome?.();cleaned=Date.now();}
      const c=config();
      for(const [name,load] of Object.entries(sources)){
        if(only&&!only.includes(name))continue;
        const last=storage.info(name);
        if(!enabled(c,name)||(!force && Date.parse(last.next)>Date.now()))continue;
        const attempt=new Date().toISOString();
        try{
          const data=await load(c,dateOf(Date.now()),last);
          if(['home','calendar'].includes(name)&&sources===providers&&JSON.stringify(config()[name])!==JSON.stringify(c[name]))continue;
          storage.ingest(name,data,{attempt,success:new Date().toISOString(),
            next:new Date(Date.now()+minutes[name]*60000).toISOString(),failures:0});
        }catch(e){
          const error=/^(HTTP \d{3}|home_token|home_url|home_entities|home_mapping|jellyfin_key|garmin_key|garmin_network|gmail_response|config|file|xml|consent|calendar|pagination|format|unavailable)$/.test(e.message)?e.message:
            e instanceof SyntaxError?'JSON':'network_or_storage';
          const failures=(last.failures||0)+1;
          const wait=Math.min(360,Math.max(error==='HTTP 429'?60:5,5*2**Math.min(failures-1,7)));
          storage.mark(name,{...last,attempt,error,failures,next:new Date(Date.now()+wait*60000).toISOString()});
        }
      }
    }finally{active=false;}
  }
  return {status,sync};
}
