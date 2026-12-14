#!/bin/sh
# ZimaOS host. No source code in the Docker command line.
set -eu
umask 077
name=atlas-seasons
base=/DATA/AppData/atlas-seasons
release=aca806c4c352b9a186d6efbc97e40932becc0cae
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
  while read -r hash file; do
    curl -fsSL --retry 2 --max-time 45 "$src/$file" -o "$work/$file"
    actual=$(sha256sum "$work/$file")
    [ "${actual%% *}" = "$hash" ] || fail "Controle mislukt voor $file"
  done <<'FILES'
b6104e4ebe5b98e13161ed50e5f941cd37966265cd247fdd0af47ea479cac4da  client.js
3e219b52e29c1212be85153407a28ca56e89ca9d7459f08bd1119485284b4065  server.js
2572775ad42e959329d54a8a4fda15e3a41268c5474c07f7b8a37577a944b9f2  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
5cb07170a17c8f66a42fd882676f590c1b34833b7074ca5511b8a0abfdc48202  package.json
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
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
