# Tegnøving

En PWA for å lære **tegn til tale / ASK** med flashcards og *spaced repetition* (SM-2, som i Anki).

- 11 147 tegn fra Statpeds [Tegnbanken](https://www.minetegn.no/Tegnbanken-2016/), med video, foto og tegninger
- **Basisordforråd for ASK** (235 kjerneord) som anbefalt start, pluss 27 kategorier fra Tegnbanken
- To korttyper: *ord → tegn* (gjør tegnet selv) og *tegn → ord* (gjenkjenn tegnet)
- Svarknapper Igjen / Vanskelig / Bra / Lett med intervaller, angre, valgbar videohastighet (1×, 0,75×, 0,5×)
- **Egne lister** (f.eks. «Månedens tegn» fra barnehagen): skriv inn ord, velg riktig tegnvariant, øv fritt på lista eller legg den først i repetisjonskøen. Lister kan deles som lenke (`#/liste?n=Navn&t=ord1|ord2`).
- Ordbok med søk og kategorifilter, statistikk, 7-dagers prognose, eksport/import av fremgang
- Installerbar på Android (Chrome → «Installer app»). Appen og tegnlista virker offline; video krever nett.

Fremgang lagres lokalt i nettleseren (localStorage).

## Kjør lokalt

```sh
python3 -m http.server 8000
```

## Oppdatere tegnlista

```sh
curl -sL https://www.minetegn.no/Tegnbanken-2016/js/data.php -o /tmp/data.xml
python3 tools/build_data.py /tmp/data.xml tools/basis.txt data/signs.json
```

Rediger `tools/basis.txt` for å endre basisordforrådet. Øk `VERSION` i `sw.js` når du publiserer endringer.

## Rettigheter

Tegn, video og bilder tilhører Statped / Tegnbanken og lastes direkte fra minetegn.no. Appen er laget for personlig læring.
