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
60d9a2d1b5702a5cfb3d72c27e5cfb0c019dd4dc9fcd0de8c4b6a7b668387411  client.js
4f6aa3ca69732f4b19c982983355d200a9b4071b0545f73130cc64b2b6532b58  collection.test.js
a1527bcb1ebbbe68fe403ab11febb1cd123ac005b7c469c584ccbcce0e37af45  server.js
09830803242fd5f101274a030ab5f4ff8648c77053636a960bb49808b8b7f509  setup.js
937534ec71012d1ff572e2d2c637cbb09239a7115cbbd266ac04b41c18f8e937  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
411156bb8b2cf2117d4d3945f785d8f60ddd764ad8a72b9db140d28a6b479649  collect/providers.js
175505b4e79904f460311634301cb9821782a212712a9a04d340ce9bcbe25a76  collect/settings.js
d9a0b9a91957ac4244a9a80b64c0ebf771ececf24fe396eedfdd542e164a36f7  collect/storage.js
63a51e0111a43c3293d38ea6d5a434db4504344c7031b502d82e84e3e2b523ce  collect/sync.js
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
35c72b88cb61fdd32d9f5af750b1ac1e34e17d9023b98903b9329866b471c2ad  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
4734833c9e353a0a43c0d12b665ee55523dadd77bbfbbb7dc55f00a7650a77c1  .vscode/launch.json
044b80568672a5c71b6f5723160a343c4fe60c0ee3d7d53b2abaac64e281c4e3  SOURCES.md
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
    echo "OK - Atlas Seasons 0.3 actief. Vorige map: $backup"
    echo "Bron instellen: sudo docker exec -it atlas-seasons node setup.js hevy"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
