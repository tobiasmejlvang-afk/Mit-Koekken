# Scannerens prøvefiler

Kør den lokale app og brug en ny Edge-profil med Playwright. Testen opretter selv lukkede browserkontekster og påvirker ikke din egen kogebog.

~~~powershell
node tests/scanner-browser.mjs http://127.0.0.1:4173/
~~~

Tilføj en mappe som sidste argument for at gemme skærmbilleder. Miljøvariablen BROWSER_CHANNEL kan ændre standarden msedge til fx chrome.

- side1.png og side2.png er syntetiske danske sider med bl.a. tekststrenge for en halvanden deciliter, et decimalkomma og en temperatur erstattet af spørgsmålstegn. De tester faktisk billedlæsning. Tesseract kan læse en trykt brøk som et procenttegn. Scannerens lokale sammenligning af tegnformer kan i det tilfælde foreslå en brøk med obligatorisk synlig kontrolmarkering. Den oprindelige aflæsning og kilden følger med, så tallet kan kontrolleres.
- lag.pdf er en tosidet PDF. Første side har et søgbart tekstlag. Anden side indeholder kun et billede. Filen tester begge læsemetoder i samme dokument.
- kogebog.pdf har ti syntetiske sider. Med `node tests/reading-browser.mjs` afprøves sidevalg, læserækkefølgen i to spalter på side 9 og rettelse af en ingrediens i forhold til originalen. Kør først `pnpm pages`.
- karton_a.png og karton_b.png er syntetiske etiketter for mælk og fløde. De tester sammenlægning af gentagne fund på to billeder. Testen lader mælkens rest stå tom og indtaster en rest for fløden. Etiketterne siger intet om genkendelse af en rigtig karton fra en bestemt vinkel.
- Derudover forsøger testen at indlæse en fil med ugyldigt billedindhold, afviser kameraadgang i testprofilen og kontrollerer at en ufærdig tekst stadig er tilgængelig efter genindlæsning i samme fane.

Prøverne bruger den færdige app, dens Tesseract-motor, PDF.js og lokal lagring. De aktiverer ingen ekstern billedmodel og indsender ingen opskrift eller billeder til en ekstern server. En fysisk mobil, håndskrift, refleksioner og forskellig belysning kræver yderligere prøver.

## Lokale OCR-filer

Ved ændring af Tesseract-afhængighederne kan du køre node scanner-assets.mjs før næste build. Den medfølgende danske model stammer fra [Tesseract tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast/blob/main/dan.traineddata) med SHA-256 acb1fd074487a31d1294fcdfd7d7c673467ffd8aeacb2ccd61ebcbf04eb4e2fa. Motor-, model- og licensfiler ligger under public/ocr.

