# Server og private forbindelser

Appens server kan køre direkte fra den byggede mappe med Node.js 24. Kør `node server/start.mjs`, og åbn [Mit Køkken lokalt](http://127.0.0.1:4173/). Brug samme adresse hver gang. Browseren skelner mellem 127.0.0.1, localhost, forskellige porte og HTTP eller HTTPS. Eksportér en fil under **Indstillinger → Data og backup** før adresseskift, og gendan den ved den nye adresse.

Standardopsætningen lytter kun på pc’en. Linkimport kører ved aktivt valg. Pc-modellen og manuel deling er slået fra. Når offlinefilerne er på plads, kan du fortsætte med gemte opskrifter og lokale scanninger, også hvis pc’en er slukket.

## Sådan slår du frivillige tjenester til

Kopiér `.env.example` til `.env` ved siden af `package.json`, udfyld kun de ønskede felter, og genstart serveren. Del aldrig `.env`, `.bk-data`, private certifikatnøgler eller din backupfil med andre. Disse filer hører ikke hjemme i `dist`, `public`, Git eller en pakke til andre brugere.

### Manuel synkronisering for én husstand

Denne indstilling gælder den lokale pc-server. Brug [vejledningen til automatisk synkronisering](README.md#forbind-dine-enheder) for Supabase.

1. Opret en tilfældig nøgle ved at køre `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` i en privat terminal. Angiv værdien i `BK_SYNC_TOKEN`. Alle med nøglen og adgang til serveren kan læse og erstatte hele den delte kopi.
2. Vælg **Indstillinger → Forbindelser og privatliv**, indtast nøglen og vælg **Sammenlign kopier**. Appen husker sidste gennemførte tidspunkt på enheden. Nøglen gemmes ikke af appen.
3. Vælg **Send enhedens kopi til serveren** første gang. Gør det samme på en anden enhed, men vælg der **Brug serverens kopi her**. Du skal selv starte sammenligningen, også efter offlineændringer.
4. Ved forskelle vises begge versioner, herunder ændrede noter. Vælg én hel kopi. Hent evt. en fil med den anden først. Den fravalgte kopi gemmes i lokal historik. Du kan bagefter hente en fil fra historikken og overføre en enkelt note manuelt. De fem seneste lokale kopier bevares. Samtidige serverændringer afvises med krav om ny sammenligning.

Manuel synkronisering bruger hele appens data i JSON, inklusive originalfotos med eventuelle metadata, kladder, aktive timere og personlige valg, højst 192 MiB pr. anmodning. Serveren skriver den aktuelle og den forrige ukrypterede kopi i `.bk-data/state.json` og `.bk-data/previous.json` med filudskiftning efter fuld skrivning. Beskyt mappen med din pc-konto og diskbeskyttelse. Brug én serverproces. En afbrudt skrivning kan efterlade `.bk-data/writing.lock`. Stop først alle serverprocesser, gem en separat kopi af mappen, og fjern kun den efterladte låsefil, hvis serveren fortsat melder, at den er optaget.

### Tablet og mobil over privat netværk

En telefon kan bruge pc’ens server med en fast privat netværksadresse og HTTPS. Brug et betroet, afgrænset hjemmenetværk og et certifikat, der matcher navnet eller IP-adressen og allerede er betroet på alle enheder. Åbn ingen offentlige porte. Undlad at ignorere certifikatfejl. Brug eksempelvis disse værdier tilpasset din egen pc og dine egne certifikatfiler.

```dotenv
BK_HOST=192.168.1.25
BK_PORT=4173
BK_ORIGIN=https://koekken.home.arpa:4173
BK_TLS_CERT=C:/privat/koekken-chain.pem
BK_TLS_KEY=C:/privat/koekken-key.pem
```

Sørg for, at netværkets lokale DNS peger navnet på den valgte IP. Angiv desuden en unik `BK_NETWORK_PASSWORD` på mindst 16 tegn, forskellig fra synkroniseringsnøglen. Fjernadgang kræver HTTPS og privat IP. Tillad om nødvendigt kun den valgte TCP-port fra dine egne enheder i pc’ens firewall på det private netværk. Åbn den samme HTTPS-adresse på alle enheder. Log ind med brugernavnet **kok** og netværksadgangskoden. Ved udløbet browserlogin kan du åbne `/adgang` på serverens adresse. Under Android vælger du browserens **Installer app** eller **Føj til startskærm** efter første indlæsning. Test offlineadgangen, inden du forlader hjemmet.

Netværksadgangskoden beskytter indgangssiden, linkimport og modellen fra andre enheder. Synkroniseringsnøglen beskytter de delte data separat. Lokale programmer på pc’en kan kontakte modellen via den lokale server. Brug kun på en betroet pc. Hvis installationen skal fungere på fremmede netværk, kræver det en særskilt driftsløsning. Der medfølger ingen offentlig hosting.

### Valgfri billedhjælp på egen pc

På GitHub Pages kan du bruge den indbyggede billedmodel, tekstlæseren, PDF-filer og manuel indtastning direkte på enheden. Pc-hjælpen er et særskilt tilvalg i appen på din egen server. Den er slået fra som udgangspunkt. Der er ingen betalt reserveudbyder. Den gamle rute `/api/ai` giver 503 efter adgangskontrollen. Gamle `BK_AI_*`-værdier har ingen virkning.

1. Brug kun en pc, du har tillid til. Installér selv [Ollama](https://ollama.com/download) på samme pc som appserveren, hvis du vil bruge tilvalget. Sæt miljøvariablen `OLLAMA_NO_CLOUD=1` for **selve Ollama**, genstart programmet og kontrollér i loggen, at skytjenester er slået fra. Se [Ollamas vejledning om lokal drift](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features). Hold Ollama på pc’ens egen adresse. Åbn ingen porte for modellen.
2. Vælg en lokal [Qwen3-VL-model](https://ollama.com/library/qwen3-vl/tags), som pc’en har plads og hukommelse til. Du kan eksempelvis køre `ollama pull qwen3-vl:4b-instruct` og derefter kontrollere modelnavnet med `ollama list`. Modellen skal hentes én gang. Appen henter den aldrig selv. Den tilladte liste står i `server/kitchen/kitchen.mjs`.
3. Sæt følgende felter i din private `.env` ved siden af `package.json`, og start appserveren igen.

```dotenv
BK_KITCHEN_ENABLED=1
BK_KITCHEN_MODEL=qwen3-vl:4b-instruct
```

Brug den lokale app på pc’en eller dens private HTTPS-adresse på tabletten. `GET /api/status` viser `kitchenScan: true`, når indstillingerne er godkendt. Det betyder ikke, at modellen er startet eller installeret. Slå fra med `BK_KITCHEN_ENABLED=0`, og genstart appserveren.

Vælg og gennemgå hvert udsnit. Der kræves en ny godkendelse pr. sending. En tablet sender ved dette valg de genkodede billeder til appserveren via `POST /api/kitchen/scan` på samme adresse. Appserveren bruger udelukkende `http://127.0.0.1:11434/api/chat` på pc’en. Hvis Node bruger en miljøstyret proxy, skal `127.0.0.1` stå i `NO_PROXY`. Serveren logger ikke billedindhold og gemmer ingen scanningsresultater. Fotos, som du senere gemmer sammen med en opskrift, kan indgå i backup og synkronisering.

Serveren accepterer 1–3 genkodede JPEG-, PNG- eller WebP-billeder pr. scanning. Grænsen er 4 MiB pr. foto, 8 MiB billeder i alt og 12 MiB ukomprimeret JSON. Hvert foto må være højst 4096 pixels på hver led og højst 8 millioner pixels. Der kører højst én scanning ad gangen. Håndskrift læses to gange, med op til fem minutter pr. gennemløb. Stop ved behov, eller brug enhedens egne funktioner, hvis pc’en er slukket.

### Mål kvaliteten privat

Lav en privat mappe uden for Git med kopier af egne testbilleder og facit. Brug de samme billeder ved hver metode, og gem også vanskelige billeder til en ny kontrol. Sammenlign før du retter teksten.

- Skriv for hver hylde en liste over synlige varer. Notér korrekte, manglende og fejlagtige forslag samt dubletter. Brug også en tom hylde, en lukket beholder og to vinkler af den samme vare.
- Skriv opskrifterne af manuelt, og mål tryk og håndskrift hver for sig. Tæl især oversete eller ændrede brøker, decimaler, skeer, temperaturer og tider. Markér fejl uden en advarsel særskilt. To ens svar kan indeholde samme fejl.
- Sammenlign svartid, antal rettelser og uopdagede fejl. I den separate designpakke kan du kopiere `08-AI/eksempel.json` til din private mappe, erstatte prøveværdierne med egne facitdata og køre `node 08-AI/maal-kvalitet.mjs <sti-til-privat-json>` fra pakkens rod. Værktøjet måler de angivne svar lokalt. Eksempelværdierne dokumenterer ingen træfsikkerhed.

### Linkimport

Indsæt en offentlig adresse til den konkrete opskrift. Serveren følger op til fire omdirigeringer og kontrollerer værtsnavn, hver DNS-adresse og destinationen ved hvert hop. Den forbinder direkte til den kontrollerede IP. Den videresender ingen browsercookies. Værten ser serverens forespørgsel, inklusive linkets eventuelle søgeparametre. Undlad links med private adgangskoder. Siden må fylde op til 4 MiB. Ved blokering, login, manglende strukturerede data eller en dynamisk side kan du indsætte tekst eller bruge foto.

Adressefiltreringen tager udgangspunkt i [OWASP’s SSRF-vejledning](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) og IANA’s registre for [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/) og [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/). Den erstatter ikke netværkets adgangskontrol.

Kør `node --test tests/server.test.mjs tests/kitchen-*.test.mjs` for at kontrollere server, adressefiltrering, adgang, billedgrænser, dobbeltlæsning og samtidige skrivninger med syntetisk indhold. Modellen erstattes af testsvar. En isoleret kompatibilitetsprøve af den gamle adapter bruger en lokal prøveserver.
