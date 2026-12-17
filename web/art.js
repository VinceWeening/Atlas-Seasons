'use strict';
// Iconen, badges en andere tekeningen uit het ontwerp. Alles staat in de app zelf.
const paths={
 home:'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',planet:'M12 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM7 14.4c-2.9 1.6-4.7 3.100-4.200 4 .7 1.200 5.400-.200 10.600-3.200S22.300 8.700 21.600 7.500c-.5-.9-2.800-.6-5.700.5',target:'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 12h.01',
 list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',calendar:'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',skills:'M6 3v12M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a9 9 0 0 1-9 9',
 trophy:'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3',chart:'M4 20h16M7 16v-5M12 16V6M17 16v-8',
 archive:'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4',gear:'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
 dumbbell:'M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12',code:'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14',book:'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
 camera:'M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
 users:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 0 0 0-6M22 20a5 5 0 0 0-4-5',moon:'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
 spark:'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',trend:'M3 17l6-6 4 4 8-8M15 7h6v6',sun:'M12 3v3M4.9 7.9l2.1 2.1M19.1 7.9 17 10M3 17h18M7 17a5 5 0 0 1 10 0M8 21h8',
 shield:'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',lock:'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',down:'M6 9l6 6 6-6',
 check:'M5 12.5l4.5 4.5L19 7',edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',panel:'M3 5h18v11H3zM8 20h8M7.5 8.5h.01M12 8.5h.01M16.5 8.5h.01M7.5 12.5h.01M12 12.5h.01M16.5 12.5h.01',minus:'M5 12h14',sidebar:'M4 5h16v14H4zM9.5 5v14M6.2 8.5h1.3M6.2 11h1.3',week:'M4 5h16v14H4zM4 9.5h16M9.3 9.5V19M14.7 9.5V19',play:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8.5v7l6-3.5z',plus:'M12 5v14M5 12h14',close:'M6 6l12 12M18 6L6 18',file:'M6 3h8l4 4v14H6zM14 3v4h4',
 link:'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',bolt:'M13 2 4 14h7l-1 8 9-12h-7z',flag:'M5 21V4M5 4h11l-2 4 2 4H5',
 compass:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',dice:'M5 4h14v16H5zM9 8h.01M15 8h.01M12 12h.01M9 16h.01M15 16h.01',
 coin:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M9.5 9.5c0-1 1-1.8 2.5-1.8s2.5.7 2.5 1.8-1 1.5-2.5 1.8-2.5.8-2.5 1.9 1 1.8 2.5 1.8 2.5-.8 2.5-1.8',
 heart:'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',run:'M13 4a2 2 0 1 0 0-.01M7 21l3-6 3 2v5M10 15l1-6 4 3 3 1M8 10l3-1',
 battery:'M3 8h15v8H3zM21 11v2M6 11v2',steps:'M8 4c1.7 0 3 1.8 3 4.5S9.7 14 8 14s-3-2.6-3-5.5S6.3 4 8 4zM16 9c1.7 0 3 1.8 3 4.5S17.7 19 16 19s-3-2.6-3-5.5S14.3 9 16 9z',
 user:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM3.5 21a8.5 8.5 0 0 1 17 0',sync:'M4 10A8 8 0 0 1 18 6l3 3M21 4v5h-5M20 14A8 8 0 0 1 6 18l-3-3M3 20v-5h5',logout:'M9 4H4v16h5M9 12h12M17 8l4 4-4 4',
 // Gevulde varianten voor de tabbalk.
 homeFill:'M3 10.6 12 3l9 7.6V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',questFill:'M5 3h1.8v18H5zM6.8 4H18l-2.6 4.5L18 13H6.8z',chartFill:'M4 13h4v8H4zM10 8h4v13h-4zM16 3h4v18h-4z',userFill:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM3.5 21a8.5 8.5 0 0 1 17 0z'
};
const icon=(k,cl='')=>'<svg class="icon '+cl+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[k]||paths.spark)+'"/></svg>';
const logo='<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="8.5" fill="#83D4FF"/><ellipse cx="16" cy="16" rx="15" ry="5" fill="none" stroke="currentColor" stroke-opacity=".55" stroke-width="1.3" transform="rotate(-22 16 16)"/></svg>';
const orb='<span class="orb" aria-hidden="true"></span>';
const skillIcons={Strength:'dumbbell',Endurance:'run',Engineering:'code',Knowledge:'book',Social:'users',Exploration:'compass',Finance:'coin',Discipline:'shield',Creativity:'camera',Lifestyle:'heart'};
const skillClass=s=>'s-'+String(s??'').replace(/[^A-Za-z]/g,'');
const tile=s=>'<i class="tile '+skillClass(s)+'">'+icon(skillIcons[s]||'spark')+'</i>';
const ring=(share,text)=>'<div class="ring"><svg viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="23"/><circle cx="25" cy="25" r="23" stroke-dasharray="144.5" stroke-dashoffset="'+(144.5*(1-Math.min(1,share)))+'"/></svg><span>'+text+'</span></div>';
const rarities={common:'Common',uncommon:'Uncommon',rare:'Rare',epic:'Epic',legendary:'Legendary',mythic:'Mythic',secret:'Secret'};
let gradients=0;
function badge(a,won=Boolean(a.day)){
  const id='g'+(++gradients),shape='M40 4 71 22v36L40 76 9 58V22z',hidden=a.rarity==='secret'&&!won;
  const ramp='<defs><linearGradient id="'+id+'" x2="1" y2="1"><stop style="stop-color:var(--a)"/><stop offset="1" style="stop-color:var(--b)"/></linearGradient></defs>';
  const inside=won?ramp+'<path d="'+shape+'" fill="url(#'+id+')"/><path d="M40 4 71 22 40 40 9 22z" fill="#fff" opacity=".24"/><path d="M40 40 71 58 40 76z" opacity=".18"/>':
    hidden?ramp+'<path d="'+shape+'" fill="#121418" stroke="url(#'+id+')" stroke-width="2"/><text x="40" y="47" text-anchor="middle" font-size="20" font-weight="600" fill="#C9CED6">?</text>':
    '<path d="'+shape+'" fill="var(--bg-inset)" stroke="'+(a.value?'var(--rar)':'var(--line-strong)')+'" stroke-opacity="'+(a.value?.6:1)+'" stroke-width="2"/>';
  return '<span class="badge r-'+a.rarity+(won?'':' open')+(won||a.value?'':' none')+'"><svg viewBox="0 0 80 80" aria-hidden="true">'+inside+'</svg>'+(hidden?'':icon(a.icon))+'</span>';
}
// Andere schermbestanden hangen hier hun knoppen en formulieren aan.
const handlers={},submits={};
