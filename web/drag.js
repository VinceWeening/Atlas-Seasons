'use strict';
// Verslepen, inkorten en afspraken maken in het weekraster van Agenda en Weekplan. Maken kan ook in de dagplanning.
// Met de muis pak je een blok direct vast. Op een telefoon houd je het even ingedrukt; laat je dan los, dan verschijnen er grepen om het korter of langer te maken.

// Nieuwe begin- en eindtijd in minuten, op hele kwartieren. 'kind' is move, from (bovenrand) of to (onderrand).
// Loopt iets door na middernacht, dan is 'to' hoger dan 1440.
function dragTime({kind,from,to},minute,grab,[low,high]){
  const snap=m=>Math.round(m/15)*15,inside=(m,a,b)=>Math.max(a,Math.min(b,m));
  if(kind==='from')return {from:inside(snap(minute),low,to-15),to};
  if(kind==='to')return {from,to:inside(snap(minute),from+15,high)};
  const at=inside(snap(minute-grab),low,Math.max(low,to>1440?high-30:high-(to-from)));
  return {from:at,to:at+to-from};
}
// Een nieuwe afspraak begint waar je drukt en duurt een uur. Sleep je door, dan loopt hij van je eerste tot je laatste punt.
// Vlak boven een lijn drukken telt als die lijn zelf.
function newTime(press,at,step,[low,high]){
  const inside=m=>Math.max(low,Math.min(high,m)),from=Math.min(inside(Math.floor((press+step/3)/step)*step),high-step);
  if(at==null)return {from,to:Math.min(from+60,high)};
  const other=inside(Math.round(at/step)*step);
  return other<from?{from:other,to:from+step}:{from,to:Math.max(other,from+step)};
}

let drag=null,dragBusy=false,dragAct='',dragClick=-1e4;
// Wat er onder je vinger zit: waar het nu staat, en hoe je het opslaat.
function dragInfo(act){
  const cut=act.indexOf(':'),kind=act.slice(0,cut),arg=act.slice(cut+1);
  if(kind==='event'){
    const hit=findEvent(arg);if(!hit)return null;
    const {source:s,event:e}=hit,lock=eventLock(s,e);
    if(lock)return {lock:lock==='allow'?'Atlas mag deze afspraak nog niet verplaatsen. Tik erop om dat toe te staan.':lock};
    if(e.allDay||e.kind==='rest')return {lock:'Tik erop om dit te wijzigen.'};
    const from=minuteOf(e.start);
    return {date:span(e).first,from,to:from+Math.round((e.end-e.start)/60000),size:true,save:x=>moveEvent(hit,x)};
  }
  const data=pageData.week;
  if(kind==='week-item'){
    const [d,id]=arg.split('|'),p=data?.planned.find(x=>x.date===d&&x.routine===id),r=data?.routines.find(x=>x.id===id);
    return p?.at&&r?{date:d,from:minuteIn(p.at),to:minuteIn(p.at)+r.minutes,min:data.now,save:x=>moveTask(p,r,x)}:null;
  }
  if(kind==='week-idea'){
    const i=weekIdeas(data).list.find(x=>x.key===arg);
    return i?{date:i.date,from:i.at,to:i.at+i.r.minutes,min:data.now,save(x){
      weekDraft().moved[arg]={date:x.date,at:x.from};render(false);toast('Voorstel verplaatst naar '+spotText({date:x.date,at:x.from}));
    }}:null;
  }
  return null;
}
const dragRedraw=()=>page==='planner'?plannerFill(knownSchedule(state.daily.week.week)):render(false);
// Laat de wijziging meteen zien en bewaart hem daarna. Lukt dat niet, dan gaat alles terug.
async function dragSave(act,change,back,save){
  dragBusy=true;dragAct=act;change();dragRedraw();
  try{await save();}
  catch(e){back();weekAsked.clear();dragAct='';dragRedraw();error(e);}
  finally{dragBusy=false;dragAct='';for(const el of document.querySelectorAll('.block.saving'))el.classList.remove('saving');}
}
function moveEvent({source:s,event:e},{date:d,from,to}){
  const old={start:e.start,end:e.end},was={date:span(e).first,from:asTime(minuteOf(e.start)),to:asTime(minuteOf(e.end))};
  const start=e.start+Date.parse(d)-Date.parse(was.date)+(from-minuteOf(e.start))*60000,end=start+(to-from)*60000;
  // Naar Google gaat alleen de tijd. Een afspraak die alleen in Atlas staat, heeft ook zijn titel nodig.
  const base={action:'change',source:s.id,id:e.id,...(e.kind?{kind:e.kind}:{}),...(s.kind==='own'?{title:e.title}:{})};
  const text=(end-start===old.end-old.start?'Staat nu '+(d===was.date?'':date(d,{weekday:'long'})+' '):'Duurt nu '+duration(to-from)+' · ')+hm(from)+'–'+hm(to);
  return dragSave(eventAct(s.id,e),()=>Object.assign(e,{start,end}),()=>{Object.assign(e,old);eventBefore=null;},()=>{
    eventBefore={...base,...was};
    return saveEvent({...base,date:d,from:asTime(from),to:asTime(to)},text+(e.series?' · alleen deze keer':'')+(s.kind==='google'&&!demo?' · ook in Google':''));
  });
}
function moveTask(p,r,{date:d,from}){
  const old={date:p.date,at:p.at};
  return dragSave('week-item:'+d+'|'+r.id,()=>Object.assign(p,{date:d,at:asTime(from)}),()=>Object.assign(p,old),async()=>{
    await api('/ui/moment',{date:old.date,routine:r.id,to:d,at:asTime(from)});
    await load();toast(r.label+' staat nu '+spotText({date:d,at:from})+inGoogle(),'spot:'+[d,r.id,old.date,minuteIn(old.at)].join('|'),'Ongedaan maken');
  });
}

