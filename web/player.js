'use strict';
// Speler: skills, achievements, statistieken, profiel, instellingen en de onthulling.
let skillPick='',medalPick='',medalFilter='',trend='xp';
const rarityOrder=['common','uncommon','rare','epic','legendary','mythic','secret'];

function radar(items){
  const top=Math.max(5,...items.map(s=>s.level)),n=items.length;
  const at=(i,r)=>{const a=2*Math.PI*i/n-Math.PI/2;return [(160+r*Math.cos(a)).toFixed(1),(128+r*Math.sin(a)).toFixed(1)];};
  const shape=f=>items.map((s,i)=>at(i,f(s)).join(',')).join(' ');
  return '<svg class="radar" viewBox="-16 0 352 256" role="img" aria-label="Skills vergeleken. '+items.map(s=>s.name+' level '+s.level).join(', ')+'">'+[.25,.5,.75,1].map(f=>'<polygon points="'+shape(()=>92*f)+'" fill="none" stroke="var(--line)"/>').join('')+
    '<polygon points="'+shape(s=>92*Math.max(.04,(s.level-1+s.into/s.need)/top))+'" fill="var(--accent)" fill-opacity=".16" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/>'+
    items.map((s,i)=>{const [x,y]=at(i,92*Math.max(.04,(s.level-1+s.into/s.need)/top));return s.xp?'<circle class="'+skillClass(s.name)+'" cx="'+x+'" cy="'+y+'" r="4.5"/>':'';}).join('')+items.map((s,i)=>{const [x,y]=at(i,108);return '<text x="'+x+'" y="'+(Number(y)+4)+'" text-anchor="'+(Math.abs(x-160)<12?'middle':x>160?'start':'end')+'">'+esc(s.name)+'</text>';}).join('')+'</svg>';
}
function skillsPage(){
  const items=pageData.skills?.items;if(!items)return waiting;
  const order=[...items].sort((a,b)=>b.xp-a.xp),s=items.find(x=>x.name===skillPick)??order[0];
  const quests=state.daily.week.routines.filter(r=>r.skill===s.name),goals=state.goals.filter(g=>g.skill===s.name),top=Math.max(1,...s.weeks);
  const detail='<section class="panel '+skillClass(s.name)+'"><div class="skillHead">'+tile(s.name)+'<div><h2>'+esc(s.name)+'</h2><sub>'+esc(s.about)+(s.title?' · titel '+esc(s.title):'')+'</sub>'+meter(s.into,s.need,'XP naar het volgende level')+'<sub class="mono">'+num(s.into)+' / '+num(s.need)+' XP naar level '+(s.level+1)+'</sub></div><div><div class="spark8" role="img" aria-label="XP per week, laatste acht weken">'+s.weeks.map(v=>'<i style="height:'+Math.max(5,100*v/top)+'%" title="'+num(v)+' XP"></i>').join('')+'</div><sub>XP per week, 8 weken</sub></div></div>'+
    '<div class="trio"><div><b>'+s.level+'</b>Level</div><div><b>'+num(s.xp)+'</b>Totaal XP</div><div><b>+'+num(s.season)+'</b>Dit jaar</div></div></section>'+
    '<section class="panel"><h3>Draagt bij aan '+esc(s.name)+btn('quest-edit:new',icon('plus')+'Challenge','ghost')+'</h3>'+(quests.map(r=>btn('task:'+r.id,'<span>'+esc(r.label)+'<sub>'+r.count+' van '+r.target+' deze week</sub></span><span class="xp">+'+r.xp+' XP</span>','haRow')).join('')||'<p>Nog geen challenge voor deze skill.</p>')+goals.map(goalRow).join('')+'</section>';
  return '<div class="grid flip skillPage"><section class="panel skillList"><h3>Alle skills<small>'+items.filter(x=>x.xp).length+' van '+items.length+' gestart</small></h3>'+radar(items)+order.map(x=>btn('skill:'+x.name,'<i class="tile">'+icon(skillIcons[x.name]||'spark')+'</i><b>'+esc(x.name)+'</b><span class="mono">lv '+x.level+'</span>'+meter(x.into,x.need,x.name),'skillRow '+skillClass(x.name),'',pressed(x===s))).join('')+'</section><div class="stack" id="skillDetail">'+detail+'</div></div>';
}

