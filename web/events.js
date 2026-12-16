'use strict';
// Afspraken aanpassen, toevoegen wat niet in je agenda stond, en reistijd per agenda.
const asTime=m=>hm(m).replace('.',':');
const refOf=e=>e.id??e.start+'-'+e.end;
const eventAct=(source,e)=>'event:'+encodeURIComponent(source)+'|'+encodeURIComponent(refOf(e));
function findEvent(arg){
  const [s,ref]=arg.split('|').map(decodeURIComponent);
  for(const data of weekSeen.values()){
    const index=data.sources.findIndex(x=>x.id===s),source=data.sources[index],event=source?.events.find(e=>refOf(e)===ref);
    if(event)return {source,event,tone:toneOf(index)};
  }
  return null;
}
const tripSelect=value=>'<select name="trip">'+[...new Set([0,5,10,15,20,25,30,40,45,60,75,90,120,value])].sort((a,b)=>a-b).map(n=>'<option value="'+n+'" '+(n===value?'selected':'')+'>'+(n?duration(n):'Geen')+'</option>').join('')+'</select>';
// Waarom je een afspraak hier niet kunt aanpassen. null = dat kan wel.
function eventLock(s,e){
  if(s.kind==='feed')return 'Dit komt uit een abonnement. De tijd en titel wijzig je bij de bron zelf.';
  if(s.kind==='google'&&!s.owner)return 'Deze agenda is een abonnement of van iemand anders. Je kunt hem hier alleen bekijken.';
  if(!s.edit)return 'allow';
  return {guests:'Aan deze afspraak doen anderen mee. Wijzig hem in Google Agenda, dan zien zij het ook.',type:'Deze soort afspraak wijzig je in Google Agenda.',long:'Deze afspraak duurt langer dan een dag. Wijzig hem in Google Agenda.'}[e.lock]??null;
}
function eventDetail(arg){
  const hit=findEvent(arg);if(!hit)return toast('Deze afspraak is net veranderd. Kijk nog een keer.');
  const {source:s,event:e}=hit,at=span(e),lock=eventLock(s,e),rest=e.kind==='rest',days=at.first===at.last;
  const when=cap(date(at.first,{weekday:'long',day:'numeric',month:'long'}))+(days?'':' tot '+date(at.last,{weekday:'long',day:'numeric',month:'long'}));
  const time=e.allDay?'Hele dag':hm(minuteOf(e.start))+'–'+hm(minuteOf(e.end));
  const tone='<span class="'+hit.tone+'"><i class="dot"></i> '+esc(s.name)+'</span>';
  const trip=rest?'':'<label>Reistijd, enkele reis'+tripSelect(s.trip||0)+'<sub>Geldt voor elke afspraak in '+esc(s.name)+'. Atlas houdt die tijd ervoor en erna vrij.</sub></label>';
  const edit='<label>Titel<input name="title" required maxlength="100" autocomplete="off" value="'+esc(e.title||s.name)+'"></label>'+(e.allDay?'<label>Dag<input type="date" name="date" required value="'+at.first+'"></label>':
    '<label>Dag<input type="date" name="date" required value="'+at.first+'"></label><div class="two keep"><label>Van<input type="time" name="from" required value="'+asTime(minuteOf(e.start))+'" data-was="'+asTime(minuteOf(e.start))+'"></label>'+(rest?'':'<label>Tot<input type="time" name="to" required value="'+asTime(minuteOf(e.end))+'"></label>')+'</div>');
  show(e.title||s.name,'<p>'+tone+'</p>'+(lock?line('Wanneer',when)+line('Tijd',time)+(lock==='allow'?'<div class="hint gap"><p>Atlas mag je eigen afspraken nog niet aanpassen.</p>'+btn('planning-on',icon('calendar')+'Aanpassen toestaan','soft')+'</div>':'<p class="gap">'+lock+'</p>'):
    e.series?'<p>Deze afspraak herhaalt zich. Je wijzigt alleen deze ene keer.</p>':'')+
    '<form id="event" data-ref="'+esc(arg)+'">'+(lock?'':edit)+trip+'<div class="actions"><button class="'+(lock?'soft':'primary')+'">Opslaan</button>'+(lock?'':btn('event-drop:'+arg,'Verwijderen','danger'))+'</div></form>');
}

