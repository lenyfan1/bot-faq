# Mécaniques du jeu

Ce document décrit ce que le jeu simule, et **où il s'écarte volontairement** de la
cartouche pour devenir un jeu de gestion plutôt qu'un RPG.

---

## 1. La carrière

Tu prends la direction d'une arène de **Division 2**. Vingt arènes, deux divisions de dix,
championnat aller-retour (18 journées) plus une **Coupe de Kanto** à élimination directe
(16 arènes, 4 tours).

Une saison dure **150 jours** : 10 jours de présaison, une journée de championnat tous les
7 jours, puis une fenêtre de fin de saison. Les deux premiers de D2 montent, les deux
derniers de D1 descendent.

Chaque arène rivale possède une **spécialité de type** et recrute en conséquence. Scouter
la spécialité de l'adversaire est donc une information tactique réelle, pas de la décoration.

Le **conseil d'administration** fixe un objectif à partir du prestige de ton arène et suit
une jauge de confiance. Elle monte avec les victoires (surtout contre plus fort), descend
avec les défaites et les finances dans le rouge. À zéro, c'est le licenciement.

---

## 2. L'effectif

Chaque Pokémon possède, en plus de ses données Gen 1 :

| Attribut | Rôle |
|---|---|
| **Forme** (0–100) | Modifie les statistiques en match jusqu'à ±8 %. Descend avec les matchs et l'entraînement, remonte au repos. |
| **Fatigue** | S'accumule et grignote la forme effective. |
| **Moral** (0–100) | Suit le temps de jeu, les résultats, l'équité du salaire, les blessures. |
| **Usure** | Séquelle permanente laissée par chaque blessure guérie. Plafonne la forme atteignable. |
| **Potentiel** (caché) | Plafond de développement. Calculé à partir du **meilleur stade d'évolution atteignable** : un Magicarpe a une note actuelle médiocre et un potentiel superbe, parce que Léviator est au bout de la ligne. |
| **Personnalité** | Détermination (gains à l'entraînement), Professionnalisme (récupération, moral), Résistance (risque de blessure), Tempérament, Panache. |
| **Note actuelle** (1–99) | Mélange des statistiques au niveau courant **et** de la qualité des quatre capacités équipées. Deux Leveinard de même niveau ne valent pas la même chose si l'un porte Laser Glace et l'autre quatre capacités de statut. |

### Développement

- L'**Exp. de stats** suit la règle Gen 1 : le Pokémon vaincu offre ses statistiques de base.
  L'entraînement en produit aussi, selon l'axe choisi.
- Le **potentiel plafonne l'Exp. de stats** : `35 % + 65 % × potentiel` du maximum de 65 535.
  C'est ce qui empêche tout l'effectif de converger vers les mêmes statistiques maximales.
- Les **niveaux** suivent les quatre courbes d'expérience authentiques de la Gen 1
  (rapide, moyenne, moyenne-lente, lente), par espèce.

### Entraînement

Un **axe** (PV / Attaque / Défense / Spécial / Vitesse / Polyvalent / Repos) et une
**intensité** (légère, normale, intense) par Pokémon. L'intensité multiplie les gains
(×0,55 / ×1 / ×1,55) mais aussi la fatigue et le **risque de blessure** (×0,35 / ×1 / ×2,3).
Les entraîneurs du staff et le niveau du centre d'entraînement amplifient les gains.

### Blessures

Cinq degrés, de la contracture (2–5 jours) à la fracture de fatigue (25–55 jours).
Elles surviennent à l'entraînement (selon l'intensité, la forme et la Résistance) et en
match (en particulier sur un K.O. encaissé). L'infirmerie et le médecin accélèrent la guérison.

---

## 3. Tactique

- **Mentalité** de l'arène : de « Tout pour l'attaque » à « Béton ». Elle pondère
  l'évaluation de chaque action par l'IA : puissance, valeur d'un statut, valeur d'une
  danse, empressement à changer.
- **Ordre d'entrée** : les six premiers disputent la rencontre, le premier entame.
- **Rôle** par Pokémon : Sweeper, Mur, Statuseur, Pivot, Danseur, Finisseur…
- **Pilotage manuel ou automatique**, basculable **en cours de match**.

