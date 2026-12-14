# Atlas Seasons

Routinechecker en jaaroverzicht voor één gebruiker. Alleen backend, Node.js 24 en SQLite.

## Starten op ZimaOS

Kies één van de volgende routes.

- Als app met tegel kun je docker-compose.yml importeren in de App Store. Open de containerterminal en controleer met `cd /seasons/app && node client.js day`.
- Via de hostterminal kun je het meegeleverde script gebruiken. Het controleert of atlas-seasons al bestaat, start zo nodig de container en test dagadvies en Wrapped. Deze route garandeert geen dashboardtegel.

```sh
curl -fsSL https://raw.githubusercontent.com/VinceWeening/Atlas-Seasons/main/start.sh -o start.sh
sudo sh start.sh
```

De Compose-installatie kopieert een ingebouwde momentopname van de broncode bij de eerste start. Een Git-push verandert geen draaiende installatie. Voor wijzigingen in de live code open je /DATA/AppData/atlas-seasons/app via Remote SSH. Plaats geen database, token of persoonlijke gegevens in Git.

## Lokaal ontwikkelen

```sh
git clone https://github.com/VinceWeening/Atlas-Seasons.git
cd Atlas-Seasons
node --test
node server.js
```

Voer in een tweede terminal `node client.js day` uit. Open de repository in VS Code en pas routines.json aan. Controleer met `node client.js week`.

## Versie 0.2
Gebruik voor een nieuwe installatie docker-compose.yml of start.sh. De eerdere v0.1-instructies hieronder beschrijven dezelfde configuratie. Eén installatie per server. Een bestaande v0.1 wordt door het script gestart en gecontroleerd, niet overschreven. Voor een handmatige upgrade stop je de app, maak je een kopie van app, vervang je store.js en test.js in app vanuit de ZIP en start je opnieuw. Bewaar data en routines.json.
Day geeft reasons, accepted en insights terug. Na vier afgeronde keuzes per routine in de vorige 56 dagen wordt de volgorde aangepast. De score weegt recente keuzes en dezelfde weekdag zwaarder. Een uitstel telt mee als niet voltooid. Dit is geen kansberekening. Zet desgewenst "personalize": false bovenin routines.json. Wrapped toont de beste maand op XP, gemiddelden en de langste reeks actieve dagen.
# Atlas Seasons · backend 0.2

Alleen JSON. Geen frontend, geen cloudaccount, geen externe API-kosten. Eén gebruiker. De app verzamelt nog niets uit Garmin, Google of Hevy. De tijdzone is Europe/Amsterdam.

## ZimaOS

1. Importeer docker-compose.yml via App Store → Eigen app installeren → Compose importeren. De YAML bevat de broncode gecomprimeerd en haalt alleen het officiële Node 24 Alpine-image op. Het ZIP-bestand is dezelfde leesbare broncode en hoeft niet op de server te worden uitgepakt.
2. Controleer vóór installatie de map /DATA/AppData/atlas-seasons, poort 8791 en de gebruiker. De standaard UID en GID voor nieuwe bestanden zijn 1000. Gebruik desgewenst de numerieke waarden van je eigen serveraccount (id -u en id -g). Gebruik geen root. De container maakt bij de eerste start de submap app aan. Geef een lege, aparte map op. Bestaande bestanden in app worden overgeslagen, ook bij herimport.
3. Behoud de binding 127.0.0.1:8791. De tegel is een achtergrondservice. Open de terminal van de container en voer uit:

    cd /seasons/app
    node client.js day
    node client.js week

   Via een SSH-terminal op ZimaOS werkt ook:

    sudo docker exec -w /seasons/app atlas-seasons node client.js day
    curl http://127.0.0.1:8791/health

   Bij succes geeft health ok en service atlas-seasons. Bij problemen kijk je in de containerlogs. Een bezette hostpoort kun je links in de poortkoppeling vervangen. Zorg dat het bestaande Atlas op 8790 ongewijzigd blijft.

## Aanpassen via VS Code

Open via Remote - SSH de map /DATA/AppData/atlas-seasons/app met het gekozen account. Bewerk routines.json. Een correcte wijziging werkt op de volgende aanvraag, bij een parsefout blijft tijdens dezelfde sessie de vorige versie actief. Herstel een fout vóór herstart. Elke routine heeft een vaste id, label, skill, targets voor druk/normaal/rustig en xp per voltooiing. effort is de inspanning van 0 tot 3. Op lichte dagen wordt hooguit één taak met effort 0 of 1 voorgesteld. Verander bestaande ids niet. Een dag kan per routine één keer XP opleveren. De database bewaart de oorspronkelijke skill en XP. Wijzigingen in JS vereisen een herstart van de app. Werk eigen wijzigingen bij in de map, importeren van dezelfde YAML herstelt alleen ontbrekende bestanden.

Geen SSH beschikbaar? Pak de ZIP lokaal uit en open de map met package.json in VS Code. Gebruik Node.js 24. Geen npm install nodig. Lokaal en server hebben elk hun eigen data.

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

Dit zijn echte mutaties in de gekozen omgeving. Gebruik lokaal voor voorbeelden. De VS Code-debugconfiguratie start apart op 8792 met data/local-test. Gebruik voor die client dezelfde PORT en DATA_DIR. Test.js gebruikt altijd tijdelijke opslag. De tests verwachten de drie standaardroutines.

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
- Dagadvies wordt bij opvragen berekend. Eigen energie heeft voorrang, anders tellen Body Battery en slaap mee. Een lage waarde beperkt het aantal suggesties. Dit zijn aanpasbare spelregels. Geen medische beoordeling, actieve meldingen, getraind model of automatische kalenderwijzigingen.
- De actuele laatste keuze bepaalt of een routine meetelt. De log blijft behouden. XP telt per kalenderjaar en over alle jaren, één level per 500 XP. Badges bij 1, 10, 50 en 100 voltooiingen.
- Stop voor een back-up de container tijdelijk en kopieer de volledige map app inclusief data naar een beveiligde locatie. Herstel alleen met gestopte container. Bewaar data en token buiten Git. Voor tokenrotatie stop je de app, verplaats je data/token en start je opnieuw.
