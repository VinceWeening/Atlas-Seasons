'use strict';
// Instellingen. Elke keuze werkt meteen, zonder opslaan. Alles hier geldt voor dit apparaat.
const setDefaults={theme:'dark',accent:'ice',size:'m',density:'roomy',stars:'on',hero:'planet',planet:'sharp',motion:'',haptics:'on',sound:'off',rewards:'full',start:'home',refresh:'on'};
const setNow=k=>k==='theme'?themePick():k==='motion'?motion():pref(k)??setDefaults[k];
const accents={ice:['IJsblauw','#83D4FF'],mint:['Mint','#7FE6C0'],violet:['Violet','#B4A2FF'],amber:['Amber','#FFC870'],rose:['Roze','#FF9CC8']};
const setSections=[['look','Weergave','sun'],['planet','Planeet','planet'],['feel','Beweging','spark'],['speed','Snelheid','bolt'],['alerts','Meldingen','heart'],['data','Gegevens','archive']];

// Eén regel: links wat het is en wat het doet, rechts de keuze.
function setRow(k,label,text,options,extra=''){
  return '<div class="setRow"><div class="setText"><b id="l-'+k+'">'+esc(label)+'</b><p>'+esc(text)+'</p></div>'+
    '<div class="pick" role="radiogroup" aria-labelledby="l-'+k+'">'+options.map(([v,html])=>'<label><input type="radio" name="'+k+'" value="'+esc(v)+'" '+(String(setNow(k))===String(v)?'checked':'')+'><span>'+html+'</span></label>').join('')+'</div>'+extra+'</div>';
}
const setSection=(id,title,sub,body)=>'<section class="panel setGroup" id="set-'+id+'" aria-labelledby="h-'+id+'"><h3 id="h-'+id+'">'+title+'<small>'+sub+'</small></h3>'+body+'</section>';
const swatch=c=>'<i class="swatch" style="--sw:'+c+'"></i>';

function prefsPage(){
  const nav='<nav class="setNav" aria-label="Onderdelen">'+setSections.map(([id,t,k])=>btn('set-go:'+id,icon(k)+'<span>'+t+'</span>','')).join('')+'</nav>';
  const look=setSection('look','Weergave','Hoe Atlas eruitziet',
    '<label class="setName">Weergavenaam<input name="name" maxlength="28" required autocomplete="nickname" value="'+esc(display())+'"></label>'+
    setRow('theme','Thema','Automatisch volgt de instelling van je toestel.',[['dark','<i class="themeDot dark"></i>Donker'],['light','<i class="themeDot light"></i>Licht'],['auto','<i class="themeDot auto"></i>Automatisch']])+
    setRow('accent','Accentkleur','Voor knoppen, je XP-balk en wat nu belangrijk is.',Object.entries(accents).map(([v,[n,c]])=>[v,swatch(c)+n]))+
    setRow('size','Tekstgrootte','Alles schaalt mee, ook knoppen en tikvlakken.',[['s','<span class="aa s">Aa</span>Klein'],['m','<span class="aa m">Aa</span>Normaal'],['l','<span class="aa l">Aa</span>Groot'],['xl','<span class="aa xl">Aa</span>Extra groot']])+
    setRow('density','Dichtheid','Compact laat meer zien zonder te scrollen.',[['roomy','Ruim'],['compact','Compact']])+
    setRow('stars','Sterrenhemel','Elke voltooide challenge is een ster achter je planeet.',[['on','Aan'],['off','Uit']]));
  const planet=setSection('planet','Planeet','Mooi of zuinig',
    setRow('hero','Kop van Vandaag','Compact toont alleen je level en XP. Dan zie je je dag sneller.',[['planet','Planeet met manen'],['compact','Compact']])+
    setRow('planet','Beeldkwaliteit','Zuinig tekent minder scherp en draait niet vanzelf. Dat spaart batterij.',[['sharp','Scherp'],['balanced','Gebalanceerd'],['saver','Zuinig']])+
    '<p class="setNote">'+(globe.ready?'Je toestel tekent de planeet met de videokaart.':'Je toestel kan de planeet niet tekenen. Atlas toont een eenvoudige versie.')+'</p>');
  const feel=setSection('feel','Beweging en gevoel','Animaties, trillen en geluid',
    setRow('motion','Beweging','Rustig houdt overgangen kort. Uit zet alle animaties stil.',[['full','Volledig'],['calm','Rustig'],['still','Uit']])+
    setRow('rewards','Beloningen','Groot toont een eigen scherm bij een nieuw level of achievement. Als melding houdt je tempo hoog.',[['full','Groot scherm'],['quiet','Als melding']],(demo||state.game.latest.length?'<div class="setMore">'+btn('replay','Voorbeeld bekijken','ghost')+'</div>':''))+
    setRow('haptics','Trillen','Een tikje bij afvinken en bij een nieuw level, op toestellen die dat kunnen.',[['on','Aan'],['off','Uit']])+
    setRow('sound','Geluid','Zachte tonen, standaard uit.',[['off','Uit'],['on','Aan']],'<div class="setMore">'+btn('sound-test',icon('play')+'Proberen','ghost')+'</div>'));
  const speed=setSection('speed','Snelheid','Sneller waar je moet zijn',
    setRow('start','Openen op','Het scherm dat je ziet als je Atlas opent.',[['home','Vandaag'],['planner','Agenda'],['week','Weekplan'],['quest','Challenges'],['chart','Statistieken']])+
    setRow('refresh','Verversen bij terugkomen','Na een halve minuut weg haalt Atlas meteen je laatste stand op.',[['on','Aan'],['off','Uit']]));
  const data=setSection('data','Gegevens','Back-ups en dit apparaat',
    '<div id="backups">'+(demo?'<p>De demo bewaart niets.</p>':'<p>Back-ups ophalen…</p>')+'</div>'+
    '<div class="actions gap">'+btn('set-reset','Weergave terugzetten','soft')+btn('set-reload','Atlas vernieuwen','ghost')+'</div>'+
    (demo?'':'<div class="setAccount"><span>Atlas '+esc(state.daily.version)+'</span><span class="actions">'+btn('page:link','Koppelingen','soft')+btn('logout','Afmelden','ghost')+'</span></div>'));
  return '<div class="settings2">'+nav+'<div class="setMain"><form id="prefs" class="setBody" novalidate>'+look+planet+feel+speed+'</form><div class="setBody">'+
    alertsPanel().replace('<section class="panel narrow">','<section class="panel setGroup" id="set-alerts">')+ledPanel().replace('panel narrow','panel setGroup')+data+'</div></div><p class="setSaved" role="status" aria-live="polite"></p></div>';
}

