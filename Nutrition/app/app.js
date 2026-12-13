/* Carnet Céto — journal alimentaire cétogène hors ligne.
   Données sur l'appareil (localStorage). Aucune publicité, aucun compte. */
'use strict';

const VERSION = '1.4.7';
const KEY = 'carnetCeto.v1';
const RAW_BASE = 'https://raw.githubusercontent.com/fantomette30-bit/hips/claude/elegant-heisenberg-aatwwo/Nutrition/app/';

/* ============================================================ outils */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const f0 = v => nf0.format(Math.round(v || 0));
const f1 = v => nf1.format(v || 0);
const f2 = v => nf2.format(v || 0);
const num = v => { if (v == null || v === '') return NaN; const m = String(v).replace(/\s/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/[^a-z0-9%]+/g, ' ').trim();

function iso(d = new Date()) { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
function parseIso(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); }
function daysBetween(a, b) { return Math.round((parseIso(b) - parseIso(a)) / 864e5); }
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
function dayLabel(s) {
  const t = iso();
  if (s === t) return "Aujourd'hui";
  if (s === addDays(t, -1)) return 'Hier';
  if (s === addDays(t, 1)) return 'Demain';
  return parseIso(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
const shortDate = s => parseIso(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const longDate = s => parseIso(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const nowHM = () => new Date().toTimeString().slice(0, 5);

function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function toastAction(msg, lbl, fn, ms = 5000) {
  const t = $('#toast'); t.textContent = '';
  const sp = document.createElement('span'); sp.textContent = msg;
  const b = document.createElement('button'); b.className = 'toast-btn'; b.textContent = lbl;
  b.onclick = () => { t.hidden = true; clearTimeout(toast._t); fn(); };
  t.append(sp, b); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}

/* ============================================================ constantes */
const MEALS = [
  { id: 'petitdej', nom: 'Petit-déjeuner', court: 'Breakfast', au: 'au petit-déjeuner' },
  { id: 'dejeuner', nom: 'Déjeuner', court: 'Déjeuner', au: 'au déjeuner' },
  { id: 'diner', nom: 'Dîner', court: 'Dîner', au: 'au dîner' },
  { id: 'collation', nom: 'Collations', court: 'Collations', au: 'aux collations' },
];
const mealName = id => (MEALS.find(m => m.id === id) || MEALS[3]).nom;
const mealAu = id => (MEALS.find(m => m.id === id) || MEALS[3]).au;
function defaultMeal() { const h = new Date().getHours(); return h < 11 ? 'petitdej' : h < 15 ? 'dejeuner' : h < 18 ? 'collation' : 'diner'; }

/* Valeurs MET : Compendium des activités physiques 2024 (Herrmann et al., J Sport Health Sci 2024),
   pacompendium.com. Calcul en MET nets (MET − 1) pour ne pas compter deux fois la dépense de repos,
   déjà incluse dans l'objectif calorique. */
const MET_PRESETS = [
  { nom: 'Kettlebell — swings', met: 9.8, code: '02058' },
  { nom: 'Kettlebell — circuit vigoureux, peu de repos', met: 7.5, code: '02040' },
  { nom: 'Musculation — exercices variés, 8 à 15 répétitions', met: 3.5, code: '02054' },
  { nom: 'Musculation — squats, soulevés de terre', met: 5.0, code: '02052' },
  { nom: 'Musculation lourde (force, haltérophilie), vigoureuse', met: 6.0, code: '02050' },
  { nom: 'Circuit training, effort modéré', met: 5.0, code: '02035' },
  { nom: 'Poids du corps (squats, fentes, pompes), intense', met: 6.5, code: '02057' },
  { nom: 'Poids du corps, général', met: 3.0, code: '02056' },
];
const SEANCES_DEFAUT = [
  { nom: 'Renfo / gainage / mobilité', kcal: 100 }, { nom: 'Marche / golf', kcal: 400 },
  { nom: 'Footing facile 30 min', kcal: 200 }, { nom: 'Footing facile 45 min', kcal: 300 },
  { nom: 'Footing facile 1 h', kcal: 400 }, { nom: 'Footing facile 1 h 20', kcal: 533 },
  { nom: 'Escaliers 1 h (300 m D+)', kcal: 400 }, { nom: 'Escaliers 1 h 30 (500 m D+)', kcal: 600 },
  { nom: 'Sortie longue 2 h vallonnée', kcal: 800 }, { nom: 'Sortie longue 3 h vallonnée', kcal: 1200 },
];
const ACTIVITE = [
  { v: 1.2, l: 'Sédentaire (assis la plupart du temps)' },
  { v: 1.3, l: 'Peu actif (quelques déplacements à pied)' },
  { v: 1.45, l: 'Actif (debout une bonne partie de la journée)' },
  { v: 1.6, l: 'Très actif (métier physique)' },
];
const KCAL_PAR_KG = 7700; // approximation usuelle (Wishnofsky, 1958) ; la perte réelle ralentit avec le temps

const NUTRIENTS = [
  ['kcal', 'Énergie', 'kcal'], ['p', 'Protéines', 'g'], ['f', 'Lipides', 'g'], ['c', 'Glucides (étiquette)', 'g'],
  ['fib', 'Fibres', 'g'], ['sug', 'Sucres', 'g'], ['pol', 'Polyols', 'g'],
  ['na', 'Sodium', 'mg'], ['k', 'Potassium', 'mg'], ['mg', 'Magnésium', 'mg'], ['se', 'Sélénium', 'µg'], ['ret', 'Rétinol', 'µg'],
  ...MICROS.filter(m => !['na', 'k', 'mg', 'se', 'ret', 'fib'].includes(m.k)).map(m => [m.k, m.l, m.u]),
];

/* ============================================================ état */
function defaults() {
  return {
    v: 1,
    reglages: {
      sexe: 'F', age: 50, taille: null, masseMaigre: 50, mmSource: 'manuel', activite: 1.3,
      poidsDepart: null, dateDepart: iso(), poidsObjectif: null, rythme: 0.5,
      plancher: 1600, dispoMin: 30, pctExercice: 100,
      macroMode: 'pct', pct: { f: 72, p: 23, c: 5 }, grammes: { p: 90, c: 25, f: 110 },
      glucidesMax: 25, deduirePolyols: false, eauObjectif: 2000, theme: 'auto', usdaKey: '',
      seleniumMax: 255, micro: { na: 2000, k: 3500, mg: 300 }, macroAffichage: 'g',
      syncCode: '', garminJourMode: 'info', ouverture: 'journal', santeOk: false, santeEtape: 0, _t: 0,
    },
    journal: [], poids: [], exercices: [], cetones: [], jeunes: [], eau: {}, notes: {},
    mesAliments: [], repas: [], recents: [], seancesPerso: [], onboarded: false,
    tomb: {}, garminJours: {}, syncInfo: {},
  };
}
let S = load();
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const s = JSON.parse(raw), d = defaults();
    s.reglages = Object.assign(d.reglages, s.reglages || {});
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    return s;
  } catch (e) { console.error(e); return defaults(); }
}
/* identifiant stable : deux appareils qui importent le même fichier produisent les mêmes id */
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const SYNCED = ['journal', 'poids', 'exercices', 'cetones', 'jeunes', 'mesAliments', 'repas'];
function stamp() {
  const now = Date.now();
  for (const k of SYNCED) for (const x of S[k]) { if (!x || typeof x !== 'object') continue; if (!x.id) x.id = k.slice(0, 2) + '-' + (x.d || '') + '-' + hash(JSON.stringify(x)); if (!x.t) x.t = now; }
}
/* Supprime un élément et propose « Annuler » pendant 5 s (rétabli sous un nouvel identifiant pour la synchro). */
function supprimerAvecAnnulation(kind, id, label) {
  const x = S[kind].find(o => o.id === id); if (!x) return;
  del(kind, o => o.id === id); save(); render();
  toastAction(`${label.length > 26 ? label.slice(0, 25).trim() + '…' : label} supprimé`, 'Annuler', () => {
    S[kind].push({ ...x, id: uid(), t: Date.now() }); save(); render(); toast('Rétabli');
  });
}
function del(kind, pred) {
  const now = Date.now();
  S[kind] = S[kind].filter(x => { if (pred(x)) { if (x.id) S.tomb[x.id] = now; return false; } return true; });
}
function save(opts = {}) {
  stamp();
  if (!opts.noSync) schedulePush();
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast("Stockage plein : exportez vos données (Plus → Sauvegarder)."); }
}
const R = () => S.reglages;

/* ============================================================ aliments */
const DB = { perso: [], ciqual: null, ciqualLoading: null };
async function loadPerso() {
  try { const r = await fetch('data/aliments-perso.json'); const list = await r.json(); DB.perso = list.map(f => ({ ...f, src: 'perso' })); }
  catch (e) { DB.perso = []; }
}
function loadCiqual() {
  if (DB.ciqual) return Promise.resolve(DB.ciqual);
  if (!DB.ciqualLoading) DB.ciqualLoading = fetch('data/ciqual-2025.json').then(r => r.json()).then(j => {
    const c = j.cols;
    DB.ciqual = j.aliments.map(a => {
      const n = {};
      for (let i = 3; i < c.length; i++) { const v = a[i]; if (v != null) n[c[i]] = v; }
      return { src: 'ciqual', id: 'c-' + a[0], code: a[0], nom: a[1], groupe: j.groupes[a[2]], n, u: [], fibInclus: false, _k: norm(a[1]) };
    });
    return DB.ciqual;
  }).catch(() => (DB.ciqual = []));
  return DB.ciqualLoading;
}
function allLocalFoods() { return [...S.mesAliments.map(f => ({ ...f, src: f.src || 'moi' })), ...DB.perso]; }
function findFood(ref) {
  if (!ref) return null;
  if (ref.src === 'ciqual' && DB.ciqual) return DB.ciqual.find(f => f.id === ref.id) || null;
  return allLocalFoods().find(f => f.id === ref.id) || null;
}
const SRC_LABEL = { perso: 'Ma table', moi: 'Mes aliments', ciqual: 'Ciqual 2025', off: 'Open Food Facts', usda: 'USDA', rapide: 'Ajout rapide', repas: 'Repas' };

/* glucides nets : en Europe (règlement INCO 1169/2011, Ciqual, Open Food Facts pour les produits européens)
   les « glucides » n'incluent pas les fibres → déjà nets. Aux États-Unis (USDA), les glucides incluent les
   fibres → nets = glucides − fibres. Les polyols, comptés dans les glucides européens, sont déductibles en option. */
function netC(n, fibInclus) {
  let c = n.c || 0;
  if (fibInclus) c -= n.fib || 0;
  if (R().deduirePolyols) c -= n.pol || 0;
  return Math.max(0, c);
}
function totalC(n, fibInclus) { return (n.c || 0) + (fibInclus ? 0 : (n.fib || 0)); }
function scale(n100, g) { const o = {}; for (const k in n100) o[k] = Math.round(n100[k] * g / 100 * 1000) / 1000; return o; }
function ketoBadge(n100, fibInclus) {
  const c = netC(n100, fibInclus);
  const cls = c <= 5 ? 'k-ok' : c <= 10 ? 'k-mid' : 'k-hi';
  return `<span class="badge ${cls}" title="glucides nets pour 100 g">${f1(c)} g G.n.</span>`;
}

/* ============================================================ calculs */
function entriesOf(d) { return S.journal.filter(e => e.d === d); }
function sumEntries(list) {
  const t = { net: 0, ctot: 0 };
  for (const k of NUT_KEYS) t[k] = 0;
  for (const e of list) {
    const n = e.n || {};
    for (const k of NUT_KEYS) t[k] += n[k] || 0;
    t.net += netC(n, e.fibInclus); t.ctot += totalC(n, e.fibInclus);
  }
  return t;
}
function exercicesOf(d) { return S.exercices.filter(x => x.d === d); }
function exKcal(d) { return exercicesOf(d).reduce((a, x) => a + (x.kcal || 0), 0); }
function poidsTries() { return [...S.poids].sort((a, b) => (a.d + (a.h || '')).localeCompare(b.d + (b.h || ''))); }
function poidsActuel() { const p = poidsTries(); return p.length ? p[p.length - 1].kg : (R().poidsDepart || 70); }
function masseMaigre() {
  const r = R();
  if (r.mmSource === 'pesee') { const p = poidsTries().filter(x => x.mg).pop(); if (p) return p.kg * (1 - p.mg / 100); }
  return r.masseMaigre || 0;
}
function bmr() {
  const r = R(), mm = masseMaigre(), w = poidsActuel();
  if (mm > 0) return { v: 370 + 21.6 * mm, m: 'Katch-McArdle (masse maigre ' + f1(mm) + ' kg)' };
  if (r.age && r.taille) return { v: 10 * w + 6.25 * r.taille - 5 * r.age + (r.sexe === 'H' ? 5 : -161), m: 'Mifflin-St Jeor' };
  return { v: 22 * w, m: 'estimation 22 kcal/kg (renseignez âge et taille)' };
}
function plan() {
  const r = R(), b = bmr();
  const maintenance = b.v * (r.garminJourMode === 'budget' ? 1 : r.activite);
  const deficitVoulu = r.rythme * KCAL_PAR_KG / 7;
  const brut = maintenance - deficitVoulu;
  const base = Math.round(Math.max(r.plancher || 0, brut));
  const rythmeEffectif = Math.max(0, (maintenance - base) * 7 / KCAL_PAR_KG);
  const actuel = poidsActuel();
  const reste = r.poidsObjectif ? Math.max(0, actuel - r.poidsObjectif) : 0;
  const semaines = rythmeEffectif > 0 ? reste / rythmeEffectif : Infinity;
  const dateFin = isFinite(semaines) ? addDays(iso(), Math.ceil(semaines * 7)) : null;
  return { bmr: b.v, bmrMethode: b.m, maintenance, deficitVoulu, base, plafonne: brut < (r.plancher || 0), rythmeEffectif, reste, semaines, dateFin, actuel };
}
function dayGoal(d) {
  const p = plan(), ex = (R().garminJourMode === 'budget' && S.garminJours[d] != null) ? S.garminJours[d] : exKcal(d), exAj = Math.round(ex * (R().pctExercice / 100));
  const kcal = p.base + exAj;
  const r = R();
  let g;
  if (r.macroMode === 'g') g = { p: r.grammes.p, c: r.grammes.c, f: r.grammes.f };
  else g = { p: kcal * r.pct.p / 100 / 4, f: kcal * r.pct.f / 100 / 9, c: kcal * r.pct.c / 100 / 4 };
  g.c = Math.min(g.c, r.glucidesMax || g.c);
  return { kcal, base: p.base, ex, exAj, g };
}
function streak() {
  const days = new Set(S.journal.map(e => e.d));
  for (const j of S.jeunes) if (jValide(j) && jeuneHeures(j) <= 192) { let d = iso(dtDate(j.debut)); const e = iso(j.fin ? dtDate(j.fin) : new Date()); while (d <= e) { days.add(d); d = addDays(d, 1); } }
  let d = iso(); if (!days.has(d)) d = addDays(d, -1);
  let n = 0; while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ============================================================ navigation */
let current = { view: 'accueil', date: iso(), progres: 'poids', range: 90 };
const ecranOuverture = () => (R().ouverture === 'accueil' ? 'accueil' : 'journal');
const viewHistory = [];
function go(view, extra = {}, retour = false) {
  if (!retour && view !== current.view) { viewHistory.push({ ...current }); if (viewHistory.length > 30) viewHistory.shift(); }
  Object.assign(current, { view }, extra);
  $$('.tab[data-view]').forEach(t => t.classList.toggle('active', t.dataset.view === view));
  render();
  $('#view').scrollTop = 0; window.scrollTo(0, 0);
}
function render() {
  const v = $('#view');
  const fn = { accueil: vAccueil, journal: vJournal, progres: vProgres, plus: vPlus }[current.view] || vAccueil;
  v.innerHTML = fn();
  bindView(v);
  if (current.view === 'accueil') fillEnc();
}
function rerender() { if (!$('#sheet').hidden && sheetStack.length) renderSheet(); render(); }

/* ============================================================ vues */
function vAccueil() {
  const d = iso(), t = sumEntries(entriesOf(d)), G = dayGoal(d);
  const reste = G.kcal - t.kcal;
  const days = new Set(S.journal.map(e => e.d));
  const monday = addDays(d, -((parseIso(d).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const p = plan(), mm = masseMaigre();
  const ea = mm > 0 ? (t.kcal - G.ex) / mm : null;
  const last = poidsTries().slice(-1)[0];
  const lastK = [...S.cetones].sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h)).pop();
  const eau = S.eau[d] || 0;
  return `
  <div class="vhead"><h1>Aujourd'hui</h1><button class="btn small ghost" data-go="journal">Journal</button></div>
  <div class="week">${week.map(w => `<div class="d ${days.has(w) ? 'done' : ''} ${w === d ? 'today' : ''}">${'LMMJVSD'[(parseIso(w).getDay() + 6) % 7]}<i>${days.has(w) ? '✓' : ''}</i></div>`).join('')}
    <div class="streak">${streak()}<small>jour${streak() > 1 ? 's' : ''} de suite</small></div></div>
  ${!S.histo ? `<div class="card"><h3>Votre historique est prêt</h3><p class="small just" style="margin:0 0 10px">Journal depuis septembre, pesées, séances et objectifs : saisissez votre code personnel une seule fois pour les afficher sur cet appareil.</p>
    <div class="row" style="gap:8px"><input class="input" id="hcode" placeholder="Code personnel" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:1"><button class="btn primary" data-act="histo">Installer</button></div>
    <button class="link small" data-act="histonon" style="margin-top:8px">Ne plus afficher</button></div>` : ''}
  ${coachCard()}
  <div class="grid-2"><div class="col">
  ${cardCalories(t, G, reste)}
  ${cardMacros(t, G)}
  ${microCard()}
  ${ea != null && t.kcal > 0 && ea < R().dispoMin ? `<div class="note warn just"><b>Disponibilité énergétique : ${f0(ea)} kcal/kg de masse maigre</b> (apport − sport, rapporté à ${f1(mm)} kg). Elle reste sous votre seuil de ${R().dispoMin} pour l'instant ; en fin de journée, une valeur durablement basse expose au déficit énergétique relatif dans le sport (RED-S).</div>` : ''}
  </div><div class="col">
  <div class="card"><h3>Poids <button class="link" data-act="pesee">+ Pesée</button></h3>
    ${last ? `<div class="kpis"><div><b>${f1(last.kg)}</b><small>kg · ${shortDate(last.d)}</small></div><div><b>${R().poidsObjectif ? f1(Math.max(0, last.kg - R().poidsObjectif)) : '—'}</b><small>kg restants</small></div><div><b>${p.dateFin ? shortDate(p.dateFin) : '—'}</b><small>objectif estimé</small></div></div>
    ${R().poidsObjectif && R().poidsDepart ? `<div class="progress-goal"><span style="width:${clamp((R().poidsDepart - last.kg) / Math.max(0.1, R().poidsDepart - R().poidsObjectif) * 100, 0, 100)}%"></span></div><div class="small muted">${f1(R().poidsDepart)} kg → ${f1(R().poidsObjectif)} kg</div>` : ''}
    ${weightChart(60, 150)}` : `<p class="muted">Aucune pesée. Ajoutez-en une ou importez votre historique (Plus → Importer).</p>`}
  </div>
  <div class="card"><h3>Activité <button class="link" data-act="exercice">+ Séance</button></h3>
    ${exercicesOf(d).length ? exercicesOf(d).map(x => `<div class="row between"><span>${esc(x.nom)}</span><b>${f0(x.kcal)} kcal</b></div>`).join('') : '<p class="muted small">Aucune séance aujourd\'hui. Les calories actives Garmin s\'ajoutent à votre budget du jour.</p>'}
    ${S.garminJours[d] != null ? `<div class="row between small muted" style="margin-top:6px"><span>Énergie active Garmin sur la journée${R().garminJourMode === 'budget' ? ' (comptée au budget)' : ' (pour information)'}</span><span>${f0(S.garminJours[d])} kcal</span></div>` : ''}
    ${R().syncCode ? `<p class="small muted" style="margin-top:6px">Synchro Garmin : ${S.syncInfo?.garmin ? 'données reçues le ' + esc(new Date(S.syncInfo.garmin).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : 'en attente du raccourci iPhone'}</p>` : `<p class="small"><button class="link" data-act="garmin">Activer la synchro automatique Garmin →</button></p>`}
    ${G.ex ? `<p class="small muted">Ajouté au budget : ${f0(G.exAj)} kcal (${R().pctExercice} %).</p>` : ''}
  </div>
  ${cardJeune()}
  <div class="card"><h3>Cétose <button class="link" data-act="cetone">+ Relevé</button></h3>
    <div class="row between"><span>Glucides nets</span><b class="${t.net > G.g.c ? 'over-txt' : ''}">${f1(t.net)} / ${f0(G.g.c)} g</b></div>
    ${lastK ? `<div class="row between" style="margin-top:6px"><span>Dernier relevé (${shortDate(lastK.d)})</span><b>${f1(lastK.cetones)} mmol/L${lastK.glucose ? ' · GKI ' + f1(lastK.glucose / Math.max(0.1, lastK.cetones)) : ''}</b></div>` : ''}
  </div>
  <div class="card"><h3>Eau <span class="muted small">${f0(eau)} / ${f0(R().eauObjectif)} ml</span></h3>
    <div class="bar"><span style="width:${clamp(eau / R().eauObjectif * 100, 0, 100)}%;background:var(--c-gluc)"></span></div>
    <div class="row" style="margin-top:10px"><button class="btn small" data-eau="250">+ 250 ml</button><button class="btn small" data-eau="500">+ 500 ml</button><button class="btn small ghost" data-eau="-250">− 250</button></div>
  </div>
  </div></div>`;
}

function cardCalories(t, G, reste) {
  const pct = clamp(t.kcal / Math.max(1, G.kcal), 0, 1.5);
  const C = 2 * Math.PI * 62;
  const over = reste < 0;
  return `<div class="card"><h3>Calories <span class="muted small">Restant = Objectif − Aliments + Exercice</span></h3>
  <div class="kcal-wrap">
    <div class="ring"><svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="var(--card2)" stroke-width="13"/>
      <circle cx="75" cy="75" r="62" fill="none" stroke="${over ? 'var(--alert)' : 'var(--c-kcal)'}" stroke-width="13" stroke-linecap="round" stroke-dasharray="${C * Math.min(pct, 1)} ${C}"/></svg>
      <div class="c"><div><b class="num ${over ? 'over-txt' : ''}">${f0(Math.abs(reste))}</b><span>${over ? 'kcal en trop' : 'restantes'}</span></div></div></div>
    <dl class="formula">
      <dt><i style="background:var(--muted)"></i>Objectif de base</dt><dd class="num">${f0(G.base)}</dd>
      <dt><i style="background:var(--c-kcal)"></i>Aliments</dt><dd class="num">− ${f0(t.kcal)}</dd>
      <dt><i style="background:var(--c-prot)"></i>Exercice</dt><dd class="num">+ ${f0(G.exAj)}</dd>
      <dt><b>Restant</b></dt><dd class="num ${over ? 'over-txt' : ''}">${f0(reste)}</dd>
    </dl></div></div>`;
}

function cardMacros(t, G) {
  const mode = R().macroAffichage;
  const kc = Math.max(1, t.p * 4 + t.net * 4 + t.f * 9);
  const items = [
    ['Glucides nets', t.net, G.g.c, 'var(--c-gluc)', t.net * 4 / kc],
    ['Lipides', t.f, G.g.f, 'var(--c-lip)', t.f * 9 / kc],
    ['Protéines', t.p, G.g.p, 'var(--c-prot)', t.p * 4 / kc],
  ];
  return `<div class="card"><h3>Macronutriments <button class="link" data-act="macroswap" aria-label="Basculer grammes ou pourcentages">${mode === 'g' ? 'g ⇄ %' : '% ⇄ g'}</button></h3>
  <div class="macros">${items.map(([l, v, goal, col, share]) => {
    const over = v > goal * 1.0001;
    return `<div class="macro"><div class="lbl">${l}</div>
      <div class="val num">${mode === 'g' ? `${f0(v)} g <small>/ ${f0(goal)}</small>` : `${f0(share * 100)} % <small>des kcal</small>`}</div>
      <div class="bar ${over ? 'over' : ''}"><span style="width:${clamp(v / Math.max(1, goal) * 100, 0, 100)}%;background:${over && l === 'Glucides nets' ? 'var(--alert)' : col}"></span></div>
      <div class="pct">${mode === 'g' ? `${f0(share * 100)} % des kcal` : `${f0(v)} / ${f0(goal)} g`}${over ? ` · <span class="over-txt">+${f0(v - goal)} g</span>` : ''}</div></div>`;
  }).join('')}</div></div>`;
}

function vJournal() {
  const d = current.date, list = entriesOf(d), t = sumEntries(list), G = dayGoal(d), reste = G.kcal - t.kcal;
  const ex = exercicesOf(d);
  return `
  <div class="vhead"><h1>Journal</h1><button class="btn small ghost" data-act="copyday">Copier depuis…</button></div>
  <div class="datenav"><button data-dnav="-1" aria-label="Jour précédent">‹</button><input type="date" class="dlabel input" value="${d}" data-act="pickdate" aria-label="Choisir une date"><button data-dnav="1" aria-label="Jour suivant">›</button></div>
  ${d !== iso() ? `<div class="today-pill"><button class="chip" data-today>Revenir à aujourd'hui</button></div>` : ''}
  <div class="card"><div class="row between num" style="text-align:center">
    <div><b>${f0(G.base)}</b><div class="small muted">Objectif</div></div><span class="muted">−</span>
    <div><b>${f0(t.kcal)}</b><div class="small muted">Aliments</div></div><span class="muted">+</span>
    <div><b>${f0(G.exAj)}</b><div class="small muted">Exercice</div></div><span class="muted">=</span>
    <div><b class="${reste < 0 ? 'over-txt' : ''}">${f0(reste)}</b><div class="small muted">Restant</div></div></div>
    <div class="small muted" style="margin-top:10px;text-align:center">G. nets <b>${f1(t.net)}</b>/${f0(G.g.c)} g · L <b>${f0(t.f)}</b>/${f0(G.g.f)} g · P <b>${f0(t.p)}</b>/${f0(G.g.p)} g</div>
    ${jauges([['Calories', t.kcal, G.base + G.exAj, 'var(--c-kcal)'], ['Glucides nets', t.net, G.g.c, 'var(--c-gluc)'], ['Lipides', t.f, G.g.f, 'var(--c-lip)'], ['Protéines', t.p, G.g.p, 'var(--c-prot)']])}
  </div>
  <div class="grid-2"><div class="col">
  ${MEALS.slice(0, 2).map(m => mealCard(d, m, list)).join('')}
  </div><div class="col">
  ${MEALS.slice(2).map(m => mealCard(d, m, list)).join('')}
  <div class="card meal"><div class="meal-head"><h3>Exercice</h3><span class="kc num">${f0(G.ex)}</span></div>
    ${ex.map(x => `<div class="swipe" data-swk="exercices" data-swid="${x.id}"><button class="swipe-dup" data-swdup tabindex="-1">Dupliquer</button><button class="swipe-del" data-swdel tabindex="-1">Supprimer</button><button class="item" data-exedit="${x.id}"><span class="t"><b>${esc(x.nom)}</b><span>${x.min ? f0(x.min) + ' min · ' : ''}${esc(x.src || '')}</span></span><span class="r num">${f0(x.kcal)}</span></button></div>`).join('')}
    <div class="meal-foot"><span></span><button class="btn small" data-act="exercice">Ajouter une séance</button></div></div>
  ${cardJeuneJournal(d)}
  <div class="card"><h3>Eau <span class="muted small num">${f0(S.eau[d] || 0)} ml</span></h3>
    <div class="row"><button class="btn small" data-eau="250">+ 250 ml</button><button class="btn small" data-eau="500">+ 500 ml</button><button class="btn small ghost" data-eau="-250">− 250</button></div></div>
  <div class="card"><h3>Notes</h3><textarea class="input" rows="3" data-act="note" placeholder="Ressenti, sommeil, contexte…">${esc(S.notes[d] || '')}</textarea></div>
  </div></div>
  <div class="row wrap" style="gap:10px;margin-top:4px"><button class="btn primary" data-act="finjour">Terminer la journée</button><button class="btn" data-act="nutriments">Nutriments</button></div>`;
}

function jauges(rows) {
  return `<div class="jauges">${rows.map(([l, v, max, c]) => { const p = max > 0 ? v / max : 0, over = p > 1.001; return `<div class="jauge"><span>${l}</span><div class="bar"><i style="width:${Math.min(100, p * 100).toFixed(1)}%;background:${over ? 'var(--alert)' : c}"></i></div><b class="${over ? 'over-txt' : ''}">${f0(p * 100)} %</b></div>`; }).join('')}</div>`;
}
function mealCard(d, m, list) {
  const items = list.filter(e => e.repas === m.id);
  const t = sumEntries(items);
  return `<div class="card meal"><div class="meal-head"><h3>${m.nom}</h3><div class="row"><span class="kc num">${f0(t.kcal)}</span><button class="iconbtn" data-mealmenu="${m.id}" aria-label="Options du repas">•••</button></div></div>
  ${items.length ? `<div class="meal-macros"><span>G.n. <b>${f1(t.net)}</b></span><span>L <b>${f0(t.f)}</b></span><span>P <b>${f0(t.p)}</b></span></div>` : ''}
  ${items.map(e => `<div class="swipe" data-swk="journal" data-swid="${e.id}"><button class="swipe-dup" data-swdup tabindex="-1">Dupliquer</button><button class="swipe-del" data-swdel tabindex="-1">Supprimer</button><button class="item" data-edit="${e.id}"><span class="t"><b>${esc(e.nom)}</b><span>${esc(e.marque ? e.marque + ' · ' : '')}${portionTxt(e)}</span></span><span class="r num">${f0(e.n.kcal)}<small>${f1(netC(e.n, e.fibInclus))} g G.n.</small></span></button></div>`).join('')}
  <div class="meal-foot"><span></span><button class="btn small" data-add="${m.id}">Ajouter un aliment</button></div></div>`;
}
function portionTxt(e) {
  if (e.unite && e.unite !== 'g' && e.unite !== 'unité' && e.qte) return `${f2(e.qte)} × ${esc(e.unite)}${e.g ? ' (' + f0(e.g) + ' g)' : ''}`;
  if (e.g) return `${f0(e.g)} g`;
  return e.qte ? `${f2(e.qte)} portion` : '';
}

function vProgres() {
  const tab = current.progres;
  const tabs = [['poids', 'Poids'], ['calories', 'Calories'], ['macros', 'Macros'], ['cetones', 'Cétonémie']];
  return `<div class="vhead"><h1>Progrès</h1></div>
  <div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-ptab="${k}">${l}</button>`).join('')}</div>
  ${{ poids: pPoids, calories: pCalories, macros: pMacros, cetones: pCetones }[tab]()}`;
}

function pPoids() {
  const p = plan(), pts = poidsTries(), r = R();
  const ranges = [[30, '1 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an'], [0, 'Tout']];
  const last4 = pts.filter(x => x.d >= addDays(iso(), -28));
  const tr = trend(pts);
  let pente = null;
  if (tr.length >= 2) {
    const a = tr.filter(x => x.d >= addDays(iso(), -28));
    if (a.length >= 2) pente = (a[a.length - 1].t - a[0].t) / Math.max(1, daysBetween(a[0].d, a[a.length - 1].d)) * 7;
  }
  return `<div class="grid-2"><div class="col">
  <div class="card"><h3>Courbe de poids <button class="link" data-act="pesee">+ Pesée</button></h3>
    <div class="chips" style="margin-bottom:8px">${ranges.map(([v, l]) => `<button class="chip ${current.range === v ? 'on' : ''}" data-range="${v}">${l}</button>`).join('')}</div>
    ${weightChart(current.range, 260, true)}
    <div class="legend"><span><i style="background:var(--c-lip)"></i>Pesées</span><span><i style="background:var(--c-prot)"></i>Tendance lissée</span><span><i style="background:var(--ok)"></i>Objectif</span><span><i style="background:var(--muted)"></i>Projection</span></div>
  </div>
  <div class="card"><h3>Bilan</h3><div class="kpis">
    <div><b>${r.poidsDepart ? f1(r.poidsDepart) : '—'}</b><small>départ (kg)</small></div>
    <div><b>${f1(p.actuel)}</b><small>actuel (kg)</small></div>
    <div><b>${r.poidsObjectif ? f1(r.poidsObjectif) : '—'}</b><small>objectif (kg)</small></div>
    <div><b>${r.poidsDepart ? f1(r.poidsDepart - p.actuel) : '—'}</b><small>perdu (kg)</small></div>
    <div><b>${pente == null ? '—' : (pente > 0 ? '+' : '') + f2(pente)}</b><small>kg/sem. (4 sem.)</small></div>
    <div><b>${p.dateFin ? shortDate(p.dateFin) : '—'}</b><small>date estimée</small></div>
  </div>
  <p class="small muted just" style="margin-top:10px">La tendance lisse les variations d'eau d'un jour à l'autre (moyenne mobile exponentielle à 10 %). Comparez-la d'une semaine à l'autre plutôt que la pesée brute.</p></div>
  </div><div class="col">
  <div class="card meal"><div class="meal-head"><h3>Pesées</h3><button class="btn small ghost" data-go-plus="garmin">Importer de Santé</button></div>
    ${pts.slice().reverse().slice(0, 60).map((x, i, a) => {
      const prev = a[i + 1]; const dv = prev ? x.kg - prev.kg : null;
      return `<button class="item" data-pedit="${x.id || x.d + x.h}"><span class="t"><b>${longDate(x.d)}${x.h ? ' · ' + esc(x.h) : ''}</b><span>${x.mg ? 'MG ' + f1(x.mg) + ' % · ' : ''}${x.tour ? 'taille ' + f1(x.tour) + ' cm · ' : ''}${esc(x.note || x.src || '')}</span></span><span class="r num">${f1(x.kg)} kg<small>${dv == null ? '' : (dv > 0 ? '+' : '') + f1(dv)}</small></span></button>`;
    }).join('') || '<p class="muted" style="padding:0 16px 14px">Aucune pesée.</p>'}
  </div></div></div>`;
}

function trend(pts) {
  let t = null; const out = [];
  for (const x of pts) { t = t == null ? x.kg : t + 0.1 * (x.kg - t); out.push({ d: x.d, t }); }
  return out;
}

function weightChart(rangeDays, H = 220, full = false) {
  const pts = poidsTries();
  if (!pts.length) return '';
  const from = rangeDays ? addDays(iso(), -rangeDays) : pts[0].d;
  const tr = trend(pts).filter(x => x.d >= from);
  const sel = pts.filter(x => x.d >= from);
  if (!sel.length) return '<p class="muted small">Aucune pesée sur la période.</p>';
  const p = plan(), r = R();
  let x1 = iso();
  const proj = full && r.poidsObjectif && p.dateFin && p.rythmeEffectif > 0;
  if (proj) x1 = p.dateFin > x1 ? p.dateFin : x1;
  const ys = sel.map(x => x.kg).concat(r.poidsObjectif && full ? [r.poidsObjectif] : []);
  return lineChart({
    H, x0: from < sel[0].d ? sel[0].d : from, x1,
    yMin: Math.floor(Math.min(...ys) - 0.5), yMax: Math.ceil(Math.max(...ys) + 0.5),
    series: [
      { pts: sel.map(x => [x.d, x.kg]), color: 'var(--c-lip)', dots: true, line: false },
      { pts: tr.map(x => [x.d, x.t]), color: 'var(--c-prot)', width: 2.5 },
      ...(proj ? [{ pts: [[iso(), p.actuel], [p.dateFin, r.poidsObjectif]], color: 'var(--muted)', dash: '5 5' }] : []),
    ],
    hline: full && r.poidsObjectif ? { y: r.poidsObjectif, color: 'var(--ok)' } : null,
    unit: 'kg',
  });
}

function lineChart({ series, x0, x1, yMin, yMax, H = 220, hline, unit = '', bars }) {
  const W = 640, L = 40, Rr = 10, T = 10, B = 24;
  const dx = Math.max(1, daysBetween(x0, x1));
  const X = d => L + (daysBetween(x0, d) / dx) * (W - L - Rr);
  const Y = v => T + (1 - (v - yMin) / Math.max(0.001, yMax - yMin)) * (H - T - B);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="graphique">`;
  const step = niceStep((yMax - yMin) / 4);
  for (let v = Math.ceil(yMin / step) * step; v <= yMax + 1e-9; v += step) {
    s += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${f1(v)}</text>`;
  }
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) { const d = addDays(x0, Math.round(dx * i / ticks)); s += `<text x="${X(d)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === ticks ? 'end' : 'middle'}">${shortDate(d)}</text>`; }
  if (bars) {
    const bw = Math.max(2, (W - L - Rr) / (dx + 1) * 0.7);
    for (const b of bars.pts) s += `<rect x="${X(b[0]) - bw / 2}" y="${Y(Math.max(b[1], yMin))}" width="${bw}" height="${Math.max(0, Y(yMin) - Y(Math.max(b[1], yMin)))}" rx="2" fill="${b[2] || bars.color}"/>`;
  }
  if (hline) s += `<line x1="${L}" x2="${W - Rr}" y1="${Y(hline.y)}" y2="${Y(hline.y)}" stroke="${hline.color}" stroke-width="2" stroke-dasharray="${hline.dash || '6 4'}"/>`;
  for (const se of series) {
    const pts = se.pts.filter(p => p[0] >= x0 && p[0] <= x1);
    if (se.line !== false && pts.length > 1) s += `<polyline fill="none" stroke="${se.color}" stroke-width="${se.width || 2}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''} stroke-linejoin="round" points="${pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>`;
    if (se.dots) for (const p of pts) s += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.2" fill="${se.color}"><title>${shortDate(p[0])} : ${f1(p[1])} ${unit}</title></circle>`;
  }
  return s + '</svg>';
}
function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-6)))); const n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

