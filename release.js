// Eén vaste manier van uitbrengen: node release.js 0.6.0 "Wat er nieuw is"
// Werkt versie en controlegetallen bij, test alles en maakt twee commits. Pushen doe je zelf.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024});
const lf=data=>data.includes(0)?data:Buffer.from(data.toString('utf8').replaceAll('\r\n','\n'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const text=name=>readFileSync(name,'utf8').replaceAll('\r\n','\n');
const onlyHere=new Set(['release.js','zima.js','zima.test.js']);
const number=v=>v.split('.').reduce((sum,n)=>sum*1000+Number(n),0);

// Elk bestand dat de server gebruikt moet in beide installatiescripts staan, met het juiste controlegetal.
export function manifest(script,files){
  const listed=new Set();
  const body=script.replace(/^[0-9a-f]{64}  (\S+)$/gm,(_,name)=>{listed.add(name);return hash(lf(readFileSync(name)))+'  '+name;});
  const missing=files.filter(f=>!listed.has(f));
  return body.replace('\nFILES\n','\n'+missing.map(f=>hash(lf(readFileSync(f)))+'  '+f+'\n').join('')+'FILES\n');
}
export const runtime=()=>git('ls-files','-co','--exclude-standard').toString().split('\n')
  .filter(f=>/^(?:web\/|collect\/|[^/]+\.js$)/.test(f)&&!onlyHere.has(f));

function swap(file,from,to){
  const body=text(file);
  if(body.split(from).length!==2)throw Error('Verwacht precies één keer "'+from+'" in '+file);
  writeFileSync(file,body.replace(from,()=>to));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [next,message]=process.argv.slice(2);
  const now=JSON.parse(text('package.json')).version;
  const live=text('zima.js').match(/const version='([^']+)'/)[1];
  if(!/^\d+\.\d+\.\d+$/.test(next||'')||!message||number(next)<=number(live))throw Error('Gebruik: node release.js <hoger dan '+live+'> "bericht"');
  if(now!==next){
    swap('package.json','"version":"'+now+'"','"version":"'+next+'"');
    swap('README.md','# Atlas Seasons · '+now+'\n','# Atlas Seasons · '+next+'\n');
  }
  for(const script of ['update.sh','start.sh'])writeFileSync(script,manifest(text(script),runtime()));
  for(const file of runtime().filter(f=>f.endsWith('.js')))execFileSync(process.execPath,['--check',file]);
  execFileSync(process.execPath,['--test'],{stdio:['ignore','ignore','inherit']});
  git('add','-A');git('commit','-q','-m','Atlas Seasons '+next+': '+message);
  // De starter op de laptop verwijst naar precies deze commit.
  const pinned=text('zima.js');
  const older=pinned.match(/const older='([^']+)'/)[1];
  writeFileSync('zima.js',pinned
    .replace(/const revision='[^']+'/,"const revision='"+git('rev-parse','HEAD').toString().trim()+"'")
    .replace(/const digest='[^']+'/,"const digest='"+hash(git('show','HEAD:update.sh'))+"'")
    .replace(/const version='[^']+'/,"const version='"+next+"'")
    .replace(/const older='[^']+'/,"const older='"+older+'|'+live+"'"));
  execFileSync(process.execPath,['--test','zima.test.js'],{stdio:['ignore','ignore','inherit']});
  git('commit','-qam','Laat de ZimaOS-starter naar '+next+' wijzen');
  console.log('Klaar: '+next+'. Controleer en push met: git push origin HEAD:main');
}
