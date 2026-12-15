'use strict';
const mode=document.documentElement.dataset.mode;
const demo=mode==='demo';
const localMode=mode==='local';
const tail=!demo&&!localMode&&location.hostname.endsWith('.ts.net');
const $=s=>document.querySelector(s), root=$('#app'), modal=$('#modal');
const paths={
 home:'M3 10 12 3 21 10V20H15V14H9V20H3Z',quest:'M5 22V3M5 4Q9 1 13 4T21 4V14Q17 17 13 14T5 14',
 chart:'M4 20V12M12 20V4M20 20V8',user:'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 link:'M10 14a5 5 0 0 1 0-7l3-3a5 5 0 1 1 7 7l-2 2M14 10a5 5 0 0 1 0 7l-3 3a5 5 0 0 1-7-7l2-2',
 gear:'M4 7H20M4 17H20M9 4V10M15 14V20',left:'M15 6 9 12 15 18',right:'M9 6 15 12 9 18',down:'M6 9 12 15 18 9',up:'M6 15 12 9 18 15',
 check:'M5 12 10 17 20 6',plus:'M4 12H20M12 4V20',close:'M6 6 18 18M6 18 18 6',
 bolt:'M13 2 4 14H11L10 22 20 9H13Z',moon:'M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14Z',
 calendar:'M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21',steps:'M5 13Q1 3 7 2T11 13ZM6 16H11V19H7ZM14 16Q12 6 17 6T20 16ZM14 19H19L18 22H14Z',
 gym:'M4 6V18M8 4V20M16 4V20M20 6V18M1 12H4M8 12H16M20 12H23',
 build:'M7 6 1 12 7 18M17 6 23 12 17 18M14 3 10 21',
 learn:'M3 4Q8 3 12 6 17 3 21 4V19Q16 18 12 21 7 18 3 19ZM12 6V21',
 spark:'M10 3Q10 12 2 13 10 13 10 22 11 13 19 13 10 12 10 3M19 1V7M16 4H22',
 sync:'M4 10A8 8 0 0 1 18 6L21 9M21 4V9H16M20 14A8 8 0 0 1 6 18L3 15M3 20V15H8',
 logout:'M9 3H4V21H9M9 12H22M17 7 22 12 17 17',
 star:'M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z'
};
const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[k]||paths.star)+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=n=>n==null?'—':Number(n).toLocaleString('nl-NL',{maximumFractionDigits:1});
const date=(d,opts)=>new Date(d+'T12:00Z').toLocaleDateString('nl-NL',{timeZone:'Europe/Amsterdam',...opts});
const dayadd=(d,i)=>new Date(Date.parse(d)+86400000*i).toISOString().slice(0,10);
const btn=(a,t,cl='',label='')=>'<button class="'+cl+'" data-act="'+esc(a)+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':'')+'>'+t+'</button>';
const small=(a,k,l)=>btn(a,icon(k),'small',l);
const meter=(v,m)=>'<div class="meter"><i style="width:'+Math.min(100,m?100*v/m:0)+'%"></i></div>';
const metricLabel={steps:'Stappen',bodyBattery:'Body Battery',sleepMinutes:'Slaap (min)',busyMinutes:'Gepland (min)',freeGiB:'Vrij (GiB)',totalGiB:'Opslag (GiB)',volumeKg:'Volume (kg)',trainingSeconds:'Trainingsduur (s)',workouts:'Trainingen',plays:'Nummers',received:'Ontvangen',sent:'Verstuurd',maxTempC:'Maximum (°C)',rainMm:'Neerslag (mm)',libraryImages:'Foto’s',libraryVideos:'Video’s',playedMovies:'Films',playedEpisodes:'Afleveringen',energy:'Energie'};
paths.planner=paths.calendar;
const tabs={home:'Vandaag',...(!demo?{planner:'Agenda'}:{}),quest:'Challenges',chart:'Statistieken',user:'Profiel',link:'Koppelingen',gear:'Instellingen'};
const names={system:mode==='zima'?'ZimaOS':'Lokale opslag',calendar:'Google Agenda',gmail:'Gmail',strava:'Strava',hevy:'Hevy',spotify:'Spotify',github:'GitHub',home:'Home Assistant',immich:'Immich',jellyfin:'Jellyfin',weather:'Weer',apple:'Apple Health',manual:'Eigen import',phone:'Telefoon'};
const pref=k=>localStorage.getItem('atlas-'+k);
const set=(k,v)=>localStorage.setItem('atlas-'+k,v);
let page='home',state,chosen='',config,search='',timer,serial=0;
const display=()=>pref('name')||'Speler';
const card=()=>pref('card')||'open';
function toast(msg){
  clearTimeout(timer);$('#toast').textContent=msg;$('#toast').className='show';
  timer=setTimeout(()=>$('#toast').className='',4000);
}
// Via het Tailscale-adres herkent de server je account. Lukt dat niet, dan volgt het codescherm.
async function tailscale(){
  if(!tail)return false;
  try{
    const res=await fetch('/ui/tailscale',{method:'POST',headers:{'content-type':'application/json'},body:'{}',redirect:'error'});
    if(!res.ok)return false;
    sessionStorage.atlas=(await res.json()).id;return true;
  }catch{return false;}
}
async function api(path,body,retry=true){
  const res=await fetch(path,{headers:{authorization:'Bearer '+(demo?'demo':sessionStorage.atlas||''),'content-type':'application/json'},
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'error'});
  const data=await res.json();
  if(!res.ok){
    if(res.status===401){
      sessionStorage.removeItem('atlas');
      if(retry&&path!=='/ui/pair'&&await tailscale())return api(path,body,false);
      login();
    }
    throw Error(data.error||'Kon de aanvraag niet verwerken');
  }
  return data;
}
function login(){
  page='home';inventoryData=null;clearSchedule();modal.close();state=null;config=null;
  const helpText=localMode?'De code staat in het terminalvenster op deze pc. Druk daar op Enter voor een nieuwe code.':mode==='zima'?'Voer op de ZimaOS-host uit <code>sudo docker exec atlas-seasons node pair.js</code>':'Open een tweede terminal in dezelfde projectmap met dezelfde DATA_DIR en voer <code>node pair.js</code> uit.';
  root.innerHTML='<main class="login"><div class="signin">'+art+'<div class="brand">'+logo+'Atlas <em>Seasons</em></div><form id="pair"><h1>'+(localMode?'Atlas op deze pc':'Welkom terug')+'</h1><p>'+(localMode?'Gebruik de code uit het lokale Atlas-venster op je pc.':'Voer je eenmalige code in om dit apparaat te koppelen.')+' De code is 10 minuten geldig.</p><label>Verbindingscode<input required autofocus name="code" type="password" autocomplete="one-time-code"></label><button class="primary">Open Atlas '+icon('right')+'</button><details><summary>Hoe kom ik aan een code?</summary><p>'+helpText+'</p></details>'+(tail?'<button type="button" class="soft" data-act="tailscale">Open met Tailscale</button>':'')+'</form></div></main>';
}
async function load(){
  const req=++serial;
  const data=await api('/ui/overview'+(chosen?'?date='+chosen:''));
  if(req!==serial)return;
  state=data;render();
}
function render(){
  const {daily:d,year:y,status}=state;
  const errors=Object.values(status.sources).filter(x=>x.enabled&&x.error).length;
  const nav=Object.keys(tabs).map(k=>btn('page:'+k,icon(k)+'<span>'+tabs[k]+'</span>'+(k==='link'&&errors?'<b>'+errors+'</b>':''),'nav '+(page===k?'selected':''),tabs[k])).join('');
  const stamp=date(d.day,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  root.innerHTML='<aside><div class="brand">'+logo+'Atlas <em>Seasons</em></div><div class="season"><i></i>SEIZOEN '+y.year+'</div><nav>'+nav+'</nav><div class="asideend">'+btn('page:user','<div class="avatar">'+esc(display().slice(0,1).toUpperCase())+'</div><div>'+esc(display())+'<sub>Level '+y.level+'</sub></div>','account')+(demo?'':small('logout','logout','Afmelden'))+'</div></aside>'+
  '<main>'+(demo?'<div class="notice">Demo · Fictieve gegevens · Wijzigingen in je dag verdwijnen bij herstart</div>':localMode?'<div class="notice">Lokaal · Gegevens op deze pc</div>':mode==='zima'?'<div class="notice">ZimaOS · Atlas '+esc(d.version)+'</div>':'')+'<header><div><div class="kicker">'+stamp+'</div><h1>'+({house:'Home Assistant',agendas:'Agenda’s'}[page]||tabs[page])+'</h1></div><div class="actions">'+
  (['home','quest','chart'].includes(page)?'<div class="calendar">'+small('shift:-1','left','Vorige dag')+btn('date',icon('calendar')+(d.day===state.now?'Vandaag':date(d.day,{day:'numeric',month:'short'})))+small('shift:1','right','Volgende dag')+'</div>':'')+
  (page==='home'?btn('checkin',icon('plus')+'<span>Check-in</span>','primary','Check-in'):page==='link'&&!demo?btn('sync',icon('sync')+'<span>Vernieuwen</span>','primary','Vernieuwen'):'')+'</div></header>'+
  ({home:homePage,chart:stats,quest:quests,user:profile,gear:prefs,link:connections,house:housePage,agendas:agendaPage,planner:plannerPage}[page])()+'</main>';
  if(page==='house')inventoryLoad();
  if(page==='agendas')agendaLoad();
  if(page==='planner')plannerLoad();
  if(page==='home'&&!demo)agendaPreview();
}
function hero(force=false){
  const y=state.year;
  if(!force&&card()==='hide')return '';
  const compact=!force&&card()==='compact';
  return '<section class="hero '+(compact?'compact':'')+'">'+art+'<div class="shade"></div><div class="player">'+medal+'<div><div class="eyebrow">SEIZOEN '+y.year+'<span>✦</span> LEVEL '+y.level+'</div><h2>'+esc(display())+'</h2><div class="xprow">'+meter(y.xp%500,500)+'<span>'+num(y.xp%500)+' / 500 XP</span></div></div></div>'+(force?'':small('fold',compact?'down':'up',compact?'Uitklappen':'Inklappen'))+'</section>';
}
function homePage(){
  const {daily:d,year:y}=state,c=d.context;
  const metrics=[['bolt','Body Battery',c.bodyBattery,'%'],['moon','Slaap',c.sleepMinutes,''],['steps','Stappen',c.steps,''],['calendar','Gepland',c.busyMinutes,'min']];
  const m=metrics.map(([k,label,value,unit],i)=>liveTile(d,k,label,value,unit,i)).join('');
  let hint=d.lighter?'Rustig aan vandaag. Je energie of slaap geeft aanleiding om alleen een lichte taak voor te stellen.':
    d.week.knownDays===0?'Koppel je agenda om je weekdoelen af te stemmen op je vrije tijd.':
    'Je agenda bevat '+num(d.week.busyMinutes/60)+' uur aan afspraken deze week. '+(d.week.mode==='busy'?'Je weekdoelen zijn verlaagd.':d.week.mode==='quiet'?'Je weekdoelen staan op de ruime stand.':'Je weekdoelen staan op de normale stand.');
  if(!d.lighter&&!d.suggestions.length&&!d.accepted.length)hint='Je hebt geen open suggesties voor deze dag. Neem gerust tijd voor jezelf.';
  return hero()+'<section class="hint">'+icon('spark')+'<div><b>Atlas</b> '+hint+'</div>'+small('explain','right','Waarom dit advies?')+'</section><div class="metrics">'+m+'</div>'+(demo?'':'<div id="agendaPreview"></div>')+'<div class="grid"><div>'+tasks()+weekStrip()+'</div><div>'+goals()+sourcesMini()+'</div></div>';
}
function tasks(){
  const d=state.daily,rs=d.week.routines;
  const done=d.current.filter(x=>x.action==='done').length;
  return '<section class="panel"><h3>Dagchallenges <span class="pill">'+done+' / '+rs.length+'</span></h3>'+
  rs.map((r,i)=>{
    const a=d.current.find(x=>x.routine===r.id)?.action,ok=a==='done';
    const note=({done:'Voltooid',skip:'Overgeslagen',defer:'Uitgesteld',accept:'Gepland'})[a]||(d.suggestions.includes(r.id)?'Aanbevolen':'Optioneel');
    return '<div class="row '+(ok?'done':'')+'">'+btn('task:'+r.id,'<i class="tile tint'+(i+1)%4+'">'+icon(r.id)+'</i><div><b>'+esc(r.label)+'</b><sub>'+esc(r.skill)+' · '+note+'</sub></div>','grow')+'<span class="xp">+'+r.xp+' XP</span>'+btn('done:'+r.id,ok?icon('check'):'','circle',(ok?'Heropen ':'Voltooi ')+r.label)+'</div>';
  }).join('')+'</section>';
}
function goals(){
  const w=state.daily.week;
  return '<section class="panel"><h3>Weekdoelen <span class="pill">'+({busy:'Druk',normal:'Normaal',quiet:'Rustig'})[w.mode]+'</span></h3>'+
  w.routines.map((r,i)=>'<div class="goal tint'+(i+1)%4+'"><div>'+esc(r.skill)+'<b>'+r.count+' / '+r.target+'</b></div>'+meter(r.count,r.target)+'</div>').join('')+'</section>';
}
function weekStrip(){
  return '<section class="panel"><h3>Deze week <small>voltooid per dag</small></h3><div class="week">'+state.days.map(x=>btn('pick:'+x.date,date(x.date,{weekday:'short'})+'<b>'+x.date.slice(8)+'</b><i>'+x.done+'</i>',x.date===state.daily.day?'today':'')).join('')+'</div></section>';
}
function sourcesMini(){
  const sources=Object.values(state.status.sources).filter(s=>s.enabled);
  const errors=sources.filter(x=>x.error).length;
  return btn('page:link',icon('link')+'<div><b>Koppelingen</b><sub>'+sources.length+' actief · '+errors+' met fout</sub></div>'+icon('right'),'panel mini');
}
function quests(){
  return '<div class="grid"><div>'+tasks()+weekStrip()+'</div><div>'+goals()+'<section class="panel"><h3>Keuzes in 8 weken</h3>'+state.daily.insights.map(i=>line(state.daily.week.routines.find(r=>r.id===i.id)?.label,i.done+' van '+i.samples+' gedaan')).join('')+'</section></div></div>';
}
const line=(name,value)=>'<div class="line"><span>'+esc(name)+'</span><b>'+esc(value)+'</b></div>';
let trend='steps';
const measures={steps:'Stappen',sleepMinutes:'Slaap',bodyBattery:'Body Battery',busy:'Agenda'};
function weekChart(){
  const days=state.days,known=days.map(x=>x[trend]).filter(Number.isFinite);
  const ceiling=trend==='bodyBattery'?100:Math.max(1,...known);
  const format=v=>v==null?'—':trend==='busy'||trend==='sleepMinutes'?Math.floor(v/60)+'u'+String(v%60).padStart(2,'0'):num(v)+(trend==='bodyBattery'?'%':'');
  const avg=known.length?Math.round(known.reduce((a,b)=>a+b)/known.length):null;
  const tabs=Object.entries(measures).map(([k,label])=>btn('trend:'+k,label,k===trend?'primary':'soft')).join('');
  const bars=days.map(x=>{
    const v=x[trend],label=date(x.date,{weekday:'short',day:'numeric'});
    return btn('pick:'+x.date,'<span>'+format(v)+'</span><i><b style="height:'+(v==null?0:100*v/ceiling)+'%"></b></i>'+label,x.date===state.daily.day?'today':'',label+' · '+format(v));
  }).join('');
  return '<section class="panel trends"><h3>Weekoverzicht</h3><div class="switches">'+tabs+'</div><p>'+(known.length?'Gemiddeld '+format(avg)+' · '+known.length+' van 7 dagen gemeten':'Geen metingen voor deze week')+'</p><div class="week bars">'+bars+'</div></section>';
}
function stats(){
  const y=state.year;
  return '<section class="panel"><h3>Wrapped '+y.year+'</h3><div class="numbers">'+[['Seizoens-XP',y.xp],['Actieve dagen',y.activeDays],['Voltooid',y.completed],['Langste reeks',y.longestActiveRun.days]].map(([k,v])=>'<div>'+num(v)+'<sub>'+k+'</sub></div>').join('')+'</div></section>'+weekChart()+'<div class="columns">'+Object.entries(y.collected).map(([k,obj])=>'<section class="panel"><h3>'+esc(names[k]||k)+'</h3>'+Object.entries(obj).map(([field,x])=>line(metricLabel[field]||field.replace(/([A-Z])/g,' $1'),x.total!=null?num(x.total):'Gem. '+num(x.mean))).join('')+'</section>').join('')+'</div>';
}
function profile(){
  const y=state.year;
  return hero(true)+'<div class="grid"><section class="panel"><h3>Achievements</h3>'+[1,10,50,100].map(n=>'<div class="row"><i class="tile '+(y.completed>=n?'tint0':'')+'">'+icon('star')+'</i><b>'+n+' '+(n===1?'challenge':'challenges')+'</b><span class="xp">'+(y.completed>=n?'Behaald':y.completed+' / '+n)+'</span></div>').join('')+'</section><section class="panel"><h3>Profiel</h3>'+line('Lifetime level',y.lifetimeLevel)+line('Lifetime XP',y.lifetimeXP)+line('Seizoens-XP',y.xp)+btn('page:gear','Profiel aanpassen','soft')+'</section></div>';
}
function prefs(){
  return '<form class="panel narrow" id="prefs"><h3>Persoonlijke weergave</h3><p>Deze voorkeuren gelden voor dit apparaat.</p><label>Weergavenaam<input name="name" maxlength="28" required value="'+esc(display())+'"></label><label>Spelerskaart op Vandaag<select name="card">'+Object.entries({open:'Uitgeklapt',compact:'Ingeklapt',hide:'Alleen op profiel'}).map(([v,n])=>'<option value="'+v+'" '+(v===card()?'selected':'')+'>'+n+'</option>').join('')+'</select></label><button class="primary">Opslaan</button></form><section class="panel narrow"><h3>Account</h3>'+btn('page:link','API-sleutels en koppelingen','soft')+(demo?'':btn('logout','Afmelden','soft'))+'</section>';
}
const fields={
 google:'clientId clientSecret ids',strava:'clientId clientSecret includePrivate',spotify:'clientId',hevy:'key',github:'user token',
 home:'url token',jellyfin:'url key userId',immich:'url key',weather:'latitude longitude',system:'',apple:'source',manual:''
};
const labels={user:'Gebruikersnaam',token:'Toegangstoken',userId:'Gebruikers-ID',url:'Serveradres incl. poort',key:'API-sleutel',source:'Bronnaam (optioneel)',ids:'Agenda-ID’s, gescheiden door komma’s',clientId:'Client-ID',clientSecret:'Client secret',includePrivate:'Privéactiviteiten opnemen',latitude:'Breedtegraad',longitude:'Lengtegraad',entities:'Sensoren als JSON'};
const links={google:'https://console.cloud.google.com/auth/clients',hevy:'https://developers.hevy.com/api-key',spotify:'https://developer.spotify.com/dashboard',strava:'https://www.strava.com/settings/api',github:'https://github.com/settings/personal-access-tokens/new',apple:'https://support.apple.com/nl-nl/guide/iphone/iph5ede58c3d/ios'};
const help={google:'Gebruik een desktopclient. Atlas bewaart bezette minuten en aantallen e-mails.',home:'Gebruik het basisadres zonder /api en je token. Atlas ontdekt de entiteiten automatisch. Historie zet je per categorie aan.',hevy:'Voer de API-sleutel van je Hevy Pro-account in.',spotify:'Gebruik als redirect URI http://127.0.0.1:53682/callback',strava:'Gebruik callbackdomein 127.0.0.1.',manual:'Plaats dagtotalen als data/daily.json op de server.',system:'Meet vrije en totale schijfruimte op het datavolume.',apple:'Plaats de uitgepakte export als data/export.xml op de server. Deze import werkt niet automatisch vanaf je iPhone.',github:'Voor openbare activiteit volstaat een gebruikersnaam.',immich:'Gebruik het serveradres zonder /api en een sleutel met statistiekrechten.',jellyfin:'Kopieer de gebruikers-ID uit de gebruikerspagina van Jellyfin.',weather:'Gebruik de coördinaten van je stad. Open-Meteo ontvangt deze locatie.'};
function connections(){
  const s=state.status.sources;
  const shortcuts=demo?'':'<div class="switches modulebar">'+btn('page:agendas',icon('calendar')+' Agenda’s en abonnementen','primary')+btn(s.home?.enabled?'page:house':'source:home',icon('home')+' Home Assistant','soft')+'</div>';
  return shortcuts+'<p>'+(demo?'Voorbeeldbronnen. Start Atlas-lokaal.cmd om echte accounts te koppelen.':localMode?'Koppelingen en sleutels worden op deze pc opgeslagen. Ze worden niet naar ZimaOS gekopieerd.':'Beheer je gegevensbronnen. Sleutels blijven op deze server.')+'</p><div class="columns">'+Object.entries(s).map(([k,v])=>{
    const status=demo?'Voorbeeld':!v.enabled?'Uit':v.error?'Controle nodig':v.success?'Verbonden':'In afwachting';
    const detail=demo?'Geen verbinding met je account':v.enabled?(v.error|| (v.success?'Laatste sync · '+new Date(v.success).toLocaleString('nl-NL',{dateStyle:'short',timeStyle:'short'}):'Nog niet opgehaald')):'Instellen';
    return btn('source:'+k,'<div class="tile tint'+Object.keys(s).indexOf(k)%4+'">'+esc(names[k]?.slice(0,1))+'</div><div><b>'+esc(names[k]||k)+'</b><sub>'+esc(detail)+'</sub></div><span class="tag '+(!v.enabled?'':v.error?'error':v.success?'good':'')+'">'+status+'</span>'+icon('right'),'panel source');
  }).join('')+'</div>';
}
function show(title,html){
  modal.innerHTML='<header><h2>'+esc(title)+'</h2>'+small('close','close','Sluiten')+'</header>'+html+'<p class="warning" role="alert"></p>';
  if(!modal.open)modal.showModal();
}
const toggle=(field,label,yes)=>'<label class="toggle">'+esc(label)+'<input type="checkbox" name="'+field+'" '+(yes?'checked':'')+'></label>';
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
  html+='<form id="source" data-name="'+k+'">'+(k==='google'?toggle('calendar','Agenda',config.calendar.enabled)+toggle('titles','Afspraaktitels lezen (opnieuw verbinden)',config.calendar.titles)+toggle('gmail','Gmail',config.gmail.enabled):toggle('enabled','Ingeschakeld',o.enabled||(k==='home'&&!o.token)));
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
  if(oauth)html+='<p>Bij nieuwe clientgegevens of andere rechten kies je Verbinden. Alleen opslaan behoudt bestaande toestemming.</p>';
  html+='<div class="actions"><button class="primary" value="save">Opslaan</button>'+(oauth?'<button value="connect" class="soft">Verbinden</button>':'<button value="verify" class="soft">Opslaan en testen</button>')+btn('test:'+k,'Test opgeslagen gegevens','soft')+'</div><p id="result"></p></form>';
  show(names[k]||'Google',html);
}
function input(name,label,value,max){
  return '<label>'+label+'<input type="number" min="0" max="'+max+'" name="'+name+'" value="'+esc(value)+'" placeholder="Onbekend"></label>';
}
async function action(a){
  const [cmd,arg]=a.split(':'),d=state?.daily;
  if(cmd.startsWith('ha-'))return haAction(cmd,arg);
  if(cmd.startsWith('cal-'))return agendaAction(cmd,arg);
  switch(cmd){
    case 'use-sensor':return useSensor(arg);
    case 'health-detail':return healthDetail(arg);
    case 'week-shift':chosen=dayadd(d.day,Number(arg));await load();return;
    case 'planner-day':plannerDay(arg);return;
    case 'trend':trend=arg;render();return;
    case 'close':modal.close();return;
    case 'page':inventoryData=null;page=arg;modal.close();render();window.scrollTo(0,0);if(arg==='home'&&!demo)await load();return;
    case 'tailscale':if(await tailscale())await load();else toast('Dit Tailscale-account heeft geen toegang.');return;
    case 'logout':await api('/ui/logout',{});sessionStorage.removeItem('atlas');page='home';chosen='';login();return;
    case 'fold':set('card',card()==='open'?'compact':'open');render();return;
    case 'date':show('Kies een dag','<form id="date"><input type="date" name="date" required min="2000-01-03" max="2099-12-27" value="'+d.day+'"><button class="primary">Bekijken</button> '+btn('pick:'+state.now,'Vandaag','soft')+'</form>');return;
    case 'shift':case 'pick':chosen=cmd==='shift'?dayadd(d.day,Number(arg)):arg;modal.close();await load();return;
    case 'explain':show('Waar komt dit advies vandaan?','<p>Atlas heeft voor '+d.week.knownDays+' van de 7 dagen agendagegevens. De drukte bepaalt je weekdoelen. Je eigen energie heeft voorrang op Body Battery en slaap.</p><p>Dit advies gebruikt regels en eerdere keuzes. Bij lage energie krijg je hooguit één lichte suggestie.</p>');return;
    case 'checkin':show('Check-in · '+date(d.day,{day:'numeric',month:'short'}),'<p>Home Assistant-metingen krijgen vandaag voorrang. Een leeg veld wist je handmatige invoer.</p><form id="context">'+
      ['energy','bodyBattery','sleepMinutes','busyMinutes','steps'].map((k,i)=>input(k,['Eigen energie (0–100)','Body Battery (0–100)','Slaap in minuten','Bezette minuten','Stappen'][i],d.overrides?.[k],[100,100,1440,1440,1000000][i])).join('')+'<button class="primary">Check-in opslaan</button></form>');return;
    case 'task':{
      const r=d.week.routines.find(x=>x.id===arg),done=d.current.some(x=>x.routine===arg&&x.action==='done');
      show(r.label,'<p>'+esc(r.skill)+' · '+r.xp+' XP · '+r.remaining+' te gaan deze week</p>'+btn('done:'+arg,done?'Heropen challenge':'Voltooid','primary')+(done?'':'<label>Toelichting (optioneel)<input id="reason" maxlength="300"></label><div class="actions">'+['accept','defer','skip','undo'].map((k,i)=>btn(k+':'+arg,['Accepteren','Uitstellen','Overslaan','Keuze wissen'][i],'soft')).join('')+'</div>'));return;
    }
    case 'done':case 'skip':case 'defer':case 'accept':case 'undo':{
      const act=cmd==='done'&&d.current.some(x=>x.routine===arg&&x.action==='done')?'undo':cmd;
      const r=await api('/v1/checkin',{date:d.day,routine:arg,action:act,reason:$('#reason')?.value||''});
      modal.close();await load();toast(r.xp?'Voltooid · +'+r.xp+' XP':'Keuze opgeslagen');return;
    }
    case 'sync':await api('/v1/sync',{});toast('Synchronisatie gestart');await load();return;
    case 'source':return source(arg);
    case 'test':{
      const el=$('#result');el.textContent='Opgeslagen instellingen testen…';
      const status=await api('/ui/test',{name:arg});
      el.textContent=(arg==='google'?['calendar','gmail']:[arg]).map(k=>{
        const s=status.sources[k];const tip={'HTTP 401':'Controleer je sleutel of token.','HTTP 403':'Controleer de toegangsrechten.','HTTP 429':'Wacht met opnieuw testen.','home_mapping':'Controleer de sensor-ID’s en waarden.','network_or_storage':'Controleer het adres en de bereikbaarheid vanaf deze machine.','consent':'Kies Verbinden en geef opnieuw toestemming.'}[s.error];
        return names[k]+' · '+(!s.enabled?'Uitgeschakeld. Zet Ingeschakeld aan en sla op.':s.error?s.error+' '+(tip||'Controleer de instellingen.'):s.success?'Gelukt · '+num(s.rows??0)+(s.rows===1?' gegevensregel':' gegevensregels'):'Nog niet getest');
      }).join(' / ');await load();return;
    }
  }
}
function error(e){
  if(modal.open)$('#modal .warning').textContent=e.message;
  else toast(e.message);
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;
  ev.preventDefault();b.disabled=true;
  try{await action(b.dataset.act);}catch(e){error(e);}finally{b.disabled=false;}
});
document.addEventListener('submit',async ev=>{
  ev.preventDefault();const f=ev.target,fd=new FormData(f),obj=Object.fromEntries(fd);
  const submit=ev.submitter;if(submit)submit.disabled=true;
  try{
    if(['haMap','haPolicy'].includes(f.id))return await haSubmit(f.id,fd);
    if(f.id.startsWith('cal-'))return await agendaSubmit(f.id,fd);
    if(f.id==='pair'){sessionStorage.atlas=(await api('/ui/pair',obj)).id;await load();return;}
    if(f.id==='prefs'){set('name',obj.name.trim());set('card',obj.card);render();toast('Opgeslagen');return;}
    if(f.id==='date'){chosen=obj.date;modal.close();await load();return;}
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
      const result=await api('/ui/source',{name,values,connect:submit?.value==='connect',calendar:fd.has('calendar'),titles:fd.has('titles'),gmail:fd.has('gmail'),ids:obj.ids?.split(',').map(s=>s.trim())});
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
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren();});
(async()=>{if(demo||sessionStorage.atlas||await tailscale())await load();else login();})().catch(e=>{login();error(e);});
setInterval(()=>{if(state&&!document.hidden&&!modal.open&&(page==='link'||page==='home'))load().catch(error);},30000);
