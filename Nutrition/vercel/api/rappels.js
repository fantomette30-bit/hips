/* Carnet Céto — rappels de repas par notification (fonction Vercel).
 *
 *  GET  /api/rappels?what=cle&code=…          clé publique VAPID (créée au premier appel, gardée dans le Blob privé)
 *  GET  /api/rappels?what=config&code=…       heures des rappels et nombre d'appareils abonnés
 *  POST /api/rappels?what=abonner&code=…      { sub, heures, appareil }  enregistre l'abonnement de l'appareil
 *  POST /api/rappels?what=reglages&code=…     { heures }                 change les heures
 *  POST /api/rappels?what=desabonner&code=…   { endpoint }               retire l'appareil
 *  POST /api/rappels?what=test&code=…         { endpoint }               envoie une notification d'essai
 *  GET  /api/rappels  (tâche planifiée Vercel, en-tête Authorization: Bearer CRON_SECRET)
 *       envoie le rappel d'un repas dont l'heure est venue, s'il n'est pas encore noté dans le journal.
 *
 * Les heures sont celles de Paris. Un rappel part au plus une fois par jour et par repas.
 */
import { put, get } from '@vercel/blob';
import webpush from 'web-push';
import { createHash, timingSafeEqual } from 'node:crypto';

const REPAS = { petitdej: 'petit-déjeuner', dejeuner: 'déjeuner', diner: 'dîner' };
const DEFAUT = { petitdej: 10, dejeuner: 14, diner: 21 };
const HOTES = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const SUJET = 'https://carnet-ceto.vercel.app';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
function egal(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
}
const authorised = (code) => !!process.env.SYNC_CODE && egal(code, process.env.SYNC_CODE);
/* Avec CRON_SECRET défini (recommandé), Vercel l'envoie dans l'en-tête Authorization et lui seul est accepté.
   Sans lui, seule la signature de l'agent planificateur de Vercel est vérifiée ; l'appel ne fait de toute façon
   qu'envoyer, une seule fois par jour, les rappels déjà dus. */
const cronOk = (req) => process.env.CRON_SECRET
  ? egal(req.headers.get('authorization'), 'Bearer ' + process.env.CRON_SECRET)
  : /^vercel-cron\//.test(req.headers.get('user-agent') || '') || req.headers.has('x-vercel-cron-schedule');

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
async function writeDoc(what, doc, overwrite = true) {
  await put(pathFor(what), JSON.stringify(doc), {
    access: 'private', allowOverwrite: overwrite, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60,
  });
}

/* Clés VAPID : créées une seule fois, conservées dans le stockage privé (jamais dans le dépôt). */
async function vapid() {
  let k = await readDoc('vapid');
  if (k?.publicKey && k?.privateKey) return k;
  k = webpush.generateVAPIDKeys();
  try { await writeDoc('vapid', k, false); }
  catch { const deja = await readDoc('vapid'); if (deja?.publicKey) return deja; throw new Error('clés de notification indisponibles'); }
  return k;
}

function paris(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour), m: Number(p.minute) };
}
/* « AAAA-MM-JJTHH:MM » saisi à l'heure de Paris → instant (ms). */
function parisVersMs(s) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return NaN;
  const naif = Date.parse(s.slice(0, 16) + ':00Z');
  if (!Number.isFinite(naif)) return NaN;
  const p = paris(new Date(naif));
  const vu = Date.parse(`${p.d}T${String(p.h).padStart(2, '0')}:${String(p.m).padStart(2, '0')}:00Z`);
  return naif - (vu - naif);
}
function heuresValides(h) {
  const out = { ...DEFAUT };
  for (const k of Object.keys(REPAS)) {
    if (!h || !(k in h)) continue;
    const v = h[k];
    out[k] = v === null || v === '' ? null : (Number.isInteger(+v) && +v >= 5 && +v <= 23 ? +v : out[k]);
  }
  return out;
}
const docVide = () => ({ heures: { ...DEFAUT }, abonnements: [], envoyes: { d: '', repas: [] }, historique: [] });
const lireRappels = async () => Object.assign(docVide(), await readDoc('rappels'));

