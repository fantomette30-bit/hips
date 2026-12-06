/* Carnet Céto — relais de synchronisation (fonction Vercel).
 *
 *  GET  /api/sync?code=…&what=garmin&p=<poids>&k=<énergie active>   raccourci iPhone simplifié
 *  POST /api/sync?code=…&what=garmin   corps texte envoyé par le raccourci iPhone (données Santé/Garmin)
 *  GET  /api/sync?code=…&what=garmin   l'application récupère ces données
 *  PUT  /api/sync?code=…&what=etat     l'application dépose son état complet (iPhone ↔ iPad)
 *  GET  /api/sync?code=…&what=etat     l'application relit l'état déposé par l'autre appareil
 *
 * Stockage : Vercel Blob en accès privé. Le code de synchro (variable SYNC_CODE) n'est jamais
 * stocké en clair dans le dépôt ; le nom du fichier est dérivé de son empreinte SHA-256.
 */
import { put, get } from '@vercel/blob';
import { createHash, timingSafeEqual } from 'node:crypto';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

function authorised(code) {
  const expected = process.env.SYNC_CODE || '';
  if (!expected || !code) return false;
  const a = Buffer.from(String(code)), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
const pathFor = (what) => `sync/${createHash('sha256').update(process.env.SYNC_CODE).digest('hex').slice(0, 32)}-${what}.json`;

async function readDoc(what) {
  try {
    const r = await get(pathFor(what), { access: 'private', useCache: false });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch (e) {
    if (e && /not.?found/i.test(e.name + e.message)) return null;
    throw e;
  }
}
async function writeDoc(what, doc) {
  await put(pathFor(what), JSON.stringify(doc), {
    access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60,
  });
}

/* ---------- lecture du texte envoyé par le raccourci
 * Une ligne par donnée, champs séparés par « ; » (ou tabulation) :
 *   P;2026-12-06 07:12;73,4 kg                      pesée
 *   S;2026-12-06 07:50;Course;85 min;543 kcal       séance (entraînement Santé)
 *   J;2026-12-06;612 kcal                           énergie active totale du jour
 * Les dates acceptent AAAA-MM-JJ[ HH:MM] ou JJ/MM/AAAA[ HH:MM]. Les nombres acceptent la virgule. */
const number = (s) => { const m = String(s ?? '').replace(/\s/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
function dateTime(s) {
  s = String(s || '').trim();
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) return { d: `${m[1]}-${m[2]}-${m[3]}`, h: m[4] ? `${m[4].padStart(2, '0')}:${m[5]}` : '' };
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[^\d]+(\d{1,2})[:h](\d{2}))?/);
  if (m) return { d: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, h: m[4] ? `${m[4].padStart(2, '0')}:${m[5]}` : '' };
  return null;
}
function minutes(s) {
  s = String(s || '');
  const hms = s.match(/(\d+):(\d{2})(?::(\d{2}))?/);
  if (hms) return hms[3] ? +hms[1] * 60 + +hms[2] + +hms[3] / 60 : +hms[1] + +hms[2] / 60;
  const h = s.match(/(\d+(?:[.,]\d+)?)\s*h/i), mn = s.match(/(\d+(?:[.,]\d+)?)\s*min/i);
  if (h || mn) return (h ? number(h[1]) * 60 : 0) + (mn ? number(mn[1]) : 0);
  const n = number(s); return isNaN(n) ? null : n;
}
export function parseText(text) {
  const out = { poids: [], seances: [], jours: {} };
  for (const raw of String(text || '').split(/\r?\n|\|/)) {
    const f = raw.split(/[;\t]/).map((x) => x.trim());
    if (f.length < 2) continue;
    const kind = f[0].toUpperCase().slice(0, 1);
    const dt = dateTime(f[1]);
    if (!dt) continue;
    if (kind === 'P') {
      let kg = number(f[2]);
      if (/lb/i.test(f[2])) kg *= 0.45359237;
      if (kg > 20 && kg < 400) out.poids.push({ ...dt, kg: Math.round(kg * 100) / 100 });
    } else if (kind === 'S') {
      const kcalField = f.find((x, i) => i >= 2 && /kcal|cal/i.test(x));
      const kcal = number(kcalField ?? f[4]);
      const dur = f.find((x, i) => i >= 2 && /min|:\d{2}|\bh\b/i.test(x) && !/kcal/i.test(x));
      out.seances.push({ ...dt, nom: f[2] || 'Séance', min: dur ? Math.round(minutes(dur)) : null, kcal: isNaN(kcal) ? null : Math.round(kcal) });
    } else if (kind === 'J') {
      const kcal = number(f[2]);
      if (!isNaN(kcal)) out.jours[dt.d] = Math.round(kcal);
    }
  }
  return out;
}
function mergeGarmin(doc, add) {
  doc = doc || { poids: [], seances: [], jours: {} };
  const key = (x) => `${x.d} ${x.h}`;
  const poids = new Map(doc.poids.map((x) => [key(x), x]));
  for (const x of add.poids) poids.set(key(x), x);
  const seances = new Map(doc.seances.map((x) => [key(x) + x.nom, x]));
  for (const x of add.seances) seances.set(key(x) + x.nom, x);
  const limit = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  return {
    poids: [...poids.values()].filter((x) => x.d >= limit).sort((a, b) => key(a).localeCompare(key(b))),
    seances: [...seances.values()].filter((x) => x.d >= limit).sort((a, b) => key(a).localeCompare(key(b))),
    jours: Object.fromEntries(Object.entries({ ...doc.jours, ...add.jours }).filter(([d]) => d >= limit)),
    maj: new Date().toISOString(),
  };
}

/* Message du jour (même liste et même rotation que l'application) et tendance du poids, ajoutés à la
   réponse du raccourci pour qu'ils s'affichent dans sa notification. */
const fr = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function tendance(poids) {
  if (!poids || poids.length < 3) return '';
  let t = null; const tr = [];
  for (const x of poids) { t = t == null ? x.kg : t + 0.1 * (x.kg - t); tr.push({ d: x.d, t }); }
  const last = tr[tr.length - 1];
  const ref = new Date(last.d + 'T12:00:00Z'); ref.setUTCDate(ref.getUTCDate() - 7);
  const avant = tr.filter((x) => x.d <= ref.toISOString().slice(0, 10)).pop();
  if (!avant) return `Tendance : ${fr(last.t)} kg.`;
  const diff = last.t - avant.t;
  return `Tendance : ${fr(last.t)} kg (${diff <= 0 ? '−' : '+'}${fr(Math.abs(diff))} kg en 7 jours).`;
}
async function encouragement(url) {
  try {
    const r = await fetch(new URL('/data/encouragements.json', url));
    if (!r.ok) return '';
    const l = await r.json();
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
    const [y, m, j] = d.split('-').map(Number);
    return l.length ? l[Math.floor(Date.UTC(y, m - 1, j) / 864e5) % l.length] : '';
  } catch { return ''; }
}

const aujourdhui = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const texte = (msg) => new Response(msg, { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
async function recevoir(add, url, recu) {
  const n = add.poids.length + add.seances.length + Object.keys(add.jours).length;
  if (!n) return json({ ok: false, erreur: 'Aucune donnée reconnue', recu }, 400);
  const doc = mergeGarmin(await readDoc('garmin'), add);
  await writeDoc('garmin', doc);
  const jr = Object.entries(add.jours).map(([, k]) => `${k} kcal d'activité`);
  const pr = add.poids.map((x) => `${fr(x.kg)} kg`);
  let msg = (pr.length || jr.length) && !add.seances.length
    ? `Carnet Céto a bien reçu : ${[...pr, ...jr].join(', ')}.`
    : `Reçu : ${add.poids.length} pesée(s), ${add.seances.length} séance(s), ${Object.keys(add.jours).length} journée(s).`;
  const tend = tendance(doc.poids);
  if (tend) msg += `\n${tend}`;
  const enc = await encouragement(url);
  if (enc) msg += `\n${enc}`;
  return texte(msg);
}

async function handle(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code') || request.headers.get('x-sync-code');
  const what = url.searchParams.get('what') === 'etat' ? 'etat' : 'garmin';
  if (!authorised(code)) return json({ ok: false, erreur: 'Code de synchro invalide' }, 401);

  /* Raccourci simplifié : GET …&p=<poids du jour>&k=<énergie active du jour> (valeurs vides acceptées). */
  const pQ = url.searchParams.get('p'), kQ = url.searchParams.get('k');
  if (what === 'garmin' && request.method === 'GET' && (pQ !== null || kQ !== null)) {
    const d = url.searchParams.get('d') || aujourdhui();
    const add = { poids: [], seances: [], jours: {} };
    let kg = number(pQ); if (/lb/i.test(pQ || '')) kg *= 0.45359237;
    if (kg > 20 && kg < 400) add.poids.push({ d, h: '', kg: Math.round(kg * 100) / 100 });
    const kcal = number(kQ); if (kcal >= 0 && kcal < 10000) add.jours[d] = Math.round(kcal);
    if (!add.poids.length && !Object.keys(add.jours).length) return texte("Rien de nouveau dans Santé pour aujourd'hui (ni pesée ni activité).");
    return recevoir(add, url, '');
  }

  if (request.method === 'GET') return json({ ok: true, what, doc: await readDoc(what) });

  if (what === 'garmin' && request.method === 'POST') {
    const body = await request.text();
    let add;
    try { const j = JSON.parse(body); add = { poids: j.poids || [], seances: j.seances || [], jours: j.jours || {} }; }
    catch { add = parseText(body); }
    return recevoir(add, url, body.slice(0, 300));
  }

  if (what === 'etat' && (request.method === 'PUT' || request.method === 'POST')) {
    const body = await request.text();
    if (body.length > 4_000_000) return json({ ok: false, erreur: 'État trop volumineux' }, 413);
    let doc;
    try { doc = JSON.parse(body); } catch { return json({ ok: false, erreur: 'JSON invalide' }, 400); }
    doc._maj = new Date().toISOString();
    await writeDoc('etat', doc);
    return json({ ok: true, maj: doc._maj });
  }
  return json({ ok: false, erreur: 'Méthode non prise en charge' }, 405);
}

export async function GET(request) { return safe(request); }
export async function POST(request) { return safe(request); }
export async function PUT(request) { return safe(request); }
async function safe(request) {
  try { return await handle(request); }
  catch (e) {
    console.error(e);
    // Store Blob absent ou non relié au projet : jeton (BLOB_READ_WRITE_TOKEN) ou OIDC manquant.
    if (/token|credential|store|unauthori[sz]ed|forbidden/i.test(String(e && (e.name + ' ' + e.message)))) return json({ ok: false, erreur: 'Stockage non configuré' }, 503);
    return json({ ok: false, erreur: 'Erreur serveur : ' + (e && e.message) }, 500);
  }
}
