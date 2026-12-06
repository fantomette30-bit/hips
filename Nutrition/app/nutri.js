/* Carnet Céto — micronutriments, conseils et encouragements.
 * Chargé avant app.js ; les fonctions n'utilisent l'état (S, R…) qu'au moment de l'appel.
 *
 * Repères (femmes adultes) : Anses 2021 quand la valeur a pu être vérifiée (fer, calcium, magnésium,
 * iode, vitamine C, folates, vitamine D, vitamine B12), sinon EFSA. Limites supérieures : EFSA.
 * Toutes les cibles sont modifiables (Objectifs → Cibles micronutriments). */

const MICRO_GROUPS = [['elec', 'Électrolytes'], ['min', 'Minéraux'], ['vit', 'Vitamines'], ['autres', 'Lipides et fibres']];
const MICROS = [
  { k: 'na', l: 'Sodium', u: 'mg', g: 'elec', ref: 2000, src: 'EFSA 2019 : 2 000 mg/j (apport sûr et adéquat). En cétogène, Virta Health indique 3 000 à 5 000 mg/j en moyenne.' },
  { k: 'k', l: 'Potassium', u: 'mg', g: 'elec', ref: 3500, src: 'EFSA 2016, apport satisfaisant. Virta Health : 3 000 à 4 000 mg/j en cétogène.' },
  { k: 'mg', l: 'Magnésium', u: 'mg', g: 'elec', ref: 300, src: 'Anses 2021 / EFSA 2015, apport satisfaisant chez la femme.' },
  { k: 'ca', l: 'Calcium', u: 'mg', g: 'min', ref: 950, ul: 2500, src: 'Anses / EFSA, référence nutritionnelle pour la population (femmes de 25 ans et plus) ; limite supérieure EFSA 2 500 mg/j.' },
  { k: 'fe', l: 'Fer', u: 'mg', g: 'min', ref: 11, src: 'Anses : 11 mg/j (pertes menstruelles faibles ou normales, et après la ménopause) ; 16 mg/j en cas de pertes élevées.' },
  { k: 'zn', l: 'Zinc', u: 'mg', g: 'min', ref: 7.5, ul: 25, src: 'EFSA 2014 : 7,5 mg/j pour un apport en phytates de 300 mg/j (alimentation pauvre en céréales et légumineuses, cas du cétogène) ; limite supérieure 25 mg/j.' },
  { k: 'cu', l: 'Cuivre', u: 'mg', g: 'min', ref: 1.3, ul: 5, src: 'EFSA 2015, apport satisfaisant chez la femme ; limite supérieure 5 mg/j (SCF 2003, confirmée par l\'EFSA en 2023 : aucune accumulation attendue à ce niveau). Le foie de veau en est la source la plus concentrée.' },
  { k: 'i', l: 'Iode', u: 'µg', g: 'min', ref: 150, ul: 600, src: 'Anses / EFSA, apport satisfaisant ; limite supérieure 600 µg/j.' },
  { k: 'se', l: 'Sélénium', u: 'µg', g: 'min', ref: 70, ulFn: () => R().seleniumMax || 255, src: 'EFSA 2014, apport satisfaisant ; limite supérieure EFSA 2023 : 255 µg/j (les noix du Brésil la dépassent vite).' },
  { k: 'va', l: 'Vitamine A', u: 'µg ER', g: 'vit', ref: 650, src: 'Anses / EFSA, référence nutritionnelle pour la population (femmes).' },
  { k: 'ret', l: 'Rétinol (vitamine A préformée)', u: 'µg', g: 'vit', ulOnly: true, ulFn: () => (R().menopause ? 1500 : 3000), src: 'EFSA 2024 : limite supérieure 3 000 µg/j ; repère de prudence de 1 500 µg/j après la ménopause (santé osseuse). Le foie en est la principale source.' },
  { k: 'vd', l: 'Vitamine D', u: 'µg', g: 'vit', ref: 15, ul: 100, src: 'Anses / EFSA, apport satisfaisant 15 µg/j ; limite supérieure 100 µg/j. L\'alimentation couvre rarement ce besoin : parlez-en à votre médecin.' },
  { k: 've', l: 'Vitamine E', u: 'mg', g: 'vit', ref: 11, src: 'EFSA 2015, apport satisfaisant (alpha-tocophérol) chez la femme.' },
  { k: 'vc', l: 'Vitamine C', u: 'mg', g: 'vit', ref: 110, src: 'Anses 2021, référence nutritionnelle pour la population adulte.' },
  { k: 'b1', l: 'Thiamine (B1)', u: 'mg', g: 'vit', refFn: d => Math.max(0.8, 0.4 * dayGoal(d || iso()).kcal / 1000), src: 'EFSA 2016 : 0,4 mg pour 1 000 kcal, calculé sur votre objectif calorique (plancher de 0,8 mg). Statut souvent plus bas chez les personnes en low-carb (étude 2024).' },
  { k: 'b2', l: 'Riboflavine (B2)', u: 'mg', g: 'vit', ref: 1.6, src: 'EFSA 2017, référence nutritionnelle pour la population adulte.' },
  { k: 'b6', l: 'Vitamine B6', u: 'mg', g: 'vit', ref: 1.6, src: 'EFSA 2016, référence nutritionnelle pour la population (femmes).' },
  { k: 'b9', l: 'Folates (B9)', u: 'µg EFA', g: 'vit', ref: 330, src: 'Anses / EFSA, 330 µg d\'équivalents folates alimentaires par jour.' },
  { k: 'b12', l: 'Vitamine B12', u: 'µg', g: 'vit', ref: 4, src: 'Anses / EFSA, apport satisfaisant.' },
  { k: 'o3', l: 'Oméga-3 EPA + DHA', u: 'mg', g: 'autres', ref: 250, src: 'EFSA 2010, apport satisfaisant en EPA + DHA (environ deux portions de poisson gras par semaine).' },
  { k: 'fib', l: 'Fibres', u: 'g', g: 'autres', ref: 25, src: 'EFSA 2010 : 25 g/j pour un transit normal. En cétogène, les légumes verts et les oléagineux en sont les meilleures sources.' },
];
const MICRO_KEYS = MICROS.map(m => m.k);
const NUT_KEYS = ['kcal', 'p', 'f', 'c', 'fib', 'sug', 'pol', 'na', 'k', 'mg', 'se', 'ret', 'ca', 'fe', 'zn', 'cu', 'i', 'va', 'vd', 've', 'vc', 'b1', 'b2', 'b6', 'b9', 'b12', 'o3'];
const NUT_UNITS = Object.fromEntries(MICROS.map(m => [m.k, m.u]));
const microDef = k => MICROS.find(m => m.k === k);

