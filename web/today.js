'use strict';
// Vandaag: advies, dagtijdlijn, challenges en gezondheid. Het advies komt uit regels, niet uit een taalmodel.
const hm=m=>String(Math.floor(m/60)%24).padStart(2,'0')+'.'+String(m%60).padStart(2,'0');
const duration=m=>m<60?m+' min':Math.floor(m/60)+' u'+(m%60?' '+m%60+' min':'');
const hours=m=>num(Math.round(m/30)/2)+' uur';
const minuteOf=t=>{const [h,m]=clock(t).split('.').map(Number);return h*60+m;};
const routine=id=>state.daily.week.routines.find(r=>r.id===id)??pageData.quest?.items.find(r=>r.id===id);
const isToday=()=>state.daily.day===state.now;
const modeName={busy:'Drukke week',normal:'Gewone week',quiet:'Rustige week'};
let alternative=0,alternativeDay='',dayFailed='';

// Afspraken van één dag in minuten vanaf middernacht. null = nog niet opgehaald.
function dayEvents(d){
  const data=knownSchedule(state.daily.week.week);
  return data&&eventsOf(data,d);
}
function eventsOf(data,d){
  return data.sources.flatMap((s,i)=>s.events.map(e=>({...e,...span(e),title:e.title||s.name,name:s.name,busy:s.busy&&!e.free,tone:toneOf(i),act:eventAct(s.id,e),fixed:Boolean(e.allDay||e.kind==='rest'||eventLock(s,e)),trip:e.kind==='rest'?0:s.trip||0})))
    .filter(e=>e.first<=d&&e.last>=d)
    .map(e=>({...e,from:e.allDay||e.first<d?0:minuteOf(e.start),to:e.allDay||e.last>d?1440:minuteOf(e.end)||1440,
      before:e.allDay||e.first<d?0:e.trip,after:e.allDay||e.last>d?0:e.trip}))
    .sort((a,b)=>a.from-b.from||b.to-a.to);
}
// Je eigen notities tellen niet als agenda: zonder koppeling weet Atlas niet wanneer je vrij bent.
const readable=data=>Boolean(data?.sources.some(s=>!s.failed&&s.kind!=='own'));
const hasAgenda=()=>readable(knownSchedule(state.daily.week.week));
const resting=d=>dayEvents(d)?.find(e=>e.kind==='rest');
function planned(){
  return state.daily.current.filter(x=>x.action==='accept'&&x.at).map(x=>{
    const r=routine(x.routine),[h,m]=x.at.split(':').map(Number),from=h*60+m;
    return r&&{mine:true,id:r.id,title:r.label,tone:skillClass(r.skill),todo:x.note||r.task,from,to:Math.min(1440,from+r.minutes),...around(r),busy:true};
  }).filter(Boolean);
}
function freeSlots(){
  const d=state.daily.day;
  if(d<state.now||!hasAgenda())return [];
  return gaps(taken([...dayEvents(d),...planned()]),dayStart(d,state.now),1350);
}
function proposals(){
  const d=state.daily;
  if(d.day<state.now||resting(d.day))return [];
  const slots=freeSlots(),out=[[],[],[]];
  for(const id of d.suggestions){
    const r=routine(id);if(!r)continue;
    const fits=fitting(slots,r).slice(0,3);
    // Een kwartier lucht na je vorige afspraak als daar ruimte voor is.
    fits.forEach((slot,i)=>out[i].push({r,at:startIn(slot,r,i?15:0),slot}));
    if(!fits.length)out[0].push({r});
  }
  return out.flat();
}
function proposal(){
  const list=proposals();
  if(alternativeDay!==state.daily.day){alternative=0;alternativeDay=state.daily.day;}
  return list.length?{...list[alternative%list.length],count:list.length}:null;
}