// Toepassen zonder te herladen. Alleen wat de pagina zelf verandert, tekent opnieuw.
function setApply(k,v){
  set(k,v);
  if(k==='theme')applyTheme();
  else if(k==='motion')applyMotion();
  else if(k in looks)applyLook();
  if(k==='planet')globe.mount();
  if(k==='sound'&&v==='on')sound('tick');
  if(k==='haptics'&&v==='on')buzz('tick');
  const s=$('.setSaved');if(s){s.textContent='Bewaard';s.classList.add('on');clearTimeout(setApply.t);setApply.t=setTimeout(()=>s.classList.remove('on'),1400);}
}
document.addEventListener('change',e=>{
  const f=e.target.closest('#prefs');if(!f)return;
  const {name,value}=e.target;
  if(name==='name'){const v=value.trim();if(!v){e.target.value=display();return;}return setApply('name',v);}
  if(name in setDefaults)setApply(name,value);
});
// Enter in het naamveld bewaart en sluit het toetsenbord, in plaats van een formulier te versturen.
submits.prefs=(b,f)=>{f.querySelector('[name=name]')?.blur();};

Object.assign(handlers,{
  'set-go'(id){const el=$('#set-'+id);if(!el)return;el.scrollIntoView({behavior:lively()?'smooth':'auto',block:'start'});},
  'sound-test'(){const was=pref('sound');set('sound','on');sound('level');set('sound',was??'off');},
  'set-reset'(){
    for(const k of ['theme','accent','size','density','stars','hero','planet','motion','haptics','sound','rewards'])localStorage.removeItem('atlas-'+k);
    applyTheme();applyLook();applyMotion();render(false);toast('Weergave staat weer op de standaard');
  },
  'set-reload'(){location.reload();},
});

// Zijbalk in- en uitschuiven, voor de volle breedte. Alleen op tablet en pc; de telefoon houdt zijn tabbalk.
function sideToggle(){
  const closed=document.documentElement.dataset.side!=='closed';
  set('side',closed?'closed':'open');applyLook();
  requestAnimationFrame(()=>(closed?$('.sideOpen'):$('.sideToggle'))?.focus({preventScroll:true}));
  // Grafieken en de planeet meten hun breedte opnieuw.
  setTimeout(()=>dispatchEvent(new Event('resize')),lively()?300:0);
}
handlers['side-toggle']=sideToggle;
document.addEventListener('keydown',e=>{if(e.key==='\\'&&(e.ctrlKey||e.metaKey)&&!e.altKey){e.preventDefault();sideToggle();}});
