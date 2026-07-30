/* =========================================================================
   app.js — Application : rendu continu, survol, parcours en étapes, sinistres.
   ========================================================================= */
(function (global) {
  "use strict";
  const I = global.Iso;
  const Sprites = global.Sprites;
  const SCENE = global.SCENE;
  const GARANTIES = global.GARANTIES;
  const GAR = global.GAR_BY_ID;

  const W = 940, H = 640;

  // ---- État ----
  const state = {
    step: "intro",             // intro | explore | protect | result
    metier: null,
    choices: {},               // garantieId -> bool (souscrite)
    hoveredId: null,
    time: 0,
    silhouettes: [],           // {id, poly, item} recalculés à chaque frame
    resultRevealed: 0,         // pour animation d'apparition des sinistres
  };
  GARANTIES.forEach((g) => (state.choices[g.id] = false));

  // ---- DOM ----
  let canvas, ctx, tooltip, side, stepperEl, introEl, stageWrap;

  function $(sel) { return document.querySelector(sel); }
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  // ========================================================================
  //  RENDU
  // ========================================================================
  function computeOrigin() {
    I.setOrigin(430, 150);
  }

  function drawItem(item, highlight) {
    const g = item;
    let sil = null;
    switch (item.kind) {
      case "four": sil = Sprites.four(ctx, g.gx, g.gy); break;
      case "friteuse": sil = Sprites.friteuse(ctx, g.gx, g.gy); break;
      case "tableauElec": sil = Sprites.tableauElec(ctx, g.gx, g.gy); break;
      case "evier": sil = Sprites.evier(ctx, g.gx, g.gy); break;
      case "frigo": sil = Sprites.frigo(ctx, g.gx, g.gy); break;
      case "etagere": sil = Sprites.etagere(ctx, g.gx, g.gy, g.d); break;
      case "bar": sil = Sprites.bar(ctx, g.gx, g.gy, g.d); break;
      case "table": sil = Sprites.tableRonde(ctx, g.gx, g.gy); break;
      case "plante": sil = Sprites.plante(ctx, g.gx, g.gy); break;
      case "extincteur": sil = Sprites.extincteur(ctx, g.gx, g.gy); break;
      case "vitrine": sil = Sprites.vitrine(ctx, g.gx, g.gy, g.d); break;
    }
    return sil;
  }

  function itemCenter(item) {
    const c = I.point(item.gx + item.w / 2, item.gy + item.d / 2);
    return { x: c.x, y: c.y - 20 };
  }

  function sortKey(o) {
    const w = o.w || 0.4, d = o.d || 0.4;
    return (o.gx + w) + (o.gy + d);
  }

  function outline(poly, color, glow) {
    ctx.save();
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 14; }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);

    // fond dégradé
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#2a2140");
    bg.addColorStop(1, "#1a1530");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    computeOrigin();

    // sols
    SCENE.zones.forEach((z) => Sprites.floorZone(ctx, z.x, z.y, z.w, z.d, z.base, z.alt));

    // libellés de zones
    ctx.save();
    ctx.font = "10px 'Courier New', monospace";
    ctx.fillStyle = "rgba(40,30,20,0.45)";
    ctx.textAlign = "center";
    SCENE.zones.forEach((z) => {
      const c = I.point(z.x + z.w / 2, z.y + z.d / 2);
      ctx.fillText(z.nom.toUpperCase(), c.x, c.y);
    });
    ctx.restore();

    // murs
    SCENE.walls.forEach((wl) => {
      if (wl.type === "right") Sprites.wallRight(ctx, wl.x, wl.y, wl.len, wl.h, wl.base);
      else Sprites.wallLeft(ctx, wl.x, wl.y, wl.len, wl.h, wl.base);
    });

    // renderables triés en profondeur (mobilier + personnages)
    const renders = [];
    SCENE.items.forEach((it) => renders.push({ kind: "item", ref: it, key: sortKey(it) }));
    SCENE.persos.forEach((p) => {
      // en résultat, un client tombe (sinistre RC Pro non couvert)
      renders.push({ kind: "perso", ref: p, key: p.gx + p.gy + 0.5 });
    });
    renders.sort((a, b) => a.key - b.key);

    state.silhouettes = [];
    const bob = Math.sin(state.time * 2) * 1.2;

    renders.forEach((r) => {
      if (r.kind === "item") {
        const sil = drawItem(r.ref);
        if (r.ref.interactive && sil) {
          state.silhouettes.push({ id: r.ref.id, poly: sil, item: r.ref });
        }
      } else {
        drawPerso(r.ref, bob);
      }
    });

    // surbrillances selon l'étape
    if (state.step === "explore") {
      // pastilles de risque + survol
      state.silhouettes.forEach((s) => {
        const gr = GAR[s.item.garantie];
        drawRiskPin(s.item, gr, s.id === state.hoveredId);
        if (s.id === state.hoveredId) outline(s.poly, "#ffffff", true);
      });
    } else if (state.step === "protect") {
      state.silhouettes.forEach((s) => {
        const covered = state.choices[s.item.garantie];
        const col = covered ? "#2ecc71" : "#e74c3c";
        outline(s.poly, col, s.id === state.hoveredId);
        const c = itemCenter(s.item);
        if (covered) Sprites.shield(ctx, c.x, c.y - 24);
        else Sprites.alertBubble(ctx, c.x, c.y - 24);
      });
    } else if (state.step === "result") {
      drawResultEffects();
    }
  }

  function drawPerso(p, bob) {
    // en résultat : client à terre si RC Pro non couverte
    if (state.step === "result" && p.role === "client" && p.id === "client1" &&
        !state.choices.rc_pro) {
      Sprites.perso(ctx, p.gx + 0.6, p.gy + 0.6, p.colors, { fallen: true });
      return;
    }
    const lift = p.role === "client" ? 0 : bob;
    Sprites.perso(ctx, p.gx, p.gy, p.colors, { lift: Math.max(0, lift) });
  }

  function drawRiskPin(item, gr, active) {
    const c = itemCenter(item);
    const y = c.y - 30 + Math.sin(state.time * 3 + item.gx) * 2;
    ctx.save();
    // tige
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x, y);
    ctx.stroke();
    // pastille
    ctx.fillStyle = gr.couleur;
    ctx.beginPath();
    ctx.arc(c.x, y, active ? 11 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = (active ? "12" : "10") + "px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", c.x, y + 1);
    ctx.restore();
  }

  function drawResultEffects() {
    const t = state.time;
    const byId = {};
    SCENE.items.forEach((it) => (byId[it.id] = it));

    function centerOf(id, dy) {
      const it = byId[id];
      if (!it) return null;
      const c = itemCenter(it);
      return { x: c.x, y: c.y + (dy || 0) };
    }

    GARANTIES.forEach((g) => {
      const covered = state.choices[g.id];
      if (covered) {
        // bouclier vert sur les éléments couverts
        g.elements.forEach((eid) => {
          const c = centerOf(eid, -22);
          if (c) Sprites.shield(ctx, c.x, c.y);
        });
        return;
      }
      // sinistre !
      switch (g.id) {
        case "incendie": {
          ["four", "friteuse"].forEach((id) => {
            const c = centerOf(id, -6);
            if (c) { Sprites.smoke(ctx, c.x, c.y - 20, t, 1); Sprites.fire(ctx, c.x, c.y, t, 1.1); }
          });
          break;
        }
        case "elec": {
          const c = centerOf("tableau", -8);
          if (c) Sprites.sparks(ctx, c.x, c.y, t);
          const f = centerOf("frigo", -30);
          if (f) Sprites.alertBubble(ctx, f.x, f.y);
          break;
        }
        case "eaux": {
          const it = byId["evier"];
          const base = I.point(it.gx + it.w / 2, it.gy + it.d + 0.6);
          Sprites.water(ctx, base.x, base.y, t, 46, 22);
          break;
        }
        case "vol": {
          const v = byId["vitrine"];
          if (v) Sprites.brokenGlass(ctx, [
            I.point(v.gx, v.gy), I.point(v.gx, v.gy),
            I.point(v.gx + 0.1, v.gy + v.d), I.point(v.gx + 0.1, v.gy + v.d),
          ]);
          ["bar", "stock"].forEach((id) => {
            const c = centerOf(id, -26);
            if (c) Sprites.alertBubble(ctx, c.x, c.y);
          });
          break;
        }
        case "rc_pro": {
          const c = centerOf("salle", -34);
          if (c) Sprites.alertBubble(ctx, c.x + 18, c.y);
          break;
        }
        case "pertes": {
          // bandeau FERMÉ si un sinistre a eu lieu
          const anySinistre = GARANTIES.some((x) => x.id !== "pertes" && !state.choices[x.id]);
          if (anySinistre) drawClosedBanner(t);
          break;
        }
      }
    });
  }

  function drawClosedBanner(t) {
    ctx.save();
    ctx.translate(W - 150, 90);
    ctx.rotate(-0.12);
    const pulse = 0.6 + 0.4 * Math.abs(Math.sin(t * 2));
    ctx.fillStyle = `rgba(200,30,40,${pulse})`;
    ctx.fillRect(-90, -20, 180, 40);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.strokeRect(-90, -20, 180, 40);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 20px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✖ FERMÉ", 0, 1);
    ctx.restore();
  }

  // ========================================================================
  //  BOUCLE
  // ========================================================================
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    render();
    requestAnimationFrame(loop);
  }

  // ========================================================================
  //  SURVOL
  // ========================================================================
  function onMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const my = (ev.clientY - rect.top) * (canvas.height / rect.height);

    let found = null;
    // du plus proche (dessiné en dernier) au plus loin
    for (let i = state.silhouettes.length - 1; i >= 0; i--) {
      const s = state.silhouettes[i];
      if (I.inPoly(mx, my, s.poly)) { found = s; break; }
    }
    state.hoveredId = found ? found.id : null;

    if (found && state.step !== "result") {
      showTooltip(found.item, ev.clientX, ev.clientY);
      canvas.style.cursor = "pointer";
    } else {
      hideTooltip();
      canvas.style.cursor = "default";
    }
  }

  function showTooltip(item, cx, cy) {
    const gr = GAR[item.garantie];
    const covered = state.choices[item.garantie];
    let statut = "";
    if (state.step === "protect") {
      statut = covered
        ? `<div class="tt-statut ok">✓ Protégé — ${gr.nom}</div>`
        : `<div class="tt-statut ko">✗ Non protégé — exposé au sinistre</div>`;
    }
    tooltip.innerHTML =
      `<div class="tt-head" style="background:${gr.couleur}">` +
      `<span class="tt-ico">${gr.icon}</span>${item.tip.titre}</div>` +
      `<div class="tt-body">` +
      `<div class="tt-risque">⚠ ${item.tip.risque}</div>` +
      `<p>${item.tip.desc}</p>` +
      `<div class="tt-gar">Garantie : <b>${item.tip.garantie}</b></div>` +
      statut +
      `</div>`;
    tooltip.style.display = "block";
    const pad = 16;
    let x = cx + pad, y = cy + pad;
    const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    if (x + tw > window.innerWidth - 8) x = cx - tw - pad;
    if (y + th > window.innerHeight - 8) y = cy - th - pad;
    tooltip.style.left = Math.max(8, x) + "px";
    tooltip.style.top = Math.max(8, y) + "px";
  }
  function hideTooltip() { tooltip.style.display = "none"; }

  // ========================================================================
  //  PARCOURS / UI
  // ========================================================================
  const STEPS = [
    { id: "intro", label: "Métier" },
    { id: "explore", label: "Découverte" },
    { id: "protect", label: "Protection" },
    { id: "result", label: "Résultat" },
  ];

  function renderStepper() {
    stepperEl.innerHTML = "";
    const activeIdx = STEPS.findIndex((s) => s.id === state.step);
    STEPS.forEach((s, i) => {
      const e = el("div", "step" + (i === activeIdx ? " active" : "") + (i < activeIdx ? " done" : ""));
      e.innerHTML = `<span class="step-num">${i < activeIdx ? "✓" : i + 1}</span>` +
        `<span class="step-lbl">${s.label}</span>`;
      stepperEl.appendChild(e);
      if (i < STEPS.length - 1) stepperEl.appendChild(el("div", "step-sep"));
    });
  }

  function goto(step) {
    state.step = step;
    state.hoveredId = null;
    hideTooltip();
    introEl.style.display = step === "intro" ? "flex" : "none";
    side.style.display = step === "intro" ? "none" : "block";
    renderStepper();
    renderPanel();
  }

  function premiumTotal() {
    let total = 0;
    GARANTIES.forEach((g) => {
      if (state.choices[g.id]) {
        const m = g.prix.match(/(\d+)/);
        if (m) total += parseInt(m[1], 10);
      }
    });
    return total;
  }

  function renderPanel() {
    side.innerHTML = "";
    if (state.step === "explore") renderExplorePanel();
    else if (state.step === "protect") renderProtectPanel();
    else if (state.step === "result") renderResultPanel();
    else side.innerHTML = "";
  }

  function renderExplorePanel() {
    side.appendChild(el("div", "panel-title", "🔍 Étape 1 — Découverte des risques"));
    side.appendChild(el("p", "panel-lead",
      "Survolez les points <b>?</b> colorés dans le restaurant pour découvrir " +
      "chaque risque et la garantie d'assurance qui le couvre."));

    const list = el("div", "risk-legend");
    GARANTIES.filter((g) => g.id !== "pertes").forEach((g) => {
      const row = el("div", "legend-row");
      row.innerHTML =
        `<span class="legend-dot" style="background:${g.couleur}"></span>` +
        `<span class="legend-ico">${g.icon}</span>` +
        `<span class="legend-name">${g.nom}</span>`;
      list.appendChild(row);
    });
    side.appendChild(list);

    const btn = el("button", "btn btn-primary", "Étape suivante : Protéger →");
    btn.onclick = () => goto("protect");
    side.appendChild(btn);
  }

  function renderProtectPanel() {
    side.appendChild(el("div", "panel-title", "🛡️ Étape 2 — Vos protections"));
    side.appendChild(el("p", "panel-lead",
      "Pour chaque garantie, choisissez de protéger ou non votre établissement. " +
      "Les éléments couverts passent en <span class='g-ok'>vert</span>, les autres en " +
      "<span class='g-ko'>rouge</span>."));

    const quick = el("div", "quick-row");
    const allOn = el("button", "btn btn-ghost", "Tout protéger");
    allOn.onclick = () => { GARANTIES.forEach((g) => (state.choices[g.id] = true)); renderProtectPanel(); };
    const allOff = el("button", "btn btn-ghost", "Tout retirer");
    allOff.onclick = () => { GARANTIES.forEach((g) => (state.choices[g.id] = false)); renderProtectPanel(); };
    quick.appendChild(allOn); quick.appendChild(allOff);
    side.appendChild(quick);

    const list = el("div", "gar-list");
    GARANTIES.forEach((g) => {
      const on = state.choices[g.id];
      const card = el("div", "gar-card" + (on ? " on" : ""));
      card.innerHTML =
        `<div class="gar-head">` +
        `<span class="gar-ico" style="background:${g.couleur}">${g.icon}</span>` +
        `<div class="gar-meta"><div class="gar-nom">${g.nom}</div>` +
        `<div class="gar-prix">${g.prix}</div></div>` +
        `</div>` +
        `<p class="gar-desc">${g.desc}</p>` +
        `<div class="toggle-row">` +
        `<button class="tg tg-oui${on ? " sel" : ""}">OUI</button>` +
        `<button class="tg tg-non${!on ? " sel" : ""}">NON</button>` +
        `</div>`;
      card.querySelector(".tg-oui").onclick = () => { state.choices[g.id] = true; renderProtectPanel(); };
      card.querySelector(".tg-non").onclick = () => { state.choices[g.id] = false; renderProtectPanel(); };
      list.appendChild(card);
    });
    side.appendChild(list);

    const foot = el("div", "panel-foot");
    foot.innerHTML = `<div class="premium">Prime estimée : <b>${premiumTotal()} €</b>/mois</div>`;
    const btn = el("button", "btn btn-primary", "Voir le résultat →");
    btn.onclick = () => { goto("result"); };
    foot.appendChild(btn);
    side.appendChild(foot);

    const prev = el("button", "btn btn-link", "← Revenir à la découverte");
    prev.onclick = () => goto("explore");
    side.appendChild(prev);
  }

  function renderResultPanel() {
    const protectedGar = GARANTIES.filter((g) => state.choices[g.id]);
    const exposedGar = GARANTIES.filter((g) => !state.choices[g.id]);
    const score = Math.round((protectedGar.length / GARANTIES.length) * 100);

    side.appendChild(el("div", "panel-title", "📋 Étape 3 — Le verdict"));

    const gauge = el("div", "score-wrap");
    let scoreClass = score >= 80 ? "good" : score >= 40 ? "mid" : "bad";
    gauge.innerHTML =
      `<div class="score-ring ${scoreClass}"><span>${score}%</span></div>` +
      `<div class="score-txt">${protectedGar.length}/${GARANTIES.length} garanties souscrites` +
      `<br><small>Prime : ${premiumTotal()} €/mois</small></div>`;
    side.appendChild(gauge);

    if (exposedGar.length === 0) {
      side.appendChild(el("div", "verdict verdict-ok",
        "✅ Établissement entièrement protégé. En cas de pépin, vous êtes couvert : " +
        "l'activité continue sereinement."));
    } else {
      side.appendChild(el("div", "verdict verdict-ko",
        `⚠️ ${exposedGar.length} risque(s) non couvert(s). Regardez les sinistres se ` +
        `déclencher dans le restaurant :`));
    }

    // sinistres
    exposedGar.forEach((g) => {
      const c = el("div", "sinistre-card");
      c.style.borderColor = g.couleur;
      c.innerHTML =
        `<div class="sin-head"><span class="sin-ico">${g.icon}</span>` +
        `<b>${g.sinistre.titre}</b></div>` +
        `<p>${g.sinistre.recit}</p>` +
        `<div class="sin-fix">→ Garantie manquante : <b>${g.nom}</b> (${g.prix})</div>`;
      side.appendChild(c);
    });

    // garanties OK
    if (protectedGar.length) {
      const okBox = el("div", "ok-box");
      okBox.innerHTML = "<div class='ok-title'>Bien couvert :</div>";
      protectedGar.forEach((g) => {
        okBox.appendChild(el("div", "ok-row", `<span>${g.icon}</span> ${g.nom} — sinistre évité`));
      });
      side.appendChild(okBox);
    }

    const foot = el("div", "panel-foot");
    const back = el("button", "btn btn-primary", "← Ajuster mes garanties");
    back.onclick = () => goto("protect");
    foot.appendChild(back);
    const restart = el("button", "btn btn-link", "↺ Recommencer");
    restart.onclick = () => {
      GARANTIES.forEach((g) => (state.choices[g.id] = false));
      goto("intro");
    };
    foot.appendChild(restart);
    side.appendChild(foot);
  }

  // ---- Intro / choix métier ----
  function buildIntro() {
    introEl.innerHTML = "";
    const box = el("div", "intro-box");
    box.appendChild(el("h1", "intro-title", "Visualisez les risques d'assurance de votre local"));
    box.appendChild(el("p", "intro-sub", "Choisissez votre métier pour explorer votre établissement en 3D isométrique et découvrir les garanties adaptées."));
    const cards = el("div", "metier-cards");

    const metiers = [
      { id: "restaurant", nom: "Restaurant", ico: "🍽️", dispo: true },
      { id: "commerce", nom: "Commerce", ico: "🏪", dispo: false },
      { id: "bureau", nom: "Bureau", ico: "🏢", dispo: false },
      { id: "atelier", nom: "Atelier", ico: "🔧", dispo: false },
    ];
    metiers.forEach((m) => {
      const c = el("button", "metier-card" + (m.dispo ? "" : " soon"));
      c.innerHTML = `<div class="metier-ico">${m.ico}</div><div class="metier-nom">${m.nom}</div>` +
        (m.dispo ? `<div class="metier-go">Explorer →</div>` : `<div class="metier-soon">Bientôt</div>`);
      if (m.dispo) c.onclick = () => { state.metier = m.id; goto("explore"); };
      cards.appendChild(c);
    });
    box.appendChild(cards);
    introEl.appendChild(box);
  }

  // ========================================================================
  //  INIT
  // ========================================================================
  function init() {
    canvas = $("#stage");
    canvas.width = W; canvas.height = H;
    ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    tooltip = $("#tooltip");
    side = $("#side");
    stepperEl = $("#stepper");
    introEl = $("#intro");
    stageWrap = $("#stage-wrap");

    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", () => { state.hoveredId = null; hideTooltip(); });

    buildIntro();
    renderStepper();
    goto("intro");
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
