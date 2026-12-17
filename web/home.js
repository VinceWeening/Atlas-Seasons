'use strict';
let inventoryData,haBusy=false,haLimit=60;
function moduleBar(){
  return '<div class="switches modulebar">'+btn('page:link',icon('left')+' Koppelingen','soft')+btn('source:home','Verbinding','soft')+btn('ha-reload',icon('sync')+' Vernieuwen','soft')+'</div>';
}
function housePage(){
  return moduleBar()+'<section class="panel"><div id="haInfo">Apparaten ophalen…</div><div class="haFilters"><input type="search" id="haQuery" placeholder="Zoek apparaat of entiteit" aria-label="Zoeken">'+
  ['area','domain','group','device'].map(k=>'<select aria-label="'+k+'" id="ha-'+k+'"></select>').join('')+'</div><div id="haList"></div></section>';
}
async function inventoryLoad(force=false){
  if(page!=='house'||!state||haBusy||!$('#haInfo'))return;
  haBusy=true;
  const target=$('#haInfo');
  try{
    const reply=await api('/ui/home'+(force?'?refresh=1':inventoryData?'?rev='+inventoryData.rev:''));
    if(target!==$('#haInfo')||reply.unchanged)return;
    inventoryData=reply;
    const {items,live,registry,history}=reply;
    const devices=new Set(items.map(x=>x.deviceId).filter(Boolean));
    const areas=new Set(items.map(x=>x.area).filter(Boolean));
    target.innerHTML='<div class="haTitle"><h3>'+items.length+' entiteiten</h3><span class="tag '+(live?'good':'')+'">'+(live?'Live':'REST · 15 sec')+'</span></div><p>'+
      (registry?devices.size+(devices.size===1?' apparaat · ':' apparaten · ')+areas.size+(areas.size===1?' ruimte':' ruimtes'):'Apparaten en ruimtes laden of beperkt toegankelijk')+
      ' · Alleen lezen</p><div class="switches">'+btn('ha-policy','Historie · '+history.length+(history.length===1?' categorie':' categorieën'),'primary')+btn('ha-map','Dagdashboard','soft')+'</div>';
    for(const [key,title] of Object.entries({area:'Alle ruimtes',domain:'Alle typen',group:'Alle categorieën',device:'Alle apparaten'})){
      const el=$('#ha-'+key),prev=el.value;
      const labels=new Map(items.map(x=>[key==='device'?x.deviceId:x[key],x[key]]).filter(([id])=>id));
      const html='<option value="">'+title+'</option>'+[...labels].sort((a,b)=>a[1].localeCompare(b[1])).map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n||v)+'</option>').join('');
      if(el.innerHTML!==html){el.innerHTML=html;if(labels.has(prev))el.value=prev;}
      el.disabled=!labels.size;
    }
    haRows();
  }catch(e){
    if(target===$('#haInfo')){target.textContent=e.message;$('#haList').replaceChildren();inventoryData=null;}
  }finally{haBusy=false;}
}
function haRows(){
  const data=inventoryData;if(!data||!$('#haList'))return;
  const q=$('#haQuery').value.toLowerCase();
  const keys=['area','domain','group','device'].map(k=>[k,$('#ha-'+k).value]);
  const rows=data.items.filter(x=>keys.every(([k,v])=>!v||(k==='device'?x.deviceId:x[k])===v)&&
    [x.name,x.id,x.group,x.device,x.area].join(' ').toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name,'nl'));
  const box=$('#haList'),focus=document.activeElement?.dataset.act;
  box.innerHTML='<p>'+rows.length+' resultaten</p>'+rows.slice(0,haLimit).map(x=>{
    const archived=data.history.includes(x.group)&&!data.excluded.includes(x.id);
    return btn('ha-item:'+x.id,'<span><b>'+esc(x.name)+'</b><sub>'+esc([x.area,x.device,x.group].filter(Boolean).join(' · '))+'</sub><sub>'+esc(x.id)+'</sub></span><strong>'+esc(x.state+' '+x.unit)+'<sub>'+(data.excluded.includes(x.id)?'Uitgesloten':archived&&x.value!=null?'Historie aan':'')+'</sub></strong>','haRow');
  }).join('')+(rows.length>haLimit?btn('ha-more','Meer tonen','soft'):'');
  if(focus?.startsWith('ha-item:'))[...box.children].find(el=>el.dataset.act===focus)?.focus({preventScroll:true});
}
const metricOptions={steps:'Stappen',bodyBattery:'Body Battery (%)',sleepMinutes:'Slaap (minuten)',restingBpm:'Rusthartslag',hrvMs:'HRV',stress:'Stress'};
function haChart(points,unit){
  if(!points.length)return '<p>Nog geen meetpunten. Atlas verzamelt iedere 15 minuten na toestemming.</p>';
  const values=points.map(p=>p.value),lo=Math.min(...values),hi=Math.max(...values);
  const first=points[0].at,last=points.at(-1).at;
  const path=points.map(p=>(4+392*(p.at-first)/(last-first||1))+','+(hi===lo?55:100-90*(p.value-lo)/(hi-lo))).join(' ');
  const stamp=t=>new Date(t).toLocaleString('nl-NL',{dateStyle:'short',timeStyle:'short'});
  return '<p>Min. '+num(lo)+' · Max. '+num(hi)+' '+esc(unit)+' · '+points.length+' metingen</p><svg viewBox="0 0 400 110" width="100%" aria-label="Verloop"><polyline points="'+path+'" stroke="var(--series)" fill="none" stroke-width="2"/><circle cx="'+path.split(' ').at(-1).split(',')[0]+'" cy="'+path.split(',').at(-1)+'" r="3" fill="var(--series)"/></svg><sub>'+stamp(first)+' – '+stamp(last)+'</sub>';
}
async function haAction(cmd,id){
  const data=inventoryData;
  if(cmd==='ha-reload')return inventoryLoad(true);
  if(!data)return;
  if(cmd==='ha-more'){haLimit+=60;haRows();return;}
  if(cmd==='ha-policy'){
    show('Historie beheren','<p>Kies welke categorieën Atlas elke 15 minuten mag meten. Dit geldt ook voor nieuw ontdekte entiteiten. Atlas bewaart getallen en aan/uit-statussen 30 dagen. Uitzetten stopt nieuwe metingen. Eerdere metingen verlopen vanzelf.</p><form id="haPolicy">'+data.categories.map(g=>toggle(g,esc(g)+' · '+data.items.filter(x=>x.group===g&&x.value!=null).length,data.history.includes(g))).join('')+'<button class="primary">Keuze opslaan</button></form>');return;
  }
  if(cmd==='ha-map'){
    const sensors=data.items.filter(x=>x.domain==='sensor'&&x.value!=null&&!data.excluded.includes(x.id));
    show('Dagdashboard','<p>Vandaag herkent Body Battery, stappen en slaap automatisch. Kies hieronder alleen bij twijfel of om dagwaarden op te slaan. Atlas bewaart deze dagwaarden ook voor Wrapped, los van de 30 dagen historie. Controleer de eenheden.</p><form id="haMap">'+Object.entries(metricOptions).map(([k,label])=>{
      const current=data.entities[k];
      const options=new Map(sensors.map(x=>[x.id,x.name+' · '+x.state+' '+x.unit+' · '+x.id]));
      if(current&&!options.has(current))options.set(current,current+' (niet beschikbaar)');
      return '<label>'+label+'<select name="'+k+'"><option value="">Automatisch · geen dagopslag</option>'+[...options].map(([key,v])=>'<option value="'+esc(key)+'" '+(key===current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></label>';
    }).join('')+'<button class="primary">Opslaan</button></form>');return;
  }
  const x=data.items.find(x=>x.id===id);if(!x)return;
  const excluded=data.excluded.includes(id);
  if(cmd==='ha-exclude')return haSave({excluded:excluded?data.excluded.filter(v=>v!==id):[...data.excluded,id]});
  const allowed=data.history.includes(x.group)&&!excluded;
  const binary=['binary_sensor','person','device_tracker','light','switch','media_player'].includes(x.domain);
  const hint=({Klimaat:'Vergelijk je binnenklimaat op verschillende momenten.',Gezondheid:'Koppel deze sensor eventueel aan je dagdashboard.',Energie:'Bekijk wanneer je verbruik piekt.',Aanwezigheid:'Bekijk thuis- en afwezigheidsmomenten.',Media:'Bekijk op welke momenten dit apparaat afspeelt.'})[x.group];
  show(x.name,'<div class="haDetail">'+line('Waarde',x.state+' '+x.unit)+line('Entiteit',id)+line('Categorie',x.group)+line('Ruimte',x.area||'Onbekend')+line('Apparaat',x.device||'Onbekend')+(hint?'<p>'+hint+'</p>':'')+
    (binary?'<p>1 = aan, thuis of spelend. 0 = uit, weg, gepauzeerd of inactief.</p>':'')+
    (allowed?'<h3>'+(cmd==='ha-past'?'Home Assistant · 24 uur':'Atlas · 30 dagen')+'</h3><div id="haChart">Laden…</div>'+btn((cmd==='ha-past'?'ha-item:':'ha-past:')+id,cmd==='ha-past'?'Terug naar Atlas':'Bekijk 24 uur uit Home Assistant','soft'):'<p>Geen categoriehistorie actief voor deze entiteit.</p>')+
    btn('ha-exclude:'+id,excluded?'Uitsluiting opheffen':'Uitsluiten van opslag','soft')+btn('ha-policy','Historie beheren','soft')+'</div>');
  if(allowed){
    const target=$('#haChart');
    try{const r=await api('/ui/home-history?id='+encodeURIComponent(id)+(cmd==='ha-past'?'&ha=1':''));target.innerHTML=haChart(r.points,x.unit);}
    catch(e){target.textContent=e.message;}
  }
}
async function haSave(values){
  await api('/ui/source',{name:'home',values});
  modal.close();toast('Opgeslagen · actief bij de volgende synchronisatie');
  inventoryData=null;await inventoryLoad(true);
}
async function haSubmit(id,fd){
  if(id==='haPolicy')return haSave({history:[...fd.keys()]});
  const entities={...inventoryData.entities};
  for(const [k,v] of fd){if(v)entities[k]=v;else delete entities[k];}
  return haSave({entities});
}
document.addEventListener('input',e=>{if(e.target.closest('.haFilters')){haLimit=60;haRows();}});
setInterval(()=>{if(!document.hidden&&!modal.open&&page==='house'&&state)inventoryLoad();},3000);

function liveTile(d,k,label,value,unit,i){
  const key=['bodyBattery','sleepMinutes','steps'][i];
  const h=key&&d.health,reading=h?.fields[key];
  const offline=h?.connection==='offline',cached=offline&&reading?.status==='ok';
  if(cached)value=reading.value;
  if(key==='sleepMinutes'&&value!=null)value=duration(value);
  let note='',action=i===3&&!demo?'page:planner':'checkin';
  if(!h&&key&&!demo&&d.day===state.now&&!state.status.sources.home?.enabled&&value==null){
    action='source:home';note='Home Assistant koppelen';
  }
  if(h){
    const stamp=reading?.updated||h.checked;
    const time=Date.parse(stamp);
    const when=Number.isFinite(time)?new Date(time).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',...(new Date(time).toLocaleDateString('sv-SE',{timeZone:'Europe/Amsterdam'})!==d.day?{day:'numeric',month:'short'}:{}),hour:'2-digit',minute:'2-digit'}):'';
    if(offline)note=cached?'Offline · laatst '+when:'Offline · geen meting';
    else if(h.connection==='denied')note='Controleer koppeling';
    else if(reading?.status==='ok')note='HA · '+(reading.updated?'bijgewerkt ':'gelezen ')+when;
    else if(reading?.status==='ambiguous')note=reading.count+' bronnen · Kies er één';
    else if(reading?.status==='unavailable')note='Sensor geeft geen waarde';
    else note=value==null?'Geen bron · Zoek sensor':'Andere invoer';
    action=h.connection==='denied'?'source:home':'health-detail:'+key;
  }
  const share=key==='bodyBattery'?[value,100]:key==='steps'?[value,10000]:null;
  return btn(action,'<span>'+icon(k)+label+'</span><strong>'+(typeof value==='string'?value:num(value))+(value!=null&&unit?' <small>'+unit+'</small>':'')+'</strong>'+(note?'<sub class="healthNote">'+esc(note)+'</sub>':'')+(share&&share[0]!=null?meter(...share,label):''),'metric tint'+i);
}
function healthDetail(key){
  const h=state.daily.health,r=h.fields[key];
  const status=h.connection==='offline'?'Geen verbinding. Een eerdere meting telt niet mee voor het dagadvies.':
    r.status==='ambiguous'?'Er zijn meerdere mogelijke sensoren. Kies hieronder de sensor van je eigen apparaat.':
    r.status==='unavailable'?'De sensor geeft geen bruikbare waarde. Controleer de status en eenheid.':
    r.status==='missing'?'Geen eenduidige sensor gevonden. Koppel er zo nodig zelf een bij Dagdashboard.':
    'Rechtstreeks uit Home Assistant via '+(h.connection==='live'?'WebSocket.':'REST.');
  show(metricLabel[key],'<p>'+esc(status)+'</p><div class="haDetail">'+(r?.id?line('Entiteit',r.id):'')+
    (r?.updated?line('Sensor bijgewerkt',new Date(r.updated).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'})):'')+
    '<div id="sensorChoices">Sensoren ophalen…</div>'+btn('page:house','Home Assistant','soft')+' '+btn('checkin','Check-in','soft')+'</div>');
  sensorPicker(key);
}
let readingHealth=false;
async function refreshHealth(){
  if(readingHealth||!state?.daily.health||page!=='home'||document.hidden||modal.open)return;
  const previous=state;
  readingHealth=true;
  try{
    const daily=await api('/ui/health-now');
    if(state!==previous||page!=='home'||modal.open)return;
    if(daily.day!==state.daily.day||!daily.health)return await load();
    const {checked,...before}=state.daily.health,{checked:now,...after}=daily.health;
    if(JSON.stringify(before)!==JSON.stringify(after)||$('#atlasOffline')){
      state.daily=daily;
      Object.assign(state.days.find(x=>x.date===daily.day),{steps:daily.context.steps,sleepMinutes:daily.context.sleepMinutes,bodyBattery:daily.context.bodyBattery});
      render();
    }
  }catch{
    if(state===previous&&page==='home'&&!$('#atlasOffline')){
      const area=$('.metrics');
      if(!area)return;
      area.insertAdjacentHTML('beforebegin','<p class="notice" id="atlasOffline">Atlas is niet bereikbaar. Je ziet het laatst geladen overzicht.</p>');
      for(const note of document.querySelectorAll('.healthNote'))note.textContent='Offline · '+note.textContent;
    }
  }finally{readingHealth=false;}
}
setInterval(refreshHealth,5000);
document.addEventListener('visibilitychange',refreshHealth);

async function sensorPicker(key){
  const target=$('#sensorChoices');
  if(!target)return;
  try{
    const {items,pinned}=await api('/ui/health-options?key='+encodeURIComponent(key));
    if(!target.isConnected)return;
    const likely=items.filter(x=>x.likely);
    target.innerHTML='<h3>Sensor kiezen</h3><p>'+items.length+' sensoren beschikbaar · '+likely.length+' herkend. Kies een bron om de dagstand voor Wrapped te bewaren.</p>'+
      '<input type="search" aria-label="Sensor zoeken" placeholder="Zoek naam of sensor-ID"><div class="sensorPick"></div>'+
      (pinned?btn('use-sensor:'+key+'|','Terug naar automatisch','soft'):'');
    const input=target.querySelector('input'),list=target.querySelector('.sensorPick');
    function filter(){
      const q=input.value.trim().toLowerCase();
      const rows=items.filter(x=>!q?x.likely||x.id===pinned||(!likely.length&&/garmin|iphone|fitbit|health|stap|step/i.test(x.id+' '+x.name)):(x.id+' '+x.name).toLowerCase().includes(q));
      list.innerHTML=rows.slice(0,40).map(x=>{
        const text='<span><b>'+esc(x.name)+'</b><sub>'+esc(x.id)+'</sub></span><strong>'+esc(x.state+' '+x.unit)+'<sub>'+(x.value==null?'Controleer status of eenheid':x.id===pinned?'Gekozen':'Kiezen')+'</sub></strong>';
        return x.value==null?'<div class="haRow">'+text+'</div>':btn('use-sensor:'+key+'|'+x.id,text,'haRow');
      }).join('')||'<p>Geen match. Zoek bijvoorbeeld op Garmin of iPhone. Controleer in Home Assistant of de sensor ingeschakeld is en een getal doorgeeft.</p>';
    }
    input.oninput=filter;filter();
  }catch(e){target.textContent=e.message;}
}
async function useSensor(arg){
  const [key,id]=arg.split('|');
  await api('/ui/choose-sensor',{key,id});
  modal.close();await load();toast(id?'Sensor gekoppeld':'Automatische herkenning aan');
}
