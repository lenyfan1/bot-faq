# Kanto Arena Manager

Un jeu de gestion façon *Football Manager*, transposé aux arènes Pokémon, jouable
directement dans Safari sur iPhone et installable sur l'écran d'accueil (PWA hors ligne).

Le moteur de combat reproduit la **Génération 1** : statistiques, formules de dégâts,
table des types, capacités et sprites Rouge/Bleu d'origine.

---

## Lancer le jeu

C'est un site statique : aucun build, aucune dépendance à l'exécution.

```bash
cd pokemon-arena
python3 -m http.server 8080
# puis ouvrir http://<ip-de-la-machine>:8080 sur l'iPhone
```

Sur iPhone : **Partager ▸ Sur l'écran d'accueil** pour l'installer en plein écran.
Le service worker met tout en cache : une fois installé, le jeu fonctionne sans réseau.

Pour héberger : n'importe quel hébergeur statique (GitHub Pages, Netlify, Cloudflare Pages)
en publiant le dossier `pokemon-arena/` tel quel.

---

## Fidélité à la Génération 1

Rien n'est approximé « à peu près ». Les données proviennent des dumps de
[Pokémon Showdown](https://github.com/smogon/pokemon-showdown) en remontant toute la
chaîne d'héritage des mods `gen8 → gen1`, ce qui restitue l'état **exact** de 1996 :

| Point | Traitement |
|---|---|
| Statistiques de base | Valeurs Gen 1. Morsure est **Normal**, Mimi-Queue baisse la Défense, Magnéti est **Électrik pur**, Mélofée est **Normal**. |
| Spécial | **Une seule** statistique, offensive *et* défensive — pas de scission Atq. Spé./Déf. Spé. |
| Formule de stat | `floor(((Base + DV) × 2 + floor(min(255, ceil(√ExpStat)) / 4)) × Niv / 100) + 5` (+ Niv + 10 pour les PV). Le plafond octet à 255 est reproduit : la contribution maximale est **63**, pas 64. |
| DV de PV | Déduit de la parité des quatre autres DV, comme sur cartouche. |
| Dégâts | Calcul pas à pas avec troncature entière à chaque division, exactement comme le code d'origine. |
| Coups critiques | Probabilité dérivée de la **Vitesse de base de l'espèce**. Un critique double le terme de *niveau* et ignore les modificateurs de stats et les écrans. **Damned inclus** : Puissance divise la chance de critique au lieu de la multiplier (le bug d'origine). |
| Précision | Comparaison d'octets avec `<` : une capacité à 100 % rate donc **1 fois sur 256**. |
| Mur Lumière / Protection | Doublent la défense **à l'intérieur** de la formule de dégâts, pas la statistique. |
| Débordement | Si l'Attaque ou la Défense atteint 256, les deux sont divisées par 4. |
| Table des types | Table Gen 1 : Insecte↔Poison ×2 mutuellement, Glace→Feu neutre, **Spectre→Psy = 0** (le bug historique), ni Ténèbres ni Acier ni Fée. |
| Statuts | Brûlure ÷2 Attaque, Paralysie ÷4 Vitesse, Gel **permanent** sauf capacité Feu pouvant brûler, Sommeil 1–7 tours avec perte du tour de réveil. |
| Ultralaser | Pas de tour de recharge si la cible est mise K.O. |
| Ligotage | Verrouille réellement la cible 2–5 tours. |
| Capacités | Les 165 capacités de la Gen 1, avec effets dédiés pour Riposte, Patience, Métronome, Copie, Morphing, Conversion, Buée, Repos, Vampigraine, Entrave, Clonage, Damoclès, Destruction, Éclat Magique… |
| Sprites | Sprites **Rouge/Bleu** d'origine, face et dos, rendus en `image-rendering: pixelated`. |
| CT/CS | Les 50 CT et 5 CS de la Gen 1, vérifiées une à une contre les listes d'apprentissage. |
| Évolutions | Uniquement celles de la Gen 1 : 5 pierres (Feu, Eau, Foudre, Plante, Lune) et 4 évolutions par échange. |

Les seuls écarts volontaires sont documentés dans [`docs/MECANIQUES.md`](docs/MECANIQUES.md).

---

## Architecture

```
src/
  data/       Données Gen 1 générées (espèces, capacités, apprentissages, types, sprites)
  core/       RNG déterministe, types, dex, formules de stats, entité Pokémon
  battle/     Moteur de combat Gen 1, IA, orchestration de match
  game/       Monde, ligues, état de carrière, simulation jour par jour, marché
  ui/         Coquille applicative, écrans, feuille de style
tools/        Générateurs de données et d'icônes
tests/        Tests de charge du moteur et simulations de carrière
```

**Aucun framework, aucune étape de compilation.** Modules ES natifs, un seul écouteur
d'événements délégué, écrans qui renvoient des chaînes HTML. C'est ce qui rend le jeu
instantané au chargement sur un téléphone.

### Déterminisme

Toute décision aléatoire passe par `RNG` (xorshift128 initialisé par graine). L'état du
générateur est sauvegardé : recharger une partie et rejouer les mêmes actions reproduit
**exactement** la même saison. C'est la propriété qui rend les bugs reproductibles.

---

## Tests

```bash
node tests/stress.mjs 600    # 600 combats IA contre IA, équipes aléatoires
node tests/season.mjs 5      # 5 saisons complètes en tête-à-tête sans interface
```

`stress.mjs` vérifie les invariants (PV jamais négatifs, pas de match nul impossible,
déterminisme, couverture des 165 capacités) et échoue en cas d'anomalie.
`season.mjs` sert de tableau de bord d'équilibrage : progression des niveaux, finances,
confiance du conseil, charge de blessures.

## Régénérer les données

```bash
node tools/extract-gen1-data.mjs   # nécessite les dumps Showdown dans /tmp/pkraw
node tools/gen-assets.mjs          # JSON → modules ES + sprites en base64
node tools/gen-icons.mjs           # icônes PWA
```
