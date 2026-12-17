import {issueCode} from './pair.js';
import {dashboard,files,packed} from './dashboard.js';
import {applyRestore} from './backup.js';
import {collector} from './collect/sync.js';
import {planner} from './collect/planning.js';
import {alerts} from './alerts.js';
import {panel} from './panel.js';
import {widgetNow} from './widget.js';
import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {open,config,check,local,day,version} from './store.js';

export function api(store,key,sync=collector(store.storage),mode='standard',planning=null,push=null,led=null) {
  const ui=dashboard(store,sync,mode,planning,push,led);
  const expected=Buffer.from('Bearer '+key);
  const server=http.createServer(async(req,res)=>{
    res.setHeader('content-type','application/json; charset=utf-8');
    res.setHeader('cache-control','no-store');
    // Elke wijziging kan je planning raken. De planner verstuurt alleen verschillen.
    if(req.method==='POST')res.once('finish',()=>{planning?.soon();led?.soon();});
    function send(data,status=200) {const body=packed(req,res,JSON.stringify(data));res.writeHead(status);res.end(body);}
    try {
      const url=new URL(req.url,'http://localhost');
      const path=url.pathname;
      if(req.method==='GET' && path==='/health') return send({ok:true,service:'atlas-seasons'});
      if(mode==='demo'){
        const allowed=req.method==='GET'?[...files.keys(),...['overview','schedule','season','medals','skills','challenges','series','backups','week-plan','recaps','recap','panel'].map(r=>'/ui/'+r),'/v1/widget']:
          ['/v1/context','/v1/checkin',...['goal','goal-step','goal-remove','bingo','capsule','seen','challenge','challenge-archive','week-plan','moment','event','trip','panel','panel-power','panel-test'].map(r=>'/ui/'+r)];
        check(allowed.includes(path),'Deze functie is uitgeschakeld in de demo',403);
      }
      if(await ui.handle(req,res,path,url,send))return;
      const actual=Buffer.from(req.headers.authorization??'');
      check((actual.length===expected.length && timingSafeEqual(actual,expected)) || ui.valid(req.headers.authorization?.replace(/^Bearer /,'')),'Token vereist',401);
      const d=url.searchParams.get('date')??local()[0];
      if(req.method==='POST' && path==='/v1/sync'){
        if(!sync.status().active)sync.sync(true,url.searchParams.get('scope')==='diagnose'?['gmail','home','jellyfin']:null).catch(()=>console.error('Syncfout'));
        return send(sync.status(),202);
      }
      if(req.method==='GET') {
        if(path==='/v1/sources')return send(sync.status());
        if(path==='/v1/day') return send(await ui.dayReport(d));
        if(path==='/v1/widget') return send(await widgetNow(store,ui.dayReport));
        if(path==='/v1/week') return send({live:store.plan(d),original:store.original(d)});
        if(path==='/v1/history') return send(store.history(d));
        if(path==='/v1/wrapped') return send(store.wrapped(url.searchParams.get('year')??local()[0].slice(0,4)));
      }
      if(req.method==='POST' && ['/v1/context','/v1/checkin','/v1/metrics'].includes(path)) {
        check(req.headers['content-type']?.split(';')[0]==='application/json','Verwacht application/json',415);
        let body='';
        req.setEncoding('utf8');
        for await(const part of req){ body+=part; check(body.length<=8192,'Te groot',413); }
        let b;
        try { b=JSON.parse(body); } catch {check(false,'Ongeldige JSON');}
        check(b && typeof b==='object' && !Array.isArray(b),'Verwacht JSON-object');
        const {date=local()[0],...fields}=b;
        if(path==='/v1/metrics'){
          day(date);
          check(Object.keys(fields).length>0,'Geen gegevens');
          try{return send(store.storage.phone(date,fields));}
          catch(e){if(e.message==='format')check(false,'Verwacht numerieke dagwaarden');throw e;}
        }
        if(path==='/v1/context') return send(store.update(date,fields));
        const entry=store.record({date,...fields});
        store.settle();
        return send(entry);
      }
      send({error:'Onbekende route'},404);
    } catch(e) {
      if(!e.status) console.error(e.message);
      send({error:e.status?e.message:'Interne fout'},e.status??500);
    }
  });
  server.on('close',ui.close);
  return server;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  const localRun=process.argv.includes('--local');
  const dir=process.env.DATA_DIR||'data';
  mkdirSync(dir,{recursive:true});
  const file=dir+'/token';
  if(!existsSync(file)) writeFileSync(file,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
  const key=readFileSync(file,'utf8').trim();
  check(key.length>=32,'Token te kort');
  let rules=config('routines.json');
  function settings(){
    try {rules=config('routines.json');} catch(e){console.error('Laatste geldige regels blijven actief:',e.message);}
    return rules;
  }
  const previous=applyRestore(dir);
  if(previous)console.log('Back-up teruggezet. Je vorige gegevens staan in '+previous);
  const store=open(dir+'/seasons.sqlite',settings);
  const sync=collector(store.storage);
  const planning=planner(store.outbox,{name:localRun?'Atlas Seasons (laptop)':'Atlas Seasons'});
  const push=alerts(store),led=panel(store);
  const server=api(store,key,sync,localRun?'local':process.cwd()==='/seasons/app'?'zima':'standard',planning,push,led);
  const collect=()=>{sync.sync().catch(()=>console.error('Syncfout'));planning.sync().catch(()=>console.error('Planningfout'));push.tick().catch(()=>console.error('Meldingfout'));led.tick().catch(()=>console.error('Paneelfout'));};
  let task;
  const port=Number(process.env.PORT||8791);
  server.once('error',e=>{
    console.error(e.code==='EADDRINUSE'?'Poort '+port+' is al bezet. Kijk in het andere Atlas-venster.':e.message);
    process.exitCode=1;
  });
  server.listen(port,localRun?'127.0.0.1':process.env.HOST||'127.0.0.1',()=>{
    console.log('Atlas Seasons v'+version+' klaar');
    if(localRun){
      console.log('Lokaal op http://127.0.0.1:'+server.address().port+' | Eigen database, los van ZimaOS.');
      issueCode();
      console.log('Druk in dit venster op Enter voor een nieuwe code.');
      process.stdin.on('data',issueCode);
    }
    collect();
    store.tick();
    task=setInterval(()=>{try{collect();store.tick();}catch(e){console.error(e.message);}},60000);
  });
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
    if(localRun)process.stdin.pause();
    clearInterval(task);
    server.close(()=>store.close());
  });
}
