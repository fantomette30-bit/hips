# Carnet Céto

Application web installable (iPhone et iPad) de suivi alimentaire cétogène, sans publicité, inspirée de l'ergonomie de MyFitnessPal.

## Contenu du dossier

| Dossier | Rôle |
|---|---|
| `app/` | L'application : `index.html`, `app.css`, `app.js`, service worker `sw.js`, icônes, données (`data/`), lecteur de codes-barres ZXing (`vendor/`, licence Apache-2.0). `version.json` liste les fichiers publiés. |
| `vercel/` | Le projet Vercel : `build.cjs` récupère `app/` depuis cette branche ; `api/sync.js` est le relais de synchronisation (Garmin via Santé, iPhone ↔ iPad) adossé à un stockage Vercel Blob privé. |
| `tools/` | `build-data.py` produit la table Ciqual compacte, la table d'aliments personnels et le fichier d'import privé. |

## Données personnelles

Ce dépôt est public : **aucune donnée de santé n'y figure**. Pesées, journal, séances, cétonémie et code de synchro sont dans un fichier d'import privé (`import-carnet-ceto.json`, dossier Santé du Google Drive), puis dans l'application elle-même et dans le stockage Blob privé du projet Vercel. Le code de synchro n'existe que dans la variable d'environnement chiffrée `SYNC_CODE` du projet Vercel et dans ce fichier privé.

## Fonctions

- Journal par repas (petit-déjeuner, déjeuner, dîner, collations), recherche, récents, repas enregistrés, copie de jour à jour, ajout rapide.
- Glucides nets : valeurs européennes (Ciqual, Open Food Facts) déjà nettes ; valeurs USDA converties (glucides − fibres) ; polyols déductibles en option.
- Objectifs de macros en % ou en grammes, plafond de glucides nets.
- Scanner de codes-barres (BarcodeDetector ou ZXing) relié à Open Food Facts ; recherche Ciqual 2025 hors ligne et USDA FoodData Central en ligne.
- Poids : pesées, courbe, tendance lissée, projection vers l'objectif ; rythme de perte réglable (0,25 à 1 kg/semaine) avec plancher calorique et alerte de disponibilité énergétique.
- Activité : séances kettlebell et renforcement (MET du Compendium 2024), séances personnelles, séances Garmin ; calories ajoutées au budget du jour.
- Cétonémie et glycémie, indice GKI.
- Synchronisation automatique Garmin (Garmin Connect → Santé → raccourci iOS → relais) et entre l'iPhone et l'iPad.

## Mettre à jour

Modifier `app/`, augmenter `version` dans `app/version.json`, pousser la branche. Les appareils installés téléchargent la nouvelle version au démarrage suivant (bandeau « Version prête »). Un nouveau déploiement Vercel n'est nécessaire que si `vercel/` change.

## Sources

- Ciqual 2025, ANSES : <https://doi.org/10.57745/RDMHWY>
- Open Food Facts, API : <https://openfoodfacts.github.io/openfoodfacts-server/api/>
- USDA FoodData Central, API : <https://fdc.nal.usda.gov/api-guide>
- Compendium of Physical Activities 2024 : <https://pacompendium.com/>
- Règlement (UE) 1169/2011 (glucides hors fibres) : <https://eur-lex.europa.eu/eli/reg/2011/1169/oj>
