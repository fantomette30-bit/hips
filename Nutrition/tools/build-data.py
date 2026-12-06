#!/usr/bin/env python3
"""Prépare les données de l'application Carnet Céto.

    python3 -I Nutrition/tools/build-data.py CIQUAL.xlsx SUIVI_ALIMENTAIRE.xlsx \
        [SUIVI_CETONEMIE.xlsx] [SORTIE_IMPORT_PERSONNEL.json]

Produit, dans le dépôt :
  Nutrition/app/data/ciqual-2025.json   table Ciqual 2025 (Anses, Licence Ouverte)
  Nutrition/app/data/aliments-perso.json  la table « Aliments » du fichier de suivi

Et, HORS du dépôt (le dépôt est public), le fichier d'import personnel :
poids, journal alimentaire, séances, cétonémie et réglages de départ.
"""
import datetime as dt
import json
import os
import re
import sys

import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'app', 'data')


def num(v):
    """Valeur Ciqual -> nombre. '-' : inconnu ; 'traces' : 0 ; '< x' : x/2."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace(',', '.')
    if s in ('-', ''):
        return None
    if s.lower().startswith('trace'):
        return 0.0
    if s.startswith('<'):
        try:
            return round(float(s[1:].strip()) / 2, 3)
        except ValueError:
            return None
    try:
        return float(s)
    except ValueError:
        return None


def r(x, nd=2):
    return None if x is None else round(x, nd)


def sig(x, n=3):
    """Arrondi à n chiffres significatifs (fichier plus léger, précision inchangée pour l'usage)."""
    if x is None or x == 0:
        return x
    from math import log10, floor
    return round(x, max(0, n - 1 - floor(log10(abs(x)))))


MACRO_COLS = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'pol', 'na', 'k', 'mg', 'se', 'ret']
MICRO_COLS = ['ca', 'fe', 'zn', 'cu', 'i', 'va', 'vd', 've', 'vc', 'b1', 'b2', 'b6', 'b9', 'b12', 'o3']
# nutriments complétés depuis Ciqual pour les aliments personnels (les valeurs de votre table priment)
FILL = ['fib', 'sug', 'pol', 'na', 'k', 'mg', 'se', 'ret'] + MICRO_COLS
MAP_PATH = __import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'ciqual-map.json')