function advice(p){
  const d=state.daily,c=d.context,done=d.current.filter(x=>x.action==='done');
  if(d.day<state.now)return done.length?'Op deze dag rondde je '+done.length+(done.length===1?' challenge':' challenges')+' af. Dat leverde '+num(done.reduce((n,x)=>n+x.xp,0))+' XP op.':'Op deze dag staat niets afgevinkt. Klopt dat niet? Je kunt een challenge hieronder nog afronden.';
  const out=[],hour=minuteOf(Date.now())/60,name=pref('name');
  if(isToday()){
    out.push((hour<6?'Goedenacht':hour<12?'Goedemorgen':hour<18?'Goedemiddag':'Goedenavond')+(name?' '+name.split(' ')[0]:'')+'.');
    if(d.lighter)out.push(c.energy!=null?'Je gaf aan dat je weinig energie hebt. Eén lichte challenge is vandaag genoeg.':d.reasons.includes('short_sleep')?'Je nacht was kort, dus één lichte challenge is vandaag genoeg.':'Je Body Battery is laag, dus één lichte challenge is vandaag genoeg.');
    else if(c.sleepMinutes>=450)out.push('Je hebt goed geslapen.');
  }else out.push('Je kijkt vooruit naar '+date(d.day,{weekday:'long'})+'.');
  const rest=resting(d.day);
  if(rest){out.push(rest.title.startsWith('Ziek')?'Je bent ziek. Rust gaat voor, dus Atlas plant niets meer.':'Je doet het rustig aan. Atlas plant de rest van de dag niets meer.');return out.join(' ');}
  const long=freeSlots().filter(([a,b])=>b-a>=60).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
  if(p?.slot)out.push('Je bent vrij van '+hm(p.slot[0])+' tot '+hm(p.slot[1])+(p.r.travel?', ook met de reistijd erbij.':'.'));
  else if(p)out.push('Dit is een goede volgende stap.');
  else if(d.accepted.length)out.push(d.accepted.length===1?'Er staat één challenge op je planning.':'Er staan '+d.accepted.length+' challenges op je planning.');
  else if(done.length)out.push('Je ligt op schema voor deze week. Meer hoeft niet.');
  else out.push('Er zijn geen open suggesties. Neem gerust tijd voor jezelf.');
  if(long&&!p?.slot&&isToday()&&!d.accepted.length&&!done.length)out.push('Je bent nog vrij van '+hm(long[0])+' tot '+hm(long[1])+'.');
  const next=state.days.find(x=>x.date===dayadd(d.day,1));
  if(isToday()&&next?.busy>=480)out.push('Morgen wordt druk, met '+hours(next.busy)+' aan afspraken.');
  return out.join(' ');
}
const lowerFirst=s=>/^[A-Z][a-zé]/.test(s)?s.charAt(0).toLowerCase()+s.slice(1):s;
function atlasCard(){
  const d=state.daily,c=d.context,p=proposal(),past=d.day<state.now;
  const chip=(good,text)=>'<span class="chip"><i class="dot" style="--tone:'+(good?'var(--good)':'var(--warn)')+'"></i>'+text+'</span>';
  const next=state.days.find(x=>x.date===dayadd(d.day,1));
  const chips=[c.sleepMinutes!=null&&chip(c.sleepMinutes>=420,'Slaap '+duration(c.sleepMinutes)),c.bodyBattery!=null&&chip(c.bodyBattery>=50,'Body Battery '+c.bodyBattery),
    d.week.knownDays>0&&chip(d.week.mode!=='busy',modeName[d.week.mode]),isToday()&&next?.busy>0&&chip(next.busy<480,'Morgen '+hours(next.busy)+' gepland')].filter(Boolean).join('');
  const go=!p?'':p.at!=null?btn('plan:'+p.r.id+'|'+hm(p.at).replace('.',':'),'Inplannen om '+hm(p.at),'primary go'):btn('accept:'+p.r.id,'Op mijn planning','primary go');
  const calm=d.overrides?.energy!=null&&pref('calm');
  return '<section class="panel atlas"><div class="atlasHead">'+orb+'<div><b>Atlas</b><sub>Bijgewerkt om '+clock(state.loaded)+'</sub></div>'+(past?'':btn('why','Waarom?','ghost'))+'</div><p class="say">'+esc(advice(p))+'</p>'+
    (chips?'<div class="chips">'+chips+'</div>':'')+
    (p?btn('task:'+p.r.id,tile(p.r.skill)+'<span><b>'+esc(p.r.label)+'</b><sub>'+(p.at!=null?hm(p.at)+'–'+hm(p.at+p.r.minutes)+(p.r.travel?' · vertrek '+hm(p.at-p.r.travel):''):duration(p.r.minutes))+' · +'+p.r.xp+' XP '+esc(p.r.skill)+'</sub></span>','proposal'):'')+
    (past?'':'<div class="actions">'+go+(p&&p.count>1?btn('alternative','Alternatief','soft'):'')+(p?btn('event-busy:'+[d.day,p.r.id,p.at??'',0].join('|'),'Kan niet','soft'):'')+(isToday()?btn('calm',calm?'Toch gewoon':'Rustig aan',p?'ghost':'soft'):'')+'</div>')+
    (evening()&&pref('closed')!==state.now?btn('close-day',icon('moon')+'<span>Dag afsluiten<sub>Kijk terug en zet morgen klaar</sub></span>'+icon('right'),'closeDay'):'')+'</section>';
}
// Waarom dit advies: elke factor als balk, met in woorden wat Atlas ermee doet.
function why(){
  const d=state.daily,w=d.week,c=d.context,p=proposal(),seen=p&&d.insights.find(i=>i.id===p.r.id);
  const energy=c.energy??d.overrides?.energy??c.bodyBattery;
  const bar=(label,v,max,text,low)=>'<div class="factor'+(low?' low':'')+'"><span><b>'+esc(label)+'</b><sub>'+(low?'Let op · ':'')+esc(text)+'</sub></span>'+meter(v,max,label)+'</div>';
  show('Waarom dit advies?','<p>Atlas volgt vaste regels met je eigen gegevens. Er gaat niets naar een taalmodel.</p><div class="factors">'+
    (w.knownDays?bar('Agenda deze week',w.busyMinutes,40*60,hours(w.busyMinutes)+' · '+(w.choice?'jouw keuze: '+choiceName[w.choice]:{busy:'druk, dus lagere weekdoelen',normal:'gewone week',quiet:'rustig, dus ruimere weekdoelen'}[w.mode]),w.mode==='busy'):line('Agenda','Niet gekoppeld'))+
    (energy!=null?bar('Energie',energy,100,energy+' van 100 · '+(d.lighter?'hooguit één lichte challenge':'geen reden om het rustiger aan te doen'),d.lighter):line('Energie',d.lighter?'Laag':'Geen meting'))+
    (c.sleepMinutes!=null?bar('Slaap',c.sleepMinutes,480,duration(c.sleepMinutes)+(c.sleepMinutes<360?' · kort, dus rustiger':''),c.sleepMinutes<360):'')+
    (p?bar(p.r.label,p.r.count,Math.max(1,p.r.target),p.r.count+' van '+p.r.target+' deze week · nog '+Math.max(0,p.r.target-p.r.count)+' te gaan'):'')+
    (seen?.samples>=4?bar('Jouw keuzes in 8 weken',seen.done,seen.samples,seen.done+' van '+seen.samples+' keer gedaan'):'')+'</div>'+
    (p?.slot?line('Vrije tijd',hm(p.slot[0])+' tot '+hm(p.slot[1])):'')+
    '<p class="gap">Je eigen energie uit de check-in gaat altijd voor op Body Battery en slaap.</p>'+btn('checkin','Check-in invullen','soft'));
}

