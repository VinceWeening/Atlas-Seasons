'use strict';
// Je planeet. Het land krijgt de kleuren van je skills, een hoger level geeft meer land en vanaf Zilver komt er een ring om.
// Eén canvas verhuist mee tussen de schermen, zodat er maar één tekenvlak in het geheugen staat.
const globeSlot=(cl='')=>'<div class="globe '+cl+'" data-globe><i class="globeFlat"></i></div>';
const skillTone={Strength:'#FF7A7A',Endurance:'#FF9F6B',Engineering:'#6FA8FF',Knowledge:'#A08CFF',Social:'#FF85B8',Exploration:'#5FD3C6',Finance:'#7FE6C0',Discipline:'#F2C14E',Creativity:'#D88BFF',Lifestyle:'#83D4FF'};
const globe=(()=>{
  const vert='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const frag=`precision highp float;
uniform vec2 res;uniform float dusk,spin,seed,sea,lights,ring,frost,bloom;uniform vec3 sun,ringTone;uniform vec3 tone[10];uniform float upto[10];
float hash(vec3 p){p=fract(p*.3183099+vec3(.71,.113,.419));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
// Elk gebied is één skill. De grenzen zijn grillig, zoals op een echte kaart.
float region(vec3 p){vec3 g=floor(p);float best=9.,id=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=g+vec3(float(x),float(y),float(z));vec3 k=c+vec3(hash(c+3.7),hash(c+11.3),hash(c+23.9))-p;float d=dot(k,k);if(d<best){best=d;id=hash(c+seed+41.1);}}return id;}
vec3 turn(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}
vec3 lean(vec3 p){return vec3(.927*p.x-.375*p.y,.375*p.x+.927*p.y,p.z);}
void main(){
 vec2 uv=(gl_FragCoord.xy*2.-res)/res.y*1.9;float r=length(uv),px=3.8/res.y;vec4 o=vec4(0.);float front=-9.;
 if(r<1.+px){
  float z=sqrt(max(0.,1.-r*r));vec3 n=vec3(uv,z),q=turn(lean(n),spin),s=q*1.55+vec3(seed);
  vec3 w=vec3(fbm(s*1.3+4.),fbm(s*1.3+9.),fbm(s*1.3+17.))-.5;
  float h=fbm(s+w*1.1),land=smoothstep(sea,sea+.018,h),rise=clamp((h-sea)/.24,0.,1.);
  float b=region(q*1.5+w*1.5+vec3(seed*3.1));vec3 ground=tone[0];
  for(int i=0;i<10;i++){if(b<=upto[i]){ground=tone[i];break;}}
  ground=mix(ground*vec3(.50,.52,.58),ground*.92,smoothstep(0.,.55,rise));ground=mix(ground,ground*vec3(.86,1.08,.86),bloom*.35);ground*=.78+.44*fbm(s*6.);ground=mix(ground,vec3(.93,.96,1.),smoothstep(.62,.95,rise));
  float coast=smoothstep(sea-.10,sea,h);vec3 water=mix(vec3(.035,.095,.20),vec3(.10,.36,.56),coast*coast);
  float ice=smoothstep(.86-.12*frost,.93-.12*frost,abs(q.y)+.07*(fbm(s*3.)-.5)+.1*frost*land*rise);vec3 c=mix(mix(water,ground,land),vec3(.90,.95,1.),ice);
  float cl=smoothstep(.53,.74,fbm(turn(q,-spin*.18)*2.3+w*1.6+vec3(seed*1.7)));
  c=mix(c,vec3(.96,.98,1.),cl*.72);
  float d=dot(n,sun),day=smoothstep(-.16,.62,d);
  float gleam=pow(max(dot(reflect(-sun,n),vec3(0.,0.,1.)),0.),38.)*(1.-land)*(1.-cl)*.55;
  vec3 lit=c*(dusk+(1.115-dusk)*day)+gleam*vec3(.9,.96,1.);
  float dots=step(1.-.17*lights,hash(floor(q*46.)+seed))*smoothstep(.35,.6,noise(q*5.+seed));
  lit+=vec3(1.,.80,.46)*dots*land*(1.-cl)*(1.-smoothstep(-.12,.18,d))*.95;
  lit+=vec3(.42,.74,1.)*pow(1.-z,2.6)*(.08+.92*smoothstep(-.35,.6,d))*.6;
  float edge=1.-smoothstep(1.-px,1.+px,r);o=vec4(lit*edge,edge);front=z;
 }
 if(r>1.-px){float a=exp(-(r-1.)*13.)*smoothstep(-.55,.75,dot(uv/r,sun.xy)+sun.z*.35)*.30*smoothstep(1.-px,1.+px,r)*(1.-smoothstep(1.25,1.4,r));o+=vec4(vec3(.45,.77,1.)*a,a)*(1.-o.a);}
 if(ring>0.){
  vec3 m=normalize(vec3(-.30,.90,.32));float z=-(m.x*uv.x+m.y*uv.y)/m.z,k=length(vec3(uv,z));
  float band=smoothstep(1.28,1.31,k)*(1.-smoothstep(1.66,1.69,k))*(.30+.55*noise(vec3(k*34.,seed,1.)))*(1.-.75*smoothstep(1.475,1.485,k)*(1.-smoothstep(1.505,1.515,k)));
  vec3 at=vec3(uv,z);float along=dot(at,sun);float dark=along<0.&&length(at-sun*along)<1.?.14:1.;
  if(band>0.&&z>front){vec4 g=vec4(ringTone*dark*band,band)*ring;o=g+o*(1.-g.a);}
 }
 gl_FragColor=o;
}`;
  let cv,gl,at={},spin=0,pace=0,last=0,sharp=1,slow=0,frame=0,box=null,broken=false;
  const rgbOf=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  function start(){
    // Dit vlak blijft buiten beeld. Safari toont een WebGL-vlak niet meer nadat het van plek wisselt, daarom krijgt elke plek een eigen kopie.
    cv=document.createElement('canvas');
    gl=cv.getContext('webgl',{alpha:true,antialias:false,powerPreference:'low-power'});
    if(!gl){broken=true;return;}
    const build=()=>{
      const make=(type,text)=>{const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s);return s;};
      const prog=gl.createProgram();gl.attachShader(prog,make(gl.VERTEX_SHADER,vert));gl.attachShader(prog,make(gl.FRAGMENT_SHADER,frag));gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){broken=true;return;}
      gl.useProgram(prog);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);gl.bindAttribLocation(prog,0,'p');const p=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
      at=Object.fromEntries(['res','dusk','spin','seed','sea','lights','ring','frost','bloom','sun','ringTone','tone','upto'].map(k=>[k,gl.getUniformLocation(prog,k)]));
    };
    // Een telefoon kan het tekenvlak opruimen als de app lang op de achtergrond staat.
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();broken=true;box?.classList.remove('drawn');});
    cv.addEventListener('webglcontextrestored',()=>{broken=false;build();mount();});
    build();
  }
  function facts(){
    // Op het inlogscherm is er nog geen speler. Dan zie je een planeet met alle skills.
    if(!state){const all=Object.keys(skillTone);return {tone:all.flatMap(k=>rgbOf(skillTone[k])),upto:all.map((_,i)=>(i+1)/10),shares:[],seed:3.1,level:18,rank:'Zilver',streak:30};}
    const g=state.game,rows=Object.entries(state.year.bySkill).filter(([k,x])=>skillTone[k]&&x.xp>0).sort((a,b)=>b[1].xp-a[1].xp);
    const sum=rows.reduce((n,[,x])=>n+x.xp,0);let n=0;
    const shares=rows.map(([k,x])=>[k,x.xp/sum]);
    const tone=[],upto=[];
    for(let i=0;i<10;i++){const s=shares[i]??['Lifestyle',0];n+=s[1];tone.push(...rgbOf(skillTone[s[0]]));upto.push(i>=shares.length-1?2:n);}
    // Zonder XP is de planeet nog kaal gesteente. De skills die je bij de start koos, kleuren het land alvast zacht.
    const focus=shares.length?[]:focusSkills().filter(k=>skillTone[k]);
    if(focus.length)for(let i=0;i<10;i++){const k=focus[i%focus.length];tone.splice(i*3,3,...rgbOf(skillTone[k]).map(v=>.42+.5*(v-.42)));upto[i]=i>=focus.length-1?2:(i+1)/focus.length;}
    else if(!shares.length)for(let i=0;i<30;i++)tone[i]=[.46,.50,.56][i%3];
    let seed=7;for(const c of display())seed=(seed*31+c.charCodeAt(0))%997;
    return {tone,upto,shares,seed:seed/61,level:g.level,rank:g.rank,streak:g.streak};
  }
  // De zon volgt jouw dag: hij komt op bij je eerste afspraak of om acht uur en gaat onder om half elf. 's Nachts zie je de lichtjes van je reeks.
  function sunAt(){
    const now=new Date(),m=now.getHours()*60+now.getMinutes();
    let from=420,to=1140;
    if(state){const first=(dayEvents(state.now)??[]).find(e=>!e.allDay&&e.from>0);from=Math.max(360,Math.min(480,first?first.from-30:480));to=1350;}
    const day=m>=from&&m<to,x=day?-.72+1.1*(m-from)/(to-from):-.80,y=.46,z=day?.62:.30,l=Math.hypot(x,y,z);
    return [x/l,y/l,z/l];
  }
  // Het seizoen kleurt mee: in de winter ijs op de polen en sneeuw op de bergen, in de zomer groener land.
  function season(){
    const m=new Date().getMonth();
    return [[1,1,.6,.2,0,0,0,0,0,.2,.6,1][m],[0,0,.3,.7,1,1,1,.8,.4,0,0,0][m]];
  }
  function paint(side,f){
    if(cv.width!==side||cv.height!==side){cv.width=cv.height=side;gl.viewport(0,0,side,side);}
    gl.uniform2f(at.res,side,side);gl.uniform1f(at.dusk,document.documentElement.dataset.theme==='light'?.5:.035);gl.uniform1f(at.spin,spin);gl.uniform1f(at.seed,f.seed);gl.uniform1f(at.sea,.535-.075*Math.min(1,f.level/40));
    gl.uniform1f(at.lights,Math.min(1,f.streak/30));gl.uniform1f(at.ring,f.level>=10?1:0);gl.uniform3fv(at.sun,sunAt());const [fr,bl]=season();gl.uniform1f(at.frost,fr);gl.uniform1f(at.bloom,bl);
    gl.uniform3fv(at.ringTone,rgbOf(rankTone[f.rank]??'#C9D0DA'));gl.uniform3fv(at.tone,f.tone);gl.uniform1fv(at.upto,f.upto);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function draw(full=true){
    if(!box?.isConnected||broken)return;
    // Zuinig tekent met minder punten en zonder retina. Zo spaart een oudere telefoon zijn batterij.
    const q=pref('planet')==='saver'?.55:pref('planet')==='balanced'?.8:1,dpr=pref('planet')==='saver'?1:Math.min(devicePixelRatio||1,2);
    const f=draw.facts,side=Math.round(box.clientWidth*1.9*dpr*q*(full?1:sharp));
    if(!side)return;
    paint(side,f);
    const view=box.querySelector('canvas');if(!view)return;
    if(view.width!==side||view.height!==side)view.width=view.height=side;
    const pen=view.getContext('2d');pen.globalCompositeOperation='copy';pen.drawImage(cv,0,0);
  }
  function tick(t){
    frame=0;if(!box?.isConnected||document.hidden)return;
    const took=t-last,dt=Math.min(.05,took/1000);last=t;
    // Haalt het toestel geen vloeiend beeld, dan tekent de planeet met minder punten.
    slow=took>24&&took<250?slow+1:Math.max(0,slow-1);if(slow>7&&sharp>.5){sharp*=.75;slow=0;}
    if(!drag){spin+=pace*dt;pace*=Math.exp(-dt*1.15);}
    const on=drag||Math.abs(pace)>.012;draw(!on);
    if(on)go();
  }
  const go=()=>{if(!frame){if(Math.abs(pace)<=.012&&!drag)return draw();last=performance.now();frame=requestAnimationFrame(tick);}};
  // Een zetje: de planeet draait door en komt uit zichzelf tot rust.
  function push(v=1.1){if(motion()!=='full'||pref('planet')==='saver')return;pace=Math.max(-5,Math.min(5,pace+v));go();}
  function mount(fresh){
    const open=[...document.querySelectorAll('dialog[open] [data-globe]')].at(-1),next=open??root.querySelector('[data-globe]');
    if(!next){box=null;return;}
    if(!cv)start();
    box=next;if(broken)return;
    if(!box.querySelector('canvas')){const view=document.createElement('canvas');view.setAttribute('aria-hidden','true');box.append(view);}
    box.classList.add('drawn');draw.facts=facts();
    if(fresh)push(1.5);
    draw();
  }
  let drag=null;
  document.addEventListener('pointerdown',e=>{
    const b=e.target.closest?.('[data-globe],.globeTap');if(!b||!box||broken||motion()==='still')return;
    drag={x:e.clientX,time:e.timeStamp,far:0};pace=0;
  });
  document.addEventListener('pointermove',e=>{
    if(!drag)return;
    const dx=e.clientX-drag.x,dt=Math.max(1,e.timeStamp-drag.time),turn=-dx/(box.clientWidth/2);
    spin+=turn;pace=motion()==='full'?.6*pace+.4*turn*1000/dt:0;drag.far+=Math.abs(dx);drag.x=e.clientX;drag.time=e.timeStamp;go();
  });
  const drop=()=>{if(!drag)return;globeMoved=drag.far>8;drag=null;pace=Math.max(-5,Math.min(5,pace));go();};
  document.addEventListener('pointerup',drop);document.addEventListener('pointercancel',drop);
  addEventListener('resize',()=>draw.facts&&draw());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&draw.facts)draw();});
  // Een scherpe kopie voor een plaatje om te delen.
  function snap(side){
    if(!cv)start();if(broken)return null;
    paint(side,draw.facts??facts());
    const out=document.createElement('canvas');out.width=out.height=side;out.getContext('2d').drawImage(cv,0,0);
    draw();return out;
  }
  return {mount,push,facts,snap,get ready(){return !broken;}};
})();
let globeMoved=false;

// Elke voltooide challenge is een ster. De plek ligt vast, zodat je hemel groeit en niet verspringt.
function stars(count){
  let s=20261,out='';const next=()=>(s=(s*16807)%2147483647)/2147483647;
  for(let i=0;i<Math.min(count,220);i++){const x=next()*100,y=next()*100,r=next();out+='<circle cx="'+x.toFixed(1)+'%" cy="'+y.toFixed(1)+'%" r="'+(r>.93?1.5:r>.6?.95:.6)+'" opacity="'+(.25+.65*next()).toFixed(2)+'"/>';}
  return '<svg class="stars" aria-hidden="true">'+out+'</svg>';
}
// De challenges van deze dag draaien als manen om je planeet. Op een smal scherm staan ze aan één kant.
function moons(){
  const d=state.daily,act=id=>d.current.find(x=>x.routine===id&&x.action!=='undo')?.action;
  const rows=d.week.routines.filter(r=>(r.cadence==='day'||d.suggestions.includes(r.id)||act(r.id))&&!['skip','defer'].includes(act(r.id))).slice(0,8);
  const few=Math.min(5,rows.length),left=Math.ceil(rows.length/2);
  return rows.map((r,i)=>{
    const a=act(r.id),done=a==='done',step=few>1?Math.min(23,84/(few-1)):0;
    const near=i<5?180+(few-1)*step/2-i*step:0,onLeft=i<left,n=onLeft?left:rows.length-left,k=onLeft?i:i-left,gap=n>1?Math.min(46,104/(n-1)):0;
    const wide=onLeft?180+(n-1)*gap/2-k*gap:-(n-1)*gap/2+k*gap;
    return btn('task:'+r.id,icon(done?'check':skillIcons[r.skill]||'spark'),'moon '+skillClass(r.skill)+(done?' done':a==='accept'?' booked':'')+(i>4?' far':''),r.label+(done?', voltooid':a==='accept'?', gepland':', open'),'data-flip="moon-'+esc(r.id)+'" style="--near:'+near.toFixed(1)+'deg;--wide:'+wide.toFixed(1)+'deg"');
  }).join('');
}
// Je jaardoelen zijn grotere manen met een ring die vol loopt.
function goalMoons(){
  return state.goals.filter(g=>g.status!=='later'&&g.status!=='done').slice(0,2).map((g,i)=>
    btn('goal:'+g.id,'<i class="arc" style="--p:'+Math.round(100*Math.min(1,g.share))+'%"></i>'+icon('flag'),'moon goalMoon '+skillClass(g.skill),g.label+', '+Math.round(100*Math.min(1,g.share))+' procent',
      'data-flip="goal-'+esc(g.id)+'" style="--near:'+(i?0:180)+'deg;--wide:'+(i?0:180)+'deg"')).join('');
}
// Een perfecte dag: alle challenges van vandaag af, of al je weekdoelen rond. Dan vliegt er één keer per dag een komeet langs.
function perfect(){
  const d=state.daily;if(!isToday())return '';
  const rows=taskRows(),w=d.week.routines;
  if(rows.length>1&&rows.every(r=>taskAction(r.id)==='done'))return 'Perfecte dag';
  if(w.length&&w.every(r=>r.count>=r.target))return 'Weekdoelen rond';
  return '';
}
function comet(why){
  if(!why)return '';
  const first=pref('comet')!==state.now;if(first)set('comet',state.now);
  return '<i class="comet'+(first&&lively()?' fly':'')+'" aria-hidden="true"></i>';
}
function skyHero(){
  const g=state.game,d=state.daily,w=d.week.routines,count=w.reduce((n,r)=>n+Math.min(r.count,r.target),0),target=w.reduce((n,r)=>n+r.target,0);
  const kpi=(k,label,v)=>'<span>'+label+'<b data-roll="'+k+'">'+v+'</b></span>';
  const why=perfect(),rest=g.rest?.length?' · rustdag gebruikt':'';
  if(pref('hero')==='compact')return '<section class="sky flat" aria-label="Level '+g.level+'">'+btn('page:user','<small>Level</small><b class="lvl" data-roll="lvl">'+g.level+'</b><span class="rankLine">'+esc(g.rank)+'</span><span class="streakLine">'+icon('bolt')+'<b data-roll="streak">'+g.streak+'</b> '+(g.streak===1?'dag':'dagen')+' op rij'+rest+'</span>','skyText','Profiel openen, level '+g.level)+
    '<div class="skyXp"><div class="mono"><span><b data-roll="xp">'+num(g.into)+'</b> / '+num(g.need)+' XP</span><span>nog '+num(g.need-g.into)+'</span></div>'+meter(g.into,g.need,'XP naar level '+(g.level+1))+'</div></section>';
  return '<section class="sky" aria-label="Je planeet, level '+g.level+'">'+stars(state.year.completed)+comet(why)+
    '<div class="orbit"><i class="path"></i>'+globeSlot()+btn('planet','','globeTap','Je planeet bekijken')+moons()+goalMoons()+'</div>'+
    btn('page:user','<small>Level</small><b class="lvl" data-roll="lvl">'+g.level+'</b><span class="rankLine">'+esc(g.rank)+(g.title?'<i>'+esc(g.title)+'</i>':'')+'</span>'+(state.year.completed?'<span class="streakLine">'+icon('bolt')+'<b data-roll="streak">'+g.streak+'</b> '+(g.streak===1?'dag':'dagen')+' op rij'+rest+'</span>'+(why?'<span class="cometLine">'+icon('spark')+esc(why)+'</span>':''):'<span class="firstStep">Je eerste challenge geeft je planeet kleur.</span>'),'skyText','Profiel openen, level '+g.level+', '+g.rank)+
    '<div class="skyXp"><div class="mono"><span><b data-roll="xp">'+num(g.into)+'</b> / '+num(g.need)+' XP</span><span>nog '+num(g.need-g.into)+' tot level '+(g.level+1)+'</span></div>'+meter(g.into,g.need,'XP naar level '+(g.level+1))+'</div>'+
    '<div class="kpis">'+kpi('today','Vandaag',d.current.filter(x=>x.action==='done').length)+kpi('week','Weekdoelen',count+'/'+target)+kpi('won','Achievements',g.won+'/'+g.total)+'</div></section>';
}
Object.assign(handlers,{
  planet(){
    if(globeMoved){globeMoved=false;return;}
    const g=state.game,f=globe.facts(),pct=x=>Math.round(100*x)+'%';
    show('Jouw planeet','<div class="planetShow">'+stars(state.year.completed)+globeSlot('big')+'</div><p>Je planeet groeit mee met wat je doet. Draai hem met je vinger.</p>'+
      (f.shares.length?'<div class="lands">'+f.shares.map(([k,x])=>'<span class="'+skillClass(k)+'" style="flex:'+x+'"></span>').join('')+'</div><div class="legend">'+f.shares.map(([k,x])=>'<span class="'+skillClass(k)+'"><i></i>'+esc(k)+'<b>'+pct(x)+'</b></span>').join('')+'</div>':'<p>Rond je eerste challenge af en er komt kleur op het land.</p>')+
      '<div class="gap">'+line('Sterren',num(state.year.completed)+' voltooide challenges dit seizoen')+line('Manen','De challenges van '+(isToday()?'vandaag':'deze dag'))+line('Lichtjes in de nacht',g.streak+(g.streak===1?' dag':' dagen')+' op rij')+line('Rustdag','Eén gemiste dag per week breekt je reeks niet'+(g.rest?.length?' · deze week gebruikt':''))+line('Seizoen',['Winter: ijs op de polen','Lente: het land wordt groen','Zomer: volop groen','Herfst: de polen worden wit'][Math.floor((new Date().getMonth()+1)%12/3)])+line('Grote manen','Je jaardoelen, met een ring die vol loopt')+line('Ring',g.level>=10?'In de kleur van je rang, '+g.rank:'Komt op level 10, met rang Zilver')+'</div><div class="actions">'+btn('share-planet','Planeet delen','soft')+btn('page:skills','Skills bekijken','soft')+'</div>');
    globe.mount(true);
  }
});
