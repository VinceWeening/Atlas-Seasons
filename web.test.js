import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
import {files} from './dashboard.js';

// De schermbestanden zijn gewone scripts die één globale naamruimte delen.
// Een naam die twee keer bestaat, breekt de hele app, of laat stilletjes de ene functie de andere vervangen.
const read=f=>readFileSync(new URL('./web/'+f,import.meta.url),'utf8');
const html=read('index.html');
const scripts=[...html.matchAll(/<script(?: defer)? src="\/([\w.-]+\.js)"/g)].map(m=>m[1]);

test('index.html, de bestandenlijst van de server en de map web/ kloppen met elkaar',()=>{
  const served=new Set(files.values());
  for(const f of scripts)assert.ok(served.has(f),f+' staat in index.html maar de server levert het niet');
  const loose=readdirSync(new URL('./web/',import.meta.url)).filter(f=>f.endsWith('.js')&&!scripts.includes(f)&&f!=='meldingen.js');
  assert.deepEqual(loose,[],'Bestanden in web/ die index.html niet laadt');
  for(const f of served)assert.ok(readdirSync(new URL('./web/',import.meta.url)).includes(f),'De server noemt '+f+', maar dat bestand bestaat niet');
});

test('Geen dubbele globale namen tussen de schermbestanden',()=>{
  // Functies mogen in een script dubbel staan zonder fout. Die zoeken we daarom zelf.
  const owner=new Map(),twice=[];
  for(const f of scripts)for(const m of read(f).matchAll(/^(?:async )?function\*? ?([\w$]+)/gm)){
    if(owner.has(m[1]))twice.push(m[1]+' in '+owner.get(m[1])+' en '+f);else owner.set(m[1],f);
  }
  assert.deepEqual(twice,[],'Dubbele functies');
  // const, let en class: V8 meldt zelf welke naam botst, net als de browser bij het laden.
  const seen=[];
  for(const f of scripts){
    seen.push(f);
    try{new vm.Script(seen.map(read).join('\n;\n'),{filename:seen.join('+')});}
    catch(e){assert.fail(f+': '+e.message+' (botst met een eerder geladen bestand)');}
  }
});

test('Elk schermbestand is op zichzelf geldige JavaScript',()=>{
  for(const f of [...scripts,'meldingen.js'])assert.doesNotThrow(()=>new vm.Script(read(f),{filename:f}),f);
});