function lastDays(n) { return Array.from({ length: n }, (_, i) => addDays(iso(), -(n - 1 - i))); }
function pCalories() {
  const n = current.range && current.range <= 30 ? current.range : 14;
  const days = lastDays(n);
  const rows = days.map(d => { const t = sumEntries(entriesOf(d)), G = dayGoal(d); return { d, kcal: t.kcal, goal: G.kcal, ex: G.ex, logged: entriesOf(d).length > 0 }; });
  const logged = rows.filter(r => r.logged);
  const maint = plan().maintenance;
  const bilan = logged.reduce((a, r) => a + (maint + r.ex * R().pctExercice / 100 - r.kcal), 0);
  const avg = logged.length ? logged.reduce((a, r) => a + r.kcal, 0) / logged.length : 0;
  const yMax = Math.max(500, ...rows.map(r => Math.max(r.kcal, r.goal))) * 1.1;
  return `<div class="card"><h3>Calories consommées <span class="chips">${[7, 14, 30].map(v => `<button class="chip ${n === v ? 'on' : ''}" data-range="${v}">${v} j</button>`).join('')}</span></h3>
  ${lineChart({ x0: days[0], x1: days[days.length - 1], yMin: 0, yMax, H: 240, series: [{ pts: rows.map(r => [r.d, r.goal]), color: 'var(--ok)', dash: '5 4' }], bars: { color: 'var(--c-kcal)', pts: rows.map(r => [r.d, r.kcal, r.kcal > r.goal ? 'var(--alert)' : 'var(--c-lip)']) } })}
  <div class="legend"><span><i style="background:var(--c-lip)"></i>Apport</span><span><i style="background:var(--ok)"></i>Objectif du jour (sport compris)</span></div></div>
  <div class="card"><h3>Sur ${logged.length} jour${logged.length > 1 ? 's' : ''} saisi${logged.length > 1 ? 's' : ''}</h3><div class="kpis">
    <div><b>${f0(avg)}</b><small>kcal/jour en moyenne</small></div>
    <div><b>${f0(bilan)}</b><small>kcal de déficit cumulé</small></div>
    <div><b>${f2(bilan / KCAL_PAR_KG)}</b><small>kg de masse grasse (théorique)</small></div></div>
  <p class="small muted just" style="margin-top:10px">Déficit = dépense estimée (${f0(maint)} kcal hors sport + séances) − apport. Conversion à 7 700 kcal/kg : une approximation, la perte réelle ralentit au fil des semaines.</p></div>`;
}

function pMacros() {
  const days = lastDays(14);
  const rows = days.map(d => ({ d, t: sumEntries(entriesOf(d)), G: dayGoal(d), ok: entriesOf(d).length > 0 })).filter(r => r.ok);
  const avg = k => rows.length ? rows.reduce((a, r) => a + r.t[k], 0) / rows.length : 0;
  const kc = Math.max(1, avg('p') * 4 + avg('net') * 4 + avg('f') * 9);
  const cap = R().glucidesMax;
  return `<div class="card"><h3>Répartition moyenne (14 jours)</h3>
    <div class="mtable"><div><b style="color:var(--c-gluc)">${f0(avg('net') * 4 / kc * 100)} %</b><small>Glucides nets · ${f0(avg('net'))} g</small></div>
    <div><b style="color:var(--c-lip)">${f0(avg('f') * 9 / kc * 100)} %</b><small>Lipides · ${f0(avg('f'))} g</small></div>
    <div><b style="color:var(--c-prot)">${f0(avg('p') * 4 / kc * 100)} %</b><small>Protéines · ${f0(avg('p'))} g</small></div></div>
    <p class="small muted" style="margin-top:8px">Cible : lipides ${R().pct.f} %, protéines ${R().pct.p} %, glucides ${R().pct.c} % (plafond ${cap} g nets).</p></div>
  <div class="card"><h3>Glucides nets par jour</h3>
    ${lineChart({ x0: days[0], x1: days[days.length - 1], yMin: 0, yMax: Math.max(cap * 1.6, ...rows.map(r => r.t.net)) , H: 220, series: [], hline: { y: cap, color: 'var(--alert)' }, bars: { color: 'var(--c-gluc)', pts: rows.map(r => [r.d, r.t.net, r.t.net > cap ? 'var(--alert)' : 'var(--c-gluc)']) }, unit: 'g' })}
    <div class="legend"><span><i style="background:var(--alert)"></i>Plafond ${cap} g</span></div></div>
  <div class="card"><h3>Protéines par jour</h3>
    ${lineChart({ x0: days[0], x1: days[days.length - 1], yMin: 0, yMax: Math.max(50, ...rows.map(r => Math.max(r.t.p, r.G.g.p))) * 1.15, H: 200, series: [{ pts: rows.map(r => [r.d, r.G.g.p]), color: 'var(--ok)', dash: '5 4' }], bars: { color: 'var(--c-prot)', pts: rows.map(r => [r.d, r.t.p]) }, unit: 'g' })}</div>`;
}

function pCetones() {
  const list = [...S.cetones].sort((a, b) => (a.d + (a.h || '')).localeCompare(b.d + (b.h || '')));
  const x0 = list.length ? list[0].d : addDays(iso(), -30);
  return `<div class="card"><h3>Cétonémie et glycémie <button class="link" data-act="cetone">+ Relevé</button></h3>
    ${list.length ? lineChart({ x0, x1: iso() > list[list.length - 1].d ? iso() : list[list.length - 1].d, yMin: 0, yMax: Math.max(6, ...list.map(x => x.glucose || 0)) + 0.5, H: 220,
      series: [{ pts: list.map(x => [x.d, x.cetones]), color: 'var(--c-lip)', dots: true }, { pts: list.filter(x => x.glucose).map(x => [x.d, x.glucose]), color: 'var(--c-prot)', dots: true }],
      hline: { y: 0.5, color: 'var(--ok)' }, unit: 'mmol/L' }) : '<p class="muted">Aucun relevé.</p>'}
    <div class="legend"><span><i style="background:var(--c-lip)"></i>β-hydroxybutyrate</span><span><i style="background:var(--c-prot)"></i>Glucose</span><span><i style="background:var(--ok)"></i>0,5 mmol/L</span></div>
    <p class="small muted just">Le seuil de 0,5 mmol/L qui borne la cétose nutritionnelle est une convention (Phinney et Volek), pas une valeur établie expérimentalement. Le GKI (glucose ÷ cétones) est affiché comme simple descripteur : aucune valeur cible n'est établie chez le sportif.</p></div>
  <div class="card meal"><div class="meal-head"><h3>Relevés</h3></div>
    ${list.slice().reverse().map(x => `<button class="item" data-kedit="${x.id || x.d + x.h}"><span class="t"><b>${longDate(x.d)} · ${esc(x.h || '')}</b><span>${esc(x.contexte || '')}</span></span><span class="r num">${f1(x.cetones)} mmol/L<small>${x.glucose ? 'glucose ' + f1(x.glucose) + ' · GKI ' + f1(x.glucose / Math.max(0.1, x.cetones)) : ''}</small></span></button>`).join('') || '<p class="muted" style="padding:0 16px 14px">—</p>'}
  </div>`;
}

function vPlus() {
  const items = [
    ['objectifs', 'Objectifs : poids, calories, macros', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    ['aliments', 'Mes aliments', 'M5 3h14v4H5zm0 6h14v12H5zm3 3v2h8v-2z'],
    ['conseils', 'Conseils cétogènes et analyse de la semaine', 'M9 21h6v-2H9zm3-20a7 7 0 0 0-4 12.7V17h8v-3.3A7 7 0 0 0 12 1z'],
    ['nutriments', 'Nutriments : vitamines et minéraux', 'M4 20h4V10H4zm6 0h4V4h-4zm6 0h4v-7h-4z'],
    ['cibles', 'Cibles micronutriments', 'M3 5h12v2H3zm0 6h8v2H3zm0 6h12v2H3zm14-8l4 3-4 3z'],
    ['jeune', 'Jeûne : suivi et repères avec Euthyral', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5h-2v6l5 3 1-1.7-4-2.3z'],
    ['repas', 'Repas enregistrés', 'M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z'],
    ['garmin', 'Apple Santé et Garmin (poids, calories actives)', 'M12 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-2.05-4.95L14 10h7V3l-2.64 2.64A8.97 8.97 0 0 0 12 3z'],
    ['rappels', 'Rappels de repas (notifications)', 'M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5a6 6 0 0 0-5-5.9V4a1 1 0 0 0-2 0v1.1A6 6 0 0 0 6 11v5l-2 2v1h16v-1z'],
    ['donnees', 'Importer, sauvegarder, exporter', 'M12 3l5 5h-3v6h-4V8H7zm-7 14h14v4H5z'],
    ['reglages', 'Réglages', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 3h-2.1a7 7 0 0 0-1-2.4l1.5-1.5-1.5-1.5-1.5 1.5a7 7 0 0 0-2.4-1V3h-2v2.1a7 7 0 0 0-2.4 1L6.1 4.6 4.6 6.1l1.5 1.5a7 7 0 0 0-1 2.4H3v2h2.1a7 7 0 0 0 1 2.4l-1.5 1.5 1.5 1.5 1.5-1.5a7 7 0 0 0 2.4 1V21h2v-2.1a7 7 0 0 0 2.4-1l1.5 1.5 1.5-1.5-1.5-1.5a7 7 0 0 0 1-2.4H21z'],
    ['apropos', 'Sources et méthode', 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'],
  ];
  return `<div class="vhead"><h1>Plus</h1></div>
  <div class="card meal menu-list">${items.map(([k, l, ic]) => `<button class="item" data-plus="${k}"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg><span class="t"><b>${l}</b></span><span class="muted">›</span></button>`).join('')}</div>
  <p class="small muted" style="text-align:center">Carnet Céto ${VERSION} · données stockées sur cet appareil uniquement</p>`;
}

/* ============================================================ liaisons de la vue */
function bindView(v) {
  v.onclick = e => {
    const b = e.target.closest('button, [data-act]'); if (!b) return;
    const ds = b.dataset;
    if (ds.go) return go(ds.go);
    if (ds.dnav) { current.date = addDays(current.date, +ds.dnav); return render(); }
    if ('today' in ds) { current.date = iso(); return render(); }
    if ('swdel' in ds) { const w = b.closest('.swipe'); return w && supprimerLigne(w); }
    if ('swdup' in ds) { const w = b.closest('.swipe'); return w && dupliquerLigne(w); }
    if (ds.add) return openSearch(ds.add, current.view === 'journal' ? current.date : iso());
    if (ds.edit) return openEntry(S.journal.find(x => x.id === ds.edit));
    if (ds.exedit) return openExercice(S.exercices.find(x => x.id === ds.exedit));
    if (ds.jedit) return openJeuneEdit(S.jeunes.find(x => x.id === ds.jedit));
    if (ds.pedit) return openPesee(S.poids.find(x => (x.id || x.d + x.h) === ds.pedit));
    if (ds.kedit) return openCetone(S.cetones.find(x => (x.id || x.d + x.h) === ds.kedit));
    if (ds.mealmenu) return openMealMenu(ds.mealmenu, current.date);
    if (ds.eau) { const d = current.view === 'journal' ? current.date : iso(); S.eau[d] = Math.max(0, (S.eau[d] || 0) + +ds.eau); save(); return render(); }
    if (ds.ptab) { current.progres = ds.ptab; if (ds.ptab === 'calories') current.range = 14; else if (ds.ptab === 'poids') current.range = 90; return render(); }
    if (ds.range) { current.range = +ds.range; return render(); }
    if (ds.plus) return openPlus(ds.plus);
    if (ds.mk7) return openMicro(ds.mk7, finSemaine(), 7);
    if (ds.goPlus) return openPlus(ds.goPlus);
    switch (ds.act) {
      case 'pesee': return openPesee();
      case 'exercice': return openExercice(null, current.view === 'journal' ? current.date : iso());
      case 'garmin': return openGarmin();
      case 'cetone': return openCetone();
      case 'jeune': return openJeune();
      case 'jfin': return finirJeune();
      case 'jnouveau': return openJeuneEdit(null, { d: current.view === 'journal' ? current.date : iso() });
      case 'jreprise': return openJeuneEdit(jeuneEnCours(), { reprise: true });
      case 'jpasse': return openJeuneEdit(null, { d: current.view === 'journal' ? current.date : iso(), passe: true });
      case 'macroswap': R().macroAffichage = R().macroAffichage === 'g' ? 'pct' : 'g'; save(); return render();
      case 'copyday': return openCopyDay(current.date);
      case 'finjour': return openFinJour(current.date);
      case 'nutriments': return openNutriments(current.date);
      case 'nutriments7': return openNutriments(finSemaine(), 7);
      case 'conseils': return openConseils();
      case 'histo': { const c = $('#hcode')?.value.trim(); if (c) { b.disabled = true; restaurerHistorique(c, false).then(ok => { if (!ok) b.disabled = false; }); } return; }
      case 'histonon': S.histo = 'ignore'; save({ noSync: true }); return render();
    }
  };
  const dp = $('[data-act="pickdate"]', v);
  if (dp) dp.onchange = () => { if (dp.value) { current.date = dp.value; render(); } };
  const nt = $('[data-act="note"]', v);
  if (nt) nt.onchange = () => { S.notes[current.date] = nt.value; save(); };
}

/* ============================================================ feuilles modales */
const sheetStack = [];
function openSheet(title, renderFn, opts = {}) {
  sheetStack.push({ title, renderFn, opts });
  $('#sheet').hidden = false; document.body.style.overflow = 'hidden';
  renderSheet();
}
function renderSheet() {
  const top = sheetStack[sheetStack.length - 1]; if (!top) return closeAll();
  $('#sheetTitle').textContent = top.title;
  const closeBtn = $('.sheet-head [data-close]');
  closeBtn.textContent = sheetStack.length > 1 ? '‹ Retour' : 'Fermer';
  const body = $('#sheetBody'); const scroll = body.scrollTop;
  $('#sheetRight').innerHTML = '';
  top.renderFn(body, $('#sheetRight'));
  if (top.keepScroll) body.scrollTop = scroll; else body.scrollTop = 0;
  top.keepScroll = false;
}
function closeSheet() {
  const top = sheetStack.pop(); if (top && top.opts.onClose) top.opts.onClose();
  if (sheetStack.length) renderSheet(); else closeAll();
}
function closeAll() {
  while (sheetStack.length) { const t = sheetStack.pop(); if (t.opts.onClose) t.opts.onClose(); }
  $('#sheet').hidden = true; document.body.style.overflow = ''; stopScan();
}
$$('#sheet [data-close]').forEach(b => b.addEventListener('click', closeSheet));

/* Glisser l'en-tête d'une fenêtre vers le bas pour la fermer (comme les fenêtres iOS). */
(() => {
  const head = document.querySelector('.sheet-head'), panel = document.querySelector('.sheet-panel');
  let y0 = null, x0 = 0, dy = 0, t0 = 0;
  head.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('button, a, input, select')) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = Date.now(); panel.classList.add('drag'); panel.classList.remove('retour');
  }, { passive: true });
  head.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    panel.style.translate = '0 ' + dy + 'px';
  }, { passive: true });
  const fin = () => {
    if (y0 == null) return;
    y0 = null; panel.classList.remove('drag');
    const vite = dy > 40 && Date.now() - t0 < 300;
    if (dy > 110 || vite) { panel.style.translate = ''; closeSheet(); }
    else { panel.classList.add('retour'); panel.style.translate = ''; }
  };
  head.addEventListener('touchend', fin, { passive: true });
  head.addEventListener('touchcancel', fin, { passive: true });
})();

