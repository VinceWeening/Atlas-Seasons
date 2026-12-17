import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import net from 'node:net';
import {preview} from './demo.js';

// Browsertests van de schermen, op de demo met fictieve gegevens.
// Atlas heeft zelf geen afhankelijkheden. Deze tests draaien alleen als Playwright te vinden is:
//   PLAYWRIGHT=<map met playwright in node_modules> node --test ui.test.js
// Optioneel: ATLAS_CHROMIUM en ATLAS_WEBKIT wijzen naar een eigen browser.
async function playwright(){
  const from=process.env.PLAYWRIGHT;
  try{return from?createRequire(from.replace(/[\\/]?$/,'/')+'package.json')('playwright'):(await import('playwright')).default;}
  catch{return null;}
}
const pw=await playwright();
const skip=pw?false:'Playwright niet gevonden. Zet PLAYWRIGHT naar een map waarin het is geïnstalleerd.';
const pages=['home','planner','week','quest','skills','medals','chart','season','recap','link','gear','user'];
const phone={viewport:{width:393,height:852},isMobile:true,hasTouch:true},pc={viewport:{width:1440,height:900}};

// De demo staat achter een doorgeefluik. Gaat dat dicht, dan is Atlas onbereikbaar, zoals zonder Tailscale.
async function start(t){
  const server=preview();await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const target=server.address().port,socks=new Set();
  const proxy=net.createServer(c=>{
    const u=net.connect(target,'127.0.0.1');socks.add(c);socks.add(u);c.pipe(u).pipe(c);
    const end=()=>{c.destroy();u.destroy();socks.delete(c);socks.delete(u);};
    for(const s of [c,u]){s.on('error',end);s.on('close',end);}
  });
  await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
  const port=proxy.address().port;
  t.after(()=>{proxy.close();for(const s of socks)s.destroy();server.close();});
  return {url:'http://127.0.0.1:'+port,
    down:()=>new Promise(r=>{proxy.close(()=>r());for(const s of socks)s.destroy();}),
    up:()=>new Promise(r=>proxy.listen(port,'127.0.0.1',r))};
}
async function browser(t,engine='chromium'){
  const path=process.env[engine==='webkit'?'ATLAS_WEBKIT':'ATLAS_CHROMIUM'];
  try{const b=await pw[engine].launch(path?{executablePath:path}:{});t.after(()=>b.close());return b;}
  catch(e){t.skip(engine+' start niet: '+e.message.split('\n')[0]);return null;}
}
async function open(b,url,opt,theme=''){
  const ctx=await b.newContext({...opt,locale:'nl-NL',timezoneId:'Europe/Amsterdam'}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.addInitScript(look=>{localStorage.setItem('atlas-focus','[]');localStorage.setItem('atlas-motion','still');if(look)localStorage.setItem('atlas-theme',look);},theme);
  await p.goto(url);await p.waitForSelector('main .task, main h1');
  await closeSheets(p);
  return {p,ctx,errors};
}
const closeSheets=p=>p.evaluate(()=>{for(const d of document.querySelectorAll('dialog[open]'))d.close();});
const go=async(p,page)=>{await p.evaluate(k=>action('page:'+k),page);await p.waitForTimeout(250);await closeSheets(p);};

test('Elke pagina laadt zonder fouten en zonder horizontaal schuiven',{skip},async t=>{
  const {url}=await start(t),b=await browser(t);if(!b)return;
  for(const [name,opt] of [['telefoon',phone],['pc',pc]])for(const theme of ['dark','light']){
    const {p,ctx,errors}=await open(b,url,opt,theme);
    for(const page of pages){
      await go(p,page);
      const s=await p.evaluate(()=>({wide:document.documentElement.scrollWidth-innerWidth,main:document.querySelector('main')?.textContent.trim().length??0}));
      assert.ok(s.wide<=1,`${name} ${theme} ${page}: ${s.wide}px te breed`);
      assert.ok(s.main>40,`${name} ${theme} ${page}: pagina is leeg`);
    }
    assert.deepEqual(errors,[],`${name} ${theme}: fouten in de console`);
    await ctx.close();
  }
});

test('Afvinken geeft meteen een vinkje en een beloning',{skip},async t=>{
  const {url}=await start(t),b=await browser(t);if(!b)return;
  const {p,errors}=await open(b,url,phone);
  const tick=p.locator('.task .tick[aria-pressed="false"]').first(),act=await tick.getAttribute('data-act');
  await tick.click();
  await p.waitForFunction(a=>document.querySelector(`.tick[data-act="${a}"]`)?.getAttribute('aria-pressed')==='true',act);
  await p.waitForFunction(()=>/XP|Level/.test(document.querySelector('#toast')?.textContent??''));
  assert.deepEqual(errors,[]);
});

test('De zijbalk klapt in en uit en onthoudt dat',{skip},async t=>{
  const {url}=await start(t),b=await browser(t);if(!b)return;
  const {p,errors}=await open(b,url,pc);
  await go(p,'planner');
  const wide=()=>p.evaluate(()=>document.querySelector('main').getBoundingClientRect().width);
  const before=await wide();
  await p.click('aside [data-act="side-toggle"]');await p.waitForTimeout(400);
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.side),'closed');
  assert.ok(await wide()>before+150,'de agenda krijgt de vrijgekomen ruimte');
  await p.reload();await p.waitForSelector('main');
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.side),'closed','na herladen nog dicht');
  await p.click('main .sideOpen');await p.waitForTimeout(400);
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.side),'open');
  assert.deepEqual(errors,[]);
});

