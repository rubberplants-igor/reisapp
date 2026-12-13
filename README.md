# Reizen

Een eigen reisapp voor het gezin: inspiratie opdoen, een reis plannen (doen, eten, slapen, dagplanning) en onderweg een dagboek bijhouden met foto's en verhalen.

Gebruik op de iPhone: open de site in Safari → Deel → **Zet op beginscherm**.

## Stand

**Fase 1 (nu):** werkt helemaal op het eigen toestel. Reizen, tips en verhalen staan in de browser (localStorage), foto's in IndexedDB. Er staat nog niets online behalve de code.

**Fase 2 (volgt):** Supabase voor logins per gezinslid, gedeelde reizen en foto's, en een privélink voor familie. Tips en ideeën via Claude, gecontroleerd met Google Places, via een serverfunctie. Sleutels staan nooit in deze repo.

## Opbouw

- `index.html`: de pagina
- `css/app.css`: opmaak
- `js/app.js`: schermen en acties (routes via `#/…`)
- `js/store.js`: gegevenslaag; in fase 2 gaat alleen dit bestand naar Supabase
- `js/seed.js`: startgegevens bij het eerste gebruik
