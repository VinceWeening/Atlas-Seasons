'use strict';
// Kiest licht of donker vóór het eerste beeld, zodat je geen flits ziet. Zonder keuze blijft Atlas donker.
const themePick=()=>{const v=localStorage.getItem('atlas-theme');return ['light','auto'].includes(v)?v:'dark';};
const lightNow=matchMedia('(prefers-color-scheme: light)');
function applyTheme(){
  const pick=themePick(),light=pick==='light'||pick==='auto'&&lightNow.matches;
  document.documentElement.dataset.theme=light?'light':'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',light?'#F2F4F7':'#0B0C0F');
}
// Accentkleur, tekstgrootte, dichtheid en sterren staan ook vóór het eerste beeld goed.
const looks={accent:['ice','mint','violet','amber','rose'],size:['s','m','l','xl'],density:['roomy','compact'],stars:['on','off'],side:['open','closed']};
function applyLook(){
  const root=document.documentElement;
  for(const [k,options] of Object.entries(looks)){const v=localStorage.getItem('atlas-'+k);root.dataset[k]=options.includes(v)?v:options[k==='size'?1:0];}
}
applyTheme();applyLook();
lightNow.addEventListener('change',applyTheme);
