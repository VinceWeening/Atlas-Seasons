'use strict';
// Kiest licht of donker vóór het eerste beeld, zodat je geen flits ziet. Zonder keuze blijft Atlas donker.
const themePick=()=>{const v=localStorage.getItem('atlas-theme');return ['light','auto'].includes(v)?v:'dark';};
const lightNow=matchMedia('(prefers-color-scheme: light)');
function applyTheme(){
  const pick=themePick(),light=pick==='light'||pick==='auto'&&lightNow.matches;
  document.documentElement.dataset.theme=light?'light':'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',light?'#F2F4F7':'#0B0C0F');
}
applyTheme();
lightNow.addEventListener('change',applyTheme);
