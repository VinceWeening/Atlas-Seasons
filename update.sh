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
mkdir "$work/collect" "$work/.vscode"
echo "Broncode ophalen en controleren..."
while read -r hash file; do
  curl -fsSL --retry 2 --max-time 40 "$url/$file" -o "$work/$file"
  actual=$(sha256sum "$work/$file")
  [ "${actual%% *}" = "$hash" ] || fail "Versieconflict in $file"
done <<'FILES'
66d04deb9a2a2f00d9994cb8217f64842edea763112091e18814b4bc709232c9  client.js
de96ad15a661abdbcef937c4d471228fa40161e7a863f7f8d83d38ef38e94d1b  collection.test.js
c60e6e48b0b53fb341dada92a92313f805b2715f9e483c88b5ea15244867fc2c  server.js
c4f9e966f39fb0ffc47a8a6862de87dc2ce400c58f69eb58005235f4bd98c1ba  setup.js
d849236cd70038e3f6ca271d6c4c3d0a8467fba565ee221d186229b3a25a7504  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
35d62f2fc24ed1f83b111fb003ff66ec8f4490fbc4989234fe898049d578999a  collect/providers.js
175505b4e79904f460311634301cb9821782a212712a9a04d340ce9bcbe25a76  collect/settings.js
d9a0b9a91957ac4244a9a80b64c0ebf771ececf24fe396eedfdd542e164a36f7  collect/storage.js
a98867d2de13f415831a793ea084042df40b70e0d347c99f754f69c30d3809bb  collect/sync.js
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
139e3b05b84d1c1bc4179ba645608c5a42545adce582eb50901c141a2a001e08  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
4734833c9e353a0a43c0d12b665ee55523dadd77bbfbbb7dc55f00a7650a77c1  .vscode/launch.json
a073482a5ceaa975593f7edb61c04bc59254da96a7e90c977a69c456235943cd  SOURCES.md
6adde3aa05cc684c0a805f04a20c7529e3b2b104d4549e2f93827ac5434ff033  README.md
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
    echo "OK - Atlas Seasons 0.3.1 actief. Vorige map: $backup"
    echo "Controle: sudo docker exec atlas-seasons node client.js diagnose"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