function dragStop(){
  if(!drag)return;
  clearTimeout(drag.timer);drag.ghost?.remove();drag.pill?.remove();
  drag.block?.classList.remove('lift','away');document.documentElement.removeAttribute('data-drag');
  drag=null;
}
function dragUnpick(){
  for(const el of document.querySelectorAll('.weekGrid .grip'))el.remove();
  document.querySelector('.weekGrid .picked')?.classList.remove('picked');
}
// Op een telefoon: na lang indrukken en loslaten krijgt het blok een greep aan de boven- en onderkant.
function dragPick(block){
  dragUnpick();block.classList.add('picked');
  if(!block.classList.contains('size'))return;
  for(const [kind,at] of [['from',block.offsetTop],['to',block.offsetTop+block.offsetHeight]]){
    const el=document.createElement('i');el.className='grip '+[...block.classList].find(c=>/^(tone|s-)/.test(c));el.dataset.kind=kind;
    el.style.cssText='top:'+at+'px;left:'+(block.offsetLeft+block.offsetWidth/2)+'px';block.parentNode.append(el);
  }
}
function dragStart(){
  const info=dragInfo(drag.block.dataset.act);
  if(dragBusy||!info||info.lock){
    toast(dragBusy?'Nog even, je vorige wijziging wordt opgeslagen.':info?info.lock:'Dit kun je hier niet verplaatsen.');
    dragClick=performance.now();dragStop();return false;
  }
  const grid=drag.block.closest('.weekGrid'),{from,to,size}=grid.dataset;
  const cols=[...grid.querySelectorAll('.col')].map(el=>({date:el.dataset.date,box:el.querySelector('.cells').getBoundingClientRect()})).filter(c=>!info.min||c.date>=info.min);
  if(!cols.length){dragStop();return false;}
  Object.assign(drag,{on:true,info,grid,cols,size:Number(size),range:[from*60,to*60],kind:info.size?drag.kind:'move'});
  drag.grab=(drag.y-cols[0].box.top)/drag.size*60+drag.range[0]-info.from;
  dragUnpick();
  drag.ghost=drag.block.cloneNode(true);drag.ghost.className=drag.block.className.replace(/\b(lift|saving|picked|narrow)\b/g,'')+' ghost';
  drag.ghost.removeAttribute('data-act');drag.ghost.setAttribute('aria-hidden','true');drag.ghost.tabIndex=-1;
  drag.pill=document.createElement('div');drag.pill.className='dragPill';
  // De kopie vertrekt precies vanaf het blok zelf.
  const base=grid.getBoundingClientRect(),box=drag.block.getBoundingClientRect(),at='transition:none;top:0;left:0;transform:translate('+(box.left-base.left)+'px,';
  drag.ghost.style.cssText=at+(box.top-base.top)+'px);width:'+box.width+'px;height:'+box.height+'px';
  drag.pill.style.cssText=at+(box.top-base.top-32)+'px)';
  grid.append(drag.ghost,drag.pill);
  void drag.ghost.offsetWidth;drag.pill.style.transition='';
  drag.block.classList.remove('lift');drag.block.classList.add('away');
  document.documentElement.dataset.drag=drag.kind==='move'?'move':'size';
  return true;
}
function dragMove(x,y){
  const {cols,info,size,range,grid,ghost,pill,kind}=drag;
  if(!grid.isConnected)return dragStop();
  const far=c=>Math.max(c.box.left-x,x-c.box.right,0),col=kind==='move'?cols.reduce((a,b)=>far(b)<far(a)?b:a):cols.find(c=>c.date===info.date);
  if(!col)return dragStop();
  const next={date:col.date,...dragTime({kind,from:info.from,to:info.to},(y-col.box.top)/size*60+range[0],drag.grab,range)};
  drag.next=next;
  const base=grid.getBoundingClientRect(),at=m=>(m-range[0])*size/60,top=col.box.top-base.top+at(next.from),height=Math.max(16,at(Math.min(next.to,range[1]))-at(next.from)-2);
  ghost.style.cssText='top:0;left:0;width:'+(col.box.width-2)+'px;height:'+height+'px;transform:translate('+(col.box.left-base.left)+'px,'+top+'px)';
  dragLabel(pill,base,col.box,next,kind!=='move',kind==='to'||top<=34?top+height+8:top-32);
}
// Het label staat boven je vinger en blijft binnen het raster.
function dragLabel(pill,base,box,t,long,top){
  pill.textContent=date(t.date,{weekday:'short',day:'numeric'})+' · '+hm(t.from)+'–'+hm(t.to)+(long?' · '+duration(t.to-t.from):'');
  const half=pill.offsetWidth/2,middle=Math.max(half,Math.min(base.width-half,box.left-base.left+box.width/2));
  pill.style.transform='translate('+(middle-half)+'px,'+top+'px)';
}

