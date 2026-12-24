// 26.6 : pendant un long passage sans paroles (≥ 10 s), une petite vague de traits arrondis remplace l'ancien décompte
// en chiffres. Elle ondule comme le son, se remplit peu à peu de gauche à droite jusqu'à la reprise du chant,
// puis se calme dans les trois dernières secondes pour annoncer la phrase.
// Dessinée dans un canvas (aucun filter CSS : compatible WebKit). draw() est appelé à chaque image par le lecteur.
const BARS = 26;
const W = 240, H = 64;
const THICK = 4;

export function makeGap() {
  const cvs = document.createElement('canvas');
  cvs.className = 'ly-gap-cvs';
  cvs.setAttribute('aria-hidden', 'true');
  const el = document.createElement('div');
  el.className = 'ly-gap';
  const say = document.createElement('span');
  say.className = 'sr-only';
  el.append(cvs, say);
  const g = cvs.getContext('2d');
  let dpr = 0, life = 0, last = 0, wasOn = false, color = '255,255,255';
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  return {
    el,
    /** Couleur (« r,g,b ») : celle de l'artiste qui reprend, blanc sinon. */
    setColor(rgb) { color = rgb || '255,255,255'; },
    /** remaining = secondes avant la reprise (null = pas de silence en cours) ; total = durée du passage. */
    draw(remaining, total = 10, now = performance.now()) {
      const on = remaining != null && remaining > 0;
      if (on !== wasOn) { wasOn = on; el.classList.toggle('on', on); say.textContent = on ? 'Passage instrumental' : ''; }
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!on && life <= 0) return;
      life = Math.max(0, Math.min(1, life + (on ? dt * 1.6 : -dt * 2.2)));
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      if (ratio !== dpr) { dpr = ratio; cvs.width = W * dpr; cvs.height = H * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const left = on ? remaining : 0;
      const done = 1 - left / Math.max(1, total);      // part du passage déjà écoulée
      const wave = still.matches ? 0.5 : Math.min(1, left / 3); // la vague se calme sur les 3 dernières secondes
      const time = now / 1000;
      const gapX = (W - THICK) / (BARS - 1);
      g.lineCap = 'round'; g.lineWidth = THICK;
      for (let i = 0; i < BARS; i++) {
        const x = THICK / 2 + i * gapX;
        const u = i / (BARS - 1);
        // Trois ondes lentes superposées, plus hautes au centre : mouvement souple, jamais mécanique.
        const swing = still.matches ? 0.6 : 0.5 + 0.28 * Math.sin(time * 2.1 + i * 0.55) + 0.22 * Math.sin(time * 1.3 - i * 0.9);
        const body = 0.35 + 0.65 * Math.sin(Math.PI * u);
        const half = 1.5 + (H / 2 - THICK - 1.5) * swing * body * wave * life;
        const lit = Math.max(0, Math.min(1, (done * (BARS + 3) - i) / 3)); // remplissage à bord doux
        g.strokeStyle = 'rgba(' + color + ',' + ((0.22 + 0.68 * lit) * life).toFixed(3) + ')';
        g.beginPath(); g.moveTo(x, H / 2 - half); g.lineTo(x, H / 2 + half); g.stroke();
      }
    },
  };
}
