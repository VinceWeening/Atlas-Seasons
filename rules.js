import {between} from './base.js';

// XP-regels. Laat deze vanaf 1 januari 2027 met rust: elke wijziging verspringt je level.
export const cost=n=>Math.min(3000,300+100*(n-1)); // XP van level n naar n+1
export const skillCost=n=>Math.min(1500,100+50*(n-1));
export function level(xp,need=cost){
  let n=1,left=Math.max(0,xp);
  while(left>=need(n)){left-=need(n);n++;}
  return {level:n,into:left,need:need(n)};
}
export function totalFor(n,need=cost){
  let sum=0;
  for(let i=1;i<n;i++)sum+=need(i);
  return sum;
}
export const xpByEffort={1:25,2:60,3:100};
export const rewards={common:25,uncommon:75,rare:200,epic:500,legendary:1000,mythic:2500,secret:150,goal:500,bingo:150,bingoLine:500,boss:100};

export const ranks=[['Brons',1],['Zilver',10],['Goud',20],['Platina',28],['Diamant',36],['Crystal',45],['Legendary',55],['Mythic',70]]
  .map(([name,from])=>({name,from}));
export const rankOf=n=>ranks.findLast(r=>n>=r.from);

export const skills={
  Strength:{about:'Krachttraining',title:'The Titan'},
  Endurance:{about:'Conditie',title:'The Pacer'},
  Engineering:{about:'Techniek en programmeren',title:'The Architect'},
  Knowledge:{about:'Studie en kennis',title:'The Scholar'},
  Social:{about:'Vrienden en familie',title:'The Connector'},
  Exploration:{about:'Reizen en ervaringen',title:'The Explorer'},
  Finance:{about:'Geldzaken',title:'The Strategist'},
  Discipline:{about:'Gewoontes',title:'The Stoic'},
  Creativity:{about:'Creatieve projecten',title:'The Creator'},
  Lifestyle:{about:'Persoonlijke ontwikkeling',title:'The Curator'}
};

const some=(metrics,test)=>Object.entries(metrics??{}).reduce((n,[k,v])=>test.test(k)?n+v:n,0);
// Dezelfde training kan in twee apps staan. Daarom telt de hoogste waarde, niet de som.
const best=rows=>rows.filter(([,v])=>v!=null).sort((a,b)=>b[1]-a[1]).map(([via,value])=>({via,value}))[0]??null;
// Bewijs uit je koppelingen. m = dagwaarden per bron, c = samengevatte dag.
export const evidence={
  strength:{label:'Krachttraining',unit:'training',sources:['hevy','garmin','strava'],min:1,max:5,
    read:m=>best([['Hevy',m.hevy?.workouts],['Garmin',m.garmin&&some(m.garmin,/^sport_strength_training$/)],['Strava',m.strava&&some(m.strava,/^sport_(WeightTraining|Crossfit|Workout)$/)]])},
  sport:{label:'Sportactiviteit',unit:'activiteit',sources:['hevy','garmin','strava'],min:1,max:5,
    read:m=>best([['Hevy',m.hevy?.workouts],['Garmin',m.garmin?.sports],['Strava',m.strava?.activities]])},
  distance:{label:'Afstand',unit:'km',sources:['garmin','strava'],min:5,max:300,
    read:m=>best([['Garmin',m.garmin&&Math.round(m.garmin.distanceM/100)/10],['Strava',m.strava&&Math.round(m.strava.distanceM/100)/10]])},
  steps:{label:'Stappen',unit:'stappen',sources:['garmin','home','apple'],min:10000,max:100000,
    read:(m,c)=>best([['meting',c.steps]])},
  sleep:{label:'Slaap',unit:'minuten',sources:['garmin','home','apple'],min:420,max:900,
    read:(m,c)=>best([['meting',c.sleepMinutes]])},
  code:{label:'GitHub-activiteit',unit:'keer',sources:['github'],min:1,max:100,
    read:m=>best([['GitHub',m.github&&some(m.github,/^(PushEvent|PullRequestEvent)$/)]])},
  questions:{label:'Kennisvragen',unit:'vragen',sources:['manual'],min:10,max:1000,
    read:m=>best([['import',m.manual?.focusQuestions]])},
  study:{label:'Studietijd',unit:'minuten',sources:['manual'],min:30,max:900,
    read:m=>best([['import',m.manual?.studyMinutes]])}
};

export const betaYear='2026'; // Season 0: alleen december
const chapterNames=['New Beginnings','Outside Again','Summer Stories','The Final Push'];
export const seasonName=year=>year===betaYear?'Season 0':'Season '+year;
export const seasonStart=year=>year===betaYear?year+'-12-01':year+'-01-01';
export function chapters(year){
  if(year===betaYear)return [{number:'00',name:'Bèta',start:year+'-12-01',end:year+'-12-31'}];
  return [['01-01','03-31'],['04-01','06-30'],['07-01','09-30'],['10-01','12-31']]
    .map(([a,b],i)=>({number:'0'+(i+1),name:chapterNames[i],start:year+'-'+a,end:year+'-'+b}));
}
export function season(year,d){
  const start=seasonStart(year),end=year+'-12-31',days=between(start,end)+1;
  const passed=Math.max(0,Math.min(days,between(start,d)+1));
  return {year,name:seasonName(year),start,end,days,day:passed,left:Math.max(0,between(d<start?start:d,end)),
    startsIn:Math.max(0,between(d,start)),
    chapters:chapters(year).map(c=>({...c,days:between(c.start,c.end)+1,day:Math.max(0,Math.min(between(c.start,c.end)+1,between(c.start,d)+1)),current:d>=c.start&&d<=c.end}))};
}
