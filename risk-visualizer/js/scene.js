/* =========================================================================
   scene.js — Données métier : garanties d'assurance + carte du restaurant.
   Expose `GARANTIES` (liste ordonnée) et `SCENE` (layout isométrique).
   ========================================================================= */
(function (global) {
  "use strict";

  /* --------- GARANTIES D'ASSURANCE PROFESSIONNELLE --------- */
  // Chaque garantie couvre un ou plusieurs éléments du restaurant.
  // Si elle n'est pas souscrite, le(s) sinistre(s) associé(s) se déclenche(nt).
  const GARANTIES = [
    {
      id: "rc_pro",
      nom: "Responsabilité Civile Pro",
      court: "RC Pro",
      icon: "🤝",
      couleur: "#4f9dde",
      prix: "≈ 15 €/mois",
      desc:
        "Couvre les dommages causés à un tiers dans le cadre de l'activité : " +
        "un client qui glisse, une intoxication alimentaire, un serveur qui " +
        "renverse un plat brûlant sur un convive.",
      elements: ["salle", "terrasse"],
      sinistre: {
        titre: "Un client se blesse en salle",
        recit:
          "Un client glisse sur le sol mouillé de la salle et se fracture le " +
          "poignet. Sans RC Pro, les frais médicaux et l'indemnisation sont " +
          "à votre charge : jusqu'à plusieurs dizaines de milliers d'euros.",
      },
    },
    {
      id: "incendie",
      nom: "Multirisque Incendie",
      court: "Incendie",
      icon: "🔥",
      couleur: "#e8623c",
      prix: "≈ 40 €/mois",
      desc:
        "Couvre les départs de feu liés à la cuisine : piano de cuisson, " +
        "friteuse, accumulation de graisse dans la hotte. Prend en charge " +
        "les dégâts au local, au matériel et aux locaux voisins.",
      elements: ["four", "friteuse"],
      sinistre: {
        titre: "Départ de feu à la friteuse",
        recit:
          "Une friteuse surchauffe et enflamme la hotte. Le feu se propage au " +
          "piano de cuisson. Sans garantie incendie, la remise en état de la " +
          "cuisine et la perte du matériel ne sont pas indemnisées.",
      },
    },
    {
      id: "elec",
      nom: "Dégâts électriques & Bris de machine",
      court: "Électrique",
      icon: "⚡",
      couleur: "#f0b429",
      prix: "≈ 22 €/mois",
      desc:
        "Couvre les courts-circuits au tableau électrique et la panne des " +
        "machines vitales (chambre froide, frigo) ainsi que la perte de la " +
        "marchandise réfrigérée.",
      elements: ["tableau", "frigo"],
      sinistre: {
        titre: "Court-circuit et frigo en panne",
        recit:
          "Une surtension fait disjoncter le tableau électrique. La chambre " +
          "froide s'arrête, toute la marchandise est perdue. Sans garantie, " +
          "réparation et stock perdu restent à votre charge.",
      },
    },
    {
      id: "eaux",
      nom: "Dégât des eaux",
      court: "Dégât des eaux",
      icon: "💧",
      couleur: "#33b5c9",
      prix: "≈ 12 €/mois",
      desc:
        "Couvre les fuites de plomberie, la plonge, les canalisations. Prend " +
        "en charge le séchage, les réparations et les dommages aux locaux " +
        "voisins en cas d'infiltration.",
      elements: ["evier"],
      sinistre: {
        titre: "Fuite à la plonge",
        recit:
          "Un raccord cède sous l'évier pendant la nuit. La cuisine est " +
          "inondée et l'eau s'infiltre chez le voisin du dessous. Sans " +
          "garantie, les dégâts et le recours du voisin sont à votre charge.",
      },
    },
    {
      id: "vol",
      nom: "Vol & Vandalisme",
      court: "Vol",
      icon: "🔒",
      couleur: "#9b6dd6",
      prix: "≈ 18 €/mois",
      desc:
        "Couvre le cambriolage, l'effraction, le bris de vitrine et le vol de " +
        "la caisse ou du stock en réserve.",
      elements: ["stock", "vitrine", "bar"],
      sinistre: {
        titre: "Cambriolage nocturne",
        recit:
          "La vitrine est fracturée pendant la nuit, la caisse est vidée et " +
          "le stock de la réserve emporté. Sans garantie vol, ni le bris de " +
          "glace ni les marchandises ne sont remboursés.",
      },
    },
    {
      id: "pertes",
      nom: "Perte d'exploitation",
      court: "Perte d'exploit.",
      icon: "📉",
      couleur: "#e0568b",
      prix: "≈ 25 €/mois",
      desc:
        "Compense la perte de chiffre d'affaires quand un sinistre force la " +
        "fermeture. Prend en charge les charges fixes (loyer, salaires) le " +
        "temps de rouvrir.",
      elements: ["global"],
      sinistre: {
        titre: "Fermeture forcée du restaurant",
        recit:
          "Après un sinistre, le restaurant doit fermer plusieurs semaines. " +
          "Sans perte d'exploitation, loyer et salaires continuent de courir " +
          "à vide, sans le moindre revenu pour les couvrir.",
      },
    },
  ];

  const GAR_BY_ID = {};
  GARANTIES.forEach((g) => (GAR_BY_ID[g.id] = g));

  /* --------- CARTE DU RESTAURANT (grille isométrique) --------- */
  const SCENE = {
    grid: { w: 12, d: 9 },

    zones: [
      { id: "cuisine", nom: "Cuisine", x: 0, y: 0, w: 5, d: 4, base: "#d9d2c4", alt: "#cfc7b7" },
      { id: "reserve", nom: "Réserve", x: 0, y: 4, w: 5, d: 5, base: "#c8bfa9", alt: "#bfb69f" },
      { id: "salle", nom: "Salle", x: 5, y: 0, w: 7, d: 6, base: "#c9a97e", alt: "#c0a074" },
      { id: "terrasse", nom: "Entrée / Terrasse", x: 5, y: 6, w: 7, d: 3, base: "#a9b58e", alt: "#a0ad82" },
    ],

    walls: [
      { type: "right", x: 0, y: 0, len: 12, h: 60, base: "#efe9dc" }, // fond
      { type: "left", x: 0, y: 0, len: 9, h: 60, base: "#e3ddd0" },   // gauche
      // séparation cuisine / réserve
      { type: "right", x: 0, y: 4, len: 5, h: 16, base: "#b7ad97" },
      // séparation cuisine / salle
      { type: "left", x: 5, y: 0, len: 6, h: 16, base: "#b7ad97" },
    ],

    // Éléments (mobilier). interactive:true => point de risque au survol.
    items: [
      /* ---- CUISINE ---- */
      {
        id: "four", kind: "four", gx: 0.2, gy: 0.15, w: 1.7, d: 1, interactive: true,
        garantie: "incendie", zone: "cuisine",
        tip: {
          titre: "Piano de cuisson & Four",
          risque: "Risque d'incendie",
          desc: "Flammes nues, gaz, graisses : première cause d'incendie en restauration.",
          garantie: "Multirisque Incendie",
        },
      },
      {
        id: "friteuse", kind: "friteuse", gx: 2.15, gy: 0.15, w: 0.85, d: 0.85, interactive: true,
        garantie: "incendie", zone: "cuisine",
        tip: {
          titre: "Friteuse",
          risque: "Risque d'incendie / brûlure",
          desc: "Bains d'huile à 180°C. Une surchauffe peut enflammer la hotte en secondes.",
          garantie: "Multirisque Incendie",
        },
      },
      {
        id: "tableau", kind: "tableauElec", gx: 3.5, gy: 0.1, w: 0.5, d: 0.35, interactive: true,
        garantie: "elec", zone: "cuisine",
        tip: {
          titre: "Tableau électrique",
          risque: "Risque de court-circuit",
          desc: "Forte charge électrique (fours, froid). Surtensions et courts-circuits fréquents.",
          garantie: "Dégâts électriques",
        },
      },
      {
        id: "evier", kind: "evier", gx: 0.2, gy: 2.0, w: 1.7, d: 0.9, interactive: true,
        garantie: "eaux", zone: "cuisine",
        tip: {
          titre: "Plonge & Plomberie",
          risque: "Risque de dégât des eaux",
          desc: "Raccords sous pression en continu. Une fuite peut inonder et toucher les voisins.",
          garantie: "Dégât des eaux",
        },
      },
      {
        id: "frigo", kind: "frigo", gx: 3.3, gy: 1.9, w: 1, d: 1, interactive: true,
        garantie: "elec", zone: "cuisine",
        tip: {
          titre: "Chambre froide / Frigo",
          risque: "Bris de machine",
          desc: "Une panne = toute la marchandise réfrigérée perdue en quelques heures.",
          garantie: "Dégâts électriques & Bris de machine",
        },
      },
      { id: "extincteur", kind: "extincteur", gx: 3.75, gy: 2.9, w: 0.3, d: 0.3 },

      /* ---- RÉSERVE ---- */
      {
        id: "stock", kind: "etagere", gx: 0.3, gy: 4.4, w: 0.8, d: 3.2, interactive: true,
        garantie: "vol", zone: "reserve",
        tip: {
          titre: "Réserve & Stock",
          risque: "Risque de vol",
          desc: "Denrées, alcools, matériel : cible d'un cambriolage par effraction.",
          garantie: "Vol & Vandalisme",
        },
      },
      { id: "stock2", kind: "etagere", gx: 1.5, gy: 4.4, w: 0.8, d: 3.2 },

      /* ---- SALLE ---- */
      {
        id: "bar", kind: "bar", gx: 5.05, gy: 0.3, w: 0.9, d: 3.4, interactive: true,
        garantie: "vol", zone: "salle",
        tip: {
          titre: "Bar & Caisse",
          risque: "Risque de vol de caisse",
          desc: "Espèces et TPE. Point sensible en cas d'effraction ou de vol à main armée.",
          garantie: "Vol & Vandalisme",
        },
      },
      {
        id: "salle", kind: "table", gx: 7, gy: 1, w: 1, d: 1, interactive: true,
        garantie: "rc_pro", zone: "salle",
        tip: {
          titre: "Salle & Clients",
          risque: "Responsabilité civile",
          desc: "Chute, brûlure, intoxication : vous êtes responsable des dommages aux clients.",
          garantie: "RC Professionnelle",
        },
      },
      { id: "t2", kind: "table", gx: 9.2, gy: 1, w: 1, d: 1 },
      { id: "t3", kind: "table", gx: 7, gy: 3.1, w: 1, d: 1 },
      { id: "t4", kind: "table", gx: 9.2, gy: 3.1, w: 1, d: 1 },
      { id: "plante1", kind: "plante", gx: 10.7, gy: 0.4, w: 0.5, d: 0.5 },

      /* ---- ENTRÉE / TERRASSE ---- */
      {
        id: "vitrine", kind: "vitrine", gx: 11.0, gy: 5.7, w: 0.18, d: 3.1, interactive: true,
        garantie: "vol", zone: "terrasse",
        tip: {
          titre: "Vitrine & Devanture",
          risque: "Bris de glace",
          desc: "Vitrage exposé à la rue : vandalisme, effraction, bris accidentel.",
          garantie: "Vol & Vandalisme (Bris de glace)",
        },
      },
      {
        id: "terrasse", kind: "table", gx: 6.4, gy: 7, w: 1, d: 1, interactive: true,
        garantie: "rc_pro", zone: "terrasse",
        tip: {
          titre: "Terrasse",
          risque: "Responsabilité civile",
          desc: "Mobilier sur voie publique, passage : risque accru d'accident client.",
          garantie: "RC Professionnelle",
        },
      },
      { id: "tt2", kind: "table", gx: 8.6, gy: 7, w: 1, d: 1 },
      { id: "plante2", kind: "plante", gx: 10.4, gy: 7.4, w: 0.5, d: 0.5 },
    ],

    // Personnages (vie du restaurant)
    persos: [
      { id: "serveur", gx: 6.2, gy: 4.6, role: "serveur",
        colors: { skin: "#e8b48a", hair: "#3a2a1a", body: "#2c3e50", legs: "#1c2833" } },
      { id: "client1", gx: 7.5, gy: 1.5, role: "client",
        colors: { skin: "#f0c49a", hair: "#5a3a1a", body: "#c0392b", legs: "#34495e" } },
      { id: "client2", gx: 9.7, gy: 3.6, role: "client",
        colors: { skin: "#d9a06a", hair: "#222", body: "#27ae60", legs: "#2c3e50" } },
    ],
  };

  global.GARANTIES = GARANTIES;
  global.GAR_BY_ID = GAR_BY_ID;
  global.SCENE = SCENE;
})(window);
