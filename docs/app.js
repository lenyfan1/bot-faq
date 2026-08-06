/* =========================================================================
   RiskView — app.js
   Décor réaliste (rendu isométrique) + repères d'annotation façon keynote.
   Risques ancrés sur le contrat Multigarantie Activité Professionnelle (MAP)
   de la Macif — Conditions générales, version 06/2023.
   ========================================================================= */
(function () {
  "use strict";

  /* ---------------------------------------------------------------------
     GARANTIES — intitulés et articles issus des CG de la MAP Macif.
     desc : reformulation pédagogique de la garantie.
     --------------------------------------------------------------------- */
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
      desc: "Pertes de denrées en chambre froide ou enceinte réfrigérée à la suite d'une panne ou d'une rupture de la chaîne du froid." },
    rc_expl: { art: "Art. 12", nom: "Responsabilité civile exploitation", court: "RC exploitation",
      icon: "🤝", couleur: "#e0567f", prix: 20,
      desc: "Dommages corporels, matériels et immatériels causés aux tiers du fait de l'exploitation (ex. un client blessé dans le local)." },
    pertes: { art: "Art. 18", nom: "Pertes d'exploitation", court: "Pertes d'exploitation",
      icon: "📉", couleur: "#c0568b", prix: 25,
      desc: "Compense la baisse de chiffre d'affaires et les frais fixes (loyer, salaires) pendant l'interruption d'activité après un sinistre garanti." },
  };

  /* ---------------------------------------------------------------------
     MÉTIERS — scène + points de risque positionnés (en % de la scène).
     x:null => pas de repère sur la scène (garantie globale).
     --------------------------------------------------------------------- */
  const METIERS = {
    restaurant: {
      nom: "Restaurant", hero: "assets/hero-resto.png",
      spots: [
        { gar: "incendie", label: "Piano de cuisson", x: 60, y: 31, img: "assets/resto/sinistre-incendie.png",
          risque: "Risque d'incendie", elem: "Flammes nues, gaz et graisses : première cause d'incendie en restauration.",
          titre: "Départ de feu au piano de cuisson",
          recit: "Une flambée de graisse embrase la plaque et la hotte ; le chef tente de maîtriser le feu à l'extincteur. Sans la garantie Incendie (Art. 1), la remise en état de la cuisine et le matériel détruit restent à votre charge." },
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
      ],
    },
    boucherie: {
      nom: "Boucherie", hero: "assets/hero-bouch.png",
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
      ],
    },
  };

  const MACIF_CG_URL = "https://www.macif.fr/files/live/sites/maciffr/files/conditions_generales_professionnel_entreprise/CG-ACTP-MAP-06-23.pdf";

  /* --------- ÉTAT --------- */
  const state = { step: "intro", metierId: null, choices: {} };

  const STEPS = [
    { id: "intro", label: "Métier" },
    { id: "explore", label: "Découverte" },
    { id: "protect", label: "Protection" },
    { id: "result", label: "Résultat" },
  ];

  /* --------- DOM --------- */
  const $ = (s) => document.querySelector(s);
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  let heroImg, markersEl, galleryEl, badgeEl, side, stepperEl, introEl, pop;

  function metier() { return METIERS[state.metierId]; }
  // liste des garanties présentes dans le métier (ordre GARANTIES)
  function gvarsOfMetier() {
    const set = new Set(metier().spots.map((s) => s.gar));
    return Object.keys(GARANTIES).filter((id) => set.has(id));
  }
  function spotByGar(id) { return metier().spots.find((s) => s.gar === id); }

  /* ====================================================================
     STEPPER
     ==================================================================== */
  function renderStepper() {
    stepperEl.innerHTML = "";
    const idx = STEPS.findIndex((s) => s.id === state.step);
    STEPS.forEach((s, i) => {
      const cls = "step" + (i === idx ? " active" : "") + (i < idx ? " done" : "");
      stepperEl.appendChild(el("div", cls,
        `<span class="step-num">${i < idx ? "✓" : i + 1}</span><span class="step-lbl">${s.label}</span>`));
      if (i < STEPS.length - 1) stepperEl.appendChild(el("div", "step-sep"));
    });
  }

  /* ====================================================================
     MARQUEURS (étapes 1 & 2)
     ==================================================================== */
  function renderMarkers() {
    markersEl.innerHTML = "";
    if (state.step !== "explore" && state.step !== "protect") return;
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
  }

  /* ====================================================================
     GALERIE SINISTRES (étape 3)
     ==================================================================== */
  function renderGallery() {
    galleryEl.innerHTML = "";
    badgeEl.className = "stage-badge";
    if (state.step !== "result") return;

    const exposed = gvarsOfMetier().filter((id) => !state.choices[id]);
    const vignettes = exposed.map(spotByGar).filter((s) => s && s.img);

    if (vignettes.length === 0) {
      badgeEl.className = "stage-badge show";
      badgeEl.innerHTML = `<div class="badge-pill ok"><span class="ic">✓</span>Établissement protégé</div>`;
      return;
    }
    const n = vignettes.length;
    const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
    galleryEl.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    vignettes.forEach((sp, i) => {
      const g = GARANTIES[sp.gar];
      const v = el("div", "vignette");
      v.style.animationDelay = (i * 60) + "ms";
      v.innerHTML =
        `<img src="${sp.img}" alt="${sp.titre}" />` +
        `<div class="cap">${sp.titre}<span class="chip">${g.art}</span></div>`;
      galleryEl.appendChild(v);
    });
  }

  /* ====================================================================
     POPOVER
     ==================================================================== */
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

  /* ====================================================================
     PANNEAU
     ==================================================================== */
  function premiumTotal() {
    return gvarsOfMetier().reduce((t, id) => t + (state.choices[id] ? GARANTIES[id].prix : 0), 0);
  }
  function macifNote() {
    return el("div", "macif-note",
      `Risques et garanties d'après le contrat <b>Multigarantie Activité Professionnelle</b> ` +
      `de la Macif (<a href="${MACIF_CG_URL}" target="_blank" rel="noopener">CG, version 06/2023</a>). ` +
      `Démonstration pédagogique — les montants sont indicatifs.`);
  }

  function renderPanel() {
    side.innerHTML = "";
    if (state.step === "explore") panelExplore();
    else if (state.step === "protect") panelProtect();
    else if (state.step === "result") panelResult();
  }

  function panelExplore() {
    side.appendChild(el("div", "panel-eyebrow", "Étape 1 sur 3"));
    side.appendChild(el("div", "panel-title", "Les risques de votre local"));
    side.appendChild(el("p", "panel-lead",
      "Survolez les repères sur la scène pour découvrir chaque risque et la " +
      "garantie du contrat Macif qui le couvre."));
    const list = el("div", "legend");
    gvarsOfMetier().forEach((id) => {
      const g = GARANTIES[id];
      list.appendChild(el("div", "legend-row",
        `<span class="legend-dot" style="background:${g.couleur}"></span>` +
        `<span class="legend-name">${g.court}</span><span class="legend-art">${g.art}</span>`));
    });
    side.appendChild(list);
    const btn = el("button", "btn btn-primary", "Choisir mes protections →");
    btn.onclick = () => goto("protect");
    side.appendChild(btn);
    side.appendChild(macifNote());
  }

  function panelProtect() {
    side.appendChild(el("div", "panel-eyebrow", "Étape 2 sur 3"));
    side.appendChild(el("div", "panel-title", "Vos protections"));
    side.appendChild(el("p", "panel-lead",
      "Activez ou non chaque garantie. Les éléments couverts passent au vert sur la scène, les autres au rouge."));

    const quick = el("div", "quick-row");
    const on = el("button", "btn btn-ghost", "Tout activer");
    on.onclick = () => { gvarsOfMetier().forEach((id) => (state.choices[id] = true)); panelProtect(); renderMarkers(); };
    const off = el("button", "btn btn-ghost", "Tout désactiver");
    off.onclick = () => { gvarsOfMetier().forEach((id) => (state.choices[id] = false)); panelProtect(); renderMarkers(); };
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
      card.querySelector(".switch").onclick = () => { state.choices[id] = !state.choices[id]; panelProtect(); renderMarkers(); };
      list.appendChild(card);
    });
    side.appendChild(list);

    const foot = el("div", "panel-foot");
    foot.appendChild(el("div", "premium", `<span>Prime estimée</span><b>${premiumTotal()} €<span style="font-size:13px;font-weight:400;color:var(--ink3)"> /mois</span></b>`));
    const btn = el("button", "btn btn-primary", "Voir le résultat →");
    btn.onclick = () => goto("result");
    foot.appendChild(btn);
    const prev = el("button", "btn btn-link", "← Revenir à la découverte");
    prev.onclick = () => goto("explore");
    foot.appendChild(prev);
    side.appendChild(foot);
  }

  function panelResult() {
    const gvars = gvarsOfMetier();
    const prot = gvars.filter((id) => state.choices[id]);
    const expo = gvars.filter((id) => !state.choices[id]);
    const score = Math.round((prot.length / gvars.length) * 100);
    const rc = score >= 80 ? "var(--ok)" : score >= 40 ? "var(--warn)" : "var(--ko)";

    side.appendChild(el("div", "panel-eyebrow", "Étape 3 sur 3"));
    side.appendChild(el("div", "panel-title", "Le verdict"));

    const gauge = el("div", "score-wrap");
    gauge.innerHTML =
      `<div class="score-ring" style="--p:${score};--rc:${rc}"><span>${score}%</span></div>` +
      `<div class="score-txt"><b>${prot.length}/${gvars.length}</b> garanties souscrites<br>` +
      `Prime : <b>${premiumTotal()} €</b>/mois</div>`;
    side.appendChild(gauge);

    if (expo.length === 0) {
      side.appendChild(el("div", "verdict verdict-ok",
        "Établissement entièrement protégé. En cas de sinistre, vous êtes couvert et l'activité continue."));
    } else {
      side.appendChild(el("div", "verdict verdict-ko",
        `${expo.length} risque${expo.length > 1 ? "s" : ""} non couvert${expo.length > 1 ? "s" : ""}. Voici ce qu'il se passe dans votre local :`));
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
        box.appendChild(el("div", "ok-row", `<span class="ic">✓</span> ${g.nom} <span style="margin-left:auto;font-size:11px;color:var(--ink3)">${g.art}</span>`));
      });
      side.appendChild(box);
    }

    const foot = el("div", "panel-foot");
    const back = el("button", "btn btn-primary", "← Ajuster mes garanties");
    back.onclick = () => goto("protect");
    foot.appendChild(back);
    const restart = el("button", "btn btn-link", "↺ Changer de métier");
    restart.onclick = () => goto("intro");
    foot.appendChild(restart);
    side.appendChild(foot);
    side.appendChild(macifNote());
  }

  /* ====================================================================
     INTRO
     ==================================================================== */
  function buildIntro() {
    introEl.innerHTML = "";
    const box = el("div", "intro-box");
    box.appendChild(el("div", "intro-eyebrow", "Assurance multirisque professionnelle"));
    box.appendChild(el("h1", "intro-title", "Visualisez les risques de votre local, pièce par pièce."));
    box.appendChild(el("p", "intro-sub",
      "Choisissez votre activité, explorez votre établissement en vue isométrique, " +
      "puis découvrez ce que vous risquez sans les bonnes garanties."));
    const cards = el("div", "metier-cards");
    [
      { id: "restaurant", nom: "Restaurant", ico: "🍽️", ok: true },
      { id: "boucherie", nom: "Boucherie", ico: "🥩", ok: true },
      { id: "bureau", nom: "Bureau / Conseil", ico: "🏢", ok: false },
      { id: "commerce", nom: "Commerce", ico: "🏪", ok: false },
    ].forEach((m) => {
      const c = el("button", "metier-card" + (m.ok ? "" : " soon"),
        `<div class="metier-ico">${m.ico}</div><div class="metier-nom">${m.nom}</div>` +
        (m.ok ? `<div class="metier-go">Explorer →</div>` : `<div class="metier-soon">Bientôt</div>`));
      if (m.ok) c.onclick = () => startMetier(m.id);
      cards.appendChild(c);
    });
    box.appendChild(cards);
    introEl.appendChild(box);
  }

  function startMetier(id) {
    state.metierId = id;
    state.choices = {};
    Object.keys(GARANTIES).forEach((g) => (state.choices[g] = false));
    heroImg.src = metier().hero;
    goto("explore");
  }

  /* ====================================================================
     NAVIGATION
     ==================================================================== */
  function goto(step) {
    state.step = step;
    hidePop();
    introEl.style.display = step === "intro" ? "flex" : "none";
    side.style.display = step === "intro" ? "none" : "block";
    $("#stage").classList.toggle("result", step === "result");
    renderStepper();
    renderMarkers();
    renderGallery();
    renderPanel();
  }

  /* ====================================================================
     INIT
     ==================================================================== */
  function init() {
    heroImg = $("#hero"); markersEl = $("#markers"); galleryEl = $("#gallery");
    badgeEl = $("#stageBadge"); side = $("#side"); stepperEl = $("#stepper");
    introEl = $("#intro"); pop = $("#pop");
    buildIntro();
    goto("intro");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
