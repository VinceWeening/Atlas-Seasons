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
de96ad15a661abdbcef937c4d471228fa40161e7a863f7f8d83d38ef38e94d1b  collection.test.js
24e3026f6539a6f275002855b8d1897e7badb6108c9e4a7f108c4b69d4f0ca6a  dashboard.js
a1a39f091326764d59cef940d11d212b51157daf85b59e79ee1b3a0fae45c842  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
4b3786e611c61379aafee6aae8bf51d7b7d5d82ab4f459c09946d4a0bfd801bf  demo.js
3f79f108c8f1caf4ddc72be4a5ec4656e3f5928a78c72105ca22b44b7eb0a659  server.js
c4f9e966f39fb0ffc47a8a6862de87dc2ce400c58f69eb58005235f4bd98c1ba  setup.js
4407ff4ab19d3334ffb108e037773a9d20a534da58c25ce6f913ed04dd1b66ad  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
35d62f2fc24ed1f83b111fb003ff66ec8f4490fbc4989234fe898049d578999a  collect/providers.js
175505b4e79904f460311634301cb9821782a212712a9a04d340ce9bcbe25a76  collect/settings.js
d9a0b9a91957ac4244a9a80b64c0ebf771ececf24fe396eedfdd542e164a36f7  collect/storage.js
a98867d2de13f415831a793ea084042df40b70e0d347c99f754f69c30d3809bb  collect/sync.js
3c9d83e2f426ffdc962728db602f7981005350ba3964080bf444f47126f6d6ac  web/app.js
aa4dfb5808877203c820d19adf9c22b5e7c1ac6db00f5c8941571d0ee29df23a  web/art.js
3cc2652adb80862e422e063a090511b2bd64511fddb9de82898df6f8fd728746  web/index.html
449fdb426493f6c1bc844ccb5788edff7ee5b5d6a8e960d53ca1e0f06d9fcb11  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
bf6136325df9dd1c93dcfa8ffc0a6a4a0684a1fb148621c76d78afb31ce4ca7a  package.json
f5da7476c2aaaa56581551c94598e1e9918872a0c70fadb13d708939057a0444  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
a073482a5ceaa975593f7edb61c04bc59254da96a7e90c977a69c456235943cd  SOURCES.md
cc1176a19eaea5075279c10f3017d16bc22943b7636d3a2b68a5fb555e9a95bb  README.md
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
    echo "OK - Atlas Seasons 0.4.1 actief. Vorige map: $backup"
    echo "Verbindingscode: sudo docker exec atlas-seasons node pair.js"
    exit 0
  fi
  n=$((n+1)); sleep 2
done
fail "API-controle mislukt."
