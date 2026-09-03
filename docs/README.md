# RiskView — Visualiseur de risques d'assurance professionnelle

Application web qui met en scène les **risques d'un local professionnel** dans
un décor **isométrique réaliste**, avec un design épuré (inspiration Apple).
Les risques et garanties sont **ancrés sur le contrat Multigarantie Activité
Professionnelle (MAP) de la Macif** — Conditions générales, version 06/2023.

## Le rituel de vente en 5 temps

L'outil est conçu comme un support d'entretien pour un conseiller : on passe
d'un audit abstrait à un visuel concret.

1. **Découverte** — le plan du local s'affiche avec des repères d'annotation.
   Au **survol**, un popover explique le risque, l'élément concerné et la
   garantie Macif associée (avec le n° d'article).
2. **Audit — carte de chaleur** — pour chaque zone (vente, stockage, atelier,
   bureau), le panneau affiche le **script conseiller** : le constat (A), la
   question d'impact (B), puis les trois boutons de verdict (C). **C'est le
   client qui choisit la couleur**, le conseiller colorie. Si le client
   sous-évalue une zone critique, un encart **recadrage par la preuve
   sociale** (D) s'affiche. La zone se colore en vert / orange / rouge sur le
   plan.
3. **Litiges — protection juridique** — le local devient le cœur d'un système :
   sept **satellites** gravitent autour (salariés, fisc, voisinage, clients,
   fournisseurs, bailleur, mairie). Déclencher un litige trace une **ligne
   violette animée** qui pompe la trésorerie (jauge en direct). Le **bouclier
   juridique** coupe les lignes et ramène l'exposition à zéro.
4. **Protections** — chaque garantie s'active via un interrupteur. Les éléments
   couverts passent au vert sur le plan, les autres au rouge. La prime
   mensuelle estimée s'actualise en direct.
5. **Bilan** — score de couverture, **impact financier chiffré** (zones rouges
   non couvertes + litiges en cours), et pour chaque garantie manquante une
   **vignette réaliste du sinistre** avec son récit et son article.

Navigation libre : bouton retour, stepper cliquable, flèches ←/→ du clavier
et touche Échap.

## Pour une présentation

- **Flèches ←/→** pour dérouler les étapes sans toucher la souris.
- **Export PDF** depuis le bilan : génère un récapitulatif propre (garanties
  manquantes, articles, reste à charge chiffré) à laisser au client.
- **Fonctionne hors-ligne** : téléchargez le dépôt et ouvrez `docs/index.html`
  directement dans le navigateur — aucun serveur ni connexion requis.
- Les images sont préchargées au démarrage : aucun temps de chargement visible
  pendant la démonstration.

## Métiers

- **Restaurant**, **Boucherie** et **Bureau / Conseil** sont jouables.
- Restaurant et Boucherie disposent de vignettes de sinistre photoréalistes.
  Bureau / Conseil utilise des vignettes de repli (assets à fournir).
- Commerce est prévu.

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
| Protection juridique — Défense | Art. 16 |
| Protection juridique — Recours | Art. 17 |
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
