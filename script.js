// Hero illustration: agents walking between a few "hub" cells on a hexagonal grid
// of mobile network cells. Cells warm up (accent colour) as agents pass through.
// Purely decorative; no real data.
{
  const canvas = document.getElementById('hex');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ACCENT = [255, 79, 0];
  const LINE = '#262626';
  const BG = '#000000', INK = '#ffffff';

  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  let W = 0, H = 0, R = 22, cols = 0, rows = 0;
  let cells = [], hubs = [], agents = [];
  let running = false, visible = true;

  const idx = (r, q) => (r < 0 || q < 0 || r >= rows || q >= cols) ? -1 : r * cols + q;

  // Neighbours in an "odd-r" offset hex layout (pointy-top hexagons).
  function neighbours(i) {
    const r = Math.floor(i / cols), q = i % cols;
    const d = r % 2
      ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
      : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    return d.map(([dr, dq]) => idx(r + dr, q + dq)).filter(j => j >= 0);
  }

  function build() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    seed = 11;
    R = W < 600 ? 15 : 21;
    const w = Math.sqrt(3) * R, h = 1.5 * R;
    cols = Math.ceil(W / w) + 2; rows = Math.ceil(H / h) + 2;
    cells = [];
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        cells.push({ x: q * w + (r % 2 ? w / 2 : 0) - w / 2, y: r * h - R / 2, heat: 0 });
      }
    }

    // Hubs: home/work centres spread across the band.
    const nHubs = W < 600 ? 4 : 7;
    hubs = [];
    for (let k = 0; k < nHubs; k++) {
      const q = Math.floor(((k + 0.5) / nHubs) * (cols - 4)) + 2;
      const r = Math.floor(2 + rnd() * (rows - 4));
      hubs.push(idx(r, q));
    }

    const nAgents = Math.min(260, Math.round(W * H / 2600));
    agents = [];
    for (let a = 0; a < nAgents; a++) {
      const from = Math.floor(rnd() * cells.length);
      agents.push({ cur: from, next: from, t: 1, goal: hubs[Math.floor(rnd() * hubs.length)], speed: 0.03 + rnd() * 0.04 });
    }
  }

  function step() {
    for (const c of cells) c.heat *= 0.986;
    for (const a of agents) {
      a.t += a.speed;
      if (a.t < 1) continue;
      a.cur = a.next; a.t = 0;
      const here = cells[a.cur];
      here.heat = Math.min(1, here.heat + 0.09);
      if (a.cur === a.goal) {
        a.goal = hubs[Math.floor(rnd() * hubs.length)];
      }
      // Move to the neighbour closest to the goal, with some randomness.
      const g = cells[a.goal];
      let best = a.cur, bestD = Infinity;
      for (const j of neighbours(a.cur)) {
        const c = cells[j];
        const d = Math.hypot(c.x - g.x, c.y - g.y) * (0.75 + rnd() * 0.6);
        if (d < bestD) { bestD = d; best = j; }
      }
      a.next = best;
    }
  }

  function hexPath(x, y) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = Math.PI / 180 * (60 * k - 30);
      const px = x + (R - 0.5) * Math.cos(ang), py = y + (R - 0.5) * Math.sin(ang);
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  function draw() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1;
    ctx.strokeStyle = LINE;
    for (const c of cells) {
      hexPath(c.x, c.y);
      if (c.heat > 0.02) {
        ctx.fillStyle = `rgba(${ACCENT.join(',')},${(c.heat * 0.75).toFixed(3)})`;
        ctx.fill();
      }
      ctx.stroke();
    }
    // Agents.
    ctx.fillStyle = INK;
    for (const a of agents) {
      const p = cells[a.cur], n = cells[a.next];
      const x = p.x + (n.x - p.x) * a.t, y = p.y + (n.y - p.y) * a.t;
      ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  function loop() {
    if (!running) return;
    step(); draw();
    requestAnimationFrame(loop);
  }

  function start() {
    if (reduceMotion || running || !visible) return;
    running = true; requestAnimationFrame(loop);
  }

  function reset() {
    build();
    // Warm up so the first frame already shows a used network.
    for (let i = 0; i < 400; i++) step();
    draw();
  }

  const io = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) start(); else running = false;
  });
  io.observe(canvas);

  let resizeTimer;
  const ro = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(reset, 120);
  });
  ro.observe(canvas);

  reset();
  start();
}
