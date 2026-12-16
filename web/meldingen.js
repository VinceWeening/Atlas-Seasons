'use strict';
// Toont meldingen van Atlas. Bewaart niets en vangt geen verzoeken af, dus de app komt altijd vers van de server.
self.addEventListener('install',()=>self.skipWaiting());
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
