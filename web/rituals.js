'use strict';
// Rituelen rond je dag: de eerste keer, de dag afsluiten en je planeet delen.

// Eerste keer: je kiest drie skills, je planeet krijgt land in die kleuren en de manen zijn je challenges.
let focusPick=null;
const focusSkills=()=>focusPick??JSON.parse(pref('focus')||'[]');
function firstRun(force){
  if(!force&&(demo||!state||state.year.completed||pref('focus')!==null||modal.open||page!=='home'))return;
  focusPick=[];
  show('Welkom bij Atlas','<div class="planetShow first">'+stars(40)+globeSlot('big')+'</div>'+
    '<p>Dit is jouw planeet. Kies drie skills waar je dit seizoen mee begint. Het land krijgt hun kleur.</p>'+
    '<form id="focus"><fieldset class="focusPick"><legend>Kies er drie</legend>'+Object.keys(skillTone).map(k=>
      '<label class="'+skillClass(k)+'"><input type="checkbox" name="skill" value="'+esc(k)+'"><span>'+icon(skillIcons[k]||'spark')+esc(k)+'</span></label>').join('')+'</fieldset>'+
    '<p class="warning" role="alert"></p><div class="actions"><button class="primary">Planeet maken</button>'+btn('focus-skip','Later','ghost')+'</div></form>');
  globe.mount(true);
}
document.addEventListener('change',e=>{
  const f=e.target.closest('#focus');if(!f)return;
  const all=[...f.querySelectorAll('input:checked')];
  // Hooguit drie. De oudste keuze valt af, zodat je niet hoeft terug te klikken.
  if(all.length>3)(all.find(x=>x!==e.target&&x.value===focusPick?.[0])??all.find(x=>x!==e.target)).checked=false;
  focusPick=[...f.querySelectorAll('input:checked')].map(x=>x.value);
  f.querySelector('.warning').textContent='';
  globe.mount(false);globe.push(.8);
});
submits.focus=(b,f)=>{
  const pick=[...f.querySelectorAll('input:checked')].map(x=>x.value);
  if(!pick.length){f.querySelector('.warning').textContent='Kies minstens één skill.';return;}
  set('focus',JSON.stringify(pick));focusPick=null;modal.close();
  setTimeout(()=>{globe.mount(true);toast('Je planeet heeft land. Elke maan is een challenge van vandaag.');buzz('level');sound('level');},360);
};

// 's Avonds: wat je deed, wat nog openstaat en hoe morgen eruitziet.
const evening=()=>isToday()&&new Date().getHours()>=20;
function closeDay(){
  const d=state.daily,rows=taskRows(),done=d.current.filter(x=>x.action==='done'),open=rows.filter(r=>!['done','defer','skip'].includes(taskAction(r.id)));
  const xp=done.reduce((n,x)=>n+x.xp,0),tomorrow=dayadd(d.day,1),events=(dayEvents(tomorrow)??[]).filter(e=>!e.allDay&&e.kind!=='rest');
  const next=state.days.find(x=>x.date===tomorrow),g=state.game;
  show('Dag afsluiten','<div class="numbers small">'+[['Challenges',done.length+'/'+rows.length],['XP vandaag',num(xp)],['Op rij',g.streak]].map(([k,v])=>'<div>'+v+'<sub>'+k+'</sub></div>').join('')+'</div>'+
    (open.length?'<h4>Nog open</h4>'+open.map(r=>'<div class="closeRow">'+tile(r.skill)+'<span><b>'+esc(r.label)+'</b><sub>+'+r.xp+' XP</sub></span><span class="actions">'+btn('done:'+r.id,'Gedaan','soft')+btn('defer:'+r.id,'Morgen','ghost')+'</span></div>').join('')
      :'<p class="good">Alles van vandaag is afgerond.</p>')+
    '<h4>Morgen</h4>'+(events.length?events.slice(0,3).map(e=>line(hm(e.from),e.title)).join('')+(events.length>3?'<p>En nog '+(events.length-3)+' meer.</p>':''):
      next?.busy?'<p>'+hours(next.busy)+' aan afspraken.</p>':'<p>Nog niets in je agenda.</p>')+
    '<div class="actions">'+btn('close-done','Welterusten','primary')+btn('checkin','Check-in','ghost')+'</div>');
}

// Je planeet als plaatje om te delen. Alleen je level, je reeks en je skills, geen agenda of gezondheid.
async function sharePlanet(){
  const g=state.game,f=globe.facts(),side=1080,high=1350,c=document.createElement('canvas');
  c.width=side;c.height=high;const p=c.getContext('2d');
  p.fillStyle='#0B0C0F';p.fillRect(0,0,side,high);
  let s=20261;const next=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let i=0;i<Math.min(260,40+state.year.completed);i++){p.globalAlpha=.2+.6*next();p.fillStyle='#fff';p.beginPath();p.arc(next()*side,next()*high,next()>.9?2.4:1.3,0,7);p.fill();}
  p.globalAlpha=1;
  const shot=globe.snap(1400);if(shot)p.drawImage(shot,side/2-700,560-700);
  const font=(w,px)=>w+' '+px+'px Geist,system-ui,sans-serif';
  p.textAlign='center';p.fillStyle='#E9EDF2';p.font=font(600,40);p.fillText(display(),side/2,1000);
  p.font=font(700,120);p.fillText('Level '+g.level,side/2,1130);
  p.font=font(500,40);p.fillStyle='#83D4FF';p.fillText(g.rank+' · '+num(state.year.xp)+' XP dit jaar · '+g.streak+(g.streak===1?' dag':' dagen')+' op rij',side/2,1200);
  p.font=font(500,30);p.textAlign='left';
  const top=f.shares.slice(0,4);let x=side/2-top.reduce((n,[k])=>n+p.measureText(k).width+70,0)/2;
  for(const [k] of top){p.fillStyle=skillTone[k];p.beginPath();p.arc(x+12,1262,11,0,7);p.fill();p.fillStyle='#AEB6C2';p.fillText(k,x+32,1273);x+=p.measureText(k).width+70;}
  p.fillStyle='#6B7480';p.font=font(500,26);p.textAlign='center';p.fillText('Atlas Seasons',side/2,1325);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));
  const file=new File([blob],'atlas-planeet.png',{type:'image/png'});
  // Kan het toestel bestanden delen, dan opent het deelvenster. Anders, of als dat mislukt, sla je het plaatje op.
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'Mijn planeet in Atlas'});return;}catch(e){if(e.name==='AbortError')return;}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  toast('Plaatje opgeslagen');
}

Object.assign(handlers,{
  'focus-skip'(){set('focus','[]');focusPick=null;modal.close();setTimeout(()=>globe.mount(),360);},
  'close-day':closeDay,
  'close-done'(){set('closed',state.now);modal.close();toast('Welterusten. Morgen staat klaar.');render(false);},
  'share-planet':sharePlanet,
});
