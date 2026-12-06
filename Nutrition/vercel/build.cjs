/* Construction du site Vercel de Carnet Céto.
 * Télécharge l'application publiée dans le dépôt (Nutrition/app) et la place dans public/.
 * La liste des fichiers vient de Nutrition/app/version.json.
 * Après installation, le service worker de l'app va lui-même chercher les nouvelles
 * versions sur la même branche : une poussée suffit à mettre l'app à jour.
 */
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.APP_RAW_BASE ||
  'https://raw.githubusercontent.com/fantomette30-bit/hips/claude/elegant-heisenberg-aatwwo/Nutrition/app/';
const OUT = path.join(__dirname, 'public');

async function fetchBuf(rel) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(BASE + rel + '?b=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(`${rel} : HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
    }
  }
}

(async () => {
  const manifest = JSON.parse((await fetchBuf('version.json')).toString('utf8'));
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const rel of ['version.json', ...manifest.files]) {
    const buf = await fetchBuf(rel);
    const dest = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    console.log(`  ${rel} (${buf.length} o)`);
  }
  console.log(`Carnet Céto ${manifest.version} : ${manifest.files.length} fichiers prêts.`);
})().catch((e) => { console.error(e); process.exit(1); });
