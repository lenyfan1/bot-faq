/* =========================================================================
   RiskView — app.js
   Décor peint (scène isométrique) + couche interactive DOM :
   survol -> infobulles, étape protection -> badges, étape résultat -> sinistres.
   ========================================================================= */
(function () {
  "use strict";

  /* --------- GARANTIES --------- */
  const GARANTIES = [
    { id: "rc_pro", nom: "Responsabilité Civile Pro", icon: "🤝", couleur: "#4f9dde", prix: "≈ 15 €/mois",
      desc: "Couvre les dommages causés à un tiers : un client qui glisse, une intoxication, un serveur qui renverse un plat brûlant sur un convive.",
      sinistre: { titre: "Un client se blesse en salle",
        recit: "Un serveur glisse et renverse son plateau sur un client, qui chute et se blesse. Sans RC Pro, frais médicaux et indemnisation sont à votre charge — jusqu'à plusieurs dizaines de milliers d'euros." } },
    { id: "incendie", nom: "Multirisque Incendie", icon: "🔥", couleur: "#e8623c", prix: "≈ 40 €/mois",
      desc: "Couvre les départs de feu en cuisine : piano de cuisson, friteuse, graisse dans la hotte. Prend en charge le local, le matériel et les voisins.",
      sinistre: { titre: "Départ de feu au piano de cuisson",
        recit: "Une flambée de graisse embrase le piano et la hotte. Le feu ravage la cuisine. Sans garantie incendie, la remise en état et le matériel perdu ne sont pas indemnisés." } },
    { id: "elec", nom: "Dégâts électriques & Bris de machine", icon: "⚡", couleur: "#f0b429", prix: "≈ 22 €/mois",
      desc: "Couvre les courts-circuits et la panne des machines vitales (frigo, chambre froide) ainsi que la perte de la marchandise réfrigérée.",
      sinistre: { titre: "Court-circuit et frigo hors service",
        recit: "Une surtension fait exploser le compresseur du frigo. Toute la marchandise réfrigérée est perdue. Sans garantie, réparation et stock perdu restent à votre charge." } },
    { id: "eaux", nom: "Dégât des eaux", icon: "💧", couleur: "#33b5c9", prix: "≈ 12 €/mois",
      desc: "Couvre les fuites de plomberie et de la plonge. Prend en charge le séchage, les réparations et les dommages aux locaux voisins.",
      sinistre: { titre: "Fuite à la plonge",
        recit: "Un raccord cède sous l'évier : la cuisine est inondée et l'eau s'infiltre chez le voisin du dessous. Sans garantie, dégâts et recours du voisin sont pour vous." } },
    { id: "vol", nom: "Vol & Vandalisme", icon: "🔒", couleur: "#9b6dd6", prix: "≈ 18 €/mois",
      desc: "Couvre le cambriolage, l'effraction, le bris de vitrine et le vol de la caisse ou du stock en réserve.",
      sinistre: { titre: "Cambriolage de la caisse",
        recit: "De nuit, un individu force l'entrée et vide la caisse du comptoir, emportant aussi du stock. Sans garantie vol, ni le vol ni les dégâts d'effraction ne sont remboursés." } },
    { id: "pertes", nom: "Perte d'exploitation", icon: "📉", couleur: "#e0568b", prix: "≈ 25 €/mois",
      desc: "Compense la perte de chiffre d'affaires quand un sinistre force la fermeture : loyer, salaires et charges fixes le temps de rouvrir.",
      sinistre: { titre: "Fermeture forcée du restaurant",
        recit: "Après un sinistre, le restaurant doit fermer plusieurs semaines. Sans perte d'exploitation, loyer et salaires continuent de courir à vide, sans le moindre revenu." } },
  ];
  const GAR = {};
  GARANTIES.forEach((g) => (GAR[g.id] = g));

  /* --------- POINTS DE RISQUE (position en % de la scène) --------- */
  const HOTSPOTS = [
    { id: "four", gar: "incendie", x: 40, y: 30,
      tip: { titre: "Piano de cuisson & Four", risque: "Risque d'incendie",
        desc: "Flammes nues, gaz, graisses : première cause d'incendie en restauration.", garantie: "Multirisque Incendie" } },
    { id: "friteuse", gar: "incendie", x: 46, y: 25,
      tip: { titre: "Friteuse", risque: "Risque d'incendie / brûlure",
        desc: "Bains d'huile à 180 °C : une surchauffe enflamme la hotte en quelques secondes.", garantie: "Multirisque Incendie" } },
    { id: "evier", gar: "eaux", x: 53, y: 34,
      tip: { titre: "Plonge & Plomberie", risque: "Risque de dégât des eaux",
        desc: "Raccords sous pression en continu : une fuite peut inonder et toucher les voisins.", garantie: "Dégât des eaux" } },
    { id: "frigo", gar: "elec", x: 26, y: 32,
      tip: { titre: "Frigo / Chambre froide", risque: "Bris de machine",
        desc: "Une panne électrique = toute la marchandise réfrigérée perdue en quelques heures.", garantie: "Dégâts électriques & Bris de machine" } },
    { id: "stock", gar: "vol", x: 69, y: 28,
      tip: { titre: "Réserve & Stock", risque: "Risque de vol",
        desc: "Denrées, alcools, matériel : cible d'un cambriolage par effraction.", garantie: "Vol & Vandalisme" } },
    { id: "congel", gar: "elec", x: 77, y: 41,
      tip: { titre: "Congélateur / Chambre froide", risque: "Bris de machine",
        desc: "Équipement vital : une panne détruit tout le stock congelé.", garantie: "Dégâts électriques & Bris de machine" } },
    { id: "tables", gar: "rc_pro", x: 23, y: 55,
      tip: { titre: "Salle & Clients", risque: "Responsabilité civile",
        desc: "Chute, brûlure, intoxication : vous êtes responsable des dommages causés aux clients.", garantie: "RC Professionnelle" } },
    { id: "bar", gar: "vol", x: 62, y: 64,
      tip: { titre: "Comptoir & Caisse", risque: "Risque de vol de caisse",
        desc: "Espèces et TPE au comptoir : point sensible en cas d'effraction.", garantie: "Vol & Vandalisme" } },
    { id: "fenetre", gar: "vol", x: 15, y: 36,
      tip: { titre: "Vitrine & Devanture", risque: "Bris de glace",
        desc: "Vitrage exposé à la rue : vandalisme, effraction, bris accidentel.", garantie: "Vol & Vandalisme (Bris de glace)" } },
  ];

  /* --------- SINISTRES (image + position + taille en % de largeur) --------- */
  const SINISTRES = {
    incendie: { img: "assets/sinistre-incendie.png", x: 41, y: 24, w: 20, glow: true },
    elec:     { img: "assets/sinistre-elec.png",     x: 26, y: 26, w: 15, glow: true },
    eaux:     { img: "assets/sinistre-eaux.png",     x: 53, y: 31, w: 18 },
    vol:      { img: "assets/sinistre-vol.png",      x: 61, y: 60, w: 21 },
    rc_pro:   { img: "assets/sinistre-rc_pro.png",   x: 26, y: 53, w: 16 },
  };

  /* --------- ÉTAT --------- */
  const state = { step: "intro", metier: null, choices: {}, };
  GARANTIES.forEach((g) => (state.choices[g.id] = false));

  const STEPS = [
    { id: "intro", label: "Métier" },
    { id: "explore", label: "Découverte" },
    { id: "protect", label: "Protection" },
    { id: "result", label: "Résultat" },
  ];

  /* --------- DOM helpers --------- */
  const $ = (s) => document.querySelector(s);
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  let overlay, side, stepperEl, introEl, tooltip;

  /* ====================================================================
     STEPPER
     ==================================================================== */
  function renderStepper() {
    stepperEl.innerHTML = "";
    const idx = STEPS.findIndex((s) => s.id === state.step);
    STEPS.forEach((s, i) => {
      const cls = "step" + (i === idx ? " active" : "") + (i < idx ? " done" : "");
      const e = el("div", cls,
        `<span class="step-shield">${i < idx ? "✓" : i + 1}</span>` +
        `<span class="step-lbl">${s.label}</span>`);
      stepperEl.appendChild(e);
      if (i < STEPS.length - 1) stepperEl.appendChild(el("div", "step-sep"));
    });
  }

  /* ====================================================================
     COUCHE OVERLAY (hotspots / badges / sinistres)
     ==================================================================== */
  function renderOverlay() {
    overlay.innerHTML = "";
    const ferme = overlay.querySelector(".ferme");
    if (ferme) ferme.remove();

    if (state.step === "explore" || state.step === "protect") {
      HOTSPOTS.forEach((h) => {
        const gr = GAR[h.gar];
        const spot = el("div", "hotspot");
        spot.style.left = h.x + "%";
        spot.style.top = h.y + "%";
        let cls = "risk", label = "?";
        if (state.step === "protect") {
          if (state.choices[h.gar]) { cls = "ok"; label = "✓"; }
          else { cls = "ko"; label = "✗"; }
        }
        const med = el("div", "medallion " + cls, label);
        if (state.step === "explore") med.style.background =
          `radial-gradient(circle at 35% 30%, ${lighten(gr.couleur)}, ${gr.couleur})`;
        spot.appendChild(el("div", "halo"));
        spot.appendChild(med);
        spot.addEventListener("mouseenter", (e) => showTooltip(h, e));
        spot.addEventListener("mousemove", (e) => moveTooltip(e));
        spot.addEventListener("mouseleave", hideTooltip);
        overlay.appendChild(spot);
      });
    }

    if (state.step === "result") {
      GARANTIES.forEach((g) => {
        if (state.choices[g.id]) return;        // couvert -> pas de sinistre
        const s = SINISTRES[g.id];
        if (!s) return;
        const d = el("div", "sinistre" + (s.glow ? " glow" : ""));
        d.style.left = s.x + "%";
        d.style.top = s.y + "%";
        d.style.width = s.w + "%";
        d.appendChild(el("img")).src = s.img;
        overlay.appendChild(d);
      });
      // bandeau FERMÉ si perte d'exploitation non couverte ET un sinistre a eu lieu
      const anySinistre = GARANTIES.some((x) => x.id !== "pertes" && !state.choices[x.id]);
      if (!state.choices.pertes && anySinistre) {
        overlay.appendChild(el("div", "ferme", "✖ FERMÉ"));
      }
    }
  }

  function lighten(hex) {
    const n = parseInt(hex.slice(1), 16);
    let r = Math.min(255, ((n >> 16) & 255) + 60);
    let g = Math.min(255, ((n >> 8) & 255) + 60);
    let b = Math.min(255, (n & 255) + 60);
    return `rgb(${r},${g},${b})`;
  }

  /* ====================================================================
     TOOLTIP
     ==================================================================== */
  function showTooltip(h, ev) {
    const gr = GAR[h.gar];
    let statut = "";
    if (state.step === "protect") {
      statut = state.choices[h.gar]
        ? `<div class="tt-statut ok">✓ Protégé — ${gr.nom}</div>`
        : `<div class="tt-statut ko">✗ Non protégé — exposé au sinistre</div>`;
    }
    tooltip.innerHTML =
      `<div class="tt-head" style="background:${gr.couleur}">` +
      `<span class="tt-ico">${gr.icon}</span>${h.tip.titre}</div>` +
      `<div class="tt-body">` +
      `<div class="tt-risque">⚠ ${h.tip.risque}</div>` +
      `<p>${h.tip.desc}</p>` +
      `<div class="tt-gar">Garantie : <b>${h.tip.garantie}</b></div>` +
      statut + `</div>`;
    tooltip.style.display = "block";
    moveTooltip(ev);
  }
  function moveTooltip(ev) {
    const pad = 16;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    if (x + tw > window.innerWidth - 8) x = ev.clientX - tw - pad;
    if (y + th > window.innerHeight - 8) y = ev.clientY - th - pad;
    tooltip.style.left = Math.max(8, x) + "px";
    tooltip.style.top = Math.max(8, y) + "px";
  }
  function hideTooltip() { tooltip.style.display = "none"; }

  /* ====================================================================
     PANNEAU LATÉRAL
     ==================================================================== */
  function premiumTotal() {
    let t = 0;
    GARANTIES.forEach((g) => {
      if (state.choices[g.id]) { const m = g.prix.match(/(\d+)/); if (m) t += +m[1]; }
    });
    return t;
  }

  function renderPanel() {
    side.innerHTML = "";
    if (state.step === "explore") panelExplore();
    else if (state.step === "protect") panelProtect();
    else if (state.step === "result") panelResult();
  }

  function panelExplore() {
    side.appendChild(el("div", "panel-title", "Étape 1 — Découverte des risques"));
    side.appendChild(el("p", "panel-lead",
      "Survolez les médaillons <b>?</b> sur le restaurant pour découvrir chaque " +
      "risque et la garantie d'assurance qui le couvre."));
    const list = el("div", "risk-legend");
    GARANTIES.filter((g) => g.id !== "pertes").forEach((g) => {
      list.appendChild(el("div", "legend-row",
        `<span class="legend-dot" style="color:${g.couleur};background:${g.couleur}"></span>` +
        `<span class="legend-ico">${g.icon}</span>` +
        `<span class="legend-name">${g.nom}</span>`));
    });
    side.appendChild(list);
    const btn = el("button", "btn btn-primary", "Étape suivante : Protéger →");
    btn.onclick = () => goto("protect");
    side.appendChild(btn);
  }

  function panelProtect() {
    side.appendChild(el("div", "panel-title", "Étape 2 — Vos protections"));
    side.appendChild(el("p", "panel-lead",
      "Pour chaque garantie, protégez ou non l'établissement. Les éléments couverts " +
      "passent en <span class='g-ok'>vert</span>, les autres en <span class='g-ko'>rouge</span>."));

    const quick = el("div", "quick-row");
    const on = el("button", "btn btn-ghost", "Tout protéger");
    on.onclick = () => { GARANTIES.forEach((g) => (state.choices[g.id] = true)); panelProtect(); renderOverlay(); };
    const off = el("button", "btn btn-ghost", "Tout retirer");
    off.onclick = () => { GARANTIES.forEach((g) => (state.choices[g.id] = false)); panelProtect(); renderOverlay(); };
    quick.append(on, off);
    side.appendChild(quick);

    const list = el("div", "gar-list");
    GARANTIES.forEach((g) => {
      const sel = state.choices[g.id];
      const card = el("div", "gar-card" + (sel ? " on" : ""));
      card.innerHTML =
        `<div class="gar-head">` +
        `<span class="gar-ico" style="background:${g.couleur}">${g.icon}</span>` +
        `<div><div class="gar-nom">${g.nom}</div><div class="gar-prix">${g.prix}</div></div></div>` +
        `<p class="gar-desc">${g.desc}</p>` +
        `<div class="toggle-row">` +
        `<button class="tg tg-oui${sel ? " sel" : ""}">OUI</button>` +
        `<button class="tg tg-non${!sel ? " sel" : ""}">NON</button></div>`;
      card.querySelector(".tg-oui").onclick = () => { state.choices[g.id] = true; panelProtect(); renderOverlay(); };
      card.querySelector(".tg-non").onclick = () => { state.choices[g.id] = false; panelProtect(); renderOverlay(); };
      list.appendChild(card);
    });
    side.appendChild(list);

    const foot = el("div", "panel-foot");
    foot.appendChild(el("div", "premium", `Prime estimée : <b>${premiumTotal()} €</b>/mois`));
    const btn = el("button", "btn btn-primary", "Voir le résultat →");
    btn.onclick = () => goto("result");
    foot.appendChild(btn);
    side.appendChild(foot);

    const prev = el("button", "btn btn-link", "← Revenir à la découverte");
    prev.onclick = () => goto("explore");
    side.appendChild(prev);
  }

  function panelResult() {
    const prot = GARANTIES.filter((g) => state.choices[g.id]);
    const expo = GARANTIES.filter((g) => !state.choices[g.id]);
    const score = Math.round((prot.length / GARANTIES.length) * 100);

    side.appendChild(el("div", "panel-title", "Étape 3 — Le verdict"));
    const cls = score >= 80 ? "good" : score >= 40 ? "mid" : "bad";
    const gauge = el("div", "score-wrap",
      `<div class="score-ring ${cls}"><span>${score}%</span></div>` +
      `<div class="score-txt">${prot.length}/${GARANTIES.length} garanties souscrites` +
      `<br><small>Prime : ${premiumTotal()} €/mois</small></div>`);
    side.appendChild(gauge);

    if (expo.length === 0) {
      side.appendChild(el("div", "verdict verdict-ok",
        "✅ Établissement entièrement protégé. En cas de pépin, vous êtes couvert : l'activité continue sereinement."));
    } else {
      side.appendChild(el("div", "verdict verdict-ko",
        `⚠️ ${expo.length} risque(s) non couvert(s). Les sinistres se déclenchent dans le restaurant :`));
    }

    expo.forEach((g) => {
      const c = el("div", "sinistre-card");
      c.style.borderLeftColor = g.couleur;
      c.innerHTML =
        `<div class="sin-head"><span class="sin-ico">${g.icon}</span>${g.sinistre.titre}</div>` +
        `<p>${g.sinistre.recit}</p>` +
        `<div class="sin-fix">→ Garantie manquante : ${g.nom} (${g.prix})</div>`;
      side.appendChild(c);
    });

    if (prot.length) {
      const box = el("div", "ok-box", "<div class='ok-title'>Bien couvert</div>");
      prot.forEach((g) => box.appendChild(el("div", "ok-row", `${g.icon} ${g.nom} — sinistre évité`)));
      side.appendChild(box);
    }

    const foot = el("div", "panel-foot");
    const back = el("button", "btn btn-primary", "← Ajuster mes garanties");
    back.onclick = () => goto("protect");
    foot.appendChild(back);
    const restart = el("button", "btn btn-link", "↺ Recommencer");
    restart.onclick = () => { GARANTIES.forEach((g) => (state.choices[g.id] = false)); goto("intro"); };
    foot.appendChild(restart);
    side.appendChild(foot);
  }

  /* ====================================================================
     INTRO / MÉTIER
     ==================================================================== */
  function buildIntro() {
    introEl.innerHTML = "";
    const box = el("div", "intro-box");
    box.appendChild(el("h1", "intro-title", "Visualisez les risques d'assurance de votre local"));
    box.appendChild(el("p", "intro-sub",
      "Choisissez votre métier pour explorer votre établissement en vue isométrique " +
      "et découvrir les garanties adaptées."));
    const cards = el("div", "metier-cards");
    [
      { id: "restaurant", nom: "Restaurant", ico: "🍽️", ok: true },
      { id: "commerce", nom: "Commerce", ico: "🏪", ok: false },
      { id: "bureau", nom: "Bureau", ico: "🏢", ok: false },
      { id: "atelier", nom: "Atelier", ico: "🔧", ok: false },
    ].forEach((m) => {
      const c = el("button", "metier-card" + (m.ok ? "" : " soon"),
        `<div class="metier-ico">${m.ico}</div><div class="metier-nom">${m.nom}</div>` +
        (m.ok ? `<div class="metier-go">Explorer →</div>` : `<div class="metier-soon">Bientôt</div>`));
      if (m.ok) c.onclick = () => { state.metier = m.id; goto("explore"); };
      cards.appendChild(c);
    });
    box.appendChild(cards);
    introEl.appendChild(box);
  }

  /* ====================================================================
     NAVIGATION
     ==================================================================== */
  function goto(step) {
    state.step = step;
    hideTooltip();
    introEl.style.display = step === "intro" ? "flex" : "none";
    side.style.display = step === "intro" ? "none" : "block";
    renderStepper();
    renderOverlay();
    renderPanel();
  }

  /* ====================================================================
     INIT
     ==================================================================== */
  function init() {
    overlay = $("#overlay");
    side = $("#side");
    stepperEl = $("#stepper");
    introEl = $("#intro");
    tooltip = $("#tooltip");
    buildIntro();
    goto("intro");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
