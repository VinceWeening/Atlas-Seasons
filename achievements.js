import {add,local,monday} from './base.js';
import {betaYear,chapters,evidence,level,rewards,seasonStart,skillCost,skills} from './rules.js';
const skillCategory={Strength:'Sport',Endurance:'Sport',Engineering:'Technologie',Knowledge:'Lifetime',Social:'Lifestyle',Exploration:'Festivals',Finance:'Lifestyle',Discipline:'Lifestyle',Creativity:'Lifestyle',Lifestyle:'Lifestyle'};
import {byWeek,run} from './season.js';

// id, naam, uitleg, rarity, categorie, icoon, hoeveel nodig, hoe gemeten.
const fixed=[
  ['first','First Light','Voltooi je eerste challenge.','common','Lifetime','spark',1,f=>f.total],
  ['own','Eigen regie','Maak een eigen challenge.','common','Lifestyle','gear',1,f=>f.custom],
  ['aim','Stip op de horizon','Zet een doel voor een seizoen.','common','Lifestyle','target',1,f=>f.goals],
  ['run3','Drie op rij','Wees drie dagen achter elkaar actief.','common','Lifestyle','trend',3,f=>f.run],
  ['ten','Op gang','Voltooi 10 challenges.','uncommon','Lifetime','bolt',10,f=>f.total],
  ['run7','Volle week','Wees zeven dagen achter elkaar actief.','uncommon','Lifestyle','trend',7,f=>f.run],
  ['mix','Veelzijdig','Werk op één dag aan drie verschillende skills.','uncommon','Lifestyle','compass',3,f=>f.skillsPerDay],
  ['proof','Zwart op wit','Laat Atlas 10 challenges zelf bevestigen.','uncommon','Technologie','link',10,f=>f.verified],
  ['steps1','Ten Thousand','Zet 10.000 stappen op één dag.','uncommon','Gezondheid','steps',10000,f=>f.maxSteps],
  ['iron','Iron Week','Drie krachttrainingen in één week.','rare','Sport','dumbbell',3,f=>f.strengthWeek],
  ['fifty','Halve eeuw','Voltooi 50 challenges.','rare','Lifetime','trophy',50,f=>f.total],
  ['steps5','Vaste tred','Zet vijf dagen in één week 10.000 stappen.','rare','Gezondheid','run',5,f=>f.stepDaysWeek],
  ['sleep','Uitgerust','Slaap zeven nachten achter elkaar minstens zeven uur.','rare','Gezondheid','moon',7,f=>f.sleepRun],
  ['deploy','Deploy Day','Push op tien verschillende dagen naar GitHub.','rare','Technologie','code',10,f=>f.codeDays],
  ['goal','Doel geraakt','Haal je eerste seizoensdoel.','rare','Lifetime','target',1,f=>f.goalsDone],
  ['bingo','Bingo','Maak een volle rij op je bingokaart.','rare','Random','dice',1,f=>f.lines],
  ['level10','Dubbele cijfers','Bereik level 10 in één seizoen.','rare','Lifetime','trophy',10,f=>f.level],
  ['hundred','Honderd','Voltooi 100 challenges.','epic','Lifetime','trophy',100,f=>f.total],
  ['ironmonth','Iron Will','Vier weken op rij drie krachttrainingen.','epic','Sport','dumbbell',4,f=>f.ironWeeks],
  ['run60','Unbreakable','Wees 60 dagen achter elkaar actief.','epic','Lifestyle','shield',60,f=>f.run],
  ['volume','Honderd ton','Til samen 100.000 kg volgens Hevy.','epic','Sport','dumbbell',100000,f=>f.volume],
  ['half','Half Way There','Leg 21 km af op één dag volgens Strava.','epic','Sport','run',21,f=>f.maxKm],
  ['balance','In balans','Breng vijf skills naar level 5.','epic','Lifetime','skills',5,f=>f.skillsAt(5)],
  ['year','Een jaar vol','Voltooi 365 challenges.','legendary','Lifetime','calendar',365,f=>f.total],
  ['steps3m','Drie miljoen','Zet drie miljoen stappen.','legendary','Gezondheid','steps',3000000,f=>f.steps],
  ['goals5','Woord gehouden','Haal vijf doelen in één seizoen.','legendary','Lifetime','target',5,f=>f.goalsSeason],
  ['level30','Platina','Bereik level 30 in één seizoen.','legendary','Lifetime','trophy',30,f=>f.level],
  ['full','Season Completionist','Maak je hele bingokaart vol.','mythic','Random','dice',24,f=>f.squares],
  ['thousand','Duizend','Voltooi 1.000 challenges.','mythic','Lifetime','trophy',1000,f=>f.total],
  ['master','Year of the Architect','Breng alle tien skills naar level 10.','mythic','Lifetime','skills',10,f=>f.skillsAt(10)],
  ['night','Nachtuil','Rond een challenge af tussen middernacht en vier uur.','secret','Secret','moon',1,f=>f.night],
  ['xmas','Kerstspecial','Voltooi een challenge op eerste kerstdag.','secret','Secret','spark',1,f=>f.on('12-25')],
  ['newyear','Gelukkig nieuwjaar','Voltooi een challenge op 1 januari.','secret','Secret','sun',1,f=>f.on('01-01')],
  ['back','Comeback','Pak de draad weer op na twee weken stilte.','secret','Secret','heart',1,f=>f.comeback],
  ['five','Alles of niets','Voltooi vijf challenges op één dag.','secret','Secret','bolt',5,f=>f.perDay]
];
// Reeksen: elke trede is een eigen achievement, steeds zeldzamer. Ze lopen door over jaren.
// Werk en festivals herkent Atlas aan de naam van je challenge. Afspraakteksten bewaart Atlas niet.
const nl=n=>n.toLocaleString('nl-NL');
const grades=['common','uncommon','rare','epic','legendary','mythic'];
const work=/(^|[^a-z])(werk|dienst|shift|bijbaan|stage)/i,party=/festival|concert|(^|[^a-z])rave|open ?air|dance ?event/i;
// sleutel, categorie, icoon, meting, treden als [aantal, naam], uitleg, zeldzaamheid van eerste en laatste trede.
const ladders=[
  ['done','Lifetime','trophy',f=>f.total,[[250,'Kwart duizend'],[500,'Vijfhonderd'],[2500,'Vijfentwintighonderd'],[5000,'Vijfduizend'],[10000,'Tienduizend']],n=>'Voltooi '+nl(n)+' challenges.',2,5],
  ['days','Lifetime','calendar',f=>f.days,[[7,'Eerste week'],[30,'Een maand bezig'],[100,'Honderd dagen'],[200,'Tweehonderd dagen'],[365,'Een jaar aan dagen'],[730,'Twee jaar aan dagen'],[1000,'Duizend dagen'],[1826,'Vijf jaar aan dagen'],[3650,'Tien jaar aan dagen']],n=>'Wees op '+nl(n)+' verschillende dagen actief.',0,5],
  ['run','Lifestyle','shield',f=>f.run,[[14,'Twee weken strak'],[30,'Maand zonder gaten'],[100,'Honderd op rij'],[180,'Half jaar door'],[365,'Jaar zonder pauze'],[730,'Twee jaar onafgebroken']],n=>'Wees '+nl(n)+' dagen achter elkaar actief.',1,5],
  ['seasons','Lifetime','flag',f=>f.seasons,[[2,'Tweede seizoen'],[3,'Drie seizoenen'],[5,'Vijf seizoenen'],[10,'Tien seizoenen']],n=>'Speel in '+n+' verschillende seizoenen.',1,5],
  ['lvl','Lifetime','trophy',f=>f.level,[[5,'Opgewarmd'],[20,'Twintiger'],[40,'Veertig'],[50,'Level 50']],n=>'Bereik level '+n+' in één seizoen.',0,5],
  ['lvlx','Lifetime','trophy',f=>f.seasonsAt(10),[[2,'Weer dubbele cijfers'],[3,'Vaste klasse'],[5,'Vijf keer tien'],[10,'Tien keer tien']],n=>'Haal in '+n+' seizoenen level 10.',2,5],
  ['boss','Lifetime','flag',f=>f.bosses,[[1,'Eerste eindbaas'],[10,'Baasjager'],[25,'Bazenbrigade'],[52,'Jaar vol bazen'],[100,'Honderd bazen'],[250,'Bazenlegende']],n=>'Versla '+nl(n)+(n===1?' eindbaas':' eindbazen')+' van de week.',0,5],
  ['goals','Lifetime','target',f=>f.goalsDone,[[5,'Doelgericht'],[10,'Tien doelen'],[25,'Doelenmachine'],[50,'Vijftig doelen']],n=>'Haal '+n+' seizoensdoelen.',2,5],
  ['lines','Random','dice',f=>f.lines,[[5,'Vijf rijen'],[10,'Tien rijen'],[25,'Bingomeester']],n=>'Maak '+n+' volle rijen op je bingokaarten.',2,4],
  ['skill','Lifetime','skills',f=>f.bestSkill,[[5,'Specialist'],[10,'Expert'],[20,'Kenner'],[30,'Autoriteit'],[50,'Meesterschap']],n=>'Breng één skill naar level '+n+'.',1,5],
  ['iron','Sport','dumbbell',f=>f.strengthDays,[[10,'Eerste ijzer'],[50,'IJzervreter'],[100,'Honderd trainingen'],[250,'Gietijzer'],[500,'Staalkabel'],[1000,'Duizend trainingen']],n=>'Train '+nl(n)+' keer kracht.',0,5],
  ['sport','Sport','run',f=>f.sportDays,[[25,'In beweging'],[100,'Honderd sportdagen'],[250,'Sportief jaar'],[500,'Vijfhonderd sportdagen'],[1000,'Duizend sportdagen'],[2000,'Atleet voor het leven']],n=>'Sport op '+nl(n)+' verschillende dagen.',0,5],
  ['km','Sport','run',f=>f.km,[[50,'Eerste vijftig'],[250,'Kwart duizend kilometer'],[1000,'Duizend kilometer'],[2500,'Dwars door Europa'],[5000,'Vijfduizend kilometer'],[10000,'Tienduizend kilometer'],[20000,'Halve wereld']],n=>'Leg samen '+nl(n)+' km af volgens je sporthorloge of Strava.',0,5],
  ['far','Sport','run',f=>f.maxKm,[[5,'Vijf kilometer'],[10,'Tien kilometer'],[42,'Marathon'],[100,'Ultra']],n=>'Leg '+n+' km af op één dag.',0,5],
  ['ton','Sport','dumbbell',f=>f.volume,[[10000,'Tien ton'],[50000,'Vijftig ton'],[500000,'Vijfhonderd ton'],[1000000,'Duizend ton'],[5000000,'Vijfduizend ton']],n=>'Til samen '+nl(n)+' kg volgens Hevy.',1,5],
  ['steps','Gezondheid','steps',f=>f.steps,[[100000,'Honderdduizend stappen'],[500000,'Half miljoen'],[1000000,'Miljonair'],[10000000,'Tien miljoen'],[25000000,'Vijfentwintig miljoen']],n=>'Zet samen '+nl(n)+' stappen.',0,5],
  ['walk','Gezondheid','steps',f=>f.stepDays,[[10,'Tien wandeldagen'],[50,'Vijftig wandeldagen'],[100,'Honderd wandeldagen'],[365,'Jaar vol stappen'],[1000,'Duizend wandeldagen']],n=>'Zet op '+nl(n)+' dagen minstens 10.000 stappen.',0,5],
  ['stride','Gezondheid','run',f=>f.maxSteps,[[20000,'Dubbele dosis'],[30000,'Dertigduizend'],[50000,'Vijftigduizend']],n=>'Zet '+nl(n)+' stappen op één dag.',2,4],
  ['rest','Gezondheid','moon',f=>f.sleepNights,[[30,'Maand goed geslapen'],[100,'Honderd goede nachten'],[365,'Jaar uitgerust'],[1000,'Duizend goede nachten']],n=>'Slaap '+nl(n)+' nachten minstens zeven uur.',1,5],
  ['dream','Gezondheid','moon',f=>f.sleepRun,[[14,'Twee weken uitgerust'],[30,'Maand uitgerust'],[100,'Honderd nachten op rij']],n=>'Slaap '+n+' nachten op rij minstens zeven uur.',2,5],
  ['work','Werk','bolt',f=>f.named(work),[[1,'Eerste dienst'],[10,'Tien diensten'],[25,'Vaste kracht'],[50,'Vijftig diensten'],[100,'Honderd diensten'],[200,'Tweehonderd diensten'],[365,'Een jaar aan diensten'],[500,'Vijfhonderd diensten'],[1000,'Duizend diensten'],[2000,'Levenswerk']],n=>(n===1?'Werk je eerste dag.':'Werk op '+nl(n)+' dagen.')+' Telt challenges met werk, dienst, shift, bijbaan of stage in de naam.',0,5],
  ['workyears','Werk','calendar',f=>f.namedYears(work),[[2,'Blijvertje'],[3,'Drie jaar aan de slag'],[5,'Vijf jaar trouw'],[10,'Tien jaar trouw']],n=>'Werk in '+n+' verschillende jaren.',1,5],
  ['busy','Werk','calendar',f=>f.busyHours,[[100,'Honderd uur gepland'],[500,'Volle agenda'],[1000,'Duizend uur'],[2500,'Agendakoning'],[5000,'Vijfduizend uur'],[10000,'Tienduizend uur']],n=>'Heb samen '+nl(n)+' uur aan afspraken in je agenda.',0,5],
  ['ship','Technologie','code',f=>f.codeDays,[[50,'Vaste committer'],[100,'Honderd pushdagen'],[365,'Jaar vol commits'],[1000,'Duizend pushdagen']],n=>'Push op '+nl(n)+' verschillende dagen naar GitHub.',2,5],
  ['auto','Technologie','link',f=>f.verified,[[100,'Op de automaat'],[500,'Vijfhonderd bewezen'],[2500,'Volledig gekoppeld']],n=>'Laat Atlas '+nl(n)+' challenges zelf bevestigen.',2,5],
  ['fest','Festivals','spark',f=>f.named(party),[[1,'Eerste festival'],[3,'Festivalganger'],[5,'Vijf festivals'],[10,'Tien festivals'],[20,'Festivalbeest'],[35,'Seizoenskaart'],[50,'Vijftig festivals'],[75,'Veteraan'],[100,'Honderd festivals'],[150,'Festivallegende']],n=>(n===1?'Ga naar je eerste festival.':'Ga op '+nl(n)+' dagen naar een festival.')+' Telt challenges met festival of concert in de naam.',0,5],
  ['festyears','Festivals','sun',f=>f.namedYears(party),[[2,'Weer van de partij'],[3,'Traditie'],[5,'Vijf zomers'],[10,'Tien jaar festivals'],[15,'Vijftien jaar festivals']],n=>'Ga in '+n+' verschillende jaren naar een festival.',1,5],
  ['festyear','Festivals','sun',f=>f.namedPerYear(party),[[3,'Druk zomertje'],[5,'Festivalzomer'],[10,'Tien in één jaar'],[15,'Elk weekend raak']],n=>'Ga in één jaar op '+n+' dagen naar een festival.',1,4],
  ['festrun','Festivals','spark',f=>f.namedRun(party),[[2,'Meerdaagse'],[3,'Driedaagse'],[4,'Vierdaags feest']],n=>'Ga '+n+' dagen achter elkaar naar een festival.',1,3],
  ...Object.entries(skills).map(([s,{title,about}])=>[s.toLowerCase(),skillCategory[s]??'Lifestyle','skills',f=>f.doneBy(s),
    ['Leerling','Gezel','Vakman','Meester','Grootmeester','Legende'].map((w,i)=>[[10,50,150,500,1000,2500][i],title+' · '+w]),n=>'Voltooi '+nl(n)+' challenges voor '+about.toLowerCase()+'.',0,5])
];
const steps=ladders.flatMap(([key,category,icon,measure,rungs,text,from,to])=>rungs.map(([need,name],i)=>
  [key+'-'+need,name,text(need),grades[from+Math.round(i*(to-from)/Math.max(1,rungs.length-1))],category,icon,need,measure,undefined,key,i+1,rungs.length]));