/* Dupliquer une ligne en la balayant vers la droite (un deuxième œuf, une deuxième séance…). */
function dupliquerLigne(w) {
  const kind = w.dataset.swk, x = S[kind].find(o => o.id === w.dataset.swid); if (!x) return;
  const copie = { ...x, id: uid(), t: Date.now() };
  if (kind === 'journal') copie.h = nowHM();
  S[kind].push(copie); save(); render();
  const nom = x.nom || 'Élément';
  toastAction(`${nom.length > 26 ? nom.slice(0, 25).trim() + '…' : nom} dupliqué`, 'Annuler', () => { del(kind, o => o.id === copie.id); save(); render(); toast('Duplication annulée'); });
}
/* Supprimer une ligne du journal en la balayant vers la gauche (comme dans Mail). */
function supprimerLigne(w) {
  const kind = w.dataset.swk, id = w.dataset.swid, x = S[kind].find(o => o.id === id); if (!x) return;
  w.style.height = w.offsetHeight + 'px'; w.classList.add('gone');
  requestAnimationFrame(() => { w.style.height = '0px'; });
  setTimeout(() => supprimerAvecAnnulation(kind, id, x.nom || 'Élément'), 220);
}
(() => {
  let w = null, it = null, x0 = 0, y0 = 0, dx = 0, mode = '', base = 0, ouvert = null;
  const fermer = (el) => { if (!el) return; const i = el.querySelector('.item'); i.style.transition = 'transform .2s'; i.style.transform = ''; el.classList.remove('open'); setTimeout(() => { if (!el.classList.contains('open')) el.classList.remove('moving', 'r', 'l'); }, 220); if (ouvert === el) ouvert = null; };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    w = e.touches.length === 1 ? e.target.closest('#view .swipe') : null;
    if (ouvert && ouvert !== w) fermer(ouvert);
    if (!w || t.clientX <= 30) { w = null; return; }
    it = w.querySelector('.item'); x0 = t.clientX; y0 = t.clientY; dx = 0; mode = ''; base = w.classList.contains('open') ? (w.classList.contains('r') ? 116 : -116) : 0;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!w) return;
    const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (!mode) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; mode = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'; }
    if (mode !== 'h') return;
    dx = base + mx; w.classList.toggle('r', dx > 0); w.classList.toggle('l', dx < 0);
    it.style.transition = 'none'; it.style.transform = `translateX(${dx}px)`; w.classList.add('moving');
    w.classList.toggle('full', Math.abs(dx) > w.offsetWidth * 0.55);
  }, { passive: true });
  const fin = () => {
    if (!w || mode !== 'h') { w = null; return; }
    const el = w; w = null; supprimerLigne._bloque = Date.now();
    it.style.transition = 'transform .2s';
    if (dx < -el.offsetWidth * 0.55) { it.style.transform = `translateX(${-el.offsetWidth}px)`; supprimerLigne(el); }
    else if (dx > el.offsetWidth * 0.55) { it.style.transform = ''; el.classList.remove('moving', 'r', 'l'); dupliquerLigne(el); }
    else if (dx < -45) { it.style.transform = 'translateX(-116px)'; el.classList.add('open'); ouvert = el; }
    else if (dx > 45) { it.style.transform = 'translateX(116px)'; el.classList.add('open'); ouvert = el; }
    else fermer(el);
    el.classList.remove('full');
  };
  document.addEventListener('touchend', fin, { passive: true });
  document.addEventListener('touchcancel', fin, { passive: true });
  /* un balayage ne doit pas ouvrir la fiche de l'aliment */
  document.addEventListener('click', e => {
    if (supprimerLigne._bloque && Date.now() - supprimerLigne._bloque < 350 && e.target.closest('#view .swipe .item')) { e.stopPropagation(); e.preventDefault(); }
    else if (ouvert && e.target.closest('#view .swipe.open .item')) { e.stopPropagation(); e.preventDefault(); fermer(ouvert); }
  }, true);
})();
/* Journal : balayer la barre de date pour changer de jour. */
(() => {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = e.target.closest('#view .datenav, #view .vhead') && t.clientX > 30 ? t.clientX : null; y0 = t.clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 == null || current.view !== 'journal') return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0); x0 = null;
    if (Math.abs(dx) > 60 && dy < 40) { current.date = addDays(current.date, dx < 0 ? 1 : -1); render(); }
  }, { passive: true });
})();

/* Retour : ferme la fenêtre ouverte, sinon revient à l'écran précédent. */
function goBack() {
  if (!$('#sheet').hidden && sheetStack.length) { closeSheet(); return true; }
  const prev = viewHistory.pop();
  if (prev) { const { view, ...extra } = prev; go(view, extra, true); return true; }
  if (current.view !== ecranOuverture()) { go(ecranOuverture(), { date: iso() }, true); return true; }
  return false;
}
/* Geste iPhone : glisser depuis le bord gauche de l'écran vers la droite. */
(() => {
  let x0 = null, y0 = 0, t0 = 0;
  const hint = document.createElement('div'); hint.className = 'backhint'; hint.textContent = '‹'; document.body.appendChild(hint);
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (e.touches.length === 1 && t.clientX <= 30) { x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); } else x0 = null;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (x0 == null) return;
    const t = e.touches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
    if (dy > 70) { x0 = null; hint.classList.remove('on'); return; }
    hint.style.setProperty('--dx', Math.min(dx, 90) + 'px'); hint.classList.toggle('on', dx > 20); hint.classList.toggle('ok', dx > 70);
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 == null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
    hint.classList.remove('on', 'ok'); x0 = null;
    if (dx > 70 && dy < 70 && Date.now() - t0 < 1200) goBack();
  }, { passive: true });
  document.addEventListener('touchcancel', () => { x0 = null; hint.classList.remove('on', 'ok'); }, { passive: true });
})();
/* Clavier iOS : la feuille suit la zone réellement visible, pour que « Fermer » reste toujours accessible. */
if (window.visualViewport) {
  const vv = window.visualViewport, sh = document.getElementById('sheet');
  const fit = () => { sh.style.top = vv.offsetTop + 'px'; sh.style.height = vv.height + 'px'; sh.style.bottom = 'auto'; };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}