// Een lege plek vasthouden of eroverheen slepen maakt een nieuwe afspraak.
// Na de knop Afspraak is één tik genoeg, ook op een plek waar al iets staat.
const placing=()=>document.documentElement.hasAttribute('data-place');
let hover=null;
function freshPlace(target){
  const cells=target.closest?.('.weekGrid .cells,.tl');
  if(!cells||target.closest('button'))return null;
  const root=cells.closest('.weekGrid')??cells,{from,to,size}=root.dataset;
  return {root,cells,date:cells.closest('.col')?.dataset.date??state.daily.day,size:Number(size),range:[from*60,to*60]};
}
function freshMake(root){
  const ghost=document.createElement('div'),pill=document.createElement('div');
  ghost.className='fresh';ghost.innerHTML='<b>Nieuwe afspraak</b>';pill.className='dragPill';
  root.append(ghost,pill);return {root,ghost,pill};
}
function freshDraw({ghost,pill},place,press,y){
  const {root,cells,size,range}=place,box=cells.getBoundingClientRect(),base=root.getBoundingClientRect(),minute=v=>(v-box.top)/size*60+range[0];
  const t={date:place.date,...newTime(minute(press),y==null?null:minute(y),place.step,range)},at=m=>box.top-base.top+(m-range[0])*size/60,top=at(t.from),height=Math.max(14,at(t.to)-top-2);
  ghost.style.cssText='top:'+top+'px;height:'+height+'px;left:'+(box.left-base.left)+'px;width:'+(box.width-2)+'px';
  dragLabel(pill,base,box,t,true,top<=34?top+height+8:top-32);
  return t;
}
function hoverStop(){hover?.ghost.remove();hover?.pill.remove();hover=null;}
function placeStop(){document.documentElement.removeAttribute('data-place');hoverStop();}
function freshDown(e){
  const fresh=freshPlace(e.target);if(!fresh)return;
  const touch=e.pointerType!=='mouse',tap=placing();
  // Een vinger wijst minder precies dan een muis.
  fresh.step=touch||fresh.size<40?30:15;
  drag={id:e.pointerId,touch,fresh,x:e.clientX,y:e.clientY,ready:tap};
  if(tap)freshStart();else drag.timer=setTimeout(()=>{if(drag?.fresh===fresh&&!drag.on&&freshStart())navigator.vibrate?.(12);},touch?320:450);
}
function freshStart(){
  if(drag.fresh.date<state.now){toast('Deze dag is al geweest. Kies vandaag of later.');dragClick=performance.now();dragStop();return false;}
  clearTimeout(drag.timer);hoverStop();dragUnpick();
  Object.assign(drag,{on:true,...freshMake(drag.fresh.root)});
  drag.next=freshDraw(drag,drag.fresh,drag.y,null);
  document.documentElement.dataset.drag='size';
  return true;
}
// Met de muis zie je na de knop Afspraak alvast waar hij komt.
function freshHover(e){
  if(e.pointerType!=='mouse'||!placing())return;
  const place=freshPlace(e.target);
  if(!place||place.date<state.now)return hoverStop();
  if(hover?.root!==place.root||!hover.ghost.isConnected){hoverStop();hover=freshMake(place.root);hover.ghost.classList.add('hint');}
  place.step=place.size<40?30:15;freshDraw(hover,place,e.clientY,null);
}
// Het blok blijft staan tot je het formulier sluit.
function freshDone(){
  const t=drag.next;drag.ghost=null;dragStop();placeStop();dragClick=performance.now();newForm(t);
}
document.addEventListener('close',()=>{for(const el of document.querySelectorAll('.fresh'))el.remove();},true);
Object.assign(handlers,{
  'event-place'(d){
    if(placing())return placeStop();
    if(!document.querySelector('.planner .weekGrid'))return newForm(d?{date:d}:{});
    dragUnpick();document.documentElement.dataset.place='';
  },
  'event-form'(d){placeStop();newForm(d?{date:d}:{});}
});
document.addEventListener('pointerdown',e=>{
  if(drag||e.button||!e.isPrimary)return;
  const grip=e.target.closest?.('.weekGrid .grip'),block=grip?grip.parentNode.querySelector('.picked'):e.target.closest?.('.weekGrid button.block');
  if(!block){if(document.querySelector('.weekGrid .picked'))dragUnpick();else freshDown(e);return;}
  const box=block.getBoundingClientRect(),touch=e.pointerType!=='mouse',edge=Math.min(7,box.height/4),picked=block.classList.contains('picked');
  const kind=grip?.dataset.kind??(touch||!block.classList.contains('size')?'move':box.bottom-e.clientY<edge?'to':e.clientY-box.top<edge?'from':'move');
  if(!picked)dragUnpick();
  drag={id:e.pointerId,block,touch,kind,x:e.clientX,y:e.clientY,ready:picked,held:false};
  drag.timer=setTimeout(()=>{
    if(!drag||drag.on)return;
    const info=dragInfo(block.dataset.act);
    // Wat vaststaat zegt waarom, in plaats van niets te doen.
    if(!info||info.lock){if(touch){if(info)toast(info.lock);dragClick=performance.now()+600;}dragStop();return;}
    drag.ready=drag.held=true;block.classList.add('lift');navigator.vibrate?.(12);
  },touch?320:450);
});
document.addEventListener('pointermove',e=>{
  if(!drag)return freshHover(e);
  if(e.pointerId!==drag.id)return;
  if(!drag.on){
    const far=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
    // Schuift je vinger weg vóór het blok loskomt, dan was je aan het scrollen.
    if(drag.touch&&!drag.ready){if(far>10)dragStop();return;}
    if(far<5||!(drag.fresh?freshStart():dragStart()))return;
  }
  if(drag.fresh){
    if(!drag.fresh.root.isConnected)return dragStop();
    // Een beetje trillen telt nog niet als slepen.
    if(drag.moved||=Math.abs(e.clientY-drag.y)>(drag.touch?12:6))drag.next=freshDraw(drag,drag.fresh,drag.y,e.clientY);
    return;
  }
  dragMove(e.clientX,e.clientY);
});
document.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.fresh)return drag.on&&drag.fresh.root.isConnected?freshDone():dragStop();
  const {on,held,block,info,next}=drag;dragStop();
  if(!on&&!held)return;
  dragClick=performance.now();
  if(!on)dragPick(block);
  else if(next&&(next.date!==info.date||next.from!==info.from||next.to!==info.to))Promise.resolve(info.save(next)).catch(error);
});
document.addEventListener('pointercancel',e=>{if(drag&&e.pointerId===drag.id)dragStop();});
// Zolang je een blok vasthebt, beweegt de pagina niet mee.
document.addEventListener('touchmove',e=>{if(drag&&(drag.on||drag.ready)&&e.cancelable)e.preventDefault();},{passive:false});
document.addEventListener('contextmenu',e=>{if(drag?.touch||e.target.closest?.('.weekGrid,.tl,#modal')&&performance.now()-dragClick<800)e.preventDefault();});
document.addEventListener('touchend',e=>{if(e.cancelable&&performance.now()-dragClick<60)e.preventDefault();},{passive:false});
// Na het loslaten volgt nog een klik. Die mag de afspraak niet openen en het nieuwe formulier niet sluiten.
document.addEventListener('click',e=>{if(e.detail&&performance.now()-dragClick<350&&e.target.closest?.('.weekGrid,.tl,#modal')){e.preventDefault();e.stopImmediatePropagation();}},true);
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!drag&&!placing()&&!document.querySelector('.weekGrid .picked'))return;
  dragClick=performance.now();dragStop();dragUnpick();placeStop();
});