/* Scores de synthèse : moyenne des pourcentages de couverture (plafonnés à 100 %) des nutriments du groupe. */
const SCORES = [
  ['Électrolytes', ['na', 'k', 'mg']],
  ['Santé osseuse', ['ca', 'vd', 'mg', 'k']],
  ['Immunité', ['vc', 'vd', 'zn', 'se', 'va']],
  ['Énergie', ['b1', 'b2', 'b6', 'b12', 'fe', 'mg']],
  ['Antioxydants', ['vc', 've', 'se', 'zn', 'cu']],
  ['Thyroïde', ['i', 'se', 'fe']],
];

function microTarget(k, d) {
  const m = microDef(k), r = R(), c = r.microCibles || {};
  if (m.ulOnly) return { min: null, max: c[k + '_max'] ?? m.ulFn() };
  let min = c[k] ?? (m.refFn ? m.refFn(d) : m.ref);
  if (k === 'na' || k === 'k' || k === 'mg') min = r.micro?.[k] ?? min;
  if (k === 'fe' && c.fe == null && r.ferPertes === 'elevees') min = 16;
  const max = c[k + '_max'] ?? (m.ulFn ? m.ulFn() : m.ul ?? null);
  return { min, max };
}

/* Statistiques sur une liste de dates (moyenne par jour renseigné), couverture des données et contributeurs. */
function microStats(dates) {
  const set = new Set(dates);
  const list = S.journal.filter(e => set.has(e.d));
  const days = new Set(list.map(e => e.d)).size || 0;
  const sum = {}, kcalWith = {}, byFood = {}, perDay = {};
  let kcalTot = 0;
  for (const k of NUT_KEYS) { sum[k] = 0; kcalWith[k] = 0; byFood[k] = {}; }
  sum.net = 0;
  for (const e of list) {
    const n = e.n || {}, kc = n.kcal || 0;
    kcalTot += kc;
    const day = perDay[e.d] || (perDay[e.d] = {});
    for (const k of NUT_KEYS) {
      if (n[k] == null) continue;
      sum[k] += n[k]; kcalWith[k] += kc;
      day[k] = (day[k] || 0) + n[k];
      byFood[k][e.nom] = (byFood[k][e.nom] || 0) + n[k];
    }
    const nc = netC(n, e.fibInclus); sum.net += nc; byFood.net = byFood.net || {}; byFood.net[e.nom] = (byFood.net[e.nom] || 0) + nc;
  }
  const avg = {}, cov = {};
  for (const k of [...NUT_KEYS, 'net']) avg[k] = days ? sum[k] / days : 0;
  for (const k of NUT_KEYS) cov[k] = kcalTot > 0 ? kcalWith[k] / kcalTot : 0;
  return { days, avg, cov, byFood, perDay, sum };
}
function lastDates(end, n) { return Array.from({ length: n }, (_, i) => addDays(end, -i)); }

function microLevel(v, t) {
  if (t.max != null && v > t.max) return 'over';
  if (t.min == null) return 'ok';
  const p = v / t.min;
  return p >= 0.9 ? 'ok' : p >= 0.5 ? 'mid' : 'low';
}
const LVL_COLOR = { ok: 'var(--ok)', mid: 'var(--warn)', low: 'var(--alert)', over: 'var(--alert)' };
const fmtN = (v, u) => (v >= 100 || u === 'kcal' ? f0(v) : v >= 10 ? f1(v) : f2(v)).replace(/,00$/, '');

function scoreOf(keys, st, d) {
  const vals = keys.map(k => { const t = microTarget(k, d); return t.min ? Math.min(1, (st.avg[k] || 0) / t.min) : 1; });
  return Math.round(100 * vals.reduce((a, b) => a + b, 0) / vals.length);
}

function scoresHtml(st, d) {
  return SCORES.map(([l, ks]) => {
    const sc = scoreOf(ks, st, d), col = sc >= 90 ? 'var(--ok)' : sc >= 60 ? 'var(--warn)' : 'var(--alert)';
    return `<div class="score"><div class="sr"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" class="trk"/><circle cx="18" cy="18" r="15.5" class="val" pathLength="100" style="stroke:${col};stroke-dasharray:${sc} 100"/></svg><b>${sc}</b></div><span>${l}</span></div>`;
  }).join('');
}
function microRow(m, st, d) {
  const t = microTarget(m.k, d), v = st.avg[m.k] || 0, lvl = microLevel(v, t);
  const ref = t.min ?? t.max, pct = ref ? v / ref : 0;
  const cov = st.cov[m.k];
  return `<button class="mrow" data-mk="${m.k}">
    <span class="ml">${esc(m.l)}${cov < 0.9 && st.days ? ` <span class="badge" title="part des calories dont la teneur est connue">données ${f0(cov * 100)} %</span>` : ''}</span>
    <span class="mv">${fmtN(v, m.u)} <small>/ ${t.min != null ? fmtN(t.min, m.u) : '≤ ' + fmtN(t.max, m.u)} ${esc(m.u)}</small></span>
    <span class="bar ${lvl === 'over' ? 'over' : ''}"><span style="width:${Math.min(100, pct * 100)}%;background:${LVL_COLOR[lvl]}"></span></span>
    <span class="mp" style="color:${LVL_COLOR[lvl]}">${f0(pct * 100)} %</span></button>`;
}

