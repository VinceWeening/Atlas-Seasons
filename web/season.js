'use strict';
// Season: waar je staat, jaardoelen, bingo, records, tijdcapsule en eerdere seizoenen.
let seasonPick='';
const seasonYear=()=>seasonPick||state.year.year;
const goalStatus={done:'Gehaald',ahead:'Voor op schema',on:'Op schema',behind:'Iets achter',new:'Nog niet begonnen',later:'Start 1 januari'};
const rankTone={Brons:'#D39A6A',Zilver:'#C9D0DA',Goud:'#FFD27A',Platina:'#7FE6C0',Diamant:'#9CC2FF',Crystal:'#83D4FF',Legendary:'#FFB86B',Mythic:'#FF9AA5'};
// Afbreekpunten voor lange woorden in de kleine vakjes.
const soft=s=>s.replace(/(foto|vrienden|vrij|willigers|zons|escape|kick|wande|zwem|sport)(?=[a-z]{3})/gi,'$1\u00AD');
const goalById=id=>[...(pageData.season?.goals??[]),...state.goals].find(g=>g.id===id);
function goalRow(g){
  const mark={done:'check',ahead:'trend',on:'check'}[g.status];
  return btn('goal:'+g.id,'<div class="top"><span><b>'+esc(g.label)+'</b><sub>'+esc(g.skill)+'</sub></span><span><span class="st-'+g.status+'">'+goalStatus[g.status]+'</span><sub>'+
    (g.kind==='level'?'level '+num(g.value)+' van '+num(g.target):num(g.value)+' van '+num(g.target)+' '+esc(g.unit))+'</sub></span></div>'+meter(g.share,1,g.label),'goal '+skillClass(g.skill));
}
// Je seizoen is een baan om de zon. Je planeet staat op de dag van vandaag, elk chapter is een stuk van de baan.
function yearOrbit(s){
  const share=Math.max(0,Math.min(1,s.startsIn>0?0:s.day/s.days)),place=t=>[50-50*Math.cos(2*Math.PI*t),50-50*Math.sin(2*Math.PI*t)];
  const arc=(from,to,cl)=>{if(to-from<.002)return '';const a=place(from),b=place(Math.min(to,.9999));return '<path class="'+cl+'" d="M'+a.map(n=>n.toFixed(2)).join(' ')+' A50 50 0 '+(to-from>.5?1:0)+' 1 '+b.map(n=>n.toFixed(2)).join(' ')+'"/>';};
  const starts=s.chapters.map(c=>(Date.parse(c.start)-Date.parse(s.start))/(86400000*s.days)),ends=[...starts.slice(1),1],[x,y]=place(share);
  return '<div class="yearOrbit" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">'+starts.map((from,i)=>arc(from+(starts.length>1?.006:0),ends[i]-(starts.length>1?.006:0),'c'+(i+1))+arc(from+(starts.length>1?.006:0),Math.min(share,ends[i]),'gone c'+(i+1))).join('')+'</svg><i class="sun"></i><div class="here" style="left:'+x.toFixed(2)+'%;top:'+y.toFixed(2)+'%">'+globeSlot()+'</div></div>';
}
function seasonPage(){
  const data=pageData.season,year=seasonYear();
  const choices=[...(state.game.next?[[state.game.season.year,state.game.season.name],[state.game.next.year,state.game.next.name]]:[])];
  if(!choices.some(([y])=>y===year))choices.push([year,'Season '+(year==='2026'?'0':year)]);
  const top=choices.length>1?'<div class="modulebar">'+choose('season-pick',choices,year)+'</div>':'';
  if(data?.season.year!==year)return top+waiting;
  const s=data.season,over=s.end<state.now,later=s.startsIn>0,chapter=s.chapters.find(c=>c.current),next=state.game.next;
  const intro=later?'Begint op '+shortDate(s.start)+', over '+s.startsIn+(s.startsIn===1?' dag':' dagen')+'. Je seizoenslevel begint dan opnieuw en je lifetime level gaat mee. Zet je doelen en bingokaart alvast klaar.':
    over?'Dit seizoen is afgesloten. Je cijfers blijven hier staan.':
    year==='2026'?'De bèta van december. Wat je nu verdient telt mee voor je lifetime level.'+(next?' Daarna begint '+next.name+'.':''):'Je seizoenslevel loopt tot en met 31 december. Je lifetime level gaat daarna gewoon door.';
  const stat=(label,value,extra='')=>'<span>'+label+'<b>'+value+extra+'</b></span>';
  const hero='<section class="panel seasonHero">'+stars(state.year.completed)+yearOrbit(s)+'<sub>'+(chapter?'Chapter '+chapter.number+' · '+esc(chapter.name):later?'Volgend seizoen':'Afgesloten')+'</sub><h2>'+esc(s.name)+'</h2><p>'+intro+'</p><div class="heroStats">'+
    (later?stat('Lifetime level',num(data.lifetime))+stat('Jaardoelen',data.goals.length)+stat('Nog',s.startsIn,' <small>dagen</small>'):
      stat('Seizoenslevel',num(data.level),' <small>'+num(data.into)+' / '+num(data.need)+' XP</small>')+stat('Lifetime level',num(data.lifetime))+stat('Rang',esc(data.rank))+stat(over?'Voltooid':'Nog te gaan',over?num(data.completed):s.left,over?'':' <small>dagen</small>'))+
    '</div>'+(later||!data.completed?'':btn('recap:season|'+year,icon('play')+'Wrapped bekijken','soft heroPlay'))+'<div class="trackEnds"><span>'+shortDate(s.start)+'</span><span>'+(later?'':'Dag '+s.day+' van '+s.days)+'</span><span>'+shortDate(s.end)+'</span></div><div class="track">'+meter(s.day,s.days,'Seizoen')+s.chapters.slice(1).map(c=>'<u style="left:'+100*(Date.parse(c.start)-Date.parse(s.start))/(86400000*s.days)+'%"></u>').join('')+'</div></section>';
  const chapters=s.chapters.length<2?'':'<div class="chapters">'+s.chapters.map((c,i)=>'<section class="panel c'+(i+1)+(c.current?' current':'')+'"><small><i class="dot"></i> '+c.number+' · '+date(c.start,{month:'long'})+' – '+date(c.end,{month:'long'})+'</small><b>'+esc(c.name)+'</b>'+
    (c.current?meter(c.day,c.days,c.name)+'<sub>Dag '+c.day+' van '+c.days+'</sub>':'<sub>'+(c.day>=c.days?'Afgerond':'Begint '+shortDate(c.start))+'</sub>')+'</section>').join('')+'</div>';
  const goals='<section class="panel"><h3>Jaardoelen'+(over?'':'<span class="actions">'+btn('season-ideas',icon('spark')+'Ideeën','ghost')+btn('goal-edit:new',icon('plus')+'Doel','ghost')+'</span>')+'</h3>'+(data.goals.map(goalRow).join('')||'<p>Nog geen doelen. Kies iets dat je dit seizoen echt wilt halen, of pin een van de ideeën vast. Atlas telt mee met je challenges en koppelingen.</p>'+(over?'':btn('season-ideas',icon('spark')+'Ideeën bekijken','soft')))+
    (data.goals.length?'<sub class="gap">Een gehaald doel levert +'+data.rewards.goal+' XP op.</sub>':'')+'</section>';
  const card=data.bingo;
  const bingo='<section class="panel"><h3>Bingo<small>'+(card?card.done+' van '+card.total+' vakjes':'')+'</small></h3>'+(card?'<div class="bingo">'+card.squares.map(q=>btn('bingo:'+q.pos,esc(soft(q.label))+(q.day&&!q.free?icon('check'):''),q.free?'free':q.day?'hit':'','',q.day?'title="Gehaald op '+shortDate(q.day)+'"':'')).join('')+'</div><sub class="gap">Een vakje geeft +'+data.rewards.bingo+' XP, een volle rij +'+data.rewards.bingoLine+' XP.'+(card.lines.length?' Je hebt '+card.lines.length+(card.lines.length===1?' rij':' rijen')+' vol.':'')+'</sub>':
    '<p>De bingokaart hoort bij Season 2027. Je kunt de vakjes nu al invullen.</p>'+(next?btn('season-pick:'+next.year,'Kaart bekijken','soft'):''))+'</section>';
  const value=r=>r.unit==='minuten'?duration(r.value):num(r.value)+' '+r.unit;
  const records=later?'':'<section class="panel"><h3>Records</h3>'+(data.records.map(r=>'<div class="line"><span>'+r.label+'<sub>'+(r.running?'loopt nog':shortDate(r.day))+'</sub></span><b class="mono">'+value(r)+'</b></div>').join('')||'<p>Je eerste records verschijnen zodra je iets hebt afgerond.</p>')+'</section>';
  const c=data.capsule;
  const capsule='<section class="panel"><h3>Tijdcapsule<small>'+(c.open?'Open':'Dicht tot '+shortDate(c.opens))+'</small></h3>'+
    (c.open&&c.items.length?c.items.map(i=>'<div class="line"><span><b>'+cap(i.kind)+' · '+shortDate(i.created)+'</b><br>'+esc(i.text).replaceAll('\n','<br>')+'</span></div>').join(''):
      '<p>'+(c.letters+c.guesses?'In de capsule: '+[c.letters&&c.letters+(c.letters===1?' brief':' brieven'),c.guesses&&c.guesses+(c.guesses===1?' voorspelling':' voorspellingen')].filter(Boolean).join(' en ')+'. Op 31 december lees je alles terug.':c.open?'Deze tijdcapsule is leeg gebleven.':'Schrijf een brief aan jezelf of doe een voorspelling. Je leest die pas op 31 december terug.')+'</p>')+
    (c.open?'':btn('capsule',icon('lock')+'Iets toevoegen','soft'))+'</section>';
  const archive=data.archive.length?'<section class="panel gap"><h3>Seizoenen</h3><div class="cards">'+data.archive.map(a=>btn('season-pick:'+a.year,'<div class="face" style="--rar:'+rankTone[a.rank]+';--b:'+rankTone[a.rank]+'"><span>'+esc(display())+'</span><b>'+a.year+'</b><span>'+esc(a.rank)+'</span></div><span><b>'+esc(a.name)+'</b><sub>Level '+a.level+' · '+num(a.xp)+' XP</sub><sub>'+num(a.completed)+' challenges</sub><sub>'+(a.current?'Huidig seizoen':esc(a.title??''))+'</sub></span>','playerCard')).join('')+'</div></section>':'';
  // Een seizoen dat nog moet beginnen heeft geen records. Dan staat de tijdcapsule onder de doelen.
  return top+(later?'<div class="seasonRow one"><div>'+hero+chapters+'<div class="grid wide"><div class="stack">'+goals+capsule+'</div>'+bingo+'</div></div></div>':
    '<div class="seasonRow"><div>'+hero+chapters+'<div class="grid wide">'+goals+bingo+'</div></div><div class="trioCards">'+records+capsule+'</div></div>')+archive;
}
function goalDetail(id){
  const g=goalById(id);if(!g)return;
  const over=g.year<state.now.slice(0,4),manual=g.kind==='manual'&&g.status!=='later'&&!over;
  const how={manual:'Je houdt dit zelf bij',challenge:'Telt je afgeronde challenges',metric:'Telt mee via je koppelingen',level:'Volgt je seizoenslevel'}[g.kind];
  show(g.label,'<div class="'+skillClass(g.skill)+'">'+meter(g.share,1,g.label)+'</div>'+line('Stand',num(g.value)+' van '+num(g.target)+' '+g.unit)+line('Schema',goalStatus[g.status])+line('Skill',g.skill)+line('Bijhouden',how)+
    (manual?'<form id="goal-step" data-id="'+id+'"><label>Nieuwe stand<input type="number" inputmode="numeric" name="value" min="0" required value="'+g.value+'"></label><div class="actions">'+btn('goal-add:'+id,icon('plus')+'Eén erbij','primary')+'<button class="soft">Stand opslaan</button></div></form>':'')+
    (over?'':'<div class="actions gap">'+btn('goal-edit:'+id,'Aanpassen','ghost')+btn('goal-remove:'+id,'Verwijderen','danger')+'</div>'));
}
async function goalForm(id){
  const old=id==='new'?null:goalById(id);
  pageData.season??=await api('/ui/season?year='+seasonYear());
  const data=pageData.season,kind=old?.kind??'manual';
  const years=[[state.game.season.year,state.game.season.name],...(state.game.next?[[state.game.next.year,state.game.next.name]]:[])];
  const option=(v,t,now)=>'<option value="'+esc(v)+'" '+(v===now?'selected':'')+'>'+esc(t)+'</option>';
  show(old?'Doel aanpassen':'Nieuw jaardoel','<form id="goal" data-id="'+id+'" data-kind="'+kind+'"><label>Wat wil je halen?<input name="label" required maxlength="80" autocomplete="off" placeholder="Bijvoorbeeld 12 boeken lezen" value="'+esc(old?.label)+'"></label>'+
    (old||years.length<2?'<input type="hidden" name="year" value="'+(old?.year??years[0][0])+'">':'<fieldset><legend>Seizoen</legend>'+picks('year',years,years.some(([y])=>y===seasonPick)?seasonPick:years.at(-1)[0])+'</fieldset>')+
    '<fieldset><legend>Skill</legend>'+picks('skill',Object.keys(skillIcons).map(s=>[s,'<i class="dot"></i>'+s,skillClass(s)]),old?.skill??'Lifestyle')+'</fieldset>'+
    '<fieldset><legend>Bijhouden</legend>'+picks('kind',[['manual','Zelf'],['challenge','Challenge'],['metric','Koppeling'],['level','Level']],kind)+'</fieldset>'+
    '<label data-for="challenge">Challenge<select name="routine">'+data.routines.filter(r=>!r.archived||r.id===old?.ref).map(r=>option(r.id,r.label,old?.ref)).join('')+'</select></label>'+
    '<label data-for="metric">Meting<select name="metric">'+Object.entries(data.metrics).map(([k,u])=>option(k,({strength:'Krachttrainingen',sport:'Sportactiviteiten',distance:'Kilometers',steps:'Stappen',code:'GitHub-activiteit',questions:'Kennisvragen',study:'Studietijd'})[k]+' · '+u,old?.ref)).join('')+'</select></label>'+
    '<div class="two"><label>Doel<input type="number" inputmode="numeric" name="target" min="1" required value="'+(old?.target??'')+'"></label><label data-for="manual">Eenheid<input name="unit" maxlength="20" placeholder="boeken, races, dagen" value="'+esc(old?.kind==='manual'?old.unit:'')+'"></label></div>'+
    '<div class="actions gap"><button class="primary">'+(old?'Opslaan':'Doel toevoegen')+'</button></div></form>');
  goalKind();
}
function goalKind(){
  const f=$('#goal');if(!f)return;
  const kind=f.elements.kind.value;
  for(const el of f.querySelectorAll('[data-for]'))el.hidden=el.dataset.for!==kind;
  f.elements.target.min=kind==='level'?2:1;f.elements.target.max=kind==='level'?100:100000000;
}
document.addEventListener('change',e=>{if(e.target.name==='kind'&&e.target.closest('#goal'))goalKind();});
function bingoSquare(pos){
  const card=pageData.season.bingo,q=card.squares[pos],s=pageData.season.season,started=!s.startsIn,over=s.end<state.now;
  if(q.free)return show(q.label,'<p>Dit middelste vakje krijg je cadeau zodra het seizoen begint.</p>');
  if(over)return show(q.label,'<p>'+(q.day?'Gehaald op '+shortDate(q.day)+'.':'Niet gehaald in dit seizoen.')+'</p>');
  if(q.day)return show(q.label,'<p>Gehaald op '+shortDate(q.day)+' voor +'+pageData.season.rewards.bingo+' XP.</p>'+btn('bingo-done:'+pos+'|0','Toch niet gehaald','soft'));
  show(q.label,(started?btn('bingo-done:'+pos+'|1','Gehaald','primary'):'<p>Afvinken kan vanaf '+shortDate(s.start)+'. Je kunt het vakje nu wel aanpassen.</p>')+'<form id="bingo" data-pos="'+pos+'"><label>Tekst in dit vakje<input name="label" maxlength="40" required autocomplete="off" value="'+esc(q.label)+'"></label><button class="soft">Vakje aanpassen</button></form>');
}
async function seasonSave(path,body,message){
  await api('/ui/'+path,body);
  const year=seasonYear();
  if(pageData.season)pageData.season=await api('/ui/season?year='+year);
  modal.close();await load();if(message)toast(message);
}
Object.assign(handlers,{
  'season-pick'(y){seasonPick=y===state.year.year?'':y;if(page!=='season')page='season';modal.close();render();window.scrollTo(0,0);},
  goal:goalDetail,'goal-edit':goalForm,bingo:pos=>bingoSquare(Number(pos)),
  'goal-add'(id){return seasonSave('goal-step',{id,value:goalById(id).value+1},'Bijgewerkt');},
  'goal-remove'(id){const g=goalById(id);show('Doel verwijderen?','<p>'+esc(g.label)+' verdwijnt uit dit seizoen'+(g.status==='done'?', samen met de XP voor het halen ervan':'')+'.</p><div class="actions">'+btn('goal-gone:'+id,'Verwijderen','danger')+btn('goal:'+id,'Terug','soft')+'</div>');},
  'goal-gone':id=>seasonSave('goal-remove',{id},'Doel verwijderd'),
  'bingo-done'(arg){const [pos,on]=arg.split('|');return seasonSave('bingo',{year:seasonYear(),pos:Number(pos),done:on==='1'},on==='1'?'Vakje gehaald · +'+pageData.season.rewards.bingo+' XP':'Vakje staat weer open');},
  capsule(){show('Tijdcapsule','<p>Je tekst gaat dicht tot 31 december. Ook Atlas laat hem eerder niet zien.</p><form id="capsule"><fieldset><legend>Wat schrijf je?</legend>'+picks('kind',[['brief','Brief aan mezelf'],['voorspelling','Voorspelling']],'brief')+'</fieldset><label>Tekst<textarea name="text" rows="6" maxlength="4000" required></textarea></label><button class="primary">In de capsule</button></form>');}
});
Object.assign(submits,{
  goal(b,f){
    const id=f.dataset.id;
    return seasonSave('goal',{...(id==='new'?{}:{id}),year:b.year,label:b.label,skill:b.skill,kind:b.kind,ref:b.kind==='challenge'?b.routine:b.kind==='metric'?b.metric:undefined,target:Number(b.target),unit:b.unit||undefined},id==='new'?'Doel toegevoegd':'Opgeslagen');
  },
  'goal-step':(b,f)=>seasonSave('goal-step',{id:f.dataset.id,value:Number(b.value)},'Bijgewerkt'),
  bingo:(b,f)=>seasonSave('bingo',{year:seasonYear(),pos:Number(f.dataset.pos),label:b.label},'Vakje aangepast'),
  capsule:b=>seasonSave('capsule',{year:seasonYear(),kind:b.kind,text:b.text},'Zit in de capsule tot 31 december')
});

