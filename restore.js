// Back-ups bekijken:   node restore.js
// Back-up terugzetten: node restore.js 2027-01-15   en daarna Atlas opnieuw starten.
import {copyFileSync,renameSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {backups} from './backup.js';

const dir=process.env.DATA_DIR||'data',date=process.argv[2],list=backups(dir);
if(!date){
  console.log(list.length?list.map(b=>b.date+'  '+b.kb+' KB').join('\n'):'Nog geen back-ups in '+dir+'/backups');
}else if(!list.some(b=>b.date===date)){
  console.error('Geen back-up van '+date+'. Bekijk de lijst met: node restore.js');process.exitCode=1;
}else{
  const part=dir+'/restore-bezig.sqlite';
  copyFileSync(dir+'/backups/seasons-'+date+'.sqlite',part);
  const db=new DatabaseSync(part);
  const state=db.prepare('PRAGMA integrity_check').get().integrity_check;
  const rows=db.prepare('SELECT count(*) AS n FROM log').get().n;
  db.close();
  if(state!=='ok')throw Error('Deze back-up is beschadigd. Er is niets gewijzigd.');
  renameSync(part,dir+'/restore.sqlite');
  console.log('Back-up van '+date+' staat klaar ('+rows+' keuzes). Start Atlas opnieuw om hem te gebruiken.');
  console.log('Je huidige gegevens blijven bewaard als seasons-voor-herstel-….sqlite.');
}