/* ---------------------------------------------------------- écran Nutriments (inspiré des tableaux de bord de cibles) */
function openNutriments(date = iso(), period = 1) {
  const st = { period };
  openSheet('Nutriments', body => {
    const dates = lastDates(date, st.period), s = microStats(dates), G = dayGoal(date);
    const lbl = st.period === 1 ? dayLabel(date).toLowerCase() : `moyenne des ${s.days} jour${s.days > 1 ? 's' : ''} renseigné${s.days > 1 ? 's' : ''} sur ${st.period}`;
    const gen = [['Énergie', s.avg.kcal, G.kcal, 'kcal', 'max'], ['Protéines', s.avg.p, G.g.p, 'g', 'min'], ['Lipides', s.avg.f, G.g.f, 'g', 'max'], ['Glucides nets', s.avg.net, G.g.c, 'g', 'max']];
    body.innerHTML = `<div class="row between wrap" style="gap:8px;margin-bottom:6px"><div class="seg">${[[1, 'Jour'], [7, '7 jours'], [30, '30 jours']].map(([v, l]) => `<button data-per="${v}" class="${st.period === v ? 'on' : ''}">${l}</button>`).join('')}</div><span class="small muted">${esc(lbl)}</span></div>
      ${s.days ? '' : '<p class="note">Aucun aliment noté sur cette période.</p>'}
      <div class="scores">${scoresHtml(s, date)}</div>
      <h3 class="mgh">Général</h3>
      ${gen.map(([l, v, g, u, kind]) => { const over = kind === 'max' && v > g * 1.02, low = kind === 'min' && v < g * 0.9; const c = over ? 'var(--alert)' : low ? 'var(--warn)' : 'var(--ok)'; return `<div class="mrow static"><span class="ml">${l}</span><span class="mv">${fmtN(v, u)} <small>/ ${f0(g)} ${u}</small></span><span class="bar ${over ? 'over' : ''}"><span style="width:${Math.min(100, v / g * 100)}%;background:${c}"></span></span><span class="mp" style="color:${c}">${f0(v / g * 100)} %</span></div>`; }).join('')}
      ${MICRO_GROUPS.map(([g, l]) => `<h3 class="mgh">${l}</h3>${MICROS.filter(m => m.g === g).map(m => microRow(m, s, date)).join('')}`).join('')}
      <p class="small muted just" style="margin-top:12px">Touchez un nutriment pour voir d'où il vient, son évolution et les aliments compatibles avec le cétogène qui en apportent le plus. Barres : vert ≥ 90 % de la cible, ocre 50 à 90 %, brique en dessous ou au-delà de la limite supérieure (hachures). Le badge « données » signale qu'une partie des aliments n'a pas de teneur connue : le total est alors un minimum. Les cibles se règlent dans Objectifs → Cibles micronutriments.</p>`;
    body.onclick = e => {
      const p = e.target.closest('[data-per]'); if (p) { st.period = +p.dataset.per; sheetStack[sheetStack.length - 1].keepScroll = true; return renderSheet(); }
      const m = e.target.closest('[data-mk]'); if (m) return openMicro(m.dataset.mk, date, Math.max(7, st.period));
    };
  });
}