L'écran de tactique affiche la couverture offensive réelle des six titulaires, leurs
**angles morts** (types qu'aucune de leurs attaques ne touche au moins neutre) et les
meilleurs angles contre la spécialité du prochain adversaire.

---

## 4. Le match

Combat 6 contre 6 en « gantelet » : on joue jusqu'à ce qu'une équipe soit entièrement K.O.
Le score d'une rencontre est le nombre de Pokémon encore debout — c'est cette différence
qui départage au classement.

Chaque Pokémon reçoit une **note de match** (1–10) fondée sur les dégâts infligés
rapportés à ce qu'on peut attendre de lui, les K.O. et sa survie. La moyenne alimente la
forme, le moral et la valeur marchande.

### L'IA

Elle note explicitement chaque action légale : dégâts attendus (calculés sans toucher au
générateur aléatoire du combat, pour que sa réflexion ne modifie pas l'issue), probabilité
de K.O., valeur d'un statut, tempo d'une montée en puissance, et qualité du banc.

Un point qui a demandé une correction : l'évaluation d'un changement compare les
qualités de duel **à pleine santé** des deux côtés. Comparer les PV courants du Pokémon
en jeu aux PV maximaux du banc rend n'importe quel Pokémon entamé « remplaçable » et
produit une IA qui change à chaque tour sans jamais attaquer.

Le paramètre de **compétence** mélange le meilleur choix avec un choix simplement correct :
une petite arène joue vraiment mal, elle ne se contente pas de frapper moins fort.

---

## 5. Économie

| Poste | Ordre de grandeur |
|---|---|
| Sponsoring | hebdomadaire, croît avec le prestige |
| Billetterie | capacité de l'arène × taux de remplissage × prix du billet, à domicile |
| Primes | victoire 20 000 ₽ · nul 8 000 ₽ · défaite 4 000 ₽ (coupe : 34 000 / 11 000) |
| Salaires | ≈ 1,1 % de la valeur marchande par semaine |
| Entretien | croît de 55 % par niveau d'installation |

Deux enveloppes distinctes, comme dans *Football Manager* : le **solde courant** (travaux,
boutique, salaires) et le **budget de transfert**. On peut convertir de l'une à l'autre.

**Installations** (5 niveaux) : centre d'entraînement, infirmerie, cellule de scouting,
arène, laboratoire. Elles agissent tous les jours, pas seulement le jour du match.

**Staff** (6 membres max) : cinq entraîneurs spécialisés par statistique, un médecin,
un recruteur, un analyste.

---

## 6. Marché et scouting

Deux sources : les Pokémon **listés par les arènes rivales** (indemnité de transfert) et
les **agents libres** (pas d'indemnité, mais une prime à la signature).

Une cible non scoutée **cache ses DV, son potentiel exact et une partie de ses capacités** ;
ses statistiques sont affichées arrondies. Le nombre de missions de scouting simultanées
dépend du niveau de la cellule et du nombre de recruteurs. Un analyste révèle
progressivement les effectifs adverses avant les rencontres.

Une offre est évaluée sur l'indemnité *et* le salaire ; un refus s'accompagne d'une
contre-proposition chiffrée.

---

## 7. Écarts assumés par rapport à la cartouche

Trois seulement, et chacun pour une raison :

1. **Rendement d'expérience.** La table des gains d'expérience par espèce de la Gen 1 ne
   fait pas partie des données que ce projet embarque. Le rendement est donc dérivé du
   total des statistiques de base (`≈ 0,42 × total`). La forme de la courbe est conservée —
   un Ronflex vaut bien plus qu'un Rattata au même niveau — sans inventer 151 constantes
   fausses. Le diviseur `/7` et la mise à l'échelle par le niveau sont la vraie formule.

2. **Les CT sont réutilisables.** En Gen 1 une CT est consommée à l'usage. Ici elle reste
   dans l'inventaire de l'arène. C'est un choix de jeu de gestion : l'achat d'une CT devient
   un investissement d'infrastructure plutôt qu'un consommable à racheter.

3. **Effets secondaires des attaques multi-coups.** Le jet d'effet secondaire est effectué
   une fois après la série de coups, et non à chaque coup (visible sur Double Dard).

Tout le reste — y compris les bugs célèbres — est reproduit intentionnellement.

---

## 8. Leviers d'équilibrage

Pour ajuster le jeu sans le refondre :

| Levier | Fichier |
|---|---|
| Niveaux par division | `src/game/world.js` → `buildSquad`, `avgLevel` |
| Budget de CT des arènes | `src/game/world.js` → `pickCompetitiveMoveset`, `allowance` |
| Gains d'entraînement | `src/game/sim.js` → `runTraining` |
| Risque de blessure | `src/game/sim.js` → `runTraining`, `applyPlayerMatchResult` |
| Primes et billetterie | `src/game/sim.js` → `applyPlayerMatchResult` |
| Patience du conseil | `src/game/state.js` → `DIFFICULTIES` |
| Agressivité de l'IA | `src/battle/ai.js` → `MOOD` |
