#!/bin/sh
# Update a running Atlas Seasons install. Host shell, not the container.
set -eu
umask 077
base=/DATA/AppData/atlas-seasons
name=atlas-seasons
app=$base/app
rev=${1:-main}
case "$rev" in *[!a-zA-Z0-9]*) exit 2;; esac
url=https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/$rev
fail(){ echo "$*" >&2; exit 1; }
[ -d "$app" ] && [ ! -L "$base" ] && [ ! -L "$app" ] && [ ! -L "$app/data" ] || fail "Onverwachte opslag"
mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/seasons"}}{{.Source}}{{end}}{{end}}' "$name")
[ "$mount" = "$base" ] || fail "Verkeerde container of map"
[ "$(docker inspect -f '{{.State.Running}}' "$name")" = true ] || fail "Start eerst atlas-seasons"
docker exec -w /seasons/app "$name" node client.js day >/dev/null
mkdir "$base/.updating" || fail "Update al bezig. Controleer .updating."
work=$(mktemp -d "$base/.release.XXXXXX")
backup=$base/backup-$(date +%Y%m%d-%H%M%S)
state=download
cleanup(){
  trap - EXIT INT TERM
  if [ "$state" = switched ]; then
    echo "Update afgebroken. Vorige versie herstellen."
    docker stop "$name" >/dev/null 2>&1 || true
    if [ -e "$app" ]; then mv "$app" "$backup-failed"; fi
    mv "$backup" "$app"
    docker start "$name" >/dev/null
  elif [ "$state" = stopped ]; then
    docker start "$name" >/dev/null
  fi
  if [ -d "$work" ]; then rm -rf "$work"; fi
  rmdir "$base/.updating"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
mkdir "$work/web" "$work/collect" "$work/.vscode"
echo "Broncode ophalen en controleren..."
while read -r hash file; do
  curl -fsSL --retry 2 --max-time 40 "$url/$file" -o "$work/$file"
  actual=$(sha256sum "$work/$file")
  [ "${actual%% *}" = "$hash" ] || fail "Versieconflict in $file"
done <<'FILES'
b8caa0733913218df3167e6c72cd3411b1cd03bd0adde92c1b9008a4aa7132fc  client.js
f1703a1297f480aac6fe4f930bda95035cdb5138baf359776434a57539e6fed4  collection.test.js
a172232247061d6072f4c3a6d03a05771ec01d06b119144cc0e2535d91e65b78  dashboard.js
a1a39f091326764d59cef940d11d212b51157daf85b59e79ee1b3a0fae45c842  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
4b3786e611c61379aafee6aae8bf51d7b7d5d82ab4f459c09946d4a0bfd801bf  demo.js
5b193031e88732988504a12a49ad9a7035c6e0dea6263d34a84cee1a218d40e2  modules.test.js
d6fc9d9182941136c191c78f5f0a7b4304d11072dc3a630e8273f2d4ff4e1f41  web/home.js
00bb50262c72ad3dba1602511a03c459a411f14ad0572639545e0471824dd018  web/agenda.js
db31f66a71b4b505c07b5227147ac076f0f72f8f7dc4e41ee7c091f7528a4ce3  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
63f365bf7dbcc8d58b4e35bbedfedc2968538acd378622f456d65c4c05f5fa89  collect/agenda.js
22b6fc925b92251e617e719420cee5b98df094f92f340c597d30c11ad1c1858b  collect/home.js
f622eb652cec3586bdec7c393dcff400a0f3640183925b03e3fca54825d26f7b  server.js
fd6bf616bf7a176f5b260b0b4d96445b2efc411695911e2457f695b0ebd02ade  setup.js
3460bf4d1d912df9e5c74dbec9253f90d64dd045cf5d369a4870293f7075ecf7  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
c3a0b40f5e69e5397274a572e6bc62be35e7346699d028aa7e02dd6f5f131a0d  collect/providers.js
e4192b2f4a2d7aa9c7dfc55a86536247ad9a8f49f9c848684a82b9309eccf752  collect/settings.js
dd4fa842628502a3437a23a774d2b949c9ef5d1d4389d4a4f6e4429541b06ac9  collect/storage.js
fca9ef11136850077592296142cdfcef1c67ee2fd693a0bed2c5b316608657c8  collect/sync.js
b96fb53316e93792a57f66e6c6facaef293c4d965f6369accffcb785c4fcc05f  web/app.js
aa4dfb5808877203c820d19adf9c22b5e7c1ac6db00f5c8941571d0ee29df23a  web/art.js
2d463ea7a7b98bb2a979a973d5a4b7ee1c18e360ee230088243800156473841b  web/index.html
509887e8b43aa90dca7dac35813bdab29c352330ef8d9d5c5bfbbdfcee432994  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
af0588fffe6acccc2d3e78a6096601b65f9c9fd5a06d33b3b50fb4e13a4ddc77  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
63810824e5f138eb0822aa71ad5ed5d504a6139587d037beab86b023a4ccf194  SOURCES.md
03ab6bd3087ddd6c8d7af8a04d44cebc9748eae5bde2986eddb238845c1aee6a  README.md
FILES
chown -R 1000:1000 "$work"
image=$(docker inspect -f '{{.Image}}' "$name")
docker run --rm --user 1000:1000 -w /check -v "$work:/check:ro" "$image" node --test
[ ! -e "$backup" ] || fail "Back-up bestaat al"
echo "Tests geslaagd. Instellingen en data overnemen."
state=stopped
docker stop -t 25 "$name" >/dev/null
cp -a "$app/routines.json" "$work/routines.json"
cp -a "$app/data" "$work/data"
mv "$app" "$backup"
state=switched
mv "$work" "$app"
docker start "$name" >/dev/null
n=0
while [ "$n" -lt 20 ]; do
  if docker exec -w /seasons/app "$name" node client.js sources 2>/dev/null | grep -q '"configError": false' &&
    docker exec -w /seasons/app "$name" node client.js day >/dev/null 2>&1 &&
    docker exec -w /seasons/app "$name" node client.js wrapped >/dev/null 2>&1; then
    state=done
    echo "OK - Atlas Seasons 0.5.1 actief. Vorige map: $backup"
    echo "Verbindingscode: sudo docker exec atlas-seasons node pair.js"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
