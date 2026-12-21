# Mit Køkken 3.0 Gratis

## Sådan bruger du nyhederne

- Åbn **Kogebog → Bedste match i dit køkken**. Filtrér først på de retter, du vil sammenligne. Vælg evt. antal personer. Du får op til tre forslag fra din egen kogebog med mangler og usikre mængder. Hele listen står stadig nedenunder.
- Åbn **Køkkenchefen → Find en ret** for idéer med udgangspunkt i det, du skriver. Prøv fx »pølser, bacon og pasta«. Vælg **Prøv igen** for flere forslag, så længe der er nye kombinationer.
- Under **Find nye opskrifter** kan du søge i 24 danske opskriftslinks uden at sende din tekst ud af appen. Eksterne søgeresultater åbnes kun, når du selv vælger en side. Stikord kan ikke afgøre, om en opskrift udelader en bestemt ingrediens.
- Åbn **Billeder og PDF**, vælg en til tre sider og fold **Tjek håndskrift eller tryk linje for linje** ud. Med håndskrift læser enheden to gange med forskellig lysstyrke. Hvis læsningerne er forskellige, vælger du selv eller skriver den rigtige tekst. Kontrollér brøker, skeer, tider og grader, også når forslagene er ens. Du kan forstørre billedet, indsætte en linje og udelade fejllæsninger. Gennemgå opskriften før du gemmer.
- Ved **Scan køleskab** giver appen råd om billedet. Vælg en hylde eller et nærbillede. Tjek forslag og mulige dubletter. Markér selv varerne, angiv den faktiske rest og gem. En ukendt rest tæller ikke som en bekræftet mængde.
- På **Indkøb → Tjek hjemme** kan du vælge **Nok hjemme** eller **Mangler**. Tryk på samme svar for at nulstille det. En ændring af behov eller lager kan kræve et nyt svar. Ret den faktiske rest i lageret. Et svar ændrer hverken restmængde eller forbrug.

## Gratis brug og data

Den almindelige tekstlæsning, billedgenkendelse, lokale søgning og planlægning kører i browseren. Åbn først appen med internet og lad den hente offlinefilerne. Brug samme adresse og browserprofil. GitHub Pages og en lokal server har hver deres browserlager.

Køkkenchefen på GitHub Pages kan bruges med pc'en slukket. Der kræves intet betalt AI-abonnement eller privat modelnøgle. Præcisionen afhænger af blandt andet lys, skrift og motiv. En manglende eller forkert aflæsning kan altid rettes manuelt. Mikrofonen kan bruge browserleverandørens tjeneste efter eget valg. Linkimport kræver en forbindelse. Synkronisering, hvis du har forbundet enheder, kan overføre gemte data inklusive fotos. Beskyt køkkenkoden og dine eksportfiler.

På en privat server er en lokal billedmodel et valgfrit supplement. Den er slået fra fra starten og kræver en særskilt opsætning samt samtykke ved hver sending. Kun de valgte, genkodede udsnit sendes til din egen Mit Køkken-server. [Servervejledningen](README-SERVER.md) beskriver aktivering, deaktivering og måling med egne facitdata. Den gamle eksterne modelrute er lukket.

## Opdatering og tilbagevenden

1. Eksportér gerne en privat kopi på begge enheder under **Indstillinger → Data og backup**. Opbevar filerne hver for sig. De kan indeholde ukrypterede billeder og personlige noter.
2. Afslut madlavning, import og igangværende lagring. Åbn den sædvanlige adresse med internet. Vælg at opdatere ved beskeden **Ny version klar**, eller luk alle appens vinduer og åbn igen. Ikonet på startskærmen kan være forsinket af systemets cache. Lad appen og dens browserdata blive på enheden.
3. Ved en synkroniseringskonflikt skal du sammenligne begge kopier, herunder billeder, og gemme dem særskilt før et valg. Valget gælder hele køkkenet.
4. Ved behov for tilbagerulning kan vedligeholderen tilbageføre udgivelsescommittet i Git og genudgive de tidligere Pages-filer med uændret adresse. På Windows kan den tidligere programmappe genstartes med samme adresse, profil og lokale serverindstillinger. Bevar nyere brugerdata. Undgå at importere en ældre kopi oven i aktive data, da en gendannelse kan synkroniseres.

## Kode og kontrol

| Område | Hvor det ligger |
| --- | --- |
| Logo C og ikoner | `public/brand`, `public/icons/sprite.svg`, `public/koekken/ai.svg`, `src/koekken/KitchenBrand.*` |
| Opskriftskort og billeder | `src/Book.tsx`, `src/Photos.tsx`, `src/koekken/design.ts`, `public/koekken` |
| Indkøb og svar | `src/Pantry.tsx`, `src/koekken/CheckAtHome.tsx`, `src/main.tsx` |
| Søgning, scanner og gennemgang | `src/koekken/ai`, `src/Detail.tsx`, `src/Import.tsx`, `src/scanner` |
| Privat pc og forbindelser | `server/kitchen`, `server/start.mjs`, `src/Connection.tsx`, `src/Settings.tsx` |
| Test med fiktive data | `tests/design-*.mjs`, `tests/gratis-browser.mjs`, `tests/kitchen-*.test.mjs` |

Brug projektets Node.js 24 og pnpm 11. De nye browserprøver anvender isolerede Edge-profiler. Kør fra projektroden efter installation af de låste afhængigheder.

```sh
pnpm test
pnpm build
pnpm pages
node tests/design-brand.mjs
node tests/gratis-browser.mjs
node tests/design-plan.mjs
node tests/design-cook.mjs
node tests/design-touch.mjs
node tests/cloud-edge.mjs
node tests/cloud-browser.mjs
node tests/auto-sync-browser.mjs
node tests/cloud-resilience.mjs
```

Brug den lokale server og en separat mappe med begge tidligere bygninger til `tests/design-coverage.mjs` og `tests/design-upgrade.mjs`. Se [de tidligere designprøver](DESIGN-TEST.md) for kald og testmiljø. Brug en separat testprofil uden private data eller køkkenkode. Tests af modellen anvender aftalte testsvar. De måler ikke træfsikkerheden på familiens billeder.
