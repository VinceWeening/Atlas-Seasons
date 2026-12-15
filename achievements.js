import {add,local,monday} from './base.js';
import {betaYear,chapters,evidence,level,rewards,seasonStart,skillCost} from './rules.js';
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
  const catalog=today=>[...years(today).flatMap(limited),...fixed];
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
    return catalog(today).map(([id,name,text,rarity,category,icon,need,measure,until])=>{
      const a=won.get(id),hidden=rarity==='secret'&&!a;
      return {id,rarity,category,icon:hidden?null:icon,name:hidden?'Verborgen':name,text:hidden?'Deze ontdek je vanzelf.':text,
        need:hidden?null:need,value:hidden?null:Math.min(need,measure(f)),xp:rewards[rarity],day:a?.day??null,fresh:a?a.seen===0:false,
        until:until??null,expired:!a&&until!=null&&until<today};
    });
  }
  return {earned,overview};
}