function openAddMenu() {
  const acts = [
    ['search', 'Aliment', 'M10 3a7 7 0 0 1 5.6 11.2l5 5-1.4 1.4-5-5A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'],
    ['scan', 'Code-barres', 'M3 5h2v14H3zm3 0h1v14H6zm2 0h2v14H8zm3 0h1v14h-1zm3 0h2v14h-2zm3 0h1v14h-1zm2 0h2v14h-2z'],
    ['rapide', 'Ajout rapide', 'M13 2 4 14h7l-1 8 9-12h-7z'],
    ['exercice', 'Séance', 'M20.6 9.4 19.2 8l-2.1 2.1-4.2-4.2L15 3.8l-1.4-1.4-1.4 1.4-1.4-1.4-2.1 2.1-1.4-1.4-1.4 1.4 1.4 1.4-2.1 2.1 1.4 1.4-1.4 1.4 1.4 1.4 2.1-2.1 4.2 4.2-2.1 2.1 1.4 1.4 1.4-1.4 1.4 1.4 2.1-2.1 1.4 1.4 1.4-1.4-1.4-1.4 2.1-2.1-1.4-1.4z'],
    ['pesee', 'Pesée', 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm7 3a4 4 0 0 0-4 4h2a2 2 0 0 1 4 0h2a4 4 0 0 0-4-4z'],
    ['cetone', 'Cétonémie', 'M12 2s7 7.6 7 12.5A7 7 0 0 1 5 14.5C5 9.6 12 2 12 2z'],
    ['eau', 'Eau + 250 ml', 'M12 2s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
    ['repasE', 'Repas enregistré', 'M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z'],
    ['journal', 'Journal du jour', 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z'],
  ];
  openSheet('Ajouter', body => {
    body.innerHTML = `<div class="actions">${acts.map(([k, l, ic]) => `<button class="action" data-a="${k}"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg>${l}</button>`).join('')}</div>`;
    body.onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const d = current.view === 'journal' ? current.date : iso();
      closeAll();
      switch (b.dataset.a) {
        case 'search': return openSearch(defaultMeal(), d);
        case 'scan': return openSearch(defaultMeal(), d, { scan: true });
        case 'rapide': return openQuickAdd(defaultMeal(), d);
        case 'exercice': return openExercice(null, d);
        case 'pesee': return openPesee();
        case 'cetone': return openCetone();
        case 'eau': S.eau[d] = (S.eau[d] || 0) + 250; save(); render(); return toast('250 ml ajoutés');
        case 'repasE': return openSearch(defaultMeal(), d, { tab: 'repas' });
        case 'journal': return go('journal', { date: iso() });
      }
    };
  });
}

/* ---------------------------------------------------------- recherche d'aliments */
function openSearch(meal, date, opt = {}) {
  const st = { q: '', tab: opt.tab || 'tout', meal, date, sel: new Map(), online: { off: null, usda: null, busy: false, err: '' } };
  pickSt = st;
  openSheet(mealName(meal), (body, right) => {
    pickSt = st;
    right.innerHTML = `<button class="btn-text" data-r="scan" aria-label="Scanner un code-barres">Scanner</button>`;
    right.onclick = e => { if (e.target.closest('[data-r="scan"]')) openScanner(st); };
    body.innerHTML = `<div class="search"><div class="row"><input class="input" type="search" enterkeyhint="search" placeholder="Rechercher un aliment" value="${esc(st.q)}" id="q" autocomplete="off">
      </div><div class="chips" style="margin-top:10px">${[['tout', 'Tout'], ['mes', 'Mes aliments'], ['repas', 'Repas'], ['ligne', 'En ligne']].map(([k, l]) => `<button class="chip ${st.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}
      <button class="chip" data-quick>Ajout rapide</button><button class="chip" data-create>Créer un aliment</button></div>
      <div class="mealpick" role="group" aria-label="Repas">${MEALS.map(m => `<button class="chip ${st.meal === m.id ? 'on' : ''}" data-meal="${m.id}">${m.court}</button>`).join('')}</div></div>
      <p class="small muted pickhint">Touchez le rond pour cocher plusieurs aliments, puis « Ajouter » en bas. Touchez le nom pour régler la quantité.</p>
      <div id="res" class="list"></div><div class="selbar" id="selbar" hidden></div>`;
    const drawSel = () => {
      const b = $('#selbar', body); if (!b) return;
      const items = [...st.sel.values()];
      if (!items.length) { b.hidden = true; b.innerHTML = ''; return; }
      const t = totSel(items);
      b.hidden = false;
      b.innerHTML = `<div class="t"><b>${items.length} aliment${items.length > 1 ? 's' : ''} coché${items.length > 1 ? 's' : ''}</b><span>${f0(t.kcal)} kcal · ${f1(t.net)} g G.n.</span></div><button class="btn small ghost" data-selvoir>Quantités</button><button class="btn small primary" data-seladd>Ajouter</button>`;
    };
    st.drawSel = drawSel;
    const q = $('#q', body);
    const refresh = () => { st.q = q.value; drawResults(st, $('#res', body)); };
    q.oninput = debounce(refresh, 180);
    q.onkeydown = e => { if (e.key === 'Enter') { q.blur(); if (st.tab === 'ligne') searchOnline(st, $('#res', body)); } };
    body.onclick = e => {
      const t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; sheetStack[sheetStack.length - 1].keepScroll = false; renderSheet(); return; }
      const m = e.target.closest('[data-meal]'); if (m) { st.meal = m.dataset.meal; sheetStack[sheetStack.length - 1].title = mealName(st.meal); renderSheet(); return; }
      if (e.target.closest('[data-quick]')) return openQuickAdd(st.meal, st.date);
      if (e.target.closest('[data-create]')) return openCreateFood(null, { nom: st.q });
      const go = e.target.closest('[data-online]'); if (go) return searchOnline(st, $('#res', body));
      const pk = e.target.closest('[data-pick]');
      if (pk) {
        const f = st._map[pk.dataset.pick]; if (!f) return;
        if (st.sel.has(f.id)) st.sel.delete(f.id); else st.sel.set(f.id, { food: f, ...defautPortion(f) });
        const on = st.sel.has(f.id);
        body.querySelectorAll('.frow').forEach(r => { if (r.dataset.fid === String(f.id)) { r.classList.toggle('sel', on); r.querySelector('.pick').setAttribute('aria-pressed', on); } });
        return drawSel();
      }
      if (e.target.closest('[data-seladd]')) return addSelection(st);
      if (e.target.closest('[data-selvoir]')) return openSelection(st);
      const it = e.target.closest('[data-food]'); if (it) { const f = st._map[it.dataset.food]; if (f) openFood(f, { meal: st.meal, date: st.date, pick: st, onAdded: () => { closeAll(); } }); return; }
      const rp = e.target.closest('[data-repas]'); if (rp) { addRepas(rp.dataset.repas, st.meal, st.date); closeAll(); return; }
    };
    refresh(); drawSel();
    if (opt.scan) { opt.scan = false; setTimeout(() => openScanner(st), 50); }
  }, { recherche: true, onClose: () => { if (pickSt === st) pickSt = null; } });
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

let pickSt = null; // recherche ouverte : sélection multiple d'aliments
function foodRow(f, key, extra = '') {
  const n = f.n || {};
  const unit = (f.u && f.u[0]) ? f.u[0] : null;
  const sub = [SRC_LABEL[f.src] || '', f.marque || '', unit ? `${esc(unit.l)} = ${f0(unit.g)} g` : '100 g'].filter(Boolean).map(esc).join(' · ');
  const item = `<button class="item" data-food="${key}"><span class="t"><b>${esc(f.nom)}${f.src === 'perso' || f.src === 'ciqual' ? '<span class="verified">●</span>' : ''}</b><span>${sub}${extra}</span></span><span class="r num">${f0(n.kcal)}<small>kcal/100 g</small>${ketoBadge(n, f.fibInclus)}</span></button>`;
  if (!pickSt) return item;
  const on = pickSt.sel.has(f.id);
  return `<div class="frow${on ? ' sel' : ''}" data-fid="${esc(String(f.id))}"><button class="pick" data-pick="${key}" aria-pressed="${on}" aria-label="Sélectionner ${esc(f.nom)}"><span></span></button>${item}</div>`;
}
/* Portion proposée par défaut : la dernière consommée, sinon la portion de la fiche, sinon 100 g. */
function defautPortion(f) {
  const units = [{ l: 'g', g: 1 }, ...(f.u || [])];
  const last = S.recents.find(r => r.food.id === f.id)?.last;
  if (last && last.g > 0) { const u = units.find(x => x.l === last.unite) || units[0]; return { unite: u.l, qte: u.g === 1 ? Math.round(last.g) : (last.qte || Math.round(last.g / u.g * 100) / 100), g: last.g }; }
  if (f.u && f.u[0]) return { unite: f.u[0].l, qte: 1, g: f.u[0].g };
  return { unite: 'g', qte: 100, g: 100 };
}
function totSel(items) {
  let kcal = 0, net = 0;
  for (const it of items) { const n = scale(it.food.n || {}, it.g); kcal += n.kcal || 0; net += netC(n, it.food.fibInclus) || 0; }
  return { kcal, net };
}
function entreeJournal(food, g, qte, unite, meal, date) {
  return { id: uid(), d: date, h: nowHM(), repas: meal, nom: food.nom, marque: food.marque || '', foodRef: food.src === 'rapide' ? null : { src: food.src, id: food.id }, g, qte, unite, n: scale(food.n || {}, g), fibInclus: !!food.fibInclus };
}
function addSelection(st) {
  const items = [...st.sel.values()]; if (!items.length) return;
  for (const it of items) {
    S.journal.push(entreeJournal(it.food, it.g, it.qte, it.unite, st.meal, st.date));
    if (it.food.src !== 'rapide') pushRecent(it.food, { g: it.g, qte: it.qte, unite: it.unite });
  }
  st.sel.clear(); save(); closeAll(); render();
  toast(`${items.length} aliment${items.length > 1 ? 's ajoutés' : ' ajouté'} ${mealAu(st.meal)}`, 3000);
}
function openSelection(st) {
  openSheet('Votre sélection', (body, right) => {
    right.innerHTML = '';
    const items = [...st.sel.values()];
    if (!items.length) { body.innerHTML = '<p class="muted">Aucun aliment sélectionné.</p>'; return; }
    const unitsOf = it => [{ l: 'g', g: 1 }, ...(it.food.u || [])];
    const info = it => `${f0(it.g)} g · ${f0(scale(it.food.n || {}, it.g).kcal)} kcal · ${f1(netC(scale(it.food.n || {}, it.g), it.food.fibInclus))} g G.n.`;
    const tot = () => { const t = totSel(items); return `${f0(t.kcal)} kcal · ${f1(t.net)} g de glucides nets`; };
    body.innerHTML = `<p class="small muted">${mealName(st.meal)} du ${shortDate(st.date)} · <span id="seltot">${tot()}</span></p>
      ${items.map((it, i) => `<div class="selitem"><div class="row between"><b class="nm">${esc(it.food.nom)}</b><button class="iconbtn" data-rm="${i}" aria-label="Retirer ${esc(it.food.nom)}">✕</button></div>
        <div class="grid-f"><input class="input num" inputmode="decimal" data-q="${i}" value="${String(Math.round(it.qte * 100) / 100).replace('.', ',')}" aria-label="Quantité">
        <select class="input" data-u="${i}" aria-label="Unité">${unitsOf(it).map(u => `<option value="${esc(u.l)}" ${u.l === it.unite ? 'selected' : ''}>${u.l === 'g' ? 'grammes (g)' : esc(u.l) + ' — ' + f0(u.g) + ' g'}</option>`).join('')}</select></div>
        <div class="small muted" data-info="${i}">${info(it)}</div></div>`).join('')}
      <button class="btn primary block" data-ok style="margin-top:14px">Ajouter ${items.length} aliment${items.length > 1 ? 's' : ''} ${mealAu(st.meal)}</button>`;
    const upd = i => { const it = items[i], u = unitsOf(it).find(x => x.l === it.unite) || { g: 1 }; it.g = (num(it.qte) || 0) * u.g; $(`[data-info="${i}"]`, body).textContent = info(it); $('#seltot', body).textContent = tot(); };
    body.oninput = e => { const q = e.target.dataset.q; if (q != null) { items[+q].qte = num(e.target.value) || 0; upd(+q); } };
    body.onchange = e => {
      const k = e.target.dataset.u; if (k == null) return;
      const it = items[+k], old = it.g; it.unite = e.target.value;
      const nu = (unitsOf(it).find(x => x.l === it.unite) || { g: 1 }).g;
      it.qte = nu === 1 ? Math.round(old) : (Math.round(old / nu * 100) / 100 || 1);
      $(`[data-q="${k}"]`, body).value = String(it.qte).replace('.', ','); upd(+k);
    };
    body.onclick = e => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { st.sel.delete(items[+rm.dataset.rm].food.id); return st.sel.size ? renderSheet() : closeSheet(); }
      if (e.target.closest('[data-ok]')) { if (items.some(it => !(it.g > 0))) return toast('Indiquez une quantité pour chaque aliment.'); addSelection(st); }
    };
  });
}

async function drawResults(st, el) {
  st._map = {};
  const q = norm(st.q), toks = q.split(' ').filter(Boolean);
  const match = f => { const k = f._k || (f._k = norm(f.nom + ' ' + (f.marque || ''))); return toks.every(t => k.includes(t)); };
  const score = f => { const k = f._k; return (k.startsWith(toks[0] || '') ? 0 : 1) + k.length / 200; };
  let html = '';
  if (st.tab === 'repas') {
    html = S.repas.length ? S.repas.filter(r => !q || norm(r.nom).includes(q)).map(r => { const t = sumEntries(r.items); return `<button class="item" data-repas="${r.id}"><span class="t"><b>${esc(r.nom)}</b><span>${r.items.length} aliment${r.items.length > 1 ? 's' : ''} · G.n. ${f1(t.net)} g · L ${f0(t.f)} g · P ${f0(t.p)} g</span></span><span class="r num">${f0(t.kcal)}<small>kcal</small></span></button>`; }).join('')
      : '<p class="muted" style="padding:0 16px">Aucun repas enregistré. Dans le journal, touchez « ••• » sur un repas puis « Enregistrer comme repas ».</p>';
    el.innerHTML = html; return;
  }
  if (st.tab === 'ligne') {
    el.innerHTML = onlineHtml(st); return;
  }
  if (!toks.length) {
    const rec = S.recents.slice(0, 40);
    if (st.tab === 'mes') {
      const list = allLocalFoods().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      el.innerHTML = list.map((f, i) => { st._map['m' + i] = f; return foodRow(f, 'm' + i); }).join('');
      return;
    }
    const habit = habitudesRepas(st.meal), vus = new Set(habit.map(h => h.food.id));
    const autres = rec.filter(r => !vus.has(r.food.id)).slice(0, habit.length ? 15 : 40);
    const titre = t => `<div class="small muted" style="padding:10px 16px 6px;font-weight:700">${t}</div>`;
    el.innerHTML = (habit.length ? titre('Habituel ' + mealAu(st.meal)) + habit.map((h, i) => { st._map['h' + i] = h.food; return foodRow(h.food, 'h' + i, ` · noté ${h.n} fois`); }).join('') : '')
      + (autres.length ? titre(habit.length ? 'Autres aliments récents' : 'Récents') + autres.map((r, i) => { st._map['r' + i] = r.food; return foodRow(r.food, 'r' + i, r.last ? ` · dernière fois ${f0(r.last.g)} g` : ''); }).join('') : '')
      || (rec.length ? '' : '<p class="muted" style="padding:0 16px">Vos aliments récents apparaîtront ici. Tapez un nom pour chercher dans votre table, dans Ciqual 2025 (3 484 aliments) ou en ligne.</p>');
    return;
  }
  const local = allLocalFoods().filter(match).sort((a, b) => score(a) - score(b));
  local.forEach((f, i) => { st._map['l' + i] = f; html += foodRow(f, 'l' + i); });
  if (st.tab === 'tout') {
    el.innerHTML = html + '<p class="muted small" style="padding:6px 16px">Recherche dans Ciqual…</p>';
    const cq = await loadCiqual();
    if (st.q !== $('#q')?.value && $('#q')) return;
    const res = cq.filter(match).sort((a, b) => score(a) - score(b)).slice(0, 60);
    let h2 = '';
    if (res.length) h2 += `<div class="small muted" style="padding:10px 16px 6px;font-weight:700">Ciqual 2025 (Anses)</div>` + res.map((f, i) => { st._map['c' + i] = f; return foodRow(f, 'c' + i, ' · ' + esc(f.groupe || '')); }).join('');
    h2 += `<div style="padding:14px 16px"><button class="btn block" data-online>Chercher « ${esc(st.q)} » sur Open Food Facts et USDA</button></div>`;
    el.innerHTML = html + h2;
  } else el.innerHTML = html || '<p class="muted" style="padding:0 16px">Aucun aliment.</p>';
}

function onlineHtml(st) {
  const o = st.online;
  let h = `<div style="padding:4px 16px 10px"><button class="btn block primary" data-online ${!st.q ? 'disabled' : ''}>Chercher « ${esc(st.q || '…')} » en ligne</button>
    <p class="small muted just" style="margin:8px 0 0">Open Food Facts : produits du commerce (10 recherches/minute). USDA FoodData Central : table américaine, glucides fibres comprises — l'application en déduit les fibres. ${R().usdaKey ? '' : 'Sans clé personnelle, l\'USDA limite fortement les requêtes (Plus → Réglages).'}</p></div>`;
  if (o.busy) h += '<p class="muted" style="padding:0 16px">Recherche en cours…</p>';
  if (o.err) h += `<p class="note warn" style="margin:0 16px">${esc(o.err)}</p>`;
  const sect = (title, list, pre) => list ? `<div class="small muted" style="padding:10px 16px 6px;font-weight:700">${title} (${list.length})</div>` + list.map((f, i) => { st._map[pre + i] = f; return foodRow(f, pre + i); }).join('') : '';
  h += sect('Open Food Facts', o.off, 'o') + sect('USDA FoodData Central', o.usda, 'u');
  return h;
}

async function searchOnline(st, el) {
  if (!st.q.trim()) return;
  if (!navigator.onLine) { toast('Pas de réseau : la recherche en ligne attendra.'); return; }
  st.tab = 'ligne'; st.online = { off: null, usda: null, busy: true, err: '' };
  sheetStack[sheetStack.length - 1].keepScroll = false; renderSheet();
  const errs = [];
  const [off, usda] = await Promise.all([
    offSearch(st.q).catch(e => { errs.push('Open Food Facts : ' + e.message); return []; }),
    usdaSearch(st.q).catch(e => { errs.push('USDA : ' + e.message); return []; }),
  ]);
  st.online = { off, usda, busy: false, err: errs.join(' · ') };
  if (sheetStack.length) renderSheet();
}

/* ---------------------------------------------------------- Open Food Facts */
const OFF_FIELDS = 'code,product_name,product_name_fr,generic_name_fr,brands,nutriments,serving_size,serving_quantity,quantity';
function offToFood(p) {
  const n = p.nutriments || {};
  const g = k => (n[k + '_100g'] != null ? +n[k + '_100g'] : undefined);
  const kcal = g('energy-kcal') ?? (g('energy') != null ? g('energy') / 4.184 : undefined);
  const food = {
    src: 'off', id: 'off-' + p.code, code: p.code,
    nom: (p.product_name_fr || p.product_name || p.generic_name_fr || 'Produit ' + p.code).trim(),
    marque: (p.brands || '').split(',')[0].trim(),
    n: {}, u: [], fibInclus: false,
  };
  const set = (k, v, f = 1) => { if (v != null && !isNaN(v)) food.n[k] = Math.round(v * f * 1000) / 1000; };
  set('kcal', kcal); set('p', g('proteins')); set('c', g('carbohydrates')); set('f', g('fat'));
  set('fib', g('fiber')); set('sug', g('sugars')); set('pol', g('polyols'));
  set('na', g('sodium'), 1000); set('k', g('potassium'), 1000); set('mg', g('magnesium'), 1000); set('se', g('selenium'), 1e6);
  // Open Food Facts exprime les micronutriments en g pour 100 g
  for (const [k, off, f] of [['ca', 'calcium', 1000], ['fe', 'iron', 1000], ['zn', 'zinc', 1000], ['cu', 'copper', 1000], ['i', 'iodine', 1e6],
    ['va', 'vitamin-a', 1e6], ['vd', 'vitamin-d', 1e6], ['ve', 'vitamin-e', 1000], ['vc', 'vitamin-c', 1000], ['b1', 'vitamin-b1', 1000],
    ['b2', 'vitamin-b2', 1000], ['b6', 'vitamin-b6', 1000], ['b9', 'vitamin-b9', 1e6], ['b12', 'vitamin-b12', 1e6]]) set(k, g(off), f);
  if (p.serving_quantity && +p.serving_quantity > 0) food.u.push({ l: p.serving_size ? 'portion (' + p.serving_size + ')' : 'portion', g: +p.serving_quantity });
  const qm = String(p.quantity || '').match(/([\d.,]+)\s*(g|ml)\b/i);
  if (qm) food.u.push({ l: 'paquet entier (' + p.quantity + ')', g: num(qm[1]) });
  return food;
}
async function offProduct(code) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}&lc=fr`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('service indisponible (' + r.status + ')');
  const j = await r.json();
  if (j.status !== 1 || !j.product) return null;
  return offToFood({ ...j.product, code: j.product.code || code });
}
async function offSearch(q) {
  const u = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=24&fields=${OFF_FIELDS}&lc=fr&cc=fr`;
  const r = await fetch(u);
  if (r.status === 429) throw new Error('trop de recherches, patientez une minute');
  if (!r.ok) throw new Error('service indisponible (' + r.status + ')');
  const j = await r.json();
  return (j.products || []).filter(p => p.nutriments && (p.nutriments['energy-kcal_100g'] != null || p.nutriments.energy_100g != null)).map(offToFood);
}

/* ---------------------------------------------------------- USDA FoodData Central */
async function usdaSearch(q) {
  const key = R().usdaKey || 'DEMO_KEY';
  const u = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&dataType=Foundation,SR%20Legacy&pageSize=20`;
  const r = await fetch(u);
  if (r.status === 429) throw new Error('quota de requêtes atteint (clé ' + (R().usdaKey ? 'personnelle' : 'de démonstration') + ')');
  if (r.status === 403) throw new Error('clé API refusée');
  if (!r.ok) throw new Error('service indisponible (' + r.status + ')');
  const j = await r.json();
  const NUM = { '208': 'kcal', '957': 'kcal2', '958': 'kcal3', '203': 'p', '204': 'f', '205': 'c', '291': 'fib', '269': 'sug', '307': 'na', '306': 'k', '304': 'mg', '317': 'se', '319': 'ret',
    '301': 'ca', '303': 'fe', '309': 'zn', '312': 'cu', '320': 'va', '328': 'vd', '323': 've', '401': 'vc', '404': 'b1', '405': 'b2', '415': 'b6', '435': 'b9', '418': 'b12', '629': 'epa', '621': 'dha' };
  return (j.foods || []).map(f => {
    const n = {};
    for (const x of f.foodNutrients || []) { const k = NUM[x.nutrientNumber]; if (k && x.value != null) n[k] = x.value; }
    if (n.kcal == null) n.kcal = n.kcal3 ?? n.kcal2; delete n.kcal2; delete n.kcal3;
    if (n.epa != null || n.dha != null) n.o3 = Math.round(((n.epa || 0) + (n.dha || 0)) * 1000); delete n.epa; delete n.dha;
    return { src: 'usda', id: 'usda-' + f.fdcId, nom: f.description, marque: f.dataType, n, u: [], fibInclus: true };
  }).filter(f => f.n.kcal != null);
}

/* ---------------------------------------------------------- scanner de code-barres */
let scanState = null;
function stopScan() {
  if (!scanState) return;
  scanState.stop = true;
  if (scanState.stream) scanState.stream.getTracks().forEach(t => t.stop());
  scanState = null;
}
function openScanner(st) {
  openSheet('Scanner un code-barres', body => {
    body.innerHTML = `<div class="scan-box"><video playsinline muted autoplay></video><div class="frame"></div><div class="laser"></div></div>
      <p class="small muted" id="scanMsg" style="text-align:center">Placez le code-barres dans le cadre, à 15-20 cm.</p>
      <div class="row"><input class="input" inputmode="numeric" pattern="[0-9]*" placeholder="Ou tapez les chiffres du code" id="manualCode"><button class="btn primary" id="manualGo">OK</button></div>`;
    $('#manualGo', body).onclick = () => { const c = $('#manualCode', body).value.replace(/\D/g, ''); if (c.length >= 8) { stopScan(); handleCode(c, st); } };
    startScan($('video', body), code => handleCode(code, st));
  }, { onClose: stopScan });
}
async function startScan(video, onCode) {
  stopScan();
  const state = scanState = { stop: false };
  const msg = t => { const m = $('#scanMsg'); if (m) m.textContent = t; };
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    msg("Caméra inaccessible : autorisez-la dans Réglages → Safari → Caméra, ou tapez le code."); return;
  }
  if (state.stop) { state.stream.getTracks().forEach(t => t.stop()); return; }
  video.srcObject = state.stream; await video.play().catch(() => {});
  let detector = null;
  if ('BarcodeDetector' in window) { try { detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }); } catch (e) { detector = null; } }
  let reader = null, hints = null;
  if (!detector) {
    await loadScript('vendor/zxing.min.js');
    const Z = window.ZXing;
    hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    reader = new Z.MultiFormatReader(); reader.setHints(hints);
  }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const seen = {};
  const tick = async () => {
    if (state.stop) return;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        let code = null;
        if (detector) { const r = await detector.detect(video); if (r[0]) code = r[0].rawValue; }
        else {
          const vw = video.videoWidth, vh = video.videoHeight;
          const cw = Math.min(vw, 960), ch = Math.round(cw * 0.45), sx = (vw - cw) / 2, sy = (vh - ch) / 2;
          canvas.width = cw; canvas.height = ch;
          ctx.drawImage(video, sx, sy, cw, ch, 0, 0, cw, ch);
          const img = ctx.getImageData(0, 0, cw, ch).data, lum = new Uint8ClampedArray(cw * ch);
          for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (img[j] * 299 + img[j + 1] * 587 + img[j + 2] * 114) / 1000;
          const Z = window.ZXing;
          const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(lum, cw, ch)));
          try { code = reader.decodeWithState(bmp).getText(); } catch (e) { code = null; } finally { reader.reset(); }
        }
        if (code && /^\d{8,14}$/.test(code)) {
          seen[code] = (seen[code] || 0) + 1;
          if (seen[code] >= 2 || detector) { stopScan(); onCode(code); return; }
        }
      } catch (e) { /* image suivante */ }
    }
    setTimeout(tick, detector ? 120 : 60);
  };
  tick();
}
function loadScript(src) {
  return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
async function handleCode(code, st) {
  closeSheet(); // ferme le scanner
  const mine = S.mesAliments.find(f => f.code === code);
  if (mine) return openFood(mine, { meal: st.meal, date: st.date, pick: st.sel ? st : null, onAdded: closeAll });
  toast('Code ' + code + ' : recherche…', 1500);
  try {
    const f = await offProduct(code);
    if (f) return openFood(f, { meal: st.meal, date: st.date, pick: st.sel ? st : null, onAdded: closeAll });
    openCreateFood(null, { code, nom: '' }, 'Produit inconnu d\'Open Food Facts : créez-le à partir de l\'étiquette.');
  } catch (e) {
    toast('Recherche impossible (' + e.message + '). Créez le produit à partir de l\'étiquette.', 3500);
    openCreateFood(null, { code });
  }
}

/* ---------------------------------------------------------- fiche aliment / saisie */
function openFood(food, ctx) {
  const units = [{ l: 'g', g: 1 }, ...(food.u || [])];
  const last = S.recents.find(r => r.food.id === food.id)?.last;
  const st = {
    meal: ctx.meal || defaultMeal(), date: ctx.date || iso(),
    unit: ctx.entry ? Math.max(0, units.findIndex(u => u.l === ctx.entry.unite)) : (last ? Math.max(0, units.findIndex(u => u.l === last.unite)) : (units.length > 1 ? 1 : 0)),
    qty: ctx.entry ? (ctx.entry.unite === 'g' || !ctx.entry.unite ? ctx.entry.g : ctx.entry.qte) : (last ? last.qte : (units.length > 1 ? 1 : 100)),
  };
  if (ctx.entry && units[st.unit].l !== ctx.entry.unite) { st.unit = 0; st.qty = ctx.entry.g; }
  openSheet(ctx.entry ? 'Modifier' : 'Ajouter un aliment', (body, right) => {
    right.innerHTML = ctx.entry ? '' : `<button class="btn-text" data-save>Ajouter</button>`;
    const draw = () => {
      const u = units[st.unit], g = (num(st.qty) || 0) * u.g, n = scale(food.n || {}, g);
      const net = netC(n, food.fibInclus), kc = Math.max(1, n.p * 4 + net * 4 + n.f * 9 || 1);
      const C = 2 * Math.PI * 44;
      const segs = [[net * 4 / kc, 'var(--c-gluc)'], [(n.f || 0) * 9 / kc, 'var(--c-lip)'], [(n.p || 0) * 4 / kc, 'var(--c-prot)']];
      let off = 0;
      const arcs = segs.map(([s, c]) => { const a = `<circle cx="55" cy="55" r="44" fill="none" stroke="${c}" stroke-width="12" stroke-dasharray="${C * s} ${C}" stroke-dashoffset="${-off * C}"/>`; off += s; return a; }).join('');
      const G = dayGoal(st.date);
      $('#fsum', body).innerHTML = `<div class="donut"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="44" fill="none" stroke="var(--card2)" stroke-width="12"/>${arcs}</svg><div class="c"><div><b class="num">${f0(n.kcal)}</b><span class="small muted">kcal</span></div></div></div>
        <div class="mtable"><div><span class="p" style="color:var(--c-gluc)">${f0(segs[0][0] * 100)} %</span><b class="num">${f1(net)} g</b><small>Gluc. nets</small></div>
        <div><span class="p" style="color:var(--c-lip)">${f0(segs[1][0] * 100)} %</span><b class="num">${f1(n.f)} g</b><small>Lipides</small></div>
        <div><span class="p" style="color:var(--c-prot)">${f0(segs[2][0] * 100)} %</span><b class="num">${f1(n.p)} g</b><small>Protéines</small></div></div>`;
      $('#fkpi', body).innerHTML = `${f0(g)} g · ${f0(net / Math.max(1, G.g.c) * 100)} % de votre plafond de glucides nets (${f0(G.g.c)} g)`;
      $('#fnut', body).innerHTML = nutTable(n, food.fibInclus);
    };
    body.innerHTML = `<h3 style="margin-bottom:2px">${esc(food.nom)}</h3><div class="small muted">${esc([SRC_LABEL[food.src], food.marque, food.code ? 'code ' + food.code : ''].filter(Boolean).join(' · '))}</div>
      <div class="food-sum" id="fsum"></div><p class="small muted" id="fkpi" style="margin-top:-6px"></p>
      <div class="grid-f"><label class="field"><span>Quantité</span><input class="input num" inputmode="decimal" id="fq" value="${esc(String(st.qty).replace('.', ','))}"></label>
      <label class="field"><span>Unité</span><select class="input" id="fu">${units.map((u, i) => `<option value="${i}" ${i === st.unit ? 'selected' : ''}>${u.l === 'g' ? 'grammes (g)' : esc(u.l) + ' — ' + f0(u.g) + ' g'}</option>`).join('')}</select></label></div>
      <div class="grid-f"><label class="field"><span>Repas</span><select class="input" id="fm">${MEALS.map(m => `<option value="${m.id}" ${m.id === st.meal ? 'selected' : ''}>${m.nom}</option>`).join('')}</select></label>
      <label class="field"><span>Date</span><input class="input" type="date" id="fd" value="${st.date}"></label></div>
      <div class="chips" style="margin-bottom:12px">${[0.5, 1, 1.5, 2].map(x => `<button class="chip" data-mul="${x}">× ${f1(x)}</button>`).join('')}${units.length > 1 ? '' : [50, 100, 150, 200].map(x => `<button class="chip" data-g="${x}">${x} g</button>`).join('')}</div>
      ${ctx.entry ? '<p class="small muted autosave">Les modifications sont enregistrées automatiquement.</p>' : '<button class="btn primary block" data-save>Ajouter au journal</button>'}
      ${ctx.pick && !ctx.entry ? `<button class="btn ghost block" style="margin-top:10px" data-pickadd>${ctx.pick.sel.has(food.id) ? 'Mettre à jour dans la sélection' : 'Cocher et choisir d\'autres aliments'}</button>` : ''}
      ${ctx.entry ? '<button class="btn danger block" style="margin-top:10px" data-del>Supprimer du journal</button>' : ''}
      ${!ctx.entry && (food.src === 'off' || food.src === 'usda' || food.src === 'ciqual') ? '<button class="btn ghost block" style="margin-top:10px" data-keep>Ajouter à mes aliments</button>' : ''}
      ${food.src === 'moi' ? '<button class="btn ghost block" style="margin-top:10px" data-modif>Modifier la fiche de l\'aliment</button>' : ''}
      <h3 style="margin:18px 0 6px">Valeurs nutritionnelles de la portion</h3><div id="fnut"></div>
      <p class="small muted just">${food.fibInclus ? 'Source américaine : les glucides affichés incluent les fibres ; les glucides nets les déduisent.' : 'Source européenne : les glucides déclarés n\'incluent pas les fibres, ils sont donc déjà « nets »' + (R().deduirePolyols ? ' (polyols déduits, réglage actif).' : '.')} ${food.src === 'ciqual' ? 'Ciqual 2025, Anses, code ' + food.code + '.' : ''}</p>`;
    draw();
    const q = $('#fq', body), u = $('#fu', body);
    /* entrée existante : chaque modification est enregistrée tout de suite, sans bouton */
    const auto = debounce(() => {
      if (!ctx.entry) return;
      const unit = units[st.unit], qte = num(st.qty); if (!(qte > 0)) return;
      const i = S.journal.findIndex(x => x.id === ctx.entry.id); if (i < 0) return;
      const g = qte * unit.g;
      S.journal[i] = { ...S.journal[i], d: st.date, repas: st.meal, g, qte, unite: unit.l, n: scale(food.n || {}, g), t: Date.now() };
      ctx.entry = S.journal[i];
      if (food.src !== 'rapide') pushRecent(food, { g, qte, unite: unit.l });
      save(); render();
    }, 300);
    q.oninput = () => { st.qty = q.value; draw(); auto(); };
    u.onchange = () => { const old = units[st.unit].g * (num(st.qty) || 0); st.unit = +u.value; const nu = units[st.unit].g; st.qty = nu === 1 ? Math.round(old) : Math.round(old / nu * 100) / 100 || 1; q.value = String(st.qty).replace('.', ','); draw(); auto(); };
    $('#fm', body).onchange = e => { st.meal = e.target.value; auto(); };
    $('#fd', body).onchange = e => { st.date = e.target.value || st.date; auto(); };
    const doSave = () => {
      const unit = units[st.unit], qte = num(st.qty);
      if (!(qte > 0)) return toast('Indiquez une quantité.');
      const g = qte * unit.g;
      const entry = { id: ctx.entry ? ctx.entry.id : uid(), d: st.date, h: ctx.entry?.h || nowHM(), repas: st.meal, nom: food.nom, marque: food.marque || '', foodRef: food.src === 'rapide' ? null : { src: food.src, id: food.id }, g, qte, unite: unit.l, n: scale(food.n || {}, g), fibInclus: !!food.fibInclus };
      if (ctx.entry) { const i = S.journal.findIndex(x => x.id === ctx.entry.id); S.journal[i] = entry; }
      else S.journal.push(entry);
      if (food.src !== 'rapide') pushRecent(food, { g, qte, unite: unit.l });
      save(); render();
      toast(ctx.entry ? 'Modifié' : `${food.nom.slice(0, 40)} ajouté ${mealAu(st.meal)}`);
      if (ctx.onAdded) ctx.onAdded(); else closeSheet();
    };
    right.onclick = e => { if (e.target.closest('[data-save]')) doSave(); };
    body.onclick = e => {
      if (e.target.closest('[data-save]')) return doSave();
      if (e.target.closest('[data-pickadd]')) {
        const unit = units[st.unit], qte = num(st.qty);
        if (!(qte > 0)) return toast('Indiquez une quantité.');
        ctx.pick.sel.set(food.id, { food, qte, unite: unit.l, g: qte * unit.g });
        closeSheet(); return toast(`Coché : ${ctx.pick.sel.size} aliment${ctx.pick.sel.size > 1 ? 's' : ''} dans la sélection`);
      }
      const m = e.target.closest('[data-mul]'); if (m) { st.qty = Math.round((num(st.qty) || 1) * +m.dataset.mul * 100) / 100; q.value = String(st.qty).replace('.', ','); draw(); return auto(); }
      const gg = e.target.closest('[data-g]'); if (gg) { st.unit = 0; u.value = 0; st.qty = +gg.dataset.g; q.value = st.qty; draw(); return auto(); }
      if (e.target.closest('[data-del]')) { const id = ctx.entry.id; ctx.entry = null; closeSheet(); return supprimerAvecAnnulation('journal', id, food.nom); }
      if (e.target.closest('[data-keep]')) { keepFood(food); return toast('Ajouté à « Mes aliments »'); }
      if (e.target.closest('[data-modif]')) return openCreateFood(food);
    };
  });
}
function nutTable(n, fibInclus) {
  const r = R();
  const rows = [
    ['Énergie', f0(n.kcal) + ' kcal', 'hl'],
    ['Glucides nets', f1(netC(n, fibInclus)) + ' g', 'hl'],
    ['Glucides totaux (fibres comprises)', f1(totalC(n, fibInclus)) + ' g', 'sub'],
    ['Fibres', n.fib != null ? f1(n.fib) + ' g' : '—', 'sub'],
    ['Sucres', n.sug != null ? f1(n.sug) + ' g' : '—', 'sub'],
    ['Polyols', n.pol != null ? f1(n.pol) + ' g' : '—', 'sub'],
    ['Lipides', f1(n.f) + ' g', ''],
    ['Protéines', f1(n.p) + ' g', ''],
    ['Sodium', n.na != null ? f0(n.na) + ' mg' : '—', ''],
    ['Potassium', n.k != null ? f0(n.k) + ' mg' : '—', ''],
    ['Magnésium', n.mg != null ? f0(n.mg) + ' mg' : '—', ''],
    ['Sélénium', n.se != null ? f1(n.se) + ' µg' : '—', ''],
    ['Rétinol', n.ret != null ? f0(n.ret) + ' µg' : '—', ''],
    ['Vitamines et minéraux', '', 'hl'],
    ...MICROS.filter(m => !['na', 'k', 'mg', 'se', 'ret', 'fib'].includes(m.k)).map(m => [m.l, n[m.k] != null ? fmtN(n[m.k], m.u) + ' ' + m.u : '—', '']),
  ];
  return `<table class="nut">${rows.map(([a, b, c]) => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
}
function pushRecent(food, last) {
  const slim = { src: food.src, id: food.id, nom: food.nom, marque: food.marque, code: food.code, n: food.n, u: food.u, fibInclus: food.fibInclus };
  S.recents = [{ food: slim, last }, ...S.recents.filter(r => r.food.id !== food.id)].slice(0, 80);
}
function keepFood(food) {
  if (S.mesAliments.some(f => f.id === food.id)) return;
  S.mesAliments.push({ ...food, _k: undefined, t: 0, src: 'moi', origine: food.src });
  save();
}
function openEntry(e) {
  if (!e) return;
  const per100 = e.g > 0 ? scale(e.n, 100 * 100 / e.g / 100 * 1) : null;
  let food = findFood(e.foodRef);
  if (!food && per100) {
    const n = {}; for (const k in e.n) n[k] = e.n[k] * 100 / e.g;
    food = { src: e.foodRef?.src || 'moi', id: e.foodRef?.id || 'entry-' + e.id, nom: e.nom, marque: e.marque, n, u: [], fibInclus: e.fibInclus };
  }
  if (!food) return openQuickAdd(e.repas, e.d, e);
  openFood(food, { entry: e, meal: e.repas, date: e.d });
}

/* ---------------------------------------------------------- ajout rapide */
function openQuickAdd(meal, date, entry) {
  openSheet('Ajout rapide', body => {
    const n = entry?.n || {};
    body.innerHTML = `<label class="field"><span>Description</span><input class="input" id="qn" value="${esc(entry?.nom || 'Ajout rapide')}"></label>
      <div class="grid-f"><label class="field"><span>Calories (kcal)</span><input class="input" inputmode="decimal" id="qk" value="${n.kcal ?? ''}"></label>
      <label class="field"><span>Glucides nets (g)</span><input class="input" inputmode="decimal" id="qc" value="${n.c ?? ''}"></label>
      <label class="field"><span>Lipides (g)</span><input class="input" inputmode="decimal" id="qf" value="${n.f ?? ''}"></label>
      <label class="field"><span>Protéines (g)</span><input class="input" inputmode="decimal" id="qp" value="${n.p ?? ''}"></label></div>
      <p class="small muted" id="qcalc"></p>
      <label class="field"><span>Repas</span><select class="input" id="qm">${MEALS.map(m => `<option value="${m.id}" ${m.id === (entry?.repas || meal) ? 'selected' : ''}>${m.nom}</option>`).join('')}</select></label>
      <button class="btn primary block" id="qs">${entry ? 'Enregistrer' : 'Ajouter'}</button>
      ${entry ? '<button class="btn danger block" style="margin-top:10px" id="qdel">Supprimer</button>' : ''}`;
    const calc = () => { const c = num($('#qc').value) || 0, f = num($('#qf').value) || 0, p = num($('#qp').value) || 0; $('#qcalc').textContent = (c || f || p) ? `Les macros correspondent à ${f0(4 * c + 9 * f + 4 * p)} kcal.` : ''; };
    ['#qc', '#qf', '#qp'].forEach(s => ($(s).oninput = calc)); calc();
    $('#qs').onclick = () => {
      const c = num($('#qc').value) || 0, f = num($('#qf').value) || 0, p = num($('#qp').value) || 0;
      let kcal = num($('#qk').value); if (!(kcal >= 0)) kcal = 4 * c + 9 * f + 4 * p;
      if (!kcal) return toast('Indiquez au moins les calories.');
      const e = { id: entry?.id || uid(), d: entry?.d || date, h: entry?.h || nowHM(), repas: $('#qm').value, nom: $('#qn').value || 'Ajout rapide', foodRef: null, g: 0, qte: 1, unite: 'portion', n: { kcal, c, f, p }, fibInclus: false };
      if (entry) S.journal[S.journal.findIndex(x => x.id === entry.id)] = e; else S.journal.push(e);
      save(); render(); toast('Enregistré'); closeAll();
    };
    if (entry) $('#qdel').onclick = () => { del('journal', x => x.id === entry.id); save(); render(); closeAll(); };
  });
}

/* ---------------------------------------------------------- créer / modifier un aliment */
function openCreateFood(food, preset = {}, notice = '') {
  const f = food || { src: 'moi', id: 'moi-' + uid(), nom: preset.nom || '', marque: '', code: preset.code || '', n: {}, u: [], fibInclus: false };
  openSheet(food ? 'Modifier l\'aliment' : 'Créer un aliment', body => {
    const n = f.n || {};
    const inp = (id, l, v) => `<label class="field"><span>${l}</span><input class="input" inputmode="decimal" id="${id}" value="${v ?? ''}"></label>`;
    body.innerHTML = `${notice ? `<p class="note">${esc(notice)}</p>` : ''}
      <label class="field"><span>Nom</span><input class="input" id="cn" value="${esc(f.nom)}"></label>
      <div class="grid-f"><label class="field"><span>Marque</span><input class="input" id="cm" value="${esc(f.marque || '')}"></label>
      <label class="field"><span>Code-barres</span><input class="input" inputmode="numeric" id="cb" value="${esc(f.code || '')}"></label></div>
      <p class="small muted">Valeurs <b>pour 100 g</b> (ou 100 ml), comme sur l'étiquette.</p>
      <div class="grid-f">${inp('ck', 'Énergie (kcal)', n.kcal)}${inp('cc', 'Glucides (g)', n.c)}${inp('cfi', 'dont fibres (g)', n.fib)}${inp('cpo', 'dont polyols (g)', n.pol)}${inp('cs', 'dont sucres (g)', n.sug)}${inp('cf', 'Lipides (g)', n.f)}${inp('cp', 'Protéines (g)', n.p)}${inp('cna', 'Sel (g)', n.na != null ? Math.round(n.na * 2.5) / 1000 : '')}</div>
      <label class="field row" style="gap:10px"><input type="checkbox" id="cus" ${f.fibInclus ? 'checked' : ''}><span style="margin:0">Étiquette américaine : les glucides incluent les fibres</span></label>
      <div class="grid-f"><label class="field"><span>Portion (libellé)</span><input class="input" id="ul" value="${esc(f.u?.[0]?.l || '')}" placeholder="ex. 1 pot"></label>${inp('ug', 'Poids de la portion (g)', f.u?.[0]?.g)}</div>
      <button class="btn primary block" id="csave">Enregistrer</button>
      ${food ? '<button class="btn danger block" style="margin-top:10px" id="cdel">Supprimer cet aliment</button>' : ''}`;
    $('#csave').onclick = () => {
      const v = id => { const x = num($('#' + id).value); return isNaN(x) ? undefined : x; };
      const nn = { kcal: v('ck'), c: v('cc'), fib: v('cfi'), pol: v('cpo'), sug: v('cs'), f: v('cf'), p: v('cp') };
      const sel = v('cna'); if (sel != null) nn.na = sel * 1000 / 2.5;
      for (const k in nn) if (nn[k] === undefined) delete nn[k];
      if (!$('#cn').value.trim()) return toast('Donnez un nom.');
      if (nn.kcal == null) nn.kcal = 4 * (nn.c || 0) + 9 * (nn.f || 0) + 4 * (nn.p || 0);
      const out = { ...f, t: 0, src: 'moi', nom: $('#cn').value.trim(), marque: $('#cm').value.trim(), code: $('#cb').value.replace(/\D/g, ''), n: nn, fibInclus: $('#cus').checked, u: [] };
      const ug = v('ug'); if (ug > 0) out.u = [{ l: $('#ul').value.trim() || 'portion', g: ug }];
      delete out._k;
      const i = S.mesAliments.findIndex(x => x.id === out.id);
      if (i >= 0) S.mesAliments[i] = out; else S.mesAliments.push(out);
      save(); toast('Aliment enregistré'); closeSheet();
      if (!food && sheetStack.length) { const top = sheetStack[sheetStack.length - 1]; if (top.opts && top.opts.recherche) openFood(out, { meal: defaultMeal(), date: current.view === 'journal' ? current.date : iso(), onAdded: closeAll }); }
    };
    if (food) $('#cdel').onclick = () => { del('mesAliments', x => x.id === f.id); save(); closeSheet(); rerender(); };
  });
}

/* ---------------------------------------------------------- menus de repas */
function openMealMenu(meal, date) {
  const items = S.journal.filter(e => e.d === date && e.repas === meal);
  openSheet(mealName(meal), body => {
    body.innerHTML = `<div class="card meal menu-list" style="box-shadow:none">
      <button class="item" data-m="add"><span class="t"><b>Ajouter un aliment</b></span></button>
      <button class="item" data-m="quick"><span class="t"><b>Ajout rapide de calories</b></span></button>
      <button class="item" data-m="hier"><span class="t"><b>Copier le ${mealName(meal).toLowerCase()} d'hier</b></span></button>
      ${items.length ? `<button class="item" data-m="demain"><span class="t"><b>Copier vers demain</b></span></button>
      <button class="item" data-m="save"><span class="t"><b>Enregistrer comme repas</b><span>Pour le rajouter d'un geste</span></span></button>
      <button class="item" data-m="clear"><span class="t"><b style="color:var(--alert)">Vider ce repas</b></span></button>` : ''}</div>`;
    body.onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const k = b.dataset.m;
      if (k === 'add') { closeAll(); return openSearch(meal, date); }
      if (k === 'quick') { closeAll(); return openQuickAdd(meal, date); }
      if (k === 'hier') { const n = copyEntries(addDays(date, -1), date, meal); closeAll(); render(); return toast(n ? `${n} aliment(s) copiés` : 'Rien à copier hier'); }
      if (k === 'demain') { const n = copyEntries(date, addDays(date, 1), meal); closeAll(); return toast(`${n} aliment(s) copiés vers demain`); }
      if (k === 'save') {
        const nom = prompt('Nom du repas', mealName(meal) + ' du ' + shortDate(date)); if (!nom) return;
        S.repas.push({ id: uid(), nom, items: items.map(x => ({ ...x, id: undefined, d: undefined, t: undefined })) }); save(); closeAll(); return toast('Repas enregistré');
      }
      if (k === 'clear') { if (!confirm('Supprimer les ' + items.length + ' aliments de ce repas ?')) return; del('journal', x => x.d === date && x.repas === meal); save(); closeAll(); render(); }
    };
  });
}
function copyEntries(from, to, meal) {
  const src = S.journal.filter(e => e.d === from && (!meal || e.repas === meal));
  for (const e of src) S.journal.push({ ...e, id: uid(), d: to, t: 0 });
  save(); return src.length;
}
function addRepas(id, meal, date) {
  const r = S.repas.find(x => x.id === id); if (!r) return;
  for (const it of r.items) S.journal.push({ ...it, id: uid(), d: date, repas: meal, h: nowHM(), t: 0 });
  save(); render(); toast(`« ${r.nom} » ajouté`);
}
function openCopyDay(date) {
  openSheet('Copier depuis une autre date', body => {
    const days = [...new Set(S.journal.map(e => e.d))].filter(d => d !== date).sort().reverse().slice(0, 30);
    body.innerHTML = `<p class="small muted">Tous les aliments de la date choisie seront ajoutés au ${dayLabel(date).toLowerCase()}.</p>
      <div class="card meal">${days.map(d => { const t = sumEntries(entriesOf(d)); return `<button class="item" data-d="${d}"><span class="t"><b>${dayLabel(d)}</b><span>${entriesOf(d).length} aliments · G.n. ${f1(t.net)} g</span></span><span class="r num">${f0(t.kcal)}<small>kcal</small></span></button>`; }).join('') || '<p class="muted" style="padding:14px">Aucune autre journée.</p>'}</div>`;
    body.onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; const n = copyEntries(b.dataset.d, date); closeAll(); render(); toast(`${n} aliments copiés`); };
  });
}
function openFinJour(date) {
  const t = sumEntries(entriesOf(date)), p = plan(), G = dayGoal(date);
  const depense = p.maintenance + G.exAj;
  const proj = poidsActuel() - 35 * (depense - t.kcal) / KCAL_PAR_KG;
  openSheet('Journée terminée', body => {
    body.innerHTML = `<div style="text-align:center;padding:10px 0 4px"><div class="small muted">Si chaque jour ressemblait à celui-ci, vous pèseriez environ</div>
      <div style="font-size:2.6rem;font-weight:800" class="num">${f1(proj)} kg</div><div class="muted">dans 5 semaines</div></div>
      <div class="kpis" style="margin:14px 0"><div><b>${f0(t.kcal)}</b><small>kcal mangées</small></div><div><b>${f0(depense)}</b><small>kcal dépensées (estim.)</small></div><div><b>${f1(t.net)}</b><small>g de glucides nets</small></div></div>
      ${t.net > G.g.c ? `<p class="note warn">Glucides nets au-dessus du plafond de ${f0(G.g.c)} g.</p>` : `<p class="note ok">Glucides nets sous le plafond de ${f0(G.g.c)} g.</p>`}
      ${t.kcal < p.base * 0.75 && t.kcal > 0 ? `<p class="note warn just">Apport très inférieur à votre objectif : un déficit trop creusé se paie en masse musculaire et en récupération.</p>` : ''}
      <p class="small muted just">Projection : dépense estimée (${f0(p.maintenance)} kcal hors sport + séances retenues) − apport, sur 35 jours, à 7 700 kcal par kg. Une approximation : l'eau et le glycogène font varier la balance d'un jour à l'autre.</p>`;
  });
}
/* ---------------------------------------------------------- exercice */
function openExercice(ex, date = iso()) {
  const presets = [...(S.seancesPerso.length ? S.seancesPerso : SEANCES_DEFAUT).filter(s => s.kcal > 0)];
  const st = { mode: ex ? 'manuel' : 'kb', met: 0, min: ex?.min || 30 };
  openSheet(ex ? 'Modifier la séance' : 'Ajouter une séance', body => {
    const w = poidsActuel();
    body.innerHTML = `<div class="seg" style="margin-bottom:14px">${[['kb', 'Kettlebell & renfo'], ['seance', 'Mes séances'], ['manuel', 'Garmin / manuel']].map(([k, l]) => `<button class="${st.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
      <div id="exbody"></div>`;
    const eb = $('#exbody', body);
    const draw = () => {
      if (st.mode === 'kb') {
        eb.innerHTML = `<div class="card meal" style="box-shadow:none">${MET_PRESETS.map((p, i) => `<button class="item" data-met="${i}"><span class="t"><b>${esc(p.nom)}</b><span>MET ${f1(p.met)} · Compendium 2024, code ${p.code}</span></span><span class="r num">${f0((p.met - 1) * w * st.min / 60)}<small>kcal / ${st.min} min</small></span></button>`).join('')}</div>
          <label class="field"><span>Durée (minutes)</span><input class="input" inputmode="numeric" id="exmin" value="${st.min}"></label>
          <p class="small muted just">Calcul : (MET − 1) × ${f1(w)} kg × durée. Le « − 1 » retire la dépense de repos, déjà comptée dans votre objectif. Si votre montre Garmin a enregistré la séance, préférez ses calories actives (onglet Garmin / manuel).</p>`;
        $('#exmin', eb).oninput = e => { st.min = num(e.target.value) || 0; const s = $('#exmin', eb).selectionStart; draw(); const i = $('#exmin', eb); i.focus(); i.setSelectionRange(s, s); };
      } else if (st.mode === 'seance') {
        eb.innerHTML = `<div class="card meal" style="box-shadow:none">${presets.map((p, i) => `<button class="item" data-pre="${i}"><span class="t"><b>${esc(p.nom)}</b><span>coût estimé de votre table</span></span><span class="r num">${f0(p.kcal)}<small>kcal</small></span></button>`).join('')}</div>`;
      } else {
        eb.innerHTML = `<label class="field"><span>Activité</span><input class="input" id="exn" value="${esc(ex?.nom || 'Course à pied')}"></label>
          <div class="grid-f"><label class="field"><span>Calories actives (kcal)</span><input class="input" inputmode="numeric" id="exk" value="${ex?.kcal ?? ''}"></label>
          <label class="field"><span>Durée (min)</span><input class="input" inputmode="numeric" id="exm" value="${ex?.min ?? ''}"></label></div>
          <label class="field"><span>Date</span><input class="input" type="date" id="exd" value="${ex?.d || date}"></label>
          <button class="btn primary block" id="exs">Enregistrer</button>
          ${ex ? '<button class="btn danger block" style="margin-top:10px" id="exdel">Supprimer</button>' : ''}
          <p class="small muted just">Dans Garmin Connect, ouvrez l'activité : la valeur « Calories actives » (hors métabolisme de repos) est celle à reporter.</p>`;
        $('#exs', eb).onclick = () => {
          const kcal = num($('#exk').value); if (!(kcal >= 0)) return toast('Indiquez les calories.');
          saveEx({ id: ex?.id || uid(), d: $('#exd').value || date, nom: $('#exn').value || 'Activité', kcal: Math.round(kcal), min: num($('#exm').value) || null, src: 'Garmin / manuel' });
        };
        if (ex) $('#exdel', eb).onclick = () => { del('exercices', x => x.id === ex.id); save(); render(); closeAll(); };
      }
    };
    const saveEx = x => { const i = S.exercices.findIndex(y => y.id === x.id); if (i >= 0) S.exercices[i] = x; else S.exercices.push(x); save(); render(); toast(`${x.nom} : ${f0(x.kcal)} kcal`); closeAll(); };
    body.onclick = e => {
      const m = e.target.closest('[data-mode]'); if (m) { st.mode = m.dataset.mode; $$('[data-mode]', body).forEach(b => b.classList.toggle('on', b === m)); return draw(); }
      const mt = e.target.closest('[data-met]'); if (mt) { const p = MET_PRESETS[+mt.dataset.met]; return saveEx({ id: uid(), d: date, nom: p.nom, kcal: Math.round((p.met - 1) * w * st.min / 60), min: st.min, src: `MET ${f1(p.met)} (Compendium 2024)` }); }
      const pr = e.target.closest('[data-pre]'); if (pr) { const p = presets[+pr.dataset.pre]; return saveEx({ id: uid(), d: date, nom: p.nom, kcal: Math.round(p.kcal), min: null, src: 'Estimation (votre table)' }); }
    };
    draw();
  });
}

