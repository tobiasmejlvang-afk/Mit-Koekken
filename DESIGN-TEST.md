# Mit Køkken · Integration af designpakken

Grundlaget er version 1.1.0, Git-revision `a842f238aec89237ffcb2c91d70569a9da89c1d8`. Ændringerne er samlet på `codex/koekkendesign`. Ingen udgivelse til produktion. Hjem, Kogebog, Køleskab, Madplan og Indkøb er bevaret.

**Status** · Alle 24 illustrationer, 72 nye ikoner, 8 mærker og 8 komponenter er set i drift. 59 automatiske test, 408 layoutprøver og 216 visninger med kontrol af betjening bestod. Ingen kendte blokerende fejl i de gennemførte prøver. Begrænsninger for fysisk udstyr og tjenester er anført nedenfor.

## Hvad er ændret?

| Arbejdsgang | Implementering | Kontrol |
|---|---|---|
| Madplan | `MealSlot` i Planning og PlanUI. En række pr. måltids-id, knap til yderligere retter samme dag, individuelle låse og ombytning. | Flere på én dag, portioner, datoer, flytning, fjernelse, fortrydelse og Køleskabsdomino. |
| Opskrift og portioner | `PortionStepper` gennem Count på detaljen og direkte i planens redigering. Samme scale og samme personantal som før. | 25 portioner, grundopskrift uden kendt antal, uændrede temperaturer og efter smag. |
| Råvarer og indkøb | `IngredientRow` i ui og Pantry. Læsevisning uden flueben og afkrydsning adskilt fra mængdeforklaring. | Grupper, noter, manuelle varer, ekstra behov, nulstilling og fortrydelse. |
| Lager | `PantryItem` i Pantry og ved eksisterende vare i scannerens bekræftelse. Åbning af vareeditor, prioritet og scanning er separate handlinger. | Dato, placering, bekræftet rest, tom pakke, usikkerhed, rettelse og sletning. |
| Hvad kan jeg lave? | `MatchBar` læser stockMatches og beregnede behov. Delvis dækning og afventende kontrol står i tekst. | Nul råvarer, fuld dækning, mangler og usikre tal fra scanning. |
| Tidsstyring | `KitchenTimer` i Cooking og CookUI. Ét visuelt ur pr. id med fælles visningstid. Alarmen bliver i main.tsx. | Pause, fortsættelse, genindlæsning, parallelle timere, genstart med selvvalgt tid og én besked pr. udløb. Formatet gemmer ikke den oprindelige varighed. |
| Tomme visninger | `IllustratedEmpty` med relevant motiv, hjælpetekst og handlinger i bog, køleskab, plan, liste og søgning. | Kilder til tilføjelse, kamera, manuel registrering, nulstilling af filtre og navigering. |
| Afslutning | `TasteNote` bruger cook.finishNote og tidligere noter fra korrekt opskrifts-id. Samlet notelængde respekterer lagringens eksisterende grænse på 250.000 tegn. | Lang kladde, foto, stjerner, restportioner, tidligere noter, to ens titler og dobbeltaktivering. |

## Ændringsoversigt

- **Fælles visning** ligger i `src/koekken/KitchenAssets.tsx`, `design.ts`, `KitchenUI.tsx`, `KitchenUI.css`, `src/ui.tsx` og `src/app.css`. Den samme sprite bruges i de nye komponenter og af de eksisterende Icon-kald. Referencer har stadig præfikset i- og følger browserens basissti. Dialogen giver fokus tilbage ved lukning.
- **Kogebog og opskrift** i `src/Book.tsx` og `src/Detail.tsx` bruger fotovalg, emneillustrationer, mærker, portionsvælger og redskaber. Ved oprettelse af Min version bliver en netop gemt smagsnote ikke tilføjet to gange.
- **Lager, indkøb og scanning** i `src/Pantry.tsx`, `src/scanner/Capture.tsx` og `src/scanner/Review.tsx` viser handlinger og status i sammenhæng. En stregkode i hjælpen henviser til tekst på emballagen. Der er ikke indført en stregkodelæser.
- **Plan og madlavning** findes i `src/Planning.tsx`, `src/Cooking.tsx` og `src/koekken/{CookUI.tsx,cook.css,PlanUI.tsx,plan.css}`. Komponenterne modtager data og handlinger fra appen. Demoens egne ure, lagertilstand og grænser er udeladt.
- **Filer** omfatter de gennemgåede WebP- og SVG-filer i `public/koekken`, `public/icons/sprite.svg` og rettede titler i fem SVG-filer i `public/brand`. Webbygningen genereres i `docs`, rodbygningen i `dist`. Sidstnævnte er som hidtil udeladt af Git. Ingen nye afhængigheder. Ingen demo, særskilt eksempelbog, katalog, Figma-ark eller designarkiv i appen.
- **Bevarelse af data** er baseret på uændret IndexedDB, datamodel, validering, beregninger i scale, needs og consume samt eksisterende synkroniseringskode. Autentificering og serverindstillinger er uændrede.

