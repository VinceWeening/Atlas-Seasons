'use strict';

// Vertelt of je geplande challenges ook in Google Agenda komen, en wat je anders kunt doen.
function planningState(p){
  if(!p)return '';
  if(!p.enabled)return btn('planning-on',icon('calendar')+'Ook in Google Agenda zetten','ghost');
  if(p.error==='consent')return btn('planning-on',icon('calendar')+'Google Agenda: opnieuw verbinden','soft');
  return '<span class="tag '+(p.error?'wait':'good')+'">'+(p.error?'Google is niet bereikbaar, Atlas probeert het opnieuw':'Planning komt ook in Google Agenda')+'</span>';
}
Object.assign(handlers,{async 'planning-on'(){
  await source('google');
  for(const name of ['calendar','titles','write','edit'])modal.querySelector('[name='+name+']').checked=true;
}});
function agendaPage(){
  return '<div class="switches modulebar">'+btn('page:planner',icon('calendar')+' Naar agenda','soft')+btn('page:link','Koppelingen','soft')+btn('cal-add',icon('plus')+' Abonnement','primary')+'</div><div id="agendaList">Agenda’s ophalen…</div>';
}
async function agendaLoad(){
  const target=$('#agendaList');
  try{
    const c=await api('/ui/agendas');
    if(target!==$('#agendaList'))return;
    const google='<section class="panel"><h3>Google Agenda</h3><p>'+(c.google?c.ids.length+' geselecteerd voor je weekplanning':'Geen Google-agenda actief')+'</p><p>'+planningState(c.planning)+'</p><div id="googleRows"></div>'+
      '<div class="switches">'+btn('cal-list','Agenda’s kiezen','primary')+btn('source:calendar','Google koppelen','soft')+'</div></section>';
    const list=c.feeds.map(x=>'<div class="subscription"><h4>'+esc(x.name)+'</h4><p>'+(x.busy?'Telt mee voor je planning':'Alleen bekijken')+'</p><div class="switches">'+
      btn('cal-view:'+x.id,'Komende 15 dagen','soft')+btn((x.busy?'cal-off:':'cal-on:')+x.id,x.busy?'Niet meetellen':'Meetellen','soft')+btn('cal-remove:'+x.id,'Verwijderen','soft')+'</div></div>').join('');
    const trips='<section class="panel"><h3>Reistijd</h3><p>Hoe lang ben je onderweg naar een afspraak? Atlas houdt die tijd ervoor en erna vrij. Bij een challenge stel je dat apart in.</p><div id="tripRows">'+c.feeds.map(x=>tripRow(x.id,x.name,c.trips)).join('')+'</div></section>';
    target.innerHTML=google+trips+'<section class="panel"><h3>Abonnementen</h3><p>Voeg een iCal-link toe voor bijvoorbeeld sport of school. Atlas telt alleen bezette tijd met begin- en eindtijd mee. Overlap telt één keer.</p>'+
      (list||btn('cal-add','Eerste abonnement toevoegen','soft'))+'</section>';
    if(c.google){
      const rows=target.querySelector('#googleRows');
      rows.textContent='Agenda’s ophalen…';
      try{
        const {items}=await api('/ui/google-list');
        if(!rows.isConnected)return;
        rows.innerHTML=items.map(x=>btn('cal-times:'+encodeURIComponent(x.id),'<span><b>'+esc(x.name)+'</b><sub>'+(c.ids.includes(x.id)||c.ids.includes(x.raw)?'Telt mee':'Alleen bekijken')+'</sub></span>'+icon('right'),'haRow')).join('')||'Geen agenda’s gevonden.';
        target.querySelector('#tripRows').insertAdjacentHTML('afterbegin',items.filter(x=>c.ids.includes(x.id)||c.ids.includes(x.raw)).map(x=>tripRow(x.id,x.name,c.trips)).join(''));
      }catch(e){rows.textContent=e.message;}
    }
  }catch(e){target.textContent=e.message;}
}
const tripRow=(id,name,trips)=>'<label class="toggle tripRow">'+esc(name)+tripSelect(trips[id]??0).replace('name="trip"','data-trip="'+esc(id)+'"')+'</label>';
document.addEventListener('change',async e=>{
  const id=e.target.dataset?.trip;if(id===undefined)return;
  try{await api('/ui/trip',{source:id,minutes:Number(e.target.value)});clearSchedule();toast('Reistijd opgeslagen');}catch(err){error(err);}
});
async function agendaAction(cmd,id){
  if(cmd==='cal-add'){
    show('Abonneer op agenda','<p>Plak de privélink van de kalender. Atlas controleert de link en bewaart hem op deze installatie.</p><form id="cal-add"><label>Naam<input name="name" maxlength="70" required placeholder="Bijvoorbeeld tennis"></label><label>Agenda-URL<input name="url" type="password" maxlength="4096" required autocomplete="off" placeholder="webcal://… of https://…"></label>'+toggle('busy','Meetellen voor mijn weekplanning',false)+'<button class="primary">Controleren en toevoegen</button></form>');return;
  }
  if(cmd==='cal-list'){
    show('Google-agenda’s','<p>Agenda’s ophalen…</p>');
    const target=modal.querySelector('p');
    try{
      const [c,{items}]=await Promise.all([api('/ui/agendas'),api('/ui/google-list')]);
      if(!target.isConnected)return;
      const options=items.map(x=>({...x,checked:c.google&&(c.ids.includes(x.id)||c.ids.includes(x.raw))}));
      for(const key of c.ids)if(!items.some(x=>x.id===key||x.raw===key))options.push({name:key,id:key,checked:c.google});
      show('Google-agenda’s','<p>Welke agenda’s bepalen hoe druk je week is? Haal alle vinkjes weg om Google Agenda uit te zetten.</p><form id="cal-google">'+
        options.map(x=>'<label class="toggle">'+esc(x.name)+'<input type="checkbox" name="ids" value="'+esc(x.id)+'" '+(x.checked?'checked':'')+'></label>').join('')+'<button class="primary">Selectie opslaan</button></form>');
    }catch(e){if(target.isConnected)show('Google-agenda’s','<p>'+esc(e.message)+'</p>'+btn('source:calendar','Google koppelen','primary'));}
    return;
  }
  if(cmd==='cal-view'||cmd==='cal-times'){
    show('Komende 15 dagen','<p>Agenda lezen…</p>');
    const target=modal.querySelector('p');
    let events;
    try{
      const data=cmd==='cal-times'?await api('/ui/google-times',{id:decodeURIComponent(id)}):await api('/ui/feed?id='+encodeURIComponent(id));
      events=data.events;
    }catch(e){target.textContent=e.message;return;}
    if(!target.isConnected)return;
    const at=(t,dayOnly)=>new Date(t).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'medium',timeStyle:dayOnly?undefined:'short'});
    show('Komende 15 dagen','<p>Tijden in Nederland. Atlas bewaart geen titels of locaties. '+(cmd==='cal-times'?'Maximaal 50 bezette tijdvakken.':'Maximaal 50 afspraken.')+'</p>'+(events.map(e=>line(at(e.start,e.allDay),(e.allDay?'Hele dag':at(e.end,false))+(e.free?' · Vrij':''))).join('')||'<p>Geen afspraken in deze periode.</p>'));return;
  }
  if(cmd==='cal-remove'){
    show('Abonnement verwijderen','<p>Deze kalender verdwijnt uit Atlas. De oorspronkelijke kalender blijft bestaan.</p>'+btn('cal-confirm:'+id,'Verwijderen','primary'));return;
  }
  if(['cal-on','cal-off','cal-confirm'].includes(cmd))await agendaSave({action:cmd==='cal-confirm'?'remove':'busy',id,busy:cmd==='cal-on'});
}
async function agendaSubmit(id,fd){
  return agendaSave(id==='cal-google'?{action:'google',ids:fd.getAll('ids')}:{action:'add',name:fd.get('name'),url:fd.get('url'),busy:fd.has('busy')});
}
async function agendaSave(body){
  await api('/ui/agenda',body);clearSchedule();
  modal.close();toast('Opgeslagen · je planning wordt bijgewerkt');await load();
}

