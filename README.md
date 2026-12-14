# Atlas Seasons

Routinechecker en jaaroverzicht voor één gebruiker. Alleen backend, Node.js 24 en SQLite.

## Upgrade naar 0.3 vanaf een draaiende 0.2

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