function taskRow(r){
  const d=state.daily,now=d.current.find(x=>x.routine===r.id),a=now?.action,ok=a==='done',u=units[r.verify?.metric];
  const note=ok?(now.via?'<span class="good">Geverifieerd · '+esc(now.via)+'</span>':'<span class="good">Voltooid</span>'):
    a==='accept'?'Gepland'+(now.at?' om '+now.at.replace(':','.'):'')+(now.note?' · '+esc(now.note):''):a==='defer'?'Uitgesteld':a==='skip'?'Overgeslagen':
    r.proof?.value!=null&&r.verify.min>1?num(r.proof.value)+' van '+num(r.verify.min)+' '+u:r.cadence==='week'?weekCount(r):duration(r.minutes);
  const boss=r.boss?'<span class="bossTag'+(r.reached?' won':'')+'">'+icon(r.reached?'check':'bolt')+(r.reached?'Weekbaas verslagen':'Weekbaas · +100 XP')+'</span>':'';
  return '<div class="task '+(ok?'isDone':'')+'" data-flip="task-'+esc(r.id)+'">'+btn('done:'+r.id,'<i>'+icon('check')+'</i>','tick',(ok?'Heropen ':'Voltooi ')+r.label,pressed(ok)+(d.day>state.now?' disabled':''))+
    btn('task:'+r.id,'<span><b>'+esc(r.label)+'</b>'+boss+'<sub class="'+skillClass(r.skill)+'"><i class="dot"></i>'+esc(r.skill)+' · '+note+'</sub></span><span class="xp">+'+r.xp+'</span>','taskMain')+'</div>';
}
const taskAction=id=>state.daily.current.find(x=>x.routine===id&&x.action!=='undo')?.action;
const taskRows=()=>state.daily.week.routines.filter(r=>r.cadence==='day'||state.daily.suggestions.includes(r.id)||taskAction(r.id));
function taskList(){
  const d=state.daily,action=taskAction,rows=taskRows();
  const order=r=>({done:3,skip:2,defer:2,accept:0}[action(r.id)]??1);
  rows.sort((a,b)=>order(a)-order(b));
  const done=d.current.filter(x=>x.action==='done'),rest=d.week.routines.length-rows.length;
  return '<section class="panel tasks"><h3><span>Challenges <small class="mono" data-roll="tasks">'+done.length+'/'+rows.length+'</small></span><small class="mono"><span data-roll="dayxp">'+num(done.reduce((n,x)=>n+x.xp,0))+'</span> XP</small></h3>'+
    (rows.map(taskRow).join('')||'<p>Geen challenges voor deze dag.</p>')+
    btn('page:quest',rest>0?'Nog '+rest+' andere deze week':'Alle challenges','ghost')+'</section>';
}

