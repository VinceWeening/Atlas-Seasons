'use strict';
// Weekplan: kies een modus, bekijk je doelen en zet voorstellen in je vrije tijd.
const choiceName={push:'Push',balanced:'Balanced',recovery:'Recovery',vacation:'Vacation',custom:'Custom'};
const choiceText={push:'Eén stap extra. Voor een week waarin je energie en tijd over hebt.',balanced:'Doelen die passen bij hoe druk je agenda is.',recovery:'Alleen het minimum, met de nadruk op lichte challenges.',
  vacation:'Geen doelen. Wat je toch doet, telt gewoon mee.',custom:'Je bepaalt per challenge zelf hoe vaak.'};
const weekName=w=>w.choice?choiceName[w.choice]:modeName[w.mode];
const mondayOf=d=>dayadd(d,-((new Date(d+'T12:00Z').getUTCDay()+6)%7));
let weekPick='',draft={week:''},weekFailed='';
// Vanaf vrijdag opent het plan op de volgende week.
function planWeek(){
  const now=mondayOf(state.now),next=dayadd(now,7);
  return [now,next].includes(weekPick)?weekPick:state.now>=dayadd(now,4)?next:now;
}
function weekDraft(){
  const week=planWeek();
  if(draft.week!==week)draft={week,mode:'',goals:{},removed:new Set(),moved:{},notes:{}};
  return draft;
}
const weekMode=data=>weekDraft().mode||data.choice||data.proposal.mode;
const weekTarget=(data,r)=>{const m=weekMode(data);return m==='custom'?draft.goals[r.id]??r.target:r.goals[m];};

