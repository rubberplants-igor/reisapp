// Startgegevens bij het eerste gebruik op een toestel.
// Delft-tips gecontroleerd op 13-12-2026 (openingstijden rond de feestdagen vlak vooraf nog checken).

import { uid } from './store.js?v=5';

const tip = (cat, titel, info, label, soort, dag = '', dagdeel = '', fav = false) =>
  ({ id: uid(), cat, titel, info, label, soort, dag, dagdeel, fav });

export function seedTrips(door) {
  const nu = new Date().toISOString();
  return [
    {
      id: uid(), titel: 'Delft', bestemming: 'Delft', van: '2026-12-29', tot: '2026-12-30',
      wie: ['Igor', 'Sandra'], vervoer: 'Auto', doel: ['Cultuur', 'Event'], tempo: 'Rustig', budget: '',
      wensen: 'Musical Willem van Oranje (Prinsentheater).', door, gemaakt: nu,
      tips: [
        tip('doen', 'Willem van Oranje – de musical', 'Prinsentheater, zuidkant TU-campus · ± 3,5 uur incl. pauze · aanvangstijd nog invullen', 'Geboekt', 'ok', '2026-12-29', 'Avond', true),
        tip('doen', 'Nieuwe Kerk', 'Grafmonument van Willem van Oranje, toren met uitzicht.', 'Renovatie: check vooraf', 'let', '2026-12-29', 'Ochtend', true),
        tip('doen', 'Oude Kerk', 'Scheve toren · zelfde kaartje als de Nieuwe Kerk.', 'Op de route', 'info', '2026-12-29', 'Ochtend'),
        tip('doen', 'Vermeer Centrum Delft', 'Dagelijks 10–17 uur (alleen 25 dec dicht) · ± 1 uur.', 'Open', 'ok', '2026-12-29', 'Middag'),
        tip('doen', 'Royal Delft', 'Museum en fabriek van Delfts Blauw · kerst-high tea t/m 11 januari.', 'Tijden wisselend', 'let', '2026-12-30', 'Ochtend'),
        tip('doen', 'Delft Verlicht', 'Lichtjes in de binnenstad t/m 3 januari · mooi bij schemer, met grachtenwandeling.', 'Gratis', 'ok', '2026-12-30', 'Middag'),
        tip('doen', 'Museum Prinsenhof', 'Plek waar Willem van Oranje werd vermoord.', 'Gesloten t/m 31 december', 'nee')
      ]
    },
    {
      id: uid(), titel: 'Meivakantie 2027', bestemming: '', van: '', tot: '',
      wie: ['Igor', 'Sandra', 'Elize', 'Norah'], vervoer: 'Auto', doel: ['Natuur', 'Actief'], tempo: 'Rustig', budget: 'Gemiddeld',
      wensen: '', door, gemaakt: nu, tips: []
    },
    {
      id: uid(), titel: 'Zomervakantie 2027', bestemming: '', van: '', tot: '',
      wie: ['Igor', 'Sandra', 'Elize', 'Norah'], vervoer: '', doel: [], tempo: '', budget: '',
      wensen: '', door, gemaakt: nu, tips: []
    }
  ];
}