function medalInfo(a){
  const won=Boolean(a.day),share=won||a.need==null?'':a.expired?'':meter(a.value,a.need,a.name)+'<sub class="mono">'+num(a.value)+' van '+num(a.need)+'</sub>';
  return '<div class="medalDetail r-'+a.rarity+'">'+badge(a)+'<h2>'+esc(a.name)+'</h2><small class="rar">'+rarities[a.rarity]+'</small><p>'+esc(a.text)+'</p>'+share+
    line('Categorie',a.category)+line('Beloning','+'+num(a.xp)+' XP')+line('Status',won?'Behaald op '+shortDate(a.day):a.expired?'Niet meer te halen':a.until?'Te halen tot en met '+shortDate(a.until):'Nog te behalen')+'</div>';
}
// Wat bijna binnen is trekt het hardst. Daarom staan die bovenaan.
function nearly(items){
  const rows=items.filter(a=>!a.day&&!a.expired&&a.need&&a.value/a.need>=.5&&a.value<a.need).sort((a,b)=>b.value/b.need-a.value/a.need).slice(0,3);
  return rows.length?'<section class="panel gap"><h3>Bijna binnen</h3><div class="nearly">'+rows.map(a=>btn('medal:'+a.id,badge(a)+'<span><b>'+esc(a.name)+'</b><sub>Nog '+num(a.need-a.value)+' van '+num(a.need)+'</sub>'+meter(a.value,a.need,a.name)+'</span>','r-'+a.rarity)).join('')+'</div></section>':'';
}
function medalsPage(){
  const items=pageData.medals?.items;if(!items)return waiting;
  const won=items.filter(a=>a.day),categories=[...new Set(items.map(a=>a.category))];
  const filters=[['','Alles'],['won','Behaald'],['open','Open'],...categories.map(c=>[c,c])];
  const rows=items.filter(a=>!medalFilter||(medalFilter==='won'?a.day:medalFilter==='open'?!a.day:a.category===medalFilter))
    .sort((a,b)=>Boolean(b.day)-Boolean(a.day)||(b.day??'').localeCompare(a.day??'')||rarityOrder.indexOf(a.rarity)-rarityOrder.indexOf(b.rarity)||(b.value/b.need||0)-(a.value/a.need||0));
  const now=items.find(a=>a.id===medalPick)??rows[0]??items[0];
  const count=r=>won.filter(a=>a.rarity===r).length;
  return '<section class="panel"><div class="share" aria-hidden="true">'+rarityOrder.map(r=>count(r)?'<i class="r-'+r+'" style="flex:'+count(r)+'"></i>':'').join('')+'<span style="flex:'+(items.length-won.length)+'"></span></div><div class="legend">'+rarityOrder.map(r=>'<span class="r-'+r+'"><i></i>'+rarities[r]+'<b>'+count(r)+'/'+items.filter(a=>a.rarity===r).length+'</b></span>').join('')+'</div></section>'+
    nearly(items)+'<div class="chips filters gap">'+filters.map(([v,t])=>btn('medal-filter:'+v,esc(t),'chip','',pressed(v===medalFilter))).join('')+'</div>'+
    '<div class="grid"><section class="panel"><div class="medals">'+rows.map(a=>btn('medal:'+a.id,badge(a)+'<b>'+esc(a.name)+'</b><small class="rar">'+rarities[a.rarity]+'</small>'+(a.day||a.need==null||a.expired?'':meter(a.value,a.need,a.name)),'r-'+a.rarity+(a.day?'':' locked'),'',pressed(a===now))).join('')+'</div></section><section class="panel sticky wideOnly">'+medalInfo(now)+'</section></div>';
}

