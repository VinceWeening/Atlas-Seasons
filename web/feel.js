'use strict';
// Beweging die laat zien wat er veranderde. Alles is kort, te onderbreken en staat uit bij Rustig en Uit.
// Ideeën uit number-flow (rollende cijfers), auto-animate (rijen die verhuizen), sonner en vaul (veer en snelheid). De code is eigen werk.
const lively=()=>motion()==='full';
const springy='cubic-bezier(.22,1.2,.36,1)',glide='cubic-bezier(.32,.72,0,1)';
const meterKey=(m,seen)=>{const k=m.getAttribute('aria-label')+'|'+(m.closest('[data-act]')?.dataset.act??''),n=seen.get(k)??0;seen.set(k,n+1);return k+n;};
function snapshot(){
  if(!lively()||!root.firstChild||document.hidden)return null;
  const seen=new Map(),was={page:root.dataset.page,flip:new Map(),roll:new Map(),meter:new Map(),nav:null};
  for(const el of root.querySelectorAll('[data-flip]'))was.flip.set(el.dataset.flip,el.getBoundingClientRect());
  for(const el of root.querySelectorAll('[data-roll]'))was.roll.set(el.dataset.roll,el.dataset.now??el.textContent);
  for(const m of root.querySelectorAll('main .meter'))was.meter.set(meterKey(m,seen),m.firstElementChild.style.width);
  was.nav=root.querySelector('nav .nav.selected:not(.desk),nav .nav.parent')?.getBoundingClientRect();
  return was;
}
function settle(was){
  root.dataset.page=page;
  globe.mount(!was||was.page!==page);
  if(!was||!lively())return;
  const tab=root.querySelector('nav .nav.selected:not(.desk),nav .nav.parent'),now=tab?.getBoundingClientRect();
  // Het vlak achter de gekozen tab schuift naar zijn nieuwe plek.
  if(sheetMode()&&was.nav&&now&&Math.abs(was.nav.left-now.left)+Math.abs(was.nav.top-now.top)>4){
    const glow=document.createElement('i');glow.className='navGlide';tab.prepend(glow);
    glow.animate([{transform:'translate('+(was.nav.left-now.left)+'px,'+(was.nav.top-now.top)+'px)'},{transform:'none'}],{duration:320,easing:glide});
  }
  if(was.page!==page)return;
  for(const el of root.querySelectorAll('[data-flip]')){
    const a=was.flip.get(el.dataset.flip),b=el.getBoundingClientRect();
    if(!a||!b.width){if(b.width&&a===undefined)el.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});continue;}
    const x=a.left-b.left,y=a.top-b.top;
    if(Math.abs(x)+Math.abs(y)>2&&Math.abs(y)<innerHeight)el.animate([{translate:x+'px '+y+'px'},{translate:'0 0'}],{duration:360,easing:glide});
  }
  for(const el of root.querySelectorAll('[data-roll]')){const a=was.roll.get(el.dataset.roll);if(a!=null&&a!==el.textContent)roll(el,a,el.textContent);}
  const seen=new Map();
  for(const m of root.querySelectorAll('main .meter')){
    const a=was.meter.get(meterKey(m,seen)),i=m.firstElementChild;
    if(a&&a!==i.style.width)i.animate([{width:a},{width:i.style.width}],{duration:700,easing:glide});
  }
}
// Alleen de cijfers die veranderen rollen door, omhoog bij meer en omlaag bij minder.
function roll(el,from,to){
  if(!lively()||from===to||to.length>12)return;
  const value=s=>Number(s.replace(/\./g,'').replace(',','.').split('/')[0]),up=!(value(to)<value(from)),old=from.padStart(to.length).slice(-to.length);
  el.dataset.now=to;el.setAttribute('aria-label',to);
  el.innerHTML=[...to].map((c,i)=>c===old[i]?'<span aria-hidden="true">'+esc(c)+'</span>':'<span class="digit" aria-hidden="true"><i>'+esc(c)+'</i><i class="'+(up?'below':'above')+'">'+esc(old[i].trim()||'\u00A0')+'</i></span>').join('');
  const parts=[...el.querySelectorAll('.digit')];
  const runs=parts.map((p,i)=>p.animate([{transform:'translateY('+(up?'-100%':'100%')+')'},{transform:'none'}],{duration:520,delay:i*35,easing:glide,fill:'backwards'}));
  Promise.allSettled(runs.map(r=>r.finished)).then(()=>{if(el.isConnected&&el.dataset.now===to){el.textContent=to;el.removeAttribute('aria-label');delete el.dataset.now;}});
}
// Kleine vonken in de kleur van de skill, vanaf de plek waar je tikt.
function spark(x,y,tone,n=10,far=46){
  if(!lively())return;
  const box=document.createElement('div');box.className='sparks';box.style.cssText='left:'+x+'px;top:'+y+'px;--tone:'+tone;box.setAttribute('aria-hidden','true');
  (document.querySelector('dialog[open]')??document.body).append(box);
  for(let i=0;i<n;i++){
    const p=document.createElement('i'),a=2*Math.PI*(i+.5*Math.random())/n,d=far*(.65+.5*Math.random());box.append(p);
    p.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:'translate(calc(-50% + '+Math.cos(a)*d+'px),calc(-50% + '+Math.sin(a)*d+'px)) scale(.2)',opacity:0}],{duration:520+180*Math.random(),easing:'cubic-bezier(.1,.8,.3,1)',fill:'forwards'});
  }
  setTimeout(()=>box.remove(),760);
}
// Van scherm wisselen. Staat je planeet op allebei, dan vliegt hij naar zijn nieuwe plek.
// Tik je snel door, dan telt alleen de laatste tik.
let trip=null,wish=null;
// WebKit (Safari en elke browser op iPhone en iPad) crasht soms bij een View Transition terwijl de planeet op WebGL draait.
// Daar wisselt het scherm met een korte vervaging.
const fragileTransition=/AppleWebKit/.test(navigator.userAgent)&&!/Chrome\/|Edg\//.test(navigator.userAgent);
function arrive(go){
  go();
  const m=root.querySelector('main');if(!m||!lively())return;
  m.classList.remove('arrive');void m.offsetWidth;m.classList.add('arrive');
}
async function travel(go,to){
  wish=go;
  while(trip)await trip;
  if(wish!==go)return;
  if(!lively()||document.hidden||to===page)return go();
  if(!document.startViewTransition||fragileTransition&&globe.ready)return arrive(go);
  const t=document.startViewTransition(go);t.ready.catch(()=>{});t.finished.catch(()=>{});
  trip=t.updateCallbackDone.catch(()=>{}).then(()=>{trip=null;});
  await t.updateCallbackDone;
}
function buzz(kind){
  // In de iPhone-app geeft de schil een tik. Op Android doet de browser dat.
  if(pref('haptics')!=='off'){
    try{window.webkit?.messageHandlers?.haptic?.postMessage(kind);}catch{}
    if(lively())navigator.vibrate?.(kind==='level'?[18,60,30]:12);
  }
  sound(kind);
}
// Geluid staat standaard uit. Aan in Instellingen: een zacht tikje bij een vinkje en drie tonen bij een nieuw level.
let ear=null;
function sound(kind){
  if(pref('sound')!=='on')return;
  try{
    const Sound=window.AudioContext||window.webkitAudioContext;if(!Sound)return;ear??=new Sound();if(ear.state==='suspended')ear.resume();
    const notes=kind==='level'?[523.25,659.25,783.99]:kind==='undo'?[440]:[880,1318.5],t=ear.currentTime;
    notes.forEach((f,i)=>{
      const o=ear.createOscillator(),g=ear.createGain(),at=t+i*(kind==='level'?.11:.05);
      o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(kind==='level'?.12:.07,at+.01);g.gain.exponentialRampToValueAtTime(.0001,at+(kind==='level'?.5:.16));
      o.connect(g).connect(ear.destination);o.start(at);o.stop(at+.55);
    });
  }catch{}
}
const toneAt=el=>getComputedStyle(el).getPropertyValue('--tone').trim()||'#83D4FF';
// Een vinkje reageert meteen. Het antwoord van de server volgt, en bij een fout draait Atlas het terug.
function tickNow(b){
  if(!b?.matches('.tick')||b.getAttribute('aria-pressed')==='true')return null;
  const row=b.closest('.task'),r=b.getBoundingClientRect();
  b.setAttribute('aria-pressed','true');row.classList.add('isDone');b.classList.add('just');
  spark(r.left+r.width/2,r.top+r.height/2,toneAt(row.querySelector('sub')));buzz('tick');
  return ()=>{b.setAttribute('aria-pressed','false');row.classList.remove('isDone');b.classList.remove('just');};
}
// De beloning: je levelring loopt vol terwijl de XP erbij komt.
function reward(xp,skill,before,undo){
  clearTimeout(timer);
  const g=state.game,t=$('#toast'),todo=taskRows(),left=todo.filter(r=>!isDone(r.id)).length,all=isToday()&&todo.length>1&&!left;
  const same=before.level===g.level,from=same?before.into/before.need:0,len=100;
  t.innerHTML='<span class="gain '+skillClass(skill)+'"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="'+len*Math.min(1,g.into/g.need)+' 100"/></svg><b>'+g.level+'</b></span>'+
    '<span><b>+'+num(xp)+' XP</b><sub>'+(all?'Alles van vandaag is af':esc(skill)+(isToday()&&left?' · nog '+left+' vandaag':''))+'</sub></span>'+btn(undo,'Ongedaan','','Ongedaan maken');
  t.className='show gainToast'+(all?' all':'');
  if(lively())t.querySelector('circle+circle').animate([{strokeDasharray:len*from+' 100'},{strokeDasharray:len*Math.min(1,g.into/g.need)+' 100'}],{duration:900,delay:160,easing:glide,fill:'backwards'});
  if(all)setTimeout(()=>globe.push(2.4),200);
  timer=setTimeout(()=>{t.className='';},6000);
}
const isDone=id=>state.daily.current.some(x=>x.routine===id&&x.action==='done');

