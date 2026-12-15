import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const revision='f34f44af0714ebc4182c6fabd039d5abdca8c954';
const digest='e1bd29e7008c525d59309d05a93be0c3ef8be21b3ac428a26cb5e97a67880fa2';

// Run on the host. Only upgrade known older releases.
// Never send secrets to GitHub or copy the server database to the laptop.
export const remote=`
set -eu
sudo -v
atlas() { sudo docker exec -w /seasons/app atlas-seasons node "$@"; }
version=$(atlas -p 'require("./package.json").version')
echo "Atlas Seasons op ZimaOS: $version"
case "$version" in
  0.3.0|0.3.1|0.4.0|0.4.1|0.5.0|0.5.1|0.5.2)
    echo 'Eenmalige update naar 0.5.3 met behoud van data en back-up.'
    umask 077
    tmp=$(mktemp -d /tmp/atlas-online.XXXXXX)
    trap 'rm -f "$tmp/update.sh"; rmdir "$tmp"' EXIT
    curl -fsSL --retry 2 --max-time 45 'https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/${revision}/update.sh' -o "$tmp/update.sh"
    actual=$(sha256sum "$tmp/update.sh")
    [ "\${actual%% *}" = '${digest}' ] || { echo 'Controle updatebestand mislukt'; exit 1; }
    sudo sh "$tmp/update.sh" '${revision}'
    ;;
  *) echo 'Geen automatische update voor deze versie.' ;;
esac
atlas client.js sources | grep -q '"configError": false' || { echo 'Controle van de broninstellingen mislukt.'; exit 1; }
curl -fsS --max-time 8 http://127.0.0.1:8791/ | grep -q 'data-mode="zima"' || { echo 'Geen ondersteund ZimaOS-dashboard gevonden.'; exit 1; }
atlas client.js check || true
echo 'Open op je laptop http://127.0.0.1:8794 en kies Koppelingen.'
while :; do
  atlas pair.js
  echo 'Houd dit venster open. Enter voor een nieuwe code, q en Enter om af te sluiten.'
  read -r answer || break
  [ "$answer" != q ] || break
done
`;

export function sshArgs(target='Vince@ZimaOS'){
  if(!/^(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(target))
    throw Error('Gebruik gebruiker@host of gebruiker@IPv4, zonder http of poort.');
  return ['-t','-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=12',
    '-o','ServerAliveInterval=30','-L','127.0.0.1:8794:127.0.0.1:8791',target,
    "sh -c '"+remote.replaceAll("'","'\\''")+"'"];
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const args=sshArgs(process.argv[2]);
    console.log('Atlas Online via SSH. Oudere versies 0.3.0, 0.3.1, 0.4.0, 0.4.1, 0.5.0, 0.5.1 en 0.5.2 worden bijgewerkt.');
    const ssh=spawn('ssh',args,{stdio:'inherit'});
    ssh.on('error',()=>{console.error('Controleer of OpenSSH Client op deze pc is geïnstalleerd.');process.exitCode=1;});
    ssh.on('exit',code=>{
      if(code){console.error('Controleer de SSH-verbinding. Gebruik zo nodig node zima.js Vince@JOUW-SERVER-IP');process.exitCode=code;}
    });
  }catch(e){console.error(e.message);process.exitCode=1;}
}
