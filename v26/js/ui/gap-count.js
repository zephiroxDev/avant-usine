// 26.3 : pendant un long silence (≥ 10 s sans phrase chantée), des petites formes (triangles, carrés, ronds,
// losanges) bougent et se rangent pour dessiner le nombre de secondes avant la reprise du chant.
// Dessiné dans un canvas (aucun filter CSS : compatible WebKit). draw() est appelé à chaque image par le lecteur.

// Chiffres sur une grille 3 × 5.
const DIGITS = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
};
const KINDS = ['tri', 'square', 'circle', 'diamond'];
const POOL = 48;      // assez pour « 888 »
const CELL = 15;      // taille d'une case (px CSS)
const W = 220, H = 104;

/** Cases allumées pour un nombre, centrées dans le canvas (coordonnées en px CSS). */
function cellsFor(n) {
  const text = String(Math.max(0, Math.min(999, n)));
  const cols = text.length * 4 - 1;
  const x0 = (W - cols * CELL) / 2 + CELL / 2, y0 = (H - 5 * CELL) / 2 + CELL / 2;
  const out = [];
  [...text].forEach((d, k) => {
    DIGITS[d].forEach((row, r) => [...row].forEach((on, c) => { if (on === '1') out.push([x0 + (k * 4 + c) * CELL, y0 + r * CELL]); }));
  });
  return out;
}

export function makeGap() {
  const cvs = document.createElement('canvas');
  cvs.className = 'ly-gap-cvs';
  cvs.setAttribute('aria-hidden', 'true');
  const el = document.createElement('div');
  el.className = 'ly-gap';
  el.setAttribute('role', 'presentation');
  const say = document.createElement('span');
  say.className = 'sr-only';
  el.append(cvs, say);
  const g = cvs.getContext('2d');
  let dpr = 0, shown = -1, last = 0, life = 0, color = '255,255,255';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const shapes = Array.from({ length: POOL }, (_, i) => ({
    kind: KINDS[i % KINDS.length], x: rnd(0, W), y: rnd(0, H), vx: 0, vy: 0,
    rot: rnd(0, Math.PI * 2), spin: rnd(-1.5, 1.5), size: rnd(11, 13), tx: 0, ty: 0, on: false, a: 0, ph: rnd(0, Math.PI * 2),
  }));

  function scatter() {
    for (const s of shapes) { const ang = rnd(0, Math.PI * 2), r = rnd(40, 110); s.x = W / 2 + Math.cos(ang) * r; s.y = H / 2 + Math.sin(ang) * r * 0.6; s.vx = 0; s.vy = 0; s.a = 0; }
  }

  function aim(n) {
    const cells = cellsFor(n);
    // Mélange stable : chaque forme garde à peu près sa place d'un nombre à l'autre (mouvement lisible).
    shapes.forEach((s, i) => {
      if (i < cells.length) { s.on = true; [s.tx, s.ty] = cells[i]; }
      else { s.on = false; }
    });
  }

  function shape(s, size) {
    g.beginPath();
    if (s.kind === 'circle') g.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    else if (s.kind === 'square') g.rect(-size * 0.42, -size * 0.42, size * 0.84, size * 0.84);
    else if (s.kind === 'diamond') { g.moveTo(0, -size * 0.58); g.lineTo(size * 0.58, 0); g.lineTo(0, size * 0.58); g.lineTo(-size * 0.58, 0); g.closePath(); }
    else { g.moveTo(0, -size * 0.58); g.lineTo(size * 0.55, size * 0.42); g.lineTo(-size * 0.55, size * 0.42); g.closePath(); }
    g.fill();
  }

  return {
    el,
    /** Couleur des formes (« r,g,b ») : celle de l'artiste qui reprend, blanc sinon. */
    setColor(rgb) { color = rgb || '255,255,255'; },
    /** remaining = secondes avant la reprise (null = pas de silence en cours). */
    draw(remaining, now = performance.now()) {
      const active = remaining != null && remaining > 0;
      el.classList.toggle('on', active);
      if (!active && life <= 0) { shown = -1; return; }
      const d = Math.ceil(remaining || 0);
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      if (ratio !== dpr) { dpr = ratio; cvs.width = W * dpr; cvs.height = H * dpr; }
      if (active && shown === -1) scatter();
      if (active && d !== shown) { shown = d; aim(d); say.textContent = d + ' secondes avant la reprise'; }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      life = Math.max(0, Math.min(1, life + (active ? dt * 3 : -dt * 2.5)));
      const time = now / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      for (const s of shapes) {
        let tx, ty;
        if (active && s.on) { tx = s.tx + Math.sin(time * 2 + s.ph) * 0.8; ty = s.ty + Math.cos(time * 1.7 + s.ph) * 0.8; }
        else if (active) { const ang = s.ph + time * 0.35; tx = W / 2 + Math.cos(ang) * (W * 0.46); ty = H / 2 + Math.sin(ang * 1.3) * (H * 0.42); }
        else { tx = s.x + (s.x - W / 2) * 0.4; ty = s.y + (s.y - H / 2) * 0.4; } // fin du silence : tout s'envole
        // Ressort amorti : les formes glissent vers leur case puis s'y posent.
        s.vx = (s.vx + (tx - s.x) * (s.on ? 34 : 6) * dt) * Math.pow(0.0025, dt);
        s.vy = (s.vy + (ty - s.y) * (s.on ? 34 : 6) * dt) * Math.pow(0.0025, dt);
        s.x += s.vx * dt * 9; s.y += s.vy * dt * 9;
        const settled = s.on && Math.hypot(tx - s.x, ty - s.y) < 2;
        s.rot += s.spin * dt * (settled ? 0.4 : 2.2);
        const want = active ? (s.on ? 0.92 : 0.22) : 0;
        s.a += (want - s.a) * Math.min(1, dt * 6);
        if (s.a < 0.01) continue;
        g.save();
        g.translate(s.x, s.y); g.rotate(s.rot);
        g.globalAlpha = s.a * life;
        g.fillStyle = 'rgb(' + color + ')';
        shape(s, s.on ? s.size : s.size * 0.7);
        g.restore();
      }
    },
  };
}
