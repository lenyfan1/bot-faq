/* =========================================================================
   iso.js — Moteur de rendu isométrique pixel-art (façon Habbo)
   Projection 2:1, primitives de dessin de cuboïdes / faces, hit-testing.
   Expose un objet global `Iso`.
   ========================================================================= */
(function (global) {
  "use strict";

  // Dimensions logiques de la tuile isométrique (2:1)
  const TW = 56;   // largeur tuile
  const TH = 28;   // hauteur tuile

  const Iso = {
    TW, TH,
    origin: { x: 0, y: 0 },

    setOrigin(x, y) {
      this.origin.x = x;
      this.origin.y = y;
    },

    // Grille -> écran (surface du sol, z = 0)
    point(gx, gy, gz) {
      gz = gz || 0;
      return {
        x: this.origin.x + (gx - gy) * (TW / 2),
        y: this.origin.y + (gx + gy) * (TH / 2) - gz,
      };
    },

    // Écran -> grille (au niveau du sol, z = 0) — utile pour le hit-test approx.
    unproject(sx, sy) {
      const dx = sx - this.origin.x;
      const dy = sy - this.origin.y;
      const gx = (dx / (TW / 2) + dy / (TH / 2)) / 2;
      const gy = (dy / (TH / 2) - dx / (TW / 2)) / 2;
      return { gx, gy };
    },

    // Remplit un polygone d'écran
    poly(ctx, pts, color, stroke) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (stroke) {
        ctx.lineWidth = stroke.w || 1;
        ctx.strokeStyle = stroke.c;
        ctx.stroke();
      }
    },

    // Dessine une tuile de sol (losange) à (gx,gy)
    tile(ctx, gx, gy, fill, edge) {
      const a = this.point(gx, gy);
      const b = this.point(gx + 1, gy);
      const c = this.point(gx + 1, gy + 1);
      const d = this.point(gx, gy + 1);
      this.poly(ctx, [a, b, c, d], fill, edge ? { c: edge, w: 1 } : null);
    },

    /* Dessine un cuboïde isométrique.
       gx,gy : coin arrière (le plus haut à l'écran)
       w,d   : emprise en tuiles (axe x, axe y)
       h     : hauteur en pixels
       pal   : { top, left, right, line }
       Renvoie la silhouette (polygone écran) pour le hit-testing. */
    box(ctx, gx, gy, w, d, h, pal) {
      const A = this.point(gx, gy);          // arrière (haut)
      const B = this.point(gx + w, gy);      // droite
      const C = this.point(gx + w, gy + d);  // avant (bas)
      const D = this.point(gx, gy + d);      // gauche
      const At = { x: A.x, y: A.y - h };
      const Bt = { x: B.x, y: B.y - h };
      const Ct = { x: C.x, y: C.y - h };
      const Dt = { x: D.x, y: D.y - h };

      const line = pal.line ? { c: pal.line, w: 1 } : null;

      // Face droite (gx+w constant)
      this.poly(ctx, [B, C, Ct, Bt], pal.right, line);
      // Face gauche/avant (gy+d constant)
      this.poly(ctx, [D, C, Ct, Dt], pal.left, line);
      // Face supérieure
      this.poly(ctx, [At, Bt, Ct, Dt], pal.top, line);

      // Silhouette (contour visible) pour hit-test
      return [At, Bt, B, C, D, Dt];
    },

    // Cylindre isométrique (table ronde, tonneau...)
    cylinder(ctx, gx, gy, rw, rd, h, pal) {
      const c0 = this.point(gx, gy);
      const cx = c0.x;
      const cyTop = c0.y - h;
      const cyBot = c0.y;
      const ew = rw * (TW / 2);
      const eh = rd * (TH / 2);

      // corps
      ctx.fillStyle = pal.left;
      ctx.beginPath();
      ctx.moveTo(cx - ew, cyTop);
      ctx.lineTo(cx - ew, cyBot);
      ctx.ellipse(cx, cyBot, ew, eh, 0, Math.PI, 0, true);
      ctx.lineTo(cx + ew, cyTop);
      ctx.closePath();
      ctx.fill();
      // ombrage droit
      ctx.fillStyle = pal.right;
      ctx.beginPath();
      ctx.moveTo(cx, cyTop);
      ctx.lineTo(cx, cyBot);
      ctx.ellipse(cx, cyBot, ew, eh, 0, Math.PI, 0, true);
      ctx.lineTo(cx + ew, cyTop);
      ctx.closePath();
      ctx.fill();
      // dessus
      ctx.fillStyle = pal.top;
      ctx.beginPath();
      ctx.ellipse(cx, cyTop, ew, eh, 0, 0, Math.PI * 2);
      ctx.fill();
      if (pal.line) {
        ctx.strokeStyle = pal.line;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      return [
        { x: cx - ew, y: cyTop - eh }, { x: cx + ew, y: cyTop - eh },
        { x: cx + ew, y: cyBot + eh }, { x: cx - ew, y: cyBot + eh },
      ];
    },

    // Point dans polygone (ray casting)
    inPoly(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect =
          yi > py !== yj > py &&
          px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    },

    // Éclaircit / assombrit une couleur hex
    shade(hex, amt) {
      const n = parseInt(hex.slice(1), 16);
      let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      r = Math.max(0, Math.min(255, r + amt));
      g = Math.max(0, Math.min(255, g + amt));
      b = Math.max(0, Math.min(255, b + amt));
      return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    },

    // Construit une palette de faces à partir d'une couleur de base
    palette(base, lineColor) {
      return {
        top: this.shade(base, 26),
        left: base,
        right: this.shade(base, -34),
        line: lineColor || this.shade(base, -70),
      };
    },
  };

  global.Iso = Iso;
})(window);