## Tilbageførsel

Mens ændringen er på en selvstændig gren, kan den eksisterende hovedgren fortsat bruges uændret. Hvis ændringen senere indarbejdes, skal du først eksportere og kontrollere en separat sikkerhedskopi fra hver enhed. Afslut aktiv madlavning. Brug Git revert på integrationscommittet i en ny gren og byg begge stier igen fra samme revision. Kontrollér offlineopgradering og datalæsning med en kopi, før en eventuel udgivelse godkendes. Bevar samme appadresse og browserprofil. Vælg den kontrollerede opdatering, når appen tilbyder den. Slet ikke browserlager, skykopi eller køkkenkode. Ved forskelle mellem enheder skal begge udgaver bevares og sammenlignes før et konfliktvalg.


## Testmiljø og afgrænsning

- Windows med Node.js 24.24.0, pnpm 11.25.0, Edge 159.0.4402.55, Playwright og axe. Tomme testprofiler, lokale servere, syntetiske oplysninger og billedtestfiler. Der er ikke åbnet en aktiv brugers kogebog, tilsluttet en rigtig husstand eller ændret produktionsdata.
- De første førprøver og billeder benyttede den uændrede 1.1.0-bygning. Installation og kompilering af den fastlåste reference fortsatte i en adskilt kopi, mens integrationen blev udført på arbejdsgrenen. Den oprindelige kode bestod 55 prøver. TypeScript fandt under arbejdet en uklar type ved tomme ordlister. Den er rettet med en eksplicit returtype.
- `pnpm install --frozen-lockfile` blev gennemført i en separat kildekopi med Windows' certifikatlager. Den første installation kunne ikke verificere pakkekildens certifikat. I arbejdskopien ville pnpm automatisk udskifte en allerede installeret pakkemappe. Prøver og bygninger brugte derfor `pnpm --config.verifyDepsBeforeRun=false test`, `pnpm --config.verifyDepsBeforeRun=false run build` og `pnpm --config.verifyDepsBeforeRun=false run pages`. Scripts, typer og låsefil er bevaret.
- Ved samtidige bygninger og diskaktivitet blev nogle lokale HTTP-prøver afbrudt med ECONNRESET. Kun testserverens ventetid for inaktive forbindelser blev ændret, til 60 sekunder. Alle kontroller af svar, oprindelse, godkendelse, fejl og filtyper er bevaret. Billedprøvens liste over tilladte ressourcer omfatter nu de præcise 24 WebP-filer og otte mærker fra typetabellerne. Kravene om samme oprindelse, GET, ingen forespørgselsparametre og ingen indsendte data er bevaret.
- Ved en lille afsluttende rettelse blev tastaturfokus ført tilbage til knappen efter lukning af en dialog. Kontrollen med Tab, Enter og Escape blev gentaget. Der blev ikke ændret i serverkode, synkroniseringsprotokol, scannerens modeller eller databasen.
- Vite advarede om størrelsen på hovedfilen og om placering af kommentarer i Zod. Bygningerne blev gennemført. Tallene nedenfor er ukomprimerede filstørrelser og antal ressourcer i appens offlinecache. De måler ikke den private synkroniseringstrafik.

### Udførte prøver

De nævnte mjs-filer køres med Node fra projektmappen. Prøver, der forventer en appadresse, fik en midlertidig lokal adresse på 127.0.0.1. En førmappe til opgraderingsprøven skal indeholde den gamle version af både dist og docs. Billeder og eksporter hører hjemme uden for arbejdsgrenen.