// Redenen waarom iets niet uitkomt. Bij de eerste vier is die tijd bezet, bij de laatste twee houdt Atlas de rest van de dag vrij.
const reasons=[['Vergadering','event'],['Werk','event'],['Afspraak','event'],['Iets anders','event'],['Te moe','rest'],['Ziek','rest']];
// Op een andere dag begint een nieuwe afspraak standaard om 18.00, vandaag op het volgende halve uur.
const nextStart=d=>d&&d!==state.now?1080:Math.min(1380,Math.ceil((minuteOf(Date.now())+1)/30)*30);
function whenFields(d,from,to){
  const homes=(knownSchedule(shownWeek())?.sources??[]).filter(s=>s.edit&&s.kind==='google'),last=pref('eventhome');
  return '<label>Dag<input type="date" name="date" required min="'+state.now+'" value="'+d+'"></label><div class="two keep"><label>Van<input type="time" name="from" required value="'+asTime(from)+'" data-was="'+asTime(from)+'"></label><label data-busy>Tot<input type="time" name="to" required value="'+asTime(to%1440)+'"></label></div>'+
    (homes.length?'<label data-busy>Zet in<select name="home"><option value="atlas">Alleen in Atlas</option>'+homes.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===last?'selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>':'');
}
// Een gewone afspraak. Dag en tijd staan al goed als je ze in de agenda aanwees.
function newForm({date:d,from,to}={}){
  eventBefore=null;d??=state.daily.day<state.now?state.now:state.daily.day;from??=nextStart(d);to??=from+60;
  const long=[...new Set([30,60,90,120,to-from])].sort((a,b)=>a-b);
  show('Nieuwe afspraak','<form id="busy"><label>Wat ga je doen?<input name="title" maxlength="80" autocomplete="off" autofocus placeholder="Bijvoorbeeld tandarts"></label>'+
    picks('long',long.map(n=>[n,duration(n)]),to-from).replaceAll(' required','')+whenFields(d,from,to)+'<div class="actions"><button class="primary">Toevoegen</button></div></form>');
}
// Zonder challenge is dit gewoon iets wat ertussen komt. 'x' zegt welke challenge er moet wijken en wanneer die stond.
function reasonForm(x={}){
  const r=x.routine&&(pageData.week?.routines.find(i=>i.id===x.routine)??routine(x.routine));
  const from=x.at??nextStart(x.date),to=Math.min(1439,from+Math.max(60,r?.minutes??60));
  show(r?'Waarom komt het niet uit?':'Wat komt ertussen?',(r?'<p>'+esc(r.label)+' stond '+(x.at==null?'':'om '+hm(x.at)+' ')+'op '+date(x.date,{weekday:'long',day:'numeric',month:'long'})+'. Atlas zoekt een ander moment.</p>':'')+
    '<form id="busy" data-routine="'+esc(x.routine)+'" data-day="'+(x.date??'')+'" data-booked="'+(x.booked?1:'')+'" data-key="'+esc(x.key)+'">'+picks('why',reasons.map(([name])=>[name,name]),'Vergadering')+
    '<label>Omschrijving (optioneel)<input name="title" maxlength="80" autocomplete="off" placeholder="Bijvoorbeeld overleg met je projectgroep"></label>'+
    whenFields(x.date??state.daily.day,from,to)+
    '<p data-rest hidden>Atlas plant de rest van die dag niets meer. Je verliest geen XP.</p><div class="actions"><button class="primary">'+(r?'Zoek een ander moment':'Toevoegen')+'</button></div></form>');
}
const isRest=name=>reasons.find(x=>x[0]===name)?.[1]==='rest';

