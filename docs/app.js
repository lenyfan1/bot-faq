/* =========================================================================
   RiskView — Outil d'aide à la vente en assurance professionnelle.

   Rituel de vente en 5 temps :
     1. Métier      — choix de l'activité
     2. Découverte  — repérage des risques sur le plan isométrique
     3. Audit       — carte de chaleur : le client verbalise, le conseiller colorie
     4. Litiges     — protection juridique : le local et ses satellites
     5. Protections — activation des garanties
     6. Bilan       — sinistres non couverts + impact financier

   Garanties ancrées sur le contrat Multigarantie Activité Professionnelle
   (MAP) de la Macif — Conditions générales, version 06/2023.
   ========================================================================= */
(function () {
  "use strict";

  const MACIF_CG_URL = "https://www.macif.fr/files/live/sites/maciffr/files/conditions_generales_professionnel_entreprise/CG-ACTP-MAP-06-23.pdf";

  /* =====================================================================
     GARANTIES
     ===================================================================== */
  const GARANTIES = {
    incendie: { art: "Art. 1", nom: "Incendie, explosion, foudre, fumées", court: "Incendie",
      icon: "🔥", couleur: "#e8552b", prix: 35,
      desc: "Dommages causés par un incendie, une explosion, la chute de la foudre ou les fumées : local, agencements, matériel et marchandises." },
    elec: { art: "Art. 2", nom: "Action de l'électricité", court: "Électricité",
      icon: "⚡", couleur: "#e8a317", prix: 12,
      desc: "Dommages d'origine électrique aux installations et appareils : surtension, court-circuit, échauffement." },
    eaux: { art: "Art. 6", nom: "Dégât des eaux", court: "Dégât des eaux",
      icon: "💧", couleur: "#2fa8e0", prix: 10,
      desc: "Dommages causés par les fuites, ruptures et débordements de conduites, ainsi que par les infiltrations." },
    glace: { art: "Art. 7", nom: "Bris des glaces et des enseignes", court: "Bris de glace",
      icon: "🪟", couleur: "#17a2b8", prix: 8,
      desc: "Bris des vitrines, glaces, vitrages et enseignes de l'établissement." },
    vol: { art: "Art. 9", nom: "Vol et actes de vandalisme", court: "Vol",
      icon: "🔒", couleur: "#8e7cc3", prix: 18,
      desc: "Vol et détériorations par vandalisme des biens et marchandises à la suite d'une effraction." },
    froid: { art: "Option", nom: "Marchandises sous température régulée", court: "Chaîne du froid",
      icon: "❄️", couleur: "#4e7ce0", prix: 15,
      desc: "Pertes de denrées en enceinte réfrigérée à la suite d'une panne ou d'une rupture de la chaîne du froid." },
    rc_expl: { art: "Art. 12", nom: "Responsabilité civile exploitation", court: "RC exploitation",
      icon: "🤝", couleur: "#e0567f", prix: 20,
      desc: "Dommages corporels, matériels et immatériels causés aux tiers du fait de l'exploitation (ex. un client blessé dans le local)." },
    juridique: { art: "Art. 16-17", nom: "Protection juridique — Défense & Recours", court: "Protection juridique",
      icon: "⚖️", couleur: "#af52de", prix: 16,
      desc: "Accompagnement par des juristes pour résoudre le litige à l'amiable, et prise en charge des frais et honoraires d'avocat et d'expertise en cas de procédure." },
    pertes: { art: "Art. 18", nom: "Pertes d'exploitation", court: "Pertes d'exploitation",
      icon: "📉", couleur: "#c0568b", prix: 25,
      desc: "Compense la baisse de chiffre d'affaires et les frais fixes (loyer, salaires) pendant l'interruption d'activité après un sinistre garanti." },
  };

  /* =====================================================================
     LITIGES — les « satellites » qui gravitent autour du local
     ===================================================================== */
  const LITIGES = [
    { id: "salaries", nom: "Salariés", icon: "👥", cout: 6000,
      ex: "Contestation d'un licenciement aux prud'hommes",
      recit: "Un salarié conteste son licenciement. La procédure prud'homale dure 18 mois : avocat, audiences, et votre temps de gestion." },
    { id: "fisc", nom: "Fisc & URSSAF", icon: "🏛️", cout: 7000,
      ex: "Contrôle fiscal ou redressement URSSAF",
      recit: "Un contrôle URSSAF aboutit à un redressement contesté. Il faut un conseil pour monter le dossier et défendre votre position." },
    { id: "voisinage", nom: "Voisinage", icon: "🏘️", cout: 4000,
      ex: "Trouble anormal de voisinage (bruit, odeurs)",
      recit: "Un voisin vous assigne pour nuisances sonores et olfactives. Expertise judiciaire et avocat deviennent nécessaires." },
    { id: "clients", nom: "Clients", icon: "🧾", cout: 2500,
      ex: "Recouvrement de créances impayées",
      recit: "Plusieurs clients professionnels ne règlent pas leurs factures. Le recouvrement judiciaire engage des frais avant tout encaissement." },
    { id: "fourn", nom: "Fournisseurs", icon: "🚚", cout: 3500,
      ex: "Livraison non conforme, matériel défectueux",
      recit: "Un fournisseur livre un équipement défectueux et refuse la reprise. Il faut une expertise pour établir le défaut." },
    { id: "bailleur", nom: "Bailleur", icon: "🔑", cout: 5000,
      ex: "Litige sur le bail, les charges ou les travaux",
      recit: "Votre bailleur refuse des travaux de mise en conformité et augmente les charges. Le contentieux locatif s'engage." },
    { id: "mairie", nom: "Mairie", icon: "📋", cout: 3000,
      ex: "Refus d'autorisation, terrasse, enseigne",
      recit: "La mairie refuse le renouvellement de votre autorisation de terrasse. Un recours administratif doit être formé." },
  ];
  const LITIGE_MAX = LITIGES.reduce((t, L) => t + L.cout, 0);

  /* =====================================================================
     MÉTIERS — plan, repères de risque, zones d'audit
     ===================================================================== */
  const METIERS = {
    restaurant: {
      nom: "Restaurant", ico: "🍽️", hero: "assets/hero-resto.png", dispo: true,
      spots: [
        { gar: "incendie", label: "Piano de cuisson", x: 60, y: 31, img: "assets/resto/sinistre-incendie.png",
          risque: "Risque d'incendie", elem: "Flammes nues, gaz et graisses : première cause d'incendie en restauration.",
          titre: "Départ de feu au piano de cuisson",
          recit: "Une flambée de graisse embrase la plaque et la hotte. Sans la garantie Incendie (Art. 1), la remise en état de la cuisine et le matériel détruit restent à votre charge." },
        { gar: "elec", label: "Appareils électriques", x: 67, y: 27, img: "assets/resto/sinistre-elec.png",
          risque: "Risque électrique", elem: "Four, piano, froid : forte charge électrique, surtensions et courts-circuits fréquents.",
          titre: "Surchauffe d'un appareil de cuisson",
          recit: "Un court-circuit sur la ligne de cuisson dégage de la fumée et endommage les équipements. Sans la garantie Action de l'électricité (Art. 2), les dommages aux appareils ne sont pas indemnisés." },
        { gar: "eaux", label: "Plonge", x: 43, y: 26, img: "assets/resto/sinistre-eaux.png",
          risque: "Risque de dégât des eaux", elem: "Raccords sous pression en continu : une fuite peut inonder et toucher les voisins.",
          titre: "Fuite à la plonge",
          recit: "Un raccord cède sous l'évier : la cuisine est inondée et l'eau s'infiltre chez le voisin du dessous. Sans la garantie Dégât des eaux (Art. 6), les dégâts et le recours du voisin sont pour vous." },
        { gar: "froid", label: "Chambre froide", x: 83, y: 43, img: "assets/resto/sinistre-froid.png",
          risque: "Rupture de la chaîne du froid", elem: "Une panne = toute la marchandise réfrigérée perdue en quelques heures.",
          titre: "Rupture de la chaîne du froid",
          recit: "La chambre froide tombe en panne pendant la nuit ; toute la marchandise est perdue. Sans la garantie Marchandises sous température régulée, le stock jeté n'est pas remboursé." },
        { gar: "vol", label: "Caisse", x: 50, y: 52, img: "assets/resto/sinistre-vol.png",
          risque: "Risque de vol", elem: "Espèces et TPE au comptoir : point sensible en cas d'effraction.",
          titre: "Cambriolage de la caisse",
          recit: "De nuit, la caisse est forcée et vidée. Sans la garantie Vol et vandalisme (Art. 9), ni le vol ni les dégâts d'effraction ne sont remboursés." },
        { gar: "rc_expl", label: "Salle & terrasse", x: 38, y: 66, img: "assets/resto/sinistre-rc.png",
          risque: "Responsabilité civile", elem: "Chute, brûlure, intoxication : vous êtes responsable des dommages causés aux clients.",
          titre: "Un client chute en salle",
          recit: "Un client glisse et se blesse en salle. Sans la Responsabilité civile exploitation (Art. 12), les frais médicaux et l'indemnisation du tiers sont à votre charge." },
        { gar: "pertes", label: null, x: null, img: "assets/resto/sinistre-pertes.png",
          titre: "Fermeture forcée du restaurant",
          recit: "Après un sinistre, l'établissement doit fermer plusieurs semaines. Sans la garantie Pertes d'exploitation (Art. 18), le loyer et les salaires continuent de courir à vide." },
        { gar: "juridique", label: null, x: null, img: null,
          titre: "Litige non accompagné",
          recit: "Un conflit s'installe (salarié, bailleur, voisin) sans juriste pour le cadrer. Sans Protection juridique (Art. 16-17), les honoraires d'avocat et d'expertise sont entièrement à votre charge." },
      ],
      zones: [
        { id: "vente", nom: "Surface de vente", scene: "Salle & terrasse", x: 40, y: 70, rx: 30, ry: 34,
          typique: "rouge", impact: 40000,
          constat: "Parlons de votre salle et de votre terrasse : c'est là que vos clients circulent.",
          questions: [
            "Un client glisse sur le sol humide à l'entrée et se fracture le col du fémur. Il vous réclame 40 000 € de dommages corporels. Est-ce l'entreprise qui paie sur ses fonds propres, ou est-ce que cela risque d'impacter votre patrimoine personnel ?",
            "Si un incendie se déclare dans votre espace de vente, avez-vous les moyens d'assumer les charges fixes (salaires, électricité) et les travaux de réparation — ou d'indemniser le bailleur si vous êtes locataire ?",
          ],
          preuve: "la plupart des restaurateurs que j'accompagne classent cette zone en rouge. Ce n'est pas le mobilier qui coûte cher, c'est le dommage corporel d'un tiers et l'arrêt d'activité derrière.",
          gars: ["rc_expl", "incendie", "pertes"] },
        { id: "stock", nom: "Surface de stockage", scene: "Réserve & chambre froide", x: 82, y: 43, rx: 20, ry: 26,
          typique: "rouge", impact: 25000,
          constat: "Regardons votre réserve et votre chambre froide, avec tout ce qu'elles contiennent.",
          questions: [
            "Si un important dégât des eaux se déclare cette nuit et détruit tout ce stock, avez-vous la trésorerie disponible sur le compte courant pour tout racheter demain matin, afin de ne pas perdre vos clients ?",
          ],
          preuve: "sur une chambre froide pleine, le stock représente souvent plusieurs semaines de marge. Une nuit de panne suffit à tout perdre.",
          gars: ["eaux", "froid", "vol"] },
        { id: "atelier", nom: "Atelier & machines", scene: "Cuisine", x: 58, y: 30, rx: 24, ry: 28,
          typique: "orange", impact: 3000,
          constat: "Venons-en à votre cuisine : c'est votre outil de production.",
          questions: [
            "Si votre machine principale se casse suite à une erreur de manipulation — remplacement 3 000 €, trois semaines de délai — est-ce que c'est gênant pour vous ?",
          ],
          preuve: "trois semaines sans piano de cuisson, ce n'est pas une gêne : c'est un service en moins par jour, tous les jours.",
          gars: ["elec", "incendie"] },
        { id: "bureau", nom: "Bureau & administration", scene: "Comptoir & caisse", x: 50, y: 54, rx: 17, ry: 20,
          typique: "orange", impact: 4000,
          constat: "Enfin, votre poste de gestion : caisse, informatique, données clients.",
          questions: [
            "Un matin, sans faire exprès, vous renversez du café sur votre ordinateur. Il est hors service et il faut récupérer les données. Est-ce que ça impacte votre trésorerie ?",
          ],
          preuve: "ce n'est pas le prix de l'ordinateur qui fait mal, c'est la reconstitution des données de caisse et de comptabilité.",
          gars: ["elec", "vol"] },
      ],
    },

    boucherie: {
      nom: "Boucherie", ico: "🥩", hero: "assets/hero-bouch.png", dispo: true,
      spots: [
        { gar: "elec", label: "Trancheuse", x: 15, y: 44, img: "assets/bouch/sinistre-elec.png",
          risque: "Risque électrique", elem: "Trancheuses et machines : courts-circuits et échauffements fréquents.",
          titre: "Étincelles à la trancheuse",
          recit: "La trancheuse fait un court-circuit et projette des étincelles. Sans la garantie Action de l'électricité (Art. 2), la réparation du matériel n'est pas prise en charge." },
        { gar: "glace", label: "Vitrine réfrigérée", x: 28, y: 60, img: "assets/bouch/sinistre-glace.png",
          risque: "Bris de glace", elem: "Vitrage exposé de la vitrine : vandalisme, choc, bris accidentel.",
          titre: "Bris de la vitrine réfrigérée",
          recit: "La vitre de la vitrine réfrigérée éclate. Sans la garantie Bris des glaces et enseignes (Art. 7), le remplacement du vitrage n'est pas indemnisé." },
        { gar: "vol", label: "Caisse", x: 43, y: 64, img: "assets/bouch/sinistre-vol.png",
          risque: "Risque de vol", elem: "Devanture sur rue et caisse : cible d'un cambriolage par effraction.",
          titre: "Cambriolage de la caisse",
          recit: "La devanture est forcée de nuit et la caisse vidée. Sans la garantie Vol et vandalisme (Art. 9), le préjudice reste à votre charge." },
        { gar: "froid", label: "Chambre froide", x: 57, y: 24, img: "assets/bouch/sinistre-froid.png",
          risque: "Rupture de la chaîne du froid", elem: "Carcasses et pièces : une panne détruit tout le stock réfrigéré.",
          titre: "Panne de la chambre froide",
          recit: "La chambre froide s'arrête et les carcasses se perdent. Sans la garantie Marchandises sous température régulée, la perte n'est pas remboursée." },
        { gar: "incendie", label: "Zone technique", x: 62, y: 42, img: "assets/bouch/sinistre-incendie.png",
          risque: "Risque d'incendie", elem: "Installations électriques et réserve : départ de feu possible.",
          titre: "Départ de feu en zone technique",
          recit: "Un feu se déclare près des installations. Sans la garantie Incendie (Art. 1), les dommages au local et au matériel ne sont pas couverts." },
        { gar: "rc_expl", label: "Espace de vente", x: 34, y: 75, img: "assets/bouch/sinistre-rc.png",
          risque: "Responsabilité civile", elem: "Sol de vente et file d'attente : risque de chute d'un client.",
          titre: "Un client glisse dans l'espace de vente",
          recit: "Un client glisse sur le sol mouillé et se blesse. Sans la Responsabilité civile exploitation (Art. 12), l'indemnisation du tiers est à votre charge." },
        { gar: "pertes", label: null, x: null, img: null,
          titre: "Fermeture forcée de la boucherie",
          recit: "Après un sinistre, la boucherie doit fermer. Sans Pertes d'exploitation (Art. 18), loyer et salaires courent à vide." },
        { gar: "juridique", label: null, x: null, img: null,
          titre: "Litige non accompagné",
          recit: "Un conflit s'installe (salarié, bailleur, fournisseur) sans juriste pour le cadrer. Sans Protection juridique (Art. 16-17), honoraires d'avocat et d'expertise sont à votre charge." },
      ],
      zones: [
        { id: "vente", nom: "Surface de vente", scene: "Espace de vente & vitrine", x: 32, y: 64, rx: 26, ry: 30,
          typique: "rouge", impact: 40000, thumb: "assets/bouch/sinistre-rc.png",
          constat: "Parlons de votre espace de vente, là où vos clients patientent devant la vitrine.",
          questions: [
            "Un client glisse sur le sol humide à l'entrée et se fracture le col du fémur. Il vous réclame 40 000 € de dommages corporels. Est-ce l'entreprise qui paie sur ses fonds propres, ou est-ce que cela risque d'impacter votre patrimoine personnel ?",
            "Si un incendie se déclare dans votre espace de vente, avez-vous les moyens d'assumer les charges fixes et les travaux de réparation — ou d'indemniser le bailleur si vous êtes locataire ?",
          ],
          preuve: "en boucherie, le sol est humide en permanence. La chute d'un client est le sinistre corporel le plus fréquent, et le plus coûteux.",
          gars: ["rc_expl", "glace", "incendie", "pertes"] },
        { id: "stock", nom: "Surface de stockage", scene: "Chambre froide", x: 58, y: 26, rx: 24, ry: 26,
          typique: "rouge", impact: 25000, thumb: "assets/bouch/sinistre-stock.png",
          constat: "Regardons votre chambre froide et les carcasses qui y sont suspendues.",
          questions: [
            "Si un important dégât des eaux ou une panne se déclare cette nuit et détruit tout ce stock, avez-vous la trésorerie disponible pour tout racheter demain matin, afin de ne pas perdre vos clients ?",
          ],
          preuve: "une chambre froide pleine de viande, c'est le poste le plus lourd de votre bilan. Une nuit d'arrêt et tout part à l'équarrissage.",
          gars: ["froid", "eaux", "vol"] },
        { id: "atelier", nom: "Atelier & machines", scene: "Laboratoire de découpe", x: 16, y: 46, rx: 20, ry: 26,
          typique: "orange", impact: 3000, thumb: "assets/bouch/sinistre-atelier.png",
          constat: "Venons-en à votre laboratoire : trancheuse, scie à os, hachoir.",
          questions: [
            "Si votre machine principale se casse suite à une erreur de manipulation — remplacement 3 000 €, trois semaines de délai — est-ce que c'est gênant pour vous ?",
          ],
          preuve: "sans trancheuse, vous ne servez plus la charcuterie. Trois semaines, c'est un rayon entier qui disparaît.",
          gars: ["elec", "incendie"] },
        { id: "bureau", nom: "Bureau & administration", scene: "Bureau", x: 85, y: 48, rx: 16, ry: 22,
          typique: "orange", impact: 4000,
          constat: "Enfin, votre bureau : gestion, traçabilité sanitaire, comptabilité.",
          questions: [
            "Un matin, sans faire exprès, vous renversez du café sur votre ordinateur. Il est hors service et il faut récupérer les données. Est-ce que ça impacte votre trésorerie ?",
          ],
          preuve: "en boucherie, la traçabilité est une obligation légale. Perdre ces données, c'est aussi un risque en cas de contrôle.",
          gars: ["elec", "vol"] },
      ],
    },

    bureau: {
      nom: "Bureau & Conseil", ico: "🏢", hero: "assets/hero-bureau.png", dispo: true,
      spots: [
        { gar: "elec", label: "Postes informatiques", x: 57, y: 32, img: null,
          risque: "Risque électrique", elem: "Serveurs et postes de travail : surtension, court-circuit, perte de données.",
          titre: "Surtension sur le parc informatique",
          recit: "Une surtension grille plusieurs postes et le serveur. Sans la garantie Action de l'électricité (Art. 2), le remplacement du matériel n'est pas indemnisé." },
        { gar: "eaux", label: "Archives", x: 45, y: 24, img: null,
          risque: "Risque de dégât des eaux", elem: "Une infiltration détruit matériel et archives papier.",
          titre: "Infiltration dans les bureaux",
          recit: "Une fuite à l'étage inonde les bureaux : matériel et dossiers papier sont perdus. Sans la garantie Dégât des eaux (Art. 6), la remise en état est à votre charge." },
        { gar: "vol", label: "Bureau 2", x: 84, y: 55, img: null,
          risque: "Risque de vol", elem: "Ordinateurs portables et données clients : cible d'un cambriolage.",
          titre: "Cambriolage des bureaux",
          recit: "Les bureaux sont visités de nuit, les portables emportés. Sans la garantie Vol et vandalisme (Art. 9), ni le matériel ni les dégâts d'effraction ne sont remboursés." },
        { gar: "rc_expl", label: "Réception clientèle", x: 24, y: 62, img: null,
          risque: "Responsabilité civile", elem: "Vous recevez des clients : leur sécurité dans vos locaux vous incombe.",
          titre: "Un client se blesse en réception",
          recit: "Un client chute dans votre espace d'accueil. Sans la Responsabilité civile exploitation (Art. 12), l'indemnisation du tiers est à votre charge." },
        { gar: "juridique", label: null, x: null, img: null,
          titre: "Litige non accompagné",
          recit: "Conflit avec un salarié, le bailleur ou l'administration, sans juriste pour le cadrer. Sans Protection juridique (Art. 16-17), honoraires d'avocat et d'expertise sont à votre charge." },
        { gar: "pertes", label: null, x: null, img: null,
          titre: "Interruption d'activité",
          recit: "Locaux inutilisables après un sinistre : les missions s'arrêtent. Sans Pertes d'exploitation (Art. 18), les charges fixes continuent sans chiffre d'affaires." },
      ],
      zones: [
        { id: "vente", nom: "Surface de vente", scene: "Réception clientèle", x: 24, y: 62, rx: 24, ry: 30,
          typique: "orange", impact: 40000,
          constat: "Parlons de votre réception : c'est là que vous accueillez vos clients.",
          questions: [
            "Un client glisse sur le sol humide à l'entrée et se fracture le col du fémur. Il vous réclame 40 000 € de dommages corporels. Est-ce l'entreprise qui paie sur ses fonds propres, ou est-ce que cela risque d'impacter votre patrimoine personnel ?",
          ],
          preuve: "beaucoup de cabinets pensent être à l'abri parce qu'ils ne vendent rien. Dès qu'un tiers entre dans vos locaux, votre responsabilité est engagée.",
          gars: ["rc_expl", "pertes"] },
        { id: "stock", nom: "Surface de stockage", scene: "Archives & dossiers", x: 45, y: 24, rx: 20, ry: 22,
          typique: "orange", impact: 15000,
          constat: "Regardons vos archives : dossiers clients, pièces comptables, contrats.",
          questions: [
            "Si un important dégât des eaux se déclare cette nuit et détruit toutes ces archives, avez-vous les moyens de reconstituer les dossiers de vos clients ?",
          ],
          preuve: "la reconstitution d'archives se chiffre rarement en euros de matériel : c'est du temps facturable perdu, et un risque de mise en cause.",
          gars: ["eaux", "vol"] },
        { id: "atelier", nom: "Atelier & machines", scene: "Serveur & parc informatique", x: 57, y: 32, rx: 22, ry: 26,
          typique: "rouge", impact: 12000,
          constat: "Votre outil de production, ici, c'est votre informatique.",
          questions: [
            "Si votre serveur grille ce matin, est-ce que vos collaborateurs peuvent travailler cet après-midi ? Et pendant combien de temps seriez-vous à l'arrêt ?",
          ],
          preuve: "un arrêt total de 48 h dans un cabinet, c'est deux jours facturables perdus pour toute l'équipe, plus le rattrapage derrière.",
          gars: ["elec", "pertes"] },
        { id: "bureau", nom: "Bureau & administration", scene: "Bureaux 1 & 2", x: 80, y: 52, rx: 20, ry: 26,
          typique: "orange", impact: 4000,
          constat: "Enfin, les postes de travail eux-mêmes.",
          questions: [
            "Un matin, sans faire exprès, vous renversez du café sur votre ordinateur. Il est hors service et il faut récupérer les données. Est-ce que ça impacte votre trésorerie ?",
          ],
          preuve: "ce n'est pas le prix de l'ordinateur qui fait mal, c'est la récupération des données et le temps d'arrêt.",
          gars: ["elec", "vol"] },
      ],
    },
  };

  const COULEURS = { vert: "Vert", orange: "Orange", rouge: "Rouge" };

  /* =====================================================================
     ÉTAT
     ===================================================================== */
  const state = {
    step: "intro", metierId: null, maxIdx: 0,
    choices: {}, heat: {}, zoneSel: null, litiges: {}, shield: false,
  };

  const STEPS = [
    { id: "intro", label: "Métier" },
    { id: "explore", label: "Découverte" },
    { id: "audit", label: "Audit" },
    { id: "juridique", label: "Litiges" },
    { id: "protect", label: "Protections" },
    { id: "result", label: "Bilan" },
  ];
  const HINTS = {
    explore: "Survolez les repères pour découvrir chaque risque.",
    audit: "Cliquez une zone, posez la question, laissez le client choisir la couleur.",
    juridique: "Cliquez un satellite pour déclencher le litige.",
    protect: "Activez les garanties : la scène passe au vert.",
    result: "Voici ce qu'il se passe sans les garanties manquantes.",
  };

  /* =====================================================================
     OUTILS
     ===================================================================== */
  const $ = (s) => document.querySelector(s);
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function eur(n) { return n.toLocaleString("fr-FR") + " €"; }
  function stepIdx(id) { return STEPS.findIndex((s) => s.id === id); }

  let heroImg, heatEl, markersEl, orbitEl, galleryEl, badgeEl, side,
      stepperEl, introEl, pop, backBtn, hintEl, stageEl;

  const preloaded = new Set();
  function preload(src) {
    if (!src || preloaded.has(src)) return;
    preloaded.add(src);
    const i = new Image(); i.src = src;
  }
  function preloadMetier(id) {
    const m = METIERS[id]; if (!m) return;
    preload(m.hero);
    m.spots.forEach((sp) => preload(sp.img));
    m.zones.forEach((z) => preload(z.thumb));
  }

  function metier() { return METIERS[state.metierId]; }
  function gvarsOfMetier() {
    const set = new Set(metier().spots.map((s) => s.gar));
    return Object.keys(GARANTIES).filter((id) => set.has(id));
  }
  function spotByGar(id) { return metier().spots.find((s) => s.gar === id); }
  function litigeCost() { return LITIGES.reduce((t, L) => t + (state.litiges[L.id] ? L.cout : 0), 0); }

  /* =====================================================================
     STEPPER + NAVIGATION
     ===================================================================== */
  function renderStepper() {
    stepperEl.innerHTML = "";
    const idx = stepIdx(state.step);
    STEPS.forEach((s, i) => {
      const reachable = i <= state.maxIdx && i !== idx && (i === 0 || state.metierId);
      const cls = "step" + (i === idx ? " active" : "") + (i < idx ? " done" : "") + (reachable ? " reachable" : "");
      const e = el("div", cls,
        `<span class="step-num">${i < idx ? "✓" : i + 1}</span><span class="step-lbl">${s.label}</span>`);
      if (reachable) {
        e.setAttribute("role", "button"); e.tabIndex = 0;
        e.onclick = () => goto(s.id);
        e.onkeydown = (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); goto(s.id); } };
      } else e.setAttribute("aria-disabled", "true");
      stepperEl.appendChild(e);
      if (i < STEPS.length - 1) stepperEl.appendChild(el("div", "step-sep"));
    });
  }

  function goBack() {
    const i = stepIdx(state.step);
    if (i > 0) goto(STEPS[i - 1].id);
  }

  /* =====================================================================
     SCÈNE
     ===================================================================== */
  function renderStage() {
    stageEl.classList.toggle("result", state.step === "result");
    stageEl.classList.toggle("juridique", state.step === "juridique");
    renderHeat();
    renderMarkers();
    renderOrbit();
    renderGallery();
    hintEl.textContent = HINTS[state.step] || "";
    hintEl.style.display = HINTS[state.step] ? "" : "none";
  }

  function renderHeat() {
    heatEl.innerHTML = "";
    if (state.step !== "audit") return;
    metier().zones.forEach((z) => {
      const c = state.heat[z.id];
      const blob = el("div", "blob" + (c ? " on " + c : ""));
      blob.style.left = z.x + "%"; blob.style.top = z.y + "%";
      blob.style.width = z.rx * 2 + "%"; blob.style.height = z.ry * 2 + "%";
      heatEl.appendChild(blob);
    });
  }

  function renderMarkers() {
    markersEl.innerHTML = "";
    if (state.step === "explore" || state.step === "protect") {
      metier().spots.forEach((sp) => {
        if (sp.x == null) return;
        const g = GARANTIES[sp.gar];
        let cls = "marker", inner;
        if (state.step === "protect") {
          const on = state.choices[sp.gar];
          cls += on ? " ok" : " ko";
          inner = `<span class="d"></span>${sp.label}<span class="stat">${on ? "✓" : "✗"}</span>`;
        } else {
          inner = `<span class="d" style="color:${g.couleur};background:${g.couleur}"></span>${sp.label}`;
        }
        const m = el("div", cls, inner);
        m.style.left = sp.x + "%"; m.style.top = sp.y + "%";
        m.addEventListener("mouseenter", (e) => showPop(sp, e));
        m.addEventListener("mousemove", movePop);
        m.addEventListener("mouseleave", hidePop);
        markersEl.appendChild(m);
      });
    } else if (state.step === "audit") {
      metier().zones.forEach((z) => {
        const c = state.heat[z.id];
        const zn = el("div", "zone" + (c ? " " + c : "") + (state.zoneSel === z.id ? " sel" : ""),
          `<span class="zd"></span>${z.nom}` + (c ? `<span class="zval">${COULEURS[c]}</span>` : ""));
        zn.style.left = z.x + "%"; zn.style.top = z.y + "%";
        zn.onclick = () => { state.zoneSel = z.id; renderStage(); renderPanel(); };
        markersEl.appendChild(zn);
      });
    }
  }

  function renderOrbit() {
    orbitEl.innerHTML = "";
    if (state.step !== "juridique") return;

    const RX = 36, RY = 34, N = LITIGES.length;
    const pos = LITIGES.map((_, i) => {
      const a = (-90 + i * (360 / N)) * Math.PI / 180;
      return { x: 50 + RX * Math.cos(a), y: 50 + RY * Math.sin(a) };
    });

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "orbit-links");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    LITIGES.forEach((L, i) => {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      const on = state.litiges[L.id];
      line.setAttribute("class", "olink" + (on ? (state.shield ? " cut" : " on") : ""));
      line.setAttribute("x1", pos[i].x); line.setAttribute("y1", pos[i].y);
      line.setAttribute("x2", 50); line.setAttribute("y2", 50);
      svg.appendChild(line);
    });
    orbitEl.appendChild(svg);

    orbitEl.appendChild(el("div", "shield-ring" + (state.shield ? " on" : "")));

    const nbActifs = LITIGES.filter((L) => state.litiges[L.id]).length;
    const core = el("div", "orbit-core" + (nbActifs && !state.shield ? " under" : ""));
    core.innerHTML = `<img src="${metier().hero}" alt="" />` +
      `<div class="core-cap">${state.shield ? "⚖️ Protégé" : "Votre entreprise"}</div>`;
    orbitEl.appendChild(core);

    LITIGES.forEach((L, i) => {
      const on = state.litiges[L.id];
      const s = el("div", "sat" + (on ? " on" : "") + (on && state.shield ? " shielded" : ""),
        `<span class="sic">${L.icon}</span><span class="sn">${L.nom}</span>`);
      s.style.left = pos[i].x + "%"; s.style.top = pos[i].y + "%";
      s.style.animationDelay = (i * 0.4) + "s";
      s.onclick = () => { state.litiges[L.id] = !state.litiges[L.id]; renderStage(); renderPanel(); };
      orbitEl.appendChild(s);
    });

    const cout = litigeCost();
    const drain = Math.min(100, (cout / LITIGE_MAX) * 100);
    const g = el("div", "gauge-wrap");
    g.innerHTML =
      `<div class="gauge-lbl"><span>Trésorerie exposée</span><b>${eur(state.shield ? 0 : cout)}</b></div>` +
      `<div class="gauge-bar"><div class="gauge-fill${state.shield ? " safe" : ""}" style="width:${state.shield ? 100 : drain}%"></div></div>`;
    orbitEl.appendChild(g);
  }

  function renderGallery() {
    galleryEl.innerHTML = "";
    badgeEl.className = "stage-badge";
    if (state.step !== "result") return;

    const exposed = gvarsOfMetier().filter((id) => !state.choices[id]);
    const items = exposed.map((id) => ({ g: GARANTIES[id], sp: spotByGar(id) })).filter((o) => o.sp);

    if (items.length === 0) {
      badgeEl.className = "stage-badge show";
      badgeEl.innerHTML = `<div class="badge-pill ok"><span class="ic">✓</span>Établissement protégé</div>`;
      return;
    }
    const n = items.length;
    const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
    galleryEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    items.forEach((o, i) => {
      const v = el("div", "vignette");
      v.style.animationDelay = (i * 60) + "ms";
      const visual = o.sp.img
        ? `<img src="${o.sp.img}" alt="${o.sp.titre}" />`
        : `<div class="vfallback" style="--c:${o.g.couleur}"><span class="vf-ic">${o.g.icon}</span></div>`;
      v.innerHTML = visual + `<div class="cap">${o.sp.titre}<span class="chip">${o.g.art}</span></div>`;
      galleryEl.appendChild(v);
    });
  }

  /* =====================================================================
     POPOVER
     ===================================================================== */
  function showPop(sp, ev) {
    const g = GARANTIES[sp.gar];
    let stat = "";
    if (state.step === "protect") {
      stat = state.choices[sp.gar]
        ? `<div class="pop-stat ok">Protégé — ${g.nom}</div>`
        : `<div class="pop-stat ko">Non protégé — exposé au sinistre</div>`;
    }
    pop.innerHTML =
      `<div class="pop-head"><span class="pop-ico" style="background:${g.couleur}">${g.icon}</span>` +
      `<div class="pop-h-txt"><div class="pop-title">${sp.label}</div><div class="pop-art">${g.nom} · ${g.art}</div></div></div>` +
      `<div class="pop-body"><div class="pop-risk">${sp.risque}</div><p>${sp.elem}</p>` +
      `<div class="pop-gar">Garantie Macif : <b>${g.nom}</b></div>${stat}</div>`;
    pop.style.display = "block";
    movePop(ev);
  }
  function movePop(ev) {
    const pad = 16; let x = ev.clientX + pad, y = ev.clientY + pad;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
    pop.style.left = Math.max(8, x) + "px"; pop.style.top = Math.max(8, y) + "px";
  }
  function hidePop() { pop.style.display = "none"; }

  /* =====================================================================
     PANNEAUX
     ===================================================================== */
  function premiumTotal() {
    return gvarsOfMetier().reduce((t, id) => t + (state.choices[id] ? GARANTIES[id].prix : 0), 0);
  }
  function macifNote() {
    return el("div", "macif-note",
      `Garanties d'après le contrat <b>Multigarantie Activité Professionnelle</b> de la Macif ` +
      `(<a href="${MACIF_CG_URL}" target="_blank" rel="noopener">CG, version 06/2023</a>). ` +
      `Démonstration pédagogique — les montants sont indicatifs et ne constituent pas un devis.`);
  }
  function head(eyebrow, title, lead) {
    const f = document.createDocumentFragment();
    f.appendChild(el("div", "panel-eyebrow", eyebrow));
    f.appendChild(el("div", "panel-title", title));
    if (lead) f.appendChild(el("p", "panel-lead", lead));
    return f;
  }
  function navFoot(nextLabel, nextStep, extra) {
    const foot = el("div", "panel-foot");
    if (extra) foot.appendChild(extra);
    if (nextStep) {
      const b = el("button", "btn btn-primary", nextLabel);
      b.onclick = () => goto(nextStep);
      foot.appendChild(b);
    }
    const i = stepIdx(state.step);
    if (i > 0) {
      const back = el("button", "btn btn-link", "← " + STEPS[i - 1].label);
      back.onclick = goBack;
      foot.appendChild(back);
    }
    return foot;
  }

  function renderPanel() {
    side.innerHTML = "";
    if (state.step === "explore") panelExplore();
    else if (state.step === "audit") panelAudit();
    else if (state.step === "juridique") panelJuridique();
    else if (state.step === "protect") panelProtect();
    else if (state.step === "result") panelResult();
  }

  function panelExplore() {
    side.appendChild(head("Étape 1 sur 5", "Les risques de votre local",
      "Survolez les repères sur le plan pour découvrir chaque risque et la garantie du contrat Macif qui le couvre."));
    const list = el("div", "legend");
    gvarsOfMetier().forEach((id) => {
      const g = GARANTIES[id];
      const sp = spotByGar(id);
      const transv = !sp || sp.x == null;
      list.appendChild(el("div", "legend-row" + (transv ? " transv" : ""),
        `<span class="legend-dot" style="background:${g.couleur}"></span>` +
        `<span class="legend-name">${g.court}</span>` +
        (transv ? `<span class="legend-tag" title="Garantie transversale : elle ne se rattache pas à un point précis du plan">transversal</span>` : "") +
        `<span class="legend-art">${g.art}</span>`));
    });
    side.appendChild(list);
    side.appendChild(navFoot("Lancer l'audit →", "audit"));
    side.appendChild(macifNote());
  }

  function panelAudit() {
    const zones = metier().zones;
    if (!state.zoneSel) state.zoneSel = (zones.find((z) => !state.heat[z.id]) || zones[0]).id;
    const z = zones.find((x) => x.id === state.zoneSel);
    const done = zones.filter((x) => state.heat[x.id]).length;

    side.appendChild(head("Étape 2 sur 5", "Carte de chaleur des risques",
      "Le client verbalise, vous coloriez. Posez la question d'impact et laissez-le conclure : c'est sa réponse qui l'engage."));

    const list = el("div", "zone-list");
    zones.forEach((x) => {
      const c = state.heat[x.id];
      const r = el("div", "zrow" + (c ? " " + c : "") + (x.id === state.zoneSel ? " sel" : ""),
        `<span class="zd"></span><span class="zn">${x.nom}</span>` +
        `<span class="zs">${c ? COULEURS[c] : "à qualifier"}</span>`);
      r.onclick = () => { state.zoneSel = x.id; renderStage(); renderPanel(); };
      list.appendChild(r);
    });
    side.appendChild(list);

    const sc = el("div", "proto");
    if (z.thumb) { const im = el("img", "zone-thumb"); im.src = z.thumb; im.alt = z.nom; sc.appendChild(im); }
    sc.appendChild(el("div", "proto-step",
      `<div class="proto-lbl">A · Le constat</div><div class="proto-say">${z.constat}</div>`));
    sc.appendChild(el("div", "proto-step q",
      `<div class="proto-lbl">B · La question d'impact</div>` +
      z.questions.map((q) => `<div class="proto-say">${q}</div>`).join("")));
    side.appendChild(sc);

    const vwrap = el("div", "proto-step");
    vwrap.appendChild(el("div", "proto-lbl", "C · Le verdict du client"));
    const row = el("div", "verdict-row");
    ["vert", "orange", "rouge"].forEach((c) => {
      const b = el("button", "vbtn" + (state.heat[z.id] === c ? " sel" : ""),
        `<span class="vd"></span>${COULEURS[c]}`);
      b.dataset.v = c;
      b.onclick = () => {
        state.heat[z.id] = c;
        const i = zones.findIndex((x) => x.id === z.id);
        if (i < zones.length - 1 && c === z.typique) state.zoneSel = zones[i + 1].id;
        renderStage(); renderPanel();
      };
      row.appendChild(b);
    });
    vwrap.appendChild(row);
    side.appendChild(vwrap);

    const chosen = state.heat[z.id];
    if (chosen && z.typique === "rouge" && chosen !== "rouge") {
      side.appendChild(el("div", "recadrage",
        `<div class="rl">D · Recadrage par la preuve sociale</div>` +
        `<p>« Je note ${COULEURS[chosen]}. Cela dit, je dois vous prévenir : ${z.preuve} »</p>`));
    } else if (chosen === "rouge") {
      side.appendChild(el("div", "recadrage",
        `<div class="rl">D · Ancrage visuel</div>` +
        `<p>« Ok, c'est rouge. » La zone est coloriée sous ses yeux. Exposition estimée : <b>${eur(z.impact)}</b>.</p>`));
    }

    const prog = el("div", "premium", `<span>Zones qualifiées</span><b>${done}/${zones.length}</b>`);
    side.appendChild(navFoot("Voir les litiges →", "juridique", prog));
  }

  function panelJuridique() {
    const actifs = LITIGES.filter((L) => state.litiges[L.id]);
    const cout = litigeCost();

    side.appendChild(head("Étape 3 sur 5", "Les litiges qui gravitent",
      "Votre local est le cœur de l'entreprise. Les litiges sont des satellites : quand un conflit éclate, il pompe votre trésorerie et votre temps."));

    const list = el("div", "lit-list");
    LITIGES.forEach((L) => {
      const on = state.litiges[L.id];
      const c = el("div", "lit" + (on ? " on" : ""));
      c.innerHTML =
        `<span class="lic">${L.icon}</span>` +
        `<div><div class="ln">${L.nom}</div><div class="lex">${L.ex}</div></div>` +
        `<span class="lc">${eur(L.cout)}</span>`;
      c.onclick = () => { state.litiges[L.id] = !on; renderStage(); renderPanel(); };
      list.appendChild(c);
    });
    side.appendChild(list);

    const banner = el("div", "pj-banner" + (state.shield ? " on" : ""));
    banner.innerHTML =
      `<div class="pj-total"><span>${state.shield ? "Reste à votre charge" : "Frais d'avocat et d'expertise"}</span>` +
      `<b>${eur(state.shield ? 0 : cout)}</b></div>` +
      `<p class="pj-note">${actifs.length
        ? actifs[actifs.length - 1].recit
        : "Cliquez un satellite pour déclencher un litige et voir son impact sur la trésorerie."}</p>`;
    const sb = el("button", "btn " + (state.shield ? "btn-ghost" : "btn-purple"),
      state.shield ? "Retirer le bouclier juridique" : "⚖️ Activer le bouclier juridique");
    sb.onclick = () => {
      state.shield = !state.shield;
      state.choices.juridique = state.shield;
      renderStage(); renderPanel();
    };
    banner.appendChild(sb);
    side.appendChild(banner);

    side.appendChild(el("div", "macif-note",
      `La <b>Protection juridique</b> (Art. 16 « Votre défense » et Art. 17 « Votre recours ») accompagne ` +
      `la résolution amiable par des juristes et prend en charge les frais et honoraires d'avocat et d'expertise.`));

    side.appendChild(navFoot("Choisir mes protections →", "protect"));
  }

  function panelProtect() {
    side.appendChild(head("Étape 4 sur 5", "Vos protections",
      "Activez ou non chaque garantie. Les éléments couverts passent au vert sur le plan, les autres au rouge."));

    const quick = el("div", "quick-row");
    const on = el("button", "btn btn-ghost", "Tout activer");
    on.onclick = () => { gvarsOfMetier().forEach((id) => (state.choices[id] = true)); state.shield = !!state.choices.juridique; renderPanel(); renderStage(); };
    const off = el("button", "btn btn-ghost", "Tout désactiver");
    off.onclick = () => { gvarsOfMetier().forEach((id) => (state.choices[id] = false)); state.shield = false; renderPanel(); renderStage(); };
    quick.append(on, off);
    side.appendChild(quick);

    const list = el("div", "gar-list");
    gvarsOfMetier().forEach((id) => {
      const g = GARANTIES[id]; const sel = state.choices[id];
      const card = el("div", "gar-card" + (sel ? " on" : ""));
      card.innerHTML =
        `<span class="gar-ico" style="background:${g.couleur}">${g.icon}</span>` +
        `<div class="gar-meta"><div class="gar-nom">${g.nom}</div>` +
        `<div class="gar-sub">${g.art} · <b>${g.prix} €/mois</b></div></div>` +
        `<span class="switch${sel ? " on" : ""}" role="switch" aria-checked="${sel}"></span>` +
        `<p class="gar-desc">${g.desc}</p>`;
      card.querySelector(".switch").onclick = () => {
        state.choices[id] = !state.choices[id];
        if (id === "juridique") state.shield = state.choices[id];
        renderPanel(); renderStage();
      };
      list.appendChild(card);
    });
    side.appendChild(list);

    const prem = el("div", "premium",
      `<span>Prime estimée</span><b>${premiumTotal()} €<span style="font-size:13px;font-weight:400;color:var(--ink3)"> /mois</span></b>`);
    side.appendChild(navFoot("Voir le bilan →", "result", prem));
  }

  function panelResult() {
    const gvars = gvarsOfMetier();
    const prot = gvars.filter((id) => state.choices[id]);
    const expo = gvars.filter((id) => !state.choices[id]);
    const score = Math.round((prot.length / gvars.length) * 100);
    const rc = score >= 80 ? "var(--ok)" : score >= 40 ? "var(--warn)" : "var(--ko)";

    let impact = 0; const detail = [];
    const qualifiees = metier().zones.filter((z) => state.heat[z.id]).length;
    metier().zones.forEach((z) => {
      if (state.heat[z.id] !== "rouge") return;
      const manquantes = (z.gars || []).filter((g) => gvars.includes(g) && !state.choices[g]);
      if (manquantes.length) { impact += z.impact; detail.push(`${z.nom} ${eur(z.impact)}`); }
    });
    const coutLit = litigeCost();
    if (coutLit && !state.choices.juridique) { impact += coutLit; detail.push(`Litiges en cours ${eur(coutLit)}`); }

    side.appendChild(head("Étape 5 sur 5", "Le bilan"));

    const gauge = el("div", "score-wrap");
    gauge.innerHTML =
      `<div class="score-ring" style="--p:${score};--rc:${rc}"><span>${score}%</span></div>` +
      `<div class="score-txt"><b>${prot.length}/${gvars.length}</b> garanties souscrites<br>` +
      `Prime : <b>${premiumTotal()} €</b>/mois</div>`;
    side.appendChild(gauge);

    const imp = el("div", "impact" + (qualifiees === 0 ? " neutral" : impact === 0 ? " safe" : ""));
    if (qualifiees === 0) {
      imp.innerHTML =
        `<div class="impact-lbl">Exposition financière</div>` +
        `<div class="impact-val">Non chiffrée</div>` +
        `<div class="impact-sub">Aucune zone n'a été qualifiée. Passez par l'étape ` +
        `<b>Audit</b> pour faire verbaliser les zones critiques et chiffrer le reste à charge.</div>`;
    } else {
      imp.innerHTML =
        `<div class="impact-lbl">Reste à votre charge en cas de sinistre</div>` +
        `<div class="impact-val">${eur(impact)}</div>` +
        `<div class="impact-sub">${impact === 0
          ? `Les ${qualifiees} zone${qualifiees > 1 ? "s" : ""} que vous avez qualifiées sont couvertes.`
          : detail.join(" · ")}</div>`;
    }
    side.appendChild(imp);

    if (qualifiees === 0) {
      const go = el("button", "btn btn-tinted", "Faire l'audit des zones →");
      go.onclick = () => goto("audit");
      side.appendChild(go);
    }

    if (expo.length === 0) {
      side.appendChild(el("div", "verdict verdict-ok",
        "Établissement entièrement protégé. En cas de sinistre, vous êtes couvert et l'activité continue."));
    } else {
      side.appendChild(el("div", "verdict verdict-ko",
        `${expo.length} garantie${expo.length > 1 ? "s" : ""} manquante${expo.length > 1 ? "s" : ""}. Voici ce qu'il se passe dans votre local :`));
    }

    expo.forEach((id) => {
      const g = GARANTIES[id]; const sp = spotByGar(id);
      const c = el("div", "res-card exposed");
      c.style.borderLeftColor = g.couleur;
      c.innerHTML =
        `<div class="res-head"><span>${g.icon}</span>${sp ? sp.titre : g.nom}<span class="chip">${g.art}</span></div>` +
        `<p>${sp ? sp.recit : g.desc}</p>` +
        `<div class="res-fix">Garantie manquante : ${g.nom} · ${g.prix} €/mois</div>`;
      side.appendChild(c);
    });

    if (prot.length) {
      const box = el("div", "ok-list");
      prot.forEach((id) => {
        const g = GARANTIES[id];
        box.appendChild(el("div", "ok-row",
          `<span class="ic">✓</span> ${g.nom} <span style="margin-left:auto;font-size:11px;color:var(--ink3)">${g.art}</span>`));
      });
      side.appendChild(box);
    }

    const exp = el("button", "btn btn-export", "⇩  Exporter le bilan (PDF)");
    exp.onclick = () => {
      const ph = document.getElementById("printHead");
      ph.innerHTML =
        `<h1>Bilan de couverture — ${metier().nom}</h1>` +
        `<div class="ph-sub">Édité le ${new Date().toLocaleDateString("fr-FR")} · ` +
        `${prot.length}/${gvars.length} garanties · Prime estimée ${premiumTotal()} €/mois · ` +
        `Reste à charge estimé ${eur(impact)}</div>`;
      window.print();
    };
    side.appendChild(exp);

    const foot = navFoot(null, null);
    const again = el("button", "btn btn-tinted", "↺ Changer de métier");
    again.onclick = () => goto("intro");
    foot.insertBefore(again, foot.firstChild);
    side.appendChild(foot);
    side.appendChild(macifNote());
  }

  /* =====================================================================
     INTRO
     ===================================================================== */
  function buildIntro() {
    introEl.innerHTML = "";
    const box = el("div", "intro-box");
    box.appendChild(el("div", "intro-eyebrow", "Assurance multirisque professionnelle"));
    box.appendChild(el("h1", "intro-title", "Visualisez les risques de votre local, pièce par pièce."));
    box.appendChild(el("p", "intro-sub",
      "Choisissez votre activité, qualifiez chaque zone avec votre conseiller, " +
      "puis découvrez ce que vous risquez sans les bonnes garanties."));
    const cards = el("div", "metier-cards");
    Object.keys(METIERS).concat(["commerce"]).forEach((id) => {
      const m = METIERS[id] || { nom: "Commerce", ico: "🏪", dispo: false };
      const c = el("button", "metier-card" + (m.dispo ? "" : " soon"),
        `<div class="metier-ico">${m.ico}</div><div class="metier-nom">${m.nom}</div>` +
        (m.dispo ? `<div class="metier-go">Explorer →</div>` : `<div class="metier-soon">Bientôt</div>`));
      if (m.dispo) c.onclick = () => startMetier(id);
      cards.appendChild(c);
    });
    box.appendChild(cards);
    introEl.appendChild(box);
  }

  function startMetier(id) {
    state.metierId = id;
    state.choices = {}; state.heat = {}; state.litiges = {};
    state.zoneSel = null; state.shield = false;
    Object.keys(GARANTIES).forEach((g) => (state.choices[g] = false));
    setHero(METIERS[id].hero);
    state.maxIdx = 1;
    goto("explore");
  }

  function setHero(src) {
    const loader = $("#stageLoader");
    heroImg.classList.remove("ready");
    if (loader) loader.classList.remove("hide");
    const done = () => {
      heroImg.classList.add("ready");
      if (loader) loader.classList.add("hide");
    };
    if (heroImg.src.endsWith(src) && heroImg.complete) { done(); return; }
    heroImg.onload = done;
    heroImg.onerror = done;
    heroImg.src = src;
    if (heroImg.complete) done();
  }

  /* =====================================================================
     NAVIGATION
     ===================================================================== */
  function goForward() {
    const i = stepIdx(state.step);
    if (state.step === "intro") return;
    if (i < STEPS.length - 1) goto(STEPS[i + 1].id);
  }

  function goto(step) {
    state.step = step;
    hidePop();
    const i = stepIdx(step);
    if (i > state.maxIdx) state.maxIdx = i;
    introEl.style.display = step === "intro" ? "flex" : "none";
    side.style.display = step === "intro" ? "none" : "block";
    backBtn.classList.toggle("show", i > 0);
    renderStepper();
    renderStage();
    renderPanel();
  }

  /* =====================================================================
     INIT
     ===================================================================== */
  function init() {
    stageEl = $("#stage"); heroImg = $("#hero"); heatEl = $("#heat");
    markersEl = $("#markers"); orbitEl = $("#orbit"); galleryEl = $("#gallery");
    badgeEl = $("#stageBadge"); side = $("#side"); stepperEl = $("#stepper");
    introEl = $("#intro"); pop = $("#pop"); backBtn = $("#back"); hintEl = $("#hint");

    backBtn.onclick = goBack;
    document.addEventListener("keydown", (e) => {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === "Escape" && stepIdx(state.step) > 0) goBack();
      else if (e.key === "ArrowLeft" && stepIdx(state.step) > 0) goBack();
      else if (e.key === "ArrowRight") goForward();
    });

    Object.keys(METIERS).forEach(preloadMetier);

    buildIntro();
    goto("intro");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