// Tijden in Nederland, met een punt zoals in de rest van Atlas.
const isoDay=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
const clock=t=>new Date(t).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'}).replace(':','.');
const span=e=>({first:e.dayStart||isoDay(e.start),last:e.dayEnd?dayadd(e.dayEnd,-1):isoDay(Math.max(e.start,e.end-1))});
// Elke agenda houdt overal dezelfde kleur.
const toneOf=i=>'tone'+i%8;
let plannerData=null,plannerSelected='',plannerSource='',plannerShown='';
const plannerView=()=>pref('plannerview')==='list'?'list':'week';
// Onder deze breedte is het een telefoon of smalle tablet.
const phone=()=>matchMedia('(max-width:899px),(max-width:1000px) and (max-height:500px)').matches;
// Op een telefoon rechtop staat de hele week naast elkaar. Wil je grotere tekst, dan kies je een halve week.
const narrow=()=>matchMedia('(max-width:599px)').matches;
const halved=()=>narrow()&&pref('weekdeel')==='half';
let half={week:'',late:false};
const lateHalf=week=>half.week===week?half.late:mondayOf(state.now)===week&&between4(week);
const between4=week=>(Date.parse(state.now)-Date.parse(week))/86400000>=4;
const halfDays=(days,week)=>halved()?lateHalf(week)?days.slice(4):days.slice(0,4):days;
function halfBar(week){
  if(!narrow())return '';
  const on=part=>pressed(halved()?part===Number(lateHalf(week)):part===null);
  const name=(a,b)=>date(dayadd(week,a),{weekday:'short'})+' – '+date(dayadd(week,b),{weekday:'short'});
  return '<div class="segment halves" role="group" aria-label="Deel van de week">'+btn('half:'+week+'|all','Hele week','','',on(null))+btn('half:'+week+'|0',name(0,3),'','',on(0))+btn('half:'+week+'|1',name(4,6),'','',on(1))+'</div>';
}
const halfDraw=()=>render(false);
const weekSpan=w=>'Week '+weekNumber(w)+' · '+(w.slice(0,7)===dayadd(w,6).slice(0,7)?Number(w.slice(8)):shortDate(w))+' tot en met '+shortDate(dayadd(w,6));
function plannerNav(){
  const monday=state.daily.week.week,short=d=>date(d,{day:'numeric',month:'short'});
  return '<div class="dayNav actions">'+small('week-shift:-7','left','Vorige week')+btn('date',short(monday)+' – '+short(dayadd(monday,6)),'soft range','Kies een dag')+small('week-shift:7','right','Volgende week')+
    (monday===mondayOf(state.now)?'':btn('pick:'+state.now,'Vandaag','ghost'))+'</div>';
}
function plannerPage(){
  plannerData=null;plannerSelected='';
  const view=plannerView();
  return '<section class="panel planner'+(view==='list'?' list':'')+(view==='week'||!phone()?' fill':'')+'"><div class="planBar"><div class="chipRow" id="planChips"></div><div class="actions">'+
    choose('planner-view',[['week',icon('week')+'<span>Week</span>'],['list',icon('list')+'<span>Lijst</span>']],view)+(demo?'':small('page:agendas','gear','Agenda’s beheren'))+'</div><div class="placeBar"><p><b>Kies de begintijd</b><span> en sleep door als het langer duurt.</span></p>'+btn('event-form:','Zelf invullen','soft')+btn('event-place:','Annuleren','ghost')+'</div></div><div id="planHalf"></div><div id="planDays"></div><div id="planRows"></div></section>';
}
async function plannerLoad(){
  const target=$('#planDays'),monday=state.daily.week.week,known=knownSchedule(monday);
  // Eerst wat al bekend is. Zo verspringt er niets als je week wordt ververst.
  if(known)plannerFill(known);
  else if(plannerView()==='week')target.innerHTML=plannerRaster({sources:[]},'wait');
  else target.textContent='Week ophalen…';
  try{
    const reply=await getSchedule(monday);
    if(target.isConnected&&reply!==known)plannerFill(reply);
    if(target.isConnected)whenIdle(fetchAhead);
  }catch(e){if(target.isConnected&&!known)target.innerHTML='<p class="gap">'+esc(e.message)+'</p>';else if(target.isConnected)toast(e.message);}
}
function plannerFill(reply){
  // Tijdens het slepen blijft het raster staan. Daarna staat de nieuwe stand er alsnog.
  if(drag?.on){setTimeout(()=>{if(page==='planner'&&$('#planDays'))plannerFill(reply);},400);return;}
  const monday=state.daily.week.week,days=Array.from({length:7},(_,i)=>dayadd(monday,i));
  const rows=reply.sources.flatMap((s,i)=>s.events.map(e=>({...e,index:i,...span(e)}))).filter(e=>e.last>=days[0]&&e.first<=days[6]).sort((a,b)=>a.start-b.start);
  plannerData={...reply,reply,days,rows};
  if(!reply.sources.length){
    $('#planDays').innerHTML='<h3>Voeg je eerste agenda toe</h3><p>Koppel Google of plak een iCal-link om hier je afspraken te zien.</p>'+btn('page:agendas','Agenda’s beheren','primary');
    return;
  }
  plannerDraw();
}
// Legenda en filter in één: elke agenda met zijn kleur en uren. Nog een keer tikken toont weer alles.
function plannerChips(){
  const {sources,rows,warnings}=plannerData;
  if(!sources.some(s=>s.id===plannerSource))plannerSource='';
  return sources.map((s,i)=>{
    const mine=rows.filter(e=>e.index===i),sum=mine.reduce((n,e)=>n+(e.allDay?0:Math.round((e.end-e.start)/60000)),0);
    return btn('planner-source:'+s.id,'<i class="dot"></i>'+esc(s.name)+'<b>'+(s.failed?'fout':sum?hours(sum):mine.length+'×')+'</b>','chip '+toneOf(i)+(plannerSource&&plannerSource!==s.id?' dim':''),'',pressed(plannerSource===s.id));
  }).join('')+(warnings?.length?btn('planner-notes',warnings.length===1?'1 melding':warnings.length+' meldingen','chip warn'):'');
}
const plannerOn=e=>!plannerSource||plannerData.sources[e.index].id===plannerSource;
const plannerRows=d=>plannerData.rows.filter(r=>plannerOn(r)&&r.first<=d&&r.last>=d);
const countText=n=>n?n+(n===1?' afspraak':' afspraken'):'geen afspraken';
function plannerRaster(data,cls=''){
  const monday=state.daily.week.week,box=$('#planDays');box.className='gridBox'+(cls?' '+cls:plannerShown===monday?'':' enter');
  if(!cls)plannerShown=monday;
  return weekRaster(halfDays(Array.from({length:7},(_,i)=>dayadd(monday,i)),monday).map(d=>({date:d,head:btn('planner-day:'+d,dayHead(d),'head',date(d,{weekday:'long',day:'numeric',month:'long'})+(plannerData?' · '+countText(plannerRows(d).length):'')),events:eventsOf(data,d)})),state.now,{fit:box.clientHeight,from:7,to:23});
}
function plannerDraw(){
  if(!plannerData?.sources.length||!$('#planDays'))return;
  const {sources,days}=plannerData;
  $('#planChips').innerHTML=plannerChips();
  if(plannerView()==='week'){
    $('#planRows').innerHTML='';$('#planHalf').innerHTML=halfBar(state.daily.week.week);
    // Het filter laat alleen afspraken weg, zodat elke agenda zijn eigen kleur houdt.
    $('#planDays').innerHTML=plannerRaster({sources:sources.map(s=>!plannerSource||s.id===plannerSource?s:{...s,events:[]})});
    return;
  }
  $('#planDays').className='week';$('#planHalf').innerHTML='';
  $('#planDays').innerHTML=days.map(d=>{
    const list=plannerRows(d);
    return btn('planner-day:'+d,date(d,{weekday:'short'})+'<b>'+Number(d.slice(8))+'</b><i>'+[...new Set(list.map(e=>e.index))].slice(0,4).map(n=>'<em class="dot '+toneOf(n)+'"></em>').join('')+'</i>',
      d===plannerSelected?'chosen':d===state.now?'today':'',date(d,{weekday:'long',day:'numeric',month:'long'})+' · '+countText(list.length));
  }).join('');
  $('#planRows').innerHTML=days.filter(d=>plannerSelected?plannerSelected===d:plannerRows(d).length).map(d=>'<div class="planDay"><h3>'+(d===state.now?'Vandaag · ':'')+date(d,{weekday:'long',day:'numeric',month:'long'})+'</h3>'+dayList(d)+'</div>').join('')||
    '<p class="gap">'+(sources.some(s=>s.failed)?'Agenda deels onbereikbaar. Bekijk de meldingen hierboven.':'Geen afspraken gevonden voor deze week.')+'</p>';
}
const dayList=d=>plannerRows(d).map(e=>{
  const s=plannerData.sources[e.index],when=e.allDay?'Hele dag':(d>e.first?'00.00':clock(e.start))+' – '+(d<e.last?'24.00':clock(e.end));
  return btn(eventAct(s.id,e),'<time>'+when+'</time><span><b>'+esc(e.title||s.name)+'</b><sub>'+esc(s.name)+(s.busy?'':' · Telt niet mee')+(e.free?' · Vrij':'')+(s.trip&&!e.allDay?' · '+duration(s.trip)+' reizen':'')+'</sub></span>'+icon(eventLock(s,e)?'right':'edit'),'planEvent '+toneOf(e.index));
}).join('')||'<p>Geen afspraken gevonden voor deze dag.</p>';
Object.assign(handlers,{
  half(arg){const [week,late]=arg.split('|');set('weekdeel',late==='all'?'':'half');half={week,late:late==='1'};halfDraw();},
  'planner-view'(v){placeStop();set('plannerview',v);render(false);},
  'planner-source'(id){plannerSource=plannerSource===id?'':id;plannerDraw();},
  'planner-day'(d){
    if(!plannerData)return;
    if(plannerView()==='list'){plannerSelected=plannerSelected===d?'':d;plannerDraw();return;}
    show(cap(date(d,{weekday:'long',day:'numeric',month:'long'})),dayList(d)+'<div class="actions">'+(d>=state.now?btn('event-form:'+d,icon('plus')+'Afspraak','soft'):'')+btn('planner-open:'+d,'Naar deze dag','ghost')+'</div>');
  },
  'planner-open'(d){page='home';return goDay(d);},
  'planner-notes'(){show('Meldingen',plannerData.warnings.map(x=>'<p class="planWarning">'+esc(x)+'</p>').join('')+'<div class="actions">'+btn('source:calendar','Google koppelen','soft')+'</div>');}
});
// Past het raster aan als je venster van grootte verandert.
let fitAsked=0;
addEventListener('resize',()=>{
  clearTimeout(fitAsked);
  fitAsked=setTimeout(()=>{
    if(!state||drag?.on||!['home','planner','week'].includes(page))return;
    if(page==='home')return phone()?null:render(false);
    const fills=Boolean(document.querySelector('main>.fill'));
    if(page==='planner'&&fills===(plannerView()==='week'||!phone()))plannerDraw();else render(false);
  },80);
});

