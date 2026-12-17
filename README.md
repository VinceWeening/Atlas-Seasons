# Atlas Seasons · 0.18.0

Je leven als game, voor één speler: challenges, XP, levels, skills, achievements en jaardoelen, gevoed door je eigen agenda en koppelingen. Node 24, ingebouwde SQLite en een responsive frontend zonder externe scripts of npm-installatie.

## ZimaOS en bestaande gegevens

Voer na een Git-update op de laptop `node zima.js gebruiker@server` uit, of dubbelklik op Windows op **Atlas-zima.cmd**. De starter werkt ondersteunde versies vanaf 0.3.0 eenmalig bij, bewaart de oude map als back-up en opent een SSH-tunnel. Gebruik http://127.0.0.1:8794 zolang deze terminal open is.

### Op je telefoon via Tailscale

Zet Tailscale Serve op de ZimaOS-host voor poort 8791, bijvoorbeeld met `tailscale serve --bg --https=13443 http://127.0.0.1:8791`. Gebruik geen Funnel, want dat maakt de app openbaar. Maak daarna `data/access.json` met `{"owner":"jouw Tailscale-login"}`, eigenaar UID 1000 en rechten 600. Op een adres dat eindigt op .ts.net opent Atlas dan zonder code voor precies dat account. Andere accounts zien het codescherm. Zonder dit bestand staat de herkenning uit.

Tailscale Serve zet de accountnaam zelf in de aanvraag. Laat poort 8791 daarom alleen op localhost luisteren: wie rechtstreeks bij die poort kan, kan de naam zelf invullen.

### Op een vast scherm naast andere apps

Open Atlas op dat apparaat één keer met `/?wissel=1`. In de zijbalk staat dan een knop om te wisselen met de apps die op hetzelfde apparaat draaien: `http://127.0.0.1:8890/darts/` en `http://127.0.0.1:8890/`. Heeft het scherm langer dan een half uur geslapen, dan gaat Atlas naar `http://127.0.0.1:8890/start`. Met `/?wissel=0` zet je dit weer uit.

### Home Assistant

Ga naar Koppelingen → Home Assistant. Zet de koppeling aan, gebruik het basisadres zonder /api en een eigen langlevend token en kies **Opslaan en testen**. Een bestaand token kun je behouden door het veld leeg te laten. Kies bij een bestaande koppeling **Verbinding** om de gegevens te wijzigen. Het overzicht gebruikt leesverzoeken. Beperk de rechten van het Home Assistant-account waar mogelijk.

- Het overzicht bevat entiteiten met een toegankelijke toestand. Een WebSocket brengt wijzigingen binnen, de pagina ververst elke drie seconden. Als dit niet lukt gebruikt Atlas periodiek REST. Ruimte en apparaat zijn afhankelijk van de beschikbare registers. Vernieuwen haalt ook nieuwe registergegevens op.
- **Historie beheren** bewaart na toestemming getallen en een aantal aan/uit-statussen per categorie, ook van latere toevoegingen. De lokale database bewaart één meetpunt per kwartier, maximaal 30 dagen bij actieve opschoning. Back-ups hebben hun eigen levensduur. Uitsluiten stopt nieuwe opslag per entiteit. Camera’s krijgen geen categoriehistorie. Grafieken kunnen op verzoek de laatste 24 uur uit Home Assistant tonen.
- **Vandaag** en /v1/day lezen bij ingeschakelde Home Assistant automatisch de actuele Body Battery, stappen en slaapduur uit herkenbare sensoren. Live waarden krijgen voorrang op ingevoerde getallen. Bij meerdere bruikbare kandidaten klik je op de tegel om direct een sensor te kiezen. De keuze geldt ook voor dagelijkse opslag. Via Terug naar automatisch stop je deze handmatige koppeling. Een eigen energiescore blijft bepalend voor het advies. Een klik op een meetwaarde toont de sensor en het tijdstip.
- Het actieve dashboard controleert elke vijf seconden op wijzigingen. Bij netwerkuitval blijft de laatste meting van vandaag in het geheugen zichtbaar als offline, buiten het advies. Een ongeldig token, een herstart of een nieuwe dag wist die terugval. De tijd op de tegel is de door Home Assistant gemelde update of, als die ontbreekt, het uitleesmoment. Het horloge kan langer geleden gesynchroniseerd zijn.
- **Dagdashboard** behoudt de handmatige koppeling voor je eigen stappen, slaap en andere dagwaarden. Deze selectie blijft als dagstatistiek in Wrapped bewaard. Een adreswijziging wist de selectie en categorievoorkeuren.

