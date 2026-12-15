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
  if(draft.week!==week)draft={week,mode:'',goals:{},removed:new Set(),moved:{}};
  return draft;
}
const weekMode=data=>weekDraft().mode||data.choice||data.proposal.mode;
const weekTarget=(data,r)=>{const m=weekMode(data);return m==='custom'?draft.goals[r.id]??r.target:r.goals[m];};

// Verdeelt je weekdoelen over de dagen, steeds in een vrij moment uit je agenda.
function weekIdeas(data){
  const schedule=knownSchedule(data.week);
  if(!schedule?.sources.some(s=>!s.failed))return {list:[],short:0,known:false};
  const days=data.days.map(x=>x.date).filter(d=>d>=data.now),list=[];
  const booked=data.planned.filter(p=>p.action==='accept'&&p.date>=data.now);
  const rows=new Map(days.map(d=>[d,[...eventsOf(schedule,d).filter(e=>e.busy&&!e.allDay),...booked.filter(p=>p.date===d).map(p=>weekBlock(data,p)).filter(Boolean)]]));
  const load=new Map(days.map(d=>[d,booked.filter(p=>p.date===d).length]));
  let short=0;
  const gap=(d,r)=>{
    const from=d===data.now?Math.max(480,Math.ceil((minuteOf(Date.now())+10)/15)*15):540;
    const fits=gaps(rows.get(d).slice().sort((a,b)=>a.from-b.from),from,1320).filter(([a,b])=>b-a>=r.minutes);
    if(r.effort>1)fits.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
    if(!fits.length)return null;
    const [a,b]=fits[0],rest=a>from?15:0;
    return {at:Math.floor(Math.min(a+rest,b-r.minutes)/5)*5,slot:[a,b]};
  };
  for(const r of data.routines.filter(r=>r.cadence!=='day').sort((a,b)=>b.minutes-a.minutes)){
    const need=Math.max(0,weekTarget(data,r)-r.count-booked.filter(p=>p.routine===r.id).length);
    for(let k=0;k<need;k++){
      const aim=(k+.5)*days.length/need-.5;
      const spot=days.filter(d=>!data.planned.some(p=>p.routine===r.id&&p.date===d)&&!list.some(x=>x.r.id===r.id&&x.date===d))
        .map(d=>({date:d,...gap(d,r),cost:Math.abs(days.indexOf(d)-aim)+1.5*load.get(d)})).filter(x=>x.at!=null).sort((a,b)=>a.cost-b.cost)[0];
      if(!spot){short++;continue;}
      list.push({key:r.id+'|'+k,r,date:spot.date,at:spot.at,slot:spot.slot});
      rows.get(spot.date).push({from:spot.at,to:spot.at+r.minutes});load.set(spot.date,load.get(spot.date)+1);
    }
  }
  return {short,known:true,list:list.filter(x=>!weekDraft().removed.has(x.key)).map(x=>draft.moved[x.key]?{...x,...draft.moved[x.key],slot:null}:x)};
}
function weekBlock(data,p){
  const r=data.routines.find(x=>x.id===p.routine);if(!r||!p.at)return null;
  const [h,m]=p.at.split(':').map(Number),from=h*60+m;
  return {mine:true,booked:true,date:p.date,title:r.label,skill:r.skill,from,to:Math.min(1440,from+r.minutes)};
}
function weekCalendar(data,plan){
  const schedule=knownSchedule(data.week);
  if(!schedule)return '<section class="panel"><h3>Kalender</h3><p>'+(weekFailed?esc(weekFailed):'Agenda ophalen…')+'</p></section>';
  if(!plan.known)return '<section class="panel"><h3>Kalender</h3><p>'+(schedule.sources.length?'Je agenda is nu niet bereikbaar. Je kunt je doelen wel alvast kiezen.':'Koppel je agenda. Dan verdeelt Atlas je challenges over je vrije tijd.')+'</p>'+(demo?'':btn('page:agendas',icon('calendar')+'Agenda’s beheren','soft'))+'</section>';
  const all=data.days.map(x=>{
    const events=eventsOf(schedule,x.date);
    const own=data.planned.filter(p=>p.date===x.date&&p.action==='accept').map(p=>weekBlock(data,p)).filter(Boolean);
    const offers=plan.list.filter(i=>i.date===x.date).map(i=>({mine:true,key:i.key,title:i.r.label,skill:i.r.skill,from:i.at,to:Math.min(1440,i.at+i.r.minutes)}));
    return {...x,past:x.date<data.now,whole:events.filter(e=>e.allDay),own,offers,rows:lanes([...events.filter(e=>!e.allDay),...own,...offers].sort((a,b)=>a.from-b.from||b.to-a.to))};
  });
  const rows=all.flatMap(x=>x.rows),start=Math.min(8,...rows.map(r=>Math.floor(r.from/60))),stop=Math.max(22,...rows.map(r=>Math.ceil(r.to/60))),size=36;
  const y=m=>Math.round((m-start*60)*size/60);
  const block=(r,d)=>{
    const height=Math.max(20,y(r.to)-y(r.from)-2),css='style="top:'+y(r.from)+'px;height:'+height+'px;left:'+100*r.lane/r.lanes+'%;width:calc('+100/r.lanes+'% - 2px)" title="'+esc(r.title)+' · '+hm(r.from)+'–'+hm(r.to)+(r.booked?' · gepland':'')+'"';
    const text='<b>'+esc(r.title)+'</b>'+(height>=40?'<time>'+hm(r.from)+'</time>':'');
    return r.key?btn('week-idea:'+r.key,text,'block mine'+(height<40?' flat':''),'',css):r.booked?btn('pick:'+d,text,'block booked'+(height<40?' flat':''),'',css):'<div class="block'+(height<40?' flat':'')+'" '+css+'>'+text+'</div>';
  };
  const grid='<div class="weekGrid" style="--rows:'+(stop-start)+';--size:'+size+'px"><div class="hours">'+Array.from({length:stop-start+1},(_,i)=>'<span style="top:'+i*size+'px">'+hm((start+i)*60)+'</span>').join('')+'</div>'+
    all.map(x=>'<div class="col'+(x.past?' past':'')+(x.date===data.now?' today':'')+'"><header>'+date(x.date,{weekday:'short'})+' <b>'+Number(x.date.slice(8))+'</b><sub>'+(x.whole.length?esc(x.whole[0].title):x.busy?hours(x.busy):'vrij')+'</sub></header><div class="cells">'+x.rows.map(r=>block(r,x.date)).join('')+'</div></div>').join('')+'</div>';
  const row=(r,d)=>btn(r.key?'week-idea:'+r.key:'pick:'+d,'<time>'+hm(r.from)+'</time>'+tile(r.skill)+'<span><b>'+esc(r.title)+'</b><sub>'+(r.key?'Voorstel van Atlas':'Staat op je planning')+' · '+duration(r.to-r.from)+'</sub></span>'+icon('right'),'weekRow'+(r.key?' offer':''));
  const list='<div class="weekList">'+all.filter(x=>!x.past).map(x=>'<div class="sectionHead"><h4>'+cap(date(x.date,{weekday:'long',day:'numeric',month:'long'}))+'</h4><small>'+(x.busy?hours(x.busy)+' gepland':'vrij')+'</small></div>'+[...x.own,...x.offers].sort((a,b)=>a.from-b.from).map(r=>row(r,x.date)).join('')).join('')+'</div>';
  return '<section class="panel weekCal"><h3>Kalender<span class="legendRow"><small><i class="key"></i>Agenda</small><small><i class="key mine"></i>Voorstel</small></span></h3>'+grid+list+
    (plan.short?'<p class="gap">'+(plan.short===1?'Eén challenge past':plan.short+' challenges passen')+' niet in je vrije tijd. Kies een lichtere modus of plan die zelf op Vandaag.</p>':'')+'</section>';
}
function weekPage(){
  const week=planWeek(),now=mondayOf(state.now),data=pageData.week;
  const top='<div class="modulebar">'+choose('week-pick',[[now,'Deze week'],[dayadd(now,7),'Volgende week']],week)+'</div>';
  if(data?.week!==week)return top+waiting;
  const mode=weekMode(data),plan=weekIdeas(data),goals=data.routines.map(r=>[r,weekTarget(data,r)]);
  const same=data.choice===mode&&goals.every(([r,n])=>n===r.target),total=f=>data.routines.reduce((n,r)=>n+f(r)*r.xp,0);
  const modes='<section class="panel weekModes"><h3>Weekmodus'+(data.choice?'<span class="tag good">'+choiceName[data.choice]+' geaccepteerd</span>':'<span class="tag">Atlas stelt '+choiceName[data.proposal.mode]+' voor</span>')+'</h3>'+choose('week-mode',Object.entries(choiceName),mode)+'<p class="gap">'+choiceText[mode]+'</p></section>';
  const count=plan.list.length,label=same&&count?(count===1?'Voorstel inplannen':count+' voorstellen inplannen'):'Weekplan accepteren';
  const say='<section class="panel atlas"><div class="atlasHead">'+orb+'<div><b>Atlas over week '+weekNumber(week)+'</b><sub>Vaste regels, op basis van je agenda, slaap en vorige week</sub></div></div><p class="say">'+esc(data.proposal.reasons.join(' '))+'</p><div class="actions">'+
    (same&&!count?'<span class="tag good">'+icon('check')+'Je weekplan staat klaar</span>':btn('week-accept',label,'primary go'))+(data.choice?btn('week-auto','Keuze wissen','ghost'):'')+planningState(state.planning)+'</div></section>';
  const goalRows='<section class="panel weekGoals"><h3>Weekdoelen<small>minimum · doel · maximum</small></h3>'+goals.map(([r,n])=>'<div class="weekGoal '+skillClass(r.skill)+'"><span><b>'+esc(r.label)+'</b><sub><i class="dot"></i>'+esc(r.skill)+(r.count?' · '+r.count+' gedaan':'')+'</sub></span>'+
    '<small class="mono">'+Math.min(n,r.goals.recovery)+' · <b>'+n+'</b> · '+Math.max(n,r.goals.push)+'</small><span class="stepper">'+btn('week-goal:'+r.id+'|-1',icon('minus'),'small','Minder '+r.label,n<1?'disabled':'')+btn('week-goal:'+r.id+'|1',icon('plus'),'small','Meer '+r.label,n>6?'disabled':'')+'</span></div>').join('')+'</section>';
  const xp='<section class="panel"><h3>Verwachte XP</h3>'+line('Minimum',num(total(r=>Math.min(weekTarget(data,r),r.goals.recovery))))+line('Doel',num(total(r=>weekTarget(data,r))))+line('Al verdiend met challenges',num(total(r=>r.count)))+
    '<p class="gap">Je verliest nooit XP bij ziekte of rust. Wat je mist, schuift niet door naar de volgende week.</p></section>';
  return top+modes+'<div class="weekLayout">'+say+weekCalendar(data,plan)+'<div class="stack">'+goalRows+xp+'</div></div>';
}
async function weekLoad(){
  const week=planWeek(),had=knownSchedule(week);
  try{
    const data=await getSchedule(week);
    if(data!==had&&page==='week'&&planWeek()===week){weekFailed='';render(false);}
  }catch(e){if(page==='week'&&weekFailed!==e.message){weekFailed=e.message;render(false);}}
}
function weekIdea(key){
  const data=pageData.week,i=weekIdeas(data).list.find(x=>x.key===key);if(!i)return;
  const days=data.days.map(x=>x.date).filter(d=>d>=data.now);
  show(i.r.label,'<p>'+(i.slot?'Je bent '+date(i.date,{weekday:'long'})+' vrij van '+hm(i.slot[0])+' tot '+hm(i.slot[1])+'. Atlas verdeelt deze challenge over je week, zodat je genoeg rust ertussen hebt.':'Je hebt dit moment zelf gekozen.')+'</p>'+
    line('Wanneer',cap(date(i.date,{weekday:'long',day:'numeric',month:'long'}))+', '+hm(i.at)+'–'+hm(i.at+i.r.minutes))+line('Beloning','+'+i.r.xp+' XP '+i.r.skill)+
    '<form id="week-move" data-key="'+esc(key)+'"><div class="two keep gap"><label>Dag<select name="date">'+days.map(d=>'<option value="'+d+'" '+(d===i.date?'selected':'')+'>'+cap(date(d,{weekday:'long'}))+'</option>').join('')+'</select></label><label>Tijd<input type="time" name="at" required value="'+hm(i.at).replace('.',':')+'"></label></div>'+
    '<div class="actions"><button class="soft">Verplaatsen</button>'+btn('week-drop:'+key,'Weghalen','danger')+'</div></form>');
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
  },
  'week-goal'(arg){
    // Een doel aanpassen maakt er een eigen week van.
    const [id,step]=arg.split('|'),data=pageData.week,goals=Object.fromEntries(data.routines.map(r=>[r.id,weekTarget(data,r)]));
    goals[id]=Math.max(0,Math.min(7,goals[id]+Number(step)));
    Object.assign(weekDraft(),{mode:'custom',goals});render(false);
  },
  'week-idea':weekIdea,
  'week-drop'(key){weekDraft().removed.add(key);modal.close();render(false);toast('Voorstel weggehaald','week-undrop:'+key,'Terugzetten');},
  'week-undrop'(key){weekDraft().removed.delete(key);render(false);toast('Voorstel staat er weer');},
  'week-accept'(){
    const data=pageData.week,mode=weekMode(data);
    return weekSave({mode,goals:mode==='custom'?Object.fromEntries(data.routines.map(r=>[r.id,weekTarget(data,r)])):undefined,
      items:weekIdeas(data).list.map(i=>({date:i.date,routine:i.r.id,at:hm(i.at).replace('.',':')}))},'Week '+weekNumber(data.week)+' staat klaar');
  },
  'week-auto'(){return weekSave({mode:null},'Je doelen volgen weer je agenda');}
});
submits['week-move']=(b,f)=>{
  const [h,m]=b.at.split(':').map(Number);
  weekDraft().moved[f.dataset.key]={date:b.date,at:h*60+m};modal.close();render(false);
};
