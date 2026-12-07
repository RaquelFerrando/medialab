// Telefónica thesis: cells placed by how they reacted to a configuration change (first two principal components of
// their before/after effect sizes, signed-log scale) and grouped with k-means, for k = 2 and k = 3. Three steps:
// every cell, two groups, three groups. Hover a group to highlight it; click it to see its fingerprint.
// Data: window.RAN_CLUSTERS (data/ran_clusters.js, written by tools/export_ran_kpis.py).
(function () {
  const D = window.RAN_CLUSTERS;
  const root = document.getElementById('cells');
  if (!D || !root) return;

  // Colour follows the group, not its rank: the large group keeps the light grey of step 1 in both groupings, and
  // "Took the load" (74 of its 77 cells are the same in both) keeps orange. Validated on #000, all pairs.
  const GREY = '#c8c8c8';
  const GROUPS = {
    '2': [
      { name: 'Most of the network', color: GREY, text: 'Small drops in hand-offs and in connections.' },
      { name: 'Took the load', color: '#ff4f00', text: 'Connections, data sessions, sessions ended and data downloaded all rose sharply.' },
    ],
    '3': [
      { name: 'Barely moved', color: GREY, text: 'Small drops in hand-offs and in connections.' },
      { name: 'Went quiet', color: '#00a888', text: 'Large drops in connections and hand-offs. Upload speed rose.' },
      { name: 'Took the load', color: '#ff4f00', text: 'Connections, data sessions, sessions ended and data downloaded all rose sharply.' },
    ],
  };
  const sil = Object.fromEntries(D.scan.map(s => [String(s.k), s.silhouette]));
  const N = D.n_cells;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const plot = root.querySelector('.rc-plot');
  const cv = plot.querySelector('canvas'), ctx = cv.getContext('2d');
  const read = root.querySelector('.rc-read'), cards = root.querySelector('.rc-cards'), note = root.querySelector('.rc-note');
  const buttons = [...root.querySelectorAll('.fl-toggle button')];

  // deterministic jitter so identical points don't stack
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const jit = D.points.map(() => [rnd() - .5, rnd() - .5, rnd() - .5, rnd() - .5]);
  const xs = D.points.map(p => p[0]), ys = D.points.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let pts = [], W = 0, H = 0, dpr = 1;
  let K = null, focus = null, anim = reduce ? 1 : 0;

  function layout() {
    W = plot.clientWidth; H = plot.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const PX = 16, PT = 30, PB = 56;   // room for the axis labels
    pts = D.points.map((p, i) => ({
      x: PX + (p[0] - x0) / (x1 - x0) * (W - 2 * PX) + jit[i][0] * 4,
      y: H - PB - (p[1] - y0) / (y1 - y0) * (H - PT - PB) + jit[i][1] * 4,
      ox: W / 2 + jit[i][2] * 30, oy: H / 2 + jit[i][3] * 30,   // intro: every cell starts in "the average"
      c: { '2': D.clusterings['2'].labels[i], '3': D.clusterings['3'].labels[i] },
    }));
    draw();
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const e = 1 - Math.pow(1 - anim, 3);
    const order = focus === null ? pts : [...pts.filter(p => p.c[K] !== focus), ...pts.filter(p => p.c[K] === focus)];
    for (const p of order) {
      let col = GREY, a = 0.55, r = 2.6;
      if (K) {
        col = GROUPS[K][p.c[K]].color;
        a = focus === null ? 0.8 : (p.c[K] === focus ? 0.95 : 0.08);
        if (p.c[K] === focus) r = 3.1;
      }
      ctx.fillStyle = rgba(col, a);
      ctx.beginPath(); ctx.arc(p.ox + (p.x - p.ox) * e, p.oy + (p.y - p.oy) * e, r, 0, 6.2832); ctx.fill();
    }
  }

  function setFocus(f) {
    if (f === focus) return;
    focus = f;
    cards.querySelectorAll('.rc-card').forEach(c => c.classList.toggle('hl', +c.dataset.c === f));
    draw();
  }

  function buildCards() {
    cards.innerHTML = '';
    if (!K) return;
    D.clusterings[K].profiles.forEach((p, i) => {
      const g = GROUPS[K][i];
      const share = Math.round(p.n / N * 100), b18 = Math.round(p.band1800 / p.n * 100), MAXD = 15;
      const bars = p.fingerprint.map(f => {
        const w = Math.min(Math.abs(f.d), MAXD) / MAXD * 50, left = f.d < 0 ? 50 - w : 50;
        return `<div class="rc-fp-row"><span>${f.label}</span><div class="rc-bar"><i style="left:${left}%;width:${w}%;background:${g.color}"></i></div></div>`;
      }).join('');
      const el = document.createElement('div');
      el.className = 'rc-card'; el.dataset.c = i; el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-expanded', 'false');
      el.innerHTML = `<h4><i class="md-dot" style="background:${g.color}"></i>${g.name}<span>${p.n.toLocaleString('en-US')} cells · ${share}%</span></h4>
        <p>${g.text}</p>
        <div class="rc-fp">
          <p class="rc-fp-h">Median effect size (Cohen's d), strongest first</p>
          ${bars}
          <div class="rc-fp-row rc-scale"><span></span><div><span>less</span><span>more</span></div></div>
          <p class="rc-fp-h">${b18}% of these cells are on the 1800 MHz layer, ${100 - b18}% on 2100 MHz.</p>
        </div>`;
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setFocus(i); });
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setFocus(null); });
      el.addEventListener('click', () => {
        const open = !el.classList.contains('open');
        cards.querySelectorAll('.rc-card').forEach(c => { c.classList.remove('open'); c.setAttribute('aria-expanded', 'false'); });
        el.classList.toggle('open', open); el.setAttribute('aria-expanded', String(open));
      });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
      cards.append(el);
    });
  }

  function setStep(s) {
    K = s === 0 ? null : String(s + 1); focus = null;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.step === s)));
    buildCards();
    if (!K) {
      read.textContent = `On average, the network lost connections. Spread the ${N.toLocaleString('en-US')} cells out by how each one reacted, and that average turns into a landscape.`;
      note.textContent = '';
    } else if (K === '2') {
      read.textContent = `Asked for two groups, k-means separates a small set of cells whose connections rose sharply from the rest. This is the clearest split (silhouette ${sil['2'].toFixed(2)}).`;
    } else {
      read.textContent = `Asked for three, it keeps that small group and splits the rest in two: cells that barely moved and cells that lost many connections. The groups are less clearly separated (silhouette ${sil['3'].toFixed(2)}).`;
    }
    if (K) note.textContent = 'Hover a group to highlight it; click it to see what went up and what went down. Group names are my reading of the patterns.';
    draw();
  }
  buttons.forEach(b => b.addEventListener('click', () => setStep(+b.dataset.step)));

  cv.addEventListener('pointermove', e => {
    if (!K) return;
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null, bd = 100;
    for (const p of pts) { const d = (p.x - mx) ** 2 + (p.y - my) ** 2; if (d < bd) { bd = d; best = p; } }
    setFocus(best ? best.c[K] : null);
  });
  cv.addEventListener('pointerleave', () => setFocus(null));

  // the "average splits open" intro plays once, when the plot scrolls into view
  if (!reduce) {
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      let t0 = null;
      const step = now => { if (t0 === null) t0 = now; anim = Math.min(1, (now - t0) / 1600); draw(); if (anim < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
      setTimeout(() => { if (anim < 1) { anim = 1; draw(); } }, 2200);   // in case frames are throttled
    }, { threshold: 0.3 });
    io.observe(plot);
  }

  setStep(0);
  let lastW = 0;
  new ResizeObserver(() => { if (plot.clientWidth !== lastW) { lastW = plot.clientWidth; layout(); } }).observe(plot);
})();
