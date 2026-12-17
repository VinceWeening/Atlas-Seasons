'use strict';
// Gedrag dat je op een iPhone verwacht: bladen wegvegen, ruimte voor het toetsenbord en verse gegevens als je terugkomt.
const sheetMode=()=>matchMedia('(max-width:899px),(max-width:1000px) and (max-height:500px)').matches;
let sheet=null;
modal.addEventListener('touchstart',e=>{
  // Alleen vanaf de kop. Zo blijven lijsten in het blad gewoon scrollen.
  if(!sheetMode()||e.touches.length>1||!e.target.closest('#modal>header')||e.target.closest('button'))return;
  sheet={y:e.touches[0].clientY,time:e.timeStamp,far:0};
},{passive:true});
modal.addEventListener('touchmove',e=>{
  if(!sheet)return;
  sheet.far=Math.max(0,e.touches[0].clientY-sheet.y);
  if(e.cancelable)e.preventDefault();
  Object.assign(modal.style,{transition:'none',transform:'translateY('+sheet.far+'px)'});
},{passive:false});
function sheetEnd(e){
  if(!sheet)return;
  const {far,time}=sheet,fast=far>30&&far/(e.timeStamp-time)>.6;sheet=null;
  if(e.type==='touchend'&&(far>110||fast)){modal.style.transform='';modal.style.transition='';modal.close();return;}
  Object.assign(modal.style,{transition:motion()==='full'?'transform .25s':'none',transform:''});
}
modal.addEventListener('touchend',sheetEnd);modal.addEventListener('touchcancel',sheetEnd);
modal.addEventListener('close',()=>{sheet=null;modal.style.transform='';});
// iOS schuift het toetsenbord over de pagina. Het blad schuift mee omhoog, zodat je ziet wat je typt.
const view=window.visualViewport;
function keyboard(){
  const high=view.scale>1.05?0:Math.max(0,Math.round(innerHeight-view.height-view.offsetTop));
  document.documentElement.style.setProperty('--kb',(high>80?high:0)+'px');
}
if(view){view.addEventListener('resize',keyboard);view.addEventListener('scroll',keyboard);}
// iOS zet een app op de achtergrond stil. Kom je terug, dan ververst Atlas meteen.
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&pref('refresh')!=='off'&&state&&!document.querySelector('dialog[open]')&&Date.now()-state.loaded>30000&&['link','home','week'].includes(page))poll();
});
// Zonder deze luisteraar toont Safari niet dat je een knop indrukt.
document.addEventListener('touchstart',()=>{},{passive:true});
// Veeg een challenge naar rechts om hem af te vinken en naar links om hem naar morgen te schuiven. De melding erna kan het terugdraaien.
let rowSwipe=null,rowSwiped=0;
document.addEventListener('touchstart',e=>{
  const row=e.target.closest('.tasks .task');
  if(!row||e.touches.length>1||row.querySelector('.tick')?.disabled||state?.daily.day!==state?.now)return;
  rowSwipe={row,x:e.touches[0].clientX,y:e.touches[0].clientY,dx:0,on:false};
},{passive:true});
document.addEventListener('touchmove',e=>{
  if(!rowSwipe)return;
  const dx=e.touches[0].clientX-rowSwipe.x,dy=e.touches[0].clientY-rowSwipe.y;
  if(!rowSwipe.on){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){rowSwipe=null;return;}if(Math.abs(dx)<12)return;rowSwipe.on=true;}
  if(e.cancelable)e.preventDefault();
  const done=rowSwipe.row.classList.contains('isDone');
  rowSwipe.dx=Math.max(done?0:-140,Math.min(done?0:140,dx));
  rowSwipe.row.style.setProperty('--swipe',rowSwipe.dx+'px');
  rowSwipe.row.dataset.swipe=rowSwipe.dx>80?'done':rowSwipe.dx<-80?'later':'';
},{passive:false});
function swipeEnd(){
  if(!rowSwipe)return;
  const {row,dx,on}=rowSwipe;rowSwipe=null;
  row.style.removeProperty('--swipe');delete row.dataset.swipe;
  if(!on)return;
  // Na een veeg telt de tik niet ook nog als klik.
  rowSwiped=Date.now();
  const id=row.dataset.flip?.slice(5);if(!id||Math.abs(dx)<80)return;
  const back=dx>0?tickNow(row.querySelector('.tick')):null;
  action((dx>0?'done:':'defer:')+id).catch(e=>{back?.();error(e);});
}
document.addEventListener('click',e=>{if(Date.now()-rowSwiped<400&&e.target.closest('.task')){e.stopPropagation();e.preventDefault();}},true);
document.addEventListener('touchend',swipeEnd);document.addEventListener('touchcancel',swipeEnd);

// Lang drukken op een maan opent een kort menu: afvinken, plannen of naar morgen.
let moonTimer=null,moonHeld=false;
document.addEventListener('pointerdown',e=>{
  const m=e.target.closest('.moon:not(.goalMoon)');if(!m||e.button>0)return;
  moonHeld=false;clearTimeout(moonTimer);
  moonTimer=setTimeout(()=>{moonHeld=true;buzz('tick');moonMenu(m.dataset.act.slice(5));},480);
});
['pointerup','pointercancel','pointerleave'].forEach(k=>document.addEventListener(k,()=>clearTimeout(moonTimer)));
document.addEventListener('pointermove',e=>{if(moonTimer&&(Math.abs(e.movementX)>4||Math.abs(e.movementY)>4))clearTimeout(moonTimer);});
document.addEventListener('click',e=>{if(moonHeld&&e.target.closest('.moon')){moonHeld=false;e.stopPropagation();e.preventDefault();}},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest('.moon'))e.preventDefault();});
function moonMenu(id){
  const r=routine(id);if(!r)return;
  const a=taskAction(id),done=a==='done',p=proposals().find(x=>x.r.id===id&&x.at!=null);
  show(r.label,'<p>'+esc(r.skill)+' · '+duration(r.minutes)+' · +'+r.xp+' XP</p><div class="menuList">'+
    btn('done:'+id,'<i class="tile">'+icon(done?'sync':'check')+'</i><span>'+(done?'Weer openzetten':'Voltooien')+'</span>')+
    (done?'':p?btn('plan:'+id+'|'+hm(p.at).replace('.',':'),'<i class="tile">'+icon('calendar')+'</i><span>Inplannen om '+hm(p.at)+'</span>'):btn('accept:'+id,'<i class="tile">'+icon('calendar')+'</i><span>Op mijn planning</span>'))+
    (done?'':btn('defer:'+id,'<i class="tile">'+icon('right')+'</i><span>Naar morgen</span>'))+
    btn('task:'+id,'<i class="tile">'+icon('file')+'</i><span>Alles over deze challenge</span>')+'</div>');
}
