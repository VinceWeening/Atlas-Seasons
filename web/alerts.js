'use strict';
// Meldingen op dit toestel en je ledpaneel. De server verstuurt meldingen, meldingen.js toont ze.
const iPhone=/iPhone|iPad/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const canAlert='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const deviceName=()=>/iPhone/.test(navigator.userAgent)?'iPhone':iPhone?'iPad':/Android/.test(navigator.userAgent)?'Android':/Windows/.test(navigator.userAgent)?'Windows-pc':/Mac/.test(navigator.userAgent)?'Mac':'Toestel';
let alertInfo=null,alertId=null;
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const sameKey=(buffer,key)=>buffer&&btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')===key;
async function subscriptionId(sub){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint));
  return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,12);
}
const worker=async()=>{await navigator.serviceWorker.register('/meldingen.js');return navigator.serviceWorker.ready;};
function alertsPanel(){
  return '<section class="panel narrow"><h3>Meldingen</h3><div id="alerts">'+(demo?'<p>Atlas kan je ’s ochtends je dag sturen, je vlak voor een geplande challenge een seintje geven en op vrijdag je weekvoorstel klaarzetten. De demo verstuurt niets.</p>':'<p>Meldingen ophalen…</p>')+'</div></section>';
}
// Wat je moet doen als dit toestel (nog) geen meldingen aankan.
function alertsHelp(){
  if(!window.isSecureContext)return '<p>Meldingen werken alleen via het https-adres van Atlas. Open Atlas via Tailscale.</p>';
  if(!iPhone)return '<p>Deze browser ondersteunt geen meldingen.</p>';
  return '<p>'+(installed()?'Het icoon op je beginscherm is van voor deze versie. Zet Atlas er één keer opnieuw op:':'Op een iPhone werken meldingen alleen vanaf je beginscherm:')+'</p><ol>'+
    (installed()?'<li>Verwijder het icoon Seasons van je beginscherm. Je gegevens blijven op de server staan.</li>':'')+
    '<li>Open Atlas in Safari.</li><li>Tik op de deelknop en kies Zet op beginscherm.</li><li>Open Atlas met het nieuwe icoon en kom hier terug.</li></ol>';
}
function alertsView(){
  const box=$('#alerts');if(!box||!alertInfo)return;
  const i=alertInfo,here=i.devices.find(x=>x.id===alertId),others=i.devices.filter(x=>x!==here);
  const blocked=canAlert&&Notification.permission==='denied';
  box.innerHTML=(here?'<p>Dit toestel ontvangt meldingen.'+(here.error?' De laatste melding kwam niet aan. Atlas probeert het opnieuw.':'')+'</p><div class="actions">'+btn('alert-test','Stuur een proefmelding','soft')+btn('alert-off:'+here.id,'Uitzetten op dit toestel','ghost')+'</div>':
      !canAlert?alertsHelp():blocked?'<p>Meldingen voor Atlas staan uit in de instellingen van dit toestel. Zet ze daar aan en kom hier terug.</p>':
        '<p>Atlas stuurt je alleen wat je hieronder kiest. De tekst is versleuteld tot op je toestel.</p>'+btn('alert-on','Meldingen aanzetten','primary'))+
    (i.devices.length||canAlert&&!blocked?'<form id="alertPrefs">'+toggle('morning','Ochtendbriefing met je dag en één tip',i.kinds.morning)+toggle('before','Seintje vlak voor een geplande challenge',i.kinds.before)+toggle('friday','Vrijdag: je weekvoorstel staat klaar',i.kinds.friday)+
      '<div class="two"><label>Briefing om<input type="time" name="at" required value="'+esc(i.at)+'"></label><label>Seintje vooraf<select name="lead">'+[5,10,15,30,60].map(n=>'<option value="'+n+'"'+(n===i.lead?' selected':'')+'>'+n+' minuten</option>').join('')+'</select></label></div><button class="soft">Keuzes opslaan</button></form>':'')+
    others.map(x=>'<div class="line"><span>'+esc(x.label)+' · sinds '+shortDate(x.made)+'</span>'+btn('alert-off:'+x.id,'Verwijderen','ghost',x.label+' verwijderen')+'</div>').join('');
}
async function alertsLoad(){
  if(demo)return;
  try{
    alertInfo=await api('/ui/alerts');
    const sub=canAlert?await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription():null;
    alertId=sub?await subscriptionId(sub):null;
    alertsView();
  }catch(e){const box=$('#alerts');if(box)box.textContent=e.message;}
}
async function alertsSubscribe(fresh=false){
  const reg=await worker(),{key}=alertInfo??await api('/ui/alerts');
  let sub=await reg.pushManager.getSubscription();
  if(sub&&(fresh||!sameKey(sub.options?.applicationServerKey,key))){await sub.unsubscribe();sub=null;}
  sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(key)});
  const reply=await api('/ui/alerts-on',{subscription:sub.toJSON(),label:deviceName()});
  alertInfo=reply;alertId=reply.id;set('alerts',reply.id);
}
// Geeft je telefoon Atlas een nieuw adres, dan meldt hij dat bij het openen vanzelf.
async function alertsRenew(){
  if(demo||!state||!canAlert||!pref('alerts')||Notification.permission!=='granted')return;
  try{
    const sub=await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription();
    if(!sub||await subscriptionId(sub)!==pref('alerts'))await alertsSubscribe();
  }catch{/* volgende keer opnieuw */}
}
Object.assign(handlers,{
  async 'alert-on'(){
    if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted'){alertsView();return toast('Je hebt geen toestemming gegeven voor meldingen.');}
    toast('Dit toestel aanmelden…');
    try{await alertsSubscribe();}catch(e){throw e.offline||e.name==='Error'?e:Error('Dit toestel kon geen meldingen aanzetten. Controleer je internetverbinding en probeer het opnieuw.');}
    // Soms weigert de pushdienst een vers adres. Eén keer opnieuw aanmelden lost dat op.
    try{await api('/ui/alerts-test',{id:alertId});}
    catch{await alertsSubscribe(true);await api('/ui/alerts-test',{id:alertId});}
    finally{await alertsLoad();}
    toast('Aan. Er is een proefmelding onderweg.');
  },
  async 'alert-test'(){try{await api('/ui/alerts-test',{id:alertId});toast('Proefmelding verstuurd');}finally{await alertsLoad();}},
  async 'alert-off'(id){
    if(id===alertId){
      localStorage.removeItem('atlas-alerts');
      await (await (await navigator.serviceWorker.getRegistration('/'))?.pushManager?.getSubscription())?.unsubscribe().catch(()=>{});
      alertId=null;
    }
    alertInfo=await api('/ui/alerts-off',{id});alertsView();toast('Meldingen staan uit op dat toestel');
  }
});
submits.alertPrefs=async o=>{
  alertInfo=await api('/ui/alerts',{morning:'morning'in o,before:'before'in o,friday:'friday'in o,at:o.at,lead:Number(o.lead)});
  alertsView();toast('Opgeslagen');
};
// Ledpaneel: draait via LED Studio op ZimaOS en de bluetooth van je laptop.
const ledStatus={ok:'Het paneel staat aan.',uit:'Het paneel staat uit.',laptop:'Het paneel is niet bereikbaar. Staat je laptop aan?',weg:'LED Studio reageert niet.'};
function ledPanel(){
  return '<section class="panel narrow"><h3>Ledpaneel</h3><div id="led">'+(localMode?'<p>Draait Atlas op ZimaOS naast LED Studio, dan toont je ledpaneel overdag je level en XP, en een animatie bij een nieuw level of achievement.</p>':'<p>Ledpaneel ophalen…</p>')+'</div></section>';
}
// Is de stand onbekend, dan kun je allebei proberen.
const ledButtons=i=>(i.on===true?'':btn('led-power:on',icon('panel')+'Aanzetten','primary'))+(i.on===false?'':btn('led-power:off','Uitzetten','soft'));
const ledText=i=>i.on===false&&i.reach===false?'Het paneel staat uit. Zet je laptop aan om het te bedienen.':ledStatus[i.status]||'Verbinden…';
function ledCard(){
  const i=state.led;if(!i?.linked)return '';
  return '<section class="panel ledCard" id="ledCard"><h3>Ledpaneel'+btn('page:gear','Instellen','ghost')+'</h3><p>'+ledText(i)+'</p><div class="actions">'+ledButtons(i)+'</div></section>';
}
function ledView(i){
  if(state)state.led=i;
  const card=$('#ledCard');if(card)card.outerHTML=ledCard();
  const box=$('#led');if(!box)return;
  box.innerHTML=!i.linked?'<p>Nog niet gekoppeld. De installatie op ZimaOS regelt dat bij de volgende uitrol.</p>':
    '<p>'+ledText(i)+'</p><div class="actions">'+ledButtons(i)+'</div><p class="gap">Darts gaat altijd voor. Voetbal of je eigen tekst komt na een animatie vanzelf terug.</p><form id="ledPrefs">'+toggle('xp','Level en XP tonen van 8.00 tot 22.00',i.xp)+toggle('party','Animatie bij een nieuw level of achievement',i.party)+
    '<div class="actions"><button class="soft">Keuzes opslaan</button>'+btn('led-test','Animatie proberen','ghost')+'</div></form>';
}
async function ledLoad(){
  if(localMode)return;
  try{ledView(await api('/ui/panel'));}catch(e){const box=$('#led');if(box)box.textContent=e.message;}
}
handlers['led-power']=async arg=>{
  const on=arg==='on';
  toast(on?'Paneel aanzetten…':'Paneel uitzetten…');
  try{ledView(await api('/ui/panel-power',{on}));toast(on?'Je ledpaneel staat aan':'Je ledpaneel staat uit');}
  catch(e){await ledLoad();throw e;}
};
handlers['led-test']=async()=>{const i=await api('/ui/panel-test',{});ledView(i);toast(i.status==='ok'?'Kijk naar je paneel':ledStatus[i.status]);};
submits.ledPrefs=async o=>{ledView(await api('/ui/panel',{xp:'xp'in o,party:'party'in o}));toast('Opgeslagen');};
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(state&&Object.hasOwn(pages,e.data?.page??''))action('page:'+e.data.page).catch(error);});