/* ---------------------------------------------------------- pesée */
function openPesee(p) {
  openSheet(p ? 'Modifier la pesée' : 'Nouvelle pesée', body => {
    body.innerHTML = `<div class="grid-f"><label class="field"><span>Poids (kg)</span><input class="input" inputmode="decimal" id="pk" value="${p ? String(p.kg).replace('.', ',') : ''}" autofocus></label>
      <label class="field"><span>Masse grasse (%)</span><input class="input" inputmode="decimal" id="pm" value="${p?.mg ? String(p.mg).replace('.', ',') : ''}"></label>
      <label class="field"><span>Date</span><input class="input" type="date" id="pd" value="${p?.d || iso()}"></label>
      <label class="field"><span>Heure</span><input class="input" type="time" id="ph" value="${p?.h || nowHM()}"></label>
      <label class="field"><span>Tour de taille (cm)</span><input class="input" inputmode="decimal" id="pt" value="${p?.tour ?? ''}"></label></div>
      <label class="field"><span>Note</span><input class="input" id="pn" value="${esc(p?.note || '')}" placeholder="ex. avant le footing, à jeun"></label>
      <button class="btn primary block" id="ps">Enregistrer</button>
      ${p ? '<button class="btn danger block" style="margin-top:10px" id="pdel">Supprimer</button>' : ''}
      <p class="small muted just" style="margin-top:12px">Pour comparer d'un jour à l'autre, pesez-vous au réveil, à jeun, après être passé aux toilettes. Les pesées de la balance Garmin Index arrivent aussi par la synchro Garmin (Plus).</p>`;
    $('#ps').onclick = () => {
      const kg = num($('#pk').value); if (!(kg > 20 && kg < 400)) return toast('Poids invalide.');
      const x = { id: p?.id || uid(), d: $('#pd').value || iso(), h: $('#ph').value || '', kg, mg: num($('#pm').value) || null, tour: num($('#pt').value) || null, note: $('#pn').value, src: p?.src || 'saisie' };
      S.poids = S.poids.filter(y => (y.id || y.d + y.h) !== (p ? (p.id || p.d + p.h) : x.id));
      S.poids.push(x);
      if (!R().poidsDepart) { R().poidsDepart = kg; R().dateDepart = x.d; }
      save(); render(); closeAll(); toast(`${f1(kg)} kg enregistrés`);
    };
    if (p) $('#pdel').onclick = () => { del('poids', y => y === p); save(); render(); closeAll(); };
  });
}

/* ---------------------------------------------------------- cétonémie */
function openCetone(k) {
  openSheet(k ? 'Modifier le relevé' : 'Relevé cétonémie / glycémie', body => {
    body.innerHTML = `<div class="grid-f"><label class="field"><span>Cétones β-OHB (mmol/L)</span><input class="input" inputmode="decimal" id="kc" value="${k ? String(k.cetones).replace('.', ',') : ''}"></label>
      <label class="field"><span>Glucose</span><input class="input" inputmode="decimal" id="kg" value="${k?.glucose ? String(k.glucose).replace('.', ',') : ''}"></label></div>
      <div class="seg" style="margin-bottom:12px"><button class="on" data-u="mmol">mmol/L</button><button data-u="mgdl">mg/dL</button><button data-u="gl">g/L</button></div>
      <div class="grid-f"><label class="field"><span>Date</span><input class="input" type="date" id="kd" value="${k?.d || iso()}"></label>
      <label class="field"><span>Heure</span><input class="input" type="time" id="kh" value="${k?.h || nowHM()}"></label></div>
      <label class="field"><span>Contexte</span><select class="input" id="kx">${['À jeun au réveil', 'Avant un repas', '1 h après un repas', '2 h après un repas', 'Après une séance', 'Autre'].map(c => `<option ${k?.contexte === c ? 'selected' : ''}>${c}</option>`).join('')}${k?.contexte && !['À jeun au réveil', 'Avant un repas', '1 h après un repas', '2 h après un repas', 'Après une séance', 'Autre'].includes(k.contexte) ? `<option selected>${esc(k.contexte)}</option>` : ''}</select></label>
      <p class="small muted" id="kcalc"></p>
      <label class="field"><span>Note</span><textarea class="input" id="kn" rows="2">${esc(k?.note || '')}</textarea></label>
      <button class="btn primary block" id="ks">Enregistrer</button>${k ? '<button class="btn danger block" style="margin-top:10px" id="kdel">Supprimer</button>' : ''}`;
    let unit = 'mmol';
    const toMmol = v => unit === 'mmol' ? v : unit === 'mgdl' ? v / 18.016 : v * 1000 / 180.16;
    const calc = () => {
      const c = num($('#kc').value), g = toMmol(num($('#kg').value));
      $('#kcalc').textContent = (c > 0 && g > 0) ? `Glucose ${f1(g)} mmol/L = ${f0(g * 18.016)} mg/dL = ${f2(g * 0.18016)} g/L · GKI ${f1(g / c)} · ${c >= 0.5 ? 'au-dessus' : 'sous'} le seuil conventionnel de 0,5 mmol/L` : '';
    };
    $$('[data-u]', body).forEach(b => b.onclick = () => { unit = b.dataset.u; $$('[data-u]', body).forEach(x => x.classList.toggle('on', x === b)); calc(); });
    $('#kc').oninput = calc; $('#kg').oninput = calc; calc();
    $('#ks').onclick = () => {
      const c = num($('#kc').value); if (!(c >= 0)) return toast('Indiquez la cétonémie.');
      const g = toMmol(num($('#kg').value));
      const x = { id: k?.id || uid(), d: $('#kd').value || iso(), h: $('#kh').value, contexte: $('#kx').value, cetones: c, glucose: g > 0 ? Math.round(g * 100) / 100 : null, note: $('#kn').value };
      S.cetones = S.cetones.filter(y => y !== k); S.cetones.push(x); save(); render(); closeAll(); toast('Relevé enregistré');
    };
    if (k) $('#kdel').onclick = () => { del('cetones', y => y === k); save(); render(); closeAll(); };
  });
}

