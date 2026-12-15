import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {sshArgs,version} from './zima.js';

test('SSH binds the dashboard to loopback and rejects option injection',()=>{
  const args=sshArgs();
  assert.equal(args.at(-2),'Vince@ZimaOS');
  assert.equal(args.at(-3),'127.0.0.1:8794:127.0.0.1:8791');
  assert.equal(sshArgs('Vince@192.0.2.1').at(-2),'Vince@192.0.2.1');
  for(const s of ['-oX','x;ls','https://server','a b'])assert.throws(()=>sshArgs(s));
});

test('Simulated SSH host upgrades once, checks integrity and pairs only after validation',{skip:process.platform==='win32'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'atlas-shell-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const stub=(name,body)=>writeFileSync(join(dir,name),'#!/bin/sh\n'+body,{mode:0o700});
  stub('sudo',`case "$*" in
    -v) exit 0;;
    *package.json*) echo "$VERSION";;
    *sources*) echo '{"configError": false}';;
    *pair.js*) echo PAIR;;
    "sh "*) echo UPGRADE;;
    *) exit 1;;
  esac`);
  stub('curl',`case "$*" in
    *githubusercontent*) if [ "$BAD" = yes ]; then echo bad > "$8"; else cp update.sh "$8"; fi;;
    *) echo 'data-mode="zima"';;
  esac`);
  const run=(VERSION,BAD='no')=>spawnSync('sh',['-c',sshArgs().at(-1)],{encoding:'utf8',input:'q\n',env:{...process.env,PATH:dir+':'+process.env.PATH,VERSION,BAD}});
  const old=run('0.3.0');
  assert.equal(old.status,0,old.stderr);
  assert.match(old.stdout,/UPGRADE[\s\S]*PAIR/);
  assert.match(run('0.4.1').stdout,/UPGRADE/);
  assert.match(run('0.5.0').stdout,/UPGRADE/);
  assert.match(run('0.5.1').stdout,/UPGRADE/);
  assert.match(run('0.5.2').stdout,/UPGRADE/);
  assert.match(run('0.5.3').stdout,version==='0.5.3'?/PAIR/:/UPGRADE/);
  const current=run(version);
  assert.equal(current.status,0);
  assert.doesNotMatch(current.stdout,/UPGRADE/);
  assert.match(current.stdout,/PAIR/);
  const bad=run('0.3.1','yes');
  assert.notEqual(bad.status,0);
  assert.doesNotMatch(bad.stdout,/UPGRADE|PAIR/);
});
