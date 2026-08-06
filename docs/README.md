# RiskView — Visualiseur de risques d'assurance professionnelle

Application web qui met en scène les **risques d'un local professionnel** dans
un décor **isométrique réaliste**, avec un design épuré (inspiration Apple).
Les risques et garanties sont **ancrés sur le contrat Multigarantie Activité
Professionnelle (MAP) de la Macif** — Conditions générales, version 06/2023.

## Parcours en 3 étapes

1. **Découverte** — la scène du local s'affiche avec des repères d'annotation
   (façon keynote). Au **survol**, un popover explique le risque, l'élément
   concerné et la garantie Macif associée (avec le n° d'article).
2. **Protection** — chaque garantie s'active via un interrupteur. Les éléments
   couverts passent au vert sur la scène, les autres au rouge. La prime
   mensuelle estimée s'actualise en direct.
3. **Résultat** — score de couverture, et pour chaque garantie manquante une
   **vignette réaliste du sinistre** (rendu 3D) accompagnée du récit et de
   l'article de référence.

## Métiers

- **Restaurant** et **Boucherie** sont jouables (scène + sinistres dédiés).
- Bureau / Conseil et Commerce sont prévus (assets à compléter).

## Garanties (contrat MAP Macif)

| Garantie | Article |
|---|---|
| Incendie, explosion, foudre, fumées | Art. 1 |
| Action de l'électricité | Art. 2 |
| Dégât des eaux | Art. 6 |
| Bris des glaces et des enseignes | Art. 7 |
| Vol et actes de vandalisme | Art. 9 |
| Marchandises sous température régulée | Option |
| Responsabilité civile exploitation | Art. 12 |
| Pertes d'exploitation | Art. 18 |

> Démonstration pédagogique. Les montants affichés sont indicatifs et ne
> constituent pas un devis. Référence : Conditions générales MAP Macif 06/2023.

## Contenu

```
docs/
├── index.html
├── style.css          # design épuré, thème clair + sombre
├── app.js             # métiers, garanties MAP, repères, sinistres
└── assets/
    ├── hero-resto.png / hero-bouch.png / hero-bureau.png
    ├── resto/sinistre-*.png
    └── bouch/sinistre-*.png
```

Les planches sources sont archivées dans `assets-source/` (racine du dépôt).

## Lancer en local

```bash
cd docs && python3 -m http.server 8100   # puis http://localhost:8100
```

## Héberger (GitHub Pages)

Réglages du dépôt → **Pages** → *Deploy from a branch* → dossier **`/docs`**.