/* ---------------------------------------------------------- jeûne */
/* Repères par durée : sources vérifiées (liens affichés dans la feuille). Euthyral = lévothyroxine 100 µg + liothyronine 20 µg. */
const JEUNE_REFS = {
  rcp: ['RCP Euthyral (base de données publique des médicaments)', 'https://base-donnees-publique.medicaments.gouv.fr/medicament/69081937/extrait'],
  notice: ['Fiche Euthyral (Vidal)', 'https://www.vidal.fr/medicaments/vidal-famille/medicament-beuthy01-EUTHYRAL.html'],
  interactions: ['Wiesner et al., Pharmaceuticals 2021 : lévothyroxine, aliments et compléments', 'https://doi.org/10.3390/ph14030206'],
  anton: ['Anton et al., Obesity 2018 : la bascule métabolique', 'https://doi.org/10.1002/oby.22065'],
  t3: ['Merimee et Fineberg, Metabolism 1976 : jeûne de 60 h et hormones thyroïdiennes', 'https://doi.org/10.1016/0026-0495(76)90162-1'],
  rt3: ['Vagenakis et al., JCEM 1975 : jeûne total, T3 et T3 reverse, y compris sous T4', 'https://doi.org/10.1210/jcem-41-1-191'],
  gh: ['Hartman et al., JCEM 1992 : hormone de croissance pendant 2 jours de jeûne', 'https://doi.org/10.1210/jcem.74.4.1548337'],
  autophagie: ['Bagherniya et al., Ageing Res Rev 2018 : jeûne et autophagie', 'https://doi.org/10.1016/j.arr.2018.08.004'],
  buchinger: ['Wilhelmi de Toledo et al., PLoS One 2019 : 1 422 jeûnes de 4 à 21 jours', 'https://doi.org/10.1371/journal.pone.0209353'],
  nice: ['NICE CG32 : risque de syndrome de renutrition', 'https://www.nice.org.uk/guidance/cg32/chapter/recommendations'],
  ramadan: ['Mahzari et al., Int J Endocrinol 2023 : lévothyroxine pendant le ramadan', 'https://doi.org/10.1155/2023/2565031'],
};
const jref = k => `<a href="${JEUNE_REFS[k][1]}" target="_blank" rel="noopener">${JEUNE_REFS[k][0].split(' : ')[0]}</a>`;
const JEUNE_PHASES = [
  { de: 0, a: 12, nom: 'Jeûne de nuit', bien: [
    "L'organisme termine la digestion du dernier repas puis puise dans le glycogène du foie ; l'insuline redescend. C'est l'équivalent d'une nuit de sommeil."],
    vig: [
    `Prenez Euthyral le matin à l'heure habituelle, à jeun, avec un demi-verre d'eau, au moins une demi-heure avant le premier repas (${jref('rcp')}). L'eau ne rompt pas le jeûne.`,
    `Attendez idéalement 1 heure, et au moins 30 minutes, avant un café : il réduit l'absorption de la lévothyroxine (${jref('interactions')}). Par prudence, appliquez la même règle au thé.`] },
  { de: 12, a: 16, nom: 'Bascule métabolique', bien: [
    `Au-delà d'environ 12 heures, le glycogène du foie s'épuise : l'organisme utilise davantage les graisses et produit des corps cétoniques (${jref('anton')}).`],
    vig: [
    `Buvez régulièrement. Gardez si possible plus de 2 heures d'écart entre Euthyral et un complément de calcium ou de fer, un antiacide ou un pansement digestif (${jref('notice')}). Par prudence, appliquez le même écart aux compléments d'électrolytes riches en magnésium.`] },
  { de: 16, a: 24, nom: 'Cétose de jeûne', bien: [
    "Les cétones continuent de monter et l'insuline reste basse. Ce format (16:8, 18:6, un repas par jour) aide surtout à espacer les prises alimentaires.",
    `L'« autophagie » souvent annoncée dès 16 heures a surtout été démontrée chez l'animal ; la revue citée repose principalement sur des études animales, et aucune durée seuil n'est établie chez l'humain (${jref('autophagie')}).`],
    vig: [
    "Avec une fenêtre de repas plus courte, atteignez quand même votre objectif de protéines pour préserver la masse maigre, d'autant plus en déficit calorique.",
    "Maux de tête, fatigue ou crampes traduisent souvent un manque d'eau ou de sel : un verre d'eau avec une pincée de sel suffit généralement, sauf hypertension ou régime sans sel prescrit."] },
  { de: 24, a: 48, nom: "Jeûne d'un à deux jours", bien: [
    `La production d'hormone de croissance est multipliée par cinq environ au deuxième jour, dans une étude menée chez 9 hommes de poids normal (${jref('gh')}). La cétose devient marquée.`],
    vig: [
    `Au fil d'un jeûne de 2 à 3 jours, la T3 fabriquée par l'organisme baisse nettement (de 24 à 55 % à 60 heures), car la conversion de la T4 en T3 ralentit (${jref('t3')}). C'est une réaction d'économie d'énergie, qui se corrige à la reprise alimentaire (${jref('rt3')}). Euthyral apporte de la T3 directement : gardez la même dose à la même heure, sans l'ajuster vous-même.`,
    "Évitez l'effort intense, et ne conduisez pas en cas de vertiges. Interrompez le jeûne en cas de palpitations, de malaise, de vertiges marqués ou de grande faiblesse."] },
  { de: 48, a: 72, nom: 'Jeûne prolongé', bien: [
    "Cétose profonde. Au-delà de 48 heures, les bénéfices propres au jeûne à l'eau sont peu étudiés chez l'humain ; les études disponibles portent surtout sur des jeûnes encadrés en clinique."],
    vig: [
    "Avec un traitement thyroïdien, demandez l'avis de votre médecin avant de dépasser 48 heures.",
    `Si une prise de sang thyroïdienne est prévue, signalez votre jeûne au médecin : il fait baisser la T3 (${jref('t3')}) et monter la T3 reverse, y compris chez des personnes traitées par T4 (${jref('rt3')}).`,
    "Surveillez les signes de manque de sel, de potassium ou de magnésium : crampes, palpitations, vertiges."] },
  { de: 72, a: Infinity, nom: 'Au-delà de 3 jours', bien: [
    `Des jeûnes modifiés à 200 à 250 kcal par jour (jus, bouillons), de 4 à 21 jours, menés en clinique sous surveillance médicale, ont été bien tolérés (effets indésirables chez moins de 1 % des participants), dans une étude observationnelle conduite par la clinique qui les propose (${jref('buchinger')}).`],
    vig: [
    "Uniquement sous suivi médical, a fortiori avec Euthyral.",
    `Après plus de 5 jours sans apport, la reprise doit être progressive : le syndrome de renutrition (chute du phosphore, du potassium et du magnésium) est un risque reconnu, surtout associé à une maigreur ou à une perte de poids importante (${jref('nice')}).`] },
];
const JEUNE_OBJECTIFS = [12, 14, 16, 18, 20, 24, 36, 48, 72];
const dtLocal = (d = new Date()) => `${iso(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dtDate = s => new Date(s);
const dtOk = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !isNaN(dtDate(s));
const jValide = j => j && typeof j.id === 'string' && dtOk(j.debut) && (!j.fin || dtOk(j.fin));
function jeuneEnCours() { return S.jeunes.filter(j => jValide(j) && !j.fin).sort((a, b) => b.debut.localeCompare(a.debut))[0] || null; }
function jeunesTermines() { return S.jeunes.filter(j => jValide(j) && j.fin).sort((a, b) => b.debut.localeCompare(a.debut)); }
function jeuneHeures(j) { return Math.max(0, ((j.fin ? dtDate(j.fin) : new Date()) - dtDate(j.debut)) / 36e5); }
function dureeTxt(h) {
  const m = Math.floor((h || 0) * 60), H = Math.floor(m / 60);
  return H >= 48 ? `${Math.floor(H / 24)} j ${H % 24} h` : `${H} h ${String(m % 60).padStart(2, '0')}`;
}
function phaseJeune(h) { return JEUNE_PHASES.filter(p => h >= p.de).pop() || JEUNE_PHASES[0]; }
const heureTxt = s => dtDate(s).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hm = d => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
function finPrevue(j) { return +j.objectif > 0 ? new Date(dtDate(j.debut).getTime() + j.objectif * 36e5) : null; }
function finLabel(j) {
  const fp = finPrevue(j); if (!fp) return '';
  if (fp <= new Date()) return 'objectif atteint';
  return iso(fp) !== iso() ? 'fin le ' + shortDate(iso(fp)) : 'fin prévue';
}
/* Remet les jeûnes en ordre après une synchro ou un import : entrées illisibles écartées,
   un seul jeûne en cours (les plus anciens sont clos au début du suivant). Renvoie true si quelque chose a changé. */
function normaliserJeunes() {
  if (!Array.isArray(S.jeunes)) { S.jeunes = []; return true; }
  let ch = false;
  const ok = S.jeunes.filter(jValide);
  if (ok.length !== S.jeunes.length) { S.jeunes = ok; ch = true; }
  for (const j of S.jeunes) for (const k of ['debut', 'fin']) { if (j[k] && j[k] !== dtLocal(dtDate(j[k]))) { j[k] = dtLocal(dtDate(j[k])); ch = true; } }
  for (const j of S.jeunes) { const o = +j.objectif > 0 ? Math.min(+j.objectif, 720) : null; if (j.objectif !== o) { j.objectif = o; ch = true; } }
  const ouverts = S.jeunes.filter(j => !j.fin).sort((a, b) => a.debut.localeCompare(b.debut));
  for (let i = 0; i < ouverts.length - 1; i++) {
    const nxt = ouverts[i + 1].debut;
    ouverts[i].fin = nxt > ouverts[i].debut ? nxt : dtLocal(new Date(dtDate(ouverts[i].debut).getTime() + 60000));
    ouverts[i].t = Date.now(); ch = true;
  }
  return ch;
}
/* Fusion des jeûnes : la version la plus récente l'emporte, mais une fin connue ne se perd pas
   (sauf si le jeûne a été rouvert volontairement après cette fin). */
function mergeJeunes(a, b, tomb) {
  const m = new Map();
  for (const x of a || []) if (x && x.id) m.set(x.id, x);
  for (const x of b || []) {
    if (!x || !x.id) continue;
    const o = m.get(x.id);
    if (!o) { m.set(x.id, x); continue; }
    const [win, lose] = (x.t || 0) > (o.t || 0) ? [x, o] : [o, x];
    const res = { ...win };
    if (!res.fin && lose.fin && !((res.rouvert || 0) > (lose.t || 0))) res.fin = lose.fin;
    m.set(x.id, res);
  }
  return [...m.values()].filter(x => !tomb[x.id]);
}

/* deux jeûnes ne peuvent pas se recouvrir (un jeûne en cours court jusqu'à maintenant) */
function jeuneChevauche(deb, fin, sauf) {
  const a = dtDate(deb), b = fin ? dtDate(fin) : new Date();
  return S.jeunes.some(x => x !== sauf && jValide(x) && dtDate(x.debut) < b && (x.fin ? dtDate(x.fin) : new Date()) > a);
}
/* jeûnes qui couvrent au moins une partie du jour d */
function jeunesDuJour(d) {
  const d0 = d + 'T00:00', d1 = addDays(d, 1) + 'T00:00';
  return S.jeunes.filter(j => jValide(j) && j.debut < d1 && (j.fin ? j.fin > d0 : iso() >= d)).sort((a, b) => a.debut.localeCompare(b.debut));
}
const quandJ = (s, d) => (s.slice(0, 10) === d ? '' : shortDate(s.slice(0, 10)) + ' ') + hm(dtDate(s));
function cardJeuneJournal(d) {
  const list = jeunesDuJour(d), enCours = jeuneEnCours();
  return `<div class="card meal"><div class="meal-head"><h3>Jeûne</h3><button class="link" data-act="jeune">Repères Euthyral</button></div>
    ${list.map(j => { const id = esc(j.id), h = jeuneHeures(j); return `<button class="item" data-jedit="${id}"><span class="t"><b>Début ${quandJ(j.debut, d)}</b><span>${j.fin ? 'Fin ' + quandJ(j.fin, d) : 'En cours · <span data-jphase="' + id + '" style="display:inline">' + phaseJeune(h).nom + '</span>'}${j.note ? ' · ' + esc(j.note) : ''}</span></span><span class="r num"${j.fin ? '' : ` data-jchrono="${id}"`}>${dureeTxt(h)}</span></button>`; }).join('')}
    ${list.length ? '' : '<p class="muted small" style="margin:0;padding:0 16px">Aucun jeûne ce jour-là. Notez le début du jeûne après votre dernier repas, puis sa fin au repas suivant.</p>'}
    <div class="meal-foot">${d > iso() ? '<span></span>' : enCours ? '<button class="link" data-act="jpasse">+ Jeûne passé</button><button class="btn small" data-act="jreprise">Fin du jeûne</button>' : '<span></span><button class="btn small" data-act="jnouveau">Début du jeûne</button>'}</div></div>`;
}

function cardJeune() {
  const j = jeuneEnCours();
  if (j) {
    const h = jeuneHeures(j), ph = phaseJeune(h), fp = finPrevue(j), id = esc(j.id);
    return `<div class="card"><h3>Jeûne en cours <button class="link" data-act="jeune">Repères</button></h3>
      <div class="kpis"><div><b data-jchrono="${id}">${dureeTxt(h)}</b><small>écoulées</small></div><div><b>${fp ? f0(j.objectif) + ' h' : '—'}</b><small>objectif</small></div><div><b>${fp ? hm(fp) : '—'}</b><small data-jfin="${id}">${finLabel(j) || 'fin prévue'}</small></div></div>
      ${fp ? `<div class="progress-goal" role="progressbar" aria-label="Progression vers l'objectif" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${f0(clamp(h / j.objectif * 100, 0, 100))}"><span data-jbar="${id}" style="width:${clamp(h / j.objectif * 100, 0, 100)}%"></span></div>` : ''}
      <p class="small muted" style="margin:6px 0 10px">Phase : <b data-jphase="${id}">${ph.nom}</b> · depuis ${heureTxt(j.debut)}</p>
      <p class="note warn small" data-j48="${id}" ${h >= 48 ? '' : 'hidden'}>Plus de 48 heures : avec Euthyral, poursuivez seulement avec l'accord de votre médecin.</p>
      <div class="row wrap" style="gap:8px"><button class="btn small primary" data-act="jfin">Terminer le jeûne</button><button class="btn small ghost" data-act="jeune">Repères et Euthyral</button></div></div>`;
  }
  const last = jeunesTermines()[0];
  return `<div class="card"><h3>Jeûne <button class="link" data-act="jeune">+ Commencer</button></h3>
    ${last ? `<div class="row between"><span>Dernier jeûne (${shortDate(iso(dtDate(last.fin)))})</span><b>${dureeTxt(jeuneHeures(last))}</b></div>` : '<p class="muted small" style="margin:0">Aucun jeûne noté. Démarrez le chrono à la fin de votre dernier repas.</p>'}</div>`;
}
/* rafraîchit chrono, barre, phase et libellés affichés (carte et feuille) */
function majChronos() {
  const trouver = el => S.jeunes.find(x => x.id === (el.dataset.jchrono || el.dataset.jbar || el.dataset.jphase || el.dataset.jfin || el.dataset.j48));
  $$('[data-jchrono]').forEach(el => { const j = trouver(el); if (j) el.textContent = dureeTxt(jeuneHeures(j)); });
  $$('[data-jbar]').forEach(el => { const j = trouver(el); if (j && +j.objectif > 0) { const p = clamp(jeuneHeures(j) / j.objectif * 100, 0, 100); el.style.width = p + '%'; el.parentElement.setAttribute('aria-valuenow', f0(p)); } });
  $$('[data-jphase]').forEach(el => { const j = trouver(el); if (j) el.textContent = phaseJeune(jeuneHeures(j)).nom; });
  $$('[data-jfin]').forEach(el => { const j = trouver(el); if (j) el.textContent = finLabel(j) || 'fin prévue'; });
  $$('[data-j48]').forEach(el => { const j = trouver(el); if (j) el.hidden = jeuneHeures(j) < 48; });
}
setInterval(majChronos, 30000);

function finirJeune(j = jeuneEnCours()) {
  if (j) j = S.jeunes.find(x => x.id === j.id) || null;
  if (!j) { rerender(); return toast('Ce jeûne a été supprimé sur un autre appareil.'); }
  if (j.fin) { rerender(); return toast('Ce jeûne a déjà été terminé sur un autre appareil.'); }
  const now = dtLocal();
  j.fin = now > j.debut ? now : dtLocal(new Date(dtDate(j.debut).getTime() + 60000)); j.t = Date.now();
  const h = jeuneHeures(j);
  save(); rerender();
  const msg = h >= 48 ? `Jeûne de ${dureeTxt(h)} terminé. Reprenez l'alimentation progressivement, en petites quantités, en gardant l'écart habituel avec Euthyral.` : `Jeûne de ${dureeTxt(h)} enregistré${+j.objectif > 0 && h >= j.objectif ? ' : objectif atteint' : ''}.`;
  const id = j.id;
  toastAction(msg, 'Annuler', () => {
    const x = S.jeunes.find(y => y.id === id); if (!x) return;
    if (S.jeunes.some(y => y !== x && !y.fin && jValide(y))) return toast('Un autre jeûne est déjà en cours.');
    x.fin = null; x.t = x.rouvert = Date.now(); save(); rerender(); toast('Jeûne repris');
  }, 6000);
}

function openJeune() {
  openSheet('Jeûne', body => {
    const j = jeuneEnCours(), h = j ? jeuneHeures(j) : 0, cur = j ? phaseJeune(h) : null;
    let obj = j?.objectif || R().jeuneObjectif || 16;
    const hist = jeunesTermines(), fp = j ? finPrevue(j) : null, id = j ? esc(j.id) : '';
    const avert48 = '<p class="note warn small" id="jo48">Objectif de 48 heures ou plus : avec Euthyral, demandez d\'abord l\'avis de votre médecin.</p>';
    body.innerHTML = `${j ? `<div class="card"><div class="kpis"><div><b data-jchrono="${id}">${dureeTxt(h)}</b><small>écoulées</small></div><div><b>${fp ? f0(j.objectif) + ' h' : '—'}</b><small>objectif</small></div><div><b>${fp ? hm(fp) : '—'}</b><small data-jfin="${id}">${finLabel(j) || 'fin prévue'}</small></div></div>
        ${fp ? `<div class="progress-goal" role="progressbar" aria-label="Progression vers l'objectif" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${f0(clamp(h / j.objectif * 100, 0, 100))}"><span data-jbar="${id}" style="width:${clamp(h / j.objectif * 100, 0, 100)}%"></span></div>` : ''}
        <p class="small muted" style="margin:6px 0 10px">Phase : <b data-jphase="${id}">${cur.nom}</b> · commencé ${heureTxt(j.debut)}</p>
        <p class="note warn small" data-j48="${id}" ${h >= 48 ? '' : 'hidden'}>Plus de 48 heures : avec Euthyral, poursuivez seulement avec l'accord de votre médecin.</p>
        <div class="row wrap" style="gap:8px"><button class="btn primary" id="jstop">Terminer maintenant</button><button class="btn ghost" data-jedit="${id}">Modifier</button></div></div>`
      : `<div class="card"><h3 style="margin-bottom:10px">Commencer un jeûne</h3>
        <label class="field"><span>Début (fin du dernier repas)</span><input class="input" type="datetime-local" id="jdeb" value="${dtLocal()}" max="${dtLocal()}"></label>
        <span class="small muted" style="font-weight:600">Objectif</span>
        <div class="chips" style="margin:6px 0 12px;flex-wrap:wrap">${JEUNE_OBJECTIFS.map(v => `<button class="chip ${v === obj ? 'on' : ''}" data-jo="${v}" aria-pressed="${v === obj}">${v} h</button>`).join('')}</div>
        <div id="jo48w">${obj >= 48 ? avert48 : ''}</div>
        <label class="field"><span>Note (facultatif)</span><input class="input" id="jnote" placeholder="Contexte, ressenti…"></label>
        <button class="btn primary block" id="jgo">Démarrer le chrono</button></div>`}
      <h3 style="margin:16px 0 6px">Repères selon la durée, avec Euthyral</h3>
      <div class="note warn just">Ces repères sont informatifs et ne remplacent pas l'avis de votre médecin ou de votre pharmacien. Ne modifiez jamais la dose ni l'heure de prise d'Euthyral sans leur accord. Un jeûne de plus de 24 heures est déconseillé sans avis médical en cas de grossesse, d'allaitement, de maigreur, d'antécédent de trouble du comportement alimentaire, de goutte ou de traitement contre l'hypertension ; en cas de diabète traité, tout jeûne demande l'avis du médecin.</div>
      <div class="note alert just">Douleur dans la poitrine pendant un jeûne : appelez le 15. Palpitations, insomnie, sueurs, tremblements ou diarrhée qui persistent après la reprise alimentaire : contactez votre médecin, ce peuvent être des signes de surdosage d'Euthyral (${jref('notice')}).</div>
      ${JEUNE_PHASES.map(p => `<details class="tip small just jphase ${cur === p ? 'cur' : ''}" ${cur === p ? 'open' : ''}><summary><b>${p.a === Infinity ? '72 h et plus' : `${p.de} à ${p.a} h`} · ${p.nom}${cur === p ? ' · en cours' : ''}</b></summary>
        <p class="jl"><b>Ce qui se passe, bienfaits</b></p>${p.bien.map(x => `<p>${x}</p>`).join('')}
        <p class="jl"><b>Vigilance avec Euthyral</b></p>${p.vig.map(x => `<p>${x}</p>`).join('')}</details>`).join('')}
      <details class="tip small just"><summary><b>Rompre le jeûne le matin</b></summary>
        <p>Le jour où vous reprenez l'alimentation le matin, gardez le même écart entre Euthyral et le repas de reprise : au moins une demi-heure, idéalement 1 heure (${jref('rcp')}, ${jref('interactions')}).</p></details>
      <details class="tip small just"><summary><b>Jeûnes répétés et contrôle de la TSH</b></summary>
        <p>Pendant le ramadan, la TSH a augmenté en moyenne chez des patients qui prenaient leur lévothyroxine le soir, quel que soit l'horaire autour du repas (${jref('ramadan')}) ; l'effet d'un jeûne avec une prise matinale inchangée n'a pas été évalué dans cet essai. Si vous adoptez un rythme régulier, par exemple 16:8 tous les jours, un contrôle de la TSH 6 à 8 semaines plus tard est raisonnable, à voir avec votre médecin : c'est le délai que prévoit le RCP pour adapter la dose (${jref('rcp')}).</p></details>
      <h3 style="margin:16px 0 6px">Historique</h3>
      ${hist.length ? `<div class="card meal">${hist.slice(0, 40).map(x => { const hh = jeuneHeures(x); return `<button class="item" data-jedit="${esc(x.id)}"><span class="t"><b>${heureTxt(x.debut)}</b><span>${phaseJeune(hh).nom}${x.note ? ' · ' + esc(x.note) : ''}</span></span><span class="r num">${dureeTxt(hh)}<small>${+x.objectif > 0 ? (hh >= x.objectif ? '✓ ' : '') + 'objectif ' + f0(x.objectif) + ' h' : ''}</small></span></button>`; }).join('')}</div>`
        : '<p class="muted small">Les jeûnes terminés apparaîtront ici.</p>'}
      ${hist.length >= 2 ? `<p class="small muted">${hist.length} jeûnes · durée moyenne ${dureeTxt(hist.reduce((a, x) => a + jeuneHeures(x), 0) / hist.length)} · plus long ${dureeTxt(Math.max(...hist.map(jeuneHeures)))}</p>` : ''}
      <details class="tip small"><summary><b>Sources</b></summary><ul class="just" style="padding-left:18px">${Object.values(JEUNE_REFS).map(([l, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${l}</a></li>`).join('')}</ul></details>`;
    body.onclick = e => {
      const o = e.target.closest('[data-jo]');
      if (o) {
        obj = +o.dataset.jo;
        $$('[data-jo]', body).forEach(c => { c.classList.toggle('on', c === o); c.setAttribute('aria-pressed', c === o); });
        $('#jo48w', body).innerHTML = obj >= 48 ? avert48 : '';
        return;
      }
      const ed = e.target.closest('[data-jedit]');
      if (ed) return openJeuneEdit(S.jeunes.find(x => x.id === ed.dataset.jedit));
      if (e.target.closest('#jstop')) { finirJeune(j); return; }
      if (e.target.closest('#jgo')) {
        const deb = $('#jdeb', body).value || dtLocal();
        if (!dtOk(deb)) return toast('Date de début invalide.');
        if (dtDate(deb) > new Date(Date.now() + 60000)) return toast('Le début ne peut pas être dans le futur.');
        if (jeuneEnCours()) return toast('Un jeûne est déjà en cours.');
        if (jeuneChevauche(deb, null)) return toast('Ce début tombe pendant un jeûne déjà noté.');
        R().jeuneObjectif = obj;
        S.jeunes.push({ id: uid(), d: deb.slice(0, 10), debut: deb, fin: null, objectif: obj, note: $('#jnote', body).value.trim(), t: Date.now() });
        save(); rerender(); toast(`Jeûne démarré · objectif ${obj} h`);
      }
    };
  });
}

function openJeuneEdit(j, o = {}) {
  const nouveau = !j;
  if (nouveau && !o.passe && jeuneEnCours()) return openJeuneEdit(jeuneEnCours(), { reprise: true });
  if (!j) {
    const mx0 = dtLocal(), soir = (o.d || iso()) + 'T20:00';
    j = { debut: o.d && o.d < iso() ? soir : o.passe ? addDays(iso(), -1) + 'T20:00' : mx0, fin: null, objectif: R().jeuneObjectif || 16, note: '' };
  }
  const finOuverture = j.fin || null;
  const titre = o.passe ? 'Jeûne passé' : nouveau ? 'Début du jeûne' : o.reprise ? 'Fin du jeûne' : 'Modifier le jeûne';
  openSheet(titre, body => {
    const mx = dtLocal(), finInit = o.reprise && !j.fin ? mx : (j.fin || '');
    body.innerHTML = `<label class="field"><span>Début du jeûne (fin du dernier repas)</span><input class="input" type="datetime-local" id="jed" value="${esc(j.debut)}" max="${mx}"></label>
      <label class="field"><span>Fin du jeûne (premier repas) · vide si le jeûne continue</span><input class="input" type="datetime-local" id="jef" value="${esc(finInit)}" max="${mx}"></label>
      <label class="field"><span>Objectif</span><select class="input" id="jeo"><option value="">Aucun</option>${JEUNE_OBJECTIFS.map(v => `<option value="${v}" ${v === +j.objectif ? 'selected' : ''}>${v} h</option>`).join('')}</select></label>
      <label class="field"><span>Note</span><textarea class="input" id="jen" rows="2">${esc(j.note || '')}</textarea></label>
      <button class="btn primary block" id="jes">Enregistrer</button>${nouveau ? '' : '<button class="btn danger block" style="margin-top:10px" id="jex">Supprimer</button>'}`;
    $('#jes', body).onclick = () => {
      if (!nouveau) { const cur = S.jeunes.find(x => x.id === j.id); if (!cur) { closeSheet(); rerender(); return toast('Ce jeûne a été supprimé sur un autre appareil.'); } j = cur; }
      if (!nouveau && !finOuverture && j.fin) { closeSheet(); rerender(); return toast('Ce jeûne a été terminé entre-temps sur un autre appareil. Rouvrez-le pour vérifier sa fin.'); }
      const deb = $('#jed', body).value, fin = $('#jef', body).value || null, lim = new Date(Date.now() + 60000);
      if (o.passe && !fin) return toast('Indiquez la fin de ce jeûne passé.');
      if (!dtOk(deb)) return toast('Indiquez le début.');
      if (dtDate(deb) > lim) return toast('Le début ne peut pas être dans le futur.');
      if (fin && !dtOk(fin)) return toast('Date de fin invalide.');
      if (fin && dtDate(fin) > lim) return toast('La fin ne peut pas être dans le futur.');
      if (fin && dtDate(fin) <= dtDate(deb)) return toast('La fin doit suivre le début.');
      if (!fin && S.jeunes.some(x => x !== j && !x.fin && jValide(x))) return toast('Un autre jeûne est déjà en cours.');
      if (jeuneChevauche(deb, fin, j)) return toast('Ces horaires recouvrent un autre jeûne déjà noté.');
      const now = Date.now(), etaitFini = !!j.fin;
      Object.assign(j, { debut: deb, d: deb.slice(0, 10), fin, objectif: +$('#jeo', body).value || null, note: $('#jen', body).value.trim(), t: now });
      if (nouveau) { j.id = uid(); S.jeunes.push(j); if (!fin && j.objectif) R().jeuneObjectif = j.objectif; }
      else if (!fin && etaitFini) j.rouvert = now;
      save(); closeSheet(); rerender();
      const h = jeuneHeures(j);
      if (fin && (nouveau || !etaitFini)) toast(h >= 48 ? `Jeûne de ${dureeTxt(h)} enregistré. Reprenez l'alimentation progressivement, en petites quantités, en gardant l'écart habituel avec Euthyral.` : `Jeûne de ${dureeTxt(h)} enregistré${+j.objectif > 0 && h >= j.objectif ? ' : objectif atteint' : ''}.`, h >= 48 ? 6000 : 2400);
      else toast(nouveau ? `Jeûne démarré${+j.objectif > 0 ? ' · objectif ' + j.objectif + ' h' : ''}` : 'Jeûne mis à jour');
    };
    if (!nouveau) $('#jex', body).onclick = () => { if (!confirm('Supprimer ce jeûne ?')) return; const id = j.id; del('jeunes', x => x.id === id); save(); closeSheet(); rerender(); };
  });
}

/* ============================================================ « Plus » */
function openPlus(k) {
  ({ conseils: openConseils, nutriments: () => openNutriments(finSemaine(), 7), cibles: openCibles, objectifs: openObjectifs, aliments: openMesAliments, repas: openRepasList, garmin: openGarmin, rappels: openRappels, jeune: openJeune, donnees: openDonnees, reglages: openReglages, apropos: openAPropos }[k] || (() => {}))();
}

function openObjectifs() {
  openSheet('Objectifs', (body, right) => {
    const r = R();
    right.innerHTML = '<button class="btn-text" id="osave">OK</button>';
    const inp = (id, l, v, extra = '') => `<label class="field"><span>${l}</span><input class="input" inputmode="decimal" id="${id}" value="${v ?? ''}" ${extra}></label>`;
    body.innerHTML = `<h3 style="margin-bottom:10px">Poids</h3>
      <div class="grid-f">${inp('opd', 'Poids de départ (kg)', r.poidsDepart)}<label class="field"><span>Date de départ</span><input class="input" type="date" id="odd" value="${r.dateDepart || iso()}"></label>
      ${inp('opa', 'Poids actuel (dernière pesée)', f1(poidsActuel()), 'disabled')}${inp('opo', 'Poids objectif (kg)', r.poidsObjectif)}</div>
      <span class="small muted" style="font-weight:600">Rythme visé</span>
      <div class="chips" style="margin:6px 0 14px">${[0.25, 0.5, 0.75, 1].map(v => `<button class="chip ${r.rythme === v ? 'on' : ''}" data-ry="${v}">${f2(v)} kg/sem.</button>`).join('')}</div>
      <h3 style="margin-bottom:10px">Dépense</h3>
      <label class="field"><span>Activité hors sport</span><select class="input" id="oac">${ACTIVITE.map(a => `<option value="${a.v}" ${a.v === r.activite ? 'selected' : ''}>${a.l} — × ${f2(a.v)}</option>`).join('')}</select></label>
      <div class="grid-f"><label class="field"><span>Masse maigre</span><select class="input" id="omms"><option value="manuel" ${r.mmSource === 'manuel' ? 'selected' : ''}>Valeur saisie</option><option value="pesee" ${r.mmSource === 'pesee' ? 'selected' : ''}>Déduite de la dernière pesée (MG %)</option></select></label>
      ${inp('omm', 'Masse maigre (kg)', r.masseMaigre)}${inp('oage', 'Âge', r.age)}${inp('otai', 'Taille (cm)', r.taille)}
      <label class="field"><span>Sexe</span><select class="input" id="osx"><option value="F" ${r.sexe === 'F' ? 'selected' : ''}>Femme</option><option value="H" ${r.sexe === 'H' ? 'selected' : ''}>Homme</option></select></label>
      ${inp('opex', 'Calories de sport ajoutées (%)', r.pctExercice)}</div>
      <h3 style="margin-bottom:10px">Garde-fous</h3>
      <div class="grid-f">${inp('opl', 'Plancher calorique (kcal/j)', r.plancher)}${inp('oea', 'Disponibilité énergétique min. (kcal/kg MM)', r.dispoMin)}</div>
      <div id="oplan"></div>
      <h3 style="margin:16px 0 10px">Macronutriments</h3>
      <div class="seg" style="margin-bottom:12px"><button class="${r.macroMode === 'pct' ? 'on' : ''}" data-mm="pct">En %</button><button class="${r.macroMode === 'g' ? 'on' : ''}" data-mm="g">En grammes</button></div>
      <div id="omac"></div>
      <div class="grid-f">${inp('ogm', 'Plafond glucides nets (g/j)', r.glucidesMax)}${inp('oeau', 'Eau (ml/j)', r.eauObjectif)}</div>
      <h3 style="margin:6px 0 10px">Repères électrolytes <button class="link" type="button" data-plus2="cibles">toutes les cibles →</button></h3>
      <div class="grid-f3">${inp('ona', 'Sodium (mg)', r.micro.na)}${inp('ok', 'Potassium (mg)', r.micro.k)}${inp('omg', 'Magnésium (mg)', r.micro.mg)}</div>
      <button class="btn primary block" id="osave2">Enregistrer</button>`;
    const tmp = { rythme: r.rythme, macroMode: r.macroMode };
    const read = () => {
      const v = id => num($('#' + id)?.value);
      const o = {
        poidsDepart: v('opd') || null, dateDepart: $('#odd').value, poidsObjectif: v('opo') || null, rythme: tmp.rythme,
        activite: +$('#oac').value, mmSource: $('#omms').value, masseMaigre: v('omm') || 0, age: v('oage') || null, taille: v('otai') || null, sexe: $('#osx').value,
        pctExercice: clamp(v('opex') || 0, 0, 100), plancher: v('opl') || 0, dispoMin: v('oea') || 30, macroMode: tmp.macroMode,
        glucidesMax: v('ogm') || 25, eauObjectif: v('oeau') || 2000, micro: { na: v('ona') || 2000, k: v('ok') || 3500, mg: v('omg') || 300 },
      };
      if (tmp.macroMode === 'pct') o.pct = { f: v('opf') || 0, p: v('opp') || 0, c: v('opc') || 0 };
      else o.grammes = { f: v('ogf') || 0, p: v('ogp') || 0, c: v('ogc') || 0 };
      return o;
    };
    const drawMac = () => {
      const m = $('#omac', body);
      if (tmp.macroMode === 'pct') m.innerHTML = `<div class="grid-f3">${inp('opf', 'Lipides (%)', r.pct.f)}${inp('opp', 'Protéines (%)', r.pct.p)}${inp('opc', 'Glucides (%)', r.pct.c)}</div><p class="small muted" id="osum"></p>`;
      else m.innerHTML = `<div class="grid-f3">${inp('ogf', 'Lipides (g)', r.grammes.f)}${inp('ogp', 'Protéines (g)', r.grammes.p)}${inp('ogc', 'Glucides nets (g)', r.grammes.c)}</div><p class="small muted" id="osum"></p>`;
    };
    const drawPlan = () => {
      const backup = JSON.stringify(S.reglages);
      Object.assign(S.reglages, read());
      const p = plan(), G = dayGoal(iso()), rr = R();
      let sum = '';
      if (rr.macroMode === 'pct') { const s = (rr.pct.f || 0) + (rr.pct.p || 0) + (rr.pct.c || 0); sum = `Total : ${f0(s)} %${s !== 100 ? ' — doit faire 100 %' : ''} · aujourd'hui : L ${f0(G.g.f)} g, P ${f0(G.g.p)} g, G nets ${f0(G.g.c)} g`; }
      else sum = `Soit ${f0(rr.grammes.f * 9 + rr.grammes.p * 4 + rr.grammes.c * 4)} kcal (objectif du jour : ${f0(G.kcal)} kcal)`;
      $('#oplan', body).innerHTML = `<div class="note just"><b>Objectif de base : ${f0(p.base)} kcal/jour</b>, avant sport.<br>
        Métabolisme de base ${f0(p.bmr)} kcal (${esc(p.bmrMethode)}) × ${f2(rr.activite)} = maintien ${f0(p.maintenance)} kcal ; déficit visé ${f0(p.deficitVoulu)} kcal/j pour ${f2(rr.rythme)} kg/sem.
        ${p.plafonne ? `<br><b>Plancher atteint</b> : à ${f0(rr.plancher)} kcal, le rythme réel est de <b>${f2(p.rythmeEffectif)} kg/sem.</b> les jours sans sport. Le sport ajouté à moins de 100 % creuse le déficit les jours d'entraînement.` : ''}
        ${p.reste > 0 ? `<br>Reste ${f1(p.reste)} kg : date estimée <b>${p.dateFin ? longDate(p.dateFin) : '—'}</b> (${isFinite(p.semaines) ? f0(p.semaines) + ' semaines' : '—'}).` : ''}</div>
        ${rr.rythme > 0.0101 * poidsActuel() ? '<p class="note warn just">Ce rythme dépasse 1 % du poids par semaine : la part de masse maigre perdue augmente et la récupération des séances en pâtit.</p>' : ''}`;
      const os = $('#osum', body); if (os) os.textContent = sum;
      S.reglages = JSON.parse(backup);
    };
    drawMac(); drawPlan();
    body.oninput = debounce(drawPlan, 150); body.onchange = drawPlan;
    body.onclick = e => {
      const ry = e.target.closest('[data-ry]'); if (ry) { tmp.rythme = +ry.dataset.ry; $$('[data-ry]', body).forEach(b => b.classList.toggle('on', b === ry)); return drawPlan(); }
      const mm = e.target.closest('[data-mm]'); if (mm) { tmp.macroMode = mm.dataset.mm; $$('[data-mm]', body).forEach(b => b.classList.toggle('on', b === mm)); drawMac(); return drawPlan(); }
      if (e.target.id === 'osave2') doSave();
      if (e.target.closest('[data-plus2]')) openCibles();
    };
    const doSave = () => {
      const o = read();
      if (o.macroMode === 'pct' && Math.round(o.pct.f + o.pct.p + o.pct.c) !== 100) return toast('Les pourcentages doivent faire 100 %.');
      Object.assign(S.reglages, o); S.reglages._t = Date.now(); save(); render(); closeAll(); toast('Objectifs enregistrés');
    };
    right.onclick = e => { if (e.target.id === 'osave') doSave(); };
  });
}

function openMesAliments() {
  openSheet('Mes aliments', (body, right) => {
    right.innerHTML = '<button class="btn-text" data-new>Créer</button>';
    right.onclick = () => openCreateFood();
    const mine = S.mesAliments.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    body.innerHTML = `<p class="small muted just">Vos aliments créés ou conservés (scan, Open Food Facts, USDA, Ciqual), puis votre table personnelle importée du fichier de suivi (${DB.perso.length} aliments).</p>
      <div class="card meal">${mine.map(f => `<button class="item" data-id="${f.id}"><span class="t"><b>${esc(f.nom)}</b><span>${esc(f.marque || SRC_LABEL[f.origine] || '')}</span></span><span class="r num">${f0(f.n.kcal)}<small>kcal/100 g</small></span></button>`).join('') || '<p class="muted" style="padding:14px">Aucun aliment créé.</p>'}</div>
      <h3 style="margin:14px 0 8px">Ma table (fichier de suivi)</h3>
      <div class="card meal">${DB.perso.map(f => `<button class="item" data-p="${f.id}"><span class="t"><b>${esc(f.nom)}</b><span>${esc(f.cat)}${f.u[0] ? ' · ' + esc(f.u[0].l) + ' = ' + f0(f.u[0].g) + ' g' : ''}</span></span><span class="r num">${f0(f.n.kcal)}${ketoBadge(f.n, f.fibInclus)}</span></button>`).join('')}</div>`;
    body.onclick = e => {
      const a = e.target.closest('[data-id]'); if (a) return openCreateFood(S.mesAliments.find(f => f.id === a.dataset.id));
      const p = e.target.closest('[data-p]'); if (p) return openFood(DB.perso.find(f => f.id === p.dataset.p), { meal: defaultMeal(), date: iso() });
    };
  });
}
function openRepasList() {
  openSheet('Repas enregistrés', body => {
    body.innerHTML = S.repas.length ? `<div class="card meal">${S.repas.map(r => { const t = sumEntries(r.items); return `<div class="item"><span class="t"><b>${esc(r.nom)}</b><span>${r.items.map(i => esc(i.nom)).join(', ')}</span></span><span class="r num">${f0(t.kcal)}<small>G.n. ${f1(t.net)} g</small></span><button class="iconbtn" data-del="${r.id}" aria-label="Supprimer">✕</button></div>`; }).join('')}</div>`
      : '<p class="muted just">Aucun repas enregistré. Dans le journal, touchez « ••• » à côté d\'un repas puis « Enregistrer comme repas ».</p>';
    body.onclick = e => { const d = e.target.closest('[data-del]'); if (d && confirm('Supprimer ce repas enregistré ?')) { del('repas', r => r.id === d.dataset.del); save(); renderSheet(); } };
  });
}

/* ---------------------------------------------------------- Garmin */
const API = 'api/sync';
const shortcutUrl = () => `${location.origin}/${API}?what=garmin&code=${encodeURIComponent(R().syncCode)}`;
const RACCOURCI = 'Carnet Céto';
let attenteSante = 0;
function lancerRaccourci() { attenteSante = Date.now(); location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent(RACCOURCI); }
async function copier(txt, ok) { try { await navigator.clipboard.writeText(txt); toast(ok, 2600); } catch (e) { prompt('Copiez ce texte :', txt); } }
function openGarmin() {
  openSheet('Apple Santé', body => {
    const r = R(), info = S.syncInfo || {}, d = iso();
    const pj = S.poids.filter(p => p.d === d).sort((x, y) => (y.h || '').localeCompare(x.h || ''))[0];
    const recu = info.garmin ? new Date(info.garmin).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const etape = Math.min(5, Math.max(0, r.santeEtape || 0));
    const B = (txt, attr, cls = '') => `<button class="btn small ${cls}" ${attr}>${txt}</button>`;
    const etapes = [
      ['Autoriser Garmin à écrire dans Santé', `<ol class="pas">
        <li>Ouvrez <b>Garmin Connect</b>.</li>
        <li>Onglet <b>Plus</b> (en bas à droite) → <b>Paramètres</b> → <b>Applications connectées</b> → <b>Apple Health</b>.</li>
        <li>Touchez <b>Paramètres Apple Health</b> → <b>Accès aux données et appareils</b> → <b>Connect</b>.</li>
        <li>Activez <b>Poids</b> et <b>Énergie active</b> (ou « Tout activer »).</li></ol>
        <p class="small muted just">Revenez ensuite ici : balayez vers le haut depuis le bas de l'écran, marquez une pause, puis touchez Carnet Céto.</p>`],
      ['Créer le raccourci « Carnet Céto »', `<div class="row wrap" style="gap:8px;margin-bottom:10px">${B('Copier le nom', 'data-cp="nom"', 'primary')}${B('Ouvrir Raccourcis', 'data-open-sc')}</div>
        <ol class="pas">
        <li>Dans l'app <b>Raccourcis</b>, onglet <b>Raccourcis</b>, touchez <b>+</b> en haut à droite.</li>
        <li>Touchez le titre <b>Nouveau raccourci</b> en haut de l'écran → <b>Renommer</b>, collez le nom, puis <b>OK</b>.</li>
        <li>Laissez cet écran ouvert et revenez ici pour l'étape suivante.</li></ol>
        <p class="small muted just">Le nom doit être exactement « Carnet Céto » : c'est lui que l'app utilise pour lancer le raccourci. Ajoutez les actions une par une avec la barre de recherche ; n'utilisez pas la zone « Décrivez une modification », qui fait composer le raccourci par l'iPhone avec des réglages inadaptés.</p>`],
      ['Envoyer la pesée du jour (2 actions)', `<p class="small"><b>Action 1</b></p><ol class="pas">
        <li>Touchez la barre de recherche en bas, tapez <b>échantillons</b> et choisissez <b>Rechercher des échantillons de santé</b>.</li>
        <li>Dans le bloc : type <b>Poids</b>. Filtre <b>Date de début</b> · <b>est aujourd'hui</b> (touchez « Ajouter un filtre » s'il n'y est pas).</li>
        <li><b>Trier par</b> : Date de début · <b>Ordre</b> : le plus récent en premier · activez <b>Limite</b> et laissez <b>1</b>.</li></ol>
        <p class="small"><b>Action 2</b></p>
        <div class="row wrap" style="gap:8px;margin-bottom:8px">${B('Copier l\'adresse « pesée »', 'data-cp="p"', 'primary')}</div><ol class="pas">
        <li>Ajoutez l'action <b>Obtenir le contenu de l'URL</b>.</li>
        <li>Touchez le champ d'adresse (s'il contient déjà une bulle, touchez-la puis <b>Effacer</b>) et <b>collez</b>.</li>
        <li>Sans rien taper, touchez au-dessus du clavier la bulle <b>Échantillons de santé</b>. Touchez la bulle insérée et choisissez <b>Valeur</b>.</li></ol>`],
      ['Envoyer l\'énergie active du jour (3 actions)', `<p class="small just"><b>Action 3</b> · de nouveau <b>Rechercher des échantillons de santé</b> : type <b>Énergie active</b> (parfois affiché « Active Calories »), filtre <b>Date de début · est aujourd'hui</b>, <b>Limite désactivée</b>. Si le filtre indique « est dans les derniers… jours », touchez ces mots et choisissez <b>est aujourd'hui</b>.</p>
        <p class="small just"><b>Action 4</b> · <b>Calculer l'opération</b> (« Calculer les statistiques » sur certaines versions d'iOS) : choisissez <b>Somme</b>. Le bloc doit indiquer « Somme de Échantillons de Santé ».</p>
        <p class="small"><b>Action 5</b></p>
        <div class="row wrap" style="gap:8px;margin-bottom:8px">${B('Copier l\'adresse « activité »', 'data-cp="k"', 'primary')}</div><ol class="pas">
        <li>Ajoutez <b>Obtenir le contenu de l'URL</b>, touchez le champ d'adresse (effacez la bulle éventuelle) et <b>collez</b>.</li>
        <li>Touchez au-dessus du clavier la bulle grise du calcul (« Résultat du calcul » ou « Statistiques », même icône que l'action Calculer).</li>
        <li>L'adresse doit finir par <b>&amp;k=</b> suivi de cette bulle : sans elle, rien n'est envoyé.</li></ol>
        <p class="small muted just">Supprimez toute action <b>Afficher</b> ajoutée au raccourci (touchez sa croix) : elle ouvre une fenêtre et bloque l'automatisation.</p>`],
      ['Tester', `<ol class="pas">
        <li>Dans Raccourcis, touchez <b>▶︎</b> en bas de l'écran. La première fois, l'iPhone demande l'accès à Santé : touchez <b>Autoriser</b> (Poids et Énergie active).</li>
        <li>Revenez ici : la ligne « Aujourd'hui » en haut de cette fenêtre affiche la pesée et l'énergie active reçues.</li>
        <li>Si l'iPhone répond « Impossible de trouver le raccourci « Carnet Céto » », le raccourci porte encore un autre nom : renommez-le (étape 2).</li></ol>
        <div class="row wrap" style="gap:8px">${B('Lancer le raccourci depuis Carnet Céto', 'data-run', 'primary')}</div>
        <p class="small muted just" style="margin-top:8px">Sans pesée ni séance aujourd'hui, rien ne s'affiche : c'est normal. Pesez-vous ou synchronisez la montre, ouvrez Garmin Connect, puis relancez.</p>`],
      ['Automatiser', `<ol class="pas">
        <li>Raccourcis → onglet <b>Automatisation</b> → <b>+</b> (ou « Nouvelle automatisation »).</li>
        <li>Choisissez <b>App</b> → <b>Choisir</b> → <b>Garmin Connect</b> → OK.</li>
        <li>Cochez <b>Est fermée</b>, décochez <b>Est ouverte</b>, choisissez <b>Exécuter immédiatement</b> → <b>Suivant</b> → <b>Carnet Céto</b>.</li></ol>
        <p class="small muted just">Chaque fois que vous quittez Garmin Connect après une pesée ou une séance, les données partent vers Carnet Céto. L'iPhone est alors déverrouillé, condition imposée par Apple pour lire Santé.</p>
        <label class="field" style="margin-top:8px"><span>Énergie active de la journée</span><select class="input" id="sgj">
          <option value="budget" ${r.garminJourMode === 'budget' ? 'selected' : ''}>Ajoutée à mon budget calorique</option>
          <option value="info" ${r.garminJourMode !== 'budget' ? 'selected' : ''}>Affichée seulement</option></select></label>`],
    ];
    const [titre, contenu] = etapes[etape];
    body.innerHTML = `<div class="card sante-etat" style="box-shadow:none;background:var(--card2)">
        <div class="row between"><b>Aujourd'hui</b><span class="small">${pj || S.garminJours[d] != null ? [pj ? f1(pj.kg) + ' kg' : '', S.garminJours[d] != null ? f0(S.garminJours[d]) + ' kcal actives' : ''].filter(Boolean).join(' · ') : 'rien reçu pour l\'instant'}</span></div>
        <div class="small muted" style="margin-top:4px">${r.syncCode ? (recu ? 'Dernière réception de Santé : ' + esc(recu) : 'Aucune donnée reçue de Santé pour l\'instant') : 'Code de synchronisation absent : saisissez-le plus bas.'}</div>
        <div class="row wrap" style="gap:8px;margin-top:10px">${r.santeOk ? B('Importer depuis Santé', 'data-run', 'primary') : ''}${B('Actualiser', 'id="gnow"', r.santeOk ? '' : 'primary')}</div>
      </div>
      <p class="small just" style="margin:12px 0">Apple réserve la lecture directe de Santé aux apps de l'App Store. Carnet Céto passe donc par l'app <b>Raccourcis</b> d'Apple, qui lit votre pesée et votre énergie active puis les envoie ici. À installer une seule fois.</p>
      <div class="card assistant">
        <div class="row between"><span class="small muted">Étape ${etape + 1} sur ${etapes.length}</span><span class="dots">${etapes.map((_, i) => `<i class="${i === etape ? 'on' : i < etape ? 'ok' : ''}"></i>`).join('')}</span></div>
        <h3 style="margin:6px 0 10px">${titre}</h3>${contenu}
        <div class="row between" style="margin-top:14px">${etape ? B('‹ Précédent', 'data-step="-1"', 'ghost') : '<span></span>'}${etape < etapes.length - 1 ? B('C\'est fait, suivant ›', 'data-step="1"', 'primary') : B('Terminer', 'data-fin', 'primary')}</div>
      </div>
      <details class="small"><summary><b>En cas de problème</b></summary><ul class="just" style="padding-left:18px">
        <li><b>Rien n'arrive</b> : ouvrez Garmin Connect pour qu'il synchronise la balance ou la montre avec Santé, puis relancez le raccourci.</li>
        <li><b>Message « code de synchro refusé »</b> : recopiez les deux adresses depuis les étapes 3 et 4 et collez-les à nouveau dans les actions 2 et 5.</li>
        <li><b>L'activité arrive mais pas le poids</b> : dans l'action 1, vérifiez le type Poids et l'ordre « le plus récent en premier » ; dans l'action 2, la bulle doit indiquer <i>Valeur</i>.</li>
        <li><b>Accès à Santé refusé</b> : app Santé → votre photo en haut à droite → rubrique Confidentialité → Apps → <b>Raccourcis</b> → activez Poids et Énergie active.</li></ul></details>
      <details class="small"><summary><b>Code de synchronisation</b></summary>
        <label class="field" style="margin-top:8px"><span>Le même sur l'iPhone et l'iPad</span><input class="input" id="gcode" value="${esc(r.syncCode)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label></details>
      <details class="small"><summary><b>Autres moyens : saisie express, fichier CSV</b></summary>
      <div class="grid-f" style="margin-top:10px"><label class="field"><span>Poids du matin (kg)</span><input class="input" inputmode="decimal" id="gw"></label>
      <label class="field"><span>Calories actives de la séance</span><input class="input" inputmode="numeric" id="gk"></label></div>
      <button class="btn block" id="gsave">Enregistrer pour aujourd'hui</button>
      <p class="small just" style="margin-top:12px">Historique Garmin Connect : sur connect.garmin.com, Activités → Toutes les activités → « Exporter en CSV ». Date, titre, durée et calories sont reconnus.</p>
      <label class="btn block ghost" style="text-align:center">Choisir un fichier CSV<input type="file" accept=".csv,text/csv" id="gcsv" hidden></label></details>`;
    const garder = () => { sheetStack[sheetStack.length - 1].keepScroll = true; renderSheet(); };
    const code = $('#gcode', body);
    code.onchange = () => { R().syncCode = code.value.trim(); save({ noSync: true }); garder(); };
    $('#gnow', body).onclick = async () => { const m = await syncNow(true); toast(m, 3500); if (sheetStack.length) garder(); };
    const sgj = $('#sgj', body); if (sgj) sgj.onchange = () => { R().garminJourMode = sgj.value; R()._t = Date.now(); save(); render(); };
    $('#gsave', body).onclick = () => applyGarminText(`poids=${$('#gw', body).value} kcal_actives=${$('#gk', body).value} date=${iso()}`, true);
    $('#gcsv', body).onchange = async e => { const f = e.target.files[0]; if (f) importCsv(await f.text()); };
    body.onclick = e => {
      const st = e.target.closest('[data-step]'); if (st) { R().santeEtape = etape + +st.dataset.step; save({ noSync: true }); sheetStack[sheetStack.length - 1].keepScroll = false; renderSheet(); $('#sheetBody').scrollTop = 0; return; }
      if (e.target.closest('[data-fin]')) { R().santeOk = true; R().santeEtape = 0; save({ noSync: true }); toast('Connexion à Santé enregistrée'); return garder(); }
      if (e.target.closest('[data-run]')) { if (!R().syncCode) return toast('Saisissez d\'abord le code de synchronisation.'); return lancerRaccourci(); }
      if (e.target.closest('[data-open-sc]')) { location.href = 'shortcuts://'; return; }
      const cp = e.target.closest('[data-cp]');
      if (cp) {
        const k = cp.dataset.cp;
        if (k === 'nom') return copier(RACCOURCI, 'Nom copié : Carnet Céto');
        if (!R().syncCode) return toast('Saisissez d\'abord le code de synchronisation (en bas de cette fenêtre).');
        return copier(shortcutUrl() + '&' + k + '=', k === 'p' ? 'Adresse « pesée » copiée' : 'Adresse « activité » copiée');
      }
    };
  });
}

