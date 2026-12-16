# Atlas Seasons 0.3 · gegevens koppelen

Gebruik op ZimaOS de hostterminal. De backend heeft geen webpagina. Alleen de vrije en totale schijfruimte van het datavolume wordt standaard lokaal gemeten. Alle externe bronnen staan uit.

## Snel beginnen

1. Werk de draaiende 0.2-installatie bij met de opdrachten in de README.
2. Start één wizard per bron. Bij J/n is Enter voldoende. Je invoer blijft verborgen, ook bij het plakken van een URL. Geef nooit een sleutel, terugkeer-URL of token door in een chat of GitHub.
3. De server leest elke minuut de instellingen. Vraag na een wijziging eventueel direct een synchronisatie aan. De opdracht keert terug voordat het ophalen klaar is.

```sh
sudo docker exec -it atlas-seasons node setup.js hevy
sudo docker exec -it atlas-seasons node setup.js google
sudo docker exec -it atlas-seasons node setup.js strava
sudo docker exec atlas-seasons node client.js sync
sudo docker exec atlas-seasons node client.js sources
sudo docker exec atlas-seasons node client.js day
sudo docker exec atlas-seasons node client.js wrapped year=2026
```

Voer alleen de gewenste opdrachten uit. Vervang hevy door de bronnaam hieronder. Herhaal de wizard en kies n om een bron uit te schakelen. De historiek blijft bewaard. Instellingen zijn ook aanpasbaar via VS Code Remote SSH in /DATA/AppData/atlas-seasons/app/data/sources.json. Bewaar geldige JSON. Voorbeeldstructuur in collect/settings.js. De lokale sleutels en oauth-*.json zijn leesbaar voor het account van de service. Er is geen extra versleuteling in deze versie. Beveilig ook de back-ups. Wijzig geen instellingen tijdens een andere wizard.

## Agenda, Gmail, sport en muziek