// Vandaag en de weekagenda delen één aanvraag van twee minuten. Afspraakteksten worden nooit opgeslagen.
const weekAsked=new Map(),weekSeen=new Map();
function clearSchedule(){weekAsked.clear();weekSeen.clear();plannerData=null;}
function getSchedule(monday){
  const hit=weekAsked.get(monday);
  if(hit?.expires>Date.now())return hit.result;
  const entry={expires:Date.now()+120000};
  entry.result=api('/ui/schedule?date='+monday).then(data=>{
    for(const s of data.sources)if(/\S@\S/.test(s.name))s.name='Persoonlijk';
    if(weekAsked.get(monday)===entry)weekSeen.set(monday,data);
    // De lopende week blijft op dit toestel bewaard voor gebruik zonder verbinding. Afmelden wist hem.
    if(!chosen&&monday===state?.daily?.week?.week)try{localStorage.setItem('atlas-last-week',JSON.stringify({monday,data}));}catch{/* opslag vol */}
    return data;
  },e=>{
    if(weekAsked.get(monday)===entry)weekAsked.delete(monday);
    throw e;
  });
  weekAsked.set(monday,entry);return entry.result;
}
// Wat er van deze week al bekend is, zonder te wachten.
const knownSchedule=monday=>weekSeen.get(monday)??null;