# ---------------------------------------------------------------- Ciqual
def build_ciqual(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    ws = wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    head = [re.sub(r'\s+', ' ', str(h or '')) for h in next(rows)]

    def col(start):
        for i, h in enumerate(head):
            if h.startswith(start):
                return i
        raise KeyError(start)

    C = {
        'kcal': col('Energie, Règlement UE N° 1169 2011 (kcal'),
        'p': col('Protéines, N x facteur de Jones'),
        'c': col('Glucides'),
        'f': col('Lipides'),
        'sug': col('Sucres'),
        'fib': col('Fibres alimentaires'),
        'pol': col('Polyols totaux'),
        'na': col('Sodium'),
        'k': col('Potassium'),
        'mg': col('Magnésium'),
        'se': col('Sélénium'),
        'ret': col('Rétinol'),
        'ca': col('Calcium'), 'fe': col('Fer'), 'zn': col('Zinc'), 'cu': col('Cuivre'), 'i': col('Iode'),
        'va': col('Activité vitaminique A'), 'vd': col('Vitamine D ('), 've': col('Alpha-tocophérol'),
        'vc': col('Vitamine C'), 'b1': col('Vitamine B1'), 'b2': col('Vitamine B2'), 'b6': col('Vitamine B6'),
        'b9': col('Vitamine B9 ou Folates totaux, équivalents'), 'b9t': col('Vitamine B9 ou Folates totaux ('),
        'b12': col('Vitamine B12'), 'epa': col('AG 20:5'), 'dha': col('AG 22:6'),
    }
    groups, gidx, out = [], {}, []
    for row in rows:
        code, name = row[6], row[7]
        if not code or not name:
            continue
        grp = ' / '.join(x.replace('\n', ' ') for x in (row[3], row[4]) if x and x != '-') or 'divers'
        if grp not in gidx:
            gidx[grp] = len(groups)
            groups.append(grp)
        vals = [r(num(row[C[k]])) for k in ('kcal', 'p', 'c', 'f', 'fib', 'sug', 'pol', 'na', 'k', 'mg', 'se', 'ret')]
        b9 = num(row[C['b9']])
        if b9 is None:
            b9 = num(row[C['b9t']])
        epa, dha = num(row[C['epa']]), num(row[C['dha']])
        o3 = None if epa is None and dha is None else ((epa or 0) + (dha or 0)) * 1000   # g -> mg
        micro = [num(row[C[k]]) for k in ('ca', 'fe', 'zn', 'cu', 'i', 'va', 'vd', 've', 'vc', 'b1', 'b2', 'b6')]
        micro += [b9, num(row[C['b12']]), o3]
        out.append([int(code), str(name).strip(), gidx[grp]] + vals + [sig(x) for x in micro])
    out.sort(key=lambda x: x[1].lower())
    return {
        'source': 'Table de composition nutritionnelle des aliments Ciqual 2025, Anses, '
                  'doi:10.57745/RDMHWY, Licence Ouverte Etalab',
        'cols': ['code', 'nom', 'groupe'] + MACRO_COLS + MICRO_COLS,
        'groupes': groups,
        'aliments': out,
    }


# ---------------------------------------------------------------- aliments perso
UNIT_GRAMS = re.compile(r'(\d+(?:[.,]\d+)?)\s*(g|cl|ml)\b', re.I)


def slug(s):
    s = s.lower()
    for a, b in (('àâä', 'a'), ('éèêë', 'e'), ('îï', 'i'), ('ôö', 'o'), ('ùûü', 'u'), ('ç', 'c'), ('œ', 'oe')):
        for ch in a:
            s = s.replace(ch, b)
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:60]


MAP = {k: v for k, v in __import__('json').load(open(MAP_PATH, encoding='utf-8')).items() if not k.startswith('_')}


def completer(spec, by_code, cols, kcal):
    """Valeurs pour 100 g tirées de Ciqual selon la correspondance (code, mélange, 0, ou {code, kcal})."""
    if spec is None:
        return None
    if spec == 0:
        return {k: 0.0 for k in FILL if k not in ('fib', 'sug', 'pol')}
    scale = 1.0
    if isinstance(spec, dict):
        a = by_code.get(spec['code'])
        if a and spec.get('kcal') and kcal and a[cols.index('kcal')]:
            scale = kcal / a[cols.index('kcal')]
        spec = spec['code']
    parts = spec if isinstance(spec, list) else [[spec, 1.0]]
    if any(code not in by_code for code, _ in parts):
        return None           # code d'une ancienne table Ciqual absent de la version 2025
    out = {}
    for k in FILL:
        tot = 0.0
        for code, w in parts:
            a = by_code.get(code)
            v = a[cols.index(k)] if a else None
            if v is None:
                tot = None
                break
            tot += v * w
        out[k] = None if tot is None else sig(tot * scale)
    return out


def decrire(spec, by_code):
    if spec == 0:
        return 'corps gras pur (négligeables)'
    if isinstance(spec, dict):
        return f"Ciqual 2025 {spec['code']} ({by_code[spec['code']][1]}), ramené au poids brut"
    if isinstance(spec, list):
        return 'mélange Ciqual 2025 : ' + ' + '.join(f"{int(w * 100)} % {c} ({by_code[c][1]})" for c, w in spec)
    return f'Ciqual 2025 {spec} ({by_code[spec][1]})'


