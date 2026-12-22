# Mit Køkken 3.1 Gratis

## Fra foto til opskrift

1. [Åbn scanneren](https://tobiasmejlvang-afk.github.io/Mit-Koekken/#file). Vælg et billede eller en PDF. På pc kan du indsætte et kopieret skærmbillede med Ctrl + V. Når bogen er for stor til at få alle sider med, kan du vælge fx `9, 12–13`. Der er plads til otte sider pr. gennemgang.
2. Se efter, at hele teksten er med. Rotér eller beskær efter behov. Tryk på **Læs og gennemgå**. Appen bruger PDF-tekst, når den er brugbar. Billedlæsningen foregår på enheden.
3. Vælg **Tjek næste** for at sammenligne usikre linjer med originalen. Tryk også gerne på en ingrediens eller et trin i opdelingen. Når placeringen kendes, ser du det tilsvarende udsnit. Du kan indsætte brøker og gradtegn direkte. **Fortryd linjerettelse** ruller seneste linjerettelse tilbage.
4. Kontrollér også, at ingen linjer mangler. Sammenlign især mængder, varmegrader, tid og antal personer. Du kan redigere hele teksten og se opdelingen ændre sig. Vælg **Bekræft og redigér** for at oprette en kladde med kilden. Hvis der allerede er en opskrift med samme titel, kan du i stedet åbne den eller redigere en ny kopi.

**Før bekræftelse** ligger gennemgangen kun i den åbne fane. Efter et besøg på sideoversigten kan du vælge **Fortsæt gennemgang**, hvis siderne er uændrede. En ny aflæsning starter forfra. Uændrede sider kan genbruges i samme fane.

**Hvis billedet er vanskeligt**, så prøv et tættere udsnit under **Beskær eller ret lyset**. Her kan du også læse det uden automatisk forbedring. Tag gerne to fotos, hvis en bog har en dyb fold eller opskrifter på begge sider. Håndskrift, små bogstaver og stærke reflekser kan stadig give fejl. En umarkeret linje kan også være forkert.

## Find en ret

Prøv fx »pølser, bacon og pasta«. Vælg **Prøv igen** for andre muligheder, så længe der er flere. Du kan også angive antal personer og skrive, hvad du vil undgå. **Brug mit lager** tager udgangspunkt i bekræftede mængder. Manglende registreringer kan derfor begrænse udvalget.

## Hvad arbejder på enheden?

Billedlæsningen bruger den medfølgende danske Tesseract-model, lokal billedbehandling og regler for danske opskrifter. Der er ikke indført en ny ekstern AI-tjeneste. Den valgfrie pc-funktion er fortsat separat. Når du gemmer en kladde, kan den og dens kilder indgå i din eksisterende synkronisering.

## Kontrol for udviklere

- Kør `pnpm test`, `pnpm build` og `pnpm pages`.
- Kør `node tests/ocr-quality.mjs` i Edge med de indbyggede syntetiske billeder. Sammenlign med `node tests/ocr-quality.mjs ea0e42e` i en klon med historik.
- Kør `node tests/reading-browser.mjs` på Pages-bygningen. Brug `--public` efter udgivelse for at genprøve i en ny browserprofil med den udgivne app offline.
- Prøverne bruger fiktivt materiale. I udviklingsprøven med syv trykte billeder og en tom kontrolside gik de nøjagtige linjer efter normalisering af mellemrum fra 33 af 64 til 64 af 64. Det er en regressionstest på kendte eksempler. Den måler ikke nøjagtigheden på nye fotos.

Se også [Tesseracts vejledning om billedkvalitet](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html).