/* ---------------------------------------------------------- synchronisation (relais Vercel) */
async function api(what, opts = {}) {
  const r = await fetch(`${API}?what=${what}&code=${encodeURIComponent(R().syncCode)}`, { cache: 'no-store', ...opts });
  if (r.status === 401) throw new Error('code de synchro refusé');
  if (r.status === 503) throw new Error('le stockage de synchro n\'est pas encore activé sur Vercel');
  if (!r.ok) throw new Error('relais indisponible (' + r.status + ')');
  return r.json();
}
function mergeGarminDoc(doc) {
  if (!doc) return 0;
  let n = 0;
  for (const p of doc.poids || []) {
    const id = 'g-' + p.d + '-' + (p.h || '');
    if (S.tomb[id] || S.poids.some(x => x.id === id || (x.d === p.d && Math.abs(x.kg - p.kg) < 0.05))) continue;
    S.poids.push({ id, d: p.d, h: p.h || '', kg: p.kg, src: 'Garmin (via Santé)' }); n++;
  }
  for (const x of doc.seances || []) {
    if (!(x.kcal > 0)) continue;
    const id = 'gs-' + x.d + '-' + (x.h || '') + '-' + norm(x.nom).slice(0, 24);
    if (S.tomb[id]) continue;
    const old = S.exercices.find(e => e.id === id);
    const rec = { id, d: x.d, h: x.h, nom: traduireSport(x.nom), kcal: x.kcal, min: x.min, src: 'Garmin (via Santé)' };
    if (!old) { S.exercices.push(rec); n++; }
    else if (old.kcal !== rec.kcal || old.min !== rec.min) { Object.assign(old, rec, { t: 0 }); n++; }
  }
  for (const [d, k] of Object.entries(doc.jours || {})) if (S.garminJours[d] !== k) { S.garminJours[d] = k; n++; }
  return n;
}
function traduireSport(t) {
  const m = { running: 'Course à pied', walking: 'Marche', hiking: 'Randonnée', cycling: 'Vélo', 'traditional strength training': 'Renforcement musculaire', 'functional strength training': 'Renforcement fonctionnel', 'high intensity interval training': 'Fractionné (HIIT)', 'stair climbing': 'Escaliers', stairs: 'Escaliers', yoga: 'Yoga', golf: 'Golf', swimming: 'Natation', 'mixed cardio': 'Cardio', other: 'Activité' };
  const k = String(t || '').toLowerCase().replace(/^hkworkoutactivitytype/, '').trim();
  return m[k] || (t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Séance Garmin');
}
function mergeArr(a, b, tomb) {
  const m = new Map();
  for (const x of a) if (x.id) m.set(x.id, x);
  for (const x of b || []) { if (!x.id) continue; const o = m.get(x.id); if (!o || (x.t || 0) > (o.t || 0)) m.set(x.id, x); }
  return [...m.values()].filter(x => !tomb[x.id]);
}
function mergeEtat(remote) {
  if (!remote || remote.format !== 'carnet-ceto') return 0;
  const before = JSON.stringify([S.journal.length, S.poids.length, S.exercices.length, S.cetones.length]);
  S.tomb = Object.assign({}, remote.tomb || {}, S.tomb);
  for (const k of SYNCED) S[k] = k === 'jeunes' ? mergeJeunes(S[k], Array.isArray(remote[k]) ? remote[k] : [], S.tomb) : mergeArr(S[k], remote[k], S.tomb);
  normaliserJeunes();
  if ((remote.reglages?._t || 0) > (S.reglages._t || 0)) { const code = S.reglages.syncCode; Object.assign(S.reglages, remote.reglages, { syncCode: code }); }
  for (const [d, v] of Object.entries(remote.eau || {})) S.eau[d] = Math.max(S.eau[d] || 0, v);
  for (const [d, v] of Object.entries(remote.notes || {})) if (!S.notes[d]) S.notes[d] = v;
  S.garminJours = Object.assign({}, remote.garminJours || {}, S.garminJours);
  if (remote.seancesPerso?.length && !S.seancesPerso.length) S.seancesPerso = remote.seancesPerso;
  S.onboarded = true;
  return before !== JSON.stringify([S.journal.length, S.poids.length, S.exercices.length, S.cetones.length]) ? 1 : 0;
}
function etatPourEnvoi() { const { recents, syncInfo, ...rest } = S; return { format: 'carnet-ceto', version: 1, ...rest }; }

let pushTimer = null, syncing = false, lastPull = 0;
function schedulePush() {
  if (!R().syncCode) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow(false).catch(() => {}), 8000);
}
async function syncNow(manual) {
  if (!R().syncCode) return 'Indiquez d\'abord le code de synchro.';
  if (!navigator.onLine) return 'Pas de réseau : la synchro se fera plus tard.';
  if (syncing) return 'Synchro déjà en cours.';
  syncing = true;
  try {
    const [g, e] = await Promise.all([api('garmin'), api('etat')]);
    mergeEtat(e.doc);
    enrichirDonnees();
    const n = mergeGarminDoc(g.doc);
    S.syncInfo = { ...S.syncInfo, garmin: g.doc?.maj || S.syncInfo?.garmin, etat: new Date().toISOString() };
    stamp();
    await api('etat', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(etatPourEnvoi()) });
    save({ noSync: true }); lastPull = Date.now();
    if (!$('#sheet').hidden && sheetStack.length && !manual) { /* ne pas perturber une saisie en cours */ } else render();
    return n ? `Synchro faite : ${n} nouvelle(s) donnée(s) Garmin.` : 'Synchro faite : tout est à jour.';
  } catch (err) {
    return 'Synchro impossible : ' + err.message;
  } finally { syncing = false; }
}

function applyGarminText(t, manual = false) {
  const get = k => { const m = String(t).match(new RegExp(k + '\\s*[=:]\\s*([^\\n;]*?)(?=\\s+\\w+\\s*[=:]|[\\n;]|$)', 'i')); return m ? m[1].trim() : ''; };
  const dm = get('date').match(/(\d{4})-(\d{2})-(\d{2})|(\d{2})\/(\d{2})\/(\d{4})/);
  const d = dm ? (dm[1] ? `${dm[1]}-${dm[2]}-${dm[3]}` : `${dm[6]}-${dm[5]}-${dm[4]}`) : iso();
  const kg = num(get('poids')), kc = num(get('kcal_actives') || get('kcal'));
  const done = [];
  if (kg > 20 && kg < 400) {
    if (!S.poids.some(p => p.d === d && Math.abs(p.kg - kg) < 0.05)) { S.poids.push({ id: uid(), d, h: nowHM(), kg, src: manual ? 'saisie' : 'Garmin via Santé' }); done.push(f1(kg) + ' kg'); }
  }
  if (kc >= 0 && !isNaN(kc)) {
    const id = 'garmin-' + d;
    S.exercices = S.exercices.filter(x => x.id !== id);
    if (kc > 0) { S.exercices.push({ id, d, nom: 'Calories actives Garmin', kcal: Math.round(kc), min: null, src: 'Garmin via Santé' }); done.push(f0(kc) + ' kcal actives'); }
  }
  save(); render();
  toast(done.length ? 'Importé : ' + done.join(' et ') : 'Aucune donnée reconnue dans le texte collé.', 3000);
  if (done.length) closeAll();
}

