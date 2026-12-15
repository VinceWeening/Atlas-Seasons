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
68de301de97b4eda892892e4fac38685ae053ec8a72c222d68eb0f429195aceb  client.js
f1703a1297f480aac6fe4f930bda95035cdb5138baf359776434a57539e6fed4  collection.test.js
c8b612b8f1fbabb430f38d2ee8af068f7de4cf30035654bbf8e7c252abe71df7  dashboard.js
1a59bfd35df1a7f178d7ddecf59fa12978c27b62700c0d68dff06b0d13e661fd  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
4b3786e611c61379aafee6aae8bf51d7b7d5d82ab4f459c09946d4a0bfd801bf  demo.js
d29f7787a6ed45950319d46750e858f5f386acc7bc46665b42dfed8280c13d91  modules.test.js
0a784ac915b9aebdca5afc38344fa24c4d95e4a75ac4a2446aecc683894afcaa  web/home.js
5ba7038498d1726e189d44ca7099f793d0a4b6ad9885f3edfacaa3715ffb296f  web/agenda.js
dfb1ad65fd08fe92f128d52baeb7cd4a350567cad0e9165439553ed2ef88d365  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
5a35c1981e93c42d392a9ac11e9a53f3df312ccb627e17faad107b9aa8c1f5b5  collect/agenda.js
2f1a762c4cc1472ceaa5f14bb836a01e0d357f5aae5e97474e044e8b4c13a52c  collect/home.js
ff52f6434599f7363a3fcff4dd7414a15f030b9e8501376598239ae073c6403d  server.js
fd6bf616bf7a176f5b260b0b4d96445b2efc411695911e2457f695b0ebd02ade  setup.js
58453ff33d89b0fe90656e13e6a84fad2a23d4c9036614c94b49b346284bde78  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
c3a0b40f5e69e5397274a572e6bc62be35e7346699d028aa7e02dd6f5f131a0d  collect/providers.js
a83f70a738a095069c9ed3f54478e562e509cf6edbb37e06aee1b07f9ff99ef6  collect/settings.js
dd4fa842628502a3437a23a774d2b949c9ef5d1d4389d4a4f6e4429541b06ac9  collect/storage.js
fca9ef11136850077592296142cdfcef1c67ee2fd693a0bed2c5b316608657c8  collect/sync.js
88c11b5a79b7d4d737a4d88d0e7d0ce17542890929279c2c0c60e49b25102c80  web/app.js
aa4dfb5808877203c820d19adf9c22b5e7c1ac6db00f5c8941571d0ee29df23a  web/art.js
6ea0614324405786a105a502684d4095372a41f99bcee78cdec4cd171fedea08  web/apple-touch-icon.png
e2a28e09e58045566d413cce8c3538dc4b5aed16c022c5a632e96cdb3577b79e  web/index.html
9e0745209a17b556b2a661caaae062257c4aaaf50b982de9363ccd42ff2e81b1  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
c7ae3043e4edbbf244909a7409ed98b583b484b3c96c20d2ea5d888a999e3432  package.json
ab6a8994f55d7b8fe76c23bb09d73babd6741877d6755a4a76c23e7b8e6ea4b4  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
63810824e5f138eb0822aa71ad5ed5d504a6139587d037beab86b023a4ccf194  SOURCES.md
abdbdcffe8e54e29df96cfd2a77a48648b4168a43a9d21206e3ff0df307ba63b  README.md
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
    echo "OK - Atlas Seasons $(docker exec -w /seasons/app "$name" node -p 'require("./package.json").version') actief. Vorige map: $backup"
    echo "Verbindingscode: sudo docker exec atlas-seasons node pair.js"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
