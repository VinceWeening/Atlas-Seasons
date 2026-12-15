'use strict';

function agendaPage(){
  return '<div class="switches modulebar">'+btn('page:planner',icon('calendar')+' Naar agenda','soft')+btn('page:link','Koppelingen','soft')+btn('cal-add',icon('plus')+' Abonnement','primary')+'</div><div id="agendaList">Agenda’s ophalen…</div>';
}
async function agendaLoad(){
  const target=$('#agendaList');
  try{
    const c=await api('/ui/agendas');
    if(target!==$('#agendaList'))return;
    const google='<section class="panel"><h3>Google Agenda</h3><p>'+(c.google?c.ids.length+' geselecteerd voor je weekplanning':'Geen Google-agenda actief')+'</p><div id="googleRows"></div>'+
      '<div class="switches">'+btn('cal-list','Agenda’s kiezen','primary')+btn('source:calendar','Google koppelen','soft')+'</div></section>';
    const list=c.feeds.map(x=>'<div class="subscription"><h4>'+esc(x.name)+'</h4><p>'+(x.busy?'Telt mee voor je planning':'Alleen bekijken')+'</p><div class="switches">'+
      btn('cal-view:'+x.id,'Komende 15 dagen','soft')+btn((x.busy?'cal-off:':'cal-on:')+x.id,x.busy?'Niet meetellen':'Meetellen','soft')+btn('cal-remove:'+x.id,'Verwijderen','soft')+'</div></div>').join('');
    target.innerHTML=google+'<section class="panel"><h3>Abonnementen</h3><p>Voeg een iCal-link toe voor bijvoorbeeld sport of school. Atlas telt alleen bezette tijd met begin- en eindtijd mee. Overlap telt één keer.</p>'+
      (list||btn('cal-add','Eerste abonnement toevoegen','soft'))+'</section>';
    if(c.google){
      const rows=target.querySelector('#googleRows');
      rows.textContent='Agenda’s ophalen…';
      try{
        const {items}=await api('/ui/google-list');
        if(!rows.isConnected)return;
        rows.innerHTML=items.map(x=>btn('cal-times:'+encodeURIComponent(x.id),'<span><b>'+esc(x.name)+'</b><sub>'+(c.ids.includes(x.id)||c.ids.includes(x.raw)?'Telt mee':'Alleen bekijken')+'</sub></span>'+icon('right'),'haRow')).join('')||'Geen agenda’s gevonden.';
      }catch(e){rows.textContent=e.message;}
    }
  }catch(e){target.textContent=e.message;}
}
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

