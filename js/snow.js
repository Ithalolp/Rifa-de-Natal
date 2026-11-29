// Neve em canvas: fixa atrás do conteúdo, sem capturar cliques, pausa em aba oculta
(() => {
  'use strict';
  const cv = document.getElementById('snow');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  const rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, flakes = [], raf = 0, last = 0, t = 0, timer = 0;

  const make = (size, draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    return c;
  };
  const radial = (g, s, stops) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    stops.forEach(([o, c]) => r.addColorStop(o, c));
    g.fillStyle = r; g.fillRect(0, 0, s, s);
  };
  const SPR = [
    make(32, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,1)'], [.55, 'rgba(232,244,255,.9)'], [1, 'rgba(232,244,255,0)']])), // ponto nítido
    make(32, (g, s) => radial(g, s, [[0, 'rgba(235,245,255,.55)'], [1, 'rgba(235,245,255,0)']])),                           // desfocado
    make(64, (g, s) => {                                                                                                      // cristal
      g.translate(s / 2, s / 2); g.strokeStyle = 'rgba(236,246,255,.95)'; g.lineWidth = 3; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        g.rotate(Math.PI / 3);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -26);
        g.moveTo(0, -15); g.lineTo(-7, -22); g.moveTo(0, -15); g.lineTo(7, -22);
        g.stroke();
      }
    })
  ];

  function build() {
    const n = W < 600 ? 28 : W < 1024 ? 45 : 70;
    flakes = Array.from({ length: n }, () => {
      const k = Math.random(), type = k < .72 ? 0 : k < .87 ? 1 : 2;
      const size = type === 0 ? rnd(2, 6) : type === 1 ? rnd(12, 22) : rnd(9, 15);
      const depth = Math.min(size / 15, 1);
      return {
        type, size, x: rnd(0, W), y: rnd(0, H),
        vy: type === 1 ? rnd(14, 26) : rnd(18, 34) + size * 3, // px/s
        amp: rnd(6, 26), freq: rnd(.4, 1.1), ph: rnd(0, 6.28),
        a: type === 1 ? rnd(.25, .5) : type === 2 ? rnd(.5, .8) : rnd(.35, .95) - depth * .1
      };
    });
  }
  function size() {
    const dpr = 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      ctx.globalAlpha = f.a;
      const x = f.x + Math.sin(t * f.freq + f.ph) * f.amp;
      ctx.drawImage(SPR[f.type], x - f.size / 2, f.y - f.size / 2, f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }
  function frame(now) {
    const el = (now - last) / 1000;
    if (el < 0.033) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(el, .05);
    last = now; t += dt;
    for (const f of flakes) {
      f.y += f.vy * dt;
      if (f.y - f.size > H) { f.y = -f.size; f.x = rnd(0, W); }
    }
    draw();
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (raf || mq.matches || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  function apply(rebuild) {
    const w = innerWidth;
    if (w !== W) rebuild = true;
    W = w; H = innerHeight; size();
    if (rebuild || !flakes.length) build();
    if (mq.matches) { stop(); draw(); } else { start(); }
  }

  const onResize = () => { clearTimeout(timer); timer = setTimeout(() => apply(false), 150); };
  const onVis = () => { document.hidden ? stop() : start(); };
  const onMotion = () => { mq.matches ? (stop(), flakes = flakes.slice(0, 25), draw()) : apply(true); };
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  mq.addEventListener && mq.addEventListener('change', onMotion);
  addEventListener('pagehide', () => {
    stop(); clearTimeout(timer);
    removeEventListener('resize', onResize);
    document.removeEventListener('visibilitychange', onVis);
    mq.removeEventListener && mq.removeEventListener('change', onMotion);
  });
  apply(true);
})();