// Reistijd en omkleden als gearceerde rand boven en onder een blok.
function tripMarks(r,y){
  const mark=(a,b)=>b-a<5||a<0?'':'<i class="trip '+r.tone+'" style="top:'+y(a)+'px;height:'+(y(b)-y(a)-2)+'px;left:'+100*r.lane/r.lanes+'%;width:calc('+100/r.lanes+'% - 3px)"></i>';
  return mark(r.from-(r.before||0),r.from)+mark(r.to,Math.min(1440,r.to+(r.after||0)));
}
function lanes(rows){
  let group=[],end=-1;
  const flush=()=>{const n=Math.max(...group.map(g=>g.lane))+1;for(const g of group)g.lanes=n;group=[];end=-1;};
  for(const r of rows){
    if(group.length&&r.from>=end)flush();
    const used=new Set(group.filter(g=>g.to>r.from).map(g=>g.lane));
    r.lane=0;while(used.has(r.lane))r.lane++;
    group.push(r);end=Math.max(end,r.to);
  }
  if(group.length)flush();
  return rows;
}
function dayPanel(){
  const d=state.daily.day,all=dayEvents(d),p=proposal();
  const head=(text='')=>'<section class="panel day"><h3>'+(isToday()?'Dagplanning':'Planning')+'<small>'+text+'</small></h3>';
  if(!all)return head()+'<p>'+(dayFailed?esc(dayFailed):'Agenda ophalen…')+'</p></section>';
  const own=planned(),offered=p?.at!=null?[{mine:true,offer:true,id:p.r.id,title:p.r.label,tone:skillClass(p.r.skill),todo:p.r.task,from:p.at,to:p.at+p.r.minutes,...around(p.r)}]:[];
  if(!knownSchedule(state.daily.week.week).sources.length&&!own.length)
    return head()+'<p>Koppel je agenda. Dan zoekt Atlas zelf een vrij moment voor je challenges.</p>'+btn('page:agendas',icon('calendar')+'Agenda koppelen','soft')+'</section>';
  const whole=all.filter(e=>e.allDay),timed=all.filter(e=>!e.allDay);
  const rows=lanes([...timed,...own,...offered].sort((a,b)=>a.from-b.from||b.to-a.to));
  const now=isToday()?minuteOf(Date.now()):null,free=freeSlots().reduce((n,[a,b])=>n+b-a,0);
  // 's Nachts begint de dag niet bij nu, anders krijg je uren leegte boven je eerste afspraak.
  const start=Math.min(8,now==null||now<360?8:Math.floor(now/60),...rows.map(r=>Math.floor(r.from/60))),stop=Math.max(22,now==null?0:Math.ceil((now+1)/60),...rows.map(r=>Math.ceil(r.to/60)));
  const size=innerWidth<1240?46:Math.max(34,Math.min(72,Math.floor((innerHeight-(demo||localMode?526:494)-(whole.length?52:0))/(stop-start))));
  const y=m=>Math.round((m-start*60)*size/60),time=r=>hm(r.from)+'–'+(r.to===1440?'24.00':hm(r.to));
  const past=r=>d<state.now||(now!=null&&r.to<=now);
  const block=r=>{
    const height=Math.max(22,y(r.to)-y(r.from)-3),cls='block'+(past(r)?' past':'')+(height<40?' flat':'')+' '+r.tone+(r.mine?' mine'+(r.offer?'':' booked'):' ev');
    const css='style="top:'+y(r.from)+'px;height:'+height+'px;left:'+100*r.lane/r.lanes+'%;width:calc('+100/r.lanes+'% - 3px)"';
    const text='<b>'+esc(r.title)+'</b><time>'+(height<40?hm(r.from):time(r)+(r.offer?' · voorstel':''))+'</time>';
    return tripMarks(r,y)+btn(r.mine?'task:'+r.id:r.act,text,cls,'',css);
  };
  const grid='<div class="tl" data-from="'+start+'" data-to="'+stop+'" data-size="'+size+'" style="height:'+(y(stop*60)+8)+'px">'+Array.from({length:stop-start+1},(_,i)=>'<div class="hour" style="top:'+i*size+'px"><span>'+hm((start+i)*60)+'</span></div>').join('')+
    rows.map(block).join('')+(now!=null&&now>=start*60?'<div class="nowLine" style="top:'+y(now)+'px"></div>':'')+'</div>';
  const at=m=>100*Math.max(0,Math.min(1,(m-start*60)/((stop-start)*60)));
  const later=rows.filter(r=>!past(r)||d<state.now),gone=rows.length-later.length;
  const line=r=>{
    const live=now!=null&&r.from<=now&&r.to>now&&!r.mine;
    const text='<time>'+hm(r.from)+'</time><span>'+(live?'<span class="nowTag">Nu</span>':'')+'<b>'+esc(r.title)+'</b><sub>'+(r.mine?(r.offer?'Voorstel · ':'')+(r.before?'vertrek '+hm(r.from-r.before)+' · ':'')+esc(r.todo):r.title===r.name?'tot '+(r.to===1440?'24.00':hm(r.to)):esc(r.name))+(live?' · nog '+duration(r.to-now):'')+'</sub></span><small>'+duration(r.to-r.from)+'</small>';
    return btn(r.mine?'task:'+r.id:r.act,text,'dayRow '+r.tone+(live?' now':'')+(r.mine?' mine'+(r.offer?'':' booked'):''));
  };
  const list='<div class="dayRows"><div class="strip" aria-hidden="true">'+rows.map(r=>'<i class="'+r.tone+(r.mine?' mine':'')+'" style="left:'+at(r.from)+'%;width:'+(at(r.to)-at(r.from))+'%"></i>').join('')+(now!=null&&now>=start*60?'<u style="left:'+at(now)+'%"></u>':'')+
    '</div><div class="stripHours">'+Array.from({length:stop-start+1},(_,i)=>start+i).filter((h,i,all)=>!i||i===all.length-1||h%4===0&&i>1&&i<all.length-2).map(h=>'<span style="left:'+100*(h-start)/(stop-start)+'%">'+h+'</span>').join('')+'</div>'+
    later.map(line).join('')+(later.length?'':'<p>'+(rows.length?'Je afspraken voor vandaag zitten erop.':'Geen afspraken op deze dag.')+'</p>')+(gone?'<sub>'+gone+' eerder vandaag</sub>':'')+'</div>';
  return head(timed.length+(timed.length===1?' afspraak':' afspraken')+(free?' · '+duration(free)+' vrij':''))+(whole.length?'<div class="chips modulebar">'+whole.map(e=>btn(e.act,esc(e.title),'chip '+e.tone)).join('')+'</div>':'')+grid+list+
    '<div class="actions">'+btn('page:planner','Hele week','ghost')+(d<state.now?'':btn('event-new:'+d,icon('plus')+'Er komt iets tussen','ghost'))+'</div></section>';
}
async function dayLoad(){
  const week=state.daily.week.week,had=knownSchedule(week);
  try{
    const data=await getSchedule(week);
    if(data!==had&&page==='home'&&state?.daily.week.week===week){dayFailed='';render(false);}
  }catch(e){if(state&&page==='home'&&dayFailed!==e.message){dayFailed=e.message;render(false);}}
}

