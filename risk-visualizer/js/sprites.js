/* =========================================================================
   sprites.js — Sprites pixel-art procéduraux (mobilier, personnages, effets)
   Chaque fonction dessine dans le contexte et renvoie une silhouette écran.
   Expose un objet global `Sprites`.
   ========================================================================= */
(function (global) {
  "use strict";
  const I = global.Iso;

  function dot(ctx, x, y, s, c) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, s, s);
  }

  const Sprites = {
    /* --------- SOLS & MURS --------- */
    floorZone(ctx, x0, y0, w, d, base, alt) {
      for (let ix = 0; ix < w; ix++) {
        for (let iy = 0; iy < d; iy++) {
          const c = (ix + iy) % 2 === 0 ? base : alt;
          I.tile(ctx, x0 + ix, y0 + iy, c, I.shade(base, -22));
        }
      }
    },

    // Mur arrière-gauche (le long de l'axe y, à gx constant)
    wallLeft(ctx, gx, y0, len, h, base) {
      const pal = I.palette(base);
      for (let i = 0; i < len; i++) {
        const A = I.point(gx, y0 + i);
        const D = I.point(gx, y0 + i + 1);
        I.poly(ctx, [
          { x: A.x, y: A.y - h }, { x: D.x, y: D.y - h },
          { x: D.x, y: D.y }, { x: A.x, y: A.y },
        ], pal.right, { c: pal.line, w: 1 });
      }
    },

    // Mur arrière-droit (le long de l'axe x, à gy constant)
    wallRight(ctx, x0, gy, len, h, base) {
      const pal = I.palette(base);
      for (let i = 0; i < len; i++) {
        const A = I.point(x0 + i, gy);
        const B = I.point(x0 + i + 1, gy);
        I.poly(ctx, [
          { x: A.x, y: A.y - h }, { x: B.x, y: B.y - h },
          { x: B.x, y: B.y }, { x: A.x, y: A.y },
        ], pal.left, { c: pal.line, w: 1 });
      }
    },

    /* --------- CUISINE --------- */
    // Piano de cuisson / four
    four(ctx, gx, gy) {
      const steel = I.palette("#8f98a3");
      const sil = I.box(ctx, gx, gy, 1.7, 1, 34, steel);
      const t = I.point(gx + 0.85, gy + 0.5);
      const topY = t.y - 34;
      // plaques
      for (let i = 0; i < 2; i++) {
        dot(ctx, t.x - 20 + i * 22, topY - 2, 12, "#2b2f36");
        dot(ctx, t.x - 18 + i * 22, topY, 8, "#3a3f47");
      }
      // porte de four (face avant gauche)
      const f = I.point(gx, gy + 1);
      dot(ctx, f.x + 6, f.y - 26, 22, "#2b2f36");
      dot(ctx, f.x + 10, f.y - 22, 14, "#454b54");
      dot(ctx, f.x + 12, f.y - 12, 10, "#1c1f24"); // vitre
      return sil;
    },

    friteuse(ctx, gx, gy) {
      const steel = I.palette("#9aa3ad");
      const sil = I.box(ctx, gx, gy, 0.85, 0.85, 26, steel);
      const t = I.point(gx + 0.42, gy + 0.42);
      // bacs d'huile
      dot(ctx, t.x - 12, t.y - 30, 10, "#caa23a");
      dot(ctx, t.x + 2, t.y - 30, 10, "#caa23a");
      dot(ctx, t.x - 11, t.y - 29, 8, "#e6c860");
      dot(ctx, t.x + 3, t.y - 29, 8, "#e6c860");
      return sil;
    },

    // Hotte aspirante (suspendue)
    hotte(ctx, gx, gy) {
      const pal = I.palette("#b6bec7");
      return I.box(ctx, gx, gy, 1.7, 1, 12, pal); // dessinée haute via origine décalée
    },

    tableauElec(ctx, gx, gy) {
      const pal = I.palette("#d7d2b4");
      const sil = I.box(ctx, gx, gy, 0.5, 0.35, 22, pal);
      const f = I.point(gx, gy + 0.35);
      dot(ctx, f.x + 3, f.y - 18, 12, "#b8b28c");
      // disjoncteurs
      for (let i = 0; i < 3; i++) dot(ctx, f.x + 5 + i * 3, f.y - 15, 2, "#3a3f47");
      dot(ctx, f.x + 5, f.y - 10, 8, "#e2c14a"); // étiquette danger
      dot(ctx, f.x + 8, f.y - 8, 2, "#000");
      return sil;
    },

    frigo(ctx, gx, gy) {
      const pal = I.palette("#c9d0d6");
      const sil = I.box(ctx, gx, gy, 1, 1, 44, pal);
      const f = I.point(gx, gy + 1);
      // poignée verticale
      dot(ctx, f.x + 8, f.y - 40, 3, "#5a6069");
      dot(ctx, f.x + 8, f.y - 30, 3, "#5a6069");
      // séparation portes
      ctx.strokeStyle = I.shade("#c9d0d6", -40);
      ctx.beginPath();
      ctx.moveTo(f.x + 2, f.y - 42);
      ctx.lineTo(f.x + 2, f.y - 2);
      ctx.stroke();
      return sil;
    },

    // Plonge / évier (plomberie)
    evier(ctx, gx, gy) {
      const pal = I.palette("#aeb6bf");
      const sil = I.box(ctx, gx, gy, 1.7, 0.9, 20, pal);
      const t = I.point(gx + 0.85, gy + 0.45);
      dot(ctx, t.x - 16, t.y - 22, 12, "#5b6570"); // bac
      dot(ctx, t.x + 2, t.y - 22, 12, "#5b6570");
      dot(ctx, t.x - 14, t.y - 20, 8, "#7d8791");
      dot(ctx, t.x + 4, t.y - 20, 8, "#7d8791");
      // robinet
      ctx.strokeStyle = "#cfd6dc";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.x + 14, t.y - 20);
      ctx.lineTo(t.x + 14, t.y - 34);
      ctx.lineTo(t.x + 4, t.y - 34);
      ctx.stroke();
      return sil;
    },

    /* --------- RÉSERVE --------- */
    etagere(ctx, gx, gy, d) {
      d = d || 2.4;
      const pal = I.palette("#9c6b3f");
      const sil = I.box(ctx, gx, gy, 0.8, d, 40, pal);
      // cartons / conserves sur les niveaux
      const cols = ["#c98b4e", "#d8a15f", "#b5793d", "#e0b070"];
      for (let lvl = 0; lvl < 3; lvl++) {
        const yy = lvl * 13;
        for (let j = 0; j < Math.floor(d * 1.6); j++) {
          const p = I.point(gx + 0.1, gy + 0.2 + j * 0.6);
          dot(ctx, p.x + 2, p.y - 36 + yy, 9, cols[(j + lvl) % cols.length]);
          dot(ctx, p.x + 3, p.y - 35 + yy, 6, I.shade(cols[(j + lvl) % cols.length], 25));
        }
      }
      return sil;
    },

    /* --------- SALLE --------- */
    bar(ctx, gx, gy, d) {
      d = d || 3;
      const wood = I.palette("#7a4a2b");
      const sil = I.box(ctx, gx, gy, 0.9, d, 30, wood);
      // comptoir plus clair
      const A = I.point(gx, gy), B = I.point(gx + 0.9, gy);
      const C = I.point(gx + 0.9, gy + d), D = I.point(gx, gy + d);
      I.poly(ctx, [
        { x: A.x, y: A.y - 33 }, { x: B.x, y: B.y - 33 },
        { x: C.x, y: C.y - 33 }, { x: D.x, y: D.y - 33 },
      ], "#9c6b3f");
      return sil;
    },

    tableRonde(ctx, gx, gy) {
      const chairPal = I.palette("#5a4632");
      // chaises (4)
      I.box(ctx, gx - 0.55, gy + 0.35, 0.35, 0.35, 16, chairPal);
      I.box(ctx, gx + 0.85, gy + 0.35, 0.35, 0.35, 16, chairPal);
      I.box(ctx, gx + 0.35, gy - 0.55, 0.35, 0.35, 16, chairPal);
      I.box(ctx, gx + 0.35, gy + 0.85, 0.35, 0.35, 16, chairPal);
      // table
      const pal = I.palette("#c24d3f");
      const sil = I.cylinder(ctx, gx + 0.5, gy + 0.5, 0.7, 0.7, 26, pal);
      // nappe reflet + couverts
      const t = I.point(gx + 0.5, gy + 0.5);
      dot(ctx, t.x - 3, t.y - 30, 4, "#e7ded0");
      dot(ctx, t.x + 4, t.y - 29, 2, "#cfc7ba");
      return sil;
    },

    /* --------- ENTRÉE / TERRASSE --------- */
    vitrine(ctx, gx, gy, d) {
      d = d || 2.4;
      const frame = I.palette("#3f4a57");
      const sil = I.box(ctx, gx, gy, 0.18, d, 46, frame);
      // vitre teintée
      const A = I.point(gx + 0.09, gy);
      const D = I.point(gx + 0.09, gy + d);
      I.poly(ctx, [
        { x: A.x, y: A.y - 44 }, { x: D.x, y: D.y - 44 },
        { x: D.x, y: D.y - 4 }, { x: A.x, y: A.y - 4 },
      ], "rgba(150,205,225,0.45)");
      // reflets
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 2;
      for (let i = 0; i < d; i++) {
        const p = I.point(gx + 0.09, gy + i + 0.3);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 38);
        ctx.lineTo(p.x, p.y - 12);
        ctx.stroke();
      }
      return sil;
    },

    plante(ctx, gx, gy) {
      const pot = I.palette("#a4562f");
      const sil = I.box(ctx, gx, gy, 0.5, 0.5, 14, pot);
      const t = I.point(gx + 0.25, gy + 0.25);
      dot(ctx, t.x - 8, t.y - 30, 8, "#2f7d3f");
      dot(ctx, t.x, t.y - 34, 8, "#3a9350");
      dot(ctx, t.x - 4, t.y - 24, 8, "#276a35");
      dot(ctx, t.x + 4, t.y - 26, 6, "#3a9350");
      return sil;
    },

    extincteur(ctx, gx, gy) {
      const pal = I.palette("#c0392b");
      const sil = I.box(ctx, gx, gy, 0.3, 0.3, 18, pal);
      const t = I.point(gx + 0.15, gy + 0.15);
      dot(ctx, t.x - 3, t.y - 20, 5, "#2b2f36");
      return sil;
    },

    /* --------- PERSONNAGES --------- */
    // Personnage simple façon avatar : tête, torse, jambes
    perso(ctx, gx, gy, colors, opts) {
      opts = opts || {};
      const p = I.point(gx, gy);
      const x = p.x, y = p.y - (opts.lift || 0);
      const fallen = opts.fallen;
      if (fallen) {
        // couché au sol
        dot(ctx, x - 12, y - 6, 24, colors.body);
        dot(ctx, x + 10, y - 8, 9, colors.skin);
        return [{ x: x - 14, y: y - 12 }, { x: x + 20, y: y - 12 }, { x: x + 20, y: y + 4 }, { x: x - 14, y: y + 4 }];
      }
      // ombre
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(x, y, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // jambes
      dot(ctx, x - 5, y - 12, 4, colors.legs);
      dot(ctx, x + 1, y - 12, 4, colors.legs);
      // torse
      dot(ctx, x - 6, y - 26, 12, colors.body);
      dot(ctx, x - 5, y - 25, 10, I.shade(colors.body, 18));
      // bras
      dot(ctx, x - 8, y - 24, 3, colors.body);
      dot(ctx, x + 5, y - 24, 3, colors.body);
      // tête
      dot(ctx, x - 5, y - 38, 10, colors.skin);
      dot(ctx, x - 5, y - 40, 10, colors.hair);
      dot(ctx, x - 5, y - 34, 10, colors.skin);
      // yeux
      dot(ctx, x - 3, y - 31, 2, "#222");
      dot(ctx, x + 1, y - 31, 2, "#222");
      return [{ x: x - 10, y: y - 42 }, { x: x + 8, y: y - 42 }, { x: x + 8, y: y }, { x: x - 10, y: y }];
    },

    /* --------- EFFETS DE SINISTRE --------- */
    fire(ctx, sx, sy, t, scale) {
      scale = scale || 1;
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 3;
        const r = (8 + Math.sin(t * 6 + i) * 5) * scale;
        const fx = sx + Math.cos(a) * r * 0.7;
        const fy = sy - Math.abs(Math.sin(t * 5 + i)) * 26 * scale - 4;
        const cols = ["#ffd23f", "#ff8c1a", "#ff5722", "#e53935"];
        const c = cols[i % cols.length];
        const s = (3 + Math.sin(t * 7 + i) * 2) * scale;
        dot(ctx, fx, fy, Math.max(2, s), c);
      }
      // coeur
      dot(ctx, sx - 4 * scale, sy - 10 * scale, 8 * scale, "#ffce3a");
    },

    smoke(ctx, sx, sy, t, scale) {
      scale = scale || 1;
      for (let i = 0; i < 6; i++) {
        const ph = (t * 0.6 + i / 6) % 1;
        const fy = sy - ph * 60 * scale;
        const fx = sx + Math.sin(t * 2 + i) * 10 * scale;
        const alpha = 0.35 * (1 - ph);
        ctx.fillStyle = `rgba(70,70,80,${alpha})`;
        ctx.beginPath();
        ctx.arc(fx, fy, (5 + ph * 10) * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    },

    sparks(ctx, sx, sy, t) {
      const flash = (Math.sin(t * 20) + 1) / 2;
      ctx.fillStyle = `rgba(255,240,140,${0.3 + flash * 0.5})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 14 + flash * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff27a";
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + t * 5;
        const r = 6 + ((t * 60 + i * 9) % 22);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        ctx.stroke();
      }
      // éclair
      if (flash > 0.7) {
        ctx.strokeStyle = "#9be7ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 6, sy + 12);
        ctx.lineTo(sx - 4, sy + 16);
        ctx.lineTo(sx + 4, sy + 30);
        ctx.stroke();
      }
    },

    water(ctx, cx, cy, t, w, h) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "#3d8fd1";
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, h, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = "#7fc4f0";
      for (let i = 0; i < 3; i++) {
        const r = ((t * 40 + i * 20) % Math.max(w, 30));
        ctx.globalAlpha = 0.4 * (1 - r / Math.max(w, 30));
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (h / w), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    },

    // Vitre brisée
    brokenGlass(ctx, poly) {
      const cx = (poly[0].x + poly[2].x) / 2;
      const cy = (poly[0].y + poly[2].y) / 2;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * (18 + (i % 3) * 8), cy + Math.sin(a) * (24 + (i % 2) * 8));
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(200,230,245,0.6)";
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
    },

    // Bulle "!" d'alerte
    alertBubble(ctx, sx, sy) {
      ctx.fillStyle = "#e53935";
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", sx, sy + 1);
    },

    // Bouclier "protégé"
    shield(ctx, sx, sy) {
      ctx.fillStyle = "#2ecc71";
      ctx.beginPath();
      ctx.moveTo(sx, sy - 9);
      ctx.lineTo(sx + 8, sy - 5);
      ctx.lineTo(sx + 8, sy + 3);
      ctx.lineTo(sx, sy + 10);
      ctx.lineTo(sx - 8, sy + 3);
      ctx.lineTo(sx - 8, sy - 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#eafff1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy);
      ctx.lineTo(sx - 1, sy + 4);
      ctx.lineTo(sx + 5, sy - 4);
      ctx.stroke();
    },
  };

  global.Sprites = Sprites;
})(window);
