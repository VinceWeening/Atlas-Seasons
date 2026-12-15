#!/bin/sh
# ZimaOS host. No source code in the Docker command line.
set -eu
umask 077
name=atlas-seasons
base=/DATA/AppData/atlas-seasons
release=main
src=https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/$release
fail() { echo "$*" >&2; exit 1; }
[ -d /DATA/AppData ] || fail "Gebruik de ZimaOS-hostterminal."
[ ! -L "$base" ] && [ ! -L "$base/app" ] || fail "Onverwachte mapkoppeling."
docker info >/dev/null
healthy() {
  curl -fsS --max-time 3 http://127.0.0.1:8791/health 2>/dev/null | grep -q atlas-seasons &&
  docker exec -w /seasons/app "$name" node client.js day >/dev/null 2>&1 &&
  docker exec -w /seasons/app "$name" node client.js wrapped >/dev/null 2>&1
}
ok() { echo "OK - Atlas Seasons draait. Health, dagadvies en Wrapped werken."; exit 0; }
old=''
if docker container inspect "$name" >/dev/null 2>&1; then
  mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/seasons"}}{{.Source}}{{end}}{{end}}' "$name")
  [ "$mount" = "$base" ] || fail "Afwijkende opslag, geen wijziging."
  healthy && ok
  old=$(docker inspect -f '{{.Id}}' "$name")
  [ "$(docker inspect -f '{{.Config.Image}}' "$old")" = node:24-alpine ] || fail "Afwijkend image."
  docker inspect -f '{{json .Config.Cmd}}' "$old" | grep -q 'APP_UID' ||
    fail "Geen oude inline-startopdracht. Bekijk sudo docker logs --tail 10 atlas-seasons."
fi
mkdir -p -m 755 "$base"
if [ ! -e "$base/app" ]; then
  work=$(mktemp -d "$base/.install.XXXXXX")
  trap 'rm -rf "$work"' EXIT
  echo "Backend downloaden en controleren..."
  mkdir "$work/collect" "$work/.vscode"
  while read -r hash file; do
    curl -fsSL --retry 2 --max-time 45 "$src/$file" -o "$work/$file"
    actual=$(sha256sum "$work/$file")
    [ "${actual%% *}" = "$hash" ] || fail "Controle mislukt voor $file"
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
  docker image inspect node:24-alpine >/dev/null 2>&1 || docker pull node:24-alpine
  chown -R 1000:1000 "$work"
  docker run --rm --user 1000:1000 -v "$work:/check:ro" -w /check node:24-alpine node --test
  mv -T "$work" "$base/app"
  trap - EXIT
else
  for file in server.js client.js store.js package.json routines.json; do
    [ -f "$base/app/$file" ] || fail "Onvolledige appmap. Niets overschreven."
  done
fi
[ "${1:-}" != --prepare ] || { echo "Bestanden klaar. Importeer nu de nieuwe docker-compose.yml."; exit 0; }
stamp=$(date +%s)
backup=$name-before-$stamp
if [ -n "$old" ]; then
  docker stop "$old" >/dev/null
  docker rename "$old" "$backup" || { docker start "$old" || true; exit 1; }
  echo "Oude container bewaard als $backup."
fi
if new=$(docker run -d --name "$name" --label "atlas.install=$stamp" --restart unless-stopped \
  --user 1000:1000 -w /seasons/app -v "$base:/seasons" \
  -e HOST=0.0.0.0 -e TZ=Europe/Amsterdam -p 127.0.0.1:8791:8791 \
  --health-cmd='wget -qO- http://127.0.0.1:8791/health' --health-interval=60s \
  node:24-alpine node server.js); then
  i=0
  while [ "$i" -lt 15 ]; do
    healthy && ok
    i=$((i+1))
    sleep 2
  done
  docker logs --tail 12 "$new" 2>&1 | cut -c1-200
fi
# Keep failed candidate and restore old container name, retaining the shared data.
if [ "$(docker inspect -f '{{index .Config.Labels "atlas.install"}}' "$name" 2>/dev/null || true)" = "$stamp" ]; then
  docker stop "$name" >/dev/null || true
  docker rename "$name" "$name-failed-$stamp"
fi
if [ -n "$old" ]; then docker rename "$old" "$name"; fi
fail "Opstarten mislukt. Containers gestopt, opslag behouden."
