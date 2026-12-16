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
bf2ddae577754ad35c619bc78d262d623b23803761427561ccd480b07d87a0c4  dashboard.js
1a59bfd35df1a7f178d7ddecf59fa12978c27b62700c0d68dff06b0d13e661fd  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
6437c625ce952bfa80aa9e70fb37eb9154c56be4a7a5d2d06549fead7f75d967  demo.js
d940094c6afee85c1177641af14e8994754abcbd741097b62335f757e756c70c  modules.test.js
213000c8ec232beec409b8e0f5e6d0b33fd4f27dd20b6e2ca89429a541a4cc57  web/home.js
b43e0aaf24efc4b625e147cfd8f8b131ecbee424b76fa1841fc06cb24f0cb69d  web/agenda.js
dfb1ad65fd08fe92f128d52baeb7cd4a350567cad0e9165439553ed2ef88d365  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
ba23f6af8647c66dc4bbcc8dc05a516eb99c03495042a2233ceddf7d815e3447  collect/agenda.js
2f1a762c4cc1472ceaa5f14bb836a01e0d357f5aae5e97474e044e8b4c13a52c  collect/home.js
b385bb409a5cb5cbb4d6336e211d4bed85d717a3d2f344d105b9974ef7a8547b  server.js
2989113e936816545e0c360ef3f6b1f1fab549fd4962e1e92d3ec3165ef27256  setup.js
9bfc8a0bc9ecbb8c0bd2a3939f86dfa2268f15ffb59f74ded32f6bf3b24dc45d  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
5958e8c420657334da07d705dc757e67470e280900ce96557c3ffec98e8775ca  collect/providers.js
a87c91f3891786510346a704c99bc10652a606a76b51d346e64ad1e5d7187a3f  collect/settings.js
a2d66e15611a12f6bff831b06dec7193270b342835d8a50be29bf5ad6a342830  collect/storage.js
6fc056fdc22cdcb101e45346d1cbae45a82c6a987f6af18d8438189505a94d92  collect/sync.js
1b12a68042461db7061e69da380eac7167536dc84e69759b6619cefa14468b7e  web/app.js
bf7271e39ebd3b69000c0a351b31cde90a0ccfac0c1ad9469459c6a1a8d801f3  web/art.js
6ea0614324405786a105a502684d4095372a41f99bcee78cdec4cd171fedea08  web/apple-touch-icon.png
8ed30d40219eb575967a89de4096f12768ecdf51acee36d048e38b09d0f2a754  web/index.html
dafa8ee8e0827b3db8a1a2a77a44ce7163690f446fbb70de45cbe78033e80fcf  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
fcba7010a405f52331626bf286cb206936d88144bb63eb062f8e9e42bf3bda20  package.json
ab6a8994f55d7b8fe76c23bb09d73babd6741877d6755a4a76c23e7b8e6ea4b4  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
12d5f8cfea7e2558f3e3ec7d950bac458272621b9721cf4ea23325c0f26382c7  SOURCES.md
58d2f897b1530ef49587fea4415216ddd9e2d374446ceb6d1b5585a085115728  README.md
0ed4359cdf4ae2f6c457d23a6424b22f1b7a2987fdafbb75d761ce24de4ed90b  achievements.js
306124fee69f7fd23f323e1f4dc7b46c96c8f11b71d06fbfa69d3bf090f2a7c6  backup.js
c17a05e85de4cdfc98f457313800dedf0e6e4b1ea0658a8b4889a0d261f753e5  base.js
8b8aec504efab87eb8c2109b82e17968aecf07b91d2bdb793c0b994c018e6acb  challenges.js
62daf907c598f9b8b1579fb87fd60597c4141182f91c1ae0715e6eb44f0fce8f  game.test.js
248ca808fe11b4f5b1022ba9d288a29b1f88c238a3d96c440ab51bc7004d659c  restore.js
2d8177e31eb1be26868554a8995aa7bd8611358163feba9e35cf7cc02455b7de  rules.js
2423994245e91b0ac91b81a269f0d49a1de84e95a74e15af60c0cf044fd72215  season.js
426ad8425b81f0385d55be425e49e7d6c0e92cd8a782f1231ddfe88415139c22  web/GEIST-LICENSE
b7ac144b394cbd81052d6397ec0c33397977b1d7e9bc095e744e652a378c6fb3  web/geist-mono.woff2
1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8  web/geist.woff2
79d4e63c9b78a6f12a61c18816687cd2b0dc9cfbd29bf452b515828a44416cf0  web/player.js
e7642ba424b0c013538a65a5e7ec77fb718eb8079a9b66e71232009bb75e8482  web/quests.js
6832b86e77b9a0f1807eb6e9a1b08736451cf00b1fa3e6a94522c6bf34d2c3c3  web/season.js
5fab18287ff3cddc5fecd70861789d8e3a7627b31400e579b014778b3704f8ad  web/today.js
d52b0a81836bae516d44ca2afcacb95a91b47362a8a6ef44c66a55a940f6bc60  recap.js
9fe0c83c0b7ffea0f77cc42983225153a430f1942fa20c139cfdbeaf23f8c565  web/recap.js
655c4b0ad0ea3bc6daeb6de7e7f8b7b0d5e1e5c46d04efea30ec75c9448ab147  web/week.js
053e0855f83c5225a75ec1fc400ad14cefa33e0ee418efa4159aa4c429ec9ac0  week.js
15bfa2262654bcfaab2a585c7524ecfb89340c41bc8b8405fd00b6c122c7ecef  collect/planning.js
6717ec4539e2b98bc9aa91cd974f2085245a8019ad5967c3d10e7ecb729cf604  planning.test.js
eb810ec672cd25cada35922bb79d6b837a76fabff4de973ab3a73a75536605e2  alerts.js
605592767f4529693ad5bebfdb7f177a43635a173a2539e11fd2159cb6bcfe51  alerts.test.js
84651ce78e4feff8a7c379f241d99599d85a031816fad14fe4da233576d79316  panel.js
8a249f4c39dc8508c9137786fb7f5f86a1384c5f896919c1e914fe649bf1f8e4  panel.test.js
f0456705dd01b9765223d8b37bc17357107953a186f055a5e0186f6b93ca9ab8  web/alerts.js
e17cfc9b0d11783c3d574676367a6a78698b94a61558cd9ed63ca7500d3fc9eb  web/manifest.webmanifest
05a20ad91eb652433ca9d46312d94082715b43104f055142eb6399085c2340e1  web/meldingen.js
69d657c9889a1c12c2f7af1b6e9bb919c83462ff2489dbaa06199e1a25b53328  collect/garmin.js
882459edb72e08e40f7e133d259361ff9cb58eb8a02f783113f1be6321b597b1  garmin.test.js
c8e9ce7fc03389772b0c14c61e8ca964c305dfc9d1f7b5d8f13796462ec653d3  collect/events.js
807c43227490da7bbecb038d6c6d8657a5f1d82e83309b090596ab1a3236be03  own.js
b1ebab85942da755622c3017534072610e5a2fa86d7e5fba3b7f71c9dc8df546  own.test.js
efb908f7cd7402704107fbd9d8da8164a03a05fa1708b2df81e58c19277b87a5  web/events.js
b4b792257e2b29e5d29455b14b3778eb52148de5b3bc201449314f563f235777  web/plan.js
ea16f2fa2bf0a32348d1eac45eb8e7128ee0b1b6647378691e4a1571baada40c  web/drag.js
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