async function envoyer(doc, sub, payload, cles) {
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), {
      TTL: 3 * 3600, urgency: 'normal',
      vapidDetails: { subject: SUJET, publicKey: cles.publicKey, privateKey: cles.privateKey },
    });
    return { ok: true };
  } catch (e) {
    const s = e && e.statusCode;
    if (s === 404 || s === 410) doc.abonnements = doc.abonnements.filter((x) => x.endpoint !== sub.endpoint); // appareil désabonné
    return { ok: false, statut: s || 0, erreur: String((e && (e.body || e.message)) || e).slice(0, 160) };
  }
}
function noter(doc, entree) {
  doc.historique = [...(doc.historique || []), { t: new Date().toISOString(), ...entree }].slice(-30);
}

const texteRappel = (r) => ({
  title: 'Carnet Céto',
  body: `Votre ${REPAS[r]} n'est pas encore noté. Touchez ici pour l'ajouter.`,
  tag: 'rappel-' + r,
  url: './?rappel=' + r,
});

/* Tâche planifiée : une exécution par heure de la journée (voir vercel.json). */
async function tick() {
  const doc = await readDoc('rappels');
  if (!doc?.abonnements?.length) return json({ ok: true, info: 'aucun appareil abonné' });
  const { d, h } = paris();
  if (doc.envoyes?.d !== d) doc.envoyes = { d, repas: [] };
  const heures = heuresValides(doc.heures);
  // dû : l'heure choisie est atteinte (avec deux heures de rattrapage si une exécution a manqué)
  const dus = Object.keys(REPAS).filter((r) => heures[r] !== null && h >= heures[r] && h < heures[r] + 2 && !doc.envoyes.repas.includes(r));
  if (!dus.length) return json({ ok: true, d, h, dus: [] });
  const etat = await readDoc('etat');
  const notes = new Set((Array.isArray(etat?.journal) ? etat.journal : []).filter((e) => e && e.d === d).map((e) => e.repas));
  // pas de rappel pendant un jeûne en cours : déjà commencé, et depuis moins de 8 jours (pour ignorer un chrono oublié)
  const now = Date.now();
  const enJeune = (Array.isArray(etat?.jeunes) ? etat.jeunes : []).some((j) => {
    if (!j || typeof j !== 'object' || j.fin || typeof j.debut !== 'string') return false;
    const ms = parisVersMs(j.debut);
    return Number.isFinite(ms) && ms <= now + 60000 && now - ms < 8 * 864e5;
  });
  const cles = await vapid();
  const res = [];
  for (const r of dus) {
    doc.envoyes.repas.push(r);
    if (notes.has(r)) { res.push({ repas: r, deja: true }); continue; }
    if (enJeune) { res.push({ repas: r, jeune: true }); continue; }
    const out = [];
    for (const sub of [...doc.abonnements]) out.push(await envoyer(doc, sub, texteRappel(r), cles));
    const n = out.filter((x) => x.ok).length;
    noter(doc, { repas: r, envoyes: n, erreurs: out.filter((x) => !x.ok) });
    res.push({ repas: r, envoyes: n });
  }
  await writeDoc('rappels', doc);
  return json({ ok: true, d, h, res });
}

async function corps(request) {
  const t = await request.text();
  if (t.length > 20000) throw Object.assign(new Error('Requête trop volumineuse'), { statut: 413 });
  try { return JSON.parse(t || '{}'); } catch { throw Object.assign(new Error('JSON invalide'), { statut: 400 }); }
}
function abonnementValide(s) {
  try {
    const u = new URL(s.endpoint);
    return u.protocol === 'https:' && HOTES.test(u.hostname) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string'
      && s.keys.p256dh.length < 200 && s.keys.auth.length < 100 && s.endpoint.length < 1000;
  } catch { return false; }
}

