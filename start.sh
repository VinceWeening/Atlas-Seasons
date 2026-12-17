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
1273024d0266bf7a4de6a795f06c5047687988a0ee45b864332262ffe404a33b  dashboard.js
a4ad6c66cbc7ced85eed80180c332e9104abf4366694b6122483ded593f827b7  dashboard.test.js
00e6d7a6db4c9a164ded37a23bcc6e188dd9f07c9edd764382f18104723530ca  pair.js
6437c625ce952bfa80aa9e70fb37eb9154c56be4a7a5d2d06549fead7f75d967  demo.js
d940094c6afee85c1177641af14e8994754abcbd741097b62335f757e756c70c  modules.test.js
4021b0dcf570f75fdad5c30dfbb430a24a5c0e5e0bab7c5fbd3eebd6b802e01e  web/home.js
79b909a7afa9fbf66090ea7854ad8779eeac2b1956e32c1f48119ff3599cb698  web/agenda.js
dfb1ad65fd08fe92f128d52baeb7cd4a350567cad0e9165439553ed2ef88d365  collect/ics-worker.js
1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5  collect/ICAL-LICENSE
6643f20634241dc040e02c2f10e3c48cf9bcda4b3180f4321a3d05a3a83dfe52  collect/ical.min.js
ba23f6af8647c66dc4bbcc8dc05a516eb99c03495042a2233ceddf7d815e3447  collect/agenda.js
2f1a762c4cc1472ceaa5f14bb836a01e0d357f5aae5e97474e044e8b4c13a52c  collect/home.js
526b99c1fc2d0b8e84de1aa12c9032906902bca8416cc6dc9455671e5be01634  server.js
2989113e936816545e0c360ef3f6b1f1fab549fd4962e1e92d3ec3165ef27256  setup.js
1df8e0aaad8664a98ef00647a9bd0a9dbd648bb7b44681b6689cb790b3679bc3  store.js
588369ba54c347d9663d84769fdea00c914fc5deb46a96e6404abbb6668082db  test.js
d7fd5c85003016b99bb0c9e7e1735bb1aef50ed0ee65abe3f66eab605d93afb7  collect/import.js
5958e8c420657334da07d705dc757e67470e280900ce96557c3ffec98e8775ca  collect/providers.js
a87c91f3891786510346a704c99bc10652a606a76b51d346e64ad1e5d7187a3f  collect/settings.js
a2d66e15611a12f6bff831b06dec7193270b342835d8a50be29bf5ad6a342830  collect/storage.js
6fc056fdc22cdcb101e45346d1cbae45a82c6a987f6af18d8438189505a94d92  collect/sync.js
14a652fd170a328119c31c5cd3b7cb7449c241002ba101c3c3f544d41d0ccd4c  web/app.js
3cc035d53299d6039bed30cb70e6ba52f55e103f40622837ac190ea8d222c435  web/art.js
6ea0614324405786a105a502684d4095372a41f99bcee78cdec4cd171fedea08  web/apple-touch-icon.png
663e1175be926fbb3c3230174b1dd492b71fa31053099f6e079e1998de249938  web/index.html
64e73c8ae32d21a6804d23a42bb4e73c49489762dafa7ce94d4f7dbed0f31582  web/style.css
d832be22f8143541034c6eccff2958eac45475438482580b2ef63766c9868345  routines.json
c9ab6851ce83d706bac96230721e815fbfa0f0e66f2b8b14845df3839462aa85  package.json
c8055ecea7d5fc21700e2ed76d17294b8d618b44ee26a978c1b99b14266f1089  .gitignore
35205142a1fce0e07bc9dc9cecd73fdec5882f0a6872fad665397d079d1c20da  .vscode/launch.json
12d5f8cfea7e2558f3e3ec7d950bac458272621b9721cf4ea23325c0f26382c7  SOURCES.md
0f91519f4cedc1735689d3eef7ab4929dfa4138dca142d1e8d05ef1710d03266  README.md
63b34f9fe6fa669fbb15e7a7e2b4988ddb5cd3c155d6b64c31811feba4b47cc1  achievements.js
306124fee69f7fd23f323e1f4dc7b46c96c8f11b71d06fbfa69d3bf090f2a7c6  backup.js
c17a05e85de4cdfc98f457313800dedf0e6e4b1ea0658a8b4889a0d261f753e5  base.js
8b8aec504efab87eb8c2109b82e17968aecf07b91d2bdb793c0b994c018e6acb  challenges.js
5fb83371220132e593103f1e12e95b2ed751f196b180d57ef4d29291f77abccb  game.test.js
248ca808fe11b4f5b1022ba9d288a29b1f88c238a3d96c440ab51bc7004d659c  restore.js
a916223958dbda42960b1a400a8ec0e0d11f64fd7c6693105af978d976bab9e0  rules.js
0f09c66444c281b2e1d6343f0105c8cdcaa31bfb3f50fb2b4ab211819b472f46  season.js
426ad8425b81f0385d55be425e49e7d6c0e92cd8a782f1231ddfe88415139c22  web/GEIST-LICENSE
b7ac144b394cbd81052d6397ec0c33397977b1d7e9bc095e744e652a378c6fb3  web/geist-mono.woff2
1b5ebfb3a01a97343ac96873e6d59a8cb285c66012b6a1ac509cb2765e995ba8  web/geist.woff2
8d1dbce0bf674d10878ce37c8fb5700c1917d9363f922e91d573c9a70fd9623c  web/player.js
25ac302624efc8e7ccf743bff9ff913afd4ce9b09b0f0cdb78ab602ce4dd9ac9  web/quests.js
40dad9f2771580732182a1b22c24a89d53480ac2b206e9cd7464f7a8a4789b67  web/season.js
44f6a1a33916f484e0a86387287ea83fd912045889a00a1cd47a1a548a678562  web/today.js
d52b0a81836bae516d44ca2afcacb95a91b47362a8a6ef44c66a55a940f6bc60  recap.js
f5dad40b018f292e9c59eb7473b54e56dcf45bc81ee9e31253be1993df920ebd  web/recap.js
f3cd9556f1b73ea414d733d47f65d8e5c38ac69ba37a2baa074be1e3f3876adc  web/week.js
053e0855f83c5225a75ec1fc400ad14cefa33e0ee418efa4159aa4c429ec9ac0  week.js
15bfa2262654bcfaab2a585c7524ecfb89340c41bc8b8405fd00b6c122c7ecef  collect/planning.js
6717ec4539e2b98bc9aa91cd974f2085245a8019ad5967c3d10e7ecb729cf604  planning.test.js
eb810ec672cd25cada35922bb79d6b837a76fabff4de973ab3a73a75536605e2  alerts.js
605592767f4529693ad5bebfdb7f177a43635a173a2539e11fd2159cb6bcfe51  alerts.test.js
84651ce78e4feff8a7c379f241d99599d85a031816fad14fe4da233576d79316  panel.js
8a249f4c39dc8508c9137786fb7f5f86a1384c5f896919c1e914fe649bf1f8e4  panel.test.js
cc3218e670bd3021190019360703b91a074735289c04c34f0b3b66e11b4d9415  web/alerts.js
308eeaa2fe42bf902949e55ecdfbf4168ec49ff3be0238a9965272b3e1c7c671  web/manifest.webmanifest
08de5b6c94871d588dafff3f42cf88a1016106aa78d98d23b602680986f17686  web/meldingen.js
69d657c9889a1c12c2f7af1b6e9bb919c83462ff2489dbaa06199e1a25b53328  collect/garmin.js
882459edb72e08e40f7e133d259361ff9cb58eb8a02f783113f1be6321b597b1  garmin.test.js
c8e9ce7fc03389772b0c14c61e8ca964c305dfc9d1f7b5d8f13796462ec653d3  collect/events.js
807c43227490da7bbecb038d6c6d8657a5f1d82e83309b090596ab1a3236be03  own.js
57cba2861e1ac4db620545d24459e8ca055f429ab5afc58c4353fd645328cb14  own.test.js
a0c4a866c2f24497df44c232fee3a7a5d5bfa6d2f061d64b2ac48fad77d79537  web/events.js
b4b792257e2b29e5d29455b14b3778eb52148de5b3bc201449314f563f235777  web/plan.js
aab8801695ba974ba5f899a56f06ba5df7bf1e79b73d3125c7ebe2159fc8f344  web/drag.js
6e5cd218d220dac2ee8fe4abfd2a1f9ff40e78ba98ca5bc65cc7b0d8419efa92  web/feel.js
645ef181a1a50642b24facb780e78870b490b06746bb47cf10c2049e35b249ee  web/icon-192.png
6cfa3a0b31ec5eab6e5522c10d2491536006684424cb4f5131e677f9e81d6129  web/icon-512.png
0bd1bd784e4a1f06ca3ccdfcd9ac5fad5fb06183aef621fe1cf3fecc48a38195  web/icon-mask.png
d050a60c1b335ee26c5a2df5c99933adbd1dd875b5711736f67fb84d273590cf  web/planet.js
365c77d627e8b4a8bc7e974b9b51eaa2d07dff0d5b7303511c9027247cdb3757  web/rituals.js
fff05548486c67e19c53dda5d2b3beba33fafbb58f267a39a2ae124ccdd70329  web/settings.js
a73374bba3188e4a627a887b9d8e2695fb5e3498669ecbc8bcddbfc6183c2817  web/start-1125x2436.png
0bd34f1ca8b17a160e585665a5f81adb335a243170aa5f7229f341fb5c5bdcea  web/start-1170x2532.png
3dd96e069cbdb1f4deb84cd31750d06d8a0fb0e64a60f23cb63734053e161296  web/start-1179x2556.png
ec7fb049d4bea6312e43a8e3b4bd68692f535a957c602b6e132b228c35d144cd  web/start-1206x2622.png
43aa6f3c5756524af97ce5b1aed2cb0fc6f916dc87b0d907cf4674d76272ee17  web/start-1242x2688.png
0ecde94b0bee2c467110291f36a6e1af33501615c75f63bc2118c568e67f328d  web/start-1260x2736.png
912e36b89e62e8cd7c06794706b63f80d7757d2af85e196868dd69af6b5f0a3c  web/start-1284x2778.png
46d1883e39f4ed4ade8c5ea6ea5dee88f10aaa1f9f4cde6c948f5ba7952cb8c6  web/start-1290x2796.png
badad005b959b8cd269390955689877c019e5726a78a0b2dc3f1c225d610c625  web/start-1320x2868.png
7d23c0a1d8681841a9b3ee8c650e443a97f71142d9e00cd3e0f8630465873781  web/start-750x1334.png
d3734a3eb934af537a778d115a46dc4df433e2e154c508ca3beb1f1042128cd6  web/start-828x1792.png
7b7b451182cebb8dbd04162845e7974eb015aeade9adb4c01daa0051dc46b28d  web/theme.js
383817c495fdfbf86f119719cfde604f1be13f2e44f723747cf0400968bb7980  web/touch.js
398406549848a1d3437a731451276cea63c523a2b61ea9db974aeecfa0be6681  widget.js
3826add6328f041e1b00f3f87324d582a4e7ece04c3c36874251b3afeb19bb38  widget.test.js
954f61be5eccea96b74c9fd448f62170824364f90265990cdd0225bd7ca4991a  ui.test.js
94db8fdf558ca7a3871addfe9de7dcd7ef8bd0d28d8f4869465c74ded2c8fd95  web.test.js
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
