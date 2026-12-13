// Supabase Edge Function "tips": Claude stelt plekken voor (doen, eten, slapen),
// Google Places controleert of ze bestaan, open zijn en waar ze liggen.
// Geheimen (Edge Functions → Secrets): ANTHROPIC_API_KEY, GOOGLE_PLACES_KEY.
// Alleen ingelogde gezinsleden mogen deze functie gebruiken.

import Anthropic from "npm:@anthropic-ai/sdk@^1.20.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const DAGDELEN = ["", "Ochtend", "Lunch", "Middag", "Diner", "Avond"];
const TIJD: Record<string, number> = { Ochtend: 10 * 60, Lunch: 12 * 60 + 30, Middag: 14 * 60 + 30, Diner: 18 * 60 + 30, Avond: 19 * 60 + 30 };
const CAT_UITLEG: Record<string, string> = {
  doen: "bezienswaardigheden, activiteiten en dingen om te doen",
  eten: "plekken voor ontbijt, lunch en diner (restaurants, cafés, lunchrooms)",
  slapen: "verblijf: hotels, B&B's, vakantiehuizen, campings of camperplaatsen, passend bij het vervoer",
};

// Antwoordvorm die Claude moet aanhouden (structured output).
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["voorstellen"],
  properties: {
    voorstellen: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["naam", "plaats", "waarom", "dag", "dagdeel"],
        properties: {
          naam: { type: "string", description: "Officiële naam van de plek, zoals op Google Maps" },
          plaats: { type: "string", description: "Stad of dorp waar de plek ligt" },
          waarom: { type: "string", description: "Eén of twee korte zinnen waarom dit bij deze reis past" },
          dag: { type: "string", description: "Voorgestelde dag als JJJJ-MM-DD uit de reisdagen, of leeg" },
          dagdeel: { type: "string", enum: DAGDELEN },
        },
      },
    },
  },
};

type Trip = {
  titel?: string; bestemming?: string; van?: string; tot?: string; wie?: string[]; vervoer?: string;
  doel?: string[]; tempo?: string; budget?: string; wensen?: string;
  tips?: { titel: string; cat: string; dag?: string; dagdeel?: string; info?: string }[];
};

