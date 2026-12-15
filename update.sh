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
f095f879399d4d3dab989b207773320de57acff5bf2ec471b69e4f7fbf6ecc3b  dashboard.js
a1a39f091326764d59cef940d11d212b51157daf85b59e79ee1b3a0fae45c842  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
4b3786e611c61379aafee6aae8bf51d7b7d5d82ab4f459c09946d4a0bfd801bf  demo.js
415d89245fc468b5c44d437c44988f8e7b543c95de6684b5c958793840c4b540  modules.test.js
f89140533878c38e2278c820c564d3cbc6d9fd8c97cc039a7c99e56bc32cee1b  web/home.js
e85fc1f9f20551d465387e5dd7c1cbea12a862a7052a06e5e68404e0640c6a24  web/agenda.js
db31f66a71b4b505c07b5227147ac076f0f72f8f7dc4e41ee7c091f7528a4ce3  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
653de7eca7cb19a753515814b8bf99ca65d89ad1afc111474143207e53797a6b  collect/agenda.js
63117ae6e9d190be596f5cd26a0772c83767c1ab5c102a2b38d73277384dcb86  collect/home.js
362717a31359008ec56bbd3d5b2fbc5c1352db193f0bbde6e7781917451d1e8d  server.js
fd6bf616bf7a176f5b260b0b4d96445b2efc411695911e2457f695b0ebd02ade  setup.js
c7a51f95c027b516ea6530cb2e3b1642abc9f8465320290099a322e98add52f5  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
c3a0b40f5e69e5397274a572e6bc62be35e7346699d028aa7e02dd6f5f131a0d  collect/providers.js
e4192b2f4a2d7aa9c7dfc55a86536247ad9a8f49f9c848684a82b9309eccf752  collect/settings.js
dd4fa842628502a3437a23a774d2b949c9ef5d1d4389d4a4f6e4429541b06ac9  collect/storage.js
fca9ef11136850077592296142cdfcef1c67ee2fd693a0bed2c5b316608657c8  collect/sync.js
878c4963a86f7ea8647114be3cc9dff4f1208b24c5cde721f8ee3780f8cc8cad  web/app.js
aa4dfb5808877203c820d19adf9c22b5e7c1ac6db00f5c8941571d0ee29df23a  web/art.js
2d463ea7a7b98bb2a979a973d5a4b7ee1c18e360ee230088243800156473841b  web/index.html
427c43ecf1a439657f2a5bfe134d6bda08f3c751ab4d588f5aead53ff55cc412  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
df4e7594bb737fa87f567bbb7347af7b87180b08d8f0c43d123306cf1316faf5  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
63810824e5f138eb0822aa71ad5ed5d504a6139587d037beab86b023a4ccf194  SOURCES.md
8f827bacf7cdeae11d67944a970f916a22d89d179e743d0361f4ae5c77fa1ccb  README.md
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
    echo "OK - Atlas Seasons 0.5.0 actief. Vorige map: $backup"
    echo "Verbindingscode: sudo docker exec atlas-seasons node pair.js"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