### Agenda

Open Agenda via het hoofdmenu, via je profiel op een telefoon of via **Hele week** op Vandaag. **Week** zet de zeven dagen naast elkaar en vult precies je scherm, ook op je telefoon. Tik op een dag voor een lijst van die dag, of op een afspraak om hem te openen. De knoppen bovenin zijn legenda en filter tegelijk: tik op een agenda om alleen die te zien. **Lijst** zet alles onder elkaar. Atlas onthoudt je keuze per apparaat. De week toont naast de voor je planning gekozen agenda’s ook de in Google aangevinkte kalenders (als je de lijst mag lezen) en alle iCal-abonnementen. Vandaag toont je dag als tijdlijn en zoekt daarin vrije tijd voor je challenges. De browser houdt dit overzicht twee minuten in geheugen. Selecteer een dag, filter op een kalender of blader per week. Via Beheren kun je de selectie bijwerken. Atlas toont iCal-titels alleen op deze pagina en bewaart ze niet in de database. Google geeft standaard alleen bezette tijden. Voor namen kies je **Beheren → Google koppelen → Afspraaktitels lezen → Verbinden**. Dit vraagt Google om kalendergebeurtenissen te mogen lezen via calendar.events.readonly. Atlas vraagt alleen status, titel, tijden en beschikbaarheid op. Zonder die toestemming blijft de weergave van bezette tijd beschikbaar waar Google dat toestaat.

### Planning in Google Agenda

Atlas kan wat je inplant ook in je Google Agenda zetten. Kies op Weekplan **Ook in Google Agenda zetten**, laat het vinkje aan en kies **Verbinden**. Atlas maakt dan een eigen agenda **Atlas Seasons** en vraagt alleen de toestemming calendar.app.created. Daarmee kan het uitsluitend agenda’s wijzigen die het zelf heeft gemaakt. Je andere afspraken blijven buiten bereik.

Inplannen, verplaatsen en weghalen volgt na enkele seconden. Een challenge zonder tijd wordt een hele dag die je beschikbaarheid niet blokkeert. Wat je hebt afgerond blijft staan. Het werkt twee kanten op: verschuif of verwijder je een challenge in Google, dan neemt Atlas dat binnen ongeveer twee minuten over. Verander je hem tegelijk in Atlas, dan wint Atlas. Kan een verschuiving niet, bijvoorbeeld naar gisteren, dan zet Atlas de afspraak terug. Een andere titel of duur in Google neemt Atlas niet over. De eigen agenda telt niet mee voor hoe druk je week is. Is Google onbereikbaar, dan blijft je planning in Atlas werken en probeert Atlas het later opnieuw. Uitzetten laat bestaande afspraken staan; verwijder de agenda zo nodig in Google. De lokale versie gebruikt een aparte agenda **Atlas Seasons (laptop)**.

### Afspraken aanpassen en zelf toevoegen

Tik op een afspraak op Vandaag, Agenda of Weekplan. In een Google-agenda die van jou is wijzig je titel, dag en tijd, of verwijder je de afspraak. Dat werkt nadat je Google opnieuw verbindt met **Mijn eigen afspraken aanpassen** aan. Een terugkerende afspraak wijzig je alleen voor die ene keer. Abonnementen, agenda's van anderen en afspraken met genodigden blijven op slot.