| Prøve | Resultat |
|---|---|
| `pnpm test` inklusive `tests/design.test.ts` | 59 af 59 bestået, ingen sprunget over. Dækker bl.a. matematik, lager, råvareord, filtre, import, scanner, lagring og lokale servere. |
| `tests/design-coverage.mjs` | Alle 24 motiver, 72 nye symboler, otte mærker og otte komponenter observeret på appens faktiske sider. Kataloget tæller ikke. Alle 167 symboler havde synlig geometri. Beskadigede fotovarianter faldt tilbage til en illustration. Data var uændrede efter navigation. |
| `tests/flow.mjs` og `tests/editor-browser.mjs` | Gennemgående import, redigering, billedbehandling, mængder, lager, indkøb, offline madlavning, egen version, eksport og gendannelse. Axe fandt ingen overtrædelser ved velkomst, opskrift og indkøb med de anvendte WCAG-regler. |
| `tests/scanner-browser.mjs`, `tests/ocr-browser.mjs` | Filer, tekst, afvist adgang, lokal genkendelse og genbrug af OCR-arbejdsproces. Kontrollér fortsat aflæste tal manuelt. |
| `tests/vision-browser.mjs`, `vision-failures.mjs`, `vision-offline.mjs` | De to eksisterende billedprøver food-01 og food-02, afbrydelse, beskadiget model, nyt forsøg, beskæring og to lokale modeller offline. En afgrænset funktionsprøve, ikke en ny præcisionsmåling af billedmodellerne. |
| `tests/design-plan.mjs`, `browser-plan.mjs`, `domain-browser.mjs` | 200 g fra to til fire blev 400 g. Med 150 g bekræftet blev købet 250 g, med ubekræftet lager 400 g og kontrolmarkering. Delt lager fratrukket én gang. Temperatur uændret. To retter på en dag, selvstændige id'er, over 24 portioner, lås, byt, fortryd, tastatur og filtre. |
| `tests/design-cook.mjs`, `kitchen-browser.mjs` | Timere, afbrydelse, stemmefunktioners brugerflade og afslutningsforløb. Alarmkald med testur. Dobbeltaktivering gav én registrering af forbrug og smagsnote på rette id. |
| `tests/design-touch.mjs` | 216 visninger. 5.604 målinger af trykflader. Ingen registrerede fejl i 44 × 44-kravet, navnekontrollen, fokus eller vandret overløb på de ni afprøvede sider. |
| `tests/browser-layout.mjs` | 408 prøver. Alle 34 normale visninger på seks bredder i lyst og mørkt tema. Nul fejl og nul eksterne kald. |
| `tests/sync-browser.mjs`, `cloud-edge.mjs`, `cloud-browser.mjs` | Adskilte profiler, lokale testtjenester, konfliktvalg i begge retninger, bortvalgt version i historikken, fotos, noter, indkøb og forældet fane. |
| `tests/design-upgrade.mjs` | Bestået på begge stier. Billeder, kladde, favoritter, låst måltid, usikker vare, timer og historik bevaret. Genindlæsning offline og gendannelse i en anden profil lykkedes uden konsol- eller netværksfejl. |

### Skærme og udstyr

Emuleret berøring ved 320 × 740 og 390 × 844 samt tablet på 924 × 1480 og 1480 × 924 CSS-pixels. Pc-visninger på 1366 × 768 og 1920 × 1080. Testene omfattede systemstyret lys og mørk visning, 100 % og 200 % grundskrift samt lange danske navne. En ændret grundskrift simulerer tekstforstørrelse og er ikke det samme som alle browseres zoomfunktioner.

Windows blev brugt til den automatiserede kørsel. Fysisk Galaxy Tab S8 Ultra, Android-mobil, S Pen, kamera, mikrofon, skærmlæser, vibration og hørbar alarm er ikke verificeret på udstyr. Kontrol af tilgængelige navne og automatiseret kontrasttest kan ikke erstatte manuel skærmlæserafprøvning. Der er ikke afprøvet en ekstern AI-tjeneste eller en levende Supabase-database.


### Bygninger og offlinecache

| Sti og måling | Før i byte | Efter i byte | Forskel i byte | Filer før → efter |
|---|---:|---:|---:|---:|
| `/` · dist | 37.221.336 | 38.940.601 | +1.719.265 | 161 → 193 |
| `/` · offline | 37.169.112 | 38.887.591 | +1.718.479 | 152 → 184 |
| `/Mit-Koekken/` · docs | 37.219.885 | 38.939.498 | +1.719.613 | 162 → 194 |
| `/Mit-Koekken/` · offline | 37.165.837 | 38.884.280 | +1.718.443 | 152 → 184 |

De 32 ekstra cachefiler er illustrationer og mærker. Symbolerne ligger i den fælles SVG. Ved opgradering blev den aktive madlavning ikke afbrudt. En ledig profil kunne vælge »Opdatér nu«. Eksporternes SHA-256 før og efter var identisk inden for hver opgraderingsprøve. Ved import i en ny profil var gemmetiden på øverste niveau den eneste tilladte forskel. De syntetiske sikkerhedskopier følger ikke med rapporten.

