import {randomBytes,createHash} from 'node:crypto';
import {save} from './collect/settings.js';
import {pathToFileURL} from 'node:url';
export function issueCode(){
  const code=randomBytes(10).toString('hex');
  save('pair',{hash:createHash('sha256').update(code).digest('hex'),until:Date.now()+600000});
  console.log('Eenmalige Atlas-code (10 minuten geldig):',code);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)issueCode();