def build_perso(path, ciqual):
    by_code = {a[0]: a for a in ciqual['aliments']}
    cols = ciqual['cols']
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb['Aliments']
    foods, cat = [], 'Divers'
    for row in ws.iter_rows(min_row=5, values_only=True):
        name = row[0]
        if not name:
            continue
        name = str(name).strip()
        if name.startswith('—'):
            cat = name.strip('— ').capitalize()
            continue
        unit_label, unit_g = row[1], row[2]
        n = {
            'kcal': r(num(row[3]), 1), 'p': r(num(row[4])), 'f': r(num(row[5])), 'c': r(num(row[6])),
            'se': r(num(row[7])), 'ret': r(num(row[8])), 'k': r(num(row[9])),
        }
        src = 'Votre table (étiquette, Ciqual ou USDA)'
        usda = 'USDA' in name
        fid = 'p-' + slug(name)
        spec = MAP.get(fid)
        m = re.search(r'code (\d{4,5})', name)
        if spec is None and m:
            spec = int(m.group(1))
        fill = completer(spec, by_code, cols, n.get('kcal'))
        if fill is not None:
            for k, v in fill.items():
                if usda and k in ('fib', 'sug', 'pol'):
                    continue          # glucides USDA : fibres déjà comprises, ne pas modifier les glucides nets
                if n.get(k) is None and v is not None:
                    n[k] = v
            src += ' — micronutriments : ' + decrire(spec, by_code)
        units = []
        if unit_label and unit_g and str(unit_label).strip().lower() != 'portion (pesée)':
            units.append({'l': str(unit_label).strip(), 'g': float(unit_g)})
        foods.append({
            'id': fid,
            'nom': name,
            'cat': cat,
            'n': {k: v for k, v in n.items() if v is not None},
            'u': units,
            'fibInclus': usda,   # glucides USDA = fibres comprises
            'src': src,
        })
    return foods


# ---------------------------------------------------------------- import personnel
def d(v):
    if isinstance(v, dt.datetime):
        return v.date().isoformat()
    if isinstance(v, dt.date):
        return v.isoformat()
    return None