test('Een jaaridee vastpinnen maakt er een jaardoel van',{skip},async t=>{
  const {url}=await start(t),b=await browser(t);if(!b)return;
  const {p,errors}=await open(b,url,phone);
  await go(p,'season');
  const goals=()=>p.locator('main .goal').count();
  const before=await goals();
  await p.click('[data-act="season-ideas"]');
  const pin=p.locator('dialog[open] [data-act^="idea-pin:"]:not(:disabled)').first();
  const label=(await pin.evaluate(b=>b.closest('.idea').querySelector('b').textContent)).trim();
  await pin.click();
  await p.waitForFunction(l=>document.querySelector('#toast')?.textContent.includes(l),label);
  await closeSheets(p);await p.waitForTimeout(300);
  assert.equal(await goals(),before+1);
  assert.ok((await p.textContent('main')).includes(label));
  assert.deepEqual(errors,[]);
});

test('Zonder verbinding opent Atlas je laatste stand en bewaart afvinken',{skip},async t=>{
  const line=await start(t),b=await browser(t);if(!b)return;
  const {p}=await open(b,line.url,phone);
  if(!await p.evaluate(()=>!!navigator.serviceWorker.controller)){await p.reload();await p.waitForSelector('main');}
  await p.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:15000});
  await line.down();
  await p.reload();await p.waitForSelector('.task .tick',{timeout:20000});
  assert.match(await p.textContent('.notice'),/Offline/);
  const tick=p.locator('.task .tick[aria-pressed="false"]').first(),act=await tick.getAttribute('data-act');
  await tick.click();
  await p.waitForFunction(()=>/wacht/.test(document.querySelector('.notice')?.textContent));
  await p.reload();await p.waitForSelector('.task .tick');
  assert.equal(await p.getAttribute(`.tick[data-act="${act}"]`,'aria-pressed'),'true','na herladen nog afgevinkt');
  await line.up();
  await p.evaluate(()=>dispatchEvent(new Event('online')));
  await p.waitForFunction(()=>localStorage['atlas-queue']==='[]',null,{timeout:15000});
  await p.waitForFunction(()=>!/Offline/.test(document.querySelector('.notice')?.textContent??''));
  assert.equal(await p.getAttribute(`.tick[data-act="${act}"]`,'aria-pressed'),'true','de server heeft het afvinken ontvangen');
});

test('WebKit (iPhone en iPad) wisselt van scherm zonder te crashen',{skip},async t=>{
  const {url}=await start(t),b=await browser(t,'webkit');if(!b)return;
  for(let i=0;i<4;i++){
    const ctx=await b.newContext({viewport:{width:1024,height:768},deviceScaleFactor:2}),p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>localStorage.setItem('atlas-focus','[]'));
    await p.goto(url);await p.waitForSelector('main');await p.waitForTimeout(1500);
    await closeSheets(p);
    for(const page of ['planner','season','home','week'])await go(p,page);
    await p.waitForTimeout(800);
    assert.equal(await p.evaluate(()=>1),1,'de pagina leeft nog');
    assert.deepEqual(errors,[]);
    await ctx.close();
  }
});
