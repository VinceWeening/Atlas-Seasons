import {existsSync,mkdirSync,readdirSync,renameSync,rmSync,statSync} from 'node:fs';
import {local} from './base.js';

const pattern=/^seasons-(20\d\d-\d\d-\d\d)\.sqlite$/;
export function backups(dir){
  if(!existsSync(dir+'/backups'))return [];
  return readdirSync(dir+'/backups').filter(f=>pattern.test(f)).sort().reverse()
    .map(f=>({date:f.match(pattern)[1],kb:Math.ceil(statSync(dir+'/backups/'+f).size/1024)}));
}
// Eén kopie per dag: de laatste 14 dagen en daarnaast de eerste van elke maand, maximaal een jaar.
export function daily(dir,copy,today=local()[0]){
  const file=dir+'/backups/seasons-'+today+'.sqlite';
  if(existsSync(file))return false;
  mkdirSync(dir+'/backups',{recursive:true,mode:0o700});
  const part=dir+'/backups/bezig.sqlite';
  rmSync(part,{force:true});
  copy(part);
  renameSync(part,file);
  const all=backups(dir).map(b=>b.date);
  const months=[...new Set(all.map(d=>d.slice(0,7)))].slice(0,12).map(m=>all.findLast(d=>d.startsWith(m)));
  for(const date of all.slice(14))if(!months.includes(date))rmSync(dir+'/backups/seasons-'+date+'.sqlite');
  return true;
}
// restore.js zet een kopie klaar. Bij de volgende start wisselt de server van database.
export function applyRestore(dir,now=new Date()){
  if(!existsSync(dir+'/restore.sqlite'))return null;
  const old='seasons-voor-herstel-'+now.toISOString().slice(0,19).replace(/[^0-9]/g,'')+'.sqlite';
  for(const end of ['','-wal','-shm'])
    if(existsSync(dir+'/seasons.sqlite'+end))renameSync(dir+'/seasons.sqlite'+end,dir+'/'+old+end);
  renameSync(dir+'/restore.sqlite',dir+'/seasons.sqlite');
  return old;
}