function reisdagen(t: Trip): string[] {
  if (!t.van) return [];
  const out: string[] = [];
  const d = new Date(t.van + "T12:00:00Z");
  const eind = new Date((t.tot || t.van) + "T12:00:00Z");
  while (d <= eind && out.length < 30) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

function prompt(t: Trip, cat: string, extra: string): string {
  const dagen = reisdagen(t);
  const wie = (t.wie || []);
  const gezelschap = wie.length === 4 ? "het hele gezin: twee ouders (Igor en Sandra) en twee dochters (Elize en Norah)"
    : wie.join(" en ") || "onbekend";
  const bestaand = (t.tips || []).map((x) =>
    `- [${x.cat}] ${x.titel}${x.dag ? ` (${x.dag}${x.dagdeel ? " " + x.dagdeel.toLowerCase() : ""})` : ""}${x.info ? `: ${x.info}` : ""}`).join("\n");
  return [
    `Stel 6 ${CAT_UITLEG[cat]} voor bij deze reis.`,
    ``,
    `Bestemming: ${t.bestemming}`,
    `Reisdagen: ${dagen.length ? dagen.join(", ") : "nog niet bekend"}`,
    `Wie: ${gezelschap}`,
    `Vervoer: ${t.vervoer || "onbekend"}`,
    `Doel: ${(t.doel || []).join(", ") || "onbekend"}`,
    `Tempo: ${t.tempo || "onbekend"}`,
    `Budget: ${t.budget || "niet opgegeven"}`,
    `Wensen: ${t.wensen || "geen"}`,
    extra ? `Extra wens voor deze zoektocht: ${extra}` : "",
    ``,
    `Wat er al in de reis staat (niet opnieuw voorstellen; gebruik het om te bepalen waar en wanneer iets past):`,
    bestaand || "- nog niets",
    ``,
    `Regels:`,
    `- Alleen echte, bestaande plekken die je met de naam op Google Maps kunt terugvinden. Liever minder voorstellen dan een gok.`,
    `- Houd rekening met de planning: bij eten een plek in de buurt van wat er die dag op het programma staat, en op tijd voor een avondprogramma.`,
    `- Kies voor elk voorstel zo mogelijk een dag uit de reisdagen en een dagdeel; laat ze leeg als dat niet zinvol is (bij verblijf altijd leeg).`,
    `- Schrijf 'waarom' in het Nederlands, kort en concreet, zonder superlatieven.`,
  ].filter((r) => r !== "").join("\n");
}

// ---------- Google Places ----------
type Plek = {
  id: string; displayName?: { text: string }; formattedAddress?: string; businessStatus?: string;
  rating?: number; userRatingCount?: number; googleMapsUri?: string; websiteUri?: string;
  location?: { latitude: number; longitude: number };
  regularOpeningHours?: { periods?: { open: { day: number; hour: number; minute: number }; close?: { day: number; hour: number; minute: number } }[] };
};

async function zoekPlek(naam: string, plaats: string, key: string): Promise<Plek | null> {
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.businessStatus,places.rating,places.userRatingCount,places.googleMapsUri,places.websiteUri,places.regularOpeningHours,places.location",
    },
    body: JSON.stringify({ textQuery: `${naam}, ${plaats}`, languageCode: "nl", regionCode: "NL", maxResultCount: 1 }),
  });
  if (!r.ok) throw new Error(`Google Places gaf ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  return d.places?.[0] ?? null;
}

// Open op die dag en dat tijdstip? true / false / null (onbekend)
function openOp(p: Plek, dag: string, dagdeel: string): boolean | null {
  const periods = p.regularOpeningHours?.periods;
  if (!periods || !dag || !TIJD[dagdeel]) return null;
  const wd = new Date(dag + "T12:00:00Z").getUTCDay();
  const t = wd * 1440 + TIJD[dagdeel];
  const week = 7 * 1440;
  for (const per of periods) {
    if (!per.close) return true; // 24 uur open
    const o = per.open.day * 1440 + per.open.hour * 60 + per.open.minute;
    let c = per.close.day * 1440 + per.close.hour * 60 + per.close.minute;
    if (c <= o) c += week;
    if ((t >= o && t < c) || (t + week >= o && t + week < c)) return true;
  }
  return false;
}

const fmtDag = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// ---------- handler ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ fout: "Alleen POST" }, 405);

  // Alleen gezinsleden: vraag de database met het token van de gebruiker zelf.
  const authHeader = req.headers.get("Authorization") || "";
  const apikey = req.headers.get("apikey") || "";
  const check = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/is_gezin`, {
    method: "POST",
    headers: { Authorization: authHeader, apikey, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!check.ok || (await check.json()) !== true) return json({ fout: "Geen toegang" }, 403);

  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  const placesKey = Deno.env.get("GOOGLE_PLACES_KEY");

  let body: { trip?: Trip; cat?: string; extra?: string; actie?: string; plaats?: string; items?: { id: string; titel: string }[] };
  try { body = await req.json(); } catch { return json({ fout: "Ongeldige aanvraag" }, 400); }

  // Alleen coördinaten opzoeken voor tips die al in de reis staan (voor de kaart), zonder Claude.
  if (body.actie === "coordinaten") {
    if (!placesKey) return json({ fout: "De sleutel voor Google Places is nog niet ingesteld in Supabase." }, 500);
    const plaats = String(body.plaats || "").slice(0, 100);
    const items = (body.items || []).slice(0, 25);
    const res = await Promise.allSettled(items.map((it) => zoekPlek(String(it.titel).slice(0, 120), plaats, placesKey)));
    return json({
      punten: items.map((it, i) => {
        const r = res[i];
        const loc = r.status === "fulfilled" ? r.value?.location : undefined;
        return { id: it.id, lat: loc?.latitude ?? null, lng: loc?.longitude ?? null, link: r.status === "fulfilled" ? r.value?.googleMapsUri || "" : "" };
      }),
    });
  }
  if (!anthropicKey || !placesKey) return json({ fout: "De sleutels voor Claude en Google Places zijn nog niet ingesteld in Supabase." }, 500);
  const trip = body.trip;
  const cat = body.cat || "";
  if (!trip || !trip.bestemming || !CAT_UITLEG[cat]) return json({ fout: "Reis met bestemming en soort (doen, eten, slapen) nodig" }, 400);
  const extra = String(body.extra || "").slice(0, 300);

  // 1. Claude stelt voor
  const client = new Anthropic({ apiKey: anthropicKey });
  let voorstellen: { naam: string; plaats: string; waarom: string; dag: string; dagdeel: string }[] = [];
  try {
    const res = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: "Je bent een ervaren reisadviseur voor een Nederlands gezin. Je kent de bestemming goed en stelt alleen plekken voor die echt bestaan.",
      messages: [{ role: "user", content: prompt(trip, cat, extra) }],
    });
    if (res.stop_reason === "refusal") return json({ fout: "Claude kon hier geen voorstellen voor doen." }, 502);
    const tekst = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    voorstellen = JSON.parse(tekst).voorstellen || [];
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ fout: "De Claude-sleutel klopt niet." }, 500);
    if (err instanceof Anthropic.RateLimitError) return json({ fout: "Claude is even druk, probeer het zo nog eens." }, 503);
    if (err instanceof Anthropic.APIError) return json({ fout: `Claude gaf een fout (${err.status}).` }, 502);
    return json({ fout: "Het antwoord van Claude was niet te lezen." }, 502);
  }

  // 2. Google Places controleert elk voorstel
  const dagen = reisdagen(trip);
  const uit: unknown[] = [];
  let afgevallen = 0;
  const resultaten = await Promise.allSettled(voorstellen.slice(0, 8).map((v) => zoekPlek(v.naam, v.plaats, placesKey)));
  const fouten = resultaten.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  if (fouten.length === resultaten.length && fouten.length) return json({ fout: String(fouten[0].reason?.message || fouten[0].reason) }, 502);

  resultaten.forEach((r, i) => {
    const v = voorstellen[i];
    const p = r.status === "fulfilled" ? r.value : null;
    if (!p || p.businessStatus === "CLOSED_PERMANENTLY") { afgevallen++; return; }
    const dag = dagen.includes(v.dag) ? v.dag : "";
    const dagdeel = cat === "slapen" ? "" : (DAGDELEN.includes(v.dagdeel) ? v.dagdeel : "");
    let label = "Gevonden op Google", soort = "info";
    if (p.businessStatus === "CLOSED_TEMPORARILY") { label = "Tijdelijk gesloten"; soort = "nee"; }
    else if (cat !== "slapen" && dag && dagdeel) {
      const open = openOp(p, dag, dagdeel);
      if (open === true) { label = `Open op ${fmtDag(dag)}`; soort = "ok"; }
      else if (open === false) { label = `Dicht op ${fmtDag(dag)} ${dagdeel.toLowerCase()}`; soort = "nee"; }
      else { label = "Openingstijden checken"; soort = "let"; }
    }
    const score = p.rating ? ` · ★ ${p.rating.toFixed(1)}${p.userRatingCount ? ` (${p.userRatingCount})` : ""}` : "";
    uit.push({
      titel: p.displayName?.text || v.naam,
      info: `${v.waarom}${p.formattedAddress ? `\n${p.formattedAddress}` : ""}${score}`,
      label, soort, dag, dagdeel, cat,
      link: p.googleMapsUri || "", website: p.websiteUri || "",
      lat: p.location?.latitude ?? null, lng: p.location?.longitude ?? null,
    });
  });

  return json({ voorstellen: uit, afgevallen });
});
