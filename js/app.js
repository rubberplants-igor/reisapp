import { store, uid, auth } from './store.js?v=6';
import { seedTrips } from './seed.js?v=6';
import { lokaal, lokaalAanwezig, lokaalWissen } from './lokaal.js?v=6';

const GEZIN = ['Igor', 'Sandra', 'Elize', 'Norah'];
const VERVOER = ['Auto', 'Camper', 'Vliegen', 'Trein', 'Fiets'];
const DOEL = ['Ontspannen', 'Cultuur', 'Natuur', 'Actief', 'Strand', 'Stedentrip', 'Event'];
const TEMPO = ['Rustig', 'Gemiddeld', 'Vol programma'];
const BUDGET = ['Zuinig', 'Gemiddeld', 'Ruim'];
const DAGDELEN = ['Ochtend', 'Lunch', 'Middag', 'Diner', 'Avond'];
const CATS = [['doen', 'Doen'], ['eten', 'Eten'], ['slapen', 'Slapen']];
const SOORTEN = [['ok', 'Groen (goed nieuws)'], ['let', 'Oranje (let op)'], ['nee', 'Rood (gaat niet)'], ['info', 'Grijs (info)']];
let ik = null; // { email, naam } van wie er ingelogd is
let herstelModus = false;

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
let fotoUrls = [];
let lastRoute = '';

// ---------- hulpjes ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const parseDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmt = (iso) => iso ? parseDate(iso).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const fmtLang = (iso) => iso ? parseDate(iso).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
const vandaag = () => isoDate(new Date());
function dagen(t) {
  if (!t.van) return [];
  const out = []; const end = parseDate(t.tot || t.van);
  for (let d = parseDate(t.van); d <= end && out.length < 60; d.setDate(d.getDate() + 1)) out.push(isoDate(d));
  return out;
}
function wanneer(t) {
  if (!t.van) return 'Nog geen datum';
  const r = t.tot && t.tot !== t.van ? `${fmt(t.van)} – ${fmt(t.tot)}` : fmt(t.van);
  const n = Math.round((parseDate(t.van) - parseDate(vandaag())) / 864e5);
  const tot = t.tot ? Math.round((parseDate(t.tot) - parseDate(vandaag())) / 864e5) : n;
  const extra = n > 1 ? ` · over ${n} dagen` : n === 1 ? ' · morgen' : tot >= 0 ? ' · nu bezig' : '';
  return r + extra;
}
const wieTekst = (t) => {
  const w = t.wie || [];
  if (w.length === 4) return 'Hele gezin';
  if (w.length === 2 && w.includes('Igor') && w.includes('Sandra')) return "Met z'n tweeën";
  return w.join(', ');
};
const getWho = () => (ik && ik.naam) || '';
const go = (hash) => { location.hash = hash; };

const ICON = {
  reizen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
  nieuw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  dagboek: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 8h6"/></svg>',
  hartAan: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/></svg>',
  hartUit: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/></svg>'
};

const chips = (group, opties, gekozen, multi) =>
  `<div class="chips" data-group="${group}" data-multi="${multi ? 1 : 0}">${opties.map((o) =>
    `<button type="button" class="chip" data-action="chip" aria-pressed="${gekozen.includes(o)}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
const gekozenChips = (form, group) => [...form.querySelectorAll(`[data-group="${group}"] .chip[aria-pressed="true"]`)].map((b) => b.dataset.v);

// ---------- schermen ----------
function scLogin(modus = 'inloggen', melding = '', email = '') {
  const titel = { inloggen: 'Inloggen', registreren: 'Account maken', vergeten: 'Wachtwoord vergeten' }[modus];
  const knop = { inloggen: 'Inloggen', registreren: 'Account maken', vergeten: 'Stuur herstelmail' }[modus];
  return `
    <div style="padding-top:32px" class="stack">
      <h1>Reizen</h1>
      <p class="muted">De reisapp van het gezin. Alleen Igor, Sandra, Elize en Norah kunnen inloggen.</p>
    </div>
    ${modus !== 'vergeten' ? `<div class="chips toggle2 grid2">
      <button type="button" class="chip" data-action="loginModus" data-v="inloggen" aria-pressed="${modus === 'inloggen'}">Inloggen</button>
      <button type="button" class="chip" data-action="loginModus" data-v="registreren" aria-pressed="${modus === 'registreren'}">Eerste keer</button>
    </div>` : ''}
    <form id="loginform" class="card stack" style="gap:14px" data-modus="${modus}">
      <h2>${titel}</h2>
      ${modus === 'registreren' ? '<p class="muted" style="margin:0">Gebruik het e-mailadres dat Igor heeft doorgegeven en kies zelf een wachtwoord.</p>' : ''}
      <div><label class="lbl" for="le">E-mailadres</label><input type="email" id="le" name="email" autocomplete="username" value="${esc(email)}" required></div>
      ${modus !== 'vergeten' ? `<div><label class="lbl" for="lw">Wachtwoord</label><input type="password" id="lw" name="wachtwoord" autocomplete="${modus === 'registreren' ? 'new-password' : 'current-password'}" minlength="8" required></div>` : ''}
      ${melding ? `<div class="note warm" role="alert">${esc(melding)}</div>` : ''}
      <button class="btn block" type="submit">${knop}</button>
    </form>
    ${modus === 'vergeten'
      ? '<button class="back" data-action="loginModus" data-v="inloggen">← Terug naar inloggen</button>'
      : '<button class="back" data-action="loginModus" data-v="vergeten">Wachtwoord vergeten?</button>'}`;
}