function healthPanel(){
  const d=state.daily,c=d.context;
  const rows=[['battery','Body Battery',c.bodyBattery,'/ 100'],['moon','Slaap',c.sleepMinutes,''],['steps','Stappen',c.steps,'/ 10.000'],['calendar','Agenda',c.busyMinutes!=null?duration(c.busyMinutes):null,'']];
  return '<section class="panel health"><h3>Gezondheid'+btn('checkin','Check-in','ghost')+'</h3><div class="metrics">'+rows.map(([k,label,value,unit],i)=>liveTile(d,k,label,value,unit,i)).join('')+'</div></section>';
}
function weekPanel(){
  const top=Math.max(1,...state.days.map(x=>x.xp)),w=state.daily.week.routines;
  const bar=x=>btn('pick:'+x.date,'<span>'+(x.xp?num(x.xp):'')+'</span><i><b style="height:'+100*x.xp/top+'%"></b></i>'+date(x.date,{weekday:'short'}),x.date===state.daily.day?'today':'',longDate(x.date)+' · '+num(x.xp)+' XP');
  return '<section class="panel"><h3>Week '+weekNumber(state.daily.day)+'<span class="tag">'+weekName(state.daily.week)+'</span></h3><div class="bars7">'+state.days.map(bar).join('')+'</div>'+
    '<div class="trio"><div><b>'+num(state.days.reduce((n,x)=>n+x.xp,0))+'</b>XP</div><div><b>'+state.days.reduce((n,x)=>n+x.done,0)+'</b>Voltooid</div><div><b>'+onTarget(w)+'/'+w.filter(r=>r.target).length+'</b>Weekdoelen</div></div>'+btn('week-open:','Weekplan','ghost')+'</section>';
}
// Vanaf vrijdag: volgende week plannen. Aan het begin van de week: terugkijken op de vorige.
function weekNotes(){
  const note=(act,k,title,text)=>btn(act,'<i class="tile">'+icon(k)+'</i><span><b>'+title+'</b><sub>'+text+'</sub></span>'+icon('right'),'panel noteCard');
  if(!isToday())return '';
  const google=state.planning?.error==='consent'?note('planning-on','calendar','Google Agenda vraagt toestemming','Je planning komt er nu niet in. Verbind opnieuw'):'';
  return google+(state.planNext?note('week-open:'+state.planNext,'week','Plan week '+weekNumber(state.planNext),'Atlas heeft een voorstel voor je klaar'):'')+
    (state.recap&&pref('recap')!==state.recap.key?note('recap:week|'+state.recap.key,'play','Week '+weekNumber(state.recap.key)+' zit erop','Je verdiende '+num(state.recap.xp)+' XP. Bekijk je terugblik'):'');
}
function goalsPanel(){
  const rows=state.goals.slice().sort((a,b)=>(a.status==='done')-(b.status==='done')).slice(0,3);
  return '<section class="panel goals"><h3>Jaardoelen'+btn('page:season',rows.length?'Alle doelen':'Doel kiezen','ghost')+'</h3>'+(rows.map(goalRow).join('')||'<p>Kies wat je dit seizoen wilt halen. Atlas houdt de stand bij.</p>')+'</section>';
}
function prizePanel(){
  const g=state.game,near=g.nearly??[];
  if(!g.latest.length&&!near.length)return '';
  return '<section class="panel prizes"><h3>'+(near.length?'Bijna binnen':'Laatst behaald')+btn('page:medals',g.won+' van '+g.total,'ghost')+'</h3>'+
    near.map(a=>btn('medal:'+a.id,badge(a)+'<span><b>'+esc(a.name)+'</b><sub>Nog '+num(a.need-a.value)+' · +'+num(a.xp)+' XP</sub>'+meter(a.value,a.need,a.name)+'</span>','prize near r-'+a.rarity)).join('')+
    (near.length&&g.latest.length?'<h4>Laatst behaald</h4>':'')+g.latest.slice(0,near.length?1:3).map(a=>btn('medal:'+a.id,badge(a)+'<span><b>'+esc(a.name)+'</b><sub>'+shortDate(a.day)+'</sub></span><small class="rar r-'+a.rarity+'">'+rarities[a.rarity]+'</small>','prize')).join('')+'</section>';
}
function homePage(){
  return skyHero()+'<div class="home"><div class="stack c1">'+dayPanel()+'</div><div class="stack c2">'+atlasCard()+weekNotes()+taskList()+goalsPanel()+'</div><div class="stack c3">'+healthPanel()+weekPanel()+ledCard()+prizePanel()+'</div></div>';
}