// Vegen met je vinger gaat een week terug of verder. Het raster schuift mee en springt terug als je te vroeg loslaat.
let swipe=null,swipeBusy=false;
// De week waar je heen veegt, of niets als die er niet is: Weekplan kent alleen deze en de volgende week.
function swipeWeek(step){
  // Eerst de andere helft van deze week, daarna pas de volgende.
  if(swipe.box.id!=='planRows'&&halved()&&!(page==='planner'&&plannerView()==='list')&&lateHalf(shownWeek())!==step>0)return 'half';
  if(page==='planner')return dayadd(state.daily.week.week,7*step);
  const now=mondayOf(state.now),to=dayadd(planWeek(),7*step);
  return [now,dayadd(now,7)].includes(to)?to:'';
}
function swipeStop(){
  if(swipe?.on)Object.assign(swipe.box.style,{transition:'transform .22s,opacity .22s',transform:'',opacity:''});
  swipe=null;
}
async function swipeTo(step,to,box){
  const root=document.documentElement;
  swipeBusy=true;root.dataset.turn=step>0?'next':'prev';
  box.classList.add('leaving');
  Object.assign(box.style,{transition:'transform .16s ease-in,opacity .16s ease-in',transform:'translateX('+-40*step+'%)',opacity:.15});
  if(halved())half=to==='half'?{week:shownWeek(),late:step>0}:{week:to,late:step<0};
  try{await (to==='half'?halfDraw():page==='planner'?action('week-shift:'+7*step):handlers['week-pick'](to));}
  catch(e){box.classList.remove('leaving');Object.assign(box.style,{transform:'',opacity:''});error(e);}
  finally{swipeBusy=false;setTimeout(()=>{if(!swipeBusy)root.removeAttribute('data-turn');},400);}
}
document.addEventListener('pointerdown',e=>{
  swipeStop();
  if(e.pointerType==='mouse'||!e.isPrimary||swipeBusy||placing()||drag?.ready)return;
  const box=e.target.closest?.('#planDays,#planRows,#weekBox');
  if(box)swipe={id:e.pointerId,box,x:e.clientX,y:e.clientY,time:e.timeStamp};
});
document.addEventListener('pointermove',e=>{
  if(!swipe||e.pointerId!==swipe.id)return;
  if(drag?.on||drag?.ready)return swipeStop();
  const dx=e.clientX-swipe.x,dy=Math.abs(e.clientY-swipe.y);
  if(!swipe.on){
    if(dy>12&&dy>Math.abs(dx))return swipeStop();
    if(Math.abs(dx)<14||Math.abs(dx)<dy*1.4)return;
    swipe.on=true;dragStop();
  }
  const step=dx<0?1:-1;
  if(step!==swipe.step){swipe.step=step;swipe.to=swipeWeek(step);if(swipe.to&&swipe.to!=='half')getSchedule(swipe.to).catch(()=>{});}
  swipe.dx=dx;
  Object.assign(swipe.box.style,{transition:'none',transform:'translateX('+(swipe.to?dx:dx/5)+'px)',opacity:swipe.to?Math.max(.35,1-Math.abs(dx)/500):''});
});
document.addEventListener('pointerup',e=>{
  if(!swipe||e.pointerId!==swipe.id)return;
  const {on,dx,step,to,box,time}=swipe,far=Math.abs(dx??0);
  if(!on){swipe=null;return;}
  dragClick=performance.now();
  if(to&&(far>80||far>30&&far/(e.timeStamp-time)>.4)){swipe=null;swipeTo(step,to,box);}else swipeStop();
});
document.addEventListener('pointercancel',e=>{if(e.pointerId===swipe?.id)swipeStop();});
