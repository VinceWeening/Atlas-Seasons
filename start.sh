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
68de301de97b4eda892892e4fac38685ae053ec8a72c222d68eb0f429195aceb  client.js
f1703a1297f480aac6fe4f930bda95035cdb5138baf359776434a57539e6fed4  collection.test.js
30f318deb389a3f2370f10dc618e5fdc56272e3cc59957b729ddba4c98f07413  dashboard.js
1a59bfd35df1a7f178d7ddecf59fa12978c27b62700c0d68dff06b0d13e661fd  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
43e0ee938eac820daa9c582871cdb0df79f44769c87b09d0d122413239c072e1  demo.js
d940094c6afee85c1177641af14e8994754abcbd741097b62335f757e756c70c  modules.test.js
213000c8ec232beec409b8e0f5e6d0b33fd4f27dd20b6e2ca89429a541a4cc57  web/home.js
7575c230166d14b0a86500a767334ce59aa76a4a2b63fb2aacd6f7520f9c7044  web/agenda.js
dfb1ad65fd08fe92f128d52baeb7cd4a350567cad0e9165439553ed2ef88d365  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
b1aed4613a8b4f8cc9dade8b2f7e6da444366a75c3177b384c71ab38fc0cd57c  collect/agenda.js
2f1a762c4cc1472ceaa5f14bb836a01e0d357f5aae5e97474e044e8b4c13a52c  collect/home.js
eae8e0368c66f17c4e4889036b367d13e0952362502aad88a4307b35a799f44c  server.js
2989113e936816545e0c360ef3f6b1f1fab549fd4962e1e92d3ec3165ef27256  setup.js
c7793eb465c56e11f543eb52277ce1d109337759ef970306380ffe89a62b0b6b  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
c3a0b40f5e69e5397274a572e6bc62be35e7346699d028aa7e02dd6f5f131a0d  collect/providers.js
1c06a42e4ff89162e80682d153a9a9d96559703b628db751f6843772183bf28f  collect/settings.js
cafb370415ccb48aaba76c689cc0d27b49c989707641698778d6fee47f87b789  collect/storage.js
fca9ef11136850077592296142cdfcef1c67ee2fd693a0bed2c5b316608657c8  collect/sync.js
bc55d27cb6259f5db3381d35676b849a1dc7e99c30f9fa605207c3f0091303df  web/app.js
0b1b4b25cf7d21c347ae91de32086b856d938982501a9005a7b287d8a6479860  web/art.js
6ea0614324405786a105a502684d4095372a41f99bcee78cdec4cd171fedea08  web/apple-touch-icon.png
aaeb5ac413118f16de88677f026bf4ffe4497054a8d5298721309738b4f1f2dc  web/index.html
ec05f8e2af4eb50a5515815b26473f094420684f15aff45db0b96dd6ab79956e  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
0a2c26c90dfa0702891767a63c2349674c9ceff0a43baaea2240377e79c6f29c  package.json
ab6a8994f55d7b8fe76c23bb09d73babd6741877d6755a4a76c23e7b8e6ea4b4  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
21fe3a19d188c3e8e303aa0e74b8c47dc8b62496708c92c6036c280f023379e2  SOURCES.md
c0e6ddc8bcb660515a2c403f38f3dd2f218099cf14a56330966a5c19de58d3ce  README.md
0ed4359cdf4ae2f6c457d23a6424b22f1b7a2987fdafbb75d761ce24de4ed90b  achievements.js
306124fee69f7fd23f323e1f4dc7b46c96c8f11b71d06fbfa69d3bf090f2a7c6  backup.js
c17a05e85de4cdfc98f457313800dedf0e6e4b1ea0658a8b4889a0d261f753e5  base.js
6b7d17542877eff8e2a2e57bbbcefeeee77e81701a9b76c92014de6d550b414c  challenges.js
62daf907c598f9b8b1579fb87fd60597c4141182f91c1ae0715e6eb44f0fce8f  game.test.js
248ca808fe11b4f5b1022ba9d288a29b1f88c238a3d96c440ab51bc7004d659c  restore.js
33bca7c0fc7868ff917f540b5563a6194e5575acc2fc7a6f77436067c21dcd82  rules.js
2423994245e91b0ac91b81a269f0d49a1de84e95a74e15af60c0cf044fd72215  season.js
426ad8425b81f0385d55be425e49e7d6c0e92cd8a782f1231ddfe88415139c22  web/GEIST-LICENSE
b7ac144b394cbd81052d6397ec0c33397977b1d7e9bc095e744e652a378c6fb3  web/geist-mono.woff2
1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8  web/geist.woff2
bf87c5524dfdd7a0d183a001c7b27f35c0b924bec20a312d9967a07c492bc43e  web/player.js
884f90bf3303e3825046c65090ca61400f677ffbcd4fc99b7caefabb12e74ac0  web/quests.js
7b95527eb51a474561e1357d5f6b10add8ac98ababe59ea42d748811582429bc  web/season.js
86b57dbd5ae24aeb41e7126c9f2a8d9452c7945d161bf9ef96ac56c7353f0911  web/today.js
d52b0a81836bae516d44ca2afcacb95a91b47362a8a6ef44c66a55a940f6bc60  recap.js
9fe0c83c0b7ffea0f77cc42983225153a430f1942fa20c139cfdbeaf23f8c565  web/recap.js
02bd1b058e66b7f531a9915af40e0563f34ed716646285e573ddf06358f35012  web/week.js
f2d9acb3a84cfd4720e2454bbf751ea226b097a8362d269718745dc60476cc66  week.js
afcd51a89a82cf7e90d4d96ecf0f77d436e7e9112c8d20908e84ac6f0d5d0f35  collect/planning.js
6717ec4539e2b98bc9aa91cd974f2085245a8019ad5967c3d10e7ecb729cf604  planning.test.js
6e2750ee73227af74e5e6506fc8fffc25356f5511b95ca47ad8d69fa892b7a49  alerts.js
974f30fc804317a4508566ffefed909799a2006cff902e108f190bb5408414f2  alerts.test.js
fd2eb948f966bfb14c40252e0337c22f6392c09b38ada838c33603705cf06887  panel.js
e67dda3580f7fbba09f703f13b77ca0770d97e5037363cb7c2315a60334de163  panel.test.js
754869838d6f96b3cc45741216397e5642b3ba1e1312961d942114693040082c  web/alerts.js
e17cfc9b0d11783c3d574676367a6a78698b94a61558cd9ed63ca7500d3fc9eb  web/manifest.webmanifest
05a20ad91eb652433ca9d46312d94082715b43104f055142eb6399085c2340e1  web/meldingen.js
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