Object.assign(handlers,{
  why,
  alternative(){alternative++;render(false);},
  plan(arg){const [id,at]=arg.split('|');return choice(id,'accept','om '+at);},
  async calm(){
    // Rustig aan zet je energie laag. Nog een keer drukken zet je eigen waarde terug.
    const own=state.daily.overrides?.energy??null,saved=own!=null&&JSON.parse(pref('calm')||'null');
    await api('/v1/context',{date:state.now,energy:saved?saved.before:20});
    if(saved)localStorage.removeItem('atlas-calm');else set('calm',JSON.stringify({before:own}));
    await load();toast(saved?'Je dag staat weer op normaal':'Vandaag hooguit één lichte challenge');
  },
  new(){
    const item=(act,k,title,text)=>btn(act,'<i class="tile">'+icon(k)+'</i><span>'+title+'<sub>'+text+'</sub></span>'+icon('right'));
    // Eerst de slimste keuze: de challenge die Atlas nu voorstelt, in je eerstvolgende vrije tijd.
    const p=isToday()&&proposal(),best=!p?'':btn(p.at!=null?'plan:'+p.r.id+'|'+hm(p.at).replace('.',':'):'accept:'+p.r.id,tile(p.r.skill)+'<span>'+(p.at!=null?'Om '+hm(p.at)+': ':'Vandaag: ')+esc(p.r.label)+'<sub>Atlas stelt dit voor · +'+p.r.xp+' XP</sub></span>'+icon('right'),'best');
    show('Nieuw',best+'<div class="menuList">'+item('event-form:'+(state.daily.day>=state.now?state.daily.day:''),'calendar','Afspraak','Zet iets in je agenda')+item('event-new:'+(state.daily.day>=state.now?state.daily.day:''),'moon','Er komt iets tussen','Ziek, te moe of iets wat je planning doorkruist')+item('checkin','heart','Check-in','Energie, slaap of stappen invullen')+item('quest-edit:new','target','Eigen challenge','Elke dag of een paar keer per week')+item('goal-edit:new','flag','Jaardoel','Een doel voor dit of het volgende seizoen')+item('date','calendar','Andere dag','Terugkijken of vooruitplannen')+'</div>');
  }
});
