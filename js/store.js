// Gegevenslaag. Fase 1: alles lokaal op dit toestel (localStorage + IndexedDB voor foto's).
// Fase 2: dezelfde functies gaan naar Supabase, zodat het gezin alles deelt.
// Houd de rest van de app daarom alleen bij deze async functies.

const KEY = 'reisapp-v1';
const DB_NAME = 'reisapp';
const FOTO_STORE = 'fotos';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { trips: [], moments: [], seeded: false }; }
  catch { return { trips: [], moments: [], seeded: false }; }
}
function save(data) { localStorage.setItem(KEY, JSON.stringify(data)); }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

export const store = {
  async isSeeded() { return load().seeded; },
  async markSeeded() { const d = load(); d.seeded = true; save(d); },

  async listTrips() {
    return load().trips.slice().sort((a, b) => (a.van || '9999').localeCompare(b.van || '9999'));
  },
  async getTrip(id) { return load().trips.find((t) => t.id === id) || null; },
  async saveTrip(trip) {
    const d = load();
    const i = d.trips.findIndex((t) => t.id === trip.id);
    if (i >= 0) d.trips[i] = trip; else d.trips.push(trip);
    save(d);
    return trip;
  },
  async deleteTrip(id) {
    const d = load();
    const weg = d.moments.filter((m) => m.tripId === id);
    d.trips = d.trips.filter((t) => t.id !== id);
    d.moments = d.moments.filter((m) => m.tripId !== id);
    save(d);
    for (const m of weg) if (m.fotoId) await fotoDelete(m.fotoId);
  },

  async listMoments(tripId) {
    return load().moments.filter((m) => m.tripId === tripId)
      .sort((a, b) => (a.datum + a.gemaakt).localeCompare(b.datum + b.gemaakt));
  },
  async getMoment(id) { return load().moments.find((m) => m.id === id) || null; },
  async saveMoment(m) {
    const d = load();
    const i = d.moments.findIndex((x) => x.id === m.id);
    if (i >= 0) d.moments[i] = m; else d.moments.push(m);
    save(d);
    return m;
  },
  async deleteMoment(id) {
    const d = load();
    const m = d.moments.find((x) => x.id === id);
    d.moments = d.moments.filter((x) => x.id !== id);
    save(d);
    if (m && m.fotoId) await fotoDelete(m.fotoId);
  },

  fotoPut, fotoGet
};

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(FOTO_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(FOTO_STORE, mode);
    const r = fn(t.objectStore(FOTO_STORE));
    t.oncomplete = () => resolve(r && r.result);
    t.onerror = () => reject(t.error);
  });
}
async function fotoPut(id, blob) { await tx('readwrite', (s) => s.put(blob, id)); return id; }
async function fotoGet(id) { return tx('readonly', (s) => s.get(id)); }
async function fotoDelete(id) { await tx('readwrite', (s) => s.delete(id)); }
