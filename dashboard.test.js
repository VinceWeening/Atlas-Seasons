import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';

test('Browser pair, redaction, OAuth, overrides, sensor protection and logout',async t=>{
  const dir=mkdtempSync(tmpdir()+'/atlas-ui-');
  process.env.DATA_DIR=dir;
  const {open,config}=await import('./store.js');
  const {api}=await import('./server.js');
  const {save,read}=await import('./collect/settings.js');
  const db=open(':memory:',()=>config('routines.json'));
  const {collector}=await import('./collect/sync.js');
  const {settings}=await import('./collect/settings.js');
  const sync=collector(db.storage,settings,{hevy:async c=>{
    if(c.hevy.key!=='sensitive')throw Error('HTTP 401');
    return {'2026-01-01':{workouts:1}};
  }});
  const server=api(db,'unit-key',sync);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.close();db.close();rmSync(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+server.address().port;
  let id='';
  const call=(path,b)=>fetch(base+path,{method:b?'POST':'GET',headers:{authorization:'Bearer '+id,'content-type':'application/json'},body:JSON.stringify(b)});
  for(const path of ['/','/app.js','/style.css','/art.js'])assert.equal((await call(path)).status,200);
  // De pagina verwijst naar vaste versies. Die blijven een jaar geldig en gaan gecomprimeerd over de lijn.
  const page=await (await fetch(base+'/')).text(),v=page.match(/\/app\.js\?v=(\w+)/)?.[1];
  assert.ok(v,'index.html verwijst naar app.js met versiecode');
  const js=await fetch(base+'/app.js?v='+v,{headers:{'accept-encoding':'gzip'}});
  assert.match(js.headers.get('cache-control'),/immutable/);assert.equal(js.headers.get('content-encoding'),'gzip');
  assert.ok((await js.text()).includes('function api('),'gecomprimeerd bestand pakt goed uit');
  assert.match((await fetch(base+'/app.js?v=oud')).headers.get('cache-control'),/no-cache/);
  assert.equal((await fetch(base+'/app.js',{headers:{'if-none-match':js.headers.get('etag')}})).status,304);
  assert.match((await fetch(base+'/')).headers.get('cache-control'),/no-cache/);
  assert.equal((await call('/ui/settings')).status,401);
  assert.equal((await call('/data/token')).status,401);
  const code='test-code';
  const hash=createHash('sha256').update(code).digest('hex');
  save('pair',{hash,until:Date.now()-1});
  assert.equal((await call('/ui/pair',{code})).status,401);
  save('pair',{hash,until:Date.now()+60000});
  id=(await (await call('/ui/pair',{code})).json()).id;
  assert.ok(id);
  assert.equal((await call('/ui/pair',{code})).status,401);
  const source=(name,values)=>call('/ui/source',{name,values});
  assert.equal((await source('home',{enabled:true,token:'sensitive',url:'http://local'})).status,200);
  assert.equal((await source('home',{token:'',url:'https://elsewhere'})).status,400);
  assert.equal((await source('home',{token:'',enabled:false})).status,200);
  assert.equal(read('sources').home.token,'sensitive');
  assert.equal((await source('hevy',{key:'sensitive',enabled:true})).status,200);
  const verify=async()=> (await (await call('/ui/test',{name:'hevy'})).json()).sources.hevy;
  assert.equal((await verify()).rows,1);
  await source('hevy',{key:'wrong'});
  assert.equal((await verify()).error,'HTTP 401');
  await source('hevy',{key:'sensitive'});
  assert.equal((await verify()).failures,0);
  assert.equal((await call('/ui/settings')).status,200);
  assert.ok(!(await (await call('/ui/settings')).text()).includes('sensitive'));
  assert.equal((await call('/ui/source',{name:'spotify',values:{enabled:true,clientId:'example'},connect:true})).status,200);
  assert.equal((await call('/ui/callback',{url:'http://127.0.0.1:53682/callback?state=bad&code=x'})).status,400);
  assert.equal(read('sources').spotify.enabled,false);
  assert.equal((await call('/v1/context',{steps:2345})).status,200);
  const report=await (await call('/ui/overview')).json();
  assert.equal(report.daily.overrides.steps,2345);
  assert.equal(report.days.length,7);
  assert.equal(report.days.find(x=>x.date===report.now).steps,2345);
  assert.equal((await call('/ui/logout',{})).status,200);
  assert.equal((await call('/ui/settings')).status,401);
  assert.equal((await call('/v1/day')).status,401);
});

test('Tailscale opens only for the configured owner and stays off by default',async t=>{
  const dir=process.env.DATA_DIR??=mkdtempSync(tmpdir()+'/atlas-tail-');
  const {open,config}=await import('./store.js');
  const {api}=await import('./server.js');
  const {save}=await import('./collect/settings.js');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  async function start(mode){
    const db=open(':memory:',()=>config('routines.json'));
    const server=api(db,'unit-key',undefined,mode);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>{server.close();db.close();});
    const base='http://127.0.0.1:'+server.address().port;
    return (path,headers={},body)=>fetch(base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...headers},body});
  }
  const owner={'tailscale-user-login':'owner@example.com'};
  const call=await start('zima');
  save('access',{});
  assert.equal((await call('/ui/tailscale',owner,'{}')).status,401);
  assert.equal((await call('/ui/tailscale',{'tailscale-user-login':'undefined'},'{}')).status,401);
  save('access',{owner:'owner@example.com'});
  for(const headers of [{},{'tailscale-user-login':'other@example.com'},{'tailscale-user-login':'owner@example.com, other@example.com'}])
    assert.equal((await call('/ui/tailscale',headers,'{}')).status,401);
  assert.equal((await call('/ui/tailscale',{...owner,'content-type':'text/plain'},'{}')).status,415);
  assert.equal((await call('/ui/settings',owner)).status,401);
  const {id}=await (await call('/ui/tailscale',owner,'{}')).json();
  assert.equal((await call('/ui/settings',{authorization:'Bearer '+id})).status,200);
  assert.equal((await (await start('local'))('/ui/tailscale',owner,'{}')).status,401);
  const icon=await call('/apple-touch-icon.png');
  assert.equal(icon.headers.get('content-type'),'image/png');
  assert.deepEqual([...new Uint8Array(await icon.arrayBuffer())].slice(0,4),[137,80,78,71]);
});

test('Demo uses disposable data and blocks credentials, sync and pairing',async t=>{
  const {preview}=await import('./demo.js');
  const demo=preview();
  await new Promise(resolve=>demo.listen(0,'127.0.0.1',resolve));
  t.after(()=>demo.close());
  const base='http://127.0.0.1:'+demo.address().port;
  const call=(path,body)=>fetch(base+path,{method:body?'POST':'GET',headers:{authorization:'Bearer demo','content-type':'application/json'},body:JSON.stringify(body)});
  assert.match(await (await call('/')).text(),/data-mode="demo"/);
  for(const path of ['/ui/settings','/ui/sensors'])assert.equal((await call(path)).status,403);
  for(const path of ['/ui/pair','/ui/source','/ui/test','/ui/callback','/v1/sync'])assert.equal((await call(path,{})).status,403);
  const report=async()=> (await call('/ui/overview')).json();
  assert.equal((await report()).daily.context.steps,6840);
  assert.equal((await call('/v1/context',{steps:0})).status,200);
  assert.equal((await report()).daily.context.steps,0);
});
