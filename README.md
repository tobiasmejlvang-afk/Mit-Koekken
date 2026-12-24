# Mit Køkken · 3.2 Gratis

[Åbn Mit Køkken](https://tobiasmejlvang-afk.github.io/Mit-Koekken/)

Gem dine egne opskrifter, se hvilke retter du kan lave med det, du har, og følg ét trin ad gangen. Appen er på dansk. Søgning, billedgenkendelse, tekstlæsning, planlægning og madlavning fungerer lokalt uden login, abonnement, API-nøgle eller betaling pr. scanning.

[Hent Windows-udgaven til x64](https://github.com/tobiasmejlvang-afk/Mit-Koekken/archive/refs/tags/windows-3.2.0.zip) · [Læs Windows-vejledningen](LAES-MIG.txt)

## Hent en opskrift fra nettet

Vælg **Tilføj → Hent fra et link**, indsæt adressen til én opskrift og tryk **Hent opskrift**. Med **Gem direkte i kogebogen** oprettes opskriften med ingredienser, trin, kilde og de angivne tider og portioner. Slå valget fra for at rette en kladde først. En mulig dublet erstatter aldrig den eksisterende opskrift. Du kan også vælge **Hent opskrift** ved et søgeresultat under **Find nye opskrifter**.

I webappen sendes den offentlige adresse uden søgeparametre til en separat funktion på Supabase. Linket kræver ingen parring. Understøttede kilder omfatter Arla, Madens Verden, Mummum, Valdemarsro, Spis Bedre, DK-Kogebogen og Opskrifter.dk. Flere offentlige hjemmesider kan hentes direkte på pc'en. Hvis siden er låst eller ikke har en læsbar opskrift, kan du bruge **Indsæt tekst med kilde**.

## Nye scanningsmuligheder

Vælg **Lynscan** for en hel hylde eller **Lynscan med lup** for fire ekstra udsnit. Under **Læs håndskrift** kan du vælge en model til hele siden. Ingen billeder sendes til linktjenesten. På nettet hentes de ekstra modeller ved første brug og gemmes lokalt, hvis browseren har plads. Windows-pakken har dem med. Gennemgå resultater og kontrollér mængder, tidsangivelser og temperaturer mod kilden.

## Kom i gang

1. Vælg **Tilføj opskrift**. Brug kamera, billeder, PDF, indsat tekst, diktering eller **Skriv selv**. Du kan vælge **Vis eksempler** på en tom forside. De seks opskrifter er mærket, og billederne er illustrerende AI-fotos.
2. Sammenlign det læste med kilden. Kontrollér brøker, mængder, intervaller og ovntemperatur. Skriv manglende tal fra kilden. Et usikkert tal kan stå åbent. Kladder fra editoren ligger i kogebogen.
3. Vælg forsidebillede og eventuelt billeder under hvert trin. Billeder fra JPEG, PNG eller WebP kan beskæres og lysnes. Originalerne fra fotoeditoren følger med i backup. Scannede sider gemmes som arbejdsbilleder.
4. Åbn **Køleskab**. Tryk på **Scan køleskab**, tag et billede, og vælg **Genkend råvarer**. Saml gentagne observationer, afvis fejlaflæsninger og angiv, hvor meget der faktisk er tilbage. En mælkekarton på en liter kan være næsten tom. Ubekræftede mængder står under **Tjek hjemme** og reducerer ikke indkøbsbehovet.
5. Find en ret under **Hvad kan jeg lave?**, eller søg fx efter *stærk pasta med kylling under 30 minutter uden svampe*. Fjern et søgeord ved at trykke på det. Vælg personer og **På listen**. Tryk på mængden for at se regnestykket.
6. Planlagte måltider tælles sammen på indkøbslisten. Lageret ændres først, når du bekræfter et forbrug. En låst ret forbliver i madplanen ved ombytning. Vælg **Køleskabsdomino** for at planlægge ud fra fælles varer.
7. I **Start madlavning** kan du have flere timere. Du skal holde appen åben for besked. Ved genstart beregnes tiden igen ud fra sluttidspunktet. Når retten er færdig, kan du gemme rester, smagsnote og foto. **Min version** bevarer originalen.

### Køkkenchefen

- **Håndskrift**. Vælg **Tjek håndskrift eller tryk linje for linje**. Håndskrift aflæses to gange, trykt tekst én gang. Ved uenighed kan du forstørre fotoet, vælge et forslag eller skrive selv. Godkend eller udelad hver linje. Tilføj oversete linjer, og tjek også ens svar, især ½ og 1½, tsk. og spsk., grader og tider.
- **Bedste match i dit køkken**. Filtrér kogebogen og vælg, hvor mange der skal spise. Sammenlign op til tre forslag, se mangler og tjek mængder. Opskrifterne i hele listen er stadig tilgængelige. Antallet i sammenligningen ændrer ingen gemt opskrift.
- **Find nye opskrifter**. Et separat indeks med 24 danske opskriftslinks kan gennemsøges lokalt. Når du åbner en kilde, kræver det net. Ved **Søg videre på nettet** får den valgte søgetjeneste dit søgeudtryk, når du åbner linket. Lad private oplysninger blive ude af søgefeltet.

### Find råvarer uden etiketter

- Brug **Nærbillede** til én slags frugt, grønt eller en mejerivare ad gangen. Fyld billedet med varen i godt lys. Tjek for genskin, mørke og utydelige detaljer før du går videre. Du kan vælge op til otte fotos.
- Vælg **Flere varer** til en hylde eller skuffe. Ved emballage kan du slå **Læs også etiketter** til. Det tager ekstra tid. **Læs etiketter lokalt** kan bruges til ren tekstgenkendelse.
- Ingen nye fund er valgt på forhånd. Tryk på navnet under billedet for at se området. Hvis der mangler en vare, vælg **Undersøg én vare på fotoet**, tryk på den og tilpas rammen. Ret eventuelle fejl, markér de varer, du vil gemme, og tryk på **Bekræft udvalg**. Appen kan tage fejl og overse varer, især på en fyldt hylde.
- Billedgenkendelsen er gratis og indbygget. Første hentning indeholder cirka 26 MB ekstra modeldata og programfiler til offlinebrug. Det første billede kan tage lidt længere tid. Fotos fra den lokale køleskabsscanner sendes ikke til en AI-tjeneste og gemmes ikke sammen med lagervarerne. Bekræftede lagervarer indgår i almindelig synkronisering, hvis den er slået til.

### Installer på Windows, tablet og mobil

Åbn linket øverst i Edge eller Chrome. Vent, til sidefoden viser **Klar offline**. Brug installationsikonet i adresselinjen eller menupunktet til installation som app. I Chrome på Android findes installation typisk under **Føj til startskærm**. Åbn i en normal browserprofil. Hvis du skifter browser, adresse eller enhed, har du en separat lokal kogebog.

Til en privat pc med egen server skal du udpakke hele ZIP-filen og dobbeltklikke **Start Mit Koekken.cmd**. Den bruger Node.js 24 fra systemet eller en tilgængelig lokal Codex-runtime. Installér om nødvendigt [Node.js](https://nodejs.org/). Du kan også køre `node server/start.mjs` og åbne [den lokale app](http://127.0.0.1:4173/). Lad servervinduet stå åbent. Genstart via samme fil.

En ny udgave kan opdatere ikonet i browserens cache før ændringen ses på styresystemets startskærm. Behold appen installeret, og undlad at rydde browserdata. Eksportér altid først, hvis du vil skifte adresse eller browserprofil.

Den lokale server kan også bruges fra tablet og telefon via privat HTTPS. Se [servervejledningen](README-SERVER.md) om adgangskode, certifikater, en valgfri model og den manuelle synkronisering på dit eget netværk.

## Dine data

Alt gemmes som udgangspunkt på denne enhed i IndexedDB. I **Indstillinger → Data og backup** kan du eksportere en samlet, ukrypteret JSON-fil med fotos, lager, indkøb, opskrifter, kladder, indstillinger og timere. Gem filen privat. Ved gendannelse viser appen først indholdets omfang. Den kontrollerer formatet og gemmer en kopi før overskrivning. De fem seneste lokale kopier kan også gå tabt, hvis browserdata slettes. Tag en separat filkopi regelmæssigt.

### Forbind dine enheder

Udgaven på GitHub Pages og Windows-pakken er forbundet til en privat husstand på Supabase i Frankfurt. Din køkkenkode er personlig. Den følger aldrig med et offentligt download. Alle med koden kan læse og ændre hele den fælles kogebog. Andre husstande kan bruge appen lokalt eller [opsætte deres egen database](supabase/README.md).

1. Åbn først den enhed, som indeholder den kogebog du vil dele. Har du forskellige kogebøger på flere enheder, så eksportér en backup fra hver, før du forbinder dem.
2. Tryk på **Forbind enheder** nederst eller vælg **Indstillinger → Forbindelser og privatliv**. Vælg **Vælg kodefil**, og åbn din private tekstfil. Du kan også indsætte hele koden. Tryk på **Slå automatisk synkronisering til**.
3. Vent på **Synkroniseret**. Gentag med den samme kode i hver anden browserprofil. På en tom enhed hentes den gemte kogebog automatisk. Ved forskelligt indhold skal du vælge den ønskede kopi. Luk ældre faner, når du går i gang.
4. Ved opgradering fra tidligere versioner kan du vælge **Opdatér nu** ved beskeden om en ny version. Færdiggør en aktiv madlavning først. Brug fortsat samme adresse og browserprofil. Windows-udgaven skal pakkes ud i en ny mappe, og den gamle lokale server lukkes før opstart.

Når automatisk synkronisering er aktiv, sendes en krypteret kopi efter lokal lagring. Appen tjekker ved tilbagevenden til fanen, ved ny forbindelse og cirka hvert 35. sekund i en synlig fane. Lad appen stå åben, indtil dine seneste ændringer er synkroniseret. Ved samtidige rettelser stopper overførslen, indtil du har sammenlignet kopierne. Vælg én hel udgave. Den fravalgte bevares i den lokale historik. Gem en separat fil, hvis du vil kombinere oplysninger fra begge. Gå til forbindelser for at afbryde på enheden. Afbrydelse sletter ikke data på andre enheder eller i skyen. Brug kun en privat browserprofil. Lagring under samme webdomæne deles på tværs af webstedets undermapper.

## Hvilke funktioner bruger nettet?

- Søgning, genkendelse af ingredienslinjer, portionsberegning, danske etiketter, lokal tekstgenkendelse, PDF-læsning og forslag til madplan kører i browseren. Dårlige fotos og håndskrift kan give fejl. Madplaner og opskriftsforslag bruger ordlister, beregninger og opskriftsskabeloner. Kontrollér altid forslag før brug.
- Appen læser først tekstlaget i PDF-filer. En scannet side kan kræve tid og ledig hukommelse. Prøv færre sider ad gangen ved problemer.
- Linkimport kræver internet. Indsatte tekster, scanning med lokale modeller og din kogebog kan bruges offline.
- GitHub Pages bruger kun den indbyggede billedlæser på enheden. På en [privat pc-server](README-SERVER.md#valgfri-billedhjælp-på-egen-pc) kan du frivilligt sætte en lokal Ollama-model op. Det kræver ny godkendelse af hvert sæt billeder. Vælg enhedens egne funktioner, hvis pc’en er slukket. Gemte opskrifter og kladder kan indgå i backup og synkronisering. Appen vurderer ikke madens sikkerhed. Browserens diktering og stemmestyring kan sende lyd til browserleverandøren efter dit valg. Funktionerne afhænger af enheden.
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

Designpakken leverer appens logo med den åbne kogebog og gryden, ikoner, illustrationer, farver og grundstilarter. Skrifterne Fraunces og DM Sans distribueres med OFL-licenser i `public/fonts`. Ikonerne bruger [Lucide](https://lucide.dev/) og Feather med licens i `public/icons`. Tekstgenkendelse bruger [Tesseract.js lokalt](https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md) og dansk tessdata med licenser i `public/ocr`. PDF understøttes af [PDF.js](https://mozilla.github.io/pdf.js/). Se [PWA-installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable) og [Playwright-emulering](https://playwright.dev/docs/emulation).

Lokal billedgenkendelse bruger [Smart Fridge YOLO11n](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n), [MobileNet V2](https://github.com/onnx/models/tree/main/validated/vision/classification/mobilenet) tilpasset med [Grocery Store Dataset](https://github.com/marcusklasson/GroceryStoreDataset) og [ONNX Runtime Web](https://onnxruntime.ai/docs/get-started/with-javascript/web.html). Se [modelbeskrivelse, træning og test](training/README.md) og [licenser](https://tobiasmejlvang-afk.github.io/Mit-Koekken/vision/info.html).

