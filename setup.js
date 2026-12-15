import {sensorIds} from './collect/providers.js';
import {settings,authorize,save} from './collect/settings.js';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
const key=process.argv[2];
const config=settings();
if(key!=='sensors'&&!Object.hasOwn(config,key)){
  console.log('Gebruik node setup.js <bron> met',Object.keys(config).join(', '));
  console.log('Google regelt agenda en Gmail samen. Lokale instellingen staan in data/sources.json.');
  process.exit(key?1:0);
}
const rl=createInterface({input:process.stdin,output:new Writable({write(chunk,enc,done){done();}}),terminal:true});
async function ask(label){
  process.stdout.write(label+' (verborgen) > ');
  const value=await rl.question('');
  console.log();
  return value.trim();
}
async function toggle(label,old){
  const value=await ask(label+' '+(old?'[J/n]':'[j/N]'));
  return value?/^(j|ja|y|yes)$/i.test(value):old;
}
try{
  if(key==='sensors'){
    const ids=await sensorIds(config.home);
    console.log('Home Assistant bereikbaar. Sensoren:',ids.length);
    const matches=ids.filter(id=>/step|stap|garmin|sleep|slaap|battery_body|body_battery|heart_rate|hartslag|stress|hrv|distance|afstand|calorie|energie|energy/.test(id));
    const list=process.argv[3]==='all'?ids:matches;
    if(!list.length){console.log('Geen herkenbare sensoren. Bekijk lokaal met node setup.js sensors all');process.exit(0);}
    list.forEach((id,i)=>console.log(i+1,id));
    console.log('Kies alleen passende sensoren. Stappen = dagtotaal, slaap in minuten. Enter slaat over.');
    const current=config.home.entities;
    const map=current&&typeof current==='object'&&!Array.isArray(current)?{...current}:{};
    let changes=0;
    for(const field of ['steps','bodyBattery','sleepMinutes','restingBpm','hrvMs','stress']){
      const n=await ask('Nummer voor '+field);
      if(!n)continue;
      if(!/^\d+$/.test(n)||!list[Number(n)-1])throw Error('number');
      map[field]=list[Number(n)-1];changes++;
    }
    if(changes){
      config.home.entities=map;config.home.enabled=true;save('sources',config);
      console.log('Sensoren opgeslagen. Voer node client.js sync uit.');
    }else console.log('Geen wijzigingen.');
    process.exit(0);
  }
  const k=['calendar','gmail'].includes(key)?'google':key;
  const target=config[k];
  if(k==='google'){
    config.calendar.enabled=await toggle('Agenda activeren?',key==='calendar'||config.calendar.enabled);
    if(config.calendar.enabled)config.calendar.write=await toggle('Planning in een eigen Google-agenda zetten?',config.calendar.write);
    config.gmail.enabled=await toggle('Gmail-dagtellingen activeren?',key==='gmail'||config.gmail.enabled);
  }else target.enabled=await toggle('Bron inschakelen?',true);
  const active=k==='google'?config.calendar.enabled||config.gmail.enabled:target.enabled;
  if(active){
    for(const [field,old] of Object.entries(target)){
      if(field==='feeds'||field==='enabled'||k==='home'&&['history','excluded','entities'].includes(field))continue;
      if(typeof old==='boolean'){target[field]=await toggle(field,old);continue;}
      const val=await ask(field+(old?' [Enter = behouden]':'')+(field==='entities'?' JSON, bv. {"steps":"sensor.steps"}':''));
      if(val)target[field]=field==='entities'?JSON.parse(val):['latitude','longitude'].includes(field)?Number(val):val;
    }
    if(['strava','google','spotify'].includes(k)){
      const auth=authorize(k,config);
      console.log('Open deze URL in de browser. Kopieer na toestemming de volledige lokale URL uit de adresbalk, ook bij een verbindingsfout.\n'+auth.url);
      await auth.finish(await ask('Volledige terugkeer-URL'));
    }
  }
  save('sources',config);
  console.log('Opgeslagen. Controleer met node client.js sources na de volgende minuut.');
}catch(e){
  console.error('Instellen mislukt. Controleer configuratie, toestemming en terugkeer-URL.',/^(HTTP \d{3}|home_token|home_url|number)$/.test(e.message)?e.message:'');
  process.exitCode=1;
}finally{rl.close();}
