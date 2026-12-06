/* Carnet Céto — historique personnel.
 *
 *  GET /api/historique   (en-tête x-sync-code : code personnel)
 *
 * L'historique est déposé avec le déploiement Vercel (dossier prive/, hors du site public et hors du
 * dépôt GitHub), chiffré en AES-GCM avec une clé dérivée du code personnel (PBKDF2). Le serveur ne le
 * renvoie qu'avec le bon code ; l'application le déchiffre sur l'appareil. */
import fs from 'node:fs';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';

function authorised(code) {
  const expected = process.env.SYNC_CODE || '';
  if (!expected || !code) return false;
  const a = Buffer.from(String(code)), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
const json = (obj, status) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export async function GET(request) {
  if (!authorised(request.headers.get('x-sync-code'))) return json({ ok: false, erreur: 'Code personnel invalide' }, 401);
  const dir = path.join(process.cwd(), 'prive');
  let parts = [];
  try { parts = fs.readdirSync(dir).filter((f) => /^h\d+\.bin$/.test(f)).sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10)); } catch { parts = []; }
  if (!parts.length) return json({ ok: false, erreur: 'Aucun historique déposé' }, 404);
  const buf = Buffer.concat(parts.map((f) => fs.readFileSync(path.join(dir, f))));
  return new Response(buf, { status: 200, headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store, private' } });
}
