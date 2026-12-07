// LLM mode choice in Manhattan: the simulated agents moving along their street routes over one day, coloured by mode,
// and the mode shares of all simulated trips against Replica's. Hover or tap a mode to follow only its trips.
// Data: window.MANHATTAN_MODES (data/manhattan_modes.js, tools/export_manhattan_modes.py); the island's outline comes
// from window.MANHATTAN_FLOWS (data/manhattan_flows.js) and the land and streets from window.MANHATTAN_BASE
// (data/manhattan_basemap.js, tools/export_manhattan_basemap.py).
(function () {
  const D = window.MANHATTAN_MODES, F = window.MANHATTAN_FLOWS, M = window.MANHATTAN_BASE;
  const root = document.getElementById('modes');
  if (!D || !F || !root || !window.d3) return;

  const COLOR = { transit: '#ff4f00', walk: '#00a888', car: '#9887ef', other: '#8a8a8a' };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wrap = root.querySelector('.md-map');
  const base = wrap.querySelector('.md-base'), top = wrap.querySelector('.md-top');
  const clock = root.querySelector('.md-clock'), btn = root.querySelector('.md-play');
  const START = 5 * 60, END = 24 * 60, MIN_PER_SEC = 18;
  let routes = [], t = 8 * 60, playing = !reduce, visible = false, focus = null, sticky = false, last = null, dpr = 1, W = 0, H = 0;

  function layout() {
    W = wrap.clientWidth; H = wrap.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [base, top]) { c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px'; }
    const proj = d3.geoMercator().angle(29).fitExtent([[10, 10], [W - 10, H - 10]], F.districts);
    const b = base.getContext('2d');
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.clearRect(0, 0, W, H);
    // base: the land (census tracts, which follow the shoreline) and the street network from OpenStreetMap
    // (data/manhattan_basemap.js), major streets a little brighter. Falls back to the districts if it is missing.
    const path = d3.geoPath(proj, b);
    const line = (flat) => { for (let i = 0; i < flat.length; i += 2) { const p = proj([flat[i], flat[i + 1]]); i ? b.lineTo(p[0], p[1]) : b.moveTo(p[0], p[1]); } };
    b.lineJoin = 'round'; b.lineCap = 'round';
    if (M) {
      // land against black water: the land around (neighbouring counties, Census 1:500,000, with their TIGER streets)
      // and Manhattan a step lighter
      if (M.around) {
        b.beginPath(); path(M.around); b.fillStyle = '#191919'; b.fill();
        if (M.aroundMinor) { b.beginPath(); M.aroundMinor.forEach(line); b.strokeStyle = '#242424'; b.lineWidth = 0.5; b.stroke(); }
        if (M.aroundMajor) { b.beginPath(); M.aroundMajor.forEach(line); b.strokeStyle = '#2e2e2e'; b.lineWidth = 0.8; b.stroke(); }
      }
      b.beginPath(); path(M.land); b.fillStyle = '#1e1e1e'; b.fill();
      b.beginPath(); M.minor.forEach(line); b.strokeStyle = '#2a2a2a'; b.lineWidth = 0.6; b.stroke();
      b.beginPath(); M.major.forEach(line); b.strokeStyle = '#3b3b3b'; b.lineWidth = 0.9; b.stroke();
    } else {
      b.fillStyle = '#161616'; b.strokeStyle = '#000'; b.lineWidth = 1;
      F.districts.features.forEach(f => { b.beginPath(); path(f); b.fill(); b.stroke(); });
    }
    routes = D.routes.map(([s, e, m, flat]) => {
      const pts = [], cum = [0];
      for (let i = 0; i < flat.length; i += 2) {
        const p = proj([flat[i], flat[i + 1]]);
        if (pts.length) cum.push(cum[cum.length - 1] + Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]));
        pts.push(p);
      }
      return { s, e, m: D.groups[m], pts, cum };
    });
    top.getContext('2d').clearRect(0, 0, W * dpr, H * dpr);
    frame(0);
  }

  function at(r, time) {
    const L = r.cum[r.cum.length - 1], d = ((time - r.s) / (r.e - r.s)) * L;
    let i = 1;
    while (i < r.cum.length - 1 && r.cum[i] < d) i++;
    const seg = r.cum[i] - r.cum[i - 1] || 1, k = Math.max(0, Math.min(1, (d - r.cum[i - 1]) / seg));
    return [r.pts[i - 1][0] + (r.pts[i][0] - r.pts[i - 1][0]) * k, r.pts[i - 1][1] + (r.pts[i][1] - r.pts[i - 1][1]) * k];
  }

  function frame(dt) {
    const c = top.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = `rgba(0,0,0,${dt ? Math.min(1, dt * 4) : 1})`;   // fading trails
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'source-over';
    for (const r of routes) {
      // with a mode in focus, the others are not drawn: faint dots would pile up in the trails and show anyway
      if (t < r.s || t > r.e || (focus && r.m !== focus)) continue;
      const [x, y] = at(r, t);
      c.globalAlpha = 0.95;
      c.fillStyle = COLOR[r.m];
      c.beginPath(); c.arc(x, y, 2.2, 0, 6.2832); c.fill();
    }
    c.globalAlpha = 1;
    const h = Math.floor(t / 60) % 24, m = Math.floor(t % 60);
    clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function loop(now) {
    if (!playing || !visible) { last = null; return; }
    const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    t += dt * MIN_PER_SEC;
    if (t > END) t = START;
    frame(dt);
    requestAnimationFrame(loop);
  }
  const start = () => { if (playing && visible && last === null) requestAnimationFrame(loop); };

  btn.addEventListener('click', () => {
    playing = !playing;
    btn.textContent = playing ? 'Pause' : 'Play';
    btn.setAttribute('aria-pressed', String(playing));
    start();
  });
  btn.textContent = playing ? 'Pause' : 'Play';

  // mode shares, simulated vs Replica
  const max = Math.max(...D.groups.flatMap(g => [D.share.real[g], D.share.sim[g]]));
  const w = v => Math.max(0.5, (v / max) * 100).toFixed(1) + '%';
  const pct = v => Math.round(v * 100) + '%';
  const rowsEl = root.querySelector('.md-rows');
  rowsEl.innerHTML = D.groups.map(g => `<div class="fl-row md-row" data-m="${g}" tabindex="0">` +
    `<span class="fl-row-n"><i class="md-dot" style="background:${COLOR[g]}"></i>${D.labels[g]}</span>` +
    `<span class="fl-bars"><i class="b-real" style="width:${w(D.share.real[g])}"></i><i style="background:${COLOR[g]};width:${w(D.share.sim[g])}"></i></span>` +
    `<span class="fl-row-v">${pct(D.share.real[g])}<br>${pct(D.share.sim[g])}</span></div>`).join('');

  function setFocus(m) {
    if (m === focus) return;
    focus = m;
    top.getContext('2d').clearRect(0, 0, W * dpr, H * dpr);   // drop the trails of the previous view
    rowsEl.querySelectorAll('.md-row').forEach(r => r.classList.toggle('off', !!focus && r.dataset.m !== focus));
    if (!playing) frame(0);
  }
  rowsEl.querySelectorAll('.md-row').forEach(r => {
    r.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !sticky) setFocus(r.dataset.m); });
    r.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !sticky) setFocus(null); });
    r.addEventListener('click', e => {
      e.stopPropagation();
      const same = sticky && focus === r.dataset.m;
      sticky = !same; setFocus(same ? null : r.dataset.m);
    });
    r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.click(); } });
  });
  root.addEventListener('click', e => { if (sticky && !e.target.closest('.md-row, .md-play')) { sticky = false; setFocus(null); } });

  new IntersectionObserver(es => { visible = es[0].isIntersecting; start(); }).observe(wrap);
  new ResizeObserver(() => layout()).observe(wrap);
})();