function scNieuwWachtwoord(melding = '') {
  return `
    <h1 style="padding-top:32px">Nieuw wachtwoord</h1>
    <form id="wwform" class="card stack" style="gap:14px">
      <div><label class="lbl" for="nw">Kies een nieuw wachtwoord</label><input type="password" id="nw" name="wachtwoord" autocomplete="new-password" minlength="8" required></div>
      ${melding ? `<div class="note warm" role="alert">${esc(melding)}</div>` : ''}
      <button class="btn block" type="submit">Opslaan</button>
    </form>`;
}

const scGeenToegang = () => `
  <h1 style="padding-top:32px">Geen toegang</h1>
  <p class="muted">Dit account staat niet op de gezinslijst. Vraag Igor om je e-mailadres toe te voegen.</p>
  <button class="btn ghost" data-action="uitloggen">Uitloggen</button>`;

const scFout = (tekst) => `
  <h1 style="padding-top:32px">Er ging iets mis</h1>
  <div class="note warm">${esc(tekst)}</div>
  <p class="muted">Controleer je internetverbinding en probeer het opnieuw.</p>
  <button class="btn" data-action="opnieuw">Opnieuw proberen</button>`;

function scReizen(trips) {
  const kaart = (t) => t.bestemming ? `
    <a class="card trip" href="#/reis/${t.id}">
      <div class="band"><div class="when">${esc(wanneer(t))}</div><div class="where">${esc(t.titel)}</div></div>
      <div class="foot"><span>${esc([wieTekst(t), t.vervoer].filter(Boolean).join(' · '))}</span><span class="pill ok">Plannen</span></div>
    </a>` : `
    <a class="card row between" href="#/reis/${t.id}">
      <div><div class="muted small">${esc([wanneer(t), wieTekst(t)].filter(Boolean).join(' · '))}</div>
      <div style="font-size:18px;font-weight:700;margin-top:2px">${esc(t.titel)}</div></div>
      <span class="pill warm">Inspiratie</span>
    </a>`;
  return `
    <div class="row between" style="padding-top:20px">
      <div><div class="muted">Ingelogd als</div><h1>Hoi ${esc(getWho())}</h1></div>
      <button class="btn ghost" data-action="uitloggen" style="min-height:40px">Uitloggen</button>
    </div>
    ${lokaalAanwezig() ? `<div class="note soft stack">
      <span>Op deze telefoon staan nog reizen of verhalen uit de eerste versie. Zet ze over, dan ziet het hele gezin ze.</span>
      <button class="btn" data-action="overzetten" id="overzetKnop">Overzetten</button>
    </div>` : ''}
    <h2>Jullie reizen</h2>
    <div class="stack">${trips.length ? trips.map(kaart).join('') : '<p class="muted">Nog geen reizen.</p>'}</div>
    <a class="btn dashed block" href="#/nieuw">+ Nieuwe reis</a>`;
}