function heatmap(days,year){
  const by=new Map(days.map(d=>[d.date,d])),first=year+'-01-01',last=year+'-12-31';
  let d=dayadd(first,-((new Date(first).getUTCDay()+6)%7)),cells='',months='',i=0;
  for(;d<=last;d=dayadd(d,1),i++){
    if(d.startsWith(year)&&d.endsWith('-01'))months+='<span style="left:'+100*Math.floor((i+6)/7)/54+'%">'+date(d,{month:'short'})+'</span>';
    const xp=by.get(d)?.xp??0;
    cells+='<i class="'+(d<first?'off':xp>=300?'h4':xp>=150?'h3':xp>=75?'h2':xp>0?'h1':'')+'" title="'+longDate(d)+' · '+num(xp)+' XP"></i>';
  }
  const active=days.filter(x=>x.xp>0).length;
  return '<section class="panel"><h3>Je jaar in XP<small>'+active+(active===1?' actieve dag':' actieve dagen')+'</small></h3><div class="heatWrap" tabindex="0" role="img" aria-label="XP per dag in '+year+', '+active+' actieve dagen"><div class="heatMonths">'+months+'</div><div class="heat">'+cells+'</div></div>'+
    '<div class="legend"><span>Minder</span><span class="heatKey"><i></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i></span><span>Meer</span></div></section>';
}
function showNow(){
  // Het raster begint in januari. Schuif naar vandaag als het niet past.
  const box=$('.heatWrap');if(!box)return;
  const week=Math.floor((Date.parse(state.daily.day)-Date.parse(state.year.year+'-01-01'))/604800000);
  box.scrollLeft=week*box.scrollWidth/54-box.clientWidth+60;
}
const measures={xp:'XP',steps:'Stappen',sleepMinutes:'Slaap',bodyBattery:'Body Battery',busy:'Agenda'};
// Deze week tegenover dezelfde dagen van vorige week. XP telt op, de rest is een gemiddelde.
function weekTrend(){
  const upto=Math.round((Date.parse(state.now)-Date.parse(state.daily.week.week))/86400000),was=new Map((state.before??[]).map(x=>[dayadd(x.date,7),x]));
  const now=state.days.filter((x,i)=>i<=upto),then=now.map(x=>was.get(x.date)?.[trend]).filter(Number.isFinite),mine=now.map(x=>x[trend]).filter(Number.isFinite);
  if(upto<0||!then.length||!mine.length)return {was,line:''};
  const total=a=>a.reduce((n,v)=>n+v,0),pick=a=>trend==='xp'?total(a):total(a)/a.length,a=pick(mine),b=pick(then);
  if(!b)return {was,line:''};
  const pct=Math.round(100*(a-b)/b),up=pct>=0;
  return {was,line:'<span class="trendLine '+(Math.abs(pct)<5?'':up?'up':'down')+'">'+icon(up?'trend':'down')+(Math.abs(pct)<5?'Gelijk aan':Math.abs(pct)+'% '+(up?'meer dan':'minder dan'))+' vorige week</span>'};
}
function weekChart(){
  const days=state.days,known=days.map(x=>x[trend]).filter(Number.isFinite),{was,line:compare}=weekTrend();
  const ceiling=trend==='bodyBattery'?100:Math.max(1,...known,...days.map(x=>was.get(x.date)?.[trend]).filter(Number.isFinite));
  const format=v=>v==null?'—':trend==='busy'||trend==='sleepMinutes'?Math.floor(v/60)+'u'+String(v%60).padStart(2,'0'):num(v);
  const avg=known.length?Math.round(known.reduce((a,b)=>a+b)/known.length):null;
  const ghost=x=>{const v=was.get(x.date)?.[trend];return Number.isFinite(v)?'<s style="bottom:'+(100*v/ceiling).toFixed(1)+'%"></s>':'';};
  return '<section class="panel"><h3>Week '+weekNumber(state.daily.day)+'<small>'+(known.length?'gemiddeld '+format(avg):'geen metingen')+'</small></h3>'+choose('trend',Object.entries(measures),trend)+compare+'<div class="bars7 tall series gap">'+days.map(x=>btn('pick:'+x.date,'<span>'+format(x[trend])+'</span><i><b style="height:'+(x[trend]==null?0:100*x[trend]/ceiling)+'%"></b>'+ghost(x)+'</i>'+date(x.date,{weekday:'short'}),x.date===state.daily.day?'today':'',longDate(x.date)+' · '+format(x[trend])+(was.get(x.date)?.[trend]!=null?' · vorige week '+format(was.get(x.date)[trend]):''))).join('')+'</div>'+(compare?'<p class="legendLine"><s></s>Streepje: dezelfde dag vorige week</p>':'')+'</section>';
}
// Jaartotalen in leesbare eenheden.
function amount(field,x){
  const v=x.total??x.mean,before=x.total!=null?'':'Gem. ';
  return before+(/Minutes$/.test(field)?num(v/60)+' uur':/Seconds$/.test(field)?num(v/3600)+' uur':field==='distanceM'?num(v/1000)+' km':num(v));
}
function statsPage(){
  const y=state.year,days=pageData.chart?.days;
  const skills=Object.entries(y.bySkill).sort((a,b)=>b[1].xp-a[1].xp),top=Math.max(1,...skills.map(([,x])=>x.xp));
  return '<div class="numbers">'+[['XP dit jaar',y.xp],['Actieve dagen',y.activeDays],['Challenges voltooid',y.completed],['Langste reeks',y.longestActiveRun.days]].map(([k,v])=>'<div>'+num(v)+'<sub>'+k+'</sub></div>').join('')+'</div><div class="stack">'+
    (days?heatmap(days,y.year):waiting)+'<div class="grid even">'+weekChart()+'<section class="panel"><h3>XP per skill</h3>'+(skills.map(([k,x])=>'<div class="split '+skillClass(k)+'"><span>'+esc(k)+'</span><b class="mono">'+num(x.xp)+'</b>'+meter(x.xp,top,k)+'</div>').join('')||'<p>Nog geen XP in dit seizoen.</p>')+'</section></div></div>'+
    '<div class="columns gap">'+Object.entries(y.collected).map(([k,obj])=>'<section class="panel"><h3>'+esc(names[k]||k)+'</h3>'+Object.entries(obj).map(([field,x])=>line(metricLabel[field]||field.replace(/^sport_/,'').replaceAll('_',' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase()),amount(field,x))).join('')+'</section>').join('')+'</div>';
}

function profilePage(){
  const g=state.game,y=state.year;
  const item=(p,k,text)=>btn('page:'+p,'<i class="tile">'+icon(k)+'</i><span>'+pages[p][0]+'<sub>'+text+'</sub></span>'+icon('right'));
  const errors=Object.values(state.status.sources).filter(x=>x.enabled&&x.error).length,active=Object.values(state.status.sources).filter(x=>x.enabled).length;
  return '<div class="grid"><div class="stack"><section class="panel profileCard">'+stars(y.completed)+'<div class="profileGlobe">'+globeSlot()+btn('planet','','globeTap','Je planeet bekijken')+'</div><div class="who big"><div><h2>'+esc(display())+'</h2><sub>'+(g.title?esc(g.title)+' · ':'')+esc(g.rank)+'</sub></div></div>'+
    '<div class="xpbar gap"><div><span>Seizoenslevel '+g.level+'</span><span class="mono"><b>'+num(g.into)+'</b> / '+num(g.need)+' XP</span></div>'+meter(g.into,g.need,'Seizoenslevel')+'</div><div class="xpbar gap"><div><span>Lifetime level '+g.lifetime.level+'</span><span class="mono"><b>'+num(g.lifetime.into)+'</b> / '+num(g.lifetime.need)+' XP</span></div>'+meter(g.lifetime.into,g.lifetime.need,'Lifetime level')+'</div>'+
    '<div class="trio"><div><b>'+g.streak+'</b>Dagen op rij</div><div><b>'+num(y.completed)+'</b>Voltooid</div><div><b>'+(g.nextRank?'lv '+g.nextRank.from:'—')+'</b>'+(g.nextRank?esc(g.nextRank.name):'Hoogste rang')+'</div></div></section>'+prizePanel()+'</div>'+
    '<section class="panel"><div class="menuList">'+item('skills','skills','Tien skills met een eigen level')+item('medals','trophy',g.won+' van '+g.total+' verzameld')+item('planner','calendar','Je week in één overzicht')+item('week','week','Modus, doelen en voorstellen')+item('recap','play','Je week, maand en seizoen terugkijken')+item('link','link',active+' actief'+(errors?' · '+errors+' controleren':''))+item('gear','gear','Naam, thema, meldingen en back-ups')+'</div></section></div>';
}
function prefsPage(){
  return '<div class="settings"><form class="panel narrow" id="prefs"><h3>Weergave</h3><p>Deze voorkeuren gelden voor dit apparaat.</p><label>Weergavenaam<input name="name" maxlength="28" required autocomplete="off" value="'+esc(display())+'"></label>'+
    '<fieldset><legend>Thema</legend>'+picks('theme',[['dark','Donker'],['light','Licht'],['auto','Automatisch']],themePick())+'</fieldset><fieldset><legend>Beweging</legend>'+picks('motion',[['full','Volledig'],['calm','Rustig'],['still','Uit']],motion())+'</fieldset><fieldset><legend>Geluid</legend>'+picks('sound',[['off','Uit'],['on','Aan']],pref('sound')==='on'?'on':'off')+'</fieldset><div class="actions"><button class="primary">Opslaan</button>'+(demo||state.game.latest.length?btn('replay','Voorbeeld bekijken','ghost'):'')+'</div></form>'+
    alertsPanel()+ledPanel()+
    '<section class="panel narrow"><h3>Back-ups</h3><div id="backups">'+(demo?'<p>De demo bewaart niets.</p>':'<p>Back-ups ophalen…</p>')+'</div></section>'+
    (demo?'':'<section class="panel narrow"><h3>Account<small>Atlas '+esc(state.daily.version)+'</small></h3><div class="actions">'+btn('page:link','Koppelingen','soft')+btn('logout','Afmelden','ghost')+'</div></section>')+'</div>';
}
async function backupLoad(){
  const target=$('#backups');if(demo||!target)return;
  try{
    const {items}=await api('/ui/backups');
    if(!target.isConnected)return;
    target.innerHTML='<p>Atlas maakt elke dag een kopie van je voortgang en bewaart de laatste 14 dagen, plus één kopie per maand.</p>'+(items.slice(0,5).map(b=>line(shortDate(b.date),num(b.kb)+' KB')).join('')||'<p>De eerste kopie volgt binnen een minuut.</p>')+
      (items.length?'<details><summary>Een back-up terugzetten</summary><p>Dat doe je op '+(localMode?'deze pc':'de server')+', zodat het niet per ongeluk gebeurt. Voer dit uit en start Atlas daarna opnieuw:</p><code>'+(mode==='zima'?'sudo docker exec atlas-seasons node restore.js '+items[0].date:localMode?'$env:DATA_DIR="data/local"; node restore.js '+items[0].date:'node restore.js '+items[0].date)+'</code></details>':'');
  }catch(e){target.textContent=e.message;}
}

// Onthulling van een nieuw achievement. Meer dan drie tegelijk komen samen in één overzicht.
const reveal=document.querySelector('#unlock');
let revealed=[];
// Wat je al zag. Een verversing met het venster open mag het niet opnieuw tonen.
const shown=new Set();
function showReveal(list){
  revealed=list.map(a=>a.id);
  const many=list.length>1,best=[...list].sort((a,b)=>rarityOrder.slice(0,6).indexOf(b.rarity)-rarityOrder.slice(0,6).indexOf(a.rarity))[0];
  reveal.className='r-'+best.rarity;
  reveal.innerHTML='<div class="stage"><div class="rays"></div><svg viewBox="0 0 172 172" aria-hidden="true"><circle cx="86" cy="86" r="81"/></svg>'+badge(best,true)+'</div><div class="late">'+
    (many?'<h2>'+list.length+' achievements</h2><p>Verdiend met wat je al had staan.</p><div class="reveals">'+list.map(a=>'<span class="r-'+a.rarity+'">'+badge(a,true)+esc(a.name)+'</span>').join('')+'</div>':
      '<h2>'+esc(best.name)+'</h2><small class="rar">'+rarities[best.rarity]+'</small><p>'+esc(best.text)+'</p>')+
    '<div class="chips"><span class="chip">+'+num(list.reduce((n,a)=>n+a.xp,0))+' XP</span><span class="chip">'+state.game.won+' van '+state.game.total+'</span></div></div>'+btn('reveal-close','Verder','primary');
  reveal.showModal();
}
function celebrate(){
  if(hold>Date.now()){clearTimeout(celebrate.later);celebrate.later=setTimeout(celebrate,hold-Date.now()+30);return;}
  if(!state||levelCheck())return;
  const fresh=(state?.game.fresh??[]).filter(a=>!shown.has(a.id));
  if(!fresh.length||document.querySelector('dialog[open]')||document.hidden)return;
  const list=fresh.length>3?fresh:fresh.slice(0,1);
  for(const a of list)shown.add(a.id);
  showReveal(list);
}
reveal.addEventListener('close',()=>{
  const ids=revealed;revealed=[];globe.mount();
  if(ids.length)api('/ui/seen',{ids}).catch(error);
  celebrate();
});
Object.assign(handlers,{
  'reveal-close'(){reveal.close();},
  replay(){const a=state.game.latest[0];if(a){showReveal([a]);revealed=[];}},
  skill(name){skillPick=name;if(page!=='skills'){page='skills';render();}else render(false);if(innerWidth<1041)$('#skillDetail')?.scrollIntoView({block:'start',behavior:motion()==='full'?'smooth':'auto'});},
  async medal(id){
    if(page==='medals'&&innerWidth>1040){medalPick=id;return render(false);}
    const a=(pageData.medals?.items??state.game.latest).find(x=>x.id===id)??state.game.latest.find(x=>x.id===id);
    if(a)show('Achievement',medalInfo(a));
  },
  'medal-filter'(v){medalFilter=v;render(false);},
  trend(v){trend=v;render(false);}
});
submits.prefs=b=>{
  set('name',b.name.trim()||'Speler');set('motion',b.motion);set('sound',b.sound==='on'?'on':'off');if(b.sound==='on')sound('tick');set('theme',b.theme);applyMotion();applyTheme();render();toast('Opgeslagen');
};
