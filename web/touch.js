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
  if(!document.hidden&&state&&!document.querySelector('dialog[open]')&&Date.now()-state.loaded>30000&&['link','home','week'].includes(page))poll();
});
// Zonder deze luisteraar toont Safari niet dat je een knop indrukt.
document.addEventListener('touchstart',()=>{},{passive:true});