function scTripForm(t) {
  const nieuw = !t;
  t = t || { wie: GEZIN.slice(), vervoer: 'Auto', doel: [], tempo: 'Rustig', budget: '', bestemming: '', titel: '', van: '', tot: '', wensen: '' };
  const weet = nieuw ? false : !!t.bestemming;
  return `
    <a class="back" href="${nieuw ? '#/' : `#/reis/${t.id}`}">← ${nieuw ? 'Reizen' : 'Terug'}</a>
    <h1>${nieuw ? 'Nieuwe reis' : 'Reis bewerken'}</h1>
    <form id="tripform" class="stack" style="gap:18px" data-id="${t.id || ''}">
      <div class="chips toggle2 grid2" data-group="mode" data-multi="0">
        <button type="button" class="chip" data-action="chip" data-v="inspireer" aria-pressed="${!weet}">Inspireer me</button>
        <button type="button" class="chip" data-action="chip" data-v="weet" aria-pressed="${weet}">Ik weet waar</button>
      </div>
      <div id="bestemmingVeld" ${weet ? '' : 'hidden'}>
        <label class="lbl" for="bestemming">Waar naartoe?</label>
        <input type="text" id="bestemming" name="bestemming" value="${esc(t.bestemming)}" placeholder="Bijv. Delft">
      </div>
      <div>
        <label class="lbl" for="titel">Naam van de reis</label>
        <input type="text" id="titel" name="titel" value="${esc(t.titel)}" placeholder="Bijv. Meivakantie 2027">
      </div>
      <div class="grid2">
        <div><label class="lbl" for="van">Van</label><input type="date" id="van" name="van" value="${esc(t.van)}"></div>
        <div><label class="lbl" for="tot">Tot en met</label><input type="date" id="tot" name="tot" value="${esc(t.tot)}"></div>
      </div>
      <fieldset><legend>Wie gaan er mee?</legend>${chips('wie', GEZIN, t.wie || [], true)}</fieldset>
      <fieldset><legend>Type vervoer</legend>${chips('vervoer', VERVOER, [t.vervoer], false)}</fieldset>
      <fieldset><legend>Doel van de reis</legend>${chips('doel', DOEL, t.doel || [], true)}</fieldset>
      <fieldset><legend>Tempo</legend>${chips('tempo', TEMPO, [t.tempo], false)}</fieldset>
      <fieldset><legend>Budget (optioneel)</legend>${chips('budget', BUDGET, [t.budget], false)}</fieldset>
      <div>
        <label class="lbl" for="wensen">Nog iets dat we moeten weten?</label>
        <textarea id="wensen" name="wensen" placeholder="Bijv. dochters willen zwemmen, geen lange autoritten, vegetarisch">${esc(t.wensen)}</textarea>
      </div>
      <button class="btn block" type="submit">${nieuw ? 'Reis aanmaken' : 'Opslaan'}</button>
    </form>`;
}

const veiligeLink = (u) => /^https:\/\//.test(u || '') ? u : '';
const linkjes = (x) => {
  const kaart = veiligeLink(x.link), web = veiligeLink(x.website);
  return kaart || web ? `<span class="links">${kaart ? `<a href="${esc(kaart)}" target="_blank" rel="noopener">Kaart</a>` : ''}${web ? `<a href="${esc(web)}" target="_blank" rel="noopener">Website</a>` : ''}</span>` : '';
};

function tipKaart(t, tip) {
  return `
    <div class="card tip">
      <div class="body">
        <a href="#/tip/${t.id}/${tip.cat}/${tip.id}" style="color:inherit;display:flex;flex-direction:column;gap:4px">
          <span class="titel">${esc(tip.titel)}</span>
          ${tip.info ? `<span class="info">${esc(tip.info)}</span>` : ''}
          <span class="meta">${tip.label ? `<span class="pill ${esc(tip.soort || 'info')}">${esc(tip.label)}</span>` : ''}${tip.dag ? `<span class="pill info">${esc(fmt(tip.dag))}${tip.dagdeel ? ' · ' + esc(tip.dagdeel.toLowerCase()) : ''}</span>` : ''}</span>
        </a>
        ${linkjes(tip)}
      </div>
      <button class="iconbtn ${tip.fav ? 'on' : ''}" data-action="fav" data-trip="${t.id}" data-id="${tip.id}" aria-label="${tip.fav ? 'Verwijder uit favorieten' : 'Bewaar als favoriet'}" aria-pressed="${!!tip.fav}">${tip.fav ? ICON.hartAan : ICON.hartUit}</button>
    </div>`;
}

const LEEG = {
  doen: 'Nog geen bezienswaardigheden of activiteiten.',
  eten: 'Nog geen lunch- of dinerplekken.',
  slapen: 'Nog geen verblijf. Geboekt? Zet het hier, dan staat het bij de reis.'
};

// Voorstellen van Claude per reis en soort. Ze worden bij de reis bewaard (trip.voorstellen),
// zodat ze niet bij elk openen opnieuw geld kosten. Tijdens het zoeken of bij een fout staat
// de tijdelijke stand in bezigFout.
const bezigFout = {};
const autoGeprobeerd = new Set();
const vsVan = (t, cat) => bezigFout[`${t.id}:${cat}`] || (t.voorstellen && t.voorstellen[cat]) || null;

async function zoekTips(tripId, cat, extra) {
  const sleutel = `${tripId}:${cat}`;
  if (bezigFout[sleutel] && bezigFout[sleutel].bezig) return;
  bezigFout[sleutel] = { bezig: true, extra };
  render();
  try {
    const r = await store.tips(await store.getTrip(tripId), cat, extra);
    const t = await store.getTrip(tripId);
    t.voorstellen = t.voorstellen || {};
    t.voorstellen[cat] = { extra, lijst: r.voorstellen || [], afgevallen: r.afgevallen || 0, datum: new Date().toISOString() };
    await store.saveTrip(t);
    delete bezigFout[sleutel];
  } catch (err) {
    bezigFout[sleutel] = { extra, fout: err.message || String(err) };
  }
  render();
}
const ZOEK_TEKST = { doen: 'Zoek dingen om te doen', eten: 'Zoek lunch en diner', slapen: 'Zoek verblijf' };

function zoekBlok(t, cat) {
  const v = vsVan(t, cat);
  const kop = `
    <form id="zoekform" class="card stack" data-trip="${t.id}" data-cat="${cat}">
      <label class="lbl" for="zoekextra" style="margin:0">Tips laten voorstellen door Claude</label>
      <input type="text" id="zoekextra" name="extra" placeholder="Optioneel, bijv. vegetarisch, dichtbij het theater" value="${esc(v && v.extra)}">
      <button class="btn" type="submit" ${v && v.bezig ? 'disabled' : ''}>${v && v.bezig ? 'Claude zoekt… (± 30 seconden)' : ZOEK_TEKST[cat]}</button>
      <span class="muted small">Elke plek wordt gecontroleerd met Google: bestaat hij, is hij open, waar ligt hij.</span>
    </form>`;
  if (!v || v.bezig) return kop;
  if (v.fout) return kop + `<div class="note warm" role="alert">${esc(v.fout)}</div>`;
  const kaarten = v.lijst.map((x, i) => `
    <div class="card tip">
      <div class="body">
        <span class="titel">${esc(x.titel)}</span>
        <span class="info">${esc(x.info)}</span>
        <span class="meta"><span class="pill ${esc(x.soort)}">${esc(x.label)}</span>${x.dag ? `<span class="pill info">${esc(fmt(x.dag))}${x.dagdeel ? ' · ' + esc(x.dagdeel.toLowerCase()) : ''}</span>` : ''}</span>
        ${linkjes(x)}
      </div>
      ${x.bewaard ? '<span class="pill ok" style="align-self:center">Bewaard</span>'
        : `<button class="btn ghost" style="min-height:40px;align-self:center" data-action="bewaarVoorstel" data-trip="${t.id}" data-cat="${cat}" data-i="${i}">Bewaar</button>`}
    </div>`).join('');
  return kop + `
    <div class="stack">
      <div class="row between"><h3>Voorstellen</h3><button class="back" data-action="wisVoorstellen" data-trip="${t.id}" data-cat="${cat}" style="min-height:36px">Wissen</button></div>
      ${v.lijst.length ? kaarten : '<p class="muted">Geen voorstellen die de controle doorstonden. Probeer het met een andere wens.</p>'}
      ${v.afgevallen ? `<span class="muted small">${v.afgevallen} voorstel${v.afgevallen > 1 ? 'len' : ''} vielen af omdat Google ze niet kon vinden of ze gesloten zijn.</span>` : ''}
    </div>`;
}

// ---------- kaart (Leaflet + OpenStreetMap, geen sleutel nodig) ----------
let kaartData = null;   // punten voor de kaart op het huidige scherm
let kaart = null;       // Leaflet-kaart die nu getoond wordt
const geoGeprobeerd = new Set();

function kaartBlok(t, cat, lijst) {
  const v = vsVan(t, cat);
  const punten = [
    ...lijst.filter((x) => x.lat != null).map((x) => ({ ...x, soortPunt: 'tip' })),
    ...((v && v.lijst) || []).filter((x) => x.lat != null && !x.bewaard).map((x, i) => ({ ...x, soortPunt: 'voorstel', i: v.lijst.indexOf(x) }))
  ];
  const zoeken = t.tips.some((x) => x.lat == null && !x.geo);
  kaartData = { tripId: t.id, cat, punten, zoeken };
  if (!punten.length && !zoeken) return '';
  return `<div class="kaartwrap">
      <div id="kaart" role="region" aria-label="Kaart met ${cat === 'eten' ? 'eetplekken' : cat === 'slapen' ? 'verblijf' : 'dingen om te doen'}"></div>
      <div class="legenda muted small"><span><i class="stip tip"></i>bewaard</span><span><i class="stip voorstel"></i>voorstel</span>${zoeken ? '<span id="kaartstatus">Plekken worden op de kaart gezet…</span>' : ''}</div>
    </div>`;
}

let leafletBelofte = null;
function laadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletBelofte) return leafletBelofte;
  leafletBelofte = new Promise((res, rej) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='; css.crossOrigin = '';
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='; js.crossOrigin = '';
    js.onload = () => res(window.L); js.onerror = () => { leafletBelofte = null; rej(new Error('Kaart kon niet laden')); };
    document.head.appendChild(js);
  });
  return leafletBelofte;
}

function popupHtml(p, d) {
  const knop = p.soortPunt === 'voorstel'
    ? `<button class="btn" style="min-height:36px;margin-top:6px" data-action="bewaarVoorstel" data-trip="${d.tripId}" data-cat="${d.cat}" data-i="${p.i}">Bewaar</button>`
    : `<a href="#/tip/${d.tripId}/${p.cat}/${p.id}">Open tip</a>`;
  return `<strong>${esc(p.titel)}</strong>${p.label ? `<br><span class="pill ${esc(p.soort || 'info')}">${esc(p.label)}</span>` : ''}
    <div class="links" style="margin-top:4px">${knop}${veiligeLink(p.link) ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">Google Maps</a>` : ''}</div>`;
}

async function tekenKaart() {
  if (kaart) { kaart.remove(); kaart = null; }
  const el = document.getElementById('kaart');
  const d = kaartData;
  if (!el || !d) return;
  let L;
  try { L = await laadLeaflet(); } catch (err) { el.innerHTML = `<p class="muted" style="padding:12px">${esc(err.message)}</p>`; return; }
  if (!document.body.contains(el)) return;
  kaart = L.map(el, { scrollWheelZoom: false, tap: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(kaart);
  const lagen = d.punten.map((p) => L.marker([p.lat, p.lng], {
    icon: L.divIcon({ className: '', html: `<i class="stip groot ${p.soortPunt}"></i>`, iconSize: [22, 22], iconAnchor: [11, 11] }),
    title: p.titel, alt: p.titel
  }).bindPopup(popupHtml(p, d)).addTo(kaart));
  if (lagen.length) kaart.fitBounds(L.featureGroup(lagen).getBounds().pad(0.2), { maxZoom: 15 });
  else kaart.setView([52.1, 5.3], 7);
  if (d.zoeken) zoekCoordinaten(d.tripId);
}

// Tips zonder coördinaten één keer opzoeken via Google Places en opslaan bij de reis.
async function zoekCoordinaten(tripId) {
  if (geoGeprobeerd.has(tripId)) return;
  geoGeprobeerd.add(tripId);
  const status = () => document.getElementById('kaartstatus');
  try {
    const t = await store.getTrip(tripId);
    const open = t.tips.filter((x) => x.lat == null && !x.geo);
    if (!open.length) return;
    const r = await store.coordinaten(t.bestemming, open.map((x) => ({ id: x.id, titel: x.titel })));
    for (const p of r.punten || []) {
      const tip = t.tips.find((x) => x.id === p.id);
      if (!tip) continue;
      if (p.lat != null) { tip.lat = p.lat; tip.lng = p.lng; if (!tip.link && p.link) tip.link = p.link; }
      else tip.geo = 'niet gevonden';
    }
    await store.saveTrip(t);
    if (location.hash.includes(tripId)) render();
  } catch (err) {
    if (status()) status().textContent = 'Plekken konden niet op de kaart: ' + (err.message || err);
  }
}

function scReis(t, tab) {
  const heroSub = [wanneer(t), wieTekst(t), t.vervoer].filter(Boolean).join(' · ');
  const hero = `
    <div class="hero">
      <a class="back" href="#/">← Reizen</a>
      <h1>${esc(t.titel)}</h1>
      <div class="sub">${esc(heroSub)}</div>
    </div>`;
  const onder = `
    <div class="grid2" style="margin-top:8px">
      <a class="btn ghost" href="#/bewerk/${t.id}">Reis bewerken</a>
      <a class="btn ghost" href="#/dagboek/${t.id}">Dagboek</a>
    </div>
    <button class="btn danger block" data-action="delTrip" data-id="${t.id}">Reis verwijderen</button>`;

  if (!t.bestemming) {
    const profiel = [
      ['Wie', wieTekst(t)], ['Vervoer', t.vervoer], ['Doel', (t.doel || []).join(', ')],
      ['Tempo', t.tempo], ['Budget', t.budget], ['Wensen', t.wensen]
    ].filter(([, v]) => v);
    return `${hero}
      <div class="card stack">
        <h3>Jullie profiel voor deze reis</h3>
        ${profiel.length ? profiel.map(([k, v]) => `<div class="row" style="align-items:flex-start"><span class="muted" style="width:72px;flex:none">${k}</span><span>${esc(v)}</span></div>`).join('') : '<p class="muted">Nog niets ingevuld.</p>'}
      </div>
      <div class="note soft">Ideeën laten voorstellen komt in de volgende stap: Claude kiest bestemmingen die bij dit profiel passen, Google Places controleert ze. Tot die tijd kun je hieronder zelf een bestemming kiezen.</div>
      <form id="kiesform" class="card stack" data-id="${t.id}">
        <label class="lbl" for="kies">Bestemming gekozen?</label>
        <input type="text" id="kies" name="kies" placeholder="Bijv. Zuid-Limburg" required>
        <button class="btn" type="submit">Ga plannen</button>
      </form>
      ${onder}`;
  }

  const tabs = [...CATS, ['plan', 'Planning']].map(([id, label]) =>
    `<a href="#/reis/${t.id}/${id}" ${tab === id ? 'aria-current="page"' : ''}>${label}</a>`).join('');
  let inhoud = '';
  if (tab === 'plan') {
    const ds = dagen(t);
    const volg = (a, b) => DAGDELEN.indexOf(a.dagdeel) - DAGDELEN.indexOf(b.dagdeel);
    const los = t.tips.filter((x) => !x.dag && x.soort !== 'nee').sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0));
    inhoud = ds.length ? ds.map((d) => {
      const items = t.tips.filter((x) => x.dag === d).sort(volg);
      return `<div class="card day"><h3>${esc(fmtLang(d))}</h3>
        ${items.length ? items.map((x) => `<a class="slot" href="#/tip/${t.id}/${x.cat}/${x.id}" style="color:inherit"><span class="t">${esc(x.dagdeel || '—')}</span><span>${esc(x.titel)}</span></a>`).join('') : '<p class="muted">Nog niets gepland. Open een tip en kies een dag.</p>'}
      </div>`;
    }).join('') : '<div class="note warm">Vul eerst de data van de reis in, dan verschijnen hier de dagen.</div>';
    if (los.length) inhoud += `<div class="card stack"><h3>Nog niet ingepland</h3>${los.map((x) => `<a href="#/tip/${t.id}/${x.cat}/${x.id}" class="row between" style="color:inherit;min-height:36px"><span>${esc(x.titel)}</span>${x.fav ? '<span class="pill ok">favoriet</span>' : ''}</a>`).join('')}</div>`;
  } else {
    const lijst = t.tips.filter((x) => x.cat === tab);
    // Leeg tabblad zonder voorstellen: één keer vanzelf laten zoeken.
    const ak = `${t.id}:${tab}`;
    if (!lijst.length && !vsVan(t, tab) && !autoGeprobeerd.has(ak)) {
      autoGeprobeerd.add(ak);
      setTimeout(() => zoekTips(t.id, tab, ''), 0);
    }
    inhoud = kaartBlok(t, tab, lijst) + (lijst.length ? `<div class="stack">${lijst.map((x) => tipKaart(t, x)).join('')}</div>` : `<div class="card"><p class="muted" style="margin:0">${LEEG[tab]}</p></div>`)
      + `<a class="btn dashed block" href="#/tip/${t.id}/${tab}">+ Tip zelf toevoegen</a>`
      + zoekBlok(t, tab);
  }
  return `${hero}<div class="tabs" role="tablist">${tabs}</div>${inhoud}${onder}`;
}

function scTip(t, cat, tip) {
  const nieuw = !tip;
  tip = tip || { cat, titel: '', info: '', label: '', soort: 'info', dag: '', dagdeel: '' };
  const opt = (lijst, waarde) => lijst.map(([v, l]) => `<option value="${esc(v)}" ${v === waarde ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `
    <a class="back" href="#/reis/${t.id}/${cat}">← ${esc(t.titel)}</a>
    <h1>${nieuw ? 'Tip toevoegen' : 'Tip bewerken'}</h1>
    <form id="tipform" class="stack" style="gap:16px" data-trip="${t.id}" data-id="${tip.id || ''}">
      <div><label class="lbl" for="tt">Naam</label><input type="text" id="tt" name="titel" value="${esc(tip.titel)}" required></div>
      <div><label class="lbl" for="ti">Toelichting</label><textarea id="ti" name="info" placeholder="Adres, openingstijden, waarom leuk">${esc(tip.info)}</textarea></div>
      <div class="grid2">
        <div><label class="lbl" for="tc">Soort</label><select id="tc" name="cat">${opt(CATS, tip.cat)}</select></div>
        <div><label class="lbl" for="ts">Kleur label</label><select id="ts" name="soort">${opt(SOORTEN, tip.soort)}</select></div>
      </div>
      <div><label class="lbl" for="tl">Label</label><input type="text" id="tl" name="label" value="${esc(tip.label)}" placeholder="Bijv. Geboekt, Reserveren!, Gesloten"></div>
      <div class="grid2">
        <div><label class="lbl" for="td">Dag</label><select id="td" name="dag">${opt([['', 'Niet ingepland'], ...dagen(t).map((d) => [d, fmt(d)])], tip.dag)}</select></div>
        <div><label class="lbl" for="tp">Dagdeel</label><select id="tp" name="dagdeel">${opt([['', '—'], ...DAGDELEN.map((d) => [d, d])], tip.dagdeel)}</select></div>
      </div>
      <button class="btn block" type="submit">Opslaan</button>
      ${nieuw ? '' : `<button type="button" class="btn danger block" data-action="delTip" data-trip="${t.id}" data-id="${tip.id}">Tip verwijderen</button>`}
    </form>`;
}

function scDagboekLijst(trips) {
  return `
    <h1 style="padding-top:20px">Dagboek</h1>
    <p class="muted">Kies een reis om foto's en verhalen te bekijken of toe te voegen.</p>
    <div class="stack">${trips.map((t) => `<a class="card row between" href="#/dagboek/${t.id}"><span style="font-weight:700">${esc(t.titel)}</span><span class="muted small">${esc(wanneer(t))}</span></a>`).join('')}</div>`;
}

function scDagboek(t, moments) {
  return `
    <a class="back" href="#/dagboek">← Dagboek</a>
    <h1>${esc(t.titel)}</h1>
    <p class="muted" style="margin:0">${esc(wanneer(t))}</p>
    ${moments.length ? `<div class="stack" style="gap:14px">${moments.map((m) => `
      <article class="card moment">
        ${m.fotoId ? `<img data-foto="${m.fotoId}" alt="Foto bij ${esc(m.plek || fmt(m.datum))}" width="1600" height="1200">` : ''}
        <div class="txt">
          <div class="row between"><span class="muted small">${esc([fmt(m.datum), m.plek, 'door ' + m.door].filter(Boolean).join(' · '))}</span>
          <a href="#/moment/${t.id}/${m.id}" class="small" style="font-weight:700">Bewerk</a></div>
          ${m.tekst ? `<div class="verhaal">${esc(m.tekst)}</div>` : ''}
        </div>
      </article>`).join('')}</div>` : '<div class="card"><p class="muted" style="margin:0">Nog geen momenten. Voeg een foto met een paar zinnen toe.</p></div>'}
    <a class="btn block" href="#/moment/${t.id}">+ Moment toevoegen</a>
    <p class="muted small">Foto's en verhalen zijn zichtbaar voor het hele gezin. Delen met familie via een privélink volgt.</p>`;
}

function scMoment(t, m) {
  const nieuw = !m;
  const ds = dagen(t);
  const standaard = ds.includes(vandaag()) || !ds.length ? vandaag() : ds[0];
  m = m || { datum: standaard, plek: '', tekst: '', fotoId: null };
  return `
    <a class="back" href="#/dagboek/${t.id}">← ${esc(t.titel)}</a>
    <h1>${nieuw ? 'Moment toevoegen' : 'Moment bewerken'}</h1>
    <form id="momentform" class="stack" style="gap:16px" data-trip="${t.id}" data-id="${m.id || ''}">
      <div>
        <span class="lbl">Foto</span>
        <label class="fotokies" for="foto" id="fotoPreview">${m.fotoId ? `<img data-foto="${m.fotoId}" alt="Huidige foto">` : 'Tik om een foto te kiezen of te maken'}</label>
        <input class="sr" type="file" id="foto" name="foto" accept="image/*">
      </div>
      <div class="grid2">
        <div><label class="lbl" for="md">Datum</label><input type="date" id="md" name="datum" value="${esc(m.datum)}" required></div>
        <div><label class="lbl" for="mp">Plek</label><input type="text" id="mp" name="plek" value="${esc(m.plek)}" placeholder="Bijv. Nieuwe Kerk"></div>
      </div>
      <div><label class="lbl" for="mt">Verhaal</label><textarea id="mt" name="tekst" rows="5" placeholder="Wat maakten jullie mee?">${esc(m.tekst)}</textarea></div>
      <button class="btn block" type="submit" id="momentSave">Opslaan</button>
      ${nieuw ? '' : `<button type="button" class="btn danger block" data-action="delMoment" data-trip="${t.id}" data-id="${m.id}">Moment verwijderen</button>`}
    </form>`;
}

const nietGevonden = () => '<h1 style="padding-top:20px">Niet gevonden</h1><p class="muted">Deze reis bestaat niet (meer) op dit toestel.</p><a class="btn" href="#/">Naar reizen</a>';

// ---------- weergave ----------
function navHtml(actief) {
  return [['reizen', '#/', 'Reizen'], ['nieuw', '#/nieuw', 'Nieuwe reis'], ['dagboek', '#/dagboek', 'Dagboek']]
    .map(([k, h, l]) => `<a href="${h}" ${actief === k ? 'aria-current="page"' : ''}>${ICON[k]}${l}</a>`).join('');
}

async function show(html, nav) {
  fotoUrls.forEach((u) => URL.revokeObjectURL(u));
  fotoUrls = [];
  if (kaart) { kaart.remove(); kaart = null; }
  if (!html.includes('id="kaart"')) kaartData = null;
  $app.innerHTML = html;
  $nav.innerHTML = nav ? navHtml(nav) : '';
  if (location.hash !== lastRoute) { window.scrollTo(0, 0); lastRoute = location.hash; }
  if (document.getElementById('kaart')) tekenKaart();
  for (const img of $app.querySelectorAll('img[data-foto]')) {
    const blob = await store.fotoGet(img.dataset.foto);
    if (blob) { const u = URL.createObjectURL(blob); fotoUrls.push(u); img.src = u; img.removeAttribute('width'); img.removeAttribute('height'); }
  }
}

async function render() {
  try { return await route(); }
  catch (err) { return show(scFout(err && err.message ? err.message : String(err)), null); }
}

async function route() {
  if (herstelModus) return show(scNieuwWachtwoord(), null);
  if (!(await auth.sessie())) { ik = null; return show(scLogin(), null); }
  if (!ik) ik = await auth.ik();
  if (!ik || !ik.naam) return show(scGeenToegang(), null);
  if (!(await store.isSeeded())) {
    for (const t of seedTrips(getWho())) await store.saveTrip(t);
    await store.markSeeded();
  }
  const [r, a, b, c] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const trip = a ? await store.getTrip(a) : null;
  switch (r) {
    case undefined: return show(scReizen(await store.listTrips()), 'reizen');
    case 'nieuw': return show(scTripForm(null), 'nieuw');
    case 'bewerk': return show(trip ? scTripForm(trip) : nietGevonden(), 'reizen');
    case 'reis': return show(trip ? scReis(trip, b || 'doen') : nietGevonden(), 'reizen');
    case 'tip': return show(trip ? scTip(trip, b || 'doen', c ? trip.tips.find((x) => x.id === c) : null) : nietGevonden(), 'reizen');
    case 'dagboek': return show(a ? (trip ? scDagboek(trip, await store.listMoments(a)) : nietGevonden()) : scDagboekLijst(await store.listTrips()), 'dagboek');
    case 'moment': return show(trip ? scMoment(trip, b ? await store.getMoment(b) : null) : nietGevonden(), 'dagboek');
    default: return show(nietGevonden(), 'reizen');
  }
}

// ---------- foto verkleinen ----------
async function verklein(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}

// ---------- acties ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, v, id, trip: tripId } = el.dataset;
  if (action === 'loginModus') {
    const email = (document.getElementById('le') || {}).value || '';
    return show(scLogin(v, '', email), null);
  }
  if (action === 'uitloggen') { await auth.uitloggen(); ik = null; go('#/'); return render(); }
  if (action === 'opnieuw') return render();
  if (action === 'wisVoorstellen') {
    const cat = el.dataset.cat;
    delete bezigFout[`${tripId}:${cat}`];
    const t = await store.getTrip(tripId);
    if (t.voorstellen) { delete t.voorstellen[cat]; await store.saveTrip(t); }
    autoGeprobeerd.add(`${tripId}:${cat}`);
    return render();
  }
  if (action === 'bewaarVoorstel') {
    el.disabled = true;
    const t = await store.getTrip(tripId);
    const v = t.voorstellen && t.voorstellen[el.dataset.cat];
    const x = v && v.lijst[Number(el.dataset.i)];
    if (!x || x.bewaard) return render();
    t.tips.push({ id: uid(), fav: false, cat: x.cat, titel: x.titel, info: x.info, label: x.label, soort: x.soort, dag: x.dag, dagdeel: x.dagdeel, link: x.link, website: x.website, lat: x.lat ?? null, lng: x.lng ?? null, bron: 'claude' });
    x.bewaard = true;
    await store.saveTrip(t);
    return render();
  }
  if (action === 'overzetten') {
    el.disabled = true; el.textContent = 'Bezig met overzetten…';
    try { await overzetten(); return render(); }
    catch (err) { el.disabled = false; el.textContent = 'Overzetten'; alert('Overzetten lukte niet: ' + err.message); }
    return;
  }
  if (action === 'chip') {
    const groep = el.closest('[data-group]');
    if (groep.dataset.multi === '1') el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
    else {
      const was = el.getAttribute('aria-pressed') === 'true';
      groep.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      // Bij een enkele keuze kun je opnieuw tikken om te wissen, behalve bij de modus.
      el.setAttribute('aria-pressed', groep.dataset.group === 'mode' ? 'true' : String(!was));
    }
    if (groep.dataset.group === 'mode') document.getElementById('bestemmingVeld').hidden = v !== 'weet';
    return;
  }
  if (action === 'fav') {
    const t = await store.getTrip(tripId);
    const tip = t.tips.find((x) => x.id === id);
    tip.fav = !tip.fav;
    await store.saveTrip(t);
    return render();
  }
  if (action === 'delTrip') {
    const t = await store.getTrip(id);
    if (confirm(`"${t.titel}" verwijderen, met alle tips, foto's en verhalen? Dit kan niet ongedaan worden.`)) { await store.deleteTrip(id); go('#/'); }
    return;
  }
  if (action === 'delTip') {
    const t = await store.getTrip(tripId);
    const tip = t.tips.find((x) => x.id === id);
    if (confirm(`Tip "${tip.titel}" verwijderen?`)) { t.tips = t.tips.filter((x) => x.id !== id); await store.saveTrip(t); go(`#/reis/${t.id}/${tip.cat}`); }
    return;
  }
  if (action === 'delMoment') {
    if (confirm('Dit moment met foto verwijderen? Dit kan niet ongedaan worden.')) { await store.deleteMoment(id); go(`#/dagboek/${tripId}`); }
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id !== 'foto' || !e.target.files[0]) return;
  const u = URL.createObjectURL(e.target.files[0]);
  fotoUrls.push(u);
  document.getElementById('fotoPreview').innerHTML = `<img src="${u}" alt="Gekozen foto">`;
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const knop = e.target.querySelector('button[type=submit]');
  if (knop) knop.disabled = true;
  try { await verwerk(e.target); }
  catch (err) { alert('Dat lukte niet: ' + (err && err.message ? err.message : err)); }
  finally { if (knop && knop.isConnected && knop.id !== 'momentSave') knop.disabled = false; }
});