// Je week met alles erin: doelen, planning en agenda.
async function weekFacts(d){
  const week=mondayOf(d),[data,schedule]=await Promise.all([api('/ui/week-plan?week='+week),getSchedule(week)]);
  return {data,schedule};
}
const bookedRows=(data,d,skip='')=>data.planned.filter(p=>p.date===d&&p.action==='accept'&&p.routine!==skip).map(p=>weekBlock(data,p)).filter(Boolean);
// Vanaf hoe laat Atlas op een dag iets mag plannen.
const dayStart=(d,now)=>d===now?Math.max(480,Math.ceil((minuteOf(Date.now())+10)/15)*15):540;
// Zoekt een nieuw moment in dezelfde week: eerst die dag zelf, dan de dagen erna en daarna ervoor.
function newSpot(data,schedule,r,d){
  const free=data.days.map(x=>x.date).filter(x=>x>=data.now&&(r.cadence!=='day'||x===d)&&!data.planned.some(p=>p.routine===r.id&&p.date===x&&x!==d));
  const order=[...free.filter(x=>x>=d),...free.filter(x=>x<d).reverse()];
  for(const day of order){
    const rows=eventsOf(schedule,day);
    if(rows.some(e=>e.kind==='rest'))continue;
    const best=bestStart([...rows,...bookedRows(data,day,r.id)],r,dayStart(day,data.now));
    if(best)return {date:day,at:best.at};
  }
  return null;
}
const spotText=s=>(s.date===state.now?'vandaag':date(s.date,{weekday:'long'}))+' om '+hm(s.at);
const shownWeek=()=>page==='week'?planWeek():state.daily.week.week;
// Haalt je agenda opnieuw op na een wijziging. Pas daarna sluit het venster, zodat alles in één keer klopt.
async function agendaChanged(){
  weekAsked.clear();
  await getSchedule(shownWeek()).catch(()=>{});
  modal.close();await load();
}
// Past een geplande challenge niet meer door wat je net wijzigde, dan stelt Atlas een ander moment voor.
async function checkClash(d){
  const {data,schedule}=await weekFacts(d);
  for(const p of data.planned.filter(p=>p.date===d&&p.date>=data.now&&p.action==='accept'&&p.at)){
    const r=data.routines.find(x=>x.id===p.routine),block=r&&weekBlock(data,p),hit=block&&clashWith(eventsOf(schedule,d),r,block.from);
    if(!hit)continue;
    const spot=newSpot(data,schedule,r,d);
    show(r.label+' past niet meer','<p>Om '+hm(block.from)+' valt deze challenge samen met '+esc(hit.title)+(r.travel?', als je de reistijd meetelt':'')+'.</p><p>'+(spot?cap(spotText(spot))+' kan het wel.':'Deze week is er geen ander vrij moment meer.')+'</p><div class="actions">'+
      (spot?btn('spot:'+[d,r.id,spot.date,spot.at].join('|'),'Verplaatsen','primary'):btn('week-off:'+d+'|'+r.id,'Van planning halen','primary'))+btn('close','Laten staan','ghost')+'</div>');
    return true;
  }
  return false;
}
let eventBefore=null;
async function saveEvent(body,message){
  await api('/ui/event',body);
  await agendaChanged();
  toast(message,eventBefore?'event-undo':undefined,'Ongedaan maken');
  if(body.date&&body.action!=='remove')await checkClash(body.date);
}
Object.assign(handlers,{
  event:eventDetail,
  'event-new'(d){eventBefore=null;reasonForm(d?{date:d}:{});},
  // arg: dag|challenge|minuut|gepland of voorstel|sleutel van het voorstel
  'event-busy'(arg){const [d,id,at,booked,key='']=arg.split('|');reasonForm({date:d,routine:id,at:at===''?null:Number(at),booked:booked==='1',key});},
  'event-drop'(arg){
    const hit=findEvent(arg);if(!hit)return;
    show('Afspraak verwijderen?','<p>'+esc(hit.event.title||hit.source.name)+(hit.source.kind==='google'&&!demo?' verdwijnt ook uit Google Agenda. Daar staat hij nog een tijd in de prullenbak.':' verdwijnt uit Atlas.')+(hit.event.series?' Alleen deze ene keer.':'')+'</p><div class="actions">'+btn('event-gone:'+arg,'Verwijderen','danger')+btn('event:'+arg,'Terug','ghost')+'</div>');
  },
  async 'event-gone'(arg){
    const hit=findEvent(arg);if(!hit)return;
    eventBefore=null;await saveEvent({action:'remove',source:hit.source.id,id:hit.event.id},'Afspraak verwijderd');
  },
  async 'event-undo'(){const back=eventBefore;eventBefore=null;if(back)await saveEvent(back,'Staat weer zoals het was');},
  async 'event-move'(arg){
    const [d,id]=arg.split('|'),{data,schedule}=await weekFacts(d),r=data.routines.find(x=>x.id===id),spot=r&&newSpot(data,schedule,r,d);
    if(!spot)return toast('Deze week is er geen vrij moment meer voor '+(r?.label??'deze challenge')+'.');
    await handlers.spot([d,id,spot.date,spot.at].join('|'));
  },
  async spot(arg){
    const [d,id,to,at]=arg.split('|');
    await api('/ui/moment',{date:d,routine:id,to,at:asTime(Number(at))});
    modal.close();await load();toast('Staat nu '+spotText({date:to,at:Number(at)})+inGoogle());
  }
});
submits.event=async(b,f)=>{
  const hit=findEvent(f.dataset.ref);if(!hit)throw Error('Deze afspraak is net veranderd. Sluit dit venster en kijk nog een keer.');
  const {source:s,event:e}=hit,at=span(e),trip=b.trip===undefined?s.trip||0:Number(b.trip),moved=trip!==(s.trip||0);
  if(moved)await api('/ui/trip',{source:s.id,minutes:trip});
  const was={title:e.title||s.name,date:at.first,...(e.allDay?{}:{from:asTime(minuteOf(e.start)),to:asTime(minuteOf(e.end))})};
  const next={...b};delete next.trip;
  const changed=b.date!==undefined&&Object.keys(next).some(k=>next[k]!==was[k]);
  if(!changed){if(moved){await agendaChanged();toast('Reistijd opgeslagen');if(at.first>=state.now)await checkClash(at.first);}else modal.close();return;}
  const base={action:'change',source:s.id,id:e.id,...(e.kind?{kind:e.kind}:{})};
  // Naar Google gaat alleen wat je echt wijzigt: de titel, de tijd of allebei.
  const times=['date','from','to'],keep=s.kind==='own'?Object.keys(next):[...(next.title===was.title?[]:['title']),...(times.some(k=>next[k]!==was[k])?times.filter(k=>k in next):[])];
  const part=o=>Object.fromEntries(keep.map(k=>[k,o[k]]));
  eventBefore={...base,...part(was)};
  await saveEvent({...base,...part(next)},'Opgeslagen'+(s.kind==='google'&&!demo?', ook in Google Agenda':''));
};
submits.busy=async(b,f)=>{
  const {routine:id,day:old,booked,key}=f.dataset,rest=isRest(b.why),name=b.title.trim(),title=!b.why?name||'Afspraak':name?(b.why==='Iets anders'?'':b.why+': ')+name:b.why==='Iets anders'?'Bezet':b.why;
  const home=rest?'atlas':b.home??'atlas';
  if(b.home&&!rest)set('eventhome',b.home);
  const made=await api('/ui/event',{action:'add',source:home,date:b.date,from:b.from,title,...(home==='atlas'?{kind:rest?'rest':'event'}:{}),...(rest?{}:{to:b.to})});
  eventBefore=null;
  if(!id){
    await agendaChanged();
    if(made?.id)eventBefore={action:'remove',source:home,id:made.id};
    toast(rest?'Atlas houdt de rest van die dag vrij':title+' staat in je agenda'+(home!=='atlas'&&!demo?' · ook in Google':''),eventBefore?'event-undo':undefined,'Ongedaan maken');
    await checkClash(b.date);return;
  }
  if(key&&draft.moved)delete draft.moved[key];
  weekAsked.clear();
  const {data,schedule}=await weekFacts(old),r=data.routines.find(x=>x.id===id),spot=newSpot(data,schedule,r,old);
  if(booked)await (spot?api('/ui/moment',{date:old,routine:id,to:spot.date,at:asTime(spot.at),reason:title}):api('/v1/checkin',{date:old,routine:id,action:'undo',reason:title}));
  modal.close();await load();
  if(booked)toast(spot?r.label+' staat nu '+spotText(spot)+inGoogle():'Geen vrij moment meer deze week. '+r.label+' is van je planning.');
  else toast(spot?'Genoteerd. Atlas zoekt een ander moment.':'Genoteerd. Deze week is er geen vrij moment meer.');
};
// Verschuif je het begin, dan schuift het einde mee. Bij moe of ziek zijn begin en dag genoeg.
document.addEventListener('change',e=>{
  const f=e.target.closest('#event,#busy');if(!f)return;
  const toMin=v=>{const [h,m]=v.split(':').map(Number);return h*60+m;};
  if(e.target.name==='from'&&f.elements.to&&e.target.value&&e.target.dataset.was&&f.elements.to.value){
    f.elements.to.value=asTime((toMin(f.elements.to.value)+toMin(e.target.value)-toMin(e.target.dataset.was)+2880)%1440);
    e.target.dataset.was=e.target.value;
  }
  // De knoppen voor de duur en de eindtijd volgen elkaar.
  if(f.elements.long&&f.elements.from.value){
    if(e.target.name==='long')f.elements.to.value=asTime((toMin(f.elements.from.value)+Number(e.target.value))%1440);
    else if(f.elements.to.value){const n=(toMin(f.elements.to.value)-toMin(f.elements.from.value)+1440)%1440;for(const r of f.elements.long)r.checked=Number(r.value)===n;}
  }
  if(e.target.name==='why'){
    const rest=isRest(e.target.value);
    for(const el of f.querySelectorAll('[data-busy]')){el.hidden=rest;for(const i of el.querySelectorAll('input,select'))i.disabled=rest;}
    f.querySelector('[data-rest]').hidden=!rest;
    // Moe of ziek op een andere dag geldt meestal voor de hele dag.
    if(rest&&f.elements.date.value>state.now)f.elements.from.value=f.elements.from.dataset.was='08:00';
  }
});
