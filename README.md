# Mit Køkken · 1.0.1

[Åbn Mit Køkken](https://tobiasmejlvang-afk.github.io/Mit-Koekken/)

Gem dine egne opskrifter, se hvilke retter du kan lave med det, du har, og følg ét trin ad gangen. Appen er på dansk og fungerer lokalt uden login.

## Kom i gang

1. Vælg **Tilføj opskrift**. Brug kamera, billeder, PDF, indsat tekst, diktering eller **Skriv selv**. Du kan vælge **Vis eksempler** på en tom forside. De seks opskrifter er mærket, og billederne er illustrerende AI-fotos.
2. Sammenlign det læste med kilden. Kontrollér brøker, mængder, intervaller og ovntemperatur. Skriv manglende tal fra kilden. Et usikkert tal kan stå åbent. Kladder fra editoren ligger i kogebogen.
3. Vælg forsidebillede og eventuelt billeder under hvert trin. Billeder fra JPEG, PNG eller WebP kan beskæres og lysnes. Originalerne fra fotoeditoren følger med i backup. Scannede sider gemmes som arbejdsbilleder.
4. Åbn **Køleskab**. Tag flere billeder, og brug **Læs etiketter lokalt**. Saml gentagne observationer, afvis fejlaflæsninger og angiv, hvor meget der faktisk er tilbage. En mælkekarton på en liter kan være næsten tom. Ubekræftede mængder står under **Tjek hjemme** og reducerer ikke indkøbsbehovet.
5. Find en ret under **Hvad kan jeg lave?**, eller søg fx efter *stærk pasta med kylling under 30 minutter uden svampe*. Fjern et søgeord ved at trykke på det. Vælg personer og **På listen**. Tryk på mængden for at se regnestykket.
6. Planlagte måltider tælles sammen på indkøbslisten. Lageret ændres først, når du bekræfter et forbrug. En låst ret forbliver i madplanen ved ombytning. Vælg **Køleskabsdomino** for at planlægge ud fra fælles varer.
7. I **Start madlavning** kan du have flere timere. Du skal holde appen åben for besked. Ved genstart beregnes tiden igen ud fra sluttidspunktet. Når retten er færdig, kan du gemme rester, smagsnote og foto. **Min version** bevarer originalen.

### Installer på Windows, tablet og mobil

Åbn linket øverst i Edge eller Chrome. Vent, til sidefoden viser **Klar offline**. Brug installationsikonet i adresselinjen eller menupunktet til installation som app. I Chrome på Android findes installation typisk under **Føj til startskærm**. Åbn i en normal browserprofil. Hvis du skifter browser, adresse eller enhed, har du en separat lokal kogebog.

Til en privat pc med egen server skal du udpakke hele ZIP-filen og dobbeltklikke **Start Mit Koekken.cmd**. Den bruger Node.js 24 fra systemet eller en tilgængelig lokal Codex-runtime. Installér om nødvendigt [Node.js](https://nodejs.org/). Du kan også køre `node server/start.mjs` og åbne [den lokale app](http://127.0.0.1:4173/). Lad servervinduet stå åbent. Genstart via samme fil.

Den lokale server kan også bruges fra tablet og telefon via privat HTTPS. Se [servervejledningen](README-SERVER.md) om adgangskode, certifikater, en valgfri model og den manuelle synkronisering på dit eget netværk.

## Dine data

Alt gemmes som udgangspunkt på denne enhed i IndexedDB. I **Indstillinger → Data og backup** kan du eksportere en samlet, ukrypteret JSON-fil med fotos, lager, indkøb, opskrifter, kladder, indstillinger og timere. Gem filen privat. Ved gendannelse viser appen først indholdets omfang. Den kontrollerer formatet og gemmer en kopi før overskrivning. De fem seneste lokale kopier kan også gå tabt, hvis browserdata slettes. Tag en separat filkopi regelmæssigt.

### Forbind dine enheder

Udgaven på GitHub Pages og Windows-pakken er forbundet til en privat husstand på Supabase i Frankfurt. Din køkkenkode er personlig. Den følger aldrig med et offentligt download. Alle med koden kan læse og ændre hele den fælles kogebog. Andre husstande kan bruge appen lokalt eller [opsætte deres egen database](supabase/README.md).

1. Åbn først den enhed, som indeholder den kogebog du vil dele. Har du forskellige kogebøger på flere enheder, så eksportér en backup fra hver, før du forbinder dem.
2. Tryk på **Forbind enheder** nederst eller vælg **Indstillinger → Forbindelser og privatliv**. Vælg **Vælg kodefil**, og åbn din private tekstfil. Du kan også indsætte hele koden. Tryk på **Slå automatisk synkronisering til**.
3. Vent på **Synkroniseret**. Gentag med den samme kode i hver anden browserprofil. På en tom enhed hentes den gemte kogebog automatisk. Ved forskelligt indhold skal du vælge den ønskede kopi. Luk ældre faner, når du går i gang.
4. Ved opgradering fra 1.0.0 kan du vælge **Opdatér nu** ved beskeden om en ny version. Færdiggør en aktiv madlavning først. Brug fortsat samme adresse og browserprofil. Windows-udgaven skal pakkes ud i en ny mappe, og den gamle lokale server lukkes før opstart.

Når automatisk synkronisering er aktiv, sendes en krypteret kopi efter lokal lagring. Appen tjekker ved tilbagevenden til fanen, ved ny forbindelse og cirka hvert 35. sekund i en synlig fane. Lad appen stå åben, indtil dine seneste ændringer er synkroniseret. Ved samtidige rettelser stopper overførslen, indtil du har sammenlignet kopierne. Vælg én hel udgave. Den fravalgte bevares i den lokale historik. Gem en separat fil, hvis du vil kombinere oplysninger fra begge. Gå til forbindelser for at afbryde på enheden. Afbrydelse sletter ikke data på andre enheder eller i skyen. Brug kun en privat browserprofil. Lagring under samme webdomæne deles på tværs af webstedets undermapper.

## Hvilke funktioner bruger nettet?

- Søgning, genkendelse af ingredienslinjer, portionsberegning, danske etiketter, lokal tekstgenkendelse, PDF-læsning og forslag til madplan kører i browseren. Dårlige fotos og håndskrift kan give fejl. Lokale forslag bruger ordlister, beregninger og opskriftsskabeloner. Kontrollér altid forslag før brug.
- Appen læser først tekstlaget i PDF-filer. En scannet side kan kræve tid og ledig hukommelse. Prøv færre sider ad gangen ved problemer.
- Til linkimport kræves en server. Den lokale udgave læser strukturerede opskriftsdata fra offentlige hjemmesider. En tilsluttet GitHub-udgave understøtter et afgrænset udvalg af danske opskriftssider. Brug indsat tekst, hvis hjemmesiden blokerer hentning.
- En ekstern billedmodel kan foreslå varer uden læselig etiket. Den konfigureres separat i den lokale server og kontaktes kun ved aktivt valg. Appen vurderer ikke madens sikkerhed. Browserens diktering og stemmestyring kan sende lyd til browserleverandøren efter dit valg. Funktionerne afhænger af enheden.
- Gemte data kan bruges offline efter første fulde indlæsning. Når en opdatering er klar, vælger du selv tidspunktet. Færdiggør aktiv madlavning først.

## Udvikling

Kildekoden bruger TypeScript, React, Vite og IndexedDB. Brug Node.js 24 og pnpm 11. Det færdigbyggede websted ligger i `docs/`. Windows-pakken indeholder desuden `dist/` med en rodinstallation.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Brug `pnpm dev` til udvikling. API-kald videresendes til den lokale server på port 4173. `pnpm pages` bygger webudgaven til `/Mit-Koekken/` og genererer en versionsbestemt service worker. Publicér kun `docs/` via GitHub Pages. Tilpas mappenavnet både i package.json og pwa.mjs, hvis du skifter repository. Appnavnet læses fra `brand.json`.

Med installeret Edge og en kørende lokal server kan du køre `node tests/flow.mjs`, `node tests/scanner-browser.mjs`, `node tests/editor-browser.mjs`, `node tests/browser-plan.mjs` og `node tests/browser-layout.mjs`. Brug isolerede testprofiler. `tests/kitchen-browser.mjs` starter sin egen visning. `tests/sync-browser.mjs` afprøver den lokale server. `tests/cloud-browser.mjs` og `tests/cloud-edge.mjs` bruger en lokal testtjeneste.

### Komponenter og materiale

Designpakken leverer farver, fotos, bogmærket og grundstilarter. Skrifterne Fraunces og DM Sans distribueres med OFL-licenser i `public/fonts`. Ikonerne bruger [Lucide](https://lucide.dev/) og Feather med licens i `public/icons`. Tekstgenkendelse bruger [Tesseract.js lokalt](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) og dansk tessdata med licenser i `public/ocr`. PDF understøttes af [PDF.js](https://mozilla.github.io/pdf.js/). Se [PWA-installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) og [Playwright-emulering](https://playwright.dev/docs/emulation).

