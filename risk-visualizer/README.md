# RiskView — Visualiseur isométrique de risques d'assurance

Un site web qui met en scène les **risques d'assurance d'un local professionnel**
dans une vue **isométrique pixelisée façon Habbo**. Le visiteur explore son
établissement, choisit ses garanties, puis voit le résultat — sinistres animés
à l'appui quand une protection manque.

> Métier disponible : **Restaurant** (l'architecture est prête pour en ajouter d'autres).

## Le parcours en 3 étapes

1. **Découverte** — Le restaurant s'affiche en isométrique avec ses pièces
   (cuisine, réserve, salle, terrasse). Chaque point de risque porte une
   pastille `?`. Au **survol**, une infobulle apparaît (four, friteuse, tableau
   électrique, plonge, chambre froide, stock, bar, vitrine, tables…) et
   explique le risque + la garantie associée. Elle disparaît quand la souris
   quitte l'objet.
2. **Protection** — Pour chaque garantie (RC Pro, Multirisque Incendie, Dégâts
   électriques, Dégât des eaux, Vol & Vandalisme, Perte d'exploitation), le
   visiteur coche **OUI** ou **NON**. Les éléments couverts passent en vert
   (bouclier), les autres en rouge (alerte). Une prime mensuelle estimée se
   met à jour en direct.
3. **Résultat** — Le verdict s'affiche : score de couverture, garanties OK, et
   pour chaque garantie manquante, le **sinistre se déclenche dans la scène** :
   la friteuse et le four prennent feu 🔥, le tableau électrique fait des
   étincelles ⚡, la plonge inonde la cuisine 💧, la vitrine est brisée 🔒, un
   client se blesse en salle 🤝, et le bandeau **FERMÉ** tombe (perte
   d'exploitation).

## Lancer le site

Aucune dépendance, aucun build. Servez le dossier avec n'importe quel serveur
statique :

```bash
cd risk-visualizer
python3 -m http.server 8099
# puis ouvrez http://localhost:8099
```

## Les assets

Tous les sprites (mobilier, personnages, effets de feu / eau / étincelles /
bris de glace) sont **générés de façon procédurale en canvas** — pas de
dépendance à une banque d'images externe. Le style pixel-art isométrique est
donc cohérent, net et entièrement maîtrisé, et le rendu reste léger.

## Architecture

```
risk-visualizer/
├── index.html          # structure de la page + stepper
├── css/style.css       # thème rétro-jeu (façon Habbo)
└── js/
    ├── iso.js          # moteur isométrique (projection 2:1, cuboïdes, hit-test)
    ├── sprites.js      # sprites pixel-art procéduraux + effets de sinistre
    ├── scene.js        # données : garanties d'assurance + carte du restaurant
    └── app.js          # rendu continu, survol, parcours en étapes, sinistres
```

### Ajouter une garantie ou un objet

- **Garantie** : ajoutez une entrée dans `GARANTIES` (`js/scene.js`) avec ses
  `elements` couverts et son `sinistre`.
- **Objet interactif** : ajoutez un item dans `SCENE.items` avec `interactive: true`,
  sa `garantie`, et son `tip`. Créez au besoin son sprite dans `js/sprites.js`
  et branchez-le dans le `switch` de `drawItem` (`js/app.js`).
- **Nouveau métier** : ajoutez une carte dans `buildIntro` et une scène dédiée.
