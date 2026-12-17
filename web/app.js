'use strict';
const mode=document.documentElement.dataset.mode;
const demo=mode==='demo';
const localMode=mode==='local';
const tail=!demo&&!localMode&&location.hostname.endsWith('.ts.net');
const $=s=>document.querySelector(s), root=$('#app'), modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=n=>n==null?'—':Number(n).toLocaleString('nl-NL',{maximumFractionDigits:1});
const date=(d,opts)=>new Date(d+'T12:00Z').toLocaleDateString('nl-NL',{timeZone:'Europe/Amsterdam',...opts});
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const longDate=d=>cap(date(d,{weekday:'long',day:'numeric',month:'long'}));
const shortDate=d=>date(d,{day:'numeric',month:'long'});
const dayadd=(d,i)=>new Date(Date.parse(d)+86400000*i).toISOString().slice(0,10);
const btn=(a,t,cl='',label='',more='')=>'<button type="button" class="'+cl+'" data-act="'+esc(a)+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'" ':'')+more+'>'+t+'</button>';
const small=(a,k,l)=>btn(a,icon(k),'small',l);
const pressed=on=>'aria-pressed="'+Boolean(on)+'"';
const meter=(v,m,label='Voortgang')=>{const p=Math.round(Math.min(100,m?100*v/m:0));return '<div class="meter" role="progressbar" aria-label="'+esc(label)+'" aria-valuenow="'+p+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+p+'%"></i></div>';};
const line=(name,value)=>'<div class="line"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
const toggle=(field,label,yes)=>'<label class="toggle">'+esc(label)+'<input type="checkbox" name="'+field+'" '+(yes?'checked':'')+'></label>';
const picks=(name,options,value)=>'<div class="pick">'+options.map(([v,html,cl=''])=>'<label class="'+cl+'"><input type="radio" name="'+name+'" value="'+esc(v)+'" '+(String(v)===String(value)?'checked':'')+' required><span>'+html+'</span></label>').join('')+'</div>';
const choose=(act,options,value)=>'<div class="segment">'+options.map(([v,t])=>btn(act+':'+v,t,'','',pressed(v===value))).join('')+'</div>';
const metricLabel={steps:'Stappen',bodyBattery:'Body Battery',sleepMinutes:'Slaap',busyMinutes:'Afspraken',freeGiB:'Vrij (GiB)',totalGiB:'Opslag (GiB)',volumeKg:'Volume (kg)',trainingSeconds:'Trainingstijd',workouts:'Trainingen',sets:'Sets',reps:'Herhalingen',plays:'Nummers',received:'Ontvangen',sent:'Verstuurd',maxTempC:'Maximum (°C)',rainMm:'Neerslag (mm)',libraryImages:'Foto’s',libraryVideos:'Video’s',playedMovies:'Films',playedEpisodes:'Afleveringen',energy:'Energie',PushEvent:'Pushes',PullRequestEvent:'Pull requests',distanceM:'Afstand',movingSeconds:'Tijd in beweging',elevationM:'Hoogtemeters',activities:'Activiteiten',sports:'Sport',sport_strength_training:'Krachttraining',sport_running:'Hardlopen',sport_cycling:'Fietsen',sleepScore:'Slaapscore',restingBpm:'Rusthartslag',hrvMs:'HRV (ms)',stress:'Stress',activeKcal:'Actieve kcal'};
const names={system:mode==='zima'?'ZimaOS':'Lokale opslag',calendar:'Google Agenda',gmail:'Gmail',strava:'Strava',hevy:'Hevy',garmin:'Garmin',spotify:'Spotify',github:'GitHub',home:'Home Assistant',immich:'Immich',jellyfin:'Jellyfin',weather:'Weer',apple:'Apple Health',manual:'Eigen import',phone:'Telefoon'};
const pref=k=>localStorage.getItem('atlas-'+k);
const set=(k,v)=>localStorage.setItem('atlas-'+k,v);
// Een vast scherm met meer apps opent Atlas met ?wissel=1. De andere apps draaien op dat apparaat zelf.
const nearby='http://127.0.0.1:8890';
const shared=()=>pref('wissel')==='1';
const switcher=()=>shared()?'<div class="wissel" role="group" aria-label="Wissel van app"><span aria-current="page">'+icon('planet')+'Seasons</span><a href="'+nearby+'/darts/">'+icon('target')+'Darts</a><a href="'+nearby+'/">'+icon('home')+'Touch</a></div>':'';
// Pagina's: titel, icoon, plek in de tabbalk van je telefoon (0 = alleen op groot scherm), gevuld icoon.
const pages={home:['Vandaag','home',1,'homeFill'],planner:['Agenda','calendar',0],week:['Weekplan','week',0],quest:['Challenges','target',2,'questFill'],skills:['Skills','skills',0],medals:['Achievements','trophy',0],chart:['Statistieken','chart',4,'chartFill'],
  season:['Season','flag',3],recap:['Wrapped','play',0],link:['Koppelingen','link',0],gear:['Instellingen','gear',0],user:['Profiel','user',5,'userFill'],house:['Home Assistant'],agendas:['Agenda’s']};