// Een nieuw level krijgt het hele scherm. Atlas onthoudt per seizoen welk level je al zag.
function levelCheck(){
  const g=state.game,key=g.season.year+':'+g.level,old=pref('level');
  if(old===key)return false;
  const [year,level]=(old??'').split(':');
  if(old&&year===String(g.season.year)&&Number(level)<g.level&&(document.hidden||document.querySelector('dialog[open]')))return true;
  set('level',key);
  if(!old||year!==String(g.season.year)||Number(level)>=g.level)return false;
  levelShow(Number(level));return true;
}
function levelShow(from){
  // Beloningen als melding: geen volledig scherm, wel een tik en een korte melding.
  if(pref('rewards')==='quiet'){buzz('level');toast('Level '+state.game.level+' · '+state.game.rank);globe.push(2);return;}
  const g=state.game,before=ranks.findLast(([,n])=>from>=n)[0],up=before!==g.rank;
  revealed=[];reveal.className='level';reveal.style.setProperty('--rar',rankTone[g.rank]??'#83D4FF');
  const high=up?'<small>Nieuwe rang op level</small>':'';
  reveal.innerHTML=stars(state.year.completed)+'<div class="levelGlobe">'+globeSlot('big')+'</div><div class="late">'+high+'<b class="levelNo">'+from+'</b><h2>'+(up?esc(g.rank):'Nieuw level')+'</h2><p>'+
    (up&&g.level>=10&&from<10?'Je planeet heeft nu een ring. De kleur groeit mee met je rang.':g.nextRank?'Nog '+(g.nextRank.from-g.level)+(g.nextRank.from-g.level===1?' level':' levels')+' tot '+esc(g.nextRank.name)+'.':'Je hebt de hoogste rang.')+'</p></div>'+btn('reveal-close','Verder','primary');
  reveal.showModal();globe.mount(false);globe.push(4.5);buzz('level');
  const no=reveal.querySelector('.levelNo');
  if(!lively()){no.textContent=g.level;return;}
  setTimeout(()=>{if(!no.isConnected)return;no.textContent=g.level;roll(no,String(from),String(g.level));const r=no.getBoundingClientRect();spark(r.left+r.width/2,r.top+r.height/2,rankTone[g.rank]??'#83D4FF',22,130);},720);
}
// Na een vinkje krijg je eerst je XP te zien en daarna pas een prestatie of level.
let hold=0;
const ranks=[['Brons',1],['Zilver',10],['Goud',20],['Platina',28],['Diamant',36],['Crystal',45],['Legendary',55],['Mythic',70]];
