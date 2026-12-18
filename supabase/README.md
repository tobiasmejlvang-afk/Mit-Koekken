# Privat synkronisering i Mit Køkken

Denne opsætning passer til én husstand. Alle med køkkenkoden har adgang til samme kogebog. Brug et separat Supabase-projekt og en kode med 32 tilfældige bytes pr. husstand. Koden, den afledte adgangsnøgle og databasehemmeligheder må aldrig komme i Git, i browserens adressefelt eller i en delt ZIP-fil.

## Klargøring

1. Kontrollér projekt og pris. Brug et tomt projekt. Kør migrationsfilerne i `migrations/` i stigende rækkefølge. Tabellerne har RLS, og direkte adgang er tilbagekaldt for både `anon` og `authenticated`.
2. Kør `node supabase/pair.mjs` fra projektmappen på en privat pc. Scriptet opretter en fil ved navn `privat-koekkenkode.txt` uden at skrive koden på skærmen. Flyt filen til et sikkert sted uden for projektmappen. Kør kun den udskrevne initialiseringsforespørgsel i det korrekte projekts SQL-editor. Den bruger en envejsværdi. En eksisterende adgang overskrives ikke.
3. Udgiv `functions/kitchen/index.ts` og `recipes.ts` samlet som funktionen `kitchen`. Brug f.eks. `supabase functions deploy kitchen --no-verify-jwt` i et korrekt sammenkædet projekt. Denne funktion udfører egen kontrol af `x-kitchen-key` før dataadgang. Den bruger projektets standardhemmelighed internt. Skift den tilladte origin i koden, hvis du har et andet domæne. Mappen `import-recipe` er en separat mulighed til installationer med almindelig Supabase Auth og indgår ikke i dette synkroniseringsforløb.
4. Sæt `endpoint` i `src/cloud.json` til projektets offentlige funktionsadresse som `https://PROJEKT.supabase.co/functions/v1/kitchen` uden afsluttende skråstreg. Byg klienten igen. Der skal ingen hemmeligheder i filen.
5. Indtast koden i **Indstillinger → Forbindelser og privatliv** på hver enhed. Tag først en backup, hvis der allerede ligger data på flere enheder. Ved forskellige eksisterende kopier kræver appen et aktivt valg. Ved tab af koden skal du bruge en lokal kopi, en ny adgangsværdi og et nyt tomt lager. Uden koden kan skyens krypterede kopi ikke åbnes.

## Datamodel

Browseren komprimerer hele JSON-kopien og krypterer den med AES-GCM og en ny tilfældig IV. Nøglen til kryptering og nøglen til anmodninger afledes separat. Serveren kontrollerer en hash af adgangsnøglen. Kopien deles i blokke på højst 1 MiB. Hver synkronisering overfører en hel kopi, højst 128 MiB komprimeret, så store billedsamlinger kan bruge meget af en gratis kvote. Kontrollér projektets lager- og trafikforbrug.

Den seneste version er en henvisning til én afsluttet overførsel. En låst databasetransaktion sammenligner forventet version og antal blokke, før henvisningen opdateres. Manglende blokke og en ny version på serveren afviser ændringen. Ved en gennemført overførsel fjernes de øvrige blokke med det samme. Tag også jævnligt en separat sikkerhedskopi.

Lokale backups er ukrypterede. Koden huskes af browseren på den tilsluttede enhed. Enheder på samme browserprofil og websteder under samme origin deler browserlager. Brug din egen profil og et særskilt domæne, hvis andre kan publicere kode på samme origin.

Se [Supabase om API-adgang](https://supabase.com/docs/guides/api/securing-your-api), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) og [autentificering af funktioner](https://supabase.com/docs/guides/functions/auth).

