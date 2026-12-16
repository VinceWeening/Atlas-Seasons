'use strict';
// Verslepen en inkorten in het weekraster van Agenda en Weekplan.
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
  drag.block.classList.remove('lift','away');document.documentElement.removeAttribute('data-drag');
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
  pill.textContent=date(next.date,{weekday:'short',day:'numeric'})+' · '+hm(next.from)+'–'+hm(next.to)+(kind==='move'?'':' · '+duration(next.to-next.from));
  // Het label staat boven je vinger en blijft binnen het raster.
  const half=pill.offsetWidth/2,middle=Math.max(half,Math.min(base.width-half,col.box.left-base.left+col.box.width/2));
  pill.style.transform='translate('+(middle-half)+'px,'+(kind==='to'||top<=34?top+height+8:top-32)+'px)';
}
document.addEventListener('pointerdown',e=>{
  if(drag||e.button||!e.isPrimary)return;
  const grip=e.target.closest?.('.weekGrid .grip'),block=grip?grip.parentNode.querySelector('.picked'):e.target.closest?.('.weekGrid button.block');
  if(!block){dragUnpick();return;}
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
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.on){
    const far=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
    // Schuift je vinger weg vóór het blok loskomt, dan was je aan het scrollen.
    if(drag.touch&&!drag.ready){if(far>10)dragStop();return;}
    if(far<5||!dragStart())return;
  }
  dragMove(e.clientX,e.clientY);
});
document.addEventListener('pointerup',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {on,held,block,info,next}=drag;dragStop();
  if(!on&&!held)return;
  dragClick=performance.now();
  if(!on)dragPick(block);
  else if(next&&(next.date!==info.date||next.from!==info.from||next.to!==info.to))Promise.resolve(info.save(next)).catch(error);
});
document.addEventListener('pointercancel',e=>{if(drag&&e.pointerId===drag.id)dragStop();});
// Zolang je een blok vasthebt, beweegt de pagina niet mee.
document.addEventListener('touchmove',e=>{if(drag&&(drag.on||drag.ready)&&e.cancelable)e.preventDefault();},{passive:false});
document.addEventListener('contextmenu',e=>{if(drag?.touch||e.target.closest?.('.weekGrid')&&performance.now()-dragClick<800)e.preventDefault();});
// Na het loslaten volgt nog een klik. Die mag de afspraak niet openen.
document.addEventListener('click',e=>{if(e.detail&&performance.now()-dragClick<350&&e.target.closest?.('.weekGrid')){e.preventDefault();e.stopImmediatePropagation();}},true);
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!drag&&!document.querySelector('.weekGrid .picked'))return;
  dragClick=performance.now();dragStop();dragUnpick();
});