- **google** — Maak in [Google Cloud](https://console.cloud.google.com/) een project, activeer de Google Calendar API en/of Gmail API, stel de OAuth-toestemmingspagina in en voeg bij Testing je eigen Google-account als testgebruiker toe. Maak een OAuth-client van type Desktop-app. Kies in de wizard j voor de gewenste diensten. Plak de client-ID en het clientgeheim. Gebruik bij voorkeur een aparte client voor Seasons. In testmodus kan herautorisatie na zeven dagen nodig zijn. Na toevoegen of verwijderen van een Google-dienst opnieuw toestemming regelen. Alleen uitschakelen verwijdert bestaande rechten niet. Trek oude rechten zo nodig in via je Google-account.
- **calendar** — Standaard primary. Gebruik Koppelingen → Agenda’s en abonnementen of voer extra agenda-ID's in bij calendar.ids, bijvoorbeeld ["primary","…@group.calendar.google.com"]. Gebruik geen geheime iCal-URL. Iedere 30 minuten bezette minuten van gisteren tot en met 14 dagen vooruit, in Europe/Amsterdam. Overlap telt één keer. Een als bezet gemarkeerde hele dag telt mee. Geen namen, locaties, deelnemers of inhoud. Controleer of een sport- of festivalagenda echt beschikbaarheid moet blokkeren.
- **calendar.write** — Standaard uit. Zet geplande challenges in een eigen Google-agenda met de beperkte toestemming calendar.app.created. Zet het aan via Koppelingen → Google of in de wizard en verbind opnieuw. Voeg de scope zo nodig toe op de OAuth-toestemmingspagina. Het agenda-ID staat in data/planning.json.
- **gmail** — Telt elk uur gisteren en vandaag opnieuw. Uitgaand is in:sent. Ontvangen is de benadering zonder verzonden mail, concepten, spam, prullenbak en chats. Geen wijziging van gelezen-status. Alleen aantallen komen in SQLite. De Gmail-leestoestemming is breder dan die telling omdat de metadata-scope de zoekfilters niet toestaat.
- **garmin** — Maak in Garmin Connect op de computer een [persoonlijke sleutel](https://connect.garmin.com/app/settings/personalApiToken) en vul die in. Garmin toont hem één keer. De sleutel werkt 30 dagen tot een jaar; maak daarna een nieuwe. Elk half uur de laatste 28 dagen, dus een gemiste dag wordt later aangevuld. Aantallen activiteiten, sport, meters en trainingstijd, plus stappen, slaap, slaapscore, Body Battery, rusthartslag, stress, HRV en actieve kcal. Geen routes, namen of locaties van activiteiten. Wandelen, ademhaling, meditatie en alles korter dan tien minuten tellen niet als sport. Het toegangstoken staat in data/garmin.json. Garmin geeft volgens gebruikers geen token aan servers in een datacenter of achter een VPN (garmin_network). Draai Atlas dan op je thuisverbinding.
- **strava** — Vraagt een [betaald Strava-abonnement](https://developers.strava.com/docs/getting-started/). Maak een [API-app](https://www.strava.com/settings/api) met callbackdomein 127.0.0.1. Kies of privéactiviteiten meetellen. Vul client-ID en secret in. Elk uur de afgelopen 30 lokale dagen met aantallen, sport, meters, bewegingsseconden en hoogtemeters. Geen routes.
- **hevy** — Maak een [persoonlijke API-key](https://hevy.com/settings?developer) met Hevy Pro en vul die in. Elk uur de laatste 30 dagen. Workouts, trainingsduur, sets, herhalingen en volume als positieve externe kg × reps, inclusief warming-upsets. Hevy en Strava blijven apart, ook als je dezelfde training in beide hebt. Geen automatische XP of check-in.
- **spotify** — Maak een [Spotify-app](https://developer.spotify.com/dashboard) met Web API en exact http://127.0.0.1:53682/callback als redirect URI. Client-ID volstaat voor PKCE. Elke 15 minuten hoogstens 50 recent afgespeelde nummers, ontdubbeld op afspeeltijd. Geen schatting van echte luistertijd. Bij lange downtime kunnen nummers ontbreken.

**Toestemming via browser** — Bij Google, Strava en Spotify toont de wizard een link. Open die op je eigen laptop. Zorg dat er lokaal geen andere app op poort 53682 luistert. Na akkoord verschijnt normaal een verbindingsfout op 127.0.0.1. Kopieer de volledige adresbalk met code en state direct terug in dezelfde wizard. De server hoeft niet publiek bereikbaar te zijn. Refresh-tokens worden lokaal bewaard en indien nodig vernieuwd. Bij HTTP 401 of gewijzigde scopes opnieuw verbinden.

## Stappen, slaap, Apple Health en Garmin

Kies bij voorkeur één primaire bron. Atlas telt stappentellers van verschillende apparaten niet op. Bij overlap geldt per veld eerst een handmatige contextcorrectie, daarna manual, phone, calendar, garmin, home en apple. Vandaag gaan live metingen uit Home Assistant voor. Ontbrekend is iets anders dan nul.

- **home** — Configureer een bereikbaar Home Assistant-adres zoals http://HOST:8123 zonder /api en een eigen toegangstoken. Gebruik bij voorkeur een afgeschermde verbinding. Atlas ontdekt entiteiten automatisch. Kies optioneel dagwaarden via Koppelingen → Home Assistant → Dagdashboard. Gebruik vanuit de container het LAN-adres van de server, geen localhost. Voorbeeld met fictieve sensor-ID's:

```json
{"steps":"sensor.daily_steps","sleepMinutes":"sensor.last_sleep_minutes","bodyBattery":"sensor.body_battery","restingBpm":"sensor.resting_hr","hrvMs":"sensor.hrv","stress":"sensor.stress","energyKwh":"sensor.daily_energy"}
```

Kies alleen bestaande numerieke sensoren. Gebruik dagtotalen voor stappen en verbruik, gehele minuten voor slaap en 0–100 voor Body Battery. Atlas converteert de eenheden van HA niet. Iedere 15 minuten wordt de dagstand bijgewerkt. Dit is een momentopname, geen complete reeks metingen. Controleer of het apparaat regelmatig bijwerkt. Wanneer je Garmin-waarden al in HA hebt, kunnen ze zo naar Atlas. Voor trainingen en gemiste dagen gebruik je de bron garmin hierboven. Atlas gebruikt geen Garmin-wachtwoord.

- **apple** — iPhone → Gezondheid → profielfoto → Exporteer alle gezondheidsgegevens. Pak de ZIP privé uit. Kopieer alleen export.xml naar /DATA/AppData/atlas-seasons/app/data/export.xml. Voer de wizard apple uit. Laat source leeg voor automatische selectie of vul de exacte sourceName uit het bestand in. De import controleert elk uur op een nieuw bestand. Na een geslaagde import kun je de volledige gevoelige XML weer van de server halen en apple uitschakelen. Alleen vervanging van de XML levert nieuwe data op. Geen automatische HealthKit-koppeling.
- De XML-lezer verwacht een standaard Health-export met één Record-starttag per regel. Hij verwerkt stappen, afstand lopen, actieve kcal, trainingsminuten, rustpols, HRV SDNN, gewicht en slaap. Hij kiest per dag en meetwaarde de bron met de meeste records, of één ingestelde bron. Slaapperiodes worden samengevoegd bij overlap. Segmenten eindigend vanaf 18 uur tellen mee voor de volgende dag. Dit is een benadering en kan afwijken van Apple Gezondheid. Grote bestanden kunnen tijd en RAM kosten. Geen medische interpretatie.
- **phone** — Een bestaande lokale bridge kan dagtotalen naar POST /v1/metrics sturen met de bestaande Bearer-token. Geen aparte wizard. Elke waarde overschrijft dezelfde datum en sleutel. Gebruik de backend alleen via localhost of een vertrouwde tunnel. Geef geen algemene Atlas-token aan een externe dienst. Test desgewenst met echte eigen waarden via node client.js metrics date=2026-12-14 steps=6500 sleepMinutes=450. Dit schrijft persistent.
- **manual** — Plaats een object met dagtotalen in data/daily.json en schakel manual in. Elke tien minuten controle. Per ingevoerde dag wordt het gehele object van deze bron vervangen. Gebruik dit ook voor eigen exports van studie, werk, financiën, Focus, Memory, festivals, schermtijd, reizen en andere toekomstige modules. Geen directe bank-, locatie- of socialmediakoppeling. Voorbeeld, niet automatisch geïmporteerd:

```json
{"2026-12-14":{"steps":7200,"workMinutes":300,"studyMinutes":45,"focusQuestions":10,"festivals":1,"screenMinutes":100,"spendingCents":1200}}
```

## Andere koppelingen

| Wizard | Benodigd | Gegevens |
|---|---|---|
| github | Gebruikersnaam, token optioneel | Zichtbare recente events per type per uur. PushEvent is geen commit. Maximaal 300 recente events per run. |
| immich | Serveradres zonder /api, sleutel met statistiekrechten | Aantallen foto's en video's in de bibliotheek iedere 6 uur. Geen beelden of GPS. |
| jellyfin | Serveradres, API-key, gebruikers-ID | Aantal als bekeken gemarkeerde films en afleveringen elke twee uur. Geen kijktijd. |
| weather | Breedtegraad en lengtegraad in decimalen | [Open-Meteo](https://open-meteo.com/) per drie uur. Temperatuurmaximum en neerslag van gisteren tot zes dagen vooruit. Coördinaten gaan naar deze dienst. Gebruik een stadscentrum. |
| system | Standaard actief, geen sleutel | Elk uur vrije en totale GiB van de schijf waarop Atlas-data staat. |

## Controle

GET /v1/sources geeft enabled, attempt, success, failures, error, next en rows. Tijden zijn in UTC. rows is het aantal verwerkte dagregels in de laatste succesvolle batch, ook als er geen nieuwe sportactiviteit was. POST /v1/sync start een handmatige ophaalronde voor ingeschakelde bronnen. Vermijd herhaald forceren. Bij storing blijft de eerdere data staan. Controleer success op verouderde gegevens.

- configError betekent onleesbare sources.json. config betekent een ontbrekend veld. consent betekent dat de OAuth-wizard nog nodig is.
- HTTP 403 kan rechten, abonnement of projectinstellingen betekenen. HTTP 429 wacht automatisch. network_or_storage kan op verkeerde host, certificaat of opslag wijzen.
- file of xml betekent ontbrekende of onleesbare import. JSON wijst op een verkeerd bestandsformaat of API-antwoord. unavailable betekent geen bruikbare sensoren. calendar betekent een ontbrekende of ontoegankelijke agenda. pagination betekent dat het venster niet compleet is opgehaald.
- GET /v1/day geeft metrics per bron en de samengevoegde context voor het dagadvies. GET /v1/wrapped geeft collected per bron plus steps met bronprioriteit. Sommeer geen momentopnames. Alleen dagen tot en met vandaag tellen mee. Oude kalenderprognoses kunnen afwijken van werkelijk bestede tijd.
- Er is geen automatische verwijdertermijn. De lokale database bevat persoonlijke dagwaarden en voor Spotify en GitHub technische sleutels voor ontdubbeling. Uitschakelen stopt toekomstige pulls. Verwijder een OAuth-token lokaal en trek de toestemming bij de dienst in om de toegang te beëindigen. Bewaar je lokale data en oude back-upmappen privé.

## Diagnose 0.3.1

Voer op de host `sudo docker exec atlas-seasons node client.js diagnose` uit. Dit probeert alleen ingeschakelde Gmail-, Home Assistant- en Jellyfin-bronnen opnieuw. Alleen de namen en statuscodes verschijnen. Een 401 van Jellyfin betekent dat de aanvraag werd geweigerd. Controleer serveradres en sleutel via de lokale wizard.

Bij home_token of home_url controleer je de wizard home. Vanaf 0.5 is sensorkeuze optioneel. Met `sudo docker exec -it atlas-seasons node setup.js sensors` vraag je beschikbare sensoren op en selecteer je lokaal op nummer. Voeg all toe voor alle sensor-ID's. De lijst blijft lokaal. Bij home_mapping bevat de bestaande lijst een ongeldige koppeling. Corrigeer de JSON via setup.js home. Gmail probeert bij een onleesbaar lijstantwoord opnieuw zonder veldfilter. Blijft de respons ongeldig, dan volgt gmail_response en blijven vorige waarden staan.