### Kommandoer til browserkontrol

Uddrag af de udførte kommandoer. I eksemplet står `$url` for den lokale testserver med rodbygningen, `$log` for testmappen uden for Git, og `$vite` for den isolerede udviklingsserver. Testene med egne servere vælger selv en ledig port. Kør kun med testprofiler. De to filer med justerede testforudsætninger er `tests/server.test.mjs` og `tests/vision-browser.mjs`.

```powershell
node tests/design-plan.mjs
node tests/design-cook.mjs
node tests/design-touch.mjs
node tests/design-coverage.mjs $url
node tests/flow.mjs $url "$log/flow"
node tests/editor-browser.mjs $url
node tests/scanner-browser.mjs $url "$log/scanner"
node tests/ocr-browser.mjs
node tests/vision-browser.mjs $url food-01 food-02
node tests/vision-offline.mjs $url
node tests/vision-failures.mjs $url
node tests/browser-plan.mjs $vite
node tests/domain-browser.mjs $vite
node tests/kitchen-browser.mjs
node tests/sync-browser.mjs
node tests/cloud-edge.mjs
node tests/cloud-browser.mjs
$env:QA_WIDTHS="320,390,924,1480,1366,1920"
$env:QA_SHOTS="none"
node tests/browser-layout.mjs $url "$log/layout"
node tests/design-upgrade.mjs ../../work/mk-design/baseline --shots ../../work/mk-design/billeder
node tests/design-upgrade.mjs ../../work/mk-design/baseline --shots ../../work/mk-design/billeder --dist-only
```

Den sidste kommando gentog prøven efter den afsluttende genbygning til roden. Ved en ny kørsel skal førmappen og billedmappen pege på de tilsvarende lokale mapper. De 11 billedpar omfatter Hjem, Kogebog, opskrift, Køleskab, match, Madplan, Indkøb, madlavning, smagsnote, mobil og tablet i mørk tilstand.

## Hvor vises grafikken?

Alle id'er følger Indhold.json. Mapperne og de typesikre tabeller i `src/koekken/design.ts` adskiller illustrationer, symboler og mærker, selv når de har samme navn. Nye funktionsikoner vises på eksisterende handlinger eller som hjælp. Billeder fra designpakken gemmes aldrig i kogebogen.

### Illustrationer

Trinfotos har første prioritet i deres trin. Ellers bruges billedet fra opskriften. Ugyldige varianter springes over. En titel eller en tom samlings navn kan udløse et af nedenstående motiver. Brugeren ser bogen, når der ikke er et sikkert motiv. Ord efter »uden« bruges ikke som motiv. Sammensatte ord, der ikke er i tabellen, fx svampetærte, kan få det neutrale bogmotiv.

| Motiv | Placering eller eksempel |
|---|---|
| `pot` | Gryde, fx suppe eller simreret uden foto |
| `book` | Tom kogebog, ny forside eller neutralt motiv når der mangler et foto |
| `basket` | Tom indkøbsliste |
| `scale` | Versionsændring, vareeditor og mængdeforklaring |
| `board` | Snitning eller skærebræt |
| `bowl` | Røreskål ved kagedej eller bagning |
| `fridge` | Tomt køleskab |
| `plan` | Tom madplan |
| `leftovers` | Restportioner efter madlavning og retter med rester |
| `pantry` | Kolonialvarer i skabet, lager og tomme match |
| `timer` | Aktivt minutur |
| `pasta` | Pasta og spaghetti |
| `basil` | Basilikum og basilikumpesto |
| `pan` | Spejlæg eller pandestegning |
| `rolling-pin` | Mørdej, tærtedej og butterdej |
| `butter` | Smør, mælk og mejeri |
| `pie` | Tærter |
| `coffee` | Kaffe og espresso |
| `tomato` | Tomat og tomatsalat |
| `lemon` | Citron og citronfromage |
| `bread` | Brød og surdej |
| `carrot` | Gulerødder |
| `chilli` | Chili og chiliolie |
| `mushroom` | Champignon og svampe |

### Mærker

På kompakte opskriftskort har favorit og personlig version forrang for smag og tid. Advarsler i lager og match går forud for positive mærker. Ved begrænset plads vises status som tekst. Brug af knappen til i morgen fastsætter ingen holdbarhed.