/* ---------------------------------------------------------- fiche d'un nutriment */
const SUGG_EXCLU = /aides culinaires|boisson|produits sucrés \/ (sucres|confiseries|confitures|céréales|barres|viennoiseries|biscuits|gâteaux)|infantile|glaces|produits céréaliers|légumineuses|tubercules/i;
const SUGG_EXCLU_NOM = /enrichi|complément|levure|en poudre|déshydraté|lyophilis|estimation|restaurant|maurten/i;
function suggestions(k, per) {
  const t = microTarget(k), base = [...DB.perso.map(f => ({ ...f, src: 'perso' })), ...(DB.ciqual || [])];
  const ok = base.filter(f => {
    const n = f.n; if (!(n[k] > 0) || !(n.kcal >= 15)) return false;
    if (netC(n, f.fibInclus) > 6) return false;
    return !(SUGG_EXCLU.test(f.groupe || '') || SUGG_EXCLU_NOM.test(f.nom));
  });
  const score = f => per === 'kcal' ? f.n[k] / f.n.kcal * 100 : f.n[k];
  ok.sort((a, b) => score(b) - score(a));
  const vus = new Set();
  ok.splice(0, ok.length, ...ok.filter(f => { const c = f.n[k] + '|' + f.n.kcal; if (vus.has(c)) return false; vus.add(c); return true; }));
  return { perso: ok.filter(f => f.src === 'perso').slice(0, 5), autres: ok.filter(f => f.src !== 'perso').slice(0, 8), t };
}
function openMicro(k, date = iso(), n = 30) {
  const m = microDef(k), st = { per: 'kcal' };
  openSheet(m.l, body => {
    const dates = lastDates(date, n), s = microStats(dates), t = microTarget(k, date), v = s.avg[k] || 0;
    const ref = t.min ?? t.max, lvl = microLevel(v, t);
    const days = lastDates(date, 30).reverse();
    const s30 = n === 30 ? s : microStats(days);
    const vals = days.map(d => s30.perDay[d] ? (s30.perDay[d][k] || 0) : null);
    const mx = Math.max(ref || 0, t.max && t.max < (ref || 0) * 4 ? t.max : 0, ...vals.filter(x => x != null)) * 1.1 || 1;
    const W = 300, H = 110, bw = W / 30;
    const chart = `<svg viewBox="0 0 ${W} ${H + 14}" class="mchart" role="img" aria-label="Apports quotidiens sur 30 jours">
      ${vals.map((x, i) => x == null ? '' : `<rect x="${i * bw + 1}" y="${H - x / mx * H}" width="${bw - 2}" height="${x / mx * H}" rx="1.5" fill="${LVL_COLOR[microLevel(x, t)]}" opacity=".85"/>`).join('')}
      ${ref ? `<line x1="0" x2="${W}" y1="${H - ref / mx * H}" y2="${H - ref / mx * H}" stroke="var(--txt)" stroke-dasharray="4 3" stroke-width="1"/>` : ''}
      ${t.max && t.min && t.max < mx ? `<line x1="0" x2="${W}" y1="${H - t.max / mx * H}" y2="${H - t.max / mx * H}" stroke="var(--alert)" stroke-dasharray="2 3" stroke-width="1"/>` : ''}
      <text x="0" y="${H + 12}" font-size="9" fill="var(--muted)">${esc(dayLabel(days[0]))}</text><text x="${W}" y="${H + 12}" font-size="9" text-anchor="end" fill="var(--muted)">${esc(dayLabel(days[29]))}</text></svg>`;
    const src = Object.entries(s.byFood[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const tot = s.sum[k] || 1;
    const sg = DB.ciqual ? suggestions(k, st.per) : null;
    const line = f => { const a = f.n[k]; return `<button class="item" data-food="${esc(f.src)}|${esc(f.id)}"><span class="t"><b>${esc(f.nom)}</b><span>${st.per === 'kcal' ? `${fmtN(a / f.n.kcal * 100, m.u)} ${esc(m.u)} pour 100 kcal · ${fmtN(a, m.u)} pour 100 g` : `${fmtN(a, m.u)} ${esc(m.u)} pour 100 g · ${f0(f.n.kcal)} kcal`}</span></span>${ketoBadge(f.n, f.fibInclus)}</button>`; };
    body.innerHTML = `<div class="mhero"><div><b style="color:${LVL_COLOR[lvl]}">${fmtN(v, m.u)}</b> <span>${esc(m.u)} / jour</span></div><div class="small muted">moyenne des ${s.days} jour(s) renseigné(s) sur ${n} · ${t.min != null ? 'cible ' + fmtN(t.min, m.u) : ''}${t.max != null ? (t.min != null ? ' · ' : '') + 'limite ' + fmtN(t.max, m.u) : ''} ${esc(m.u)}</div>
      ${s.cov[k] < 0.9 && s.days ? `<div class="note warn">Teneur connue pour ${f0(s.cov[k] * 100)} % des calories notées : le total réel est probablement plus élevé.</div>` : ''}</div>
      <h3 class="mgh">30 derniers jours</h3>${chart}
      <h3 class="mgh">D'où il vient</h3>
      <div class="card meal" style="box-shadow:none">${src.length ? src.map(([nom, x]) => `<div class="item"><span class="t"><b>${esc(nom)}</b><span>${fmtN(x / Math.max(1, s.days), m.u)} ${esc(m.u)} par jour en moyenne</span></span><span class="r">${f0(x / tot * 100)} %</span></div>`).join('') : '<p class="muted small" style="padding:10px 14px">Aucune source notée sur la période.</p>'}</div>
      ${m.ulOnly ? '' : `<h3 class="mgh" style="margin-top:16px">Pour en apporter plus, en restant céto</h3><div class="seg" style="margin-bottom:6px"><button data-per="kcal" class="${st.per === 'kcal' ? 'on' : ''}">Pour 100 kcal</button><button data-per="g" class="${st.per === 'g' ? 'on' : ''}">Pour 100 g</button></div>
      <p class="small muted">Aliments à 6 g de glucides nets ou moins pour 100 g, classés par teneur ${st.per === 'kcal' ? 'pour 100 kcal (densité, utile en déficit)' : 'pour 100 g'}.</p>
      ${sg ? `${sg.perso.length ? `<div class="small" style="font-weight:700;margin:8px 0 4px">Dans vos aliments habituels</div><div class="card meal" style="box-shadow:none">${sg.perso.map(line).join('')}</div>` : ''}
      <div class="small" style="font-weight:700;margin:12px 0 4px">Autres idées (Ciqual 2025)</div><div class="card meal" style="box-shadow:none">${sg.autres.map(line).join('')}</div>` : '<p class="muted small">Chargement de la table Ciqual…</p>'}`}
      <p class="small muted just" style="margin-top:12px"><b>Repère :</b> ${esc(m.src)}</p>`;
    if (!DB.ciqual) loadCiqual().then(() => { if (sheetStack.length && sheetStack[sheetStack.length - 1].title === m.l) { sheetStack[sheetStack.length - 1].keepScroll = true; renderSheet(); } });
    body.onclick = e => {
      const p = e.target.closest('[data-per]'); if (p) { st.per = p.dataset.per; sheetStack[sheetStack.length - 1].keepScroll = true; return renderSheet(); }
      const f = e.target.closest('[data-food]'); if (f) {
        const [srcK, id] = f.dataset.food.split('|');
        const food = srcK === 'perso' ? DB.perso.find(x => x.id === id) : (DB.ciqual || []).find(x => x.id === id);
        if (food) openFood({ ...food, src: srcK === 'perso' ? 'perso' : food.src }, { meal: defaultMeal(), date: iso(), onAdded: closeAll });
      }
    };
  });
}

/* ---------------------------------------------------------- carte de l'accueil */
const finSemaine = () => addDays(iso(), -1); // fenêtre « 7 jours » = les 7 derniers jours complets
function microCard() {
  const d = iso(), s = microStats(lastDates(finSemaine(), 7));
  if (s.days < 2) return `<div class="card"><h3>Micronutriments <button class="link" data-act="nutriments7">Détail</button></h3><p class="small muted">Notez au moins deux journées pour voir vos moyennes sur 7 jours en vitamines et minéraux.</p></div>`;
  const alerts = [];
  for (const m of MICROS) {
    const t = microTarget(m.k, d), v = s.avg[m.k] || 0;
    if (t.max != null && v > t.max) alerts.push({ m, txt: `${f0(v / t.max * 100)} % de la limite`, w: 3 + v / t.max, cls: 'alert' });
    else if (t.min && s.cov[m.k] >= 0.6 && v < t.min * 0.7) alerts.push({ m, txt: `${f0(v / t.min * 100)} % de la cible`, w: 1 - v / t.min, cls: 'warn' });
  }
  alerts.sort((a, b) => b.w - a.w);
  return `<div class="card"><h3>Micronutriments · 7 derniers jours <button class="link" data-act="nutriments7">Détail</button></h3>
    <div class="scores sm">${scoresHtml(s, d)}</div>
    ${alerts.slice(0, 4).map(a => `<button class="mrow alertrow" data-mk7="${a.m.k}"><span class="ml">${esc(a.m.l)}</span><span class="mp" style="color:var(--${a.cls})">${a.txt}</span><span class="muted">›</span></button>`).join('') || '<p class="small" style="color:var(--ok);margin:6px 0 0">Toutes vos cibles sont couvertes à 70 % au moins cette semaine.</p>'}</div>`;
}

/* ---------------------------------------------------------- encouragements */
let ENC = null;
function loadEnc() { if (!ENC) ENC = fetch('data/encouragements.json').then(r => r.json()).catch(() => []); return ENC; }
function dayIndex(d) { const [y, m, j] = d.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, j) / 864e5); }
function victoire() {
  const d = iso(), r = R(), out = [];
  const st = streak(); if (st >= 3) out.push(`${st} jours de suite notés dans le journal.`);
  const pts = poidsTries(); const tr = trend(pts);
  if (tr.length && r.poidsDepart) { const perdu = r.poidsDepart - tr[tr.length - 1].t; if (perdu >= 0.3) out.push(`Tendance : ${f1(perdu)} kg de moins depuis le départ.`); }
  const s = microStats(lastDates(addDays(d, -1), 7));
  if (s.days >= 3) {
    let ok = 0; for (const day of Object.keys(s.perDay)) { const nets = S.journal.filter(e => e.d === day).reduce((a, e) => a + netC(e.n || {}, e.fibInclus), 0); if (nets <= (dayGoal(day).g.c || r.glucidesMax) + 0.5) ok++; }
    if (ok >= 3) out.push(`${ok} jour${ok > 1 ? 's' : ''} sur ${s.days} sous votre plafond de glucides nets cette semaine.`);
    const pg = dayGoal(d).g.p; if (s.avg.p >= pg * 0.95) out.push(`Protéines tenues cette semaine : ${f0(s.avg.p)} g par jour en moyenne.`);
  }
  return out.length ? out[dayIndex(d) % out.length] : null;
}