async function handle(request) {
  const url = new URL(request.url);
  const what = url.searchParams.get('what') || '';
  if (!what) {
    if (!cronOk(request)) return json({ ok: false, erreur: 'Accès refusé' }, 401);
    return tick();
  }
  if (!authorised(url.searchParams.get('code') || request.headers.get('x-sync-code'))) return json({ ok: false, erreur: 'Code de synchro invalide' }, 401);

  if (request.method === 'GET' && what === 'cle') return json({ ok: true, cle: (await vapid()).publicKey });
  if (request.method === 'GET' && what === 'config') {
    const doc = await lireRappels();
    const ep = url.searchParams.get('endpoint');
    return json({ ok: true, heures: heuresValides(doc.heures), appareils: doc.abonnements.length,
      abonne: ep ? doc.abonnements.some((x) => x.endpoint === ep) : undefined, historique: doc.historique.slice(-5) });
  }
  if (request.method !== 'POST') return json({ ok: false, erreur: 'Méthode non prise en charge' }, 405);

  const b = await corps(request);
  const doc = await lireRappels();
  if (what === 'abonner') {
    if (!abonnementValide(b.sub || {})) return json({ ok: false, erreur: 'Abonnement de notification non reconnu' }, 400);
    const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth },
      appareil: String(b.appareil || 'appareil').slice(0, 20), cree: new Date().toISOString() };
    doc.abonnements = [...doc.abonnements.filter((x) => x.endpoint !== sub.endpoint), sub].slice(-6);
    if (b.heures) doc.heures = heuresValides(b.heures);
    await writeDoc('rappels', doc);
    return json({ ok: true, heures: doc.heures, appareils: doc.abonnements.length });
  }
  if (what === 'reglages') {
    doc.heures = heuresValides(b.heures);
    // une heure avancée après l'envoi du jour ne renvoie pas le rappel ; une heure repoussée le réarme
    const { d, h } = paris();
    if (doc.envoyes?.d === d) doc.envoyes.repas = doc.envoyes.repas.filter((r) => doc.heures[r] !== null && doc.heures[r] <= h);
    await writeDoc('rappels', doc);
    return json({ ok: true, heures: doc.heures });
  }
  if (what === 'desabonner') {
    doc.abonnements = doc.abonnements.filter((x) => x.endpoint !== b.endpoint);
    await writeDoc('rappels', doc);
    return json({ ok: true, appareils: doc.abonnements.length });
  }
  if (what === 'test') {
    const sub = doc.abonnements.find((x) => x.endpoint === b.endpoint);
    if (!sub) return json({ ok: false, erreur: 'Cet appareil n\'est pas abonné' }, 404);
    const out = await envoyer(doc, sub, { title: 'Carnet Céto', body: 'Les rappels de repas fonctionnent sur cet appareil.', tag: 'essai', url: './' }, await vapid());
    noter(doc, { essai: true, envoyes: out.ok ? 1 : 0, erreurs: out.ok ? [] : [out] });
    await writeDoc('rappels', doc);
    return out.ok ? json({ ok: true }) : json({ ok: false, erreur: 'Envoi refusé par le service de notification (' + (out.statut || 'réseau') + ')' }, 502);
  }
  return json({ ok: false, erreur: 'Action inconnue' }, 400);
}

export async function GET(request) { return safe(request); }
export async function POST(request) { return safe(request); }
async function safe(request) {
  try { return await handle(request); }
  catch (e) {
    if (e && e.statut) return json({ ok: false, erreur: e.message }, e.statut);
    console.error(e);
    if (/token|credential|store|unauthori[sz]ed|forbidden/i.test(String(e && (e.name + ' ' + e.message)))) return json({ ok: false, erreur: 'Stockage non configuré' }, 503);
    return json({ ok: false, erreur: 'Erreur serveur : ' + (e && e.message) }, 500);
  }
}
