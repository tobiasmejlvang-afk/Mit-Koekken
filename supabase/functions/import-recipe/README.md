# Linkimport fra GitHub Pages

Funktionen `import-recipe` modtager POST med JSON-feltet `url` og giver `{text, url}` eller en dansk fejl i `error`. Appen skal være åbnet fra `https://tobiasmejlvang-afk.github.io`. Brug JWT fra en aktiv bruger med en almindelig Supabase-konto og projektets offentlige API-nøgle. Anonyme sessioner afvises.

Behold `verify_jwt = true`. Funktionen slår også den aktuelle bruger op i Supabase Auth. Den bruger serverens eksisterende `SUPABASE_URL` og `SUPABASE_PUBLISHABLE_KEYS`, alternativt `SUPABASE_ANON_KEY`. Ingen hemmelig administratornøgle er nødvendig. Se [Supabases vejledning til godkendelse af funktioner](https://supabase.com/docs/guides/functions/auth) og [miljøvariabler](https://supabase.com/docs/guides/functions/secrets).

### Hvilke links virker?

Direkte HTTPS-links til en opskrift fra Arla under `/opskrifter/`, Valdemarsro, Madens Verden eller Mummum. Siden skal have én enkel opskriftssti med bogstaver, cifre eller bindestreger og anvende Recipe-data i JSON-LD. Navne med og uden www normaliseres til en fast adresse. Funktionen fjerner søgeparametre og bogmærker før hentning. Henvisninger, som kræver login, returnerer en omdirigering, bygger indhold via JavaScript eller bruger andre formater, kræver manuel tekst- eller fotoimport.

Funktionen konstruerer et nyt link fra en fast liste af fire betroede servere. Den anvender HTTPS med certifikatkontrol uden DNS-fastholdelse. Den følger aldrig omdirigeringer. Brugerens loginoplysninger sendes kun til Supabase Auth. På op til 15 sekunder læses højst 4 MiB af siden og returneres højst 100.000 tegn med opskriftsfelter. Koden gemmer hverken links, opskrifter eller nøgler i logfiler.

Den selvstændige funktion kræver ingen eksterne moduler. Kør `node --test tests/edge.test.ts` med Node 24 fra projektmappen for lokale prøver med testdata. Disse prøver erstatter ikke en afprøvning med en udgivet funktion og en rigtig session.