Een nieuwe afspraak maak je op de plek zelf: houd een leeg stuk in Agenda, Weekplan of de dagplanning op Vandaag even ingedrukt. Waar je drukt is de begintijd, en sleep je door, dan bepaal je meteen hoe lang hij duurt. Met de muis kun je ook direct slepen. Of kies in Agenda **Afspraak** en tik daarna de begintijd aan, ook op een plek waar al iets staat. Daarna vul je alleen nog in wat je gaat doen.

Met je vinger veeg je in Agenda naar links of rechts voor de volgende of vorige week. In Weekplan wissel je zo tussen deze en volgende week.

In Agenda en Weekplan kun je afspraken ook verslepen, op hele kwartieren. Pak een blok met de muis vast om het te verplaatsen, of sleep de boven- of onderrand om het korter of langer te maken. Op een telefoon houd je het blok even ingedrukt en sleep je het. Laat je meteen weer los, dan verschijnen er twee bolletjes waarmee je de tijd aanpast. Esc breekt af en **Ongedaan maken** zet de vorige tijd terug. In Weekplan versleep je zo ook challenges en voorstellen; hun duur wijzig je bij de challenge zelf.

Staat iets niet in je agenda, kies dan **Er komt iets tussen**. Bij een geplande challenge heet die knop **Ik kan dan niet**. Kies een reden, zoals Vergadering of Werk, en een tijd. Atlas zoekt daarna een ander vrij moment in dezelfde week. Bij Te moe of Ziek plant Atlas die dag niets meer. De afspraak blijft standaard alleen in Atlas; met **Zet in** komt hij in je eigen Google-agenda.

### Reistijd

Elke challenge heeft een reistijd (enkele reis) en een tijd voor omkleden na afloop. Krachttraining begint met 15 en 15 minuten; pas dat aan bij Challenges. Atlas stelt alleen momenten voor waar alles in past, toont wanneer je vertrekt en stuurt het seintje op basis van je vertrektijd. Per agenda stel je ook een reistijd in, bij een afspraak of onder Agenda's en abonnementen.

### Agenda’s en abonnementen

Open Koppelingen → Agenda’s en abonnementen. Je beschikbare Google-agenda’s verschijnen automatisch bij een actieve Google Calendar-koppeling met de juiste rechten. Klik op een agenda om de bezette tijdvakken voor de komende 15 dagen op te vragen. Alleen aangevinkte agenda’s tellen mee. Google-agenda’s kiezen vraagt de extra Google-toestemming calendar.calendarlist.readonly. Verbind zo nodig Google opnieuw met Agenda actief. Agenda’s die je selecteert bepalen samen je bezette tijd. Gmail behoudt zijn eigen keuze.

Voeg maximaal 12 webcal- of HTTPS-links toe. Alleen HTTPS op de standaardpoort met een publiek bereikbaar IPv4-adres, maximaal 4 MB per kalender. De geheime URL staat in data/sources.json en dus ook in back-ups. Alleen bekijken haalt de kalender op verzoek op. **Meetellen** activeert automatisch verversen met de andere planningsbronnen. Bij een onbereikbare planningsbron mislukt de gecombineerde synchronisatie. Controleer dan de betrokken kalender en schakel meetellen zo nodig uit.

