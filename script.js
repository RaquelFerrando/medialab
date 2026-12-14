// Hero illustration: a hexagonal grid of mobile network cells. Invisible agents gather
// in one area of the city, and after a while most of them move to another area, so the
// busy cells (accent glow) shift across the band. Purely decorative; no real data.
{
  const canvas = document.getElementById('hex');
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ACCENT = [255, 79, 0], CORE = [255, 168, 96];
  const GRID = 'rgba(255,255,255,0.045)';
  const canFilter = 'filter' in CanvasRenderingContext2D.prototype;
  const PHASE = 700;          // steps between shifts of the busy area
  const SWITCH = 0.45;        // agents switch area during the first part of a phase

  // Off-screen layers: the heat (drawn small and blurred up) and the static grid.
  const heat = document.createElement('canvas'), hctx = heat.getContext('2d');
  const grid = document.createElement('canvas'), gctx = grid.getContext('2d');

  let seed = 11;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  let W = 0, H = 0, R = 22, cols = 0, rows = 0, dpr = 1, hs = 0.5, cw = 0, ch = 0;
  let cells = [], hubs = [], agents = [];
  let main = 0, second = 1, tick = 0;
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

  // Cell nearest to a point (approximate, good enough for picking targets).
  function cellAt(x, y) {
    const r = Math.min(rows - 1, Math.max(0, Math.round((y + R / 2) / ch)));
    const q = Math.min(cols - 1, Math.max(0, Math.round((x + cw / 2 - (r % 2 ? cw / 2 : 0)) / cw)));
    return idx(r, q);
  }

  function hexPath(c, x, y, r) {
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = Math.PI / 180 * (60 * k - 30);
      const px = x + r * Math.cos(ang), py = y + r * Math.sin(ang);
      k ? c.lineTo(px, py) : c.moveTo(px, py);
    }
    c.closePath();
  }

  // A random cell inside the area around hub h (denser towards its centre).
  function targetIn(h) {
    const c = cells[hubs[h].cell], a = rnd() * Math.PI * 2;
    const d = Math.pow(rnd(), 0.8) * hubs[h].radius;
    return cellAt(c.x + d * Math.cos(a), c.y + d * Math.sin(a));
  }

  // Most people go to the main area of the moment, some to a second one, a few anywhere.
  function pickArea() {
    const u = rnd();
    return u < 0.45 ? main : u < 0.7 ? second : Math.floor(rnd() * hubs.length);
  }

  function newPhase() {
    const prev = main;
    do { main = Math.floor(rnd() * hubs.length); } while (main === prev);
    do { second = Math.floor(rnd() * hubs.length); } while (second === main);
    // Each agent leaves for its new area at its own moment, so people flow across.
    for (const a of agents) a.leaveAt = Math.floor(rnd() * PHASE * SWITCH);
  }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Without canvas filters the heat is drawn smaller, so that scaling it up blurs it.
    hs = canFilter ? 0.5 : 0.2;
    heat.width = Math.ceil(W * hs); heat.height = Math.ceil(H * hs);
    grid.width = canvas.width; grid.height = canvas.height;
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    seed = 11; tick = 0;
    R = W < 600 ? 15 : 21;
    cw = Math.sqrt(3) * R; ch = 1.5 * R;
    cols = Math.ceil(W / cw) + 2; rows = Math.ceil(H / ch) + 2;
    cells = [];
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        cells.push({ x: q * cw + (r % 2 ? cw / 2 : 0) - cw / 2, y: r * ch - R / 2, heat: 0 });
      }
    }
    // The faint grid never changes: drawn once.
    gctx.lineWidth = 1; gctx.strokeStyle = GRID;
    for (const c of cells) { hexPath(gctx, c.x, c.y, R - 0.5); gctx.stroke(); }

    // Areas spread across the band, of different sizes.
    const nHubs = W < 600 ? 4 : 7;
    hubs = [];
    for (let k = 0; k < nHubs; k++) {
      const q = Math.floor(((k + 0.5) / nHubs) * (cols - 4)) + 2;
      const r = Math.floor(2 + rnd() * (rows - 4));
      hubs.push({ cell: idx(r, q), radius: R * (3.5 + rnd() * 3.5) });
    }

    const nAgents = Math.min(300, Math.round(W * H / 2200));
    main = 0; second = 1;
    agents = [];
    for (let a = 0; a < nAgents; a++) {
      const from = Math.floor(rnd() * cells.length);
      const area = Math.floor(rnd() * hubs.length);
      agents.push({ cur: from, next: from, t: 1, area, goal: 0, leaveAt: -1,
                    speed: 0.03 + rnd() * 0.04 });
      agents[a].goal = targetIn(area);
    }
    newPhase();
  }

  function step() {
    if (++tick % PHASE === 0) newPhase();
    const inPhase = tick % PHASE;
    for (const c of cells) c.heat *= 0.986;
    for (const a of agents) {
      if (a.leaveAt === inPhase) { a.area = pickArea(); a.goal = targetIn(a.area); }
      a.t += a.speed;
      if (a.t < 1) continue;
      a.cur = a.next; a.t = 0;
      const here = cells[a.cur];
      here.heat = Math.min(1, here.heat + 0.09);
      // Inside its area an agent keeps wandering between nearby cells.
      if (a.cur === a.goal) a.goal = targetIn(a.area);
      const g = cells[a.goal];
      let best = a.cur, bestD = Infinity;
      for (const j of neighbours(a.cur)) {
        const c = cells[j];
        const d = Math.hypot(c.x - g.x, c.y - g.y) * (0.65 + rnd() * 0.9);
        if (d < bestD) { bestD = d; best = j; }
      }
      a.next = best;
    }
  }

  const level = h => 0.88 * Math.pow(Math.min(1, h * 1.6), 0.6);

  function draw() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    // Heat: soft blobs, a wide orange glow and a warmer core where it is hottest.
    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.clearRect(0, 0, heat.width, heat.height);
    hctx.setTransform(hs, 0, 0, hs, 0, 0);
    hctx.globalCompositeOperation = 'lighter';
    for (const c of cells) {
      if (c.heat < 0.02) continue;
      // Compressed brightness: quiet cells show more, the busiest ones less.
      const lv = level(c.heat);
      hctx.fillStyle = `rgba(${ACCENT.join(',')},${(lv * 0.62).toFixed(3)})`;
      hexPath(hctx, c.x, c.y, R * 1.05); hctx.fill();
      if (c.heat > 0.5) {
        hctx.fillStyle = `rgba(${CORE.join(',')},${((c.heat - 0.5) * 0.3).toFixed(3)})`;
        hexPath(hctx, c.x, c.y, R * 0.6); hctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (canFilter) ctx.filter = `blur(${Math.round(R * 0.75)}px)`;
    ctx.drawImage(heat, 0, 0, W, H);
    ctx.filter = 'none';

    // The cell grid, barely there, and a little brighter where the network is busy.
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(grid, 0, 0, W, H);
    ctx.lineWidth = 1;
    for (const c of cells) {
      if (c.heat < 0.08) continue;
      ctx.strokeStyle = `rgba(255,140,70,${(level(c.heat) * 0.2).toFixed(3)})`;
      hexPath(ctx, c.x, c.y, R - 0.5); ctx.stroke();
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
    // Warm up so the first frame already shows a busy area.
    for (let i = 0; i < 500; i++) step();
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
