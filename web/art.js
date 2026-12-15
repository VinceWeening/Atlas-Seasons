// Seeded vector landscape. No network or third-party assets.
function landscape(){
  let seed=217;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const ridge=(x,y,u,v,h)=>{
    if(u-x<3)return [[x,y]];
    const a=(x+u)/2,b=(y+v)/2+(rand()-.5)*h;
    return [...ridge(x,y,a,b,h*.58),...ridge(a,b,u,v,h*.58)];
  };
  function range(points,h,color){
    let arr=[];
    for(let i=1;i<points.length;i++)arr.push(...ridge(...points[i-1],...points[i],h));
    return '<path fill="'+color+'" d="M'+arr.join(' L')+' L1010 270 H-10Z"/>';
  }
  let scene='';
  for(let i=0;i<195;i++)scene+='<circle fill="white" opacity="'+rand()+'" cx="'+(100+rand()*900)+'" cy="'+(rand()*180)+'" r="'+(.2+.9*rand())+'"/>';
  scene+=range([[0,140],[300,116],[405,176],[586,89],[620,123],[705,85],[782,148],[930,70],[1020,99]],44,'#7166b0');
  scene+=range([[0,87],[298,172],[440,123],[535,160],[665,91],[735,134],[835,69],[915,135],[1010,103]],31,'#454581');
  scene+=range([[0,220],[285,92],[499,172],[598,155],[744,49],[804,111],[835,98],[916,160],[1010,109]],19,'url(#rock)');
  scene+='<path d="M598 155 744 49 710 99 690 105 655 151 666 122Z M744 49 782 116 754 93 786 149 740 113 710 150 738 88 705 111Z M797 138 835 98 818 136 825 117Z" fill="#9a96df" opacity=".53"/>';
  for(let i=0;i<60;i++){
    const x=744-rand()*112,y=69+(744-x)*.74+rand()*20;
    scene+='<path d="M'+x+' '+y+'l-'+(rand()*60)+' '+(rand()*70)+' 7 -9Z" fill="#d2c7ff" opacity="'+rand()*.32+'"/>';
  }
  scene+=range([[0,140],[354,93],[560,201],[644,179],[778,218],[911,135],[1010,156]],26,'#2a2a57');
  for(let layer=0;layer<2;layer++){
    const color=['#1b1d40','#11152e'][layer];
    let path='';
    for(let x=0;x<=1010;x+=3){
      const y=178+39*layer+Math.sin((x-450+layer*66)/125)*41+rand()*7;
      const h=(rand()**3*40+5)*(layer+.7);
      path+='M'+x+' '+y+'v100h5V'+y+'Z';
      for(let j=1;j<=4;j++)path+='M'+x+' '+(y-h+j*h*.16)+'l'+(h*j*.045)+' '+(h*.38)+'h-'+(h*j*.09)+'Z';
    }
    scene+='<path d="'+path+'" fill="'+color+'"/>';
  }
  return '<svg class="scene" viewBox="0 0 1000 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>'+
    '<linearGradient id="sky" x2="0.35" y2="1"><stop stop-color="#151b4e"/><stop offset=".37" stop-color="#59509d"/><stop offset=".64" stop-color="#deb0cf"/><stop offset="1" stop-color="#7181dc"/></linearGradient>'+
    '<linearGradient id="rock" x2=".3" y2="1"><stop stop-color="#7670b6"/><stop offset="1" stop-color="#232554"/></linearGradient>'+
    '<radialGradient id="glow"><stop stop-color="#ffe2f6" stop-opacity=".85"/><stop offset="1" stop-color="#ffceeb" stop-opacity="0"/></radialGradient>'+
    '</defs><rect width="1000" height="260" fill="url(#sky)"/><circle cx="605" cy="99" r="118" fill="url(#glow)"/><circle cx="605" cy="99" r="39" fill="#ffebdf"/>'+scene+'</svg>';
}
const art=landscape();
const logo='<svg class="logo" viewBox="0 0 42 36" aria-hidden="true"><path fill="#cec7ff" d="M1 33 19 2h5L9 33zM25 6l16 27h-8L21 13z"/><path fill="#9482fd" d="m13 33 8-14 8 14z"/></svg>';
const medal='<svg class="medal" viewBox="0 0 96 96" aria-hidden="true"><path fill="#7565d6" stroke="#cbc6ff" stroke-width="2" d="M48 2 88 24V69L48 94 8 69V24Z"/><path fill="#201e48" stroke="#9e8afc" stroke-width="4" d="M48 10 81 29V66L48 85 15 66V29Z"/><path fill="#faf8ff" d="M48 18 55 42 76 48 55 54 48 78 41 54 20 48 41 42Z"/><path fill="#ae9bff" d="M48 18v30l7-6M48 78V48l-7 6M76 48H48l7 6M20 48h28l-7-6"/></svg>';
