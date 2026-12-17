import {readFileSync,statSync} from 'node:fs';
import {brotliCompressSync,gzipSync,constants} from 'node:zlib';
import {createHash,randomBytes} from 'node:crypto';
import {settings,read,save,authorize,defaults} from './collect/settings.js';
import {schedule,googleTimes,agendaInfo,editAgenda,googleList,feeds,readFeed} from './collect/agenda.js';
import {editEvent} from './collect/events.js';
import {ownSource} from './own.js';
import {healthOptions,liveHealth,inventory,categories,entityId,originKey,pastDay,selected} from './collect/home.js';
import {midnight,sensorIds,shift} from './collect/providers.js';
import {check,local,day} from './store.js';
import {add,between,monday} from './base.js';
import {evidence,rewards,season,xpByEffort} from './rules.js';
import {goalMetrics} from './season.js';

export const files=new Map([['/','index.html'],...['style.css','theme.js','touch.js','app.js','home.js','agenda.js','art.js','planet.js','feel.js','rituals.js','settings.js','today.js','quests.js','season.js','player.js','plan.js','events.js','drag.js','week.js','recap.js','alerts.js','meldingen.js','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','icon-mask.png','start-1320x2868.png','start-1260x2736.png','start-1206x2622.png','start-1290x2796.png','start-1179x2556.png','start-1170x2532.png','start-1284x2778.png','start-1125x2436.png','start-1242x2688.png','start-828x1792.png','start-750x1334.png','geist.woff2','geist-mono.woff2'].map(f=>['/'+f,f])]);
// Bestanden van de app: één keer gelezen en gecomprimeerd, opnieuw als ze op schijf veranderen.
// De pagina verwijst met ?v=<code> naar precies deze versie. Die mag de browser een jaar bewaren.
const assets=new Map();
function asset(file){
  const url=new URL('./web/'+file,import.meta.url),time=statSync(url).mtimeMs,hit=assets.get(file);
  if(hit?.time===time)return hit;
  let body=readFileSync(url);
  if(file==='index.html')body=Buffer.from(body.toString('utf8').replace(/(src|href)="\/([\w.-]+\.(?:js|css))"/g,(all,attr,name)=>files.has('/'+name)?attr+'="/'+name+'?v='+asset(name).tag+'"':all));
  const tag=createHash('sha256').update(body).digest('hex').slice(0,12),packed=!/\.(png|woff2)$/.test(file);
  const item={time,body,tag,etag:'"'+tag+'"',br:packed?brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:9}}):null,gz:packed?gzipSync(body,{level:9}):null};
  assets.set(file,item);return item;
}
// Voor de API: antwoorden boven 1 KB gaan gecomprimeerd over de lijn.
export function packed(req,res,text){
  const body=Buffer.from(text),accept=String(req.headers['accept-encoding']??'');
  if(body.length<1024||!/gzip/.test(accept))return body;
  res.setHeader('vary','Accept-Encoding');res.setHeader('content-encoding','gzip');
  return gzipSync(body,{level:5});
}
const types={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',png:'image/png',woff2:'font/woff2'};
const secret=new Set(['key','token','clientSecret']);
const nonce=()=>randomBytes(32).toString('hex');
function visible(){
  const cfg=settings();
  return Object.fromEntries(Object.keys(defaults).map(name=>[name,Object.fromEntries(
    Object.keys(defaults[name]).map(k=>[k,secret.has(k)?Boolean(cfg[name][k]):cfg[name][k]]))]));
}
function edited(name,input){
  check(Object.hasOwn(defaults,name)&&input&&typeof input==='object'&&!Array.isArray(input),'Onbekende koppeling');
  const c=settings(),old=c[name],next={...old};
  for(const [k,v] of Object.entries(input)){
    check(Object.hasOwn(defaults[name],k),'Onbekend veld');
    if(secret.has(k)&&v==='')continue;
    if(name==='home'&&['history','excluded'].includes(k)){
      check(Array.isArray(v)&&v.every(item=>typeof item==='string'&&(k==='history'?categories.includes(item)&&item!=='Camera’s':entityId.test(item))),'Ongeldige selectie');
      next[k]=[...new Set(v)];continue;
    }
    if(k==='ids')check(Array.isArray(v)&&v.length>0&&v.length<=50&&v.every(s=>typeof s==='string'&&s.trim()),'Controleer de agenda-ID’s');
    else if(k==='entities')check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([field,id])=>/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(field)&&/^sensor\.[a-z0-9_]+$/.test(id)),'Controleer je sensor-ID’s');
    else if(k==='latitude'||k==='longitude')check(Number.isFinite(v)&&Math.abs(v)<=(k==='latitude'?90:180),'Ongeldige coördinaten');
    else check(typeof v===typeof defaults[name][k],'Controleer '+k);
    next[k]=typeof v==='string'?v.trim():v;
  }
  if(next.url!==undefined && (next.enabled||next.url!==old.url)){
    let u;try{u=new URL(next.url);}catch{}
    check(u&&['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!u.search&&!u.hash,'Geef een geldig serveradres op');
    if(next.url!==old.url)check((input.key||input.token)?.trim(),'Vul bij een ander adres je sleutel opnieuw in');
  }
  if(name==='home'&&next.url!==old.url){next.history=[];next.excluded=[];next.entities={};}
  if(next.enabled){
    for(const k of ['url','key','user','userId','clientId','clientSecret'])
      if(k in next)check(next[k],'Vul '+k+' in');
    if(name==='home')check(next.token,'Vul het token in');
    if(name==='jellyfin')check(/^[a-f0-9-]{32,36}$/i.test(next.userId),'Controleer de Jellyfin-gebruikers-ID');
  }
  c[name]=next;
  return c;
}
export function dashboard(store,sync,mode,planning=null,push=null,led=null){
  const hub=inventory();
  const current=liveHealth(hub);
  async function dayReport(d){
    if(mode==='demo'||d!==local()[0])return store.today(d);
    let cfg;
    try{cfg=settings().home;}catch{return store.today(d,{connection:'denied',fields:{}});}
    return store.today(d,await current(cfg,d));
  }
  function seasonPage(year){
    check(/^20\d\d$/.test(year),'Ongeldig seizoen');
    const now=local()[0],w=store.wrapped(year);
    return {season:season(year,now),level:w.level,into:w.into,need:w.need,xp:w.xp,rank:w.rank,lifetime:w.lifetimeLevel,completed:w.completed,
      goals:store.play.goals(year,now),bingo:store.play.bingo(year,now),capsule:store.play.capsule(year,now),records:store.play.records(year,now),
      archive:store.play.archive(now),metrics:goalMetrics,rewards,
      routines:store.quests.list(true).map(({id,label,archived})=>({id,label,archived}))};
  }
  const sessions=new Map(),pending=new Map();
  function valid(token){
    for(const [k,end] of sessions)if(end<Date.now())sessions.delete(k);
    for(const [k,item] of pending)if(item.until<Date.now())pending.delete(k);
    return mode==='demo'?token==='demo':sessions.has(token);
  }
  async function handle(req,res,path,url,send){
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
    if(req.method==='GET'&&files.has(path)){
      const file=files.get(path);
      const type=types[file.split('.')[1]];
      const a=asset(file),html=file==='index.html';
      res.setHeader('content-type',['image/png','font/woff2'].includes(type)?type:type+'; charset=utf-8');
      // Met de juiste versiecode blijft een bestand een jaar geldig. Anders vraagt de browser na of er iets nieuws is.
      res.setHeader('cache-control',html?'no-cache':url.searchParams.get('v')===a.tag?'private, max-age=31536000, immutable':['image/png','font/woff2'].includes(type)?'private, max-age=604800':'no-cache');
      if(html){
        const content=Buffer.from(a.body.toString('utf8').replace('<html lang="nl">','<html lang="nl" data-mode="'+mode+'">'));
        res.end(packed(req,res,content));return true;
      }
      res.setHeader('etag',a.etag);
      if(req.headers['if-none-match']===a.etag){res.statusCode=304;res.end();return true;}
      const accept=String(req.headers['accept-encoding']??'');
      if(a.br||a.gz)res.setHeader('vary','Accept-Encoding');
      if(a.br&&/\bbr\b/.test(accept)){res.setHeader('content-encoding','br');res.end(a.br);return true;}
      if(a.gz&&/gzip/.test(accept)){res.setHeader('content-encoding','gzip');res.end(a.gz);return true;}
      res.end(a.body);return true;
    }
    if(!path.startsWith('/ui/'))return false;
    const token=req.headers.authorization?.replace(/^Bearer /,'');
    if(!['/ui/pair','/ui/tailscale'].includes(path))check(valid(token),'Meld je opnieuw aan',401);
    let b={};
    if(req.method==='POST'){
      check(req.headers['content-type']?.split(';')[0]==='application/json','JSON vereist',415);
      let raw='';req.setEncoding('utf8');
      for await(const part of req){raw+=part;check(raw.length<32768,'Te groot',413);}
      try{b=JSON.parse(raw);}catch{check(false,'Ongeldige invoer');}
      check(b&&typeof b==='object'&&!Array.isArray(b),'Ongeldige invoer');
    }
    const route=req.method+' '+path.slice(4);
    if(route==='POST pair'){
      const pair=read('pair');
      check(pair?.until>Date.now()&&typeof b.code==='string'&&pair.hash===createHash('sha256').update(b.code.trim()).digest('hex'),'Ongeldige of verlopen code',401);
      save('pair',{});const id=nonce();sessions.set(id,Date.now()+43200000);send({id});return true;
    }
    if(route==='POST tailscale'){
      // Tailscale Serve zet deze header zelf en verwijdert een meegestuurde versie.
      // Staat uit zolang data/access.json geen eigenaar noemt. De container luistert alleen op localhost.
      const owner=read('access')?.owner;
      check(!['demo','local'].includes(mode)&&typeof owner==='string'&&owner.includes('@')&&req.headers['tailscale-user-login']===owner,'Niet herkend via Tailscale',401);
      const id=nonce();sessions.set(id,Date.now()+43200000);send({id});return true;
    }
    if(route==='POST logout'){sessions.delete(token);pending.delete(token);send({ok:true});return true;}
    if(route==='GET health-options'){
      const cfg=settings().home,key=url.searchParams.get('key');
      check(['steps','bodyBattery','sleepMinutes'].includes(key),'Onbekende meting');
      check(cfg.enabled,'Schakel Home Assistant in via Koppelingen.');
      let data;
      try{data=await hub.view(cfg);}
      catch{check(false,'Home Assistant is niet bereikbaar. Controleer het adres en token.',502);}
      send(healthOptions(cfg,data.items,key));return true;
    }
    if(route==='POST choose-sensor'){
      const c=settings(),cfg=c.home;
      check(cfg.enabled&&['steps','bodyBattery','sleepMinutes'].includes(b.key),'Controleer de meting.');
      if(b.id==='')delete cfg.entities[b.key];
      else{
        const data=await hub.view(cfg);
        check(healthOptions(cfg,data.items,b.key).items.some(x=>x.id===b.id&&x.value!=null),'Deze sensor heeft nu geen geldige waarde.');
        check(JSON.stringify(settings().home)===JSON.stringify(cfg),'Instellingen gewijzigd. Probeer opnieuw.',409);
        cfg.entities[b.key]=b.id;
      }
      save('sources',c);send({ok:true});return true;
    }
    if(route==='GET health-now'){
      const d=local()[0],daily=await dayReport(d);
      daily.overrides=store.manual(d);send(daily);return true;
    }
    if(route==='GET overview'){
      const now=local()[0],d=day(url.searchParams.get('date')||now);
      let daily=await dayReport(d);
      // Live metingen van vandaag tellen meteen mee, ook als Atlas ze niet bewaart.
      const live=d===now?Object.fromEntries(['steps','sleepMinutes'].map(k=>[k,daily.context[k]]).filter(([,v])=>v!=null)):{};
      const added=store.settle(now,live);
      if(added.length)daily=store.today(d,daily.health);
      const xp=new Map(store.series(daily.week.week,add(daily.week.week,6)).map(x=>[x.date,x.xp]));
      const days=Array.from({length:7},(_,i)=>{
        const date=new Date(Date.parse(daily.week.week)+86400000*i).toISOString().slice(0,10);
        const item=date===d?daily:store.today(date);
        return {date,xp:xp.get(date)??0,steps:item.context.steps,sleepMinutes:item.context.sleepMinutes,bodyBattery:item.context.bodyBattery,busy:item.context.busyMinutes,done:item.current.filter(x=>x.action==='done').length};
      });
      daily.overrides=store.manual(d);
      // Vanaf vrijdag kun je de volgende week klaarzetten. Op maandag en dinsdag staat je terugblik klaar.
      const week=monday(now),ahead=add(week,7),weekday=between(week,now),last=add(week,-7);
      const planNext=weekday>=4&&!store.weekly.get(ahead)?ahead:null,lastXP=weekday<=1?store.play.xpBetween(last,add(week,-1)):0;
      // Dezelfde dagen van vorige week, voor de trend op Statistieken.
      const before=store.series(add(daily.week.week,-7),add(daily.week.week,-1));
      send({now,daily,days,before,added,planNext,recap:lastXP?{key:last,xp:lastXP}:null,year:store.wrapped(d.slice(0,4)),game:store.game(d),goals:store.play.goals(d.slice(0,4),now),status:sync.status(),planning:planning?.status()??null,led:led?.info()??null});return true;
    }
    if(route==='GET season'){send(seasonPage(url.searchParams.get('year')||local()[0].slice(0,4)));return true;}
    if(['POST goal','POST goal-step','POST goal-remove','POST bingo','POST capsule'].includes(route)){
      const p=store.play;
      const r=route==='POST goal'?p.saveGoal(b):route==='POST goal-step'?p.stepGoal(b.id,b.value):route==='POST goal-remove'?p.removeGoal(b.id):route==='POST bingo'?p.setBingo(b):p.addCapsule(b);
      store.settle();send({ok:true,id:r.id});return true;
    }
    if(route==='GET week-plan'){send(store.weekly.view(day(url.searchParams.get('week')||monday(local()[0]))));return true;}
    if(route==='POST week-plan'){send(store.weekly.choose(b));return true;}
    if(route==='POST moment'){send(store.weekly.move(b));return true;}
    if(path.startsWith('/ui/alerts')){
      check(push,'Meldingen zijn hier niet beschikbaar',404);
      if(route==='GET alerts'){send(push.info());return true;}
      if(route==='POST alerts'){send(push.edit(b));return true;}
      if(route==='POST alerts-on'){send(push.subscribe(b));return true;}
      if(route==='POST alerts-off'){send(push.unsubscribe(b));return true;}
      if(route==='POST alerts-test'){send(await push.test(b));return true;}
    }
    if(path.startsWith('/ui/panel')){
      check(led,'Het ledpaneel is hier niet beschikbaar',404);
      if(route==='GET panel'){send(led.info());return true;}
      if(route==='POST panel'){send(led.edit(b));return true;}
      if(route==='POST panel-test'){send(await led.test());return true;}
      if(route==='POST panel-power'){send(await led.power(b));return true;}
    }
    if(route==='GET recaps'){send(store.recap.shelf());return true;}
    if(route==='GET recap'){send(store.recap.build(url.searchParams.get('kind')||'',url.searchParams.get('key')||''));return true;}
    if(route==='GET medals'){send({items:store.medals.overview()});return true;}
    if(route==='POST seen'){send(store.seen(b.ids));return true;}
    if(route==='GET skills'){send({items:store.skills(day(url.searchParams.get('date')||local()[0]))});return true;}
    if(route==='GET challenges'){
      const sources=sync.status().sources;
      send({items:store.quests.list(true),xp:xpByEffort,evidence:Object.entries(evidence).map(([id,e])=>({id,label:e.label,unit:e.unit,min:e.min,max:e.max,
        ready:e.sources.some(s=>sources[s]?.enabled)}))});return true;
    }
    if(route==='POST challenge'){const item=store.quests.save(b);store.settle();send(item);return true;}
    if(route==='POST challenge-archive'){send(store.quests.archive(b.id,b.archived));return true;}
    if(route==='GET series'){
      const from=day(url.searchParams.get('from')),to=day(url.searchParams.get('to'));
      check(between(from,to)>=0&&between(from,to)<=400,'Kies een periode van maximaal 400 dagen');
      send({days:store.series(from,to)});return true;
    }
    if(route==='GET backups'){send({items:store.backups()});return true;}
    if(route==='GET schedule'){
      const d=day(url.searchParams.get('date')||local()[0]);
      const data=mode==='demo'?sync.agenda(d):await schedule(settings(),midnight(d),midnight(shift(d,7)));
      send(store.own.join(data,d,shift(d,7)));return true;
    }
    // Een afspraak wijzigen of toevoegen. Wat alleen in Atlas staat, gaat niet naar Google.
    if(route==='POST event'){
      if(b.source===ownSource){send(b.action==='remove'?store.own.remove(b.id):store.own.save({...b,id:b.action==='add'?undefined:String(b.id)}));return true;}
      const reply=mode==='demo'?sync.edit(b):await editEvent(settings(),b);
      if(mode!=='demo'&&!sync.status().active)sync.sync(true,['calendar']).catch(()=>{});
      send(reply);return true;
    }
    if(route==='POST trip'){send(store.own.setTrip(b));return true;}
    if(route==='GET agendas'){send({...agendaInfo(settings()),trips:Object.fromEntries(store.own.trips()),planning:planning?.status()??null});return true;}
    if(route==='GET google-list'){
      try{send({items:await googleList(settings())});}
      catch{check(false,'Verbind Google opnieuw met Agenda ingeschakeld om de lijst te lezen. Bestaande keuzes blijven behouden.',502);}
      return true;
    }
    if(route==='POST google-times'){
      try{send({events:await googleTimes(settings(),b.id)});}
      catch{check(false,'Deze agenda geeft geen bezette tijden door. Controleer je Google-rechten.',502);}
      return true;
    }
    if(route==='GET feed'){
      const feed=feeds(settings()).find(f=>f.id===url.searchParams.get('id'));
      check(feed,'Onbekende agenda');
      try{send({events:(await readFeed(feed.url,Date.now(),Date.now()+15*86400000)).slice(0,50)});}
      catch{check(false,'Abonnement kon niet worden geladen.',502);}
      return true;
    }
    if(route==='POST agenda'){
      let info;
      try{info=await editAgenda(b);}
      catch{check(false,'Controleer je keuze of de unieke, publiek bereikbare HTTPS- of webcal-link (maximaal 12 abonnementen van 4 MB).');}
      store.storage.resetCalendar(local()[0]);
      if(!sync.status().active)sync.sync(true,['calendar']).catch(()=>{});
      send(info);return true;
    }
    if(route==='GET settings'){send(visible());return true;}
    if(route==='GET home'||route==='GET home-history'){
      const c=settings().home;
      check(c.enabled,'Schakel Home Assistant in en sla het adres en token op.');
      let data;
      try{data=await hub.view(c,url.searchParams.has('refresh'));}
      catch(e){check(false,e.message==='HTTP 401'?'Home Assistant weigert het token.':'Controleer of Atlas het Home Assistant-adres kan bereiken.',502);}
      if(route==='GET home'){
        if(String(data.rev)===url.searchParams.get('rev'))send({unchanged:true});
        else send({...data,categories:categories.filter(g=>g!=='Camera’s'),history:c.history,excluded:c.excluded,entities:c.entities});
      }else{
        const item=data.items.find(x=>x.id===url.searchParams.get('id'));
        check(item&&selected(c,item),'Geef eerst toestemming voor deze categorie.',403);
        if(url.searchParams.get('ha')==='1'){
          try{send({points:await pastDay(c,item)});}
          catch{check(false,'Home Assistant kon de historie niet leveren. Controleer Recorder en je rechten.',502);}
        }else send({points:store.storage.homeHistory(originKey(c),item.id).filter(p=>p.unit===item.unit)});
      }
      return true;
    }
    if(route==='GET sensors'){
      try{send({ids:await sensorIds(settings().home)});}catch{check(false,'Controleer je Home Assistant-adres en token.');}
      return true;
    }
    if(route==='POST source'){
      const c=edited(b.name,b.values);
      if(b.name==='google'){
        check(typeof b.gmail==='boolean'&&typeof b.calendar==='boolean','Kies een Google-dienst');
        c.gmail.enabled=b.gmail;c.calendar.enabled=b.calendar;
        if(b.ids)c.calendar=edited('calendar',{ids:b.ids,enabled:b.calendar}).calendar;
        if(typeof b.titles==='boolean')c.calendar.titles=b.titles;
        if(typeof b.write==='boolean')c.calendar.write=b.write;
        if(typeof b.edit==='boolean')c.calendar.edit=b.edit;
      }
      if(b.connect){
        check(['google','spotify','strava'].includes(b.name),'Geen OAuth-bron');
        let flow;try{flow=authorize(b.name,c);}catch{check(false,'Controleer clientgegevens en gekozen diensten.');}
        pending.set(token,{flow,c,name:b.name,until:Date.now()+600000});
        send({url:flow.url});return true;
      }
      save('sources',c);
      if(b.name==='home')hub.reset();
      send({ok:true});return true;
    }
    if(route==='POST callback'){
      const item=pending.get(token);check(item,'Start opnieuw met verbinden');
      pending.delete(token);
      try{await item.flow.finish(b.url);}catch{check(false,'Koppelen mislukt. Controleer de volledige terugkeer-URL en probeer opnieuw.');}
      const c=settings();
      if(item.name==='google')item.c.calendar.feeds=feeds(c);
      for(const k of item.name==='google'?['google','calendar','gmail']:[item.name])c[k]=item.c[k];
      save('sources',c);send({ok:true});return true;
    }
    if(route==='POST test'){
      check(Object.hasOwn(defaults,b.name),'Onbekende bron');
      check(!sync.status().active,'Synchronisatie bezig. Probeer straks opnieuw.',409);
      const names=b.name==='google'?['calendar','gmail']:[b.name];
      await sync.sync(true,names);send(sync.status());return true;
    }
    check(false,'Onbekende route',404);
  }
  return {handle,valid,dayReport,close:hub.reset};
}