De tijdlijn toont maximaal 50 afspraken per abonnement binnen 15 dagen zonder titels. Dagtellingen combineren overlappende tijdvakken. Vrije afspraken en hele dagen uit abonnementen blokkeren geen tijd. Zwevende tijden gebruiken standaard Europe/Amsterdam. De meegeleverde parser is [ical.js 2.2.1](https://github.com/kewisch/ical.js/tree/v2.2.1), ongewijzigd uit het npm-pakket onder [MPL 2.0](collect/ICAL-LICENSE).

## Meldingen op je telefoon

Kies Instellingen → Meldingen → **Meldingen aanzetten**. Elke soort zet je apart aan of uit:

- **Ochtendbriefing**: je afspraken, je geplande challenges en één tip, op een tijd die je zelf kiest.
- **Seintje vooraf**: vlak voor een challenge die je met een tijd hebt ingepland, met wat je gaat doen.
- **Vrijdag**: tussen 17.00 en 22.00 uur, als je de volgende week nog niet hebt gekozen.

Op een iPhone (iOS 16.4 of nieuwer) werken meldingen alleen via het https-adres en vanaf het icoon op je beginscherm. Had je dat icoon al voor versie 0.9, verwijder het dan en zet Atlas er via Safari opnieuw op. Je gegevens staan op de server en blijven bewaard.

Meldingen gaan via de pushdienst van je browser (Apple, Google, Mozilla of Microsoft). De inhoud is versleuteld en alleen je eigen toestel kan hem lezen. De dienst ziet wel dat en wanneer er een melding komt. De sleutel en je toestellen staan in data/push.json. De server moet aan staan en internet hebben. Je telefoon heeft voor het ontvangen geen Tailscale nodig, voor het openen wel.

## Ledpaneel

Draait LED Studio naast Atlas, dan toont je ledpaneel van 8.00 tot 22.00 uur je level, XP en voortgang, en een korte animatie bij een nieuw level of achievement. Live darts gaat altijd voor. Voetbal of een eigen tekst komt na de animatie terug. Een nieuw seizoen of de eerste start geeft geen animatie.

Atlas leest adres en sleutel uit data/led.json: `{"url":"http://led:18746/seasons","key":"minstens 32 tekens"}`. Elke minuut en na elke wijziging stuurt het een POST met `Authorization: Bearer` en JSON: `xp` (level, into, need en today, of null als het paneel leeg hoort te zijn) en `events` (`level`, `medal` of `medals`). Zonder dit bestand gebeurt er niets.

Op Vandaag en bij Instellingen zet je het paneel aan of uit. Dat loopt via de bluetooth van je laptop, dus die moet aanstaan. Zet je het paneel na 22.00 uur aan, dan blijft je stand nog twee uur zichtbaar.

## Lokaal bekijken

**Zonder inloggen** — Start Atlas-demo.cmd of voer `node demo.js` uit en open http://127.0.0.1:8793. Deze demo gebruikt fictieve gegevens in het geheugen. Koppelingen staan hier uit. Bij herstart beginnen de daggegevens opnieuw.

**Eigen gegevens** — Download en pak de broncode uit. Op Windows met Node 24 dubbelklik je op **Atlas-lokaal.cmd**. Open zo nodig http://127.0.0.1:8792 en vul de eenmalige code uit de terminal in. Druk in de terminal op Enter om een verlopen code te vervangen. Sluit het venster om de lokale server te stoppen. De gegevens in data/local staan los van de server. API-sleutels die je lokaal instelt, worden niet overgezet naar ZimaOS.

Vanuit VS Code kan het ook op ieder platform met de standaard poort 8791.

```sh
node --test
node pair.js
node server.js
```

Open http://127.0.0.1:8791. Voor een volgende code voer je node pair.js in dezelfde map uit met dezelfde DATA_DIR. Iedere code werkt één keer, tien minuten lang. De sessie blijft maximaal twaalf uur in dit tabblad geldig, of tot afmelden of serverherstart. De reguliere CLI werkt nog met de afzonderlijke server-token.

## Op ZimaOS na een bewuste upgrade

De server blijft alleen op de lokale hostpoort bereikbaar. Maak op je laptop een SSH-tunnel met je eigen servernaam. Gebruik geen onbeveiligde publieke poort voor de instellingen.

```sh
ssh -L 127.0.0.1:8791:127.0.0.1:8791 gebruiker@server
```

In de SSH-sessie:

```sh
sudo docker exec atlas-seasons node pair.js
```

Houd de SSH-sessie open en open op je laptop http://127.0.0.1:8791. Controleer in Koppelingen of je bestaande diensten erin staan. Stel alleen daar je echte sleutels in als je ze op de thuisserver wilt bewaren. Een Git-push activeert geen automatische update.

## In de app

- **Vandaag** toont een advies op basis van regels, je dag als tijdlijn, je challenges, gezondheid, week en jaardoelen. Atlas stelt een vrij moment voor. **Inplannen** zet de challenge op je planning in Atlas en, als je dat aanzet, in je Google Agenda. **Rustig aan** beperkt het advies tot één lichte challenge en is terug te draaien. Check-in corrigeert gemeten waarden. Leegmaken herstelt de bronwaarde.
- **Challenges** maak je zelf: elke dag of een aantal keer per week, met skill, moeilijkheid, duur en wat je dan precies doet. Een weekaantal past zich met één aan bij een drukke of rustige week. Archiveren bewaart je verdiende XP. Een wijziging geldt voor nieuwe voltooiingen.
- **Weekplan** stelt voor deze of volgende week een modus, weekdoelen en momenten voor. Dat gebeurt met vaste regels op basis van je agenda, slaap en vorige week. Tik op de knop met je modus voor Push, Balanced, Recovery, Vacation of Custom, je verwachte XP en de uitleg bij het voorstel. Sleep voorstellen naar een ander moment. De kalender geeft elke agenda en elke skill een eigen kleur. **Te doen** zet alles op een rij, per dag of per kleur, en bij **Doelen** pas je aantallen aan. Tik op een geplande challenge om de dag, de tijd of wat je precies gaat doen te wijzigen. Pas na **Weekplan accepteren** gelden je keuzes. De XP-regels blijven in elke modus gelijk. **Keuze wissen** herstelt de automatische doelen. Wat al op je planning staat, blijft staan.
- **Automatisch afvinken** gebruikt je koppelingen: krachttraining (Garmin, Hevy of Strava), sport, afstand, stappen, slaap, GitHub, kennisvragen en studietijd. Atlas kijkt 30 dagen terug, maar nooit verder dan de dag waarop je de controle instelde. Dezelfde training in twee apps telt één keer. Draai je iets terug, dan vinkt Atlas die dag niet opnieuw af.
- **Skills** hebben elk een eigen level dat over alle seizoenen doorloopt.
- **Achievements** hebben zeven zeldzaamheden. Ruim tweehonderd zitten in reeksen met treden die over jaren doorlopen, van je eerste dienst of festival tot tienduizend kilometer. Werk en festivals tellen via de naam van je challenge: werk, dienst, shift, bijbaan of stage, en festival of concert. De pagina toont per reeks alleen de eerstvolgende trede. Verborgen achievements zie je pas als je ze haalt, limited editions zijn alleen in hun eigen periode te halen. De beweging bij een nieuw achievement stel je in op Volledig, Rustig of Uit.
- **Season** bevat je jaardoelen, bingokaart, records, tijdcapsule en eerdere seizoenen. Season 0 loopt in december 2026, Season 2027 begint op 1 januari. Vanaf november kun je het volgende seizoen al klaarzetten. De tekst in je tijdcapsule blijft tot 31 december dicht, ook voor de API.
- **Jaarideeën**: op de Season-pagina pin je met één tik een van 44 kant-en-klare jaardoelen vast, van 100 krachttrainingen tot 10 festivals. Waar het kan telt Atlas zelf mee.
- **Snel en offline**: appbestanden blijven per versie in je browser en gaan gecomprimeerd over de lijn. Zonder verbinding opent Atlas je laatste stand van vandaag; wat je dan afvinkt gaat mee zodra Atlas weer bereikbaar is. Afmelden wist de bewaarde stand.
- **Wrapped** kijkt terug op een week, maand of seizoen: XP, level, beste dag, skills, sport, gezondheid en achievements. De deelbare versie laat je gezondheid weg. Atlas verstuurt niets; delen doe je zelf met een schermafbeelding.
- **Statistieken** toont je jaar per dag, XP per skill en per week je XP, stappen, slaap, Body Battery en agenda. Gemiddelden slaan ontbrekende waarden over.
- **Zijbalk**: op tablet en pc schuif je hem weg met de knop naast de naam of met Ctrl+\, zodat bijvoorbeeld de agenda de volle breedte krijgt. Bladeren door de agenda gaat meteen, omdat Atlas de week ervoor en erna al op de achtergrond ophaalt.
- **Instellingen** werken meteen, zonder opslaan, en gelden per apparaat. Kies thema, accentkleur, tekstgrootte, dichtheid en sterrenhemel. Voor snelheid kies je een compacte kop op Vandaag, een zuinigere planeet, beloningen als korte melding, het scherm waarop Atlas opent en of Atlas ververst als je terugkomt. Trillen en geluid zet je daar ook aan of uit.
- **Sneller afvinken**: veeg een challenge naar rechts om hem af te vinken of naar links om hem te verschuiven, met Ongedaan maken. Houd een maan op de planeet ingedrukt voor een snelmenu. Na 20.00 sluit je je dag af met een kort overzicht.
- **Elke week** heeft een eindbaas: de zwaarste challenge levert 100 XP extra op. Je reeks overleeft één rustdag per week, en Vandaag toont welke achievements bijna binnen zijn.
- Koppelingen toont per dienst de laatste synchronisatie en fouten. Leeggelaten sleutels blijven bewaard. Na een adreswijziging is een nieuwe sleutel verplicht. Zet de dienst aan en kies **Opslaan en testen**. Dit bewaart de instellingen ook als de test mislukt. **Test opgeslagen gegevens** gebruikt de laatst opgeslagen waarden. Uitschakelen bewaart de configuratie.
- Voor Google, Spotify en Strava gebruik je Verbinden. Verleen toestemming bij de dienst en plak uitsluitend in de app de volledige lokale terugkeer-URL. De bestaande configuratie blijft tot afronding actief. Voor Home Assistant volstaan het basisadres en een toegangstoken. De XML- en JSON-import blijven bestandsgestuurd.
- Zie [SOURCES.md](SOURCES.md) voor de vereisten per bron. Sleutels en OAuth-gegevens blijven als bestanden in data staan, ook in lokale back-ups. Houd deze mappen privé.

## Upgrade vanaf een draaiende 0.2 of 0.3

[Gegevensbronnen instellen en controleren](SOURCES.md)

Gebruik de ZimaOS-hostterminal. De update controleert de bestanden en tests, stopt de app kort en bewaart de oude map als back-up. Data en routines.json gaan mee. Andere handmatige broncodewijzigingen blijven in de back-up. Behoud voldoende vrije ruimte voor een kopie van data. Gebruik een vaste commit in plaats van main als je een specifieke versie wilt.

```sh
f=$(mktemp /tmp/atlas.XXXXXX) &&
curl -fsSL https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/main/update.sh -o "$f" &&
sudo sh "$f"
```

## Starten op ZimaOS

De oude import kon de lange Node-opdracht afbreken. Gebruik de hostterminal om de bestaande installatie te herstellen. Dit script start een zelfstandige Docker-container. De ZimaOS-tegel kan nog naar de oude Compose-installatie verwijzen. Start of herinstalleer de oude tegel niet. Gebruik Docker voor beheer van de nieuwe container.

```sh
f=$(mktemp /tmp/atlas.XXXXXX) &&
curl -fsSL https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/main/start.sh -o "$f" &&
sudo sh "$f"
```

De installer controleert de bronbestanden van de release, draait tests op een lege installatie en laat een bestaande appmap intact. Een defecte container met de oude inlineopdracht wordt gestopt en hernoemd. Bij falen wordt de oude naam hersteld en blijft de defecte container gestopt. Een gezonde container blijft ongemoeid. Poort 8791 blijft alleen op localhost. Het script verwacht UID/GID 1000 en /DATA/AppData/atlas-seasons. Een push naar GitHub verandert geen draaiende installatie.

Voor een nieuwe installatie via de App Store in plaats van de zelfstandige Docker-container voer je eerst `sudo sh "$f" --prepare` uit en importeer je daarna docker-compose.yml. Alleen het YAML-bestand is onvoldoende.

## Lokaal ontwikkelen

```sh
git clone https://github.com/VinceWeening/Atlas-Seasons.git
cd Atlas-Seasons
node --test
node server.js
```

`node --test` controleert ook de schermbestanden: ze delen één globale naamruimte, dus een naam die in twee bestanden voorkomt laat de test falen voordat de app breekt.

De browsertests in ui.test.js lopen elke pagina na op telefoon en pc, in donker en licht, en testen afvinken, de zijbalk, jaarideeën, offline gebruik en WebKit. Ze draaien alleen als Playwright te vinden is; anders slaat `node --test` ze over. Atlas zelf blijft zonder afhankelijkheden:

```sh
PLAYWRIGHT=/pad/naar/map/met/playwright npm run test:ui
```

Voor WebKit kun je met `ATLAS_WEBKIT` een eigen browser aanwijzen.

Een nieuwe versie uitbrengen: `node release.js 0.7.0 "Wat er nieuw is"`. Dat werkt versie en controlegetallen bij, draait alle tests en maakt twee commits. Pushen doe je zelf.

Voer in een tweede terminal `node client.js day` uit. Open de repository in VS Code en pas routines.json aan. Controleer met `node client.js week`.

## Versie 0.3
Day geeft reasons, accepted en insights terug. Na vier afgeronde keuzes per routine in de vorige 56 dagen wordt de volgorde aangepast. De score weegt recente keuzes en dezelfde weekdag zwaarder. Een uitstel telt mee als niet voltooid. Dit is geen kansberekening. Zet desgewenst "personalize": false bovenin routines.json. Wrapped toont de beste maand op XP, gemiddelden en de langste reeks actieve dagen.

## Controleren

    sudo docker exec -w /seasons/app atlas-seasons node client.js day
    curl http://127.0.0.1:8791/health

   Bij succes geeft health ok en service atlas-seasons. Bij problemen kijk je in de containerlogs. Een bezette hostpoort kun je links in de poortkoppeling vervangen. Zorg dat het bestaande Atlas op 8790 ongewijzigd blijft.

## Aanpassen via VS Code

Open via Remote - SSH de map /DATA/AppData/atlas-seasons/app met het gekozen account. Bewerk routines.json. Een correcte wijziging werkt op de volgende aanvraag, bij een parsefout blijft tijdens dezelfde sessie de vorige versie actief. Herstel een fout vóór herstart. Elke routine heeft een vaste id, label, skill, targets voor druk/normaal/rustig en xp per voltooiing. effort is de inspanning van 0 tot 3. Op lichte dagen wordt hooguit één taak met effort 0 of 1 voorgesteld. Verander bestaande ids niet. Een dag kan per routine één keer XP opleveren. De database bewaart de oorspronkelijke skill en XP. Wijzigingen in JS vereisen een herstart van de app. Bewaar wijzigingen in de appmap.

Geen SSH beschikbaar? Kloon de repository lokaal en open de map met package.json in VS Code. Gebruik Node.js 24. Geen npm install nodig. Lokaal en server hebben elk hun eigen data.

    npm test
    npm start

In een tweede terminal in dezelfde map:

    node client.js day
    node client.js context busyMinutes=420 sleepMinutes=390 bodyBattery=72
    node client.js checkin routine=gym action=done
    node client.js checkin routine=build action=defer "reason=Late dienst"
    node client.js history
    node client.js week
    node client.js wrapped year=2027
    node client.js checkin routine=gym action=undo

Dit zijn echte mutaties in de gekozen omgeving. Gebruik lokaal voor voorbeelden. Het dashboard gebruikt eigen routes onder /ui, die een gekoppelde sessie vragen. De VS Code-debugconfiguratie start apart op 8792 met data/local-test. Gebruik voor die client dezelfde PORT en DATA_DIR. Test.js gebruikt altijd tijdelijke opslag. De tests verwachten de drie standaardroutines.

## API voor het ontwerpteam

Alle /v1-routes vragen Authorization met Bearer gevolgd door de inhoud van data/token. Dit willekeurige bestand wordt bij de eerste start aangemaakt. Niet delen, niet in de frontend inbouwen. Laat later een vertrouwde server de API aanroepen. Alleen GET /health is openbaar. Voor lokaal gebruik van de server kan VS Code poort 8791 doorsturen via SSH. Gebruik de client in de container als Node niet op de host staat.

| Methode en route | Inhoud |
|---|---|
| GET /v1/day?date=YYYY-MM-DD | context, lighter, week, current en voorgestelde routine-ids |
| GET /v1/week?date=YYYY-MM-DD | live doelen en oorspronkelijke snapshot indien beschikbaar |
| GET /v1/history?date=YYYY-MM-DD | keuzes en redenen in volgorde, created in UTC |
| GET /v1/wrapped?year=2027 | XP, level, lifetime, dagen, verdeling per maand, routine en skill, mijlpalen |
| POST /v1/context | JSON met optionele date en busyMinutes, sleepMinutes, energy of bodyBattery. null verwijdert een waarde |
| POST /v1/checkin | JSON met optionele date, routine, action en optionele reason. Acties accept, defer, skip, done, undo |

Datum en jaar zijn standaard vandaag en het lokale jaar. Voorbeeldbody {"date":"2026-12-14","routine":"gym","action":"accept"}. Foute invoer geeft 400, ontbrekend token 401, onbekende routine 404 en een wijziging na done zonder undo 409.

## Gedrag en beheer

- Week van maandag tot zondag. Vul busyMinutes per dag in met de totale bezette tijd zonder overlap. Vanaf 35 uur is het druk. Voor een rustige week van maximaal 15 uur moeten alle zeven dagen bekend zijn. Anders geldt normaal. De eerste momentopname van volgende week volgt vrijdag vanaf 18.00 uur zolang de service draait. Inhalen kan in het weekend. Bij opstart wordt ook de lopende week vastgelegd.
- Dagadvies wordt bij opvragen berekend. Eigen energie heeft voorrang, anders tellen Body Battery en slaap mee. Een lage waarde beperkt het aantal suggesties. Dit zijn aanpasbare spelregels. Geen medische beoordeling, getraind model of wijzigingen in je bestaande afspraken.
- De actuele laatste keuze bepaalt of een challenge meetelt. De log blijft behouden. XP telt per kalenderjaar en over alle jaren.
- Van level n naar n+1 kost 300 + 100 × (n − 1) XP, met een maximum van 3.000. Skills kosten 100 + 50 × (n − 1), met een maximum van 1.500. Deze regels staan in rules.js. Laat ze vanaf 1 januari 2027 ongemoeid, anders verspringt je level.
- Rangen: Brons, Zilver (level 10), Goud (20), Platina (28), Diamant (36), Crystal (45), Legendary (55) en Mythic (70).
- Atlas maakt elke dag een kopie van de database in data/backups. Je houdt de laatste 14 dagen en één kopie per maand, tot een jaar terug. `node restore.js` toont de lijst, `node restore.js 2027-01-15` zet een kopie klaar die bij de volgende start wordt gebruikt. Op ZimaOS: `sudo docker exec atlas-seasons node restore.js` en daarna `sudo docker restart atlas-seasons`. Je vorige database blijft bewaard als seasons-voor-herstel-….sqlite.
- Deze kopieën staan op dezelfde schijf en bevatten geen sleutels. Kopieer voor een volledige back-up ook de map app inclusief data naar een beveiligde locatie, met gestopte container. Bewaar data en token buiten Git. Voor tokenrotatie stop je de app, verplaats je data/token en start je opnieuw.
