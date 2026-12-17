'use strict';
// Toont meldingen van Atlas en bewaart de app zelf, zodat hij ook zonder verbinding opent.
// Gegevens (/ui/ en /v1/) gaan nooit via deze opslag. De pagina komt vers van de server zolang die antwoordt.
const shell='atlas-shell';
// Bij installatie gaan de pagina en haar bestanden meteen in de opslag. Zo werkt offline al na het eerste bezoek.
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(warm().catch(()=>{}));});
async function warm(){
  const box=await caches.open(shell),res=await fetch('/',{cache:'no-cache'});
  if(!res.ok)return;
  const html=await res.clone().text();await box.put('/',res);
  const wanted=[...html.matchAll(/(?:src|href)="(\/[^"]+\?v=\w+)"/g)].map(m=>m[1]);
  await Promise.all(wanted.map(async u=>{if(!await box.match(u)){const r=await fetch(u);if(r.ok)await box.put(u,r);}}));
  await prune(box,html);
}
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==self.location.origin)return;
  if(r.mode==='navigate'&&u.pathname==='/')return e.respondWith(page(r));
  // Bestanden met een versiecode veranderen nooit. Die mogen uit de opslag komen.
  if(u.searchParams.has('v')||/\.(png|woff2)$/.test(u.pathname))e.respondWith(stored(r));
});
async function page(r){
  const box=await caches.open(shell),stop=new AbortController(),late=setTimeout(()=>stop.abort(),4000);
  try{
    const res=await fetch(r,{signal:stop.signal});
    if(res.ok){await box.put('/',res.clone());await prune(box,await res.clone().text());}
    return res;
  }catch{return (await box.match('/'))??Response.error();}
  finally{clearTimeout(late);}
}
async function stored(r){
  const box=await caches.open(shell),hit=await box.match(r);
  if(hit)return hit;
  const res=await fetch(r);
  if(res.ok)await box.put(r,res.clone());
  return res;
}
// Alleen de versies waar de huidige pagina naar verwijst blijven bewaard.
async function prune(box,html){
  const keep=new Set([...html.matchAll(/(?:src|href)="(\/[^"]+\?v=\w+)"/g)].map(m=>new URL(m[1],self.location.origin).href));
  for(const k of await box.keys())if(new URL(k.url).searchParams.has('v')&&!keep.has(k.url))await box.delete(k);
}
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let m={};
  try{m=e.data.json();}catch{/* een lege melding krijgt de standaardtekst */}
  e.waitUntil(self.registration.showNotification(m.title||'Atlas Seasons',{body:m.body||'Open Atlas om te zien wat er is.',tag:m.tag||'atlas',icon:'/apple-touch-icon.png',lang:'nl',data:{page:m.page}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const page=e.notification.data?.page==='week'?'week':'home';
  e.waitUntil((async()=>{
    const open=(await self.clients.matchAll({type:'window',includeUncontrolled:true}))[0];
    if(!open)return self.clients.openWindow('/#'+page);
    open.postMessage({page});
    return open.focus();
  })());
});