// Alleen in hun eigen periode te halen. Daarna blijven ze in je archief.
function limited(year){
  if(year===betaYear)return [['beta','Bètatester','Doe mee aan Season 0.','rare','Limited edition','flag',1,f=>f.between(seasonStart(year),year+'-12-31'),year+'-12-31']];
  return [
    ['start-'+year,'Vliegende start','Voltooi een challenge op vijf van de eerste zeven dagen van '+year+'.','uncommon','Limited edition','sun',5,f=>f.daysBetween(year+'-01-01',year+'-01-07'),year+'-01-07'],
    ...chapters(year).map(c=>['chapter-'+year+'-'+c.number,c.name,'Voltooi 40 challenges in chapter '+c.number+' van '+year+'.','rare','Limited edition','flag',40,f=>f.between(c.start,c.end),c.end])
  ];
}
export function achievements(db,{facts,list,xpBetween}){
  const all=(sql,...params)=>db.prepare(sql).all(...params);
  const years=today=>Array.from({length:today.slice(0,4)-betaYear+1},(_,i)=>String(Number(betaYear)+i));
  const catalog=today=>[...years(today).flatMap(limited),...fixed,...steps];
  function gather(today){
    const start=seasonStart(betaYear);
    const rows=all("SELECT day,routine,skill,xp,reason,created FROM latest WHERE action='done' AND day>=? ORDER BY day,seq",start);
    const days=[...new Set(rows.map(r=>r.day))],perDay=new Map();
    for(const r of rows)perDay.set(r.day,[...(perDay.get(r.day)??[]),r]);
    const top=list=>Math.max(0,...list);
    const range=today>=start?[...facts(start,today)]:[];
    const strong=byWeek([...new Set(rows.filter(r=>r.skill==='Strength').map(r=>r.day))].sort());
    const iron=[...strong].filter(([,n])=>n>=3).map(([w])=>w).sort();
    let ironWeeks=0,streak=0;
    iron.forEach((w,i)=>{streak=i&&add(iron[i-1],7)===w?streak+1:1;ironWeeks=Math.max(ironWeeks,streak);});
    const awards=all('SELECT id,kind FROM awards'),goalsPerYear={};
    for(const a of awards.filter(a=>a.kind==='goal'))goalsPerYear[a.id.split(':')[1]]=(goalsPerYear[a.id.split(':')[1]]??0)+1;
    const squares={};
    for(const a of awards.filter(a=>a.kind==='bingo'))squares[a.id.split(':')[1]]=(squares[a.id.split(':')[1]]??0)+1;
    const bySkill=Object.create(null);
    // Welke challenge welke naam heeft, voor werk en festivals.
    const names=new Map(list(true).map(x=>[x.id,String(x.label??x.name??'')]));
    const namedDays=test=>[...new Set(rows.filter(r=>test.test(names.get(r.routine)??'')).map(r=>r.day))].sort();
    const strengthOn=new Set([...rows.filter(r=>r.skill==='Strength').map(r=>r.day),...range.filter(([,f])=>evidence.strength.read(f.m,f.c)?.value>0).map(([d])=>d)]);
    const sportOn=new Set([...strengthOn,...rows.filter(r=>r.skill==='Endurance').map(r=>r.day),...range.filter(([,f])=>evidence.sport.read(f.m,f.c)?.value>0).map(([d])=>d)]);
    for(const r of all(`SELECT skill,sum(xp) AS n FROM (SELECT skill,xp FROM latest WHERE action='done' UNION ALL SELECT skill,xp FROM awards WHERE skill IS NOT NULL) GROUP BY skill`))bySkill[r.skill]=r.n;
    return {
      total:rows.length,verified:rows.filter(r=>r.reason.startsWith('auto:')).length,
      custom:list(true).filter(x=>x.custom).length,goals:all('SELECT count(*) AS n FROM goals')[0].n,
      run:run(days).longest,perDay:top([...perDay.values()].map(x=>x.length)),skillsPerDay:top([...perDay.values()].map(x=>new Set(x.map(r=>r.skill)).size)),
      strengthWeek:top([...strong.values()]),ironWeeks,
      steps:range.reduce((n,[,f])=>n+(f.c.steps??0),0),maxSteps:top(range.map(([,f])=>f.c.steps??0)),
      stepDaysWeek:top([...byWeek(range.filter(([,f])=>f.c.steps>=10000).map(([d])=>d)).values()]),
      sleepRun:run(range.filter(([,f])=>f.c.sleepMinutes>=420).map(([d])=>d)).longest,
      codeDays:range.filter(([,f])=>evidence.code.read(f.m,f.c)?.value>0).length,
      volume:Math.floor(range.reduce((n,[,f])=>n+(f.m.hevy?.volumeKg??0),0)),
      maxKm:Math.floor(top(range.map(([,f])=>evidence.distance.read(f.m,f.c)?.value??0))),
      goalsDone:awards.filter(a=>a.kind==='goal').length,goalsSeason:top(Object.values(goalsPerYear)),
      lines:awards.filter(a=>a.kind==='line').length,squares:top(Object.values(squares)),
      level:top(years(today).map(y=>level(xpBetween(y+'-01-01',y+'-12-31')).level)),
      skillsAt:n=>Object.values(bySkill).filter(xp=>level(xp,skillCost).level>=n).length,
      bestSkill:top(Object.values(bySkill).map(xp=>level(xp,skillCost).level)),
      days:days.length,seasons:new Set(days.map(d=>d.slice(0,4))).size,
      seasonsAt:n=>years(today).filter(y=>level(xpBetween(y+'-01-01',y+'-12-31')).level>=n).length,
      bosses:awards.filter(a=>a.kind==='boss').length,
      doneBy:skill=>rows.filter(r=>r.skill===skill).length,
      strengthDays:strengthOn.size,sportDays:sportOn.size,
      km:Math.floor(range.reduce((n,[,f])=>n+(evidence.distance.read(f.m,f.c)?.value??0),0)),
      stepDays:range.filter(([,f])=>f.c.steps>=10000).length,
      sleepNights:range.filter(([,f])=>f.c.sleepMinutes>=420).length,
      busyHours:Math.floor(range.reduce((n,[,f])=>n+(f.c.busyMinutes??0),0)/60),
      named:test=>namedDays(test).length,
      namedYears:test=>new Set(namedDays(test).map(d=>d.slice(0,4))).size,
      namedPerYear:test=>top(Object.values(Object.groupBy(namedDays(test),d=>d.slice(0,4))).map(x=>x.length)),
      namedRun:test=>run(namedDays(test)).longest,
      // created staat in UTC. Alleen een eigen afvinkactie op de dag zelf telt.
      night:rows.filter(r=>{
        if(r.reason.startsWith('auto:'))return false;
        const [d,time]=local(new Date(r.created.replace(' ','T')+'Z'));
        return time<'04:00'&&(d===r.day||d===add(r.day,1));
      }).length,
      on:md=>days.filter(d=>d.endsWith(md)).length,
      comeback:days.some((d,i)=>i&&Date.parse(d)-Date.parse(days[i-1])>14*86400000)?1:0,
      between:(a,b)=>rows.filter(r=>r.day>=a&&r.day<=b).length,
      daysBetween:(a,b)=>days.filter(d=>d>=a&&d<=b).length
    };
  }
  function earned(today,f=gather(today)){
    return catalog(today).filter(([,,,,,,need,measure])=>measure(f)>=need)
      .map(([id,,,rarity])=>({id:'achievement:'+id,kind:'achievement',day:today,xp:rewards[rarity],skill:null}));
  }
  function overview(today=local()[0]){
    const f=gather(today);
    const won=new Map(all("SELECT id,day,xp,seen FROM awards WHERE kind='achievement'").map(r=>[r.id.slice(12),r]));
    return catalog(today).map(([id,name,text,rarity,category,icon,need,measure,until,series,tier,tiers])=>{
      const a=won.get(id),hidden=rarity==='secret'&&!a;
      return {id,rarity,category,icon:hidden?null:icon,name:hidden?'Verborgen':name,text:hidden?'Deze ontdek je vanzelf.':text,
        need:hidden?null:need,value:hidden?null:Math.min(need,measure(f)),xp:rewards[rarity],day:a?.day??null,fresh:a?a.seen===0:false,
        until:until??null,expired:!a&&until!=null&&until<today,series:series??null,tier:tier??null,tiers:tiers??null};
    });
  }
  return {earned,overview};
}