| Mærke | Betingelse |
|---|---|
| `favorite` | Markeret favorit |
| `my-recipe` | Henvisning til en anden original via originalId |
| `quick` | Hurtigfilteret, kendt tid på højst 30 minutter |
| `spicy` | Samme regel som ved søgning efter stærk |
| `use-first` | Markeret, bekræftet positiv rest |
| `stock` | Bekræftet positiv rest med enhed |
| `check-home` | Rest eller enhed kræver kontrol |
| `box` | Forslag om at tilføje en ret på en tom plads i morgen |

### Funktionsikoner

| Symbol | Tilknytning |
|---|---|
| `scan-fridge` | Køleskab og valg af foto |
| `scan-recipe` | Scan opskrift |
| `scan-barcode` | Hjælp om stregkoder og tekst, uden stregkodelæser |
| `scan-focus` | Nærbillede |
| `check-label` | Læs også etiketter |
| `pantry` | Skab |
| `freezer` | Fryser |
| `leftovers` | Gem og afslut med rester |
| `use-first` | Prioritet på lager |
| `best-before` | Dato på emballagen |
| `portion` | Portionsvælger og aktiv tilberedning |
| `taste-note` | Smagsnote ved afslutning |
| `recipe-copy` | Min version |
| `book-add` | Tilføj opskrift |
| `book-heart` | Favoritfilter |
| `match-recipe` | Hvad kan jeg lave? |
| `meal-plan` | Madplan |
| `lock-meal` | Låst måltid |
| `domino` | Køleskabsdomino |
| `swap-meal` | Byt ret |
| `basket-add` | På listen eller Tilføj vare |
| `shopping-list` | Indkøbsliste |
| `check-home` | Usikker lagerbeholdning eller indkøbsbehov |
| `timers` | Ny timer |

### Køkkengrej og råvarer

Køkkengrej vises ved ord i trinteksten i opskriften og i aktiv madlavning. Der vises højst tre forskellige symboler pr. trin. Råvareikoner findes ved ingredienser, på lager og i indkøb. Et navn uden entydigt match får et neutralt symbol. Tabellerne er visuelle og har ingen indflydelse på mængder, søgning eller beholdning.

| Ord eller handling i trin | Symbol | Råvare | Symbol |
|---|---|---|---|
| Kokkekniv | `knife` | Tomat | `tomato` |
| Skærebræt | `cutting-board` | Chili | `chilli` |
| Piskeris | `whisk` | Hvidløg | `garlic` |
| Kagerulle | `rolling-pin` | Løg | `onion` |
| Paletkniv | `spatula` | Citron | `lemon` |
| Suppeske | `ladle` | Champignon | `mushroom` |
| Stegepande | `frying-pan` | Broccoli | `broccoli` |
| Ovn | `oven` | Peberfrugt | `pepper` |
| Kogeplade | `stove` | Kartoffel | `potato` |
| Mikroovn | `microwave` | Avocado | `avocado` |
| Airfryer | `air-fryer` | Ærter | `peas` |
| Blender | `blender` | Krydderurter | `herbs` |
| Røremaskine | `stand-mixer` | Bær | `berries` |
| Målebæger | `measuring-jug` | Brød | `bread` |
| Måleske | `measuring-spoon` | Ost | `cheese` |
| Rivejern | `grater` | Smør | `butter` |
| Dørslag | `colander` | Pasta | `pasta` |
| Røreskål | `mixing-bowl` | Ris | `rice` |
| Ælt dejen | `knead` | Kylling | `chicken` |
| Lad simre | `simmer` | Rejer | `shrimp` |
| Rør rundt | `stir` | Olie | `oil` |
| Grill | `grill` | Salt | `salt` |
| Ovnhandske | `oven-mitt` | Honning | `honey` |
| Minutur | `kitchen-timer` | Chokolade | `chocolate` |


### Kontrol af leverancen

Udgangspunktet er kontrolleret mod GitHub. Startvejledning, indholdsfortegnelse, integrationsvejledninger, oversigtsark og interaktivt katalog blev gennemgået i en separat mappe. Efter fletning med pakkens `03-App/flet-ikoner.mjs` blev XML, stier, id’er og oprindelige symboler kontrolleret. Ved gentagelse forblev antallet 95 + 72 = 167. Den udpakkede designpakke og browserprofilerne ligger uden for projektet.

En komplet filoversigt kan også hentes med `git diff --name-status a842f238aec89237ffcb2c91d70569a9da89c1d8 HEAD` fra integrationsgrenen. Den særskilte rapportpakke indeholder billedsammenligning, filoversigt, observerede placeringer, layoutmålinger og axe-resultater.
