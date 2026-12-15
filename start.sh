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
  mkdir "$work/web" "$work/collect" "$work/.vscode"
  while read -r hash file; do
    curl -fsSL --retry 2 --max-time 45 "$src/$file" -o "$work/$file"
    actual=$(sha256sum "$work/$file")
    [ "${actual%% *}" = "$hash" ] || fail "Controle mislukt voor $file"
  done <<'FILES'
b8caa0733913218df3167e6c72cd3411b1cd03bd0adde92c1b9008a4aa7132fc  client.js
de96ad15a661abdbcef937c4d471228fa40161e7a863f7f8d83d38ef38e94d1b  collection.test.js
901180742cc835a151d146c4a93615038d74762dd8ad822cfa2e9e7f6e88728a  dashboard.js
0b19324ea8f60de3f801055d5b28ecdf116218d43742ce81b70c7d1e70fd6d18  dashboard.test.js
c7412eb38bd2a66477d242f53e4693dde628b06b1a31965eccd07f218e3f05fc  pair.js
83b155e5be4a8331b322b225eb81c950a82d6eb6e948923b23a193ebc7822a52  server.js
c4f9e966f39fb0ffc47a8a6862de87dc2ce400c58f69eb58005235f4bd98c1ba  setup.js
b87369f0fd5963032e8d3f2a5f4396f1783e653eb5ad62215004a2acc0c7dcc5  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
35d62f2fc24ed1f83b111fb003ff66ec8f4490fbc4989234fe898049d578999a  collect/providers.js
175505b4e79904f460311634301cb9821782a212712a9a04d340ce9bcbe25a76  collect/settings.js
d9a0b9a91957ac4244a9a80b64c0ebf771ececf24fe396eedfdd542e164a36f7  collect/storage.js
a98867d2de13f415831a793ea084042df40b70e0d347c99f754f69c30d3809bb  collect/sync.js
dc3af103f7aeb705898f335aea59c111a48045930d1a7d1dda03cd5789a8dad8  web/app.js
aa4dfb5808877203c820d19adf9c22b5e7c1ac6db00f5c8941571d0ee29df23a  web/art.js
3cc2652adb80862e422e063a090511b2bd64511fddb9de82898df6f8fd728746  web/index.html
d12b631a40c18fdf4069fe9bb9e7ddca711b97345739a5809a373bc3b48d05e9  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
2dc50a0c961801684521ad03354adbd376d7eee6dd8d3e09022e79a5364a7ad4  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
4734833c9e353a0a43c0d12b665ee55523dadd77bbfbbb7dc55f00a7650a77c1  .vscode/launch.json
a073482a5ceaa975593f7edb61c04bc59254da96a7e90c977a69c456235943cd  SOURCES.md
f2e5cc512cf55e233628d75fa88a1b672216fd54cb368695baf77b6a43d66465  README.md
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
