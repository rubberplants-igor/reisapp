# Reizen

Een eigen reisapp voor het gezin: inspiratie opdoen, een reis plannen (doen, eten, slapen, dagplanning) en onderweg een dagboek bijhouden met foto's en verhalen.

Gebruik op de iPhone: open de site in Safari → Deel → **Zet op beginscherm**.

## Stand

**Nu:** inloggen per gezinslid en gedeelde reizen, tips, planning en dagboek met foto's via Supabase (gratis versie). Alleen e-mailadressen op de gezinslijst kunnen een account maken; de toegangsregels staan in `supabase/schema.sql`.

**Tips van Claude:** serverfunctie `supabase/functions/tips` (Claude Opus 5.5 stelt voor, Google Places controleert bestaan, openingstijden en ligging). Geheimen `ANTHROPIC_API_KEY` en `GOOGLE_PLACES_KEY` staan alleen in Supabase (Edge Functions → Secrets).

**Volgt:** privélink voor familie en bestemmingsideeën voor reizen zonder bestemming. Geheime sleutels staan nooit in deze repo (de publishable key in `js/config.js` is bedoeld om openbaar te zijn).

Een GitHub Action (`.github/workflows/wekker.yml`) roept het project om de drie dagen aan, zodat het gratis project niet in slaap valt.

## Opbouw

- `index.html`: de pagina
- `css/app.css`: opmaak
- `js/app.js`: schermen en acties (routes via `#/…`)
- `js/store.js`: gegevenslaag en inloggen (Supabase)
- `js/lokaal.js`: oude opslag op het toestel, alleen nog om gegevens over te zetten
- `js/config.js`: openbare projectgegevens Supabase
- `supabase/schema.sql`: tabellen, foto-opslag en toegangsregels (eenmalig in de SQL Editor)
- `js/seed.js`: startgegevens bij het eerste gebruik