const parents={planner:'home',week:'quest',recap:'season',skills:'user',medals:'user',link:'user',gear:'user',house:'user',agendas:'user'};
let page='home',state,chosen='',config,timer,serial=0;
const display=()=>pref('name')||'Speler';
const initials=()=>esc(display().split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'S');
const motion=()=>pref('motion')||(matchMedia('(prefers-reduced-motion: reduce)').matches?'calm':'full');
const applyMotion=()=>{document.documentElement.className=motion();};
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>applyMotion());
applyMotion();
function toast(msg,act,label){
  clearTimeout(timer);const t=$('#toast');
  t.innerHTML='<span>'+esc(msg)+'</span>'+(act?btn(act,esc(label)):'');t.className='show';
  timer=setTimeout(()=>{t.className='';t.replaceChildren();},act?6000:4000);
}
// Via het Tailscale-adres herkent de server je account. Lukt dat niet, dan volgt het codescherm.
async function tailscale(){
  if(!tail)return false;
  try{
    const res=await fetch('/ui/tailscale',{method:'POST',headers:{'content-type':'application/json'},body:'{}',redirect:'error'});
    if(!res.ok)return false;
    sessionStorage.atlas=(await res.json()).id;return true;
  }catch{tailDown=true;return false;}
}
// Geen antwoord, of een antwoord dat niet van Atlas komt.
function offline(){
  const tip=demo||localMode?'Staat het Atlas-venster op je pc nog open?':['127.0.0.1','localhost'].includes(location.hostname)?'Open Atlas-zima.cmd opnieuw op deze pc.':'Probeer het zo opnieuw.';
  return Object.assign(Error('Geen verbinding met Atlas. '+tip),{offline:true});
}
async function api(path,body,retry=true){
  let res,data;
  if(body)ahead.clear();
  try{
    res=await fetch(path,{headers:{authorization:'Bearer '+(demo?'demo':sessionStorage.atlas||''),'content-type':'application/json'},
      method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error'});
    data=await res.json();
  }catch{throw offline();}
  if(!res.ok){
    if(res.status===401){
      sessionStorage.removeItem('atlas');
      if(retry&&path!=='/ui/pair'&&await tailscale())return api(path,body,false);
      login();
    }
    throw Object.assign(Error(data.error||'Kon de aanvraag niet verwerken'),{status:res.status});
  }
  return data;
}
function login(){
  page='home';inventoryData=null;clearSchedule();modal.close();state=null;config=null;
  for(const k of Object.keys(pageData))delete pageData[k];
  const helpText=localMode?'De code staat in het terminalvenster op deze pc. Druk daar op Enter voor een nieuwe code.':mode==='zima'?'Voer op de ZimaOS-host uit <code>sudo docker exec atlas-seasons node pair.js</code>':'Open een tweede terminal in dezelfde projectmap met dezelfde DATA_DIR en voer <code>node pair.js</code> uit.';
  root.innerHTML='<main class="login">'+stars(120)+'<div class="loginGlobe">'+globeSlot('big')+'</div><div class="signin"><div class="brand">'+logo+'<span>Atlas <em>Seasons</em></span></div><form id="pair"><h1>'+(localMode?'Atlas op deze pc':'Welkom terug')+'</h1><p>'+(localMode?'Gebruik de code uit het lokale Atlas-venster op je pc.':'Voer je eenmalige code in om dit apparaat te koppelen.')+' De code is 10 minuten geldig.</p><label>Verbindingscode<input required autofocus name="code" type="password" autocomplete="one-time-code"></label><button class="primary">Open Atlas</button>'+(tail?btn('tailscale','Open met Tailscale','soft'):'')+'<p class="warning" role="alert"></p><details><summary>Hoe kom ik aan een code?</summary><p>'+helpText+'</p></details></form>'+switcher()+'</div></main>';
  globe.mount(true);
}
// De vorige en volgende week staan al klaar zodra je pagina er is. Bladeren toont ze meteen en ververst daarna stil.
const ahead=new Map();
const overviewPath=date=>'/ui/overview'+(date?'?date='+date:'');
function fetchAhead(){
  if(!state||document.hidden||navigator.connection?.saveData)return;
  const d=state.daily.day;
  for(const date of [dayadd(d,-7),dayadd(d,7)]){
    const hit=ahead.get(date);if(hit&&Date.now()-hit.at<90000)continue;
    const entry={at:Date.now(),result:api(overviewPath(date),undefined,false)};
    entry.result.catch(()=>{if(ahead.get(date)===entry)ahead.delete(date);});
    ahead.set(date,entry);
  }
  const monday=state.daily.week.week;
  for(const w of [dayadd(monday,-7),dayadd(monday,7)])getSchedule(w).catch(()=>{});
}
const whenIdle=f=>(window.requestIdleCallback??(g=>setTimeout(g,250)))(f,{timeout:1500});
// Zonder verbinding toont Atlas je laatste stand van vandaag. Afvinken wacht in een rij tot de verbinding terug is.
let stale=0,flushing=null;
const lastKey='atlas-last',queueKey='atlas-queue';
function lastState(){try{return JSON.parse(localStorage.getItem(lastKey)||'null');}catch{return null;}}
function lastWeek(){try{return JSON.parse(localStorage.getItem('atlas-last-week')||'null');}catch{return null;}}
function queued(){try{return JSON.parse(localStorage.getItem(queueKey)||'[]');}catch{return [];}}
function keepLast(data){
  if(chosen)return;
  try{localStorage.setItem(lastKey,JSON.stringify({at:Date.now(),data}));}catch{/* opslag vol: dan alleen geen offline stand */}
}
function applyCheck(s,b){
  if(s?.daily?.day!==b.date)return;
  s.daily.current=s.daily.current.filter(x=>x.routine!==b.routine);
  const xp=b.action==='done'?s.daily.week.routines.find(r=>r.id===b.routine)?.xp??0:0;
  if(b.action!=='undo')s.daily.current.push({routine:b.routine,action:b.action,reason:b.reason,xp,queued:true});
}
function flush(){
  return flushing??=(async()=>{
    let sent=0,lost=0;
    for(const body of queued()){
      // Alleen een duidelijke weigering (4xx) haalt een actie uit de rij. Bij een storing blijft hij wachten.
      try{await api('/v1/checkin',body);sent++;}catch(e){if(!(e.status>=400&&e.status<500))break;lost++;}
      localStorage.setItem(queueKey,JSON.stringify(queued().slice(1)));
    }
    if(sent||lost)toast(lost?lost+' afgevinkte '+(lost===1?'taak kon':'taken konden')+' niet worden verstuurd':'Verstuurd: '+sent+' offline '+(sent===1?'actie':'acties'));
  })().finally(()=>{flushing=null;});
}
async function load(){
  const req=++serial,hit=chosen&&ahead.get(chosen),ready=hit&&Date.now()-hit.at<90000;
  if(hit)ahead.delete(chosen);
  if(queued().length)await flush();
  let data;
  try{
    try{data=await (ready?hit.result:api(overviewPath(chosen)));}
    catch(e){if(!ready)throw e;data=await api(overviewPath(chosen));}
  }catch(e){
    const last=e.offline&&!chosen&&lastState();
    if(!last||req!==serial)throw e;
    stale=last.at;state=last.data;for(const b of queued())applyCheck(state,b);
    // De agenda van deze week staat apart bewaard. Zo blijft ook de dagplanning zichtbaar.
    const week=lastWeek();if(week?.monday===state.daily.week.week){weekSeen.set(week.monday,week.data);weekAsked.set(week.monday,{expires:Date.now()+60000,result:Promise.resolve(week.data)});}
    state.loaded=Date.now();render();return;
  }
  if(req!==serial)return;
  stale=0;keepLast(data);
  const seen=ready&&JSON.stringify(data);
  if(ready)setTimeout(async()=>{
    const fresh=await api(overviewPath(chosen)).catch(()=>null);
    if(!fresh||req!==serial||JSON.stringify(fresh)===seen)return;
    state=fresh;state.loaded=Date.now();render(false);
  },0);
  if(booted){const wait=600-(Date.now()-booted);booted=0;if(wait>0)await new Promise(r=>setTimeout(r,wait));}
  state=data;state.loaded=Date.now();render();
  if(data.added?.length)toast('Geverifieerd: '+data.added.map(x=>x.label).join(', '));
  celebrate();firstRun();
}
// Pagina's met eigen gegevens tonen eerst wat er al was en verversen daarna.
const pageData={};
const remote={week:()=>api('/ui/week-plan?week='+planWeek()),recap:()=>api('/ui/recaps'),quest:()=>api('/ui/challenges'),skills:()=>api('/ui/skills?date='+state.daily.day),medals:()=>api('/ui/medals'),season:()=>api('/ui/season?year='+seasonYear()),chart:()=>api('/ui/series?from='+state.year.year+'-01-01&to='+state.year.year+'-12-31')};
const waiting='<section class="panel skel" role="status" aria-label="Laden"><i></i><i></i><i></i><i></i><i></i></section>';
async function refresh(){
  const k=page;if(!remote[k])return;
  try{
    const reply=await remote[k]();
    if(page!==k||!state||JSON.stringify(reply)===JSON.stringify(pageData[k]))return;
    pageData[k]=reply;render(false);
  }catch(e){error(e);}
}
function sidebar(){
  const {game:g,status}=state,s=g.season,chapter=s.chapters.find(c=>c.current);
  const errors=Object.values(status.sources).filter(x=>x.enabled&&x.error).length;
  const todo=state.daily.suggestions.length;
  const nav=k=>{
    const [title,stroke,spot,fill]=pages[k];
    return btn('page:'+k,(k==='season'?orb:'')+icon(stroke,'stroke')+(fill?icon(fill,'fill'):'')+'<span>'+title+'</span>'+(k==='link'&&errors?'<i class="count bad">'+errors+'</i>':k==='quest'&&todo?'<i class="count">'+todo+'</i>':''),
      'nav '+(spot?'':'desk ')+(k==='user'?'mob ':'')+(page===k?'selected ':'')+(parents[page]===k?'parent':''),title,'style="--spot:'+spot+'"'+(page===k?' aria-current="page"':''));
  };
  return '<aside><div class="brand">'+logo+'<span>Atlas <em>Seasons</em></span>'+btn('side-toggle',icon('sidebar'),'small sideToggle','Zijbalk verbergen','title="Zijbalk verbergen (Ctrl+\\)" aria-expanded="true"')+'</div>'+
    btn('page:season','<div>'+esc(s.name)+'<small>dag '+s.day+'/'+s.days+'</small></div><sub>'+(chapter?'Chapter '+chapter.number+' · '+esc(chapter.name):'Begint op '+shortDate(s.start))+'</sub>'+meter(s.day,s.days,'Seizoen'),'seasonCard')+
    '<nav aria-label="Hoofdmenu">'+['home','planner','week','quest','skills','medals','chart'].map(nav).join('')+'<div class="group">Seizoen</div>'+['season','recap','link','gear','user'].map(nav).join('')+'</nav>'+switcher()+
    '<div class="asideend">'+btn('page:user',ring(g.into/g.need,initials())+'<div>'+esc(display())+'<sub>Level '+g.level+' · '+esc(g.rank)+'</sub></div>','account')+(demo?'':small('logout','logout','Afmelden'))+'</div></aside>';
}
// Je volgende afspraak van vandaag, onder de titel. Zo zie je zonder te scrollen wanneer je weg moet.
function nextUp(){
  if(state.daily.day!==state.now)return '';
  const now=minuteOf(Date.now()),e=(dayEvents(state.now)??[]).find(x=>!x.allDay&&x.kind!=='rest'&&x.from>now);
  return e?'<span class="nextUp">'+icon('calendar')+hm(e.from)+' '+esc(e.title)+(e.from-now<=60?' · over '+(e.from-now)+' min':'')+'</span>':'';
}
function heading(){
  const d=state.daily.day,s=state.game.season,today=d===state.now,s0=state.daily.week.week;
  const title=page==='home'&&!today?longDate(d):pages[page][0];
  const sub=page==='home'?(today?longDate(d)+' · week ':'Week ')+weekNumber(d)+' · dag '+s.day+' van '+s.days+nextUp():
    page==='quest'?questSub():page==='medals'?state.game.won+' van '+state.game.total+' verzameld':page==='skills'?'Levels tellen over alle seizoenen':page==='chart'?esc(s.name):page==='planner'?weekSpan(s0):page==='week'?weekSpan(planWeek()):page==='recap'?'Terugkijken op je weken, maanden en seizoenen':'';
  const left=page==='home'?'<div class="dayNav actions">'+small('shift:-1','left','Vorige dag')+(today?'':btn('pick:'+state.now,'Vandaag','ghost'))+small('shift:1','right','Volgende dag')+'</div>':page==='planner'?plannerNav():'';
  const right=page==='home'?btn('new',icon('plus')+'<span>Nieuw</span>','soft new','Nieuw'):
    page==='planner'?btn('event-place:'+(d>=state.now?d:''),icon('plus')+'<span>Afspraak</span>','soft new','Afspraak maken'):
    page==='week'?btn('event-new:'+(planWeek()>state.now?planWeek():state.now),icon('plus')+'<span>Er komt iets tussen</span>','soft new','Er komt iets tussen'):
    page==='quest'?btn('quest-edit:new',icon('plus')+'<span>Eigen challenge</span>','soft new','Eigen challenge'):
    page==='link'&&!demo?btn('sync',icon('sync')+'<span>Vernieuwen</span>','soft new','Vernieuwen'):'';
  return '<header><div><div class="titleRow"><h1>'+esc(title)+'</h1>'+left+'</div>'+(sub?'<sub>'+sub+'</sub>':'')+'</div><div class="actions">'+right+'</div></header>';
}
function render(fetchPage=true){
  if(!state)return;
  if(page!=='planner')placeStop();
  const focus=document.activeElement?.dataset?.act,was=snapshot();
  const wait=stale&&queued().length;
  const note=stale?'Offline · je stand van '+new Date(stale).toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})+'. '+(wait?wait+(wait===1?' actie wacht':' acties wachten')+' op verbinding.':'Afvinken kan gewoon, Atlas verstuurt het later.'):demo?'Demo met fictieve gegevens. Wijzigingen verdwijnen als je de demo opnieuw start.':localMode?'Lokaal · gegevens op deze pc · Atlas '+esc(state.daily.version):'';
  root.innerHTML=sidebar()+'<main>'+btn('side-toggle',icon('sidebar'),'small sideOpen','Zijbalk tonen','title="Zijbalk tonen (Ctrl+\\)" aria-expanded="false"')+(note?'<div class="notice">'+note+'</div>':'')+heading()+
    ({home:homePage,chart:statsPage,quest:questPage,user:profilePage,gear:prefsPage,link:connections,house:housePage,agendas:agendaPage,planner:plannerPage,season:seasonPage,week:weekPage,recap:recapPage,skills:skillsPage,medals:medalsPage}[page])()+'</main>';
  // Twee knoppen met dezelfde actie (zoals de zijbalk): de focus gaat naar de zichtbare.
  if(focus)[...root.querySelectorAll('[data-act]')].find(el=>el.dataset.act===focus&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')?.focus({preventScroll:true});
  settle(was);
  if(page==='house')inventoryLoad();
  if(page==='agendas')agendaLoad();
  if(page==='planner')plannerLoad();
  if(page==='home')dayLoad();
  if(page==='week')weekLoad();
  if(page==='gear'){backupLoad();alertsLoad();ledLoad();}
  if(page==='chart')showNow();
  if(fetchPage)refresh();
}
const fields={
 google:'clientId clientSecret ids',strava:'clientId clientSecret includePrivate',spotify:'clientId',hevy:'key',garmin:'key',github:'user token',
 home:'url token',jellyfin:'url key userId',immich:'url key',weather:'latitude longitude',system:'',apple:'source',manual:''
};
const labels={user:'Gebruikersnaam',token:'Toegangstoken',userId:'Gebruikers-ID',url:'Serveradres incl. poort',key:'API-sleutel',source:'Bronnaam (optioneel)',ids:'Agenda-ID’s, gescheiden door komma’s',clientId:'Client-ID',clientSecret:'Client secret',includePrivate:'Privéactiviteiten opnemen',latitude:'Breedtegraad',longitude:'Lengtegraad',entities:'Sensoren als JSON'};
const links={google:'https://console.cloud.google.com/auth/clients',hevy:'https://developers.hevy.com/api-key',garmin:'https://connect.garmin.com/app/settings/personalApiToken',spotify:'https://developer.spotify.com/dashboard',strava:'https://www.strava.com/settings/api',github:'https://github.com/settings/personal-access-tokens/new',apple:'https://support.apple.com/nl-nl/guide/iphone/iph5ede58c3d/ios'};
const help={google:'Gebruik een desktopclient. Atlas bewaart bezette minuten en aantallen e-mails.',home:'Gebruik het basisadres zonder /api en je token. Atlas ontdekt de entiteiten automatisch. Historie zet je per categorie aan.',hevy:'Voer de API-sleutel van je Hevy Pro-account in. Atlas vinkt je krachttraining daarna zelf af.',garmin:'Maak op je computer een persoonlijke sleutel in Garmin Connect. Garmin toont hem één keer. Atlas vinkt je trainingen, stappen en slaap daarna zelf af.',spotify:'Gebruik als redirect URI http://127.0.0.1:53682/callback',strava:'Vraagt een betaald Strava-abonnement. Gebruik callbackdomein 127.0.0.1. Atlas vinkt je training daarna zelf af.',manual:'Plaats dagtotalen als data/daily.json op de server.',system:'Meet vrije en totale schijfruimte op het datavolume.',apple:'Plaats de uitgepakte export als data/export.xml op de server. Deze import werkt niet automatisch vanaf je iPhone.',github:'Voor openbare activiteit volstaat een gebruikersnaam. Een push vinkt je projectchallenge af.',immich:'Gebruik het serveradres zonder /api en een sleutel met statistiekrechten.',jellyfin:'Kopieer de gebruikers-ID uit de gebruikerspagina van Jellyfin.',weather:'Gebruik de coördinaten van je stad. Open-Meteo ontvangt deze locatie.'};
const tips={'HTTP 401':'Controleer je sleutel of token.','HTTP 403':'Controleer de toegangsrechten.','HTTP 429':'Wacht met opnieuw testen.',home_mapping:'Controleer de sensor-ID’s en waarden.',network_or_storage:'Controleer het adres en de bereikbaarheid vanaf deze machine.',consent:'Kies Verbinden en geef opnieuw toestemming.',
  garmin_key:'Je sleutel klopt niet of is verlopen. Maak een nieuwe in Garmin Connect.',garmin_network:'Garmin weigert deze verbinding. Zet een VPN uit en test opnieuw.'};
function connections(){
  const s=state.status.sources;
  const shortcuts=demo?'':'<div class="switches modulebar">'+btn('page:agendas',icon('calendar')+' Agenda’s en abonnementen','soft')+btn(s.home?.enabled?'page:house':'source:home',icon('home')+' Home Assistant','soft')+'</div>';
  return shortcuts+'<p>'+(demo?'Voorbeeldbronnen. Start Atlas-lokaal.cmd om echte accounts te koppelen.':localMode?'Koppelingen en sleutels worden op deze pc opgeslagen. Ze worden niet naar ZimaOS gekopieerd.':'Beheer je gegevensbronnen. Sleutels blijven op deze server.')+'</p><div class="columns">'+Object.entries(s).map(([k,v])=>{
    const status=demo&&v.enabled?'Voorbeeld':!v.enabled?'Uit':v.error?'Controle nodig':v.success?'Verbonden':'In afwachting';
    const detail=demo?(v.enabled?'Fictieve gegevens':'Niet in de demo'):v.enabled?(v.error?tips[v.error]||v.error:(v.success?'Bijgewerkt '+new Date(v.success).toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Nog niet opgehaald')):'Instellen';
    return btn('source:'+k,'<div class="tile tint'+Object.keys(s).indexOf(k)%4+'">'+esc(names[k]?.slice(0,1))+'</div><div><b>'+esc(names[k]||k)+'</b><sub>'+esc(detail)+'</sub></div><span class="tag '+(!v.enabled?'':v.error?'error':v.success?'good':'wait')+'">'+status+'</span>'+icon('right'),'panel source');
  }).join('')+'</div>';
}
function show(title,html){
  modal.innerHTML='<header><h2>'+esc(title)+'</h2>'+small('close','close','Sluiten')+'</header>'+html+'<p class="warning" role="alert"></p>';
  if(!modal.open)modal.showModal();
  // Geen kader om de sluitknop bij het openen. Met Tab ga je er gewoon heen.
  if(document.activeElement?.dataset?.act==='close')modal.focus();
  modal.scrollTop=0;
}
async function source(k){
  if(demo)return show(names[k],'<p>Demo met fictieve gegevens. Open Atlas-lokaal.cmd om deze koppeling in te stellen.</p>');
  if(['gmail','calendar'].includes(k))k='google';
  config=await api('/ui/settings');
  const o=config[k],oauth=['google','spotify','strava'].includes(k);
  let html='<p>'+esc(help[k])+'</p>';
  const loc={home:'/profile/security',jellyfin:'/web/#/dashboard/keys',immich:'/user-settings'};
  let href=links[k];
  if(loc[k]&&/^https?:\/\//i.test(o.url))href=o.url.replace(/\/$/,'')+loc[k];
  if(href)html+='<a rel="noopener noreferrer" target="_blank" href="'+esc(href)+'">Open '+esc(names[k]||'Google Cloud')+' ↗</a>';
  html+='<form id="source" data-name="'+k+'">'+(k==='google'?toggle('calendar','Agenda',config.calendar.enabled)+toggle('titles','Afspraaktitels lezen (opnieuw verbinden)',config.calendar.titles)+toggle('write','Planning in Google Agenda zetten (opnieuw verbinden)',config.calendar.write)+toggle('edit','Mijn eigen afspraken aanpassen (opnieuw verbinden)',config.calendar.edit)+toggle('gmail','Gmail',config.gmail.enabled):toggle('enabled','Ingeschakeld',o.enabled||(k==='home'&&!o.token)));
  for(const field of fields[k].split(' ').filter(Boolean)){
    const secret=['key','token','clientSecret'].includes(field);
    if(field==='includePrivate'){html+=toggle(field,labels[field],o[field]);continue;}
    const v=field==='ids'?config.calendar.ids.join(', '):o[field];
    html+='<label>'+labels[field]+(secret&&v?' · opgeslagen':'');
    if(field==='entities')html+='<textarea name="entities" rows="3">'+esc(JSON.stringify(v,null,2))+'</textarea>';
    else html+='<input name="'+field+'" autocomplete="off" type="'+(secret?'password':'text')+'" placeholder="'+(secret&&v?'Leeg laten om te behouden':'')+'" value="'+esc(secret?'':v)+'">';
    html+='</label>';
  }
  if(k==='home'&&o.enabled)html+=btn('page:house','Apparaten en entiteiten','soft');
  if(k==='google')html+='<p>Atlas zet geplande challenges in een eigen agenda Atlas Seasons. Verschuif of verwijder je er een in Google, dan neemt Atlas dat over. Met Mijn eigen afspraken aanpassen kun je ook je gewone afspraken vanuit Atlas verzetten. Abonnementen en agenda’s van anderen blijven alleen te bekijken.</p>';
  if(oauth)html+='<p>Bij nieuwe clientgegevens of andere rechten kies je Verbinden. Alleen opslaan behoudt bestaande toestemming.</p>';
  html+='<div class="actions"><button class="primary" value="save">Opslaan</button>'+(oauth?'<button value="connect" class="soft">Verbinden</button>':'<button value="verify" class="soft">Opslaan en testen</button>')+btn('test:'+k,'Test opgeslagen gegevens','ghost')+'</div><p id="result"></p></form>';
  show(names[k]||'Google',html);
}
function input(name,label,value,max){
  return '<label>'+label+'<input type="number" inputmode="numeric" min="0" max="'+max+'" name="'+name+'" value="'+esc(value)+'" placeholder="Onbekend"></label>';
}
function weekNumber(d){
  const t=new Date(d+'T00:00Z');t.setUTCDate(t.getUTCDate()+3-(t.getUTCDay()+6)%7);
  const first=new Date(Date.UTC(t.getUTCFullYear(),0,4));
  return 1+Math.round(((t-first)/86400000-3+(first.getUTCDay()+6)%7)/7);
}
async function action(a){
  const at=a.indexOf(':'),cmd=at<0?a:a.slice(0,at),arg=at<0?undefined:a.slice(at+1),d=state?.daily;
  if(cmd.startsWith('ha-'))return haAction(cmd,arg);
  if(cmd.startsWith('cal-'))return agendaAction(cmd,arg);
  if(handlers[cmd])return handlers[cmd](arg);
  switch(cmd){
    case 'use-sensor':return useSensor(arg);
    case 'health-detail':return healthDetail(arg);
    case 'week-shift':chosen=dayadd(d.day,Number(arg));await load();return;
    case 'close':modal.close();return;
    case 'page':await travel(()=>{inventoryData=null;page=arg;modal.close();render();window.scrollTo(0,0);$('main')?.classList.add('arrive');},arg);if(arg==='home'&&!demo)await load();return;
    case 'tailscale':if(await tailscale())await load();else toast('Dit Tailscale-account heeft geen toegang.');return;
    case 'logout':await api('/ui/logout',{});sessionStorage.removeItem('atlas');localStorage.removeItem(lastKey);localStorage.removeItem(queueKey);localStorage.removeItem('atlas-last-week');page='home';chosen='';login();return;
    case 'date':show('Kies een dag','<form id="date"><label>Datum<input type="date" name="date" required min="2000-01-03" max="2099-12-27" value="'+d.day+'"></label><div class="actions"><button class="primary">Bekijken</button>'+btn('pick:'+state.now,'Vandaag','soft')+'</div></form>');return;
    case 'shift':case 'pick':return goDay(cmd==='shift'?dayadd(d.day,Number(arg)):arg);
    case 'checkin':show('Check-in','<p>'+longDate(d.day)+'. Home Assistant-metingen krijgen vandaag voorrang. Een leeg veld wist je eigen invoer.</p><form id="context">'+
      ['energy','bodyBattery','sleepMinutes','busyMinutes','steps'].map((k,i)=>input(k,['Eigen energie (0–100)','Body Battery (0–100)','Slaap in minuten','Bezette minuten','Stappen'][i],d.overrides?.[k],[100,100,1440,1440,1000000][i])).join('')+'<button class="primary">Check-in opslaan</button></form>');return;
    case 'done':case 'skip':case 'defer':case 'accept':case 'undo':{
      const was=d.current.some(x=>x.routine===arg&&x.action==='done');
      return choice(arg,cmd==='done'&&was?'undo':cmd,$('#reason')?.value||'');
    }
    case 'sync':await api('/v1/sync',{});toast('Synchronisatie gestart');await load();return;
    case 'source':return source(arg);
    case 'test':{
      const el=$('#result');el.textContent='Opgeslagen instellingen testen…';
      const status=await api('/ui/test',{name:arg});
      el.textContent=(arg==='google'?['calendar','gmail']:[arg]).map(k=>{
        const s=status.sources[k],tip=tips[s.error];
        return names[k]+' · '+(!s.enabled?'Uitgeschakeld. Zet Ingeschakeld aan en sla op.':s.error?tip||s.error+'. Controleer de instellingen.':s.success?'Gelukt · '+num(s.rows??0)+(s.rows===1?' gegevensregel':' gegevensregels'):'Nog niet getest');
      }).join(' / ');await load();return;
    }
  }
}
// Een dag kiezen blijft binnen de agenda, anders opent Vandaag op die dag.
async function goDay(d){
  chosen=d===state.now?'':d;modal.close();
  if(page!=='planner')page='home';
  await load();
}
const inGoogle=()=>state.planning?.enabled&&!state.planning.error?' en komt in Google Agenda':'';
async function choice(id,act,reason=''){
  const {level,into,need}=state.game;if(act==='done')hold=Date.now()+1500;
  const body={date:state.daily.day,routine:id,action:act,reason};let r;
  try{r=await api('/v1/checkin',body);}
  catch(e){
    if(!e.offline)throw e;
    localStorage.setItem(queueKey,JSON.stringify([...queued(),body]));
    stale||=state.loaded;applyCheck(state,body);modal.close();render(false);
    toast('Bewaard. Atlas verstuurt het zodra je weer verbinding hebt.');return;
  }
  modal.close();await load();
  if(act==='done')reward(r.xp,routine(id)?.skill??'',{level,into,need},'undo:'+id);
  else toast({undo:'Weer open',accept:'Staat op je planning'+inGoogle(),defer:'Uitgesteld',skip:'Overgeslagen'}[act],['defer','skip'].includes(act)?'undo:'+id:null,'Ongedaan');
}
function error(e){
  const box=modal.open?modal.querySelector('.warning'):!state?root.querySelector('.warning'):null;
  if(box)box.textContent=e.message;else toast(e.message);
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;
  ev.preventDefault();const back=tickNow(b);b.disabled=true;
  try{await action(b.dataset.act);}catch(e){back?.();error(e);}finally{b.disabled=false;}
});
document.addEventListener('submit',async ev=>{
  ev.preventDefault();const f=ev.target,fd=new FormData(f),obj=Object.fromEntries(fd);
  const submit=ev.submitter;if(submit)submit.disabled=true;
  try{
    if(submits[f.id])return await submits[f.id](obj,f,submit);
    if(['haMap','haPolicy'].includes(f.id))return await haSubmit(f.id,fd);
    if(f.id.startsWith('cal-'))return await agendaSubmit(f.id,fd);
    if(f.id==='pair'){sessionStorage.atlas=(await api('/ui/pair',obj)).id;await load();return;}
    if(f.id==='date')return await goDay(obj.date);
    if(f.id==='context')await api('/v1/context',{date:state.daily.day,...Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,v===''?null:Number(v)]))});
    if(f.id==='source'){
      const name=f.dataset.name,values={};
      for(const field of Object.keys(config[name])){
        if(name==='home'&&['entities','history','excluded'].includes(field))continue;
        const v=obj[field];
        if(typeof config[name][field]==='boolean'&&!['token','clientSecret','key'].includes(field))values[field]=fd.has(field);
        else if(field==='entities')values[field]=JSON.parse(v);
        else if(['latitude','longitude'].includes(field)){if(!v.trim())throw Error('Vul de coördinaten in');values[field]=Number(v.replace(',','.'));}
        else if(v!==undefined)values[field]=v.trim();
      }
      if(name==='home'){inventoryData=null;if(page==='house')page='link';}
      const result=await api('/ui/source',{name,values,connect:submit?.value==='connect',calendar:fd.has('calendar'),titles:fd.has('titles'),write:fd.has('write'),edit:fd.has('edit'),gmail:fd.has('gmail'),ids:obj.ids?.split(',').map(s=>s.trim())});
      if(submit?.value==='verify'){
        await source(name);
        await action('test:'+name);
        if(name==='home'&&state.status.sources.home.enabled&&!state.status.sources.home.error)await action('page:house');
        return;
      }
      if(result.url){
        show('Geef toestemming','<p>Open de link. Plak na toestemming de volledige lokale terugkeer-URL hieronder, ook als je browser een verbindingsfout toont.</p><a target="_blank" rel="noopener noreferrer" href="'+esc(result.url)+'">Open de inlogpagina ↗</a><form id="callback"><label>Terugkeer-URL<input name="url" required type="password" autocomplete="off"></label><button class="primary">Koppeling afronden</button></form>');return;
      }
    }
    if(f.id==='callback')await api('/ui/callback',obj);
    if(f.id==='callback'||f.id==='source')clearSchedule();
    modal.close();toast('Opgeslagen');await load();
  }catch(e){error(e instanceof SyntaxError?Error('Controleer de sensoren-JSON.'):e);}
  finally{if(submit)submit.disabled=false;}
});
// Het blad schuift eerst weg en wordt daarna pas leeggemaakt.
modal.addEventListener('close',()=>{setTimeout(()=>{if(!modal.open)modal.replaceChildren();},motion()==='full'?340:0);globe.mount();if(!modal.open)celebrate();});
modal.addEventListener('click',e=>{if(e.target===modal)modal.close();});
// Een melding opent de pagina waar hij over gaat.
const linked=()=>{const to=location.hash.slice(1);return Object.hasOwn(pages,to)&&!['house','agendas'].includes(to)?to:null;};
page=linked()??(['home','week','quest','chart','planner'].includes(pref('start'))?pref('start'):page);
// Een widget of snelkoppeling opent een scherm terwijl Atlas al draait.
addEventListener('hashchange',()=>{const to=linked();history.replaceState(null,'','/');if(to&&state)action('page:'+to);});
const asked=new URLSearchParams(location.search).get('wissel');
if(asked)set('wissel',asked==='1'?'1':'');
if(location.hash||asked)history.replaceState(null,'','/');
// Duurt het laden even, dan draait er een planeet. Die blijft minstens een halve seconde staan, zodat het niet flitst.
let booted=0;
async function boot(){
  const late=setTimeout(()=>{if(state)return;root.innerHTML='<div class="boot planetBoot" role="status" aria-label="Atlas laden">'+globeSlot('bootGlobe')+'<p>Je planeet laden…</p></div>';globe.mount(true);booted=Date.now();},180);
  try{await load();}finally{clearTimeout(late);}
}
let tailDown=false;
(async()=>{if(demo||sessionStorage.atlas||await tailscale()||tailDown&&lastState())await boot();else login();alertsRenew();})().catch(e=>{login();error(e);});
// Seasons gebruikt alleen meldingen.js. Op dit adres kan er nog een service worker van een andere app staan,
// die bij een weggevallen verbinding zijn eigen pagina teruggeeft. Ruim die op.
// De service worker bewaart de app voor gebruik zonder verbinding.
navigator.serviceWorker?.register('/meldingen.js').catch(()=>{});
// Komt de verbinding terug, dan gaat de wachtrij eruit en volgt een verse stand.
addEventListener('online',()=>{if(state&&(stale||queued().length))load().catch(()=>{});});
setInterval(()=>{if(state&&stale&&!document.hidden)load().catch(()=>{});},30000);
navigator.serviceWorker?.getRegistrations().then(async all=>{
  const strange=all.filter(r=>new URL((r.active??r.waiting??r.installing)?.scriptURL??'/',location.origin).pathname!=='/meldingen.js');
  if(!strange.length)return;
  await Promise.all(strange.map(r=>r.unregister()));
  for(const k of await caches.keys())await caches.delete(k);
}).catch(()=>{});
// Meld een weggevallen verbinding één keer, niet bij elke poging.
let lost=false;
const poll=()=>load().then(()=>{lost=false;},e=>{if(!lost||!e.offline)error(e);lost=Boolean(e.offline);});
setInterval(()=>{if(state&&!document.hidden&&!modal.open&&!$('#unlock').open&&!$('#story').open&&['link','home','week'].includes(page))poll();},30000);
// Heeft het vaste scherm lang geslapen, begin dan bij zijn startscherm. Dat wacht op de verbinding en opent Atlas opnieuw.
let awake=Date.now();
setInterval(()=>{
  const slept=Date.now()-awake;awake=Date.now();
  if(slept>1800000&&shared()&&!modal.open)location.replace(nearby+'/start');
},15000);