def build_import(path, foods, ceto_path=None):
    wb = openpyxl.load_workbook(path, data_only=True)
    by_name = {f['nom']: f for f in foods}
    meal = {'Matin': 'petitdej', 'Midi': 'dejeuner', 'Soir': 'diner'}
    journal = []
    for i, row in enumerate(wb['Saisie'].iter_rows(min_row=5, values_only=True)):
        if not row[0] or not row[3]:
            continue
        g = num(row[6])
        food = by_name.get(str(row[3]).strip())
        n = {'kcal': r(num(row[7]), 1), 'p': r(num(row[8])), 'f': r(num(row[9])), 'c': r(num(row[10])),
             'se': r(num(row[11])), 'ret': r(num(row[12])), 'k': r(num(row[13]))}
        if food and g:
            for k in FILL:
                if n.get(k) is None and k in food['n']:
                    n[k] = sig(food['n'][k] * g / 100, 4)
        qty = row[4]
        unit = 'g' if (row[5] or '').strip() else None
        journal.append({
            'id': f'imp{i}', 'd': d(row[0]), 'h': row[1], 'repas': meal.get(row[2], 'collation'),
            'nom': str(row[3]).strip(), 'foodId': food['id'] if food else None,
            'g': g, 'qte': qty, 'unite': unit or 'unité',
            'n': {k: v for k, v in n.items() if v is not None}, 'fibInclus': bool(food and food['fibInclus']),
        })

    poids = []
    for row in wb['Suivi du poids'].iter_rows(min_row=5, values_only=True):
        if row[0] and row[2]:
            poids.append({'id': f'po-{d(row[0])}-{row[1]}', 'd': d(row[0]), 'h': row[1], 'kg': float(row[2]),
                          'mg': num(row[4]), 'muscle': num(row[5]), 'os': num(row[6]), 'eau': num(row[7]),
                          'note': row[8] or '', 'src': 'Garmin Index (fichier de suivi)'})

    exercices = []
    for row in wb['Bilan quotidien'].iter_rows(min_row=5, values_only=True):
        if not row[0] or not row[1] or row[1] == 'Repos complet':
            continue
        kcal = num(row[4]) or num(row[3]) or num(row[2])
        if not kcal:
            continue
        exercices.append({'id': f'ex-{d(row[0])}', 'd': d(row[0]), 'nom': str(row[1]),
                          'kcal': round(kcal), 'min': None,
                          'src': 'Garmin' if num(row[3]) else 'Estimation (votre table)'})

    params = {}
    for row in wb['Séances'].iter_rows(min_row=4, values_only=True):
        if row[0] and row[1] is not None:
            params[str(row[0])] = row[1]

    seances = []
    started = False
    for row in wb['Séances'].iter_rows(min_row=4, values_only=True):
        if row[0] == 'Séance':
            started = True
            continue
        if started:
            if not row[0] or str(row[0]).isupper():
                break
            seances.append({'nom': str(row[0]), 'kcal': num(row[1])})

    cetones = []
    if ceto_path:
        wc = openpyxl.load_workbook(ceto_path, data_only=True)
        for row in wc.worksheets[0].iter_rows(min_row=4, values_only=True):
            if row[0] and d(row[0]) and isinstance(row[3], (int, float)):
                cetones.append({'id': f'ce-{d(row[0])}-{row[1]}', 'd': d(row[0]), 'h': row[1], 'contexte': row[2] or '',
                                'cetones': num(row[3]), 'glucose': num(row[4]), 'note': row[8] or ''})

    last = poids[-1]
    reglages = {
        'sexe': 'F',
        'masseMaigre': params.get('Masse maigre estimée (kg)', 50),
        'poidsDepart': last['kg'],
        'poidsObjectif': round(last['kg'] - 5, 1),
        'rythme': 0.5,
        'plancher': params.get('Plancher au repos (kcal/j), + coût de la séance', 1600),
        'dispoMin': params.get('Seuil bas de disponibilité énergétique (kcal/kg masse maigre/j)', 30),
        'macroMode': 'pct',
        'pct': {'f': 72, 'p': 23, 'c': 5},
        'glucidesMax': params.get('Plafond glucides (g/j) — depuis le 12/10', 25),
        'seleniumMax': params.get('Plafond sélénium (µg/j)', 255),
    }
    return {
        'format': 'carnet-ceto', 'version': 1,
        'exporte': dt.datetime.now().isoformat(timespec='seconds'),
        'origine': 'Fichiers suivi_alimentaire.xlsx et suivi_cetonemie_glycemie.xlsx (Google Drive, dossier Santé)',
        'reglages': reglages, 'poids': poids, 'journal': journal, 'exercices': exercices,
        'seancesPerso': seances, 'cetones': cetones,
    }


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    ciqual = build_ciqual(sys.argv[1])
    foods = build_perso(sys.argv[2], ciqual)
    os.makedirs(DATA, exist_ok=True)
    with open(os.path.join(DATA, 'ciqual-2025.json'), 'w', encoding='utf-8') as fh:
        json.dump(ciqual, fh, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(DATA, 'aliments-perso.json'), 'w', encoding='utf-8') as fh:
        json.dump(foods, fh, ensure_ascii=False, indent=0, separators=(',', ':'))
    print(f"Ciqual : {len(ciqual['aliments'])} aliments ; table perso : {len(foods)} aliments")
    if len(sys.argv) >= 5:
        imp = build_import(sys.argv[2], foods, sys.argv[3])
        with open(sys.argv[4], 'w', encoding='utf-8') as fh:
            json.dump(imp, fh, ensure_ascii=False, separators=(',', ':'))
        print(f"Import : {len(imp['poids'])} pesées, {len(imp['journal'])} lignes de journal, "
              f"{len(imp['exercices'])} séances, {len(imp['cetones'])} relevés de cétonémie")


if __name__ == '__main__':
    main()
