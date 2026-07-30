# RiskView — Visualiseur isométrique de risques d'assurance

Site web qui met en scène les **risques d'assurance d'un restaurant** dans un
décor **isométrique peint**, façon jeu de gestion. Parcours en 3 étapes :

1. **Découverte** — la scène du restaurant s'affiche (cuisine, réserve, salle,
   comptoir). Des médaillons colorés marquent les points de risque ; au
   **survol**, une infobulle explique le risque et la garantie associée.
2. **Protection** — pour chaque garantie (RC Pro, Incendie, Dégâts électriques,
   Dégât des eaux, Vol, Perte d'exploitation), on choisit **OUI / NON**. Les
   éléments couverts passent au vert, les autres au rouge. La prime mensuelle
   estimée s'actualise en direct.
3. **Résultat** — score de couverture, et pour chaque garantie manquante le
   **sinistre s'affiche dans la scène** (piano en feu, frigo qui explose,
   plonge inondée, cambriolage de la caisse, serveur qui glisse) + bandeau
   « FERMÉ » en cas de perte d'exploitation.

## Contenu

```
docs/
├── index.html      # page
├── style.css       # thème parchemin / or
├── app.js          # logique : hotspots, infobulles, badges, sinistres
└── assets/
    ├── scene.png            # décor du restaurant (peint, isométrique)
    └── sinistre-*.png       # sprites de sinistre superposés à l'étape 3
```

Les planches d'origine (mobilier, personnages, UI, sinistres) sont archivées
dans `assets-source/` à la racine du dépôt.

## Lancer en local

```bash
cd docs
python3 -m http.server 8100
# puis http://localhost:8100
```

## Héberger (GitHub Pages)

Le site est un dossier statique prêt pour **GitHub Pages** : dans les réglages
du dépôt → *Pages* → *Deploy from a branch* → dossier `/docs`.
