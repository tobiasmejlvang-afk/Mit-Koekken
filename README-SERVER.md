# Server og private forbindelser

Appens server kan køre direkte fra den byggede mappe med Node.js 24. Kør `node server/start.mjs`, og åbn [Mit Køkken lokalt](http://127.0.0.1:4173/). Brug samme adresse hver gang. Browseren skelner mellem 127.0.0.1, localhost, forskellige porte og HTTP eller HTTPS. Eksportér en fil under **Indstillinger → Data og backup** før adresseskift, og gendan den ved den nye adresse.

Standardopsætningen lytter kun på pc’en. Linkimport kører ved aktivt valg. AI og deling er slået fra. En server med nøgler behøver ikke at stå tændt, når du bruger dine allerede gemte opskrifter offline.

## Sådan slår du frivillige tjenester til

Kopiér `.env.example` til `.env` ved siden af `package.json`, udfyld kun de ønskede felter, og genstart serveren. Del aldrig `.env`, `.bk-data`, private certifikatnøgler eller din backupfil med andre. Disse filer hører ikke hjemme i `dist`, `public`, Git eller en pakke til andre brugere.

### Synkronisering for én husstand

1. Opret en tilfældig nøgle ved at køre `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` i en privat terminal. Angiv værdien i `BK_SYNC_TOKEN`. Alle med nøglen og adgang til serveren kan læse og erstatte hele den delte kopi.
2. Vælg **Indstillinger → Forbindelser og privatliv**, indtast nøglen og vælg **Sammenlign kopier**. Appen husker sidste gennemførte tidspunkt på enheden. Nøglen gemmes ikke af appen.
3. Vælg **Send enhedens kopi til serveren** første gang. Gør det samme på en anden enhed, men vælg der **Brug serverens kopi her**. Du skal selv starte sammenligningen, også efter offlineændringer.
4. Ved forskelle vises begge versioner, herunder ændrede noter. Vælg én hel kopi. Hent evt. en fil med den anden først. Den fravalgte kopi gemmes i lokal historik. Du kan bagefter hente en fil fra historikken og overføre en enkelt note manuelt. De fem seneste lokale kopier bevares. Samtidige serverændringer afvises med krav om ny sammenligning.

Sync bruger hele appens data i JSON, inklusive originalfotos med eventuelle metadata, kladder, aktive timere og personlige valg, højst 192 MiB pr. anmodning. Serveren skriver den aktuelle og den forrige ukrypterede kopi i `.bk-data/state.json` og `.bk-data/previous.json` med filudskiftning efter fuld skrivning. Beskyt mappen med din pc-konto og diskbeskyttelse. Brug én serverproces. En afbrudt skrivning kan efterlade `.bk-data/writing.lock`. Stop først alle serverprocesser, gem en separat kopi af mappen, og fjern kun den efterladte låsefil, hvis serveren fortsat melder, at den er optaget.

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

### Valgfri model til tekst og billeder

Vælg en allerede godkendt modelserver med en Chat Completions-kompatibel JSON-grænseflade. Den skal acceptere `messages`, `response_format` med `json_object` og for billeder `image_url` med data-URL. Sæt `BK_AI_URL` til det fulde slutpunkt, eksempelvis `http://127.0.0.1:1234/v1/chat/completions`, og `BK_AI_MODEL` til det præcise modelnavn. Til eksterne modeller kræves både HTTPS og servernøglen `BK_AI_KEY`. Ingen model installeres eller betales automatisk.

Vælg **Test AI-forbindelse** for at sende en kort testtekst. Tjenesten kan koste penge og følge sin egen databehandling. Teksttesten afprøver ikke billedforståelsen. Upload kun udvalgte fotos, når du selv ønsker en analyse. Serveren accepterer højst otte JPEG-, PNG- eller WebP-billeder pr. kald, under 12 MiB pr. data-URL og i alt højst 24 MiB JSON. Modellen får ingen direkte skriveadgang til din kogebog. Gennemgå altid forslag og utydelige mængder. Lad tvivlsomme temperaturer stå åbne, indtil kilden er kontrolleret.

### Linkimport

Indsæt en offentlig adresse til den konkrete opskrift. Serveren følger op til fire omdirigeringer og kontrollerer værtsnavn, hver DNS-adresse og destinationen ved hvert hop. Den forbinder direkte til den kontrollerede IP. Den videresender ingen browsercookies. Værten ser serverens forespørgsel, inklusive linkets eventuelle søgeparametre. Undlad links med private adgangskoder. Siden må fylde op til 4 MiB. Ved blokering, login, manglende strukturerede data eller en dynamisk side kan du indsætte tekst eller bruge foto.

Adressefiltreringen tager udgangspunkt i [OWASP’s SSRF-vejledning](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) og IANA’s registre for [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/) og [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/). Den erstatter ikke netværkets adgangskontrol.

Kør `node --test tests/server.test.mjs` for at kontrollere server, adressefiltrering, modeladapter med lokal prøveserver og samtidige skrivninger med prøveindhold. Testen bruger hverken personlige data eller en ekstern model.
