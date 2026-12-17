import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';

// Deze vier regels worden door release.js bijgewerkt.
const version='0.18.1';
const older='0.3.0|0.3.1|0.4.0|0.4.1|0.5.0|0.5.1|0.5.2|0.5.3|0.5.4|0.6.0|0.7.0|0.8.0|0.8.1|0.9.0|0.10.0|0.11.0|0.12.0|0.13.0|0.13.1|0.14.0|0.15.0|0.16.0|0.16.1|0.17.0|0.18.0';
const revision='679f198bab655ae9235ffe0919fc4f5cdd402d2c';
const digest='aaf8b23785faabbb4ba991d1ac712df2a3b7ad8720c7651225519f5889944e7f';

// Run on the host. Only upgrade known older releases.
// Never send secrets to GitHub or copy the server database to the laptop.
export {version};
export const remote=`
set -eu
sudo -v
atlas() { sudo docker exec -w /seasons/app atlas-seasons node "$@"; }
version=$(atlas -p 'require("./package.json").version')
echo "Atlas Seasons op ZimaOS: $version"
case "$version" in
  ${older})
    echo 'Update naar ${version} met behoud van data en back-up.'
    umask 077
    tmp=$(mktemp -d /tmp/atlas-online.XXXXXX)
    trap 'rm -f "$tmp/update.sh"; rmdir "$tmp"' EXIT
    curl -fsSL --retry 2 --max-time 45 'https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/${revision}/update.sh' -o "$tmp/update.sh"
    actual=$(sha256sum "$tmp/update.sh")
    [ "\${actual%% *}" = '${digest}' ] || { echo 'Controle updatebestand mislukt'; exit 1; }
    sudo sh "$tmp/update.sh" '${revision}'
    ;;
  ${version}) echo 'Je hebt de nieuwste versie.' ;;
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
    console.log('Atlas Seasons '+version+' op ZimaOS. Een oudere versie wordt eerst bijgewerkt.');
    const ssh=spawn('ssh',args,{stdio:'inherit'});
    ssh.on('error',()=>{console.error('Controleer of OpenSSH Client op deze pc is geïnstalleerd.');process.exitCode=1;});
    ssh.on('exit',code=>{
      if(code){console.error('Controleer de SSH-verbinding. Gebruik zo nodig node zima.js Vince@JOUW-SERVER-IP');process.exitCode=code;}
    });
  }catch(e){console.error(e.message);process.exitCode=1;}
}