/* ---------------------------------------------------------- analyse personnalisée (règles) */
const LIB = {
  virta: { l: 'Virta Health, électrolytes en cétogène (équipe de S. Phinney et J. Volek)', u: 'https://www.virtahealth.com/blog/sodium-potassium-magnesium-ketogenic-diet' },
  dd_supp: { l: 'Diet Doctor, compléments en cétogène', u: 'https://www.dietdoctor.com/low-carb/keto/supplements' },
  dd_stall: { l: 'Diet Doctor, sortir d\'un plateau', u: 'https://www.dietdoctor.com/how-to-hack-a-weight-loss-stall' },
  rt: { l: 'Méta-analyse 2018, renforcement musculaire et restriction calorique (Nutrients)', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5946208/' },
  crd: { l: 'Revue systématique 2019, micronutriments et régimes pauvres en glucides', u: 'https://pubmed.ncbi.nlm.nih.gov/31006978/' },
  b1: { l: 'Étude 2024, statut en thiamine en low-carb / cétogène', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11490449/' },
  se: { l: 'EFSA 2023, limite supérieure du sélénium', u: 'https://doi.org/10.2903/j.efsa.2023.7704' },
  va: { l: 'EFSA 2024, limite supérieure de la vitamine A préformée', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11154838/' },
  reds: { l: 'Consensus du CIO 2023 sur le RED-S', u: 'https://pubmed.ncbi.nlm.nih.gov/37752011/' },
  hall: { l: 'Hall 2008, déficit énergétique et perte de poids', u: 'https://pubmed.ncbi.nlm.nih.gov/17848938/' },
  fer: { l: 'Anses, fer', u: 'https://www.anses.fr/en/content/iron' },
};
const srcLink = k => `<a href="${LIB[k].u}" target="_blank" rel="noopener">${esc(LIB[k].l)}</a>`;
const topFoods = (s, k, n = 3) => Object.entries(s.byFood[k] || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([nom]) => nom);
const nomCourt = nom => nom.replace(/\s*\(.*$/, '').split(',')[0].trim().toLowerCase();
const idees = (k, n = 3) => { if (!DB.ciqual) return ''; const sg = suggestions(k, 'kcal'); const l = [...new Set([...sg.perso, ...sg.autres].map(f => nomCourt(f.nom)))].slice(0, n); return l.length ? ' Idées : ' + l.join(', ') + '.' : ''; };

function analyse() {
  const d = iso(), r = R(), s = microStats(lastDates(addDays(d, -1), 7)), G = dayGoal(d), out = [];
  if (s.days < 3) return [{ lvl: 'info', t: 'Encore quelques jours de données', x: `L'analyse s'appuie sur les 7 derniers jours complets. Notez au moins trois journées entières pour qu'elle soit fiable (${s.days} pour l'instant).` }];
  const add = (lvl, t, x, src) => out.push({ lvl, t, x, src });
  const mt = k => microTarget(k, d);
  // énergie et rythme
  const kcalGoal = lastDates(addDays(d, -1), 7).filter(x => s.perDay[x]).reduce((a, x) => a + dayGoal(x).kcal, 0) / s.days;
  if (s.avg.kcal > kcalGoal * 1.05) add('alerte', 'Apport au-dessus de l\'objectif', `${f0(s.avg.kcal)} kcal par jour en moyenne pour un objectif de ${f0(kcalGoal)}. Les plus gros contributeurs : ${topFoods(s, 'kcal').join(', ')}. En cétogène, fromages, oléagineux, chocolat et matières grasses ajoutées sont denses : les peser une fois suffit souvent à retrouver le déficit.`, 'dd_stall');
  const mm = masseMaigre(), exMoy = lastDates(addDays(d, -1), 7).reduce((a, x) => a + exKcal(x), 0) / 7;
  if (mm > 0 && (s.avg.kcal - exMoy) / mm < r.dispoMin) add('alerte', 'Disponibilité énergétique basse', `Environ ${f0((s.avg.kcal - exMoy) / mm)} kcal/kg de masse maigre en moyenne, sous votre seuil de ${r.dispoMin}. Accélérer davantage exposerait au déficit énergétique relatif (fatigue, hormones, os). Mieux vaut un rythme un peu plus lent et tenable.`, 'reds');
  // glucides
  if (s.avg.net > (G.g.c || r.glucidesMax) * 1.05) add('alerte', 'Glucides nets au-dessus du plafond', `${f1(s.avg.net)} g par jour en moyenne pour ${f0(G.g.c || r.glucidesMax)} g visés. Principales sources : ${topFoods(s, 'net').join(', ')}. Les fruits rouges et les légumes doux se dosent : une demi-portion garde le goût et divise les glucides par deux.`);
  // protéines
  if (s.avg.p < G.g.p * 0.9) add('conseil', 'Protéines un peu justes', `${f0(s.avg.p)} g par jour en moyenne pour ${f0(G.g.p)} g visés. En déficit, une portion de protéines à chaque repas aide à préserver la masse maigre et le métabolisme de repos, et cale davantage.${idees('p')}`, 'dd_stall');
  // électrolytes
  if (s.avg.na < 3000) add('conseil', 'Sodium : penser au bouillon', `${f0(s.avg.na)} mg par jour en moyenne d'après le journal (le sel ajouté en cuisine ou à table n'y figure généralement pas). En cétogène, les reins éliminent davantage de sodium ; Virta Health recommande de saler à son goût et d'ajouter environ 2 g de sodium sous forme de bouillon, surtout les jours de sport. Avis médical préalable en cas d'hypertension, de maladie rénale ou cardiaque.`, 'virta');
  for (const k of ['k', 'mg']) { const t = mt(k); if (s.cov[k] >= 0.6 && s.avg[k] < t.min * 0.8) add('conseil', `${microDef(k).l} sous la cible`, `${f0(s.avg[k])} mg par jour pour ${f0(t.min)} mg visés. Crampes, palpitations ou fatigue en sont des signes fréquents en cétogène.${idees(k)}`, k === 'k' ? 'virta' : 'dd_supp'); }
  // limites hautes
  { const t = mt('ret'); if (s.avg.ret > t.max) add('alerte', 'Rétinol au-dessus de la limite', `${f0(s.avg.ret)} µg par jour en moyenne, pour une limite de ${f0(t.max)} µg. Sources principales : ${topFoods(s, 'ret').join(', ')}. Le foie et l'huile de foie de morue concentrent la vitamine A préformée : mieux vaut les espacer sur la semaine.${r.menopause ? '' : ' Après la ménopause, l\'EFSA conseille de rester sous 1 500 µg/j (réglage dans Cibles micronutriments).'}`, 'va'); }
  { const t = mt('se'); if (s.avg.se > t.max) add('alerte', 'Sélénium au-dessus de la limite', `${f0(s.avg.se)} µg par jour en moyenne pour une limite de ${f0(t.max)} µg. Sources : ${topFoods(s, 'se').join(', ')}. Une à deux noix du Brésil couvrent déjà le besoin du jour.`, 'se'); }
  for (const m of MICROS) {
    if (m.k === 'ret' || m.k === 'se') continue;
    const t = mt(m.k); if (t.max != null && s.avg[m.k] > t.max) add('alerte', `${m.l} au-dessus de la limite`, `${fmtN(s.avg[m.k], m.u)} ${m.u} par jour en moyenne pour une limite supérieure de ${fmtN(t.max, m.u)} ${m.u}. Sources principales : ${topFoods(s, m.k).join(', ')}.${m.k === 'cu' ? ' Le foie (de veau en particulier) est de loin la source la plus concentrée en cuivre.' : ''}`);
  }
  // micronutriments les plus fréquemment bas en low-carb
  const vig = [['b1', 'b1'], ['b9', 'crd'], ['ca', 'crd'], ['i', 'crd'], ['fe', 'fer'], ['vc', 'crd'], ['vd', null], ['o3', null], ['zn', null], ['fib', null]];
  for (const [k, src] of vig) {
    const t = mt(k); if (!t.min || s.cov[k] < 0.6) continue;
    if (s.avg[k] < t.min * 0.7) add('conseil', `${microDef(k).l} : ${f0(s.avg[k] / t.min * 100)} % de la cible`, `${fmtN(s.avg[k], microDef(k).u)} ${microDef(k).u} par jour en moyenne.${k === 'vd' ? ' Les poissons gras et le foie de morue en apportent, mais l\'alimentation couvre rarement le besoin : un dosage sanguin chez votre médecin tranchera.' : ''}${idees(k)}`, src);
  }
  // plateau
  const pts = poidsTries().filter(p => p.d >= addDays(d, -21));
  if (pts.length >= 4) { const tr = trend(poidsTries()); const now = tr[tr.length - 1]?.t, past = tr.filter(x => x.d <= addDays(d, -14)).pop()?.t; if (now != null && past != null && now > past - 0.15) add('conseil', 'Courbe à l\'arrêt depuis deux semaines', 'Avant de réduire encore, vérifiez trois points : les portions de matières grasses (pesées ?), les grignotages non notés, et le sommeil. Le tour de taille peut baisser pendant que la balance stagne. La perte de poids ralentit naturellement au fil du temps.', 'hall'); }
  // sport
  const sem = lastDates(addDays(d, -1), 7).filter(x => S.exercices.some(e => e.d === x && /kettle|renfo|muscu|strength/i.test(e.nom))).length;
  if (sem < 2) add('conseil', 'Renforcement musculaire', `${sem ? 'Une séance' : 'Aucune séance'} de renforcement notée cette semaine. Deux à trois séances de kettlebell aident à conserver la masse musculaire pendant la perte de poids.`, 'rt');
  if (!out.some(o => o.lvl === 'alerte')) add('bravo', 'Cap tenu', 'Aucune alerte sur la semaine écoulée : énergie, glucides et limites de sécurité sont respectés. Continuez ainsi.');
  const ord = { alerte: 0, conseil: 1, info: 2, bravo: 3 };
  return out.sort((a, b) => ord[a.lvl] - ord[b.lvl]);
}

function coachCard() {
  const d = iso(), a = analyse(), v = victoire();
  const first = a.find(x => x.lvl !== 'bravo') || a[0];
  return `<div class="card coach"><h3>Le mot du jour <button class="link" data-act="conseils">Conseils</button></h3>
    <p class="enc just" id="encTxt">…</p>
    ${v ? `<p class="small" style="color:var(--ok);font-weight:700;margin:6px 0 0">${esc(v)}</p>` : ''}
    ${first ? `<div class="note ${first.lvl === 'alerte' ? 'alert' : first.lvl === 'bravo' ? 'ok' : 'warn'}"><b>${esc(first.t)}.</b> ${esc(first.x)}</div>` : ''}</div>`;
}
function fillEnc() {
  loadEnc().then(l => { const el = document.getElementById('encTxt'); if (el && l.length) el.textContent = l[dayIndex(iso()) % l.length]; else if (el) el.remove(); });
}

function openConseils() {
  if (!DB.ciqual) loadCiqual().then(() => { if (sheetStack.length && sheetStack[sheetStack.length - 1].title === 'Conseils cétogènes') { sheetStack[sheetStack.length - 1].keepScroll = true; renderSheet(); } });
  openSheet('Conseils cétogènes', body => {
    const a = analyse();
    body.innerHTML = `<h3 class="mgh">Votre semaine</h3>
      ${a.map(x => `<div class="note ${x.lvl === 'alerte' ? 'alert' : x.lvl === 'bravo' ? 'ok' : x.lvl === 'info' ? '' : 'warn'}"><b>${esc(x.t)}.</b> ${esc(x.x)}${x.src ? `<br><span class="small">Source : ${srcLink(x.src)}</span>` : ''}</div>`).join('')}
      <h3 class="mgh">Les repères des spécialistes</h3>
      ${TIPS.map(t => `<details class="tip"><summary><b>${esc(t.t)}</b></summary><p class="just">${t.x}</p><p class="small">Source : ${t.s.map(srcLink).join(' · ')}</p></details>`).join('')}
      <p class="small muted just" style="margin-top:14px">Ces repères reprennent les recommandations publiées par des cliniciens et diététiciens du cétogène (Virta Health, Diet Doctor) et par les agences sanitaires (Anses, EFSA). Ils ne remplacent pas le suivi d'un diététicien ou d'un médecin, en particulier avant toute supplémentation, en cas de traitement (tension, diabète) ou de maladie rénale.</p>`;
  });
}
const TIPS = [
  { t: 'Une protéine à chaque repas', x: 'En perte de poids, la masse maigre est la première à protéger. Une portion de viande, poisson, œufs ou fromage à chaque repas aide à limiter la baisse du métabolisme de repos et la fonte musculaire, et retarde la faim. Votre cible journalière est dans Objectifs.', s: ['dd_stall'] },
  { t: 'Les matières grasses sont un réglage, pas une obligation', x: 'Le cétogène repose sur les lipides, mais en phase de perte de poids c\'est le gras corporel qu\'on cherche à utiliser. Beurre, huile, crème, fromages et oléagineux se dosent à la cuillère et à la balance : ce sont eux qui font le plus varier les calories d\'une journée.', s: ['dd_stall'] },
  { t: 'Sodium, potassium, magnésium', x: 'La baisse de l\'insuline augmente l\'élimination du sodium par les reins. Virta Health indique en moyenne 3 000 à 5 000 mg de sodium et 3 000 à 4 000 mg de potassium par jour en cétogène, avec une méthode simple : saler à son goût, un bouillon (environ 2 g de sodium) et cinq portions de légumes non féculents. Avis médical préalable en cas d\'hypertension ou de maladie rénale.', s: ['virta'] },
  { t: 'Compléments : partir des signes, pas de la mode', x: 'Crampes, maux de tête, fatigue ou palpitations sont les signaux qui justifient de revoir les électrolytes. Les compléments ne sont pas nécessaires à tout le monde ; l\'écran Nutriments montre ce que votre alimentation couvre déjà.', s: ['dd_supp'] },
  { t: 'Les micronutriments les plus exposés', x: 'Une revue systématique observe une baisse des apports en thiamine, folates, magnésium, calcium, fer et iode lorsque les glucides sont fortement réduits. Légumes verts (folates, magnésium), fromages à pâte dure et sardines avec arêtes (calcium), poissons et œufs (iode), viandes de porc et graines (thiamine) en sont les meilleures réponses céto.', s: ['crd', 'b1'] },
  { t: 'Foie et noix du Brésil : excellents, mais dosés', x: 'Le foie (et votre haché au foie) apporte beaucoup de vitamine A préformée : la limite supérieure est de 3 000 µg/j, et l\'EFSA conseille 1 500 µg/j après la ménopause pour la santé osseuse. Les noix du Brésil dépassent vite la limite du sélénium (255 µg/j) : une à deux par jour suffisent.', s: ['va', 'se'] },
  { t: 'Kettlebell : votre assurance masse maigre', x: 'Associer le renforcement musculaire à la restriction calorique limite la perte de muscle, en particulier après 50 ans. Deux à trois séances par semaine, même courtes, suffisent pour en tirer le bénéfice.', s: ['rt'] },
  { t: 'Un rythme tenable va plus loin', x: 'La perte de poids ralentit à mesure qu\'elle avance : les 7 700 kcal par kilo ne sont qu\'une moyenne. Descendre trop bas en calories, surtout avec du sport, expose au déficit énergétique relatif (fatigue, cycle, os). L\'application vous alerte quand la disponibilité énergétique passe sous 30 kcal/kg de masse maigre.', s: ['hall', 'reds'] },
  { t: 'Sortir d\'un plateau', x: 'Avant de réduire encore : peser les matières grasses et les oléagineux pendant une semaine, noter les grignotages, garder une protéine à chaque repas, soigner le sommeil. Le tour de taille est un bon second indicateur quand la balance stagne.', s: ['dd_stall'] },
];

/* ---------------------------------------------------------- réglage des cibles */
function openCibles() {
  openSheet('Cibles micronutriments', (body, right) => {
    const r = R(), c = r.microCibles || {};
    right.innerHTML = '<button class="btn-text" id="csave">OK</button>';
    const row = m => {
      const t = microTarget(m.k), def = m.ulOnly ? m.ulFn() : (m.refFn ? m.refFn() : m.ref);
      const id = m.ulOnly ? m.k + '_max' : m.k;
      return `<label class="field"><span>${esc(m.l)} (${esc(m.u)}) ${m.ulOnly ? '— limite' : ''}</span><input class="input" inputmode="decimal" data-cible="${id}" value="${['na', 'k', 'mg'].includes(m.k) ? r.micro[m.k] : c[id] ?? ''}" placeholder="${fmtN(m.ulOnly ? def : m.k === 'fe' ? t.min : def, m.u)}"></label>`;
    };
    body.innerHTML = `<p class="small muted just">Laissez un champ vide pour garder le repère par défaut (indiqué en gris). Les valeurs par défaut correspondent à une femme adulte ; elles sont sourcées dans chaque fiche nutriment.</p>
      <h3 class="mgh">Profil</h3>
      <label class="field"><span>Ménopause</span><select class="input" id="cmeno"><option value="0" ${r.menopause ? '' : 'selected'}>Non</option><option value="1" ${r.menopause ? 'selected' : ''}>Oui : rétinol limité à 1 500 µg/j (EFSA 2024)</option></select></label>
      <label class="field"><span>Pertes menstruelles (fer)</span><select class="input" id="cfer"><option value="normales" ${r.ferPertes !== 'elevees' ? 'selected' : ''}>Faibles, normales ou ménopause : 11 mg/j</option><option value="elevees" ${r.ferPertes === 'elevees' ? 'selected' : ''}>Élevées : 16 mg/j (Anses)</option></select></label>
      ${MICRO_GROUPS.map(([g, l]) => `<h3 class="mgh">${l}</h3><div class="grid-f">${MICROS.filter(m => m.g === g).map(row).join('')}</div>`).join('')}
      <label class="field"><span>Sélénium — limite supérieure (µg)</span><input class="input" inputmode="decimal" id="csemax" value="${r.seleniumMax ?? 255}"></label>
      <button class="btn primary block" id="csave2">Enregistrer</button>`;
    const saveC = () => {
      const o = {};
      body.querySelectorAll('[data-cible]').forEach(i => { const v = num(i.value); if (i.value.trim() !== '' && v > 0) o[i.dataset.cible] = v; });
      r.microCibles = o; r.menopause = $('#cmeno').value === '1'; r.ferPertes = $('#cfer').value;
      r.seleniumMax = num($('#csemax').value) || 255;
      const DEF = { na: 2000, k: 3500, mg: 300 };
      for (const k of ['na', 'k', 'mg']) { r.micro[k] = o[k] || DEF[k]; delete o[k]; }
      r.microCibles = o;
      r._t = Date.now(); save(); toast('Cibles enregistrées'); closeSheet(); render();
    };
    $('#csave').onclick = saveC; $('#csave2').onclick = saveC;
  });
}

/* ---------------------------------------------------------- mise à niveau des données existantes
 * Les aliments notés avant la version 1.1 (ou importés depuis l'ancien fichier) n'ont que les macros
 * et quelques minéraux. On complète les nutriments manquants à partir de la fiche de l'aliment
 * (table personnelle, Mes aliments ou Ciqual), au prorata du poids noté. Rien n'est écrasé. */
function foodPour(x) {
  if (x.foodRef) return findFood(x.foodRef);
  if (x.foodId) return DB.perso.find(f => f.id === x.foodId) || S.mesAliments.find(f => f.id === x.foodId) || null;
  return null;
}
function completer(n, food, g) {
  let ch = false;
  for (const k of NUT_KEYS) if (n[k] == null && food.n[k] != null) { n[k] = Math.round(food.n[k] * g / 100 * 1000) / 1000; ch = true; }
  return ch;
}
function enrichirDonnees() {
  let nb = 0;
  for (const e of S.journal) {
    if (!e.n || !(e.g > 0)) continue;
    const f = foodPour(e); if (f && f.n && completer(e.n, f, e.g)) nb++;
  }
  for (const r of S.repas || []) for (const it of r.items || []) {
    if (!it.n || !(it.g > 0)) continue;
    const f = foodPour(it); if (f && f.n) completer(it.n, f, it.g);
  }
  for (const r of S.recents || []) {
    const f = r.food && (r.food.src === 'perso' ? DB.perso.find(x => x.id === r.food.id) : r.food.src === 'ciqual' && DB.ciqual ? DB.ciqual.find(x => x.id === r.food.id) : null);
    if (f && f.n) completer(r.food.n, f, 100);
  }
  if (nb) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage plein : sera réessayé */ } }
  return nb;
}
