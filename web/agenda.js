'use strict';

function agendaPage(){
  return '<div class="switches modulebar">'+btn('page:link',icon('left')+' Koppelingen','soft')+btn('cal-add',icon('plus')+' Abonnement','primary')+'</div><div id="agendaList">Agenda’s ophalen…</div>';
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
  await api('/ui/agenda',body);
  modal.close();toast('Opgeslagen · je planning wordt bijgewerkt');await load();
}
