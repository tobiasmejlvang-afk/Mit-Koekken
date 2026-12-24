# Ikoner til Bisse’s Køkken

Pakken indeholder 95 SVG-ikoner fra Lucide 1.8.0. Hvert ikon bruger et gitter på 24 × 24, runde ender og en streg på 1,8. Bevar samme stregtykkelse som udgangspunkt på tværs af brugerfladen. Brug fx 20 px i værktøjslinjen, 24 px i navigationen og 32 px i tomme visninger. Giv små knapper et trykområde på mindst 44 × 44 CSS-pixel.

**Brug i en app**

Indlæs sprite.svg fra samme domæne, eller indlejr symbolerne i dokumentet. Tilføj i- foran navnet fra index.json. currentColor arver knappens tekstfarve. En SVG indlæst som et separat billede med img arver ikke denne farve.

```html
<button type="button" aria-label="Scan opskrift">
  <svg width="24" height="24" aria-hidden="true" focusable="false">
    <use href="/icons/sprite.svg#i-scan-text"></use>
  </svg>
</button>
```

Brug den enkelte SVG-fil i designværktøjer. Ved en lokal HTML-forhåndsvisning uden webserver kan symbolerne indlejres direkte. Skjul dekorative ikoner for skærmlæsere. Giv knapper uden synlig tekst et præcist dansk navn, og vis tilstanden med form og tekst ud over farve.

**Kreditering**

Kilde [Lucide](https://lucide.dev/) og Feather. Se LICENSE.txt for fulde ISC- og MIT-licenser. Distribuér licensteksten sammen med ikonerne, også når du kun bruger et udvalg.
