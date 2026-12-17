# Atlas Seasons op iOS

Deze map bevat drie dingen. De web-app zelf staat in `web/` en werkt zonder deze map.

| Onderdeel | Nodig | Status |
| --- | --- | --- |
| Web-app op je beginscherm | Safari, Tailscale | Werkt zonder App Store |
| Widgets via Scriptable | Gratis app Scriptable, Tailscale | Script klaar, nog niet op een iPhone getest |
| App met widgets en Live-activiteit | Mac met Xcode en een Apple-account | Code klaar, nog niet gecompileerd |

## Widgets via Scriptable

1. Installeer Scriptable en maak een nieuw script met de inhoud van `Scriptable/Atlas.js`.
2. Start het script één keer en vul het https-adres van je Atlas in.
3. Voeg een Scriptable-widget toe aan je beginscherm of toegangsscherm en kies dit script.

Scriptable kan niet afvinken vanuit de widget en kent geen Live-activiteiten. Een tik opent Atlas.

## De app bouwen

1. `brew install xcodegen`
2. Zet in `project.yml` bij `BUNDLE_PREFIX` een eigen naam, bijvoorbeeld `nl.jouwnaam.seasons`.
3. Voer in deze map `xcodegen` uit en open `AtlasSeasons.xcodeproj`.
4. Kies bij beide targets je team onder Signing & Capabilities en start de app op je iPhone.

Met een gratis Apple-account verloopt de installatie na zeven dagen. App Groups kunnen met een gratis account beperkt zijn.

- **App**: toont de web-app schermvullend en opent andere sites in Safari.
- **Widgets**: Vandaag (klein, middel, groot) en Level (klein en toegangsscherm). Vanuit Vandaag kun je afvinken of starten.
- **Live-activiteit**: start vanuit de widget, via Opdrachten of met Siri. De tijd loopt af op je toegangsscherm en in het Dynamic Island. Hiervoor is geen pushserver nodig.

## Toegang en privacy

De app en het script bewaren geen servertoken. Ze melden zich aan via Tailscale, net als de web-app. Daarvoor moet `data/access.json` op de server zijn ingesteld.

`GET /v1/widget` geeft geen agendatitels en geen notities door, want een widget kan op een vergrendeld scherm staan. De naam van een challenge staat er wel op. Het adres van je server hoort niet in deze map: de repository is openbaar.

Webmeldingen van Atlas werken in de web-app op je beginscherm, niet in deze app. Houd die web-app dus geïnstalleerd als je meldingen gebruikt.
