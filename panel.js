// Je ledpaneel via LED Studio: overdag je level en XP, en een animatie bij een nieuw level of achievement.
// Adres en sleutel staan in data/led.json. Die zet de installatie op ZimaOS klaar, nooit in git.
import {read as readFile,save as saveFile} from './collect/settings.js';
import {check,local} from './base.js';

const day=['08:00','22:00'];
export function panel(store,{read=readFile,save=saveFile,post=fetch}={}){
  let busy=null,timer=null,status=null,on=null,reach=null;
  const link=()=>{const c=read('led');return typeof c?.url==='string'&&/^https?:\/\//.test(c.url)&&c.key?.length>=32?c:null;};
  const load=()=>({xp:true,party:true,...read('panel')});
  const info=()=>{const {xp,party}=load();return {linked:Boolean(link()),xp,party,status,on,reach};};
  async function send(body){
    const c=link();
    try{
      const r=await post(c.url,{method:'POST',headers:{authorization:'Bearer '+c.key,'content-type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(body.power===undefined?8000:12000)});
      if(!r.ok)throw Error('HTTP '+r.status);
      const {power,bridge}=await r.json();
      on=typeof power==='boolean'?power:null;reach=typeof bridge==='boolean'?bridge:null;
      status=power===false?'uit':bridge===false?'laptop':'ok';
      return true;
    }catch{status='weg';on=reach=null;return false;}
  }
  // Vergelijkt met de vorige keer. Een nieuw seizoen of de eerste keer geeft geen feest.
  function news(s,now,earned){
    const events=[];
    if(!s.base||s.base.year!==now.year)return events;
    if(now.level>s.base.level)events.push({kind:'level',level:now.level});
    const fresh=earned.filter(a=>!s.base.medals.includes(a.id));
    if(fresh.length>3)events.push({kind:'medals',count:fresh.length});
    else events.push(...fresh.map(a=>({kind:'medal',name:a.name,rarity:a.rarity})));
    return events;
  }
  // 'live' is meteen na iets wat je zelf doet. Dan mag de animatie ook 's avonds laat.
  async function run(now,live){
    if(!link())return;
    // Zet je het paneel 's avonds laat zelf aan, dan zie je je stand nog twee uur.
    const s=load(),[d,time]=local(now),light=time>=day[0]&&time<day[1]||s.until>now.getTime();
    const g=store.game(d),earned=store.medals.overview().filter(a=>a.day);
    const base={year:d.slice(0,4),level:g.level,medals:earned.map(a=>a.id)};
    const events=news(s,base,earned),wait=events.length&&s.party&&!light&&!live;
    const ok=await send({xp:s.xp&&light?{level:g.level,into:g.into,need:g.need??0,today:Math.max(0,store.series(d,d)[0]?.xp??0)}:null,events:s.party&&!wait?events:[]});
    if(ok&&!wait&&JSON.stringify(base)!==JSON.stringify(s.base))save('panel',{...load(),base});
  }
  function tick(now=new Date(),live=false){
    busy=(busy??Promise.resolve()).catch(()=>{}).then(()=>run(now,live));
    return busy;
  }
  function soon(){
    if(!link())return;
    clearTimeout(timer);timer=setTimeout(()=>tick(new Date(),true).catch(()=>console.error('Paneelfout')),1000);timer.unref();
  }
  function edit(b){
    check(typeof b.xp==='boolean'&&typeof b.party==='boolean','Controleer je keuzes');
    save('panel',{...load(),xp:b.xp,party:b.party});soon();return info();
  }
  // Zet het paneel echt aan of uit, via LED Studio en de bluetooth van je laptop.
  async function power(b,now=new Date()){
    check(typeof b.on==='boolean','Kies aan of uit');
    check(link(),'Het ledpaneel is nog niet gekoppeld',409);
    const [,time]=local(now);
    check(await send({xp:null,events:[],power:b.on}),'LED Studio reageert niet. Probeer het zo opnieuw.',502);
    check(reach!==false,'Je laptop bereikt het paneel niet. Zet je laptop aan met bluetooth en probeer het opnieuw.',409);
    check(on===b.on,'Het paneel reageert niet. Controleer of de stekker erin zit en probeer het opnieuw.',502);
    save('panel',{...load(),until:b.on&&!(time>=day[0]&&time<day[1])?now.getTime()+7200000:0});
    await tick(now,true);
    return info();
  }
  async function test(){
    check(link(),'Het ledpaneel is nog niet gekoppeld',409);
    const g=store.game(local()[0]);
    check(await send({xp:null,events:[{kind:'level',level:g.level}]}),'LED Studio reageert niet. Probeer het zo opnieuw.',502);
    await tick(new Date(),true);
    return info();
  }
  return {info,edit,test,power,tick,soon};
}