// Jaarideeën: kant-en-klare seizoensdoelen die je met één tik vastpint. Atlas telt mee waar dat kan.
// [naam, skill, bijhouden, meting of null, doel, eenheid]
const seasonIdeas=[
  ['Sport',[
    ['100 krachttrainingen','Strength','metric','strength',100],
    ['Twee keer per week sporten','Endurance','metric','sport',100],
    ['1.000 km lopen en fietsen','Endurance','metric','distance',1000],
    ['Een halve marathon lopen','Endurance','manual',null,1,'race'],
    ['Een marathon uitlopen','Endurance','manual',null,1,'race'],
    ['5 km onder de 25 minuten','Endurance','manual',null,1,'keer'],
    ['Tien nieuwe sporten proberen','Exploration','manual',null,10,'sporten'],
  ]],
  ['Gezondheid',[
    ['3 miljoen stappen','Endurance','metric','steps',3000000],
    ['Elke dag 10.000 stappen, gemiddeld','Endurance','metric','steps',3650000],
    ['Een maand zonder alcohol','Discipline','manual',null,1,'maand'],
    ['52 weken op tijd naar bed','Discipline','manual',null,52,'weken'],
    ['100 keer zelf gezond koken','Lifestyle','manual',null,100,'maaltijden'],
  ]],
  ['Werk en studie',[
    ['100 diensten draaien','Finance','manual',null,100,'diensten'],
    ['Stage afronden met een goed cijfer','Knowledge','manual',null,1,'keer'],
    ['Een certificaat halen','Knowledge','manual',null,1,'certificaat'],
    ['200 uur studeren','Knowledge','metric','study',12000],
    ['1.000 kennisvragen beantwoorden','Knowledge','metric','questions',1000],
    ['Op 150 dagen code pushen','Engineering','metric','code',150],
    ['Een eigen project live zetten','Engineering','manual',null,1,'project'],
  ]],
  ['Festivals en muziek',[
    ['10 festivals','Exploration','manual',null,10,'festivals'],
    ['5 festivals waar je nog nooit was','Exploration','manual',null,5,'festivals'],
    ['Een meerdaags festival met kamperen','Exploration','manual',null,1,'festival'],
    ['Een festival in het buitenland','Exploration','manual',null,1,'festival'],
    ['20 concerten of clubavonden','Social','manual',null,20,'avonden'],
  ]],
  ['Avontuur',[
    ['3 nieuwe landen','Exploration','manual',null,3,'landen'],
    ['12 nieuwe steden','Exploration','manual',null,12,'steden'],
    ['Elke maand iets voor het eerst','Exploration','manual',null,12,'keer'],
    ['Een roadtrip maken','Exploration','manual',null,1,'roadtrip'],
    ['Een nacht onder de sterren','Exploration','manual',null,1,'nacht'],
  ]],
  ['Geld',[
    ['Een noodbuffer opbouwen','Finance','manual',null,1,'buffer'],
    ['Elke maand sparen','Finance','manual',null,12,'maanden'],
    ['Een jaar je budget bijhouden','Finance','manual',null,12,'maanden'],
    ['€ 1.000 extra verdienen','Finance','manual',null,1000,'euro'],
  ]],
  ['Vrienden en familie',[
    ['52 keer afspreken met vrienden','Social','manual',null,52,'keer'],
    ['Elke maand familie bezoeken','Social','manual',null,12,'bezoeken'],
    ['Een vriendenweekend organiseren','Social','manual',null,1,'weekend'],
    ['10 keer vrijwilligerswerk','Social','manual',null,10,'keer'],
  ]],
  ['Maken en leren',[
    ['24 boeken lezen','Knowledge','manual',null,24,'boeken'],
    ['Een nieuwe taal tot A2','Knowledge','manual',null,1,'taal'],
    ['Elke week een foto voor je jaarserie','Creativity','manual',null,52,'foto’s'],
    ['12 dingen zelf maken','Creativity','manual',null,12,'dingen'],
    ['6 upgrades aan je homelab','Engineering','manual',null,6,'upgrades'],
  ]],
  ['Het seizoen zelf',[
    ['Level 30 in dit seizoen','Discipline','level',null,30],
    ['Level 50 in dit seizoen','Discipline','level',null,50],
  ]],
];
async function seasonIdeasSheet(){
  pageData.season??=await api('/ui/season?year='+seasonYear());
  const data=pageData.season,have=new Set(data.goals.map(g=>g.label)),full=data.goals.length>=12;
  const unitOf=([, ,kind,ref,target,unit])=>kind==='metric'?data.metrics[ref]:kind==='level'?'level':unit;
  show('Ideeën voor '+esc(data.season?.name??'dit seizoen'),
    '<p class="ideasNote">'+data.goals.length+' van 12 doelen vastgepind. Tik op een idee om het als jaardoel vast te pinnen. Daarna pas je het aan zoals je wilt.</p>'+
    seasonIdeas.map(([group,list],g)=>'<h4 class="ideasHead">'+esc(group)+'</h4><div class="ideas">'+list.map((idea,i)=>{
      const pinned=have.has(idea[0]);
      return '<div class="idea"><span><b>'+esc(idea[0])+'</b><sub><i class="dot '+skillClass(idea[1])+'"></i>'+esc(idea[1])+' · '+(idea[2]==='level'?'level '+idea[4]:num(idea[4])+' '+esc(unitOf(idea)))+(['metric','level'].includes(idea[2])?' · Atlas telt mee':'')+'</sub></span>'+
        (pinned?'<span class="pinned">'+icon('check')+'Vastgepind</span>':btn('idea-pin:'+g+'.'+i,icon('flag')+'Vastpinnen','soft'+(full?' off':''),'',full?'disabled title="Je hebt al 12 doelen"':''))+'</div>';
    }).join('')+'</div>').join(''));
}
handlers['season-ideas']=seasonIdeasSheet;
handlers['idea-pin']=async at=>{
  const [g,i]=at.split('.').map(Number),[label,skill,kind,ref,target,unit]=seasonIdeas[g][1][i];
  await api('/ui/goal',{year:seasonYear(),label,skill,kind,ref:ref??undefined,target,unit:kind==='manual'?unit:undefined});
  pageData.season=await api('/ui/season?year='+seasonYear());
  buzz('tick');toast('Vastgepind: '+label);await seasonIdeasSheet();render(false);
};
