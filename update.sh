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
30f318deb389a3f2370f10dc618e5fdc56272e3cc59957b729ddba4c98f07413  dashboard.js
1a59bfd35df1a7f178d7ddecf59fa12978c27b62700c0d68dff06b0d13e661fd  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
5f86148b6e61ecde292193e14b0f85d1380320863c94ec4e589850ad1d72d1d1  demo.js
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
5958e8c420657334da07d705dc757e67470e280900ce96557c3ffec98e8775ca  collect/providers.js
76ce6eddc8f99c15f513839e15ee83eb322be744d5a3967e6dfe6df5fe0175aa  collect/settings.js
a2d66e15611a12f6bff831b06dec7193270b342835d8a50be29bf5ad6a342830  collect/storage.js
6fc056fdc22cdcb101e45346d1cbae45a82c6a987f6af18d8438189505a94d92  collect/sync.js
96160f5defe97c23ed7e8eb73f6d3ec2580af134522196ce3aedb5278b4cbf2d  web/app.js
0b1b4b25cf7d21c347ae91de32086b856d938982501a9005a7b287d8a6479860  web/art.js
6ea0614324405786a105a502684d4095372a41f99bcee78cdec4cd171fedea08  web/apple-touch-icon.png
aaeb5ac413118f16de88677f026bf4ffe4497054a8d5298721309738b4f1f2dc  web/index.html
ec05f8e2af4eb50a5515815b26473f094420684f15aff45db0b96dd6ab79956e  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
95c41530c6f9e5ad94cbb128ed9f7cf844b9eca1f205d946727ead6f4884e7db  package.json
ab6a8994f55d7b8fe76c23bb09d73babd6741877d6755a4a76c23e7b8e6ea4b4  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
12d5f8cfea7e2558f3e3ec7d950bac458272621b9721cf4ea23325c0f26382c7  SOURCES.md
632dc6b3ecf4436a854f5ae622cdf7780156d9f1ea6706c07e2e96f351364d1f  README.md
0ed4359cdf4ae2f6c457d23a6424b22f1b7a2987fdafbb75d761ce24de4ed90b  achievements.js
306124fee69f7fd23f323e1f4dc7b46c96c8f11b71d06fbfa69d3bf090f2a7c6  backup.js
c17a05e85de4cdfc98f457313800dedf0e6e4b1ea0658a8b4889a0d261f753e5  base.js
6b7d17542877eff8e2a2e57bbbcefeeee77e81701a9b76c92014de6d550b414c  challenges.js
62daf907c598f9b8b1579fb87fd60597c4141182f91c1ae0715e6eb44f0fce8f  game.test.js
248ca808fe11b4f5b1022ba9d288a29b1f88c238a3d96c440ab51bc7004d659c  restore.js
2d8177e31eb1be26868554a8995aa7bd8611358163feba9e35cf7cc02455b7de  rules.js
2423994245e91b0ac91b81a269f0d49a1de84e95a74e15af60c0cf044fd72215  season.js
426ad8425b81f0385d55be425e49e7d6c0e92cd8a782f1231ddfe88415139c22  web/GEIST-LICENSE
b7ac144b394cbd81052d6397ec0c33397977b1d7e9bc095e744e652a378c6fb3  web/geist-mono.woff2
1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8  web/geist.woff2
b9e90773fcb1f36383442e6a328ecfa56b1bcf0efadd49212908d780292ae0e0  web/player.js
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
69d657c9889a1c12c2f7af1b6e9bb919c83462ff2489dbaa06199e1a25b53328  collect/garmin.js
882459edb72e08e40f7e133d259361ff9cb58eb8a02f783113f1be6321b597b1  garmin.test.js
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