let plannerData,plannerSelected='';
function plannerPage(){
  plannerData=null;plannerSelected='';
  const monday=state.daily.week.week;
  const stamp=d=>date(d,{day:'numeric',month:'short'});
  return '<section class="panel planner"><div class="planTools"><div class="switches">'+
    small('week-shift:-7','left','Vorige week')+btn('date',stamp(monday)+' – '+stamp(dayadd(monday,6)),'soft')+
    small('week-shift:7','right','Volgende week')+btn('pick:'+state.now,'Vandaag','soft')+'</div>'+
    btn('page:agendas',icon('gear')+' Beheren','soft')+'</div><div id="plannerBody" role="status">Week ophalen…</div></section>';
}
async function plannerLoad(){
  const target=$('#plannerBody'),monday=state.daily.week.week;
  try{
    const reply=await getSchedule(monday);
    if(!target.isConnected)return;
    const days=Array.from({length:7},(_,i)=>dayadd(monday,i));
    const iso=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
    const rows=reply.sources.flatMap((s,i)=>s.events.map(e=>({...e,index:i,
      first:e.dayStart||iso(e.start),last:e.dayEnd?dayadd(e.dayEnd,-1):iso(Math.max(e.start,e.end-1))}))).sort((a,b)=>a.start-b.start);
    plannerData={...reply,days,rows};
    if(!reply.sources.length){
      target.innerHTML='<h3>Voeg je eerste agenda toe</h3><p>Koppel Google of plak een iCal-link om hier je afspraken te zien.</p>'+btn('page:agendas','Agenda’s beheren','primary');
      return;
    }
    target.innerHTML='<p>'+reply.sources.length+' agenda’s · '+rows.length+' afspraken deze week · '+reply.sources.filter(s=>s.busy).length+' tellen mee voor je planning</p><div class="planFilter"><select aria-label="Filter op agenda" id="planSource"><option value="">Alle agenda’s</option>'+
      reply.sources.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+' ('+(s.failed?'fout':s.events.length)+')</option>').join('')+'</select>'+btn('planner-day:all','Hele week','soft')+'</div><div id="planDays" class="week"></div><div id="planRows"></div>'+
      reply.warnings.map(x=>'<p class="planWarning">'+esc(x)+'</p>').join('')+(reply.warnings.length?btn('source:calendar','Google koppelen','soft'):'');
    $('#planSource').onchange=()=>plannerDay(plannerSelected);
    plannerDay('');
  }catch(e){target.textContent=e.message;}
}
function plannerDay(day){
  if(!plannerData)return;
  plannerSelected=day==='all'?'':day;
  const {sources,days,rows,warnings}=plannerData;
  const source=$('#planSource').value;
  const clock=t=>new Date(t).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'});
  const byDay=days.map(d=>rows.filter(r=>(source===''||String(r.index)===source)&&r.first<=d&&r.last>=d));
  $('#planDays').innerHTML=days.map((d,i)=>btn('planner-day:'+d,date(d,{weekday:'short'})+'<b>'+Number(d.slice(8))+'</b><i>'+
    [...new Set(byDay[i].map(e=>e.index))].slice(0,4).map(n=>'<em class="dot tone'+n%5+'"></em>').join('')+'</i>',
    d===plannerSelected?'chosen':d===state.now?'today':'',date(d,{weekday:'long',day:'numeric',month:'long'})+' · '+byDay[i].length)).join('');
  $('#planRows').innerHTML=days.map((d,i)=>{
    if(plannerSelected&&plannerSelected!==d||!plannerSelected&&!byDay[i].length)return '';
    return '<div class="planDay"><h3>'+(d===state.now?'Vandaag · ':'')+date(d,{weekday:'long',day:'numeric',month:'long'})+'</h3>'+
      byDay[i].map(e=>{
        const s=sources[e.index],when=e.allDay?'Hele dag':(d>e.first?'00:00':clock(e.start))+' – '+(d<e.last?'24:00':clock(e.end));
        return '<article class="planEvent tone'+e.index%5+'"><time>'+when+'</time><div><b>'+esc(e.title||s.name)+'</b><sub>'+esc(s.name)+(s.busy?'':' · Alleen bekijken')+(e.free?' · Vrij':'')+'</sub></div></article>';
      }).join('')+(byDay[i].length?'':'<p>Geen afspraken gevonden voor deze dag.</p>')+'</div>';
  }).join('')||'<p>'+(sources.some(s=>s.failed)?'Agenda deels onbereikbaar. Controleer de meldingen hieronder.':'Geen afspraken gevonden voor deze week.')+'</p>';
}

// Share a short-lived request between Today and the full week. Never persist event text.
let weekRequest;
function clearSchedule(){weekRequest=null;plannerData=null;}
function getSchedule(monday){
  if(weekRequest?.week===monday&&weekRequest.expires>Date.now())return weekRequest.result;
  const entry={week:monday,expires:Date.now()+120000};
  entry.result=api('/ui/schedule?date='+monday).catch(e=>{
    if(weekRequest===entry)weekRequest=null;
    throw e;
  });
  weekRequest=entry;return entry.result;
}
async function agendaPreview(){
  const target=$('#agendaPreview'),d=state.daily.day;
  if(!target)return;
  const draw=(text,detail,action='page:planner')=>{
    if(target.isConnected)target.innerHTML=btn(action,icon('calendar')+'<div><b>'+esc(text)+'</b><sub>'+esc(detail)+'</sub></div>'+icon('right'),'panel mini preview');
  };
  draw('Agenda ophalen…','Week bekijken');
  try{
    const reply=await getSchedule(state.daily.week.week);
    if(!target.isConnected)return;
    const iso=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'});
    const clock=t=>new Date(t).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'});
    const items=reply.sources.flatMap(s=>s.events.map(e=>({...e,name:s.name}))).sort((a,b)=>a.start-b.start);
    const daily=items.filter(e=>(e.dayStart||iso(e.start))<=d&&(e.dayEnd?dayadd(e.dayEnd,-1):iso(Math.max(e.start,e.end-1)))>=d);
    const event=daily.find(e=>d!==state.now||e.end>Date.now())||daily[0]||items.find(e=>iso(e.start)>d);
    if(!reply.sources.length)return draw('Agenda koppelen','Voeg Google Agenda of een abonnement toe','page:agendas');
    if(!event)return draw(reply.sources.some(s=>s.failed)?'Agenda deels onbereikbaar':'Geen afspraken op deze dag',items.length+' deze week · Week bekijken');
    const when=(daily.length?'':date(iso(event.start),{weekday:'short',day:'numeric'})+' · ')+(event.allDay?'Hele dag':clock(event.start)+' – '+clock(event.end));
    draw(when+' · '+(event.title||event.name),event.name+' · '+items.length+' deze week');
  }catch{draw('Agenda niet bereikbaar','Open de agenda voor details');}
}