// Verdeelt je weekdoelen over de dagen, steeds in een vrij moment uit je agenda.
function weekIdeas(data){
  const schedule=knownSchedule(data.week);
  if(!readable(schedule))return {list:[],short:0,known:false};
  const days=data.days.map(x=>x.date).filter(d=>d>=data.now),list=[];
  const booked=data.planned.filter(p=>p.action==='accept'&&p.date>=data.now);
  const rows=new Map(days.map(d=>[d,[...eventsOf(schedule,d),...bookedRows(data,d)]]));
  const load=new Map(days.map(d=>[d,booked.filter(p=>p.date===d).length]));
  let short=0;
  // Op een dag dat je moe of ziek bent, plant Atlas niets.
  const gap=(d,r)=>rows.get(d).some(e=>e.kind==='rest')?null:bestStart(rows.get(d),r,dayStart(d,data.now));
  for(const r of data.routines.filter(r=>r.cadence!=='day').sort((a,b)=>b.minutes-a.minutes)){
    const need=Math.max(0,weekTarget(data,r)-r.count-booked.filter(p=>p.routine===r.id).length);
    for(let k=0;k<need;k++){
      const aim=(k+.5)*days.length/need-.5;
      const spot=days.filter(d=>!data.planned.some(p=>p.routine===r.id&&p.date===d)&&!list.some(x=>x.r.id===r.id&&x.date===d))
        .map(d=>({date:d,...gap(d,r),cost:Math.abs(days.indexOf(d)-aim)+1.5*load.get(d)})).filter(x=>x.at!=null).sort((a,b)=>a.cost-b.cost)[0];
      if(!spot){short++;continue;}
      list.push({key:r.id+'|'+k,r,date:spot.date,at:spot.at,slot:spot.slot});
      rows.get(spot.date).push({busy:true,from:spot.at,to:spot.at+r.minutes,...around(r)});load.set(spot.date,load.get(spot.date)+1);
    }
  }
  return {short,known:true,list:list.filter(x=>!weekDraft().removed.has(x.key)).map(x=>draft.moved[x.key]?{...x,...draft.moved[x.key],slot:null}:x)};
}
const minuteIn=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
// Vertrek en thuiskomst bij een challenge waarvoor je de deur uit moet.
const tripLines=(r,at)=>!r.travel&&!r.prep?'':(at==null?line('Reistijd',duration(r.travel)+' enkele reis'):(r.travel?line('Vertrek',hm(at-r.travel)+' · '+duration(r.travel)+' reizen'):'')+line(r.travel?'Weer thuis':'Klaar',hm(at+r.minutes+around(r).after)+(r.prep?' · met '+duration(r.prep)+' omkleden':'')));
function weekBlock(data,p){
  const r=data.routines.find(x=>x.id===p.routine);if(!r||!p.at)return null;
  const [h,m]=p.at.split(':').map(Number),from=h*60+m;
  return {mine:true,booked:true,date:p.date,title:r.label,skill:r.skill,busy:true,from,to:Math.min(1440,from+r.minutes),...around(r)};
}
// Alles van deze week in één lijst: afspraken uit je agenda's, wat je plande en wat Atlas voorstelt.
// Elke agenda en elke skill heeft een eigen kleur.
function weekItems(data,schedule,plan){
  const days=data.days.map(x=>x.date),out=[];
  schedule.sources.forEach((s,i)=>{
    for(const e of s.events){
      const at=span(e),date=at.first<days[0]?days[0]:at.first;
      if(at.last<days[0]||at.first>days[6])continue;
      const whole=Boolean(e.allDay),late=at.first<days[0];
      out.push({kind:'event',date,last:at.last,from:whole?null:late?0:minuteOf(e.start),to:whole?null:at.last>days[6]?1440:minuteOf(e.end)||1440,
        minutes:whole?0:Math.round((e.end-e.start)/60000),title:e.title||s.name,group:s.name,tone:toneOf(i),act:eventAct(s.id,e)});
    }
  });
  const add=(r,x)=>out.push({kind:'task',group:r.skill,tone:skillClass(r.skill),title:r.label,minutes:r.minutes,xp:r.xp,r,last:x.date,...around(r),to:x.from==null?null:Math.min(1440,x.from+r.minutes),...x,text:x.text||r.task});
  for(const p of data.planned){
    const r=data.routines.find(x=>x.id===p.routine);if(!r)continue;
    const [h,m]=p.at?p.at.split(':').map(Number):[];
    const hit=p.at&&p.action==='accept'&&p.date>=data.now&&clashWith(eventsOf(schedule,p.date),r,h*60+m);
    add(r,{date:p.date,from:p.at?h*60+m:null,clash:hit?hit.title:'',state:p.action==='done'?'done':'booked',act:p.action==='done'?'pick:'+p.date:'week-item:'+p.date+'|'+p.routine,text:p.note});
  }
  for(const i of plan.list)add(i.r,{date:i.date,from:i.at,state:'offer',act:'week-idea:'+i.key,text:weekDraft().notes[i.key]});
  const place=x=>x.state==='done'?1441:x.from??-1;
  return out.sort((a,b)=>a.date.localeCompare(b.date)||place(a)-place(b));
}
const weekState={done:'Gedaan',booked:'Gepland',offer:'Voorstel'};
function todoRow(x,withDay){
  const ends=x.kind==='event'&&x.last>x.date?' · tot '+date(x.last,{weekday:'short'})+' '+hm(x.to??0):'';
  const time='<time>'+(withDay?'<b>'+date(x.date,{weekday:'short',day:'numeric'})+'</b>':'')+(x.from==null?(x.kind==='event'?'hele dag':'–'):hm(x.from)+(x.to!=null?'<small>'+(x.to===1440?'24.00':hm(x.to))+'</small>':''))+'</time>';
  if(x.kind==='event')return btn(x.act,time+'<i class="bar"></i><span><b>'+esc(x.title)+'</b><sub>'+(x.title===x.group?'':esc(x.group)+' · ')+(x.minutes?(x.minutes<30?duration(x.minutes):hours(x.minutes)):'hele dag')+ends+'</sub></span>','todo '+x.tone);
  return btn(x.act,time+(x.state==='done'?'<i class="tile '+x.tone+'">'+icon('check')+'</i>':tile(x.group))+'<span><b>'+esc(x.title)+'</b><sub>'+esc(x.text)+'</sub><sub class="mono">'+duration(x.minutes)+(x.before&&x.from!=null&&x.state!=='done'?' · vertrek '+hm(x.from-x.before):'')+' · +'+x.xp+' XP</sub></span><small class="state '+(x.clash?'clash':x.state)+'">'+(x.clash?'Valt samen':weekState[x.state])+'</small>','todo task '+x.tone+' '+x.state);
}
const weekSort=()=>pref('weeksort')==='tone'?'tone':'day';
function todoPanel(data,items){
  const open=items.filter(x=>x.last>=data.now),tasks=open.filter(x=>x.kind==='task'&&x.state!=='done').length;
  const head='<div class="todoHead"><small>'+(tasks===1?'1 challenge':tasks+' challenges')+' · '+countText(open.filter(x=>x.kind==='event').length)+'</small>'+choose('week-sort',[['day','Per dag'],['tone','Per kleur']],weekSort())+'</div>';
  let body;
  if(weekSort()==='tone'){
    const groups=new Map();
    for(const x of open){const k=x.kind+x.group;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
    const minutes=list=>list.reduce((n,x)=>n+x.minutes,0);
    body=[...groups.values()].sort((a,b)=>(a[0].kind==='event')-(b[0].kind==='event')||minutes(b)-minutes(a)).map(list=>'<div class="sectionHead '+list[0].tone+'"><h4><i class="dot"></i>'+esc(list[0].group)+'</h4><small>'+list.length+'× · '+hours(minutes(list))+'</small></div>'+list.map(x=>todoRow(x,true)).join('')).join('');
  }else body=data.days.filter(x=>x.date>=data.now).map(d=>{
    const rows=open.filter(x=>x.date===d.date||x.kind==='event'&&x.date<d.date&&d.date===data.now&&x.last>=d.date);
    return '<div class="sectionHead"><h4>'+(d.date===data.now?'Vandaag':cap(date(d.date,{weekday:'long',day:'numeric',month:'long'})))+'</h4><small>'+(d.busy?hours(d.busy)+' aan afspraken':'geen afspraken')+'</small></div>'+(rows.map(x=>todoRow(x)).join('')||'<p class="free">Niets gepland.</p>');
  }).join('');
  return '<section class="panel todoPanel">'+head+(body||'<p class="gap">Deze week staat er niets meer open.</p>')+'</section>';
}
// De legenda telt per kleur hoeveel uur of hoe vaak iets in je week staat.
function weekLegend(items){
  const groups=new Map();
  for(const x of items){const k=x.kind+x.group,g=groups.get(k)??{...x,n:0,sum:0};g.n++;g.sum+=x.minutes;groups.set(k,g);}
  return '<div class="legend">'+[...groups.values()].sort((a,b)=>(a.kind==='task')-(b.kind==='task')||b.sum-a.sum).map(g=>'<span class="'+g.tone+'"><i class="'+(g.kind==='task'?'round':'')+'"></i>'+esc(g.group)+'<b>'+(g.kind==='task'?g.n+'×':g.sum?hours(g.sum):g.n+'×')+'</b></span>').join('')+'</div>';
}
// Zeven dagen naast elkaar. Weekplan en Agenda gebruiken hetzelfde raster.
// Per dag: date, head (de kop), events uit je agenda's en eventueel tasks. Met 'fit' vult het raster precies die hoogte.
const dayHead=d=>'<span>'+date(d,{weekday:'short'})+'</span><b>'+Number(d.slice(8))+'</b>';
function weekRaster(days,now,{fit=0,from=8,to=22}={}){
  const all=days.map(x=>{
    const night=e=>e.first<x.date&&e.to<=360;
    // Wat de hele dag duurt of alleen nog in de nacht doorloopt, staat boven de kalender.
    const top=x.events.filter(e=>e.allDay||night(e)).map(e=>btn(e.act,(e.allDay?'':'tot '+hm(e.to)+' ')+esc(e.title),e.tone,e.title));
    return {...x,past:x.date<now,top,rows:lanes([...x.events.filter(e=>!e.allDay&&!night(e)),...x.tasks??[]].sort((a,b)=>a.from-b.from||b.to-a.to))};
  });
  const rows=all.flatMap(x=>x.rows),start=Math.min(from,...rows.map(r=>Math.floor(r.from/60))),stop=Math.max(to,...rows.map(r=>Math.ceil(r.to/60))),top=Math.min(2,Math.max(...all.map(x=>x.top.length)));
  const room=fit-62-top*20,size=fit?Math.max(18,Math.floor(room/(stop-start))):36,high=Math.max(room,(stop-start)*size);
  const y=m=>Math.round((m-start*60)*size/60),mobile=narrow();
  const block=(r,day)=>{
    const height=Math.max(16,y(r.to)-y(r.from)-2),css='style="top:'+y(r.from)+'px;height:'+height+'px;left:'+100*r.lane/r.lanes+'%;width:calc('+100/r.lanes+'% - 2px)" title="'+esc(r.title)+' · '+hm(r.from)+'–'+hm(r.to)+(r.state?' · '+weekState[r.state].toLowerCase()+' · '+esc(r.text):r.title===r.name?'':' · '+esc(r.name))+'"';
    // De titel krijgt precies zoveel regels als er passen. Op een telefoon is er geen ruimte voor de tijd.
    const lines=Math.max(1,Math.floor(mobile?(height-6)/15:(height-(height>=34?24:8))/15.6));
    const text='<b style="--lines:'+lines+'">'+esc(r.title)+'</b>'+(height>=34?'<time>'+hm(r.from)+(height>=48&&r.lanes===1?'–'+(r.to===1440?'24.00':hm(r.to)):'')+'</time>':'')+(height>=76&&!r.state&&r.title!==r.name?'<sub>'+esc(r.name)+'</sub>':'');
    // 'can' kun je verplaatsen, 'size' ook korter of langer maken.
    const can=r.state?r.state==='done'?'':' can':r.fixed||r.first!==day?'':r.last===day?' can size':' can';
    return tripMarks(r,y)+btn(r.act,text,'block '+r.tone+(height<34?' flat':'')+(height<22?' tiny':'')+(r.lanes>1?' narrow':'')+can+(r.act===dragAct?' saving':'')+(r.state?' mine '+r.state+(r.clash?' clash':''):' ev'),'',css);
  };
  const clockNow=minuteOf(Date.now()),line=clockNow>start*60&&clockNow<stop*60?'<div class="nowLine" style="top:'+y(clockNow)+'px"></div>':'';
  return '<div class="weekGrid'+(days.length<7?' part':'')+'" data-from="'+start+'" data-to="'+stop+'" data-size="'+size+'" style="--cols:'+days.length+';--size:'+size+'px;--top:'+top+';--high:'+high+'px"><div class="hours">'+Array.from({length:stop-start+1},(_,i)=>'<span style="top:'+i*size+'px">'+String(start+i).padStart(2,'0')+'<em>.00</em></span>').join('')+'</div>'+
    all.map(x=>'<div class="col'+(x.past?' past':'')+(x.date===now?' today':'')+'" data-date="'+x.date+'">'+x.head+'<div class="top">'+(x.top.length>2?x.top[0]+'<i>+'+(x.top.length-1)+' andere</i>':x.top.join(''))+'</div><div class="cells">'+x.rows.map(r=>block(r,x.date)).join('')+(x.date===now?line:'')+'</div></div>').join('')+'</div>';
}
// De lijn van nu schuift elke minuut mee.
setInterval(()=>{
  const el=document.querySelector('.weekGrid .nowLine'),grid=el?.closest('.weekGrid');
  if(grid)el.style.top=Math.round((minuteOf(Date.now())-grid.dataset.from*60)*grid.dataset.size/60)+'px';
},60000);

// Vanaf deze breedte passen de kalender en je lijst naast elkaar. Smaller kies je met tabbladen.
const roomy=()=>matchMedia('(min-width:1100px)').matches;
const weekTab=()=>{const v=pref('weektab');return ['grid','todo','goals'].includes(v)?v:'grid';};
let weekDays=null;
function weekCalendar(data,plan,items){
  const schedule=knownSchedule(data.week);weekDays=null;
  if(!schedule)return '<section class="panel weekCal"><h3>Kalender</h3><p>'+(weekFailed?esc(weekFailed):'Agenda ophalen…')+'</p></section>';
  if(!plan.known)return '<section class="panel weekCal"><h3>Kalender</h3><p>'+(schedule.sources.length?'Je agenda is nu niet bereikbaar. Je kunt je doelen wel alvast kiezen.':'Koppel je agenda. Dan verdeelt Atlas je challenges over je vrije tijd.')+'</p>'+(demo?'':btn('page:agendas',icon('calendar')+'Agenda’s beheren','soft'))+'</section>';
  const tasks=items.filter(x=>x.kind==='task'&&x.from!=null&&x.state!=='done');
  weekDays=data.days.map(x=>({date:x.date,head:'<header title="'+(x.busy?hours(x.busy)+' aan afspraken':'geen afspraken')+'">'+dayHead(x.date)+'</header>',events:eventsOf(schedule,x.date),tasks:tasks.filter(t=>t.date===x.date)}));
  const blind=schedule.sources.filter(s=>s.blind&&s.events.length).length;
  const foot=(plan.short?'<p>'+(plan.short===1?'Eén challenge past':plan.short+' challenges passen')+' niet in je vrije tijd, met de reistijd erbij. Kies een lichtere modus of plan die zelf op Vandaag.</p>':'')+
    (blind&&!demo?'<p>Google geeft van '+(blind===1?'één agenda':blind+' agenda’s')+' alleen bezette tijden door.</p>'+btn('planning-on',icon('calendar')+'Afspraaktitels tonen','ghost'):'')+planningState(state.planning);
  return '<section class="panel weekCal"><div class="planBar"><div class="chipRow">'+weekLegend(items)+'</div><span class="legendRow"><small><i class="key mine"></i>Voorstel</small><small><i class="key booked"></i>Gepland</small></span></div>'+halfBar(data.week)+'<div class="gridBox" id="weekBox"></div>'+(foot?'<div class="gridFoot">'+foot+'</div>':'')+'</section>';
}
// De hoogte is pas bekend als de pagina staat. Daarom komt het raster er als laatste in.
function weekDraw(){
  const box=$('#weekBox');
  if(box&&weekDays)box.innerHTML=weekRaster(halfDays(weekDays,planWeek()),state.now,{fit:box.clientHeight,from:7,to:23});
}
const weekGoals=goals=>'<section class="panel weekGoals"><h3>Weekdoelen<small>minimum · doel · maximum</small></h3>'+goals.map(([r,n])=>'<div class="weekGoal '+skillClass(r.skill)+'"><span><b>'+esc(r.label)+'</b><sub><i class="dot"></i>'+esc(r.skill)+(r.count?' · '+r.count+' gedaan':'')+'</sub></span>'+
  '<small class="mono">'+Math.min(n,r.goals.recovery)+' · <b>'+n+'</b> · '+Math.max(n,r.goals.push)+'</small><span class="stepper">'+btn('week-goal:'+r.id+'|-1',icon('minus'),'small','Minder '+r.label,n<1?'disabled':'')+btn('week-goal:'+r.id+'|1',icon('plus'),'small','Meer '+r.label,n>6?'disabled':'')+'</span></div>').join('')+'</section>';
// Wat er nog te bevestigen is. Staat je week al klaar, dan blijft het label leeg.
function weekTodo(data){
  const mode=weekMode(data),count=weekIdeas(data).list.length,same=data.choice===mode&&data.routines.every(r=>weekTarget(data,r)===r.target);
  return {mode,label:same&&!count?'':same?(count===1?'Voorstel inplannen':count+' voorstellen inplannen'):'Weekplan accepteren'};
}
// Alles over je modus zit achter de pil: de keuze, wat het oplevert en waarom Atlas dit voorstelt.
function weekModes(){
  const data=pageData.week,{mode,label}=weekTodo(data),total=f=>num(data.routines.reduce((n,r)=>n+f(r)*r.xp,0));
  show('Weekmodus','<div class="modeRows">'+Object.entries(choiceName).map(([k,name])=>btn('week-mode:'+k,'<span><b>'+name+'</b>'+(k===mode?'<sub>'+choiceText[k]+'</sub>':'')+'</span>'+(data.choice===k?'<span class="tag good">Gekozen</span>':data.proposal.mode===k?'<span class="tag">Voorstel</span>':''),'','',pressed(k===mode))).join('')+'</div>'+
    '<h3>Verwachte XP</h3><div class="modeXp">'+[['Minimum',r=>Math.min(weekTarget(data,r),r.goals.recovery)],['Doel',r=>weekTarget(data,r)],['Al verdiend',r=>r.count]].map(([name,f])=>'<span><sub>'+name+'</sub><b class="mono">'+total(f)+'</b></span>').join('')+'</div>'+
    '<h3>Waarom dit voorstel</h3><p>'+esc(data.proposal.reasons.join(' '))+'</p><p class="quiet">Je verliest nooit XP bij ziekte of rust. Wat je mist, schuift niet door naar de volgende week.</p><div class="actions">'+
    (label?btn('week-accept',label,'primary'):'<span class="tag good">'+icon('check')+'Je weekplan staat klaar</span>')+(data.choice?btn('week-auto','Keuze wissen','ghost'):'')+'</div>');
}
function weekPage(){
  const week=planWeek(),now=mondayOf(state.now),data=pageData.week,wide=roomy(),tab=weekTab(),mobile=phone();
  const weeks=choose('week-pick',[[now,'Deze week'],[dayadd(now,7),wide?'Volgende week':'Volgende']],week);
  if(data?.week!==week)return '<div class="weekTop">'+weeks+'</div>'+waiting;
  const {mode,label}=weekTodo(data),plan=weekIdeas(data),schedule=knownSchedule(week),items=schedule?weekItems(data,schedule,plan):[];
  const pill=btn('week-modes',icon(data.choice===mode?'check':'spark')+choiceName[mode]+icon('down'),'chip modePill'+(data.choice===mode?' set':''),'Weekmodus '+choiceName[mode]+(data.choice===mode?', gekozen':', nog niet geaccepteerd'));
  const accept=label?btn('week-accept',label,'primary go'):'',tabs=side=>choose('week-tab',[...(side?[]:[['grid','Week']]),['todo','Te doen'],['goals','Doelen']],side&&tab==='grid'?'todo':tab);
  const list=()=>tab==='goals'?weekGoals(data.routines.map(r=>[r,weekTarget(data,r)])):schedule?todoPanel(data,items):waiting;
  const body=wide?weekCalendar(data,plan,items)+'<div class="weekSide">'+tabs(true)+list()+'</div>':tab==='grid'?weekCalendar(data,plan,items):list();
  return '<div class="weekTop">'+weeks+pill+(wide?'':tabs(false))+(mobile?'':'<span class="push">'+(accept||'<span class="tag good">'+icon('check')+'Je weekplan staat klaar</span>')+'</span>')+'</div>'+
    '<div class="weekLayout'+(wide?' wide':'')+(tab==='grid'||!mobile?' fill':'')+'">'+body+'</div>'+(mobile&&accept?'<div class="weekEnd">'+accept+'</div>':'');
}
async function weekLoad(){
  weekDraw();
  const week=planWeek(),had=knownSchedule(week);
  try{
    const data=await getSchedule(week);
    if(data!==had&&!drag?.on&&page==='week'&&planWeek()===week){weekFailed='';render(false);}
  }catch(e){if(page==='week'&&weekFailed!==e.message){weekFailed=e.message;render(false);}}
}
function weekIdea(key){
  const data=pageData.week,i=weekIdeas(data).list.find(x=>x.key===key);if(!i)return;
  const days=data.days.map(x=>x.date).filter(d=>d>=data.now);
  show(i.r.label,'<p><b>'+esc(i.r.task)+'</b></p><p>'+(i.slot?'Je bent '+date(i.date,{weekday:'long'})+' vrij van '+hm(i.slot[0])+' tot '+hm(i.slot[1])+'. Atlas verdeelt deze challenge over je week, zodat je genoeg rust ertussen hebt.':'Je hebt dit moment zelf gekozen.')+'</p>'+
    line('Wanneer',cap(date(i.date,{weekday:'long',day:'numeric',month:'long'}))+', '+hm(i.at)+'–'+hm(i.at+i.r.minutes))+tripLines(i.r,i.at)+line('Beloning','+'+i.r.xp+' XP '+i.r.skill)+
    '<form id="week-move" data-key="'+esc(key)+'"><div class="two keep gap"><label>Dag<select name="date">'+days.map(d=>'<option value="'+d+'" '+(d===i.date?'selected':'')+'>'+cap(date(d,{weekday:'long'}))+'</option>').join('')+'</select></label><label>Tijd<input type="time" name="at" required value="'+hm(i.at).replace('.',':')+'"></label></div>'+noteField(draft.notes[key],i.r)+
    '<div class="actions"><button class="soft">Voorstel aanpassen</button>'+btn('event-busy:'+[i.date,i.r.id,i.at,0,key].join('|'),'Ik kan dan niet','soft')+btn('week-drop:'+key,'Weghalen','danger')+'</div></form>');
}
// Een challenge die al op je planning staat: verplaatsen, beschrijven, afronden of weghalen.
function weekItem(arg){
  const [d,id]=arg.split('|'),data=pageData.week,p=data.planned.find(x=>x.date===d&&x.routine===id),r=data.routines.find(x=>x.id===id);if(!p||!r)return;
  const days=data.days.map(x=>x.date).filter(x=>x>=data.now||x===d);
  const at=p.at?minuteIn(p.at):null,hit=at!=null&&d>=data.now&&clashWith(eventsOf(knownSchedule(data.week)??{sources:[]},d),r,at);
  show(r.label,'<p><b>'+esc(p.note||r.task)+'</b></p>'+(hit?'<div class="hint"><p>Valt samen met '+esc(hit.title)+(r.travel?', met de reistijd erbij':'')+'.</p>'+btn('event-move:'+arg,'Ander moment zoeken','soft')+'</div>':'')+line('Duur',duration(r.minutes))+tripLines(r,at)+line('Beloning','+'+r.xp+' XP '+r.skill)+
    '<form id="week-item" data-day="'+d+'" data-id="'+esc(id)+'"><div class="two keep gap"><label>Dag<select name="to">'+days.map(x=>'<option value="'+x+'" '+(x===d?'selected':'')+'>'+cap(date(x,{weekday:'long',day:'numeric',month:'short'}))+'</option>').join('')+'</select></label><label>Tijd (leeg mag)<input type="time" name="at" value="'+(p.at??'')+'"></label></div>'+noteField(p.note,r)+
    '<div class="actions"><button class="primary">Opslaan</button>'+(d<=data.now?btn('week-done:'+arg,'Voltooid','soft'):'')+(d>=data.now?btn('event-busy:'+[d,id,at??'',1].join('|'),'Ik kan dan niet','soft'):'')+btn('week-off:'+arg,'Van planning halen','danger')+'</div></form>');
}
async function weekChoice(arg,action,message){
  const [date,routine]=arg.split('|');
  await api('/v1/checkin',{date,routine,action});
  modal.close();await load();toast(message);
}
async function weekSave(body,message){
  const week=planWeek();
  pageData.week=await api('/ui/week-plan',{week,...body});
  draft={week:''};modal.close();await load();toast(message);
}
Object.assign(handlers,{
  'week-open'(week){weekPick=week||'';page='week';modal.close();render();window.scrollTo(0,0);},
  'week-pick'(week){weekPick=week;weekFailed='';render();},
  'week-mode'(m){
    const data=pageData.week,d=weekDraft();
    if(m==='custom')d.goals=Object.fromEntries(data.routines.map(r=>[r.id,weekTarget(data,r)]));
    d.mode=m;d.removed.clear();d.moved={};render(false);
    // Het venster blijft open, zodat je modi kunt vergelijken.
    if(modal.open){weekModes();modal.querySelector('[aria-pressed=true]')?.focus();}
  },
  'week-goal'(arg){
    // Een doel aanpassen maakt er een eigen week van.
    const [id,step]=arg.split('|'),data=pageData.week,goals=Object.fromEntries(data.routines.map(r=>[r.id,weekTarget(data,r)]));
    goals[id]=Math.max(0,Math.min(7,goals[id]+Number(step)));
    Object.assign(weekDraft(),{mode:'custom',goals});render(false);
  },
  'week-modes':weekModes,
  'week-tab'(v){set('weektab',v);render(false);},
  'week-idea':weekIdea,'week-item':weekItem,
  'week-sort'(v){set('weeksort',v);render(false);},
  'week-done'(arg){return weekChoice(arg,'done','Voltooid');},
  'week-off'(arg){return weekChoice(arg,'undo','Van je planning gehaald');},
  'week-drop'(key){weekDraft().removed.add(key);modal.close();render(false);toast('Voorstel weggehaald','week-undrop:'+key,'Terugzetten');},
  'week-undrop'(key){weekDraft().removed.delete(key);render(false);toast('Voorstel staat er weer');},
  'week-accept'(){
    const data=pageData.week,mode=weekMode(data);
    return weekSave({mode,goals:mode==='custom'?Object.fromEntries(data.routines.map(r=>[r.id,weekTarget(data,r)])):undefined,
      items:weekIdeas(data).list.map(i=>({date:i.date,routine:i.r.id,at:hm(i.at).replace('.',':'),...(weekDraft().notes[i.key]?{note:weekDraft().notes[i.key]}:{})}))},'Week '+weekNumber(data.week)+' staat klaar');
  },
  'week-auto'(){return weekSave({mode:null},'Je doelen volgen weer je agenda');}
});
submits['week-move']=(b,f)=>{
  const [h,m]=b.at.split(':').map(Number);
  weekDraft().moved[f.dataset.key]={date:b.date,at:h*60+m};draft.notes[f.dataset.key]=b.note.trim();modal.close();render(false);
};
submits['week-item']=async(b,f)=>{
  await api('/ui/moment',{date:f.dataset.day,routine:f.dataset.id,to:b.to,at:b.at||null,note:b.note});
  modal.close();await load();toast('Opgeslagen'+inGoogle());
};