async function overzetten() {
  const oud = await lokaal.listTrips();
  const bestaand = await store.listTrips();
  for (const t of oud) {
    const zelfde = bestaand.find((b) => b.titel.toLowerCase() === t.titel.toLowerCase());
    const doelId = zelfde ? zelfde.id : t.id;
    if (!zelfde) await store.saveTrip(t);
    else {
      const extra = t.tips.filter((x) => !zelfde.tips.some((y) => y.titel.toLowerCase() === x.titel.toLowerCase()));
      if (extra.length) { zelfde.tips.push(...extra); await store.saveTrip(zelfde); }
    }
    for (const m of await lokaal.listMoments(t.id)) {
      if (m.fotoId) {
        const blob = await lokaal.fotoGet(m.fotoId);
        if (blob) await store.fotoPut(m.fotoId, blob); else m.fotoId = null;
      }
      await store.saveMoment({ ...m, tripId: doelId });
    }
  }
  await lokaalWissen();
}

async function verwerk(f) {
  const fd = new FormData(f);
  const val = (k) => String(fd.get(k) || '').trim();

  if (f.id === 'loginform') {
    const modus = f.dataset.modus;
    const email = val('email').toLowerCase();
    try {
      if (modus === 'vergeten') {
        await auth.vergeten(email);
        return show(scLogin('inloggen', 'Als dit adres bij het gezin hoort, staat er een mail met een herstellink klaar. Open die op deze telefoon.', email), null);
      }
      if (modus === 'registreren') {
        const direct = await auth.registreren(email, val('wachtwoord'));
        if (!direct) return show(scLogin('inloggen', 'Bevestig eerst je e-mailadres via de mail die je net kreeg, en log daarna hier in.', email), null);
      } else {
        await auth.inloggen(email, val('wachtwoord'));
      }
      ik = null;
      go('#/');
      return render();
    } catch (err) {
      const m = String(err.message || err);
      const nl = /invalid login/i.test(m) ? 'E-mailadres of wachtwoord klopt niet.'
        : /already registered/i.test(m) ? 'Voor dit adres bestaat al een account. Log in, of kies "Wachtwoord vergeten?".'
        : /geen toegang|database error saving new user/i.test(m) ? 'Dit e-mailadres staat niet op de gezinslijst.'
        : /email not confirmed/i.test(m) ? 'Bevestig eerst je e-mailadres via de mail die je kreeg.'
        : /password/i.test(m) ? 'Kies een wachtwoord van minstens 8 tekens.'
        : m;
      return show(scLogin(modus, nl, email), null);
    }
  }
  if (f.id === 'zoekform') return zoekTips(f.dataset.trip, f.dataset.cat, val('extra'));
  if (f.id === 'wwform') {
    try { await auth.nieuwWachtwoord(val('wachtwoord')); }
    catch (err) { return show(scNieuwWachtwoord('Dat lukte niet: ' + err.message), null); }
    herstelModus = false; ik = null; go('#/');
    return render();
  }

  if (f.id === 'tripform') {
    const bestaand = f.dataset.id ? await store.getTrip(f.dataset.id) : null;
    const weet = gekozenChips(f, 'mode')[0] === 'weet';
    const bestemming = weet ? val('bestemming') : '';
    let van = val('van'), tot = val('tot');
    if (van && tot && tot < van) [van, tot] = [tot, van];
    if (van && !tot) tot = van;
    const t = {
      ...(bestaand || { id: uid(), tips: [], door: getWho(), gemaakt: new Date().toISOString() }),
      titel: val('titel') || bestemming || 'Nieuwe reis', bestemming, van, tot,
      wie: gekozenChips(f, 'wie'), vervoer: gekozenChips(f, 'vervoer')[0] || '', doel: gekozenChips(f, 'doel'),
      tempo: gekozenChips(f, 'tempo')[0] || '', budget: gekozenChips(f, 'budget')[0] || '', wensen: val('wensen')
    };
    // Tips die buiten de nieuwe data vallen, gaan terug naar 'niet ingepland'.
    const ds = dagen(t);
    t.tips.forEach((x) => { if (x.dag && !ds.includes(x.dag)) { x.dag = ''; x.dagdeel = ''; } });
    await store.saveTrip(t);
    return go(`#/reis/${t.id}`);
  }
  if (f.id === 'kiesform') {
    const t = await store.getTrip(f.dataset.id);
    t.bestemming = val('kies');
    if (/^nieuwe reis$/i.test(t.titel)) t.titel = t.bestemming;
    await store.saveTrip(t);
    return render();
  }
  if (f.id === 'tipform') {
    const t = await store.getTrip(f.dataset.trip);
    const data = { titel: val('titel'), info: val('info'), cat: val('cat'), label: val('label'), soort: val('soort'), dag: val('dag'), dagdeel: val('dagdeel') };
    const i = t.tips.findIndex((x) => x.id === f.dataset.id);
    if (i >= 0) t.tips[i] = { ...t.tips[i], ...data }; else t.tips.push({ id: uid(), fav: false, ...data });
    await store.saveTrip(t);
    return go(`#/reis/${t.id}/${data.cat}`);
  }
  if (f.id === 'momentform') {
    const knop = document.getElementById('momentSave');
    knop.disabled = true; knop.textContent = 'Bezig met opslaan…';
    try {
      const oud = f.dataset.id ? await store.getMoment(f.dataset.id) : null;
      const m = { ...(oud || { id: uid(), tripId: f.dataset.trip, door: getWho(), gemaakt: new Date().toISOString(), fotoId: null }), datum: val('datum'), plek: val('plek'), tekst: val('tekst') };
      const file = fd.get('foto');
      if (file && file.size) {
        const blob = await verklein(file);
        m.fotoId = await store.fotoPut(m.fotoId || uid(), blob);
      }
      await store.saveMoment(m);
      go(`#/dagboek/${m.tripId}`);
    } catch (err) {
      knop.disabled = false; knop.textContent = 'Opslaan';
      alert('Opslaan lukte niet: ' + (err && err.message ? err.message : err));
    }
  }
}

auth.opHerstel(() => { herstelModus = true; render(); });
window.addEventListener('hashchange', render);
render();
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  alert('Dat lukte niet: ' + (r && r.message ? r.message : r));
});
