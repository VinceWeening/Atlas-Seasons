// Meldingen op je telefoon via Web Push. De tekst gaat versleuteld langs Apple, Google of Mozilla:
// alleen jouw toestel kan hem lezen. Sleutel en toestellen staan in data/push.json, nooit in git.
import {createCipheriv,createECDH,createHash,createPrivateKey,hkdfSync,randomBytes,sign} from 'node:crypto';
import {read as readFile,save as saveFile,settings} from './collect/settings.js';
import {schedule} from './collect/agenda.js';
import {midnight} from './collect/providers.js';
import {add,between,check,local,monday,number} from './base.js';
import {weekNumber} from './recap.js';

const b64=x=>Buffer.from(x).toString('base64url');
const raw=x=>Buffer.from(String(x),'base64url');
const services=/^https:\/\/(?:[a-z0-9-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|jmt17\.google\.com|push\.services\.mozilla\.com|notify\.windows\.com)\/\S+$/;

// Versleutelt volgens RFC 8291 (aes128gcm). 'own' en 'salt' zijn alleen voor de test vast te zetten.
export function encrypt(text,{p256dh,auth},own=null,salt=randomBytes(16)){
  const ec=createECDH('prime256v1');
  if(own)ec.setPrivateKey(raw(own));else ec.generateKeys();
  const theirs=raw(p256dh),mine=ec.getPublicKey();
  const derive=(key,salted,info,n)=>Buffer.from(hkdfSync('sha256',key,salted,info,n));
  const key=derive(ec.computeSecret(theirs),raw(auth),Buffer.concat([Buffer.from('WebPush: info\0'),theirs,mine]),32);
  const cipher=createCipheriv('aes-128-gcm',derive(key,salt,'Content-Encoding: aes128gcm\0',16),derive(key,salt,'Content-Encoding: nonce\0',12));
  const size=Buffer.alloc(5);size.writeUInt32BE(4096);size[4]=mine.length;
  return Buffer.concat([salt,size,mine,cipher.update(Buffer.concat([Buffer.from(text),Buffer.from([2])])),cipher.final(),cipher.getAuthTag()]);
}
// Bewijst aan de pushdienst dat de melding van deze Atlas komt (VAPID). Bevat geen persoonsgegevens.
export function ticket(endpoint,jwk,now=Date.now()){
  const part=o=>b64(JSON.stringify(o));
  const head=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+43200,sub:'mailto:atlas@example.com'});
  const mark=sign('sha256',Buffer.from(head),{key:createPrivateKey({key:jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'});
  return 'vapid t='+head+'.'+b64(mark)+', k='+publicKey(jwk);
}
const publicKey=jwk=>b64(Buffer.concat([Buffer.from([4]),raw(jwk.x),raw(jwk.y)]));
function newKey(){
  const ec=createECDH('prime256v1');ec.generateKeys();
  const pub=ec.getPublicKey(),d=ec.getPrivateKey();
  return {kty:'EC',crv:'P-256',x:b64(pub.subarray(1,33)),y:b64(pub.subarray(33)),d:b64(Buffer.concat([Buffer.alloc(32-d.length),d]))};
}

const defaults={kinds:{morning:true,before:true,friday:true},at:'08:00',lead:15};
const minutes=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
const dot=t=>t.replace(':','.');
const hours=m=>String(Math.round(m/30)/2).replace('.',',')+' uur';
const weekMode={push:'Push',balanced:'Balanced',recovery:'Recovery'};

// Je afspraken van één dag, kort. Zonder titelrecht staat er de naam van de agenda.
export async function dayEvents(d,fetchDay=()=>schedule(settings(),midnight(d),midnight(add(d,1)))){
  const out=[];
  for(const s of (await fetchDay()).sources.filter(s=>s.busy))for(const e of s.events){
    const title=e.title||(/\S@\S/.test(s.name)?'Persoonlijk':s.name);
    if(e.free)continue;
    if(e.allDay){if(e.dayStart<=d&&e.dayEnd>d)out.push({at:null,title});continue;}
    const [on,at]=local(new Date(e.start));
    if(on===d)out.push({at,title});
  }
  return out;
}

export function alerts(store,{read=readFile,save=saveFile,post=fetch,agenda=dayEvents}={}){
  let busy=null;
  const load=()=>{const s=read('push')??{};return {subs:[],sent:{},...s,at:s.at??defaults.at,lead:s.lead??defaults.lead,kinds:{...defaults.kinds,...s.kinds}};};
  const keep=s=>save('push',s);
  const idOf=endpoint=>createHash('sha256').update(endpoint).digest('hex').slice(0,12);
  function withKey(){
    const s=load();
    if(!s.key){s.key=newKey();keep(s);}
    return s;
  }
  const info=()=>{const s=withKey();return {key:publicKey(s.key),kinds:s.kinds,at:s.at,lead:s.lead,devices:s.subs.map(x=>({id:idOf(x.endpoint),label:x.label,made:x.made,error:x.error??null}))};};
  function subscribe(b,now=new Date()){
    const {endpoint,keys}=b.subscription??{};
    check(typeof endpoint==='string'&&endpoint.length<=1024&&services.test(endpoint)&&typeof keys?.p256dh==='string'&&typeof keys?.auth==='string','Dit toestel gaf geen geldig adres voor meldingen door');
    try{check(raw(keys.auth).length===16&&raw(keys.p256dh).length===65);encrypt('',keys);}catch{check(false,'Dit toestel gaf geen geldige sleutel door');}
    const s=withKey(),[d,time]=local(now),known=s.subs.find(x=>x.endpoint===endpoint);
    check(known||s.subs.length<10,'Je hebt al 10 toestellen. Zet meldingen op een ander toestel eerst uit.');
    // Zet je het halverwege de ochtend aan, dan volgt de eerste briefing morgen.
    if(!s.subs.length&&time>=s.at)s.sent['morning|'+d]=d;
    s.subs=[...s.subs.filter(x=>x!==known),{endpoint,keys:{p256dh:keys.p256dh,auth:keys.auth},label:typeof b.label==='string'?b.label.slice(0,40):'Toestel',made:known?.made??d}];
    keep(s);
    return {...info(),id:idOf(endpoint)};
  }
  function unsubscribe(b){
    const s=load();s.subs=s.subs.filter(x=>idOf(x.endpoint)!==b.id);keep(s);return info();
  }
  function edit(b){
    const s=withKey();
    check(typeof b.at==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(b.at),'Kies een geldige tijd');
    check(number(b.lead,120)&&b.lead>0,'Kies hoeveel minuten van tevoren');
    for(const k of Object.keys(defaults.kinds)){check(typeof b[k]==='boolean','Controleer je keuzes');s.kinds[k]=b[k];}
    s.at=b.at;s.lead=b.lead;keep(s);return info();
  }
  // Stuurt naar al je toestellen. Een toestel dat niet meer bestaat, verdwijnt vanzelf uit de lijst.
  async function send(message,{ttl=14400,urgent=false,only=null}={}){
    const s=withKey(),gone=new Set(),failed=new Map();let ok=0;
    await Promise.all(s.subs.filter(x=>!only||idOf(x.endpoint)===only).map(async x=>{
      try{
        const r=await post(x.endpoint,{method:'POST',body:encrypt(JSON.stringify(message),x.keys),redirect:'error',signal:AbortSignal.timeout(15000),
          headers:{authorization:ticket(x.endpoint,s.key),'content-encoding':'aes128gcm','content-type':'application/octet-stream',ttl:String(ttl),urgency:urgent?'high':'normal'}});
        if(r.ok)ok++;else if([404,410].includes(r.status))gone.add(x.endpoint);else failed.set(x.endpoint,'HTTP '+r.status);
      }catch{failed.set(x.endpoint,'offline');}
    }));
    const now=load();
    now.subs=now.subs.filter(x=>!gone.has(x.endpoint)).map(({error,...x})=>failed.has(x.endpoint)?{...x,error:failed.get(x.endpoint)}:x);
    keep(now);
    return {ok,gone:gone.size,failed:failed.size};
  }
  async function test(b){
    const r=await send({title:'Meldingen staan aan',body:'Zo ziet een bericht van Atlas eruit.',tag:'test',page:'home'},{ttl:120,urgent:true,only:typeof b.id==='string'?b.id:null});
    check(r.ok,r.gone?'Dit toestel ontvangt geen meldingen meer. Zet ze opnieuw aan.':'De melding kon niet worden verstuurd. Probeer het zo opnieuw.',502);
    return r;
  }

  const what=(r,x)=>x.note||r.task;
  async function morning(d){
    const t=store.today(d),by=new Map(t.week.routines.map(r=>[r.id,r])),lines=[];
    let events=store.own.events(d,d).map(e=>({...e,on:local(new Date(e.start))})).filter(e=>e.on[0]===d).map(e=>({at:e.on[1],title:e.title}));
    try{events=[...events,...await agenda(d)];}catch{/* zonder agenda blijft de briefing bruikbaar */}
    const rows=[...events.map(e=>({at:e.at,text:e.title})),...t.current.filter(x=>x.action==='accept'&&by.has(x.routine)).map(x=>({at:x.at,text:by.get(x.routine).label+(x.note?': '+x.note:'')}))]
      .sort((a,b)=>(a.at??'').localeCompare(b.at??''));
    for(const x of rows.slice(0,5))lines.push((x.at?dot(x.at)+' ':'')+x.text);
    if(rows.length>5)lines.push('en nog '+(rows.length-5)+' andere');
    if(!rows.length&&t.context.busyMinutes!=null)lines.push(t.context.busyMinutes?hours(t.context.busyMinutes)+' aan afspraken.':'Je agenda is vandaag leeg.');
    const tip=by.get(t.suggestions[0]);
    if(tip)lines.push('Tip: '+tip.label+' ('+tip.minutes+' min, +'+tip.xp+' XP)');
    if(!lines.length)lines.push('Er staat niets open. Geniet van je dag.');
    return {title:t.lighter?'Goedemorgen, doe het rustig aan':'Goedemorgen, dit is je dag',body:lines.join('\n'),tag:'morning',page:'home'};
  }
  function due(now){
    const s=load(),[d,time]=local(now),t=minutes(time),out=[];
    const plan=(key,make,opts)=>{if(!s.sent[key])out.push({key,d,make,opts});};
    if(s.kinds.morning&&t>=minutes(s.at)&&t<minutes(s.at)+120)plan('morning|'+d,()=>morning(d),{ttl:14400});
    if(s.kinds.before){
      const all=new Map(store.quests.list().map(r=>[r.id,r]));
      for(const x of store.today(d).current){
        const r=all.get(x.routine);if(x.action!=='accept'||!x.at||!r)continue;
        // Met reistijd telt niet het begin, maar het moment waarop je de deur uit moet.
        const left=minutes(x.at)-(r.travel??0)-t;
        if(left>0&&left<=s.lead)plan('before|'+d+'|'+x.routine+'|'+x.at,()=>({title:(left===1?'Over 1 minuut':'Over '+left+' minuten')+(r.travel?' vertrekken: ':': ')+r.label,body:what(r,x)+'\n'+(r.travel?'Begint om ':'')+dot(x.at)+' · '+r.minutes+' min · +'+r.xp+' XP',tag:'before-'+x.routine,page:'home'}),{ttl:left*60,urgent:true});
      }
    }
    const week=monday(d),ahead=add(week,7);
    if(s.kinds.friday&&between(week,d)===4&&t>=1020&&t<1320&&!store.weekly.get(ahead))plan('friday|'+ahead,()=>{
      const p=store.weekly.view(ahead,d).proposal;
      return {title:'Je voorstel voor week '+weekNumber(ahead)+' staat klaar',body:'Atlas stelt '+weekMode[p.mode]+' voor. '+p.reasons[0],tag:'friday',page:'week'};
    },{ttl:86400});
    return out;
  }
  // Elke minuut. Lukt versturen niet, dan probeert Atlas het opnieuw zolang de melding nog zin heeft.
  function tick(now=new Date()){
    if(busy)return busy;
    if(!read('push')?.subs?.length)return Promise.resolve();
    busy=(async()=>{
      for(const {key,d,make,opts} of due(now)){
        const r=await send(await make(),opts);
        if(!r.ok&&r.failed)continue;
        const s=load();s.sent[key]=d;
        for(const [k,v] of Object.entries(s.sent))if(v<add(d,-14))delete s.sent[k];
        keep(s);
      }
    })().finally(()=>{busy=null;});
    return busy;
  }
  return {info,subscribe,unsubscribe,edit,test,tick};
}