/* ---------------------------------------------------------- import / export */
function openDonnees() {
  openSheet('Données', body => {
    const n = S.journal.length, np = S.poids.length;
    body.innerHTML = `<p class="just">Vos données restent sur cet appareil : ${n} lignes de journal, ${np} pesées, ${S.exercices.length} séances, ${S.cetones.length} relevés, ${S.jeunes.length} jeûnes. Pour passer de l'iPhone à l'iPad, exportez la sauvegarde puis importez-la sur l'autre appareil (AirDrop, iCloud Drive ou Google Drive).</p>
      <h3 style="margin:14px 0 8px">Importer</h3>
      <label class="btn primary block" style="text-align:center">Importer une sauvegarde (.json) ou un CSV<input type="file" accept=".json,application/json,.csv,text/csv" id="dimp" hidden></label>
      <p class="small muted just">Le fichier « import-carnet-ceto.json » préparé depuis vos fichiers de suivi (dossier Santé du Drive) contient votre historique de poids, votre journal depuis le 15 septembre, vos séances et vos relevés de cétonémie. Les données déjà présentes sont conservées ; les doublons sont ignorés.</p>
      <h3 style="margin:18px 0 8px">Sauvegarder</h3>
      <button class="btn block" id="dexp">Exporter la sauvegarde complète (.json)</button>
      <button class="btn block ghost" style="margin-top:10px" id="dcsv">Exporter le journal (.csv, pour Excel)</button>
      <h3 style="margin:18px 0 8px">Zone sensible</h3>
      <button class="btn danger block" id="dreset">Effacer toutes les données de cet appareil</button>`;
    $('#dimp').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const txt = await f.text();
      if (/\.csv$/i.test(f.name) || !txt.trim().startsWith('{')) return importCsv(txt);
      try { importJson(JSON.parse(txt)); } catch (err) { toast('Fichier illisible : ' + err.message, 4000); }
    };
    $('#dexp').onclick = () => shareFile(`carnet-ceto-${iso()}.json`, JSON.stringify({ format: 'carnet-ceto', version: 1, exporte: new Date().toISOString(), ...S }), 'application/json');
    $('#dcsv').onclick = () => {
      const head = 'Date;Heure;Repas;Aliment;Quantité (g);kcal;Protéines (g);Lipides (g);Glucides (g);Glucides nets (g);Fibres (g)';
      const lines = S.journal.slice().sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h)).map(e => [e.d, e.h || '', mealName(e.repas), '"' + String(e.nom).replace(/"/g, '""') + '"', f1(e.g), f1(e.n.kcal), f2(e.n.p), f2(e.n.f), f2(e.n.c), f2(netC(e.n, e.fibInclus)), f2(e.n.fib)].join(';'));
      shareFile(`journal-carnet-ceto-${iso()}.csv`, '﻿' + [head, ...lines].join('\n'), 'text/csv');
    };
    $('#dreset').onclick = () => { if (confirm('Effacer définitivement toutes les données de cet appareil ? Exportez d\'abord une sauvegarde.') && confirm('Confirmez l\'effacement.')) { localStorage.removeItem(KEY); S = load(); closeAll(); go('accueil'); } };
  });
}
async function shareFile(name, content, type) {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
/* Historique personnel : déposé avec le serveur de l'app, chiffré (AES-GCM, clé dérivée du code personnel
   par PBKDF2) et remis uniquement sur présentation du code. Il ne figure pas dans le dépôt public. */
async function lireHistorique(code) {
  const r = await fetch('api/historique', { cache: 'no-store', headers: { 'x-sync-code': code } });
  if (r.status === 401) throw new Error('code');
  if (r.status === 404) throw new Error('absent');
  if (!r.ok) throw new Error('réseau');
  const buf = new Uint8Array(await r.arrayBuffer());
  const salt = buf.slice(0, 16), iv = buf.slice(16, 28), ct = buf.slice(28);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct); } catch (e) { throw new Error('code'); }
  // contenu compressé (gzip) : les micronutriments sont recalculés sur l'appareil à partir des fiches aliments
  const txt = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(txt);
}
let restaurationEnCours = false;
async function restaurerHistorique(code, silencieux) {
  if (restaurationEnCours) return false;
  restaurationEnCours = true;
  try {
    const j = await lireHistorique(code);
    if (!j.reglages) j.reglages = {};
    j.reglages.syncCode = code;
    importJson(j, { auto: true, hid: j.exporte || 'v1' });
    return true;
  } catch (e) {
    if (!silencieux) toast(e.message === 'code' ? 'Code personnel incorrect.' : e.message === 'absent' ? 'Aucun historique déposé pour cette app.' : 'Pas de réseau : réessayez dans un instant.', 3500);
    return false;
  } finally { restaurationEnCours = false; }
}
function importJson(j, opts = {}) {
  if (j.format !== 'carnet-ceto') return toast('Ce fichier n\'est pas une sauvegarde Carnet Céto.');
  const byKey = (arr, add, key) => { const seen = new Set(arr.map(key)); let n = 0; for (const x of add || []) { if (!seen.has(key(x))) { arr.push(x); seen.add(key(x)); n++; } } return n; };
  const nj = byKey(S.journal, j.journal, x => x.id || x.d + x.nom + x.g);
  const np = byKey(S.poids, (j.poids || []).map(p => ({ id: p.id || 'p-' + p.d + '-' + (p.h || ''), ...p })), x => x.id || x.d + x.h);
  const ne = byKey(S.exercices, j.exercices, x => x.id || x.d + x.nom);
  const nk = byKey(S.cetones, (j.cetones || []).map(k => ({ id: k.id || 'k-' + k.d + '-' + (k.h || ''), ...k })), x => x.id || x.d + x.h);
  const nje = byKey(S.jeunes, (Array.isArray(j.jeunes) ? j.jeunes : []).filter(x => x && typeof x === 'object').map(x => ({ ...x, id: x.id != null ? String(x.id) : 'je-' + hash(String(x.debut)) })).filter(x => jValide(x) && !S.tomb[x.id]), x => x.id);
  normaliserJeunes();
  byKey(S.mesAliments, j.mesAliments, x => x.id);
  byKey(S.repas, j.repas, x => x.id);
  if (j.recents && !S.recents.length) S.recents = j.recents;
  if (j.eau) S.eau = Object.assign({}, j.eau, S.eau);
  if (j.notes) S.notes = Object.assign({}, j.notes, S.notes);
  if (j.seancesPerso?.length) S.seancesPerso = j.seancesPerso;
  if (j.reglages) {
    if (opts.auto) { if (!S.onboarded || !R()._t || R()._t <= 1) Object.assign(S.reglages, j.reglages); else R().syncCode = j.reglages.syncCode || R().syncCode; }
    else if (!S.onboarded || confirm('Remplacer aussi vos objectifs et réglages par ceux du fichier ?')) Object.assign(S.reglages, j.reglages);
  }
  if (opts.hid) S.histo = opts.hid;
  enrichirDonnees();
  if (!S.recents.length) rebuildRecents();
  S.onboarded = true; save({ noSync: true }); closeAll(); go('accueil');
  if (opts.auto) { toast(nj + np + ne + nk ? `Historique installé : ${nj} aliments, ${np} pesées, ${ne} séances, ${nk} relevés.` : 'Historique déjà à jour.', 4500); if (R().syncCode) syncNow(false); return; }
  if (R().syncCode) syncNow(false).then(m => toast(m, 3500));
  toast(`Import : ${nj} aliments du journal, ${np} pesées, ${ne} séances, ${nk} relevés${nje ? `, ${nje} jeûne${nje > 1 ? 's' : ''}` : ''}.`, 4500);
}
/* Aliments déjà notés pour ce repas : les plus fréquents sur 90 jours, puis les plus récents. */
function habitudesRepas(meal) {
  const lim = iso(new Date(Date.now() - 90 * 864e5)), par = new Map();
  for (const e of S.journal) {
    if (e.repas !== meal || e.d < lim) continue;
    const id = e.foodRef?.id || e.foodId; if (!id) continue;
    const x = par.get(id) || { n: 0, d: '', e: null }; x.n++;
    if ((e.d + (e.h || '')) > x.d) { x.d = e.d + (e.h || ''); x.e = e; }
    par.set(id, x);
  }
  const out = [];
  for (const x of [...par.values()].sort((a, b) => b.n - a.n || b.d.localeCompare(a.d))) {
    const f = foodPour(x.e); if (!f) continue;
    out.push({ food: f, n: x.n, last: { g: x.e.g, qte: x.e.qte, unite: x.e.unite } });
    if (out.length >= 25) break;
  }
  return out;
}
function rebuildRecents() {
  const seen = new Set();
  for (const e of S.journal.slice().sort((a, b) => (b.d + (b.h || '')).localeCompare(a.d + (a.h || '')))) {
    const ref = e.foodRef?.id || e.foodId; if (!ref || seen.has(ref)) continue;
    const f = foodPour(e); if (!f) continue;
    seen.add(f.id); S.recents.push({ food: { src: f.src, id: f.id, nom: f.nom, marque: f.marque, n: f.n, u: f.u, fibInclus: f.fibInclus }, last: { g: e.g, qte: e.qte, unite: e.unite } });
    if (S.recents.length >= 60) break;
  }
}
function importCsv(txt) {
  const lines = txt.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return toast('CSV vide.');
  const sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
  const split = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(s => s.trim()); };
  const head = split(lines[0]).map(norm);
  const col = (...keys) => head.findIndex(h => keys.some(k => h.includes(k)));
  const cDate = col('date'), cKcal = col('calorie'), cTitre = col('titre', 'title', 'type d activite', 'activity type'), cPoids = col('poids', 'weight'), cDur = col('duree', 'time', 'temps');
  const toIso = s => { s = String(s); let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`; m = s.match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; const d = new Date(s); return isNaN(d) ? null : iso(d); };
  let na = 0, nw = 0;
  for (const l of lines.slice(1)) {
    const c = split(l), d = cDate >= 0 ? toIso(c[cDate]) : null; if (!d) continue;
    if (cPoids >= 0) { const kg = num(c[cPoids]); if (kg > 20 && kg < 400 && !S.poids.some(p => p.d === d && Math.abs(p.kg - kg) < 0.05)) { S.poids.push({ id: uid(), d, h: '', kg, src: 'CSV Garmin' }); nw++; } }
    else if (cKcal >= 0) {
      const kc = num(String(c[cKcal]).replace(/\s/g, '')), nom = cTitre >= 0 ? c[cTitre] : 'Activité Garmin';
      const id = 'csv-' + d + '-' + norm(nom).slice(0, 20);
      if (kc > 0 && !S.exercices.some(x => x.id === id)) { let min = null; if (cDur >= 0) { const p = String(c[cDur]).split(':').map(Number); min = p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p.length === 2 ? p[0] + p[1] / 60 : null; } S.exercices.push({ id, d, nom, kcal: Math.round(kc), min: min ? Math.round(min) : null, src: 'CSV Garmin' }); na++; }
    }
  }
  save(); render(); closeAll();
  toast(`CSV : ${na} activités, ${nw} pesées importées.` + (na + nw ? '' : ' Colonnes « Date » et « Calories » ou « Poids » introuvables.'), 4000);
}

/* ---------------------------------------------------------- réglages et à propos */
/* ---------------------------------------------------------- rappels de repas (notifications) */
const RAPPEL_DEFAUT = { petitdej: 10, dejeuner: 14, diner: 21 };
const RAPPEL_REPAS = ['petitdej', 'dejeuner', 'diner'];
const rappelsHeures = () => Object.assign({}, RAPPEL_DEFAUT, R().rappels || {});
const pushDispo = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const modeApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const appareilIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const nomAppareil = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : appareilIOS() ? 'iPad' : 'navigateur';
async function rappelsApi(what, body, extra = '') {
  const r = await fetch(`api/rappels?what=${what}&code=${encodeURIComponent(R().syncCode)}${extra}`, body === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('code de synchro refusé');
  if (!r.ok || j.ok === false) throw new Error(j.erreur || 'relais indisponible (' + r.status + ')');
  return j;
}
const b64u = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0));
const memeCle = (buf, cle) => { if (!buf) return true; const a = new Uint8Array(buf), b = b64u(cle); return a.length === b.length && a.every((x, i) => x === b[i]); };
let cleVapid = '';
async function chargerCle() {
  if (!cleVapid) cleVapid = (await rappelsApi('cle')).cle;
  return cleVapid;
}
async function abonnementActuel() {
  if (!pushDispo()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
async function activerRappels() {
  // la demande d'autorisation doit partir directement du geste (exigence de Safari)
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'notifications refusées' : 'autorisation non accordée');
  const reg = await navigator.serviceWorker.ready;
  const cle = await chargerCle();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !memeCle(sub.options?.applicationServerKey, cle)) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(cle) });
  await rappelsApi('abonner', { sub: sub.toJSON(), heures: rappelsHeures(), appareil: nomAppareil() });
  R().rappelsActifs = true; save({ noSync: true });
}
function ouvrirRappel(meal) {
  if (!MEALS.some(m => m.id === meal)) return;
  closeAll(); go('journal', { date: iso() });
  openSearch(meal, iso());
}
function openRappels() {
  openSheet('Rappels de repas', body => {
    const h = rappelsHeures();
    const choix = v => `<option value="" ${v == null ? 'selected' : ''}>Pas de rappel</option>` + Array.from({ length: 17 }, (_, i) => i + 6)
      .map(x => `<option value="${x}" ${v === x ? 'selected' : ''}>entre ${x} h et ${x + 1} h</option>`).join('');
    body.innerHTML = `<div class="card rp-etat" id="rpst"><p class="small muted" style="margin:0">Vérification…</p></div>
      <h3 style="margin:16px 0 6px">Quand me le rappeler</h3>
      <p class="small muted just" style="margin:0 0 10px">Le rappel n'arrive que si le repas n'est pas encore noté dans le journal du jour, et jamais pendant un jeûne en cours. Touchez la notification pour ouvrir directement la recherche d'aliments de ce repas.</p>
      ${RAPPEL_REPAS.map(m => `<label class="field"><span>${mealName(m)}</span><select class="input" data-rh="${m}">${choix(h[m])}</select></label>`).join('')}
      <details class="tip small just"><summary><b>Bon à savoir</b></summary>
        <p>Les notifications sont envoyées par le relais Vercel de l'application, à l'heure de Paris. Elles fonctionnent sur iPhone et iPad avec iOS 16.4 ou plus récent, uniquement depuis l'app ouverte par son icône sur l'écran d'accueil.</p>
        <p>Le journal doit être synchronisé (code de synchronisation saisi) pour que le relais sache quels repas sont déjà notés. L'heure du rappel est un créneau d'une heure : la planification gratuite de Vercel ne garantit pas la minute exacte.</p>
        <p>Pour couper le son ou masquer les notifications : Réglages de l'iPhone, Notifications, Carnet Céto.</p></details>`;
    const st = $('#rpst', body);
    const B = (txt, attr, cls = '') => `<button class="btn small ${cls}" ${attr}>${txt}</button>`;
    const ligne = (ic, txt, btns = '') => `<p style="margin:0" class="just">${ic ? `<b>${ic}</b> ` : ''}${txt}</p>${btns ? `<div class="row wrap" style="gap:8px;margin-top:10px">${btns}</div>` : ''}`;
    async function etat() {
      if (!R().syncCode) return st.innerHTML = ligne('', 'Les rappels passent par le relais de synchronisation. Saisissez d\'abord votre code dans Plus, Apple Santé et Garmin, rubrique « Code de synchronisation ».');
      if (!pushDispo()) {
        return st.innerHTML = appareilIOS() && !modeApp()
          ? ligne('', 'Safari n\'autorise les notifications que pour les apps installées sur l\'écran d\'accueil. Ouvrez Carnet Céto depuis son icône (pour l\'ajouter : bouton Partager, puis « Sur l\'écran d\'accueil »). iOS 16.4 ou plus récent est nécessaire.')
          : ligne('', 'Cet appareil ou ce navigateur ne prend pas en charge les notifications web.');
      }
      if (Notification.permission === 'denied') return st.innerHTML = ligne('', 'Les notifications sont bloquées pour Carnet Céto. Pour les autoriser : Réglages de l\'iPhone, Notifications, Carnet Céto, puis « Autoriser les notifications ».');
      const sub = await abonnementActuel().catch(() => null);
      st.innerHTML = sub && Notification.permission === 'granted'
        ? ligne('✓', 'Rappels activés sur cet appareil.', B('Envoyer une notification d\'essai', 'data-rp="test"') + B('Désactiver ici', 'data-rp="off"', 'ghost'))
        : ligne('', 'Les rappels ne sont pas activés sur cet appareil.', B('Activer les rappels', 'data-rp="on"', 'primary'));
    }
    etat();
    if (R().syncCode && pushDispo()) chargerCle().catch(() => {});
    st.onclick = async e => {
      const b = e.target.closest('[data-rp]'); if (!b) return;
      const k = b.dataset.rp; b.disabled = true;
      try {
        if (k === 'on') { await activerRappels(); toast('Rappels activés'); }
        if (k === 'test') { const sub = await abonnementActuel(); await rappelsApi('test', { endpoint: sub.endpoint }); toast('Notification d\'essai envoyée : elle arrive dans quelques secondes.', 3500); }
        if (k === 'off') { const sub = await abonnementActuel(); if (sub) { await rappelsApi('desabonner', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } R().rappelsActifs = false; save({ noSync: true }); toast('Rappels désactivés sur cet appareil'); }
      } catch (err) { toast('Impossible : ' + err.message, 4000); }
      b.disabled = false; etat();
    };
    const envoyerHeures = debounce(async () => {
      if (!R().syncCode) return;
      const sub = await abonnementActuel().catch(() => null);
      if (!sub) return toast('Heures enregistrées');
      try { await rappelsApi('reglages', { heures: rappelsHeures() }); toast('Heures des rappels mises à jour'); }
      catch (err) { toast('Enregistré sur l\'appareil ; relais injoignable (' + err.message + ')', 4000); }
    }, 600);
    $$('[data-rh]', body).forEach(sel => sel.onchange = () => {
      R().rappels = { ...rappelsHeures(), [sel.dataset.rh]: sel.value === '' ? null : Number(sel.value) };
      R()._t = Date.now(); save(); envoyerHeures();
    });
  });
}

function openReglages() {
  openSheet('Réglages', body => {
    const r = R();
    body.innerHTML = `<label class="field"><span>Thème</span><select class="input" id="rt">${[['auto', 'Automatique (comme l\'appareil)'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<option value="${v}" ${r.theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field row" style="gap:10px"><input type="checkbox" id="rpol" ${r.deduirePolyols ? 'checked' : ''}><span style="margin:0">Déduire les polyols des glucides nets</span></label>
      <p class="small muted just" style="margin-top:-6px">L'érythritol n'élève pratiquement pas la glycémie ; le maltitol, si. Laissez décoché si vous ne savez pas quel polyol contient le produit.</p>
      <label class="field"><span>Clé API USDA FoodData Central (gratuite)</span><input class="input" id="rkey" value="${esc(r.usdaKey)}" placeholder="DEMO_KEY par défaut" autocomplete="off"></label>
      <p class="small muted just" style="margin-top:-6px">La clé de démonstration est limitée à quelques requêtes par heure. Une clé personnelle s'obtient en une minute sur <a href="https://fdc.nal.usda.gov/api-guide" target="_blank" rel="noopener">fdc.nal.usda.gov/api-guide</a>.</p>
      <label class="field"><span>Écran affiché à l'ouverture</span><select class="input" id="rouv">
        <option value="journal" ${r.ouverture !== 'accueil' ? 'selected' : ''}>Journal</option>
        <option value="accueil" ${r.ouverture === 'accueil' ? 'selected' : ''}>Aujourd'hui (tableau de bord)</option></select></label>
      <label class="field"><span>Énergie active Garmin de la journée entière</span><select class="input" id="rgj">
        <option value="info" ${r.garminJourMode !== 'budget' ? 'selected' : ''}>Affichée seulement (seules les séances s'ajoutent au budget)</option>
        <option value="budget" ${r.garminJourMode === 'budget' ? 'selected' : ''}>Ajoutée au budget (le niveau d'activité hors sport passe alors à × 1)</option></select></label>
      <p class="small muted just" style="margin-top:-6px">L'énergie active de la journée inclut la marche et les pas, déjà couverts par votre niveau d'activité : l'additionner en plus compterait deux fois la même dépense. Le second choix évite ce double compte.</p>
      <button class="btn primary block" id="rs">Enregistrer</button>
      <p class="small muted" style="margin-top:16px">Version ${VERSION} · <button class="link" id="rupd">Rechercher une mise à jour</button></p>`;
    $('#rs').onclick = () => { r.theme = $('#rt').value; r.deduirePolyols = $('#rpol').checked; r.usdaKey = $('#rkey').value.trim(); r.garminJourMode = $('#rgj').value; r.ouverture = $('#rouv').value; r._t = Date.now(); save(); applyTheme(); render(); closeAll(); toast('Réglages enregistrés'); };
    $('#rupd').onclick = () => { checkUpdate(true); };
  });
}
function openAPropos() {
  openSheet('Sources et méthode', body => {
    body.innerHTML = `<div class="just small">
      <p><b>Glucides nets.</b> Selon le règlement européen INCO n° 1169/2011, les « glucides » d'une étiquette européenne sont les glucides métabolisés, polyols compris, fibres exclues : ils sont donc déjà nets. Les tables américaines (USDA) comptent les fibres dans les glucides : l'application les retire. Les polyols peuvent être déduits en option.</p>
      <p><b>Aliments.</b> Votre table personnelle (fichier de suivi, dossier Santé) ; la <a href="https://doi.org/10.57745/RDMHWY" target="_blank" rel="noopener">table Ciqual 2025 de l'Anses</a> (3 484 aliments, Licence Ouverte), intégrée et utilisable hors ligne ; <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> pour les codes-barres ; <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener">USDA FoodData Central</a>.</p>
      <p><b>Objectif calorique.</b> Métabolisme de base par la formule de Katch-McArdle (370 + 21,6 × masse maigre), ou Mifflin-St Jeor à défaut, multiplié par le niveau d'activité hors sport ; déficit = rythme × 7 700 kcal/kg ÷ 7, borné par votre plancher. Les calories actives des séances s'ajoutent au budget du jour (pourcentage réglable).</p>
      <p><b>Séances.</b> Valeurs MET du <a href="https://pacompendium.com/conditioning-exercise/" target="_blank" rel="noopener">Compendium des activités physiques 2024</a> : swings de kettlebell 9,8 ; circuit avec kettlebells, vigoureux 7,5 ; musculation multi-exercices 3,5. Les calories actives Garmin restent la référence quand elles existent.</p>
      <p><b>Disponibilité énergétique.</b> (Apport − dépense des séances) ÷ masse maigre ; sous 30 kcal/kg/j, le consensus du CIO sur le RED-S (2023) décrit un risque pour la santé et la performance.</p>
      <p><b>Cétonémie.</b> Seuil de 0,5 mmol/L : convention issue des travaux de Phinney et Volek. GKI = glucose ÷ β-hydroxybutyrate (mmol/L), descripteur sans cible établie chez le sportif.</p>
      <p><b>Confidentialité.</b> Aucune publicité, aucun traceur, aucun compte. Les données ne quittent l'appareil que lors d'une recherche en ligne (le texte recherché ou le code-barres) et lors d'un export que vous lancez.</p></div>`;
  });
}

/* ============================================================ accueil, thème, mise à jour */
function applyTheme() {
  const t = R().theme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name="theme-color"]').content = dark ? '#141D31' : '#F4F1EC';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function onboarding() {
  openSheet('Bienvenue', body => {
    body.innerHTML = `<div class="just"><p><b>Carnet Céto</b> suit vos repas en glucides nets, vos macros, vos vitamines et minéraux, votre poids, vos séances et votre cétonémie.</p>
      <p>Votre historique (journal depuis septembre, pesées, séances, cétonémie) et vos objectifs sont déjà dans l'app. Saisissez votre <b>code personnel</b> une seule fois pour les afficher sur cet appareil.</p></div>
      <div class="row" style="gap:8px;margin:12px 0"><input class="input" id="obcode" placeholder="Code personnel" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:1"><button class="btn primary" id="obsync">Installer</button></div>
      <button class="btn block ghost" id="obnew">Commencer sans historique</button>
      <input type="file" accept=".json,application/json" id="obimp" hidden>`;
    $('#obsync').onclick = async () => {
      const c = $('#obcode').value.trim(); if (!c) return;
      const b = $('#obsync'); b.disabled = true; b.textContent = '…';
      if (await restaurerHistorique(c, false)) return;
      // pas d'historique déposé : on tente la synchro entre appareils
      R().syncCode = c; save({ noSync: true });
      const m = await syncNow(true);
      if (/^Synchro faite/.test(m)) { S.onboarded = true; if (!S.recents.length) rebuildRecents(); save({ noSync: true }); closeAll(); go('accueil'); toast(m, 3500); }
      else { R().syncCode = ''; save({ noSync: true }); b.disabled = false; b.textContent = 'Installer'; }
    };
    $('#obimp').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { importJson(JSON.parse(await f.text())); } catch (err) { toast('Fichier illisible.'); } };
    $('#obnew').onclick = () => { S.onboarded = true; save(); closeAll(); openObjectifs(); };
  });
}

let updateReg = null, majPrete = null, lastUpdCheck = 0;
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => { updateReg = reg; setTimeout(() => checkUpdate(false), 3000); }).catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data?.type === 'update-ready') {
      majPrete = e.data.version;
      // au lancement, ou si rien n'est en cours de saisie : on applique tout de suite (les données restent sur l'appareil)
      if (performance.now() < 15000 && $('#sheet').hidden) return location.reload();
      if ($('#majbar')) return;
      const div = document.createElement('div');
      div.id = 'majbar'; div.className = 'card banner majbar noprint';
      div.innerHTML = `<span>Nouvelle version ${esc(e.data.version)} prête.</span><button class="btn small primary">Installer</button>`;
      div.querySelector('button').onclick = () => location.reload();
      document.body.appendChild(div);
    }
    if (e.data?.type === 'up-to-date' && e.data.manual) toast('Vous avez la dernière version.');
    if (e.data?.type === 'rappel') { try { ouvrirRappel(new URL(e.data.url).searchParams.get('rappel')); } catch (err) { /* lien inattendu */ } }
  });
}
function checkUpdate(manual) {
  lastUpdCheck = Date.now();
  if (!navigator.onLine || !navigator.serviceWorker?.controller) { if (manual) toast('Mise à jour possible une fois l\'app installée et en ligne.'); return; }
  navigator.serviceWorker.controller.postMessage({ type: 'check-update', manual, base: RAW_BASE });
}

async function start() {
  applyTheme();
  $$('.tab[data-view]').forEach(t => t.addEventListener('click', () => go(t.dataset.view, t.dataset.view === 'journal' ? { date: iso() } : {})));
  $('.tab-plus').addEventListener('click', openAddMenu);
  await loadPerso();
  enrichirDonnees();
  if (normaliserJeunes()) save({ noSync: true });
  if (!S.recents.length && S.journal.length) { rebuildRecents(); save({ noSync: true }); }
  go(ecranOuverture(), { date: iso() });
  if (!S.onboarded && !S.journal.length) onboarding();
  const rappel = new URLSearchParams(location.search).get('rappel');
  if (rappel) { history.replaceState(null, '', location.pathname); if (S.onboarded) ouvrirRappel(rappel); }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  registerSW();
  setTimeout(() => loadCiqual().then(() => { if (enrichirDonnees()) render(); }), 1500);
  if (R().syncCode && !S.histo) await restaurerHistorique(R().syncCode, true);
  if (R().syncCode) syncNow(false);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; syncNow(false); } return; }
  if (attenteSante && Date.now() - attenteSante < 15 * 60000 && R().syncCode) {
    attenteSante = 0;
    syncNow(true).then(m => { toast(m, 3500); if (!$('#sheet').hidden && sheetStack.length) { sheetStack[sheetStack.length - 1].keepScroll = true; renderSheet(); } else render(); });
    return;
  }
  if (majPrete && $('#sheet').hidden) return location.reload();
  if (Date.now() - lastUpdCheck > 30 * 60000) checkUpdate(false);
  if (R().syncCode && Date.now() - lastPull > 60000) syncNow(false); else if (current.view === 'accueil') render();
});
window.addEventListener('online', () => { if (R().syncCode) syncNow(false); });
start();
