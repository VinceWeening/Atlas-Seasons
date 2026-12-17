'use strict';
// Challenges: overzicht, details en je eigen challenges maken of aanpassen.
const units={strength:'training',sport:'activiteit',distance:'km',steps:'stappen',sleep:'minuten slaap',code:'keer GitHub',questions:'vragen',study:'minuten studie'};
const efforts={1:'Licht',2:'Gemiddeld',3:'Zwaar'};
let questFilter='',showArchived=false;
const questSub=()=>{
  const w=state.daily.week.routines;
  const hit=onTarget(w);
  return w.length+' actief · '+hit+(hit===1?' weekdoel':' weekdoelen')+' gehaald';
};
const onTarget=list=>list.filter(r=>r.target&&r.count>=r.target).length;
const weekCount=r=>!r.target&&!r.count?'geen doel deze week':r.count>r.target?r.count+' keer deze week':r.count+' van '+r.target+' deze week';
// Een stap per keer. Zo zie je in één tel hoeveel je nog moet.
const weekSteps=r=>r.target>1&&r.target<=7?'<div class="steps" role="progressbar" aria-label="'+esc(r.label)+'" aria-valuenow="'+Math.min(r.count,r.target)+'" aria-valuemin="0" aria-valuemax="'+r.target+'">'+Array.from({length:r.target},(_,i)=>'<i class="'+(i<r.count?'on':'')+'"></i>').join('')+'</div>':meter(r.count,r.target,r.label);
function questRow(r){
  const now=state.daily.current.find(x=>x.routine===r.id),ok=now?.action==='done';
  const how=r.verify?'vinkt zichzelf af':'zelf afvinken';
  const status=r.archived?'Gearchiveerd':weekCount(r)+(r.cadence==='day'&&ok?' · vandaag klaar':'');
  const boss=state.daily.week.routines.find(x=>x.id===r.id)?.boss?'<span class="bossTag">'+icon('bolt')+'Weekbaas</span>':'';
  return btn('task:'+r.id,tile(r.skill)+'<span><b>'+esc(r.label)+'</b>'+boss+'<sub>'+esc(r.skill)+' · '+duration(r.minutes)+' · '+how+'</sub></span>'+
    '<span class="state '+skillClass(r.skill)+(r.target&&r.count>=r.target?' good':'')+'">'+status+(r.archived?'':weekSteps(r))+'</span>'+
    '<span class="right"><span class="xp">+'+r.xp+' XP</span><span class="pips" title="'+efforts[r.effort]+'">'+[1,2,3].map(n=>'<i class="'+(n<=r.effort?'on':'')+'"></i>').join('')+'</span></span>'+icon('right'),'quest');
}
function questPage(){
  const w=state.daily.week,all=w.routines,shelf=(pageData.quest?.items??[]).filter(r=>r.archived);
  const present=[...new Set(all.map(r=>r.skill))];
  if(questFilter&&!present.includes(questFilter))questFilter='';
  const rows=all.filter(r=>!questFilter||r.skill===questFilter);
  const group=(title,note,items)=>items.length?'<div><div class="sectionHead"><h4>'+title+'</h4><small>'+note+'</small></div>'+items.map(questRow).join('')+'</div>':'';
  const done=items=>onTarget(items)+' van '+items.length+' op doel';
  const daily=rows.filter(r=>r.cadence==='day'),weekly=rows.filter(r=>r.cadence!=='day');
  return '<div class="chips filters">'+btn('quest-filter:','Alle','chip','',pressed(!questFilter))+present.map(s=>btn('quest-filter:'+s,'<i class="dot"></i>'+esc(s),'chip '+skillClass(s),'',pressed(questFilter===s))).join('')+'</div>'+
    '<section class="panel questList">'+group('Elke dag',done(daily),daily)+group('Een paar keer per week',done(weekly),weekly)+'</section>'+
    '<p class="notice gap">'+(w.choice?'Je koos '+choiceName[w.choice]+' voor deze week.':(w.knownDays?'Je agenda bevat deze week '+hours(w.busyMinutes)+' aan afspraken. ':'')+{busy:'Daarom liggen je weekdoelen lager.',normal:'Je weekdoelen staan op normaal.',quiet:'Daarom liggen je weekdoelen iets hoger.'}[w.mode])+'</p>'+btn('week-open:',icon('week')+'Weekplan openen','soft weekOpen')+
    (shelf.length?btn('quest-shelf',icon('archive')+(showArchived?'Archief verbergen':shelf.length+' in het archief'),'soft')+(showArchived?'<section class="panel gap">'+shelf.map(questRow).join('')+'</section>':''):'');
}
// Wat je op dit moment precies gaat doen. Leeg laten mag, dan geldt de vaste omschrijving.
const noteField=(value,r)=>'<label>Wat ga je precies doen? (optioneel)<input name="note" maxlength="140" autocomplete="off" placeholder="'+esc(r.task)+'" value="'+esc(value)+'"></label>';
function questDetail(id){
  const r=routine(id);if(!r)return;
  const d=state.daily,now=d.current.find(x=>x.routine===id),ok=now?.action==='done',future=d.day>state.now,seen=d.insights.find(i=>i.id===id);
  const proof=r.verify?'Vanaf '+num(r.verify.min)+' '+units[r.verify.metric]+(r.proof?.value!=null?' · nu '+num(r.proof.value):''):'Je vinkt deze zelf af';
  const facts=line('Skill',r.skill)+line('Beloning','+'+r.xp+' XP · '+efforts[r.effort])+line('Duur',duration(r.minutes))+(r.travel||r.prep?line('Eromheen',[r.travel&&duration(r.travel)+' reizen heen en terug',r.prep&&duration(r.prep)+' omkleden'].filter(Boolean).join(' · ')):'')+
    (r.archived?'':line('Deze week',r.count+' keer · doel '+r.target))+line('Controle',proof)+(seen?.samples?line('Jouw keuzes in 8 weken',seen.done+' van '+seen.samples+' keer gedaan'):'');
  if(r.archived)return show(r.label,facts+'<div class="actions gap">'+btn('quest-back:'+id,'Terugzetten','primary')+'</div>');
  const slot=proposals().find(p=>p.r.id===id&&p.at!=null);
  const time=now?.at??(slot?hm(slot.at).replace('.',':'):'');
  show(r.label,'<p>'+esc(now?.note||r.task)+'</p>'+facts+
    (ok?'<div class="actions gap">'+btn('undo:'+id,'Heropenen','soft'):
      '<label>Toelichting (optioneel)<input id="reason" maxlength="300" autocomplete="off"></label><div class="actions">'+(future?'':btn('done:'+id,'Voltooid','primary'))+btn('defer:'+id,'Uitstellen','soft')+btn('skip:'+id,'Overslaan','soft')+(d.day>=state.now&&(now?.action==='accept'||slot)?btn('event-busy:'+[d.day,id,now?.at?minuteIn(now.at):slot?.at??'',now?.action==='accept'?1:0].join('|'),'Ik kan dan niet','soft'):'')+(now&&now.action!=='undo'?btn('undo:'+id,'Keuze wissen','ghost'):''))+'</div>'+
    (ok||d.day<state.now?'':'<form id="plan" data-id="'+id+'"><div class="two keep"><label>Inplannen om<input type="time" name="at" required value="'+time+'"></label><button class="soft" style="align-self:end;min-height:44px">Op mijn planning</button></div>'+noteField(now?.note,r)+'</form>')+
    '<div class="actions gap">'+btn('quest-edit:'+id,'Aanpassen','ghost')+btn('quest-archive:'+id,'Archiveren','ghost')+'</div>');
}
async function questForm(id){
  const data=pageData.quest??=await api('/ui/challenges');
  const r=id==='new'?{label:'',skill:'Lifestyle',effort:2,cadence:'week',minutes:30,targets:[2,3,4],verify:null}:data.items.find(x=>x.id===id);
  if(!r)return;
  const metric=r.verify?.metric??'',kind=data.evidence.find(e=>e.id===metric);
  show(id==='new'?'Eigen challenge':'Challenge aanpassen','<form id="quest" data-id="'+id+'"><label>Naam<input name="label" required maxlength="60" autocomplete="off" placeholder="Bijvoorbeeld 20 minuten lezen" value="'+esc(r.label)+'"></label><label>Wat ga je doen? (optioneel)<textarea name="todo" rows="2" maxlength="140" placeholder="'+esc(r.task??'Beschrijf het zo dat je meteen kunt beginnen')+'">'+esc(r.todo)+'</textarea></label>'+
    '<fieldset><legend>Skill</legend>'+picks('skill',Object.keys(skillIcons).map(s=>[s,'<i class="dot"></i>'+s,skillClass(s)]),r.skill)+'</fieldset>'+
    '<fieldset><legend>Moeilijkheid</legend>'+picks('effort',[1,2,3].map(n=>[n,efforts[n]+' <small>+'+(id!=='new'&&r.effort===n?r.xp:data.xp[n])+'</small>']),r.effort)+'</fieldset>'+
    '<fieldset><legend>Hoe vaak</legend>'+picks('cadence',[['day','Elke dag'],['week','Per week']],r.cadence)+'</fieldset>'+
    '<div class="two"><label>Keer per week<input type="number" inputmode="numeric" name="times" min="1" max="7" required value="'+(r.cadence==='day'?3:r.targets[1]||1)+'"></label><label>Duur in minuten<input type="number" inputmode="numeric" name="minutes" min="1" max="600" required value="'+r.minutes+'"></label></div>'+
    '<div class="two gap"><label>Reistijd, enkele reis (minuten)<input type="number" inputmode="numeric" name="travel" min="0" max="180" required value="'+(r.travel??0)+'"></label><label>Omkleden na afloop (minuten)<input type="number" inputmode="numeric" name="prep" min="0" max="180" required value="'+(r.prep??0)+'"></label></div>'+
    '<div class="two gap"><label>Automatisch afvinken<select name="metric"><option value="">Nee, ik vink zelf af</option>'+data.evidence.map(e=>'<option value="'+e.id+'" '+(e.id===metric?'selected':'')+'>'+esc(e.label)+(e.ready?'':' · nog niet gekoppeld')+'</option>').join('')+'</select></label>'+
    '<label><span id="minLabel">Vanaf'+(kind?' · '+esc(kind.unit):'')+'</span><input type="number" inputmode="numeric" name="min" min="1" '+(kind?'max="'+kind.max+'"':'disabled')+' value="'+(r.verify?.min??'')+'"></label></div>'+
    '<div class="actions"><button class="primary">'+(id==='new'?'Challenge toevoegen':'Opslaan')+'</button></div></form>');
  questCadence();
}
// Het aantal keer per week telt alleen bij een weekritme.
function questCadence(){
  const f=$('#quest');if(f)f.elements.times.disabled=f.elements.cadence.value==='day';
}
document.addEventListener('change',e=>{
  const f=e.target.closest('#quest');if(!f)return;
  if(e.target.name==='cadence')questCadence();
  if(e.target.name==='metric'){
    const kind=pageData.quest.evidence.find(x=>x.id===e.target.value),min=f.elements.min;
    min.disabled=!kind;min.value=kind?.min??'';
    if(kind)min.max=kind.max;
    $('#minLabel').textContent='Vanaf'+(kind?' · '+kind.unit:'');
  }
});
Object.assign(handlers,{
  task:questDetail,
  'quest-filter'(s){questFilter=s;render(false);},
  'quest-shelf'(){showArchived=!showArchived;render(false);},
  'quest-edit':questForm,
  'quest-archive'(id){show('Archiveren?','<p>De challenge verdwijnt uit je dag en week. Je behoudt de XP die je ermee verdiende en kunt hem later terugzetten.</p><div class="actions">'+btn('quest-gone:'+id,'Archiveren','primary')+btn('task:'+id,'Terug','ghost')+'</div>');},
  async 'quest-gone'(id){await api('/ui/challenge-archive',{id,archived:true});pageData.quest=null;modal.close();await load();toast('Gearchiveerd','quest-back:'+id,'Terugzetten');},
  async 'quest-back'(id){await api('/ui/challenge-archive',{id,archived:false});pageData.quest=null;modal.close();await load();toast('Weer actief');}
});
Object.assign(submits,{
  async plan(b,f){
    const id=f.dataset.id,date=state.daily.day,had=state.daily.current.find(x=>x.routine===id&&x.action==='accept');
    if(!had)await api('/v1/checkin',{date,routine:id,action:'accept',reason:'om '+b.at});
    await api('/ui/moment',{date,routine:id,at:b.at,note:b.note});
    modal.close();await load();toast('Staat op je planning'+inGoogle());
  },
  async quest(b,f){
    const id=f.dataset.id;
    await api('/ui/challenge',{...(id==='new'?{}:{id}),label:b.label,skill:b.skill,effort:Number(b.effort),cadence:b.cadence,todo:b.todo.trim(),
      ...(b.cadence==='week'?{times:Number(b.times)}:{}),minutes:Number(b.minutes),travel:Number(b.travel),prep:Number(b.prep),...(b.metric?{metric:b.metric,min:Number(b.min)}:{})});
    pageData.quest=null;modal.close();await load();toast(id==='new'?'Challenge toegevoegd':'Opgeslagen');
  }
});
