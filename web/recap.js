'use strict';
// Wrapped: je week, maand of seizoen als een reeks kaarten. De deelbare versie laat je gezondheid weg.
const recapWord={week:'week',month:'maand',season:'seizoen'};
const story=document.querySelector('#story');
let told=null,step=0,shareable=false;
function recapPage(){
  const data=pageData.recap;
  if(!data)return waiting;
  // De oppervlakte van het bolletje is je XP. Een sterke week valt zo meteen op.
  const ball=(r,list)=>'<span class="ball" aria-hidden="true"><i style="--size:'+Math.max(9,Math.round(38*Math.sqrt(r.xp/Math.max(1,...list.map(x=>x.xp)))))+'px"></i></span>';
  const card=(r,big,list)=>btn('recap:'+r.kind+'|'+r.key,(big?globeSlot():ball(r,list))+'<span><b>'+esc(r.name)+'</b><sub>'+shortDate(r.from)+' tot en met '+shortDate(r.to)+(r.closed?'':' · loopt nog')+'</sub></span><span class="mono">'+num(r.xp)+' XP</span>'+icon('play'),'recapCard'+(big?' big':''));
  const group=(title,list,big)=>list.length?'<section class="panel"><h3>'+title+'</h3>'+list.map((r,i)=>card(r,big&&!i,list)).join('')+'</section>':'';
  if(!data.week.length)return '<section class="panel"><h3>Nog niets om op terug te kijken</h3><p>Rond je eerste challenge af. Daarna maakt Atlas elke week een terugblik.</p>'+btn('page:home','Naar Vandaag','soft')+'</section>';
  return '<div class="stack">'+group('Seizoen',data.season,true)+'<div class="grid even">'+group('Per week',data.week)+group('Per maand',data.month)+'</div></div>';
}
function storyCards(r){
  const word=recapWord[r.kind],name=r.kind==='season'?r.name:lowerFirst(r.name),out=[],had=r.healthBefore,h=r.health;
  const big=(v,unit='')=>'<strong class="huge">'+v+(unit?'<small>'+unit+'</small>':'')+'</strong>';
  const add=(tone,title,body)=>out.push({tone,html:'<h2>'+title+'</h2>'+body});
  add('dawn','Jouw '+esc(name),big(num(r.xp),'XP')+'<p>'+(r.closed?'':'Tot nu toe: ')+num(r.completed)+(r.completed===1?' challenge':' challenges')+' op '+num(r.activeDays)+(r.activeDays===1?' dag.':' dagen.')+'</p><p class="hint">Tik rechts om verder te gaan</p>');
  add('gold','Je level','<div class="climb">'+big(r.levelFrom)+icon('right')+big(r.levelTo)+'</div><p>'+(r.levelTo>r.levelFrom?'Je klom '+(r.levelTo-r.levelFrom)+(r.levelTo-r.levelFrom===1?' level':' levels')+' en staat in rang '+esc(r.rank)+'.':'Je bleef op level '+r.levelTo+', in rang '+esc(r.rank)+'.')+'</p>'+
    (r.xpBefore?'<p>'+(r.kind==='week'?'De week':r.kind==='month'?'De maand':'Het seizoen')+' ervoor verdiende je '+num(r.xpBefore)+' XP.</p>':''));
  if(r.best){
    const top=Math.max(1,...r.bars.map(b=>b.xp)),many=r.bars.length;
    const mark=(b,i)=>b.month?date(b.month+'-01',{month:'narrow'}):many<=7?date(b.day,{weekday:'short'}):i%7===0?Number(b.day.slice(8)):'';
    add('plum','Je beste dag',big(num(r.best.xp),'XP')+'<p>'+longDate(r.best.day)+'</p><div class="storyBars" aria-hidden="true">'+r.bars.map((b,i)=>'<span><i class="'+(b.day===r.best.day||b.month===r.best.day.slice(0,7)?'top':'')+'" style="height:'+Math.max(2,100*b.xp/top)+'%"></i><u>'+mark(b,i)+'</u></span>').join('')+'</div>');
  }
  if(r.skills.length)add('violet',r.skills.length===1?'Je skill':'Je sterkste skills','<div class="storyList">'+r.skills.slice(0,4).map(s=>'<div class="'+skillClass(s.name)+'"><span><b>'+esc(s.name)+'</b><span class="mono">'+num(s.xp)+' XP</span></span>'+meter(s.xp,r.skills[0].xp,s.name)+'</div>').join('')+'</div>'+(r.title?'<p>Daarmee ben je '+esc(r.title)+'.</p>':''));
  if(r.sport.sessions)add('coral','Sport',big(num(r.sport.sessions),r.sport.sessions===1?'training':'trainingen')+(r.sport.volumeKg?'<p>Je tilde samen '+num(r.sport.volumeKg)+' kg.</p>':'')+(r.sport.distanceKm?'<p>Je legde '+num(r.sport.distanceKm)+' km af.</p>':''));
  if(!shareable&&(h.sleep!=null||h.totalSteps)){
    const gap=h.sleep!=null&&had.sleep!=null?h.sleep-had.sleep:0;
    add('night','Gezondheid',(h.sleep!=null?big(duration(h.sleep).replace(' min',''))+'<p>gemiddelde slaap per nacht'+(Math.abs(gap)>=5?', '+duration(Math.abs(gap))+(gap>0?' meer':' minder')+' dan '+(r.kind==='season'?'het seizoen':'de '+word)+' ervoor':'')+'.</p>':'')+(h.totalSteps?'<p>Je zette '+num(h.totalSteps)+' stappen.</p>':'')+'<p class="hint">Dit blad zit niet in de deelbare versie.</p>');
  }
  if(r.favorite)add('amber','Je favoriet','<strong class="title">'+esc(r.favorite.label)+'</strong><p>'+(r.favorite.count===1?'Eén keer':r.favorite.count+' keer')+' afgerond.</p>'+(r.postponed?'<p>Het vaakst doorgeschoven: '+esc(lowerFirst(r.postponed.label))+', '+r.postponed.count+' keer. Dat mag.</p>':'')+(r.verified?'<p>Atlas vinkte '+r.verified+' van de '+r.completed+' challenges zelf af.</p>':''));
  if(r.medals.length)add('gold',r.medals.length===1?'Eén achievement':r.medals.length+' achievements','<div class="reveals">'+r.medals.slice(0,6).map(a=>'<span class="r-'+a.rarity+'">'+badge(a,true)+esc(a.name)+'</span>').join('')+'</div>'+(r.medals.length>6?'<p>En nog '+(r.medals.length-6)+' meer.</p>':''));
  if(r.goals.length)add('plum','Je jaardoelen',big(r.goals.filter(g=>g.done).length,'van '+r.goals.length)+'<div class="storyList">'+r.goals.slice(0,6).map(g=>'<div><span><b>'+esc(g.label)+'</b><span>'+(g.done?'Gehaald':r.closed?'Niet gehaald':'Loopt nog')+'</span></span></div>').join('')+'</div>');
  out.push({tone:'dawn',last:true,html:'<div class="storyCard"><span>'+esc(display())+'</span><h2>'+esc(r.name)+'</h2>'+(r.title?'<em>'+esc(r.title)+'</em>':'')+'<div class="line"><span>'+esc(r.rank)+'</span><b>Level '+r.levelTo+'</b></div><div class="line"><span>XP</span><b>'+num(r.xp)+'</b></div>'+(r.skills.length?'<div class="line"><span>Topskills</span><b>'+esc(r.skills.slice(0,3).map(s=>s.name).join(', '))+'</b></div>':'')+'<div class="line"><span>Achievements</span><b>'+r.medals.length+'</b></div></div>'+
    '<div class="storyEnd">'+btn('story-share',shareable?'Alles tonen':'Deelbare versie','soft','',pressed(shareable))+btn('story-go:0','Opnieuw bekijken','ghost')+'<p>'+(shareable?'Zonder gezondheid. Maak een schermafbeelding om te delen.':'De deelbare versie laat je gezondheid weg.')+'</p></div>'});
  return out;
}
function tell(){
  const cards=storyCards(told);step=Math.max(0,Math.min(cards.length-1,step));
  const c=cards[step],act=story.contains(document.activeElement)?document.activeElement.className:'';
  story.className='t-'+c.tone;
  story.innerHTML='<div class="segments" aria-hidden="true">'+cards.map((_,i)=>'<i class="'+(i<=step?'on':'')+'"></i>').join('')+'</div><div class="storyTop"><span>Atlas Wrapped</span><span class="mono">'+(step+1)+'/'+cards.length+'</span>'+small('story-close','close','Sluiten')+'</div>'+
    btn('story-go:'+(step-1),'','tap back','Vorige',step?'':'disabled')+btn('story-go:'+(step+1),'','tap next','Volgende',c.last?'disabled':'')+'<div class="storyBody'+(c.last?' last':'')+'" role="status">'+c.html+'</div>';
  // De knoppen zijn nieuw. Zet de focus terug, anders werken de pijltjestoetsen niet meer.
  if(story.open)(story.querySelector(act.includes('back')?'.tap.back:enabled':'.tap.next:enabled')||story.querySelector('.storyEnd button')||story).focus({preventScroll:true});
}
Object.assign(handlers,{
  async recap(arg){
    const [kind,key]=arg.split('|');
    told=await api('/ui/recap?kind='+encodeURIComponent(kind)+'&key='+encodeURIComponent(key));
    if(kind==='week')set('recap',key);
    step=0;shareable=false;tell();if(!story.open)story.showModal();
  },
  'story-go'(n){step=Number(n);tell();},
  'story-share'(){shareable=!shareable;step=99;tell();},
  'story-close'(){story.close();}
});
story.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft'].includes(e.key))return;
  e.preventDefault();step+=e.key==='ArrowRight'?1:-1;tell();
});
story.addEventListener('close',()=>{told=null;story.replaceChildren();if(page==='home')render(false);celebrate();});
