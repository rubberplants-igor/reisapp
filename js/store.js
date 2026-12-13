// Gegevenslaag op Supabase: reizen, momenten en foto's worden gedeeld met het hele gezin.
// Toegang regelen de regels in supabase/schema.sql: alleen ingelogde gezinsleden.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=5';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export const uid = () => crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

const fotoCache = new Map();
const nu = () => new Date().toISOString();
function check({ data, error }) {
  if (error) throw new Error(error.message || String(error));
  return data;
}
const fotoPad = (id) => `${id}.jpg`;

export const store = {
  async isSeeded() {
    const d = check(await sb.from('app_meta').select('value').eq('key', 'seeded').maybeSingle());
    return !!(d && d.value);
  },
  async markSeeded() { check(await sb.from('app_meta').upsert({ key: 'seeded', value: true })); },

  async listTrips() {
    const rows = check(await sb.from('trips').select('id, data'));
    return rows.map((r) => ({ ...r.data, id: r.id }))
      .sort((a, b) => (a.van || '9999').localeCompare(b.van || '9999'));
  },
  async getTrip(id) {
    const r = check(await sb.from('trips').select('id, data').eq('id', id).maybeSingle());
    return r ? { ...r.data, id: r.id } : null;
  },
  async saveTrip(trip) {
    check(await sb.from('trips').upsert({ id: trip.id, data: trip, updated_at: nu() }));
    return trip;
  },
  async deleteTrip(id) {
    const ms = await store.listMoments(id);
    const paden = ms.filter((m) => m.fotoId).map((m) => fotoPad(m.fotoId));
    if (paden.length) check(await sb.storage.from('fotos').remove(paden));
    check(await sb.from('trips').delete().eq('id', id));
  },

  async listMoments(tripId) {
    const rows = check(await sb.from('moments').select('id, trip_id, data').eq('trip_id', tripId));
    return rows.map((r) => ({ ...r.data, id: r.id, tripId: r.trip_id }))
      .sort((a, b) => (a.datum + a.gemaakt).localeCompare(b.datum + b.gemaakt));
  },
  async getMoment(id) {
    const r = check(await sb.from('moments').select('id, trip_id, data').eq('id', id).maybeSingle());
    return r ? { ...r.data, id: r.id, tripId: r.trip_id } : null;
  },
  async saveMoment(m) {
    check(await sb.from('moments').upsert({ id: m.id, trip_id: m.tripId, data: m, updated_at: nu() }));
    return m;
  },
  async deleteMoment(id) {
    const m = await store.getMoment(id);
    if (m && m.fotoId) check(await sb.storage.from('fotos').remove([fotoPad(m.fotoId)]));
    check(await sb.from('moments').delete().eq('id', id));
  },

  async fotoPut(id, blob) {
    check(await sb.storage.from('fotos').upload(fotoPad(id), blob, { upsert: true, contentType: 'image/jpeg' }));
    fotoCache.set(id, blob);
    return id;
  },
  async fotoGet(id) {
    if (fotoCache.has(id)) return fotoCache.get(id);
    const { data, error } = await sb.storage.from('fotos').download(fotoPad(id));
    if (error) return null;
    fotoCache.set(id, data);
    return data;
  }
};

// ---------- tips van Claude (serverfunctie "tips" in Supabase) ----------
store.coordinaten = (plaats, items) => roepTips({ actie: 'coordinaten', plaats, items });
store.tips = (trip, cat, extra) => roepTips({ trip, cat, extra });
async function roepTips(body) {
  const { data, error } = await sb.functions.invoke('tips', { body });
  if (error) {
    let tekst = error.message;
    try { const j = await error.context.json(); if (j && j.fout) tekst = j.fout; } catch { /* geen JSON */ }
    if (/failed to send|not found|404/i.test(tekst)) tekst = 'De tipfunctie is nog niet geïnstalleerd in Supabase.';
    throw new Error(tekst);
  }
  return data;
}

// ---------- inloggen ----------
export const auth = {
  async sessie() { return (await sb.auth.getSession()).data.session; },
  async ik() {
    const s = await auth.sessie();
    if (!s) return null;
    const email = (s.user.email || '').toLowerCase();
    const r = await sb.from('gezin').select('naam').eq('email', email).maybeSingle();
    return { email, naam: r.data ? r.data.naam : null };
  },
  async inloggen(email, wachtwoord) { check(await sb.auth.signInWithPassword({ email, password: wachtwoord })); },
  async registreren(email, wachtwoord) {
    const d = check(await sb.auth.signUp({ email, password: wachtwoord, options: { emailRedirectTo: terugUrl() } }));
    return !!d.session; // false = eerst e-mail bevestigen
  },
  async vergeten(email) { check(await sb.auth.resetPasswordForEmail(email, { redirectTo: terugUrl() })); },
  async nieuwWachtwoord(wachtwoord) { check(await sb.auth.updateUser({ password: wachtwoord })); },
  async uitloggen() { await sb.auth.signOut(); fotoCache.clear(); },
  opHerstel(fn) { sb.auth.onAuthStateChange((e) => { if (e === 'PASSWORD_RECOVERY') fn(); }); }
};
function terugUrl() { return location.origin + location.pathname; }
