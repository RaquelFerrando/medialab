// Telefónica thesis: which KPI changes come together across cells, as a graph of association rules. A dot is a
// measurement (KPIs that move as one are merged); a line joins two dots when one of the rules between them passes the
// confidence and support thresholds chosen with the sliders. Hover or tap a dot or a line to read it; drag dots.
// Data: window.RAN_LINKS (data/ran_links.js, written by tools/export_ran_kpis.py).
(function () {
  const G = window.RAN_LINKS;
  const root = document.getElementById('links');
  if (!G || !root) return;

  // Six families place the dots (one sector each); three groups colour them, with the portfolio's palette
  // (validated on #000, all pairs). Each group joins two neighbouring families.
  const FAMILIES = { connect: {}, move: {}, stay: {}, voice: {}, load: {}, speed: {} };
  const GROUPS = {
    access: { name: 'Access & mobility', color: '#ff4f00', families: ['connect', 'move'] },
    reliable: { name: 'Reliability & voice', color: '#00a888', families: ['stay', 'voice'] },
    capacity: { name: 'Capacity & speed', color: '#9887ef', families: ['load', 'speed'] },
  };
  const GROUP_OF = {};
  Object.entries(GROUPS).forEach(([g, v]) => v.families.forEach(f => (GROUP_OF[f] = g)));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = 1000, H = 660, NS = 'http://www.w3.org/2000/svg', EDGE = 200;   // labels flip to the left near the edge
  const nf = v => v.toLocaleString('en-US');
  const svg = root.querySelector('svg');
  const panel = root.querySelector('.rl-panel');
  const byId = Object.fromEntries(G.nodes.map(n => [n.id, n]));
  const kpisOf = {};   // dot label -> technical KPI names behind it
  G.kpis.forEach(k => (kpisOf[k.node] = kpisOf[k.node] || []).push(k.kpi));

  // anchors: each family gets a sector so the layout reads as neighbourhoods
  const famKeys = Object.keys(FAMILIES);
  famKeys.forEach((f, i) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / famKeys.length;
    FAMILIES[f].ax = W / 2 + Math.cos(a) * 300; FAMILIES[f].ay = H / 2 + Math.sin(a) * 240;
  });
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // same layout on every load
  G.nodes.forEach(n => {
    const f = FAMILIES[n.family];
    n.group = GROUP_OF[n.family];
    n.total = n.up + n.down;
    n.r = n.total ? 5 + Math.sqrt(n.total) * 0.7 : 4;
    n.x = f.ax + (rnd() - .5) * 60; n.y = f.ay + (rnd() - .5) * 60; n.vx = 0; n.vy = 0;
  });

  const dirWord = d => ({ UP: 'went up', DOWN: 'went down', STD_UP: 'became more erratic', STD_DOWN: 'became steadier' })[d] || d;
  const lc = s => s.replace(/^\w/, c => c.toLowerCase()).replace(/ \(%\)$/, '');
  const pct = x => Math.floor(x * 100) + '%';   // floor, so 99.6% never reads as 100%
  const sentence = r => `In <b>${pct(r.conf)}</b> of the cells where <b>${lc(byId[r.a].label)}</b> ${dirWord(r.ad)}, ` +
    `<b>${lc(byId[r.b].label)}</b> ${dirWord(r.bd)}${r.bd === r.ad ? ' too' : ''}.`;

  // ---------- SVG ----------
  const layer = () => { const g = document.createElementNS(NS, 'g'); svg.append(g); return g; };
  const gEdges = layer(), gHits = layer(), gNodes = layer(), gLabels = layer();   // labels above every dot
  const maxCells = Math.max(...G.edges.flatMap(e => e.rules.map(r => r.cells)));
  let drag = null, moved = false, sticky = false;

  G.edges.forEach(e => {
    e.s = byId[e.source]; e.t = byId[e.target];
    e.el = document.createElementNS(NS, 'line'); gEdges.append(e.el);
    e.hit = document.createElementNS(NS, 'line'); e.hit.setAttribute('class', 'rl-hit'); gHits.append(e.hit);
    e.hit.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && !drag && !sticky) focusEdge(e); });
    e.hit.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && !drag && !sticky) reset(); });
    e.hit.addEventListener('click', ev => { ev.stopPropagation(); sticky = true; focusEdge(e); });
  });

  G.nodes.forEach(n => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'rl-node');
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', n.r);
    const col = GROUPS[n.group].color;
    if (n.total) c.setAttribute('fill', col);
    else { c.setAttribute('fill', '#000'); c.setAttribute('stroke', col); c.setAttribute('stroke-width', 1.5); }
    const t = document.createElementNS(NS, 'text'); t.textContent = n.label; t.setAttribute('dy', '0.35em'); t.setAttribute('class', 'rl-lab');
    g.append(c); gNodes.append(g); gLabels.append(t);
    n.g = g; n.t = t; n.c = c;
    g.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && !drag && !sticky) focusNode(n); });
    g.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && !drag && !sticky) reset(); });
    g.addEventListener('pointerdown', ev => { drag = n; moved = false; n.fixed = true; g.setPointerCapture(ev.pointerId); });
    g.addEventListener('pointermove', ev => {
      if (drag !== n) return;
      const p = toSvg(ev); n.x = p.x; n.y = p.y; moved = true; heat = Math.max(heat, .3); kick();
    });
    g.addEventListener('pointerup', () => { drag = null; n.fixed = false; });
    g.addEventListener('click', ev => { ev.stopPropagation(); if (moved) return; sticky = true; focusNode(n); });
  });
  svg.addEventListener('click', () => { if (sticky) { sticky = false; reset(); } });
  function toSvg(ev) {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }

  // legend: hover a group to light it up
  const legend = root.querySelector('.rl-legend');
  Object.keys(GROUPS).forEach(f => {
    const it = document.createElement('span'); it.className = 'rl-group'; it.tabIndex = 0;
    it.innerHTML = `<i class="md-dot" style="background:${GROUPS[f].color}"></i>${GROUPS[f].name}`;
    it.addEventListener('pointerenter', () => { if (!sticky) focusGroup(f); });
    it.addEventListener('pointerleave', () => { if (!sticky) reset(); });
    it.addEventListener('focus', () => focusGroup(f));
    it.addEventListener('blur', reset);
    legend.append(it);
  });

  // ---------- thresholds ----------
  const thr = root.querySelector('.rl-conf'), thrv = root.querySelector('.rl-conf-v');
  const sup = root.querySelector('.rl-sup'), supv = root.querySelector('.rl-sup-v');
  const allCells = G.edges.flatMap(e => e.rules.map(r => r.cells));
  sup.min = Math.min(...allCells); sup.max = Math.max(...allCells);
  sup.value = Math.ceil(0.10 * G.n_cells);   // default: 10% of the cells, so the graph is not too dense
  let visible = [];
  // a link shows when one of its rules passes both thresholds; it is drawn and described by the one found in most cells
  function applyThreshold() {
    const t = thr.value / 100, m = +sup.value;
    thrv.textContent = thr.value + '%';
    supv.textContent = `${nf(m)} cells (${Math.round(m / G.n_cells * 100)}%)`;
    for (const r of [thr, sup]) r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
    G.edges.forEach(e => {
      e.cur = e.rules.find(r => r.conf >= t && r.cells >= m) || null;
      e.el.style.display = e.hit.style.display = e.cur ? '' : 'none';
      if (!e.cur) return;
      e.el.setAttribute('class', 'rl-edge' + (e.cur.type === 'same' ? '' : ' ' + e.cur.type));
      e.el.style.strokeWidth = 0.6 + 3.4 * Math.sqrt(e.cur.cells / maxCells);
      e.el.style.strokeOpacity = 0.12 + 0.5 * Math.pow(e.cur.conf, 4);
    });
    visible = G.edges.filter(e => e.cur);
    G.nodes.forEach(n => { n.linked = visible.some(e => e.s === n || e.t === n); n.t.classList.toggle('hide', !n.linked); });
    sticky = false; reset();
    heat = Math.max(heat, .5); kick();
  }
  thr.addEventListener('input', applyThreshold);
  sup.addEventListener('input', applyThreshold);

  // ---------- focus states ----------
  const neighbours = n => visible.filter(e => e.s === n || e.t === n).sort((a, b) => b.cur.cells - a.cur.cells);
  const lit = n => { n.g.classList.add('on'); n.t.classList.add('on'); };
  const clearOn = () => svg.querySelectorAll('.on').forEach(x => x.classList.remove('on'));
  const dot = c => `<i class="md-dot" style="background:${c}"></i>`;
  function focusNode(n) {
    clearOn(); svg.classList.add('dim'); lit(n);
    const nb = neighbours(n);
    nb.forEach(e => { e.el.classList.add('on'); lit(e.s === n ? e.t : e.s); });
    let html = `<p class="rl-muted">${dot(GROUPS[n.group].color)}${GROUPS[n.group].name}</p><h4>${n.label}</h4>`;
    if (n.members) html += `<p class="rl-muted">Combines ${n.members.map(lc).join(', ')}, which move as one.</p>`;
    html += `<p class="rl-muted">KPI: ${kpisOf[n.label].map(k => `<code>${k}</code>`).join(', ')}</p>`;
    html += n.total ? `<p>Changed clearly in <b>${nf(n.total)}</b> of ${nf(G.n_cells)} cells: up in ${nf(n.up)}, down in ${nf(n.down)}.</p>`
      : `<p>Didn't change clearly in any cell.</p>`;
    if (nb.length) {
      html += `<p class="rl-muted">Usually changes together with</p><ul class="rl-nb">` + nb.slice(0, 7).map(e => {
        const o = e.s === n ? e.t : e.s;
        return `<li>${dot(GROUPS[o.group].color)}${o.label}<span class="rl-muted"> · ${pct(e.cur.conf)}</span></li>`;
      }).join('') + '</ul>';
    } else if (n.total) html += `<p class="rl-muted">No link passes the thresholds.</p>`;
    panel.innerHTML = html;
  }
  function focusEdge(e) {
    clearOn(); svg.classList.add('dim');
    e.el.classList.add('on'); lit(e.s); lit(e.t);
    panel.innerHTML = `<p class="rl-big">${sentence(e.cur)}</p><p class="rl-muted">That pattern appears in ${nf(e.cur.cells)} cells.</p>`;
  }
  function focusGroup(f) {
    clearOn(); svg.classList.add('dim');
    G.nodes.filter(n => n.group === f).forEach(lit);
    const inside = visible.filter(e => e.s.group === f && e.t.group === f);
    inside.forEach(e => e.el.classList.add('on'));
    const across = visible.filter(e => (e.s.group === f) !== (e.t.group === f)).length;
    panel.innerHTML = `<h4>${GROUPS[f].name}</h4><p>${inside.length} links inside this group, ${across} reaching other groups.</p>`;
  }
  function reset() {
    clearOn(); svg.classList.remove('dim');
    panel.innerHTML = `<p class="rl-muted">Hover or tap a dot to see what it moves with, or a line to read the relationship in one sentence. Drag dots to untangle them.</p>`;
  }

  // ---------- small force layout ----------
  let heat = 1, raf = null;
  const box = n => { const x0 = n.x < W - EDGE ? n.x + n.r + 4 : n.x - n.r - 8 - n.lw; return [x0, x0 + n.lw + 4, n.y - 10, n.y + 10]; };
  function tick() {
    const N = G.nodes;
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j]; let dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy || 1, d = Math.sqrt(d2), min = a.r + b.r + 34;
      const f = 5200 / d2 + (d < min ? (min - d) * 0.6 : 0);
      dx /= d; dy /= d; a.vx -= dx * f; a.vy -= dy * f; b.vx += dx * f; b.vy += dy * f;
    }
    // keep dots off labels, and labels off each other
    const L = N.filter(n => n.linked && n.lw);
    L.forEach(a => {
      const [lx0, lx1, ly0, ly1] = box(a);
      N.forEach(b => {
        if (b === a) return;
        const cx = Math.max(lx0, Math.min(b.x, lx1)), cy = Math.max(ly0, Math.min(b.y, ly1));
        let dx = b.x - cx, dy = b.y - cy; const d = Math.hypot(dx, dy), gap = b.r + 5;
        if (d >= gap) return;
        if (d < 0.01) { dx = 0; dy = b.y >= a.y ? 1 : -1; } else { dx /= d; dy /= d; }
        const f = (gap - d) * 0.5;
        b.vx += dx * f; b.vy += dy * f; a.vx -= dx * f * 0.5; a.vy -= dy * f * 0.5;
      });
    });
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = box(L[i]), B = box(L[j]);
      const ox = Math.min(A[1], B[1]) - Math.max(A[0], B[0]), oy = Math.min(A[3], B[3]) - Math.max(A[2], B[2]);
      if (ox <= 0 || oy <= 0) continue;
      const sgn = L[j].y >= L[i].y ? 1 : -1, f = oy * 0.3;   // move apart vertically, the short way
      L[i].vy -= sgn * f; L[j].vy += sgn * f;
    }
    visible.forEach(e => {
      const a = e.s, b = e.t; let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1;
      const f = (d - 130) * 0.006 * e.cur.conf; dx /= d; dy /= d;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    });
    N.forEach(n => {
      const f = FAMILIES[n.family], pull = n.linked ? 0.003 : 0.02;
      n.vx += (f.ax - n.x) * pull; n.vy += (f.ay - n.y) * pull;
      if (n.fixed) { n.vx = n.vy = 0; return; }
      n.vx *= 0.82; n.vy *= 0.82;
      n.x = Math.max(n.r + 4, Math.min(W - n.r - 4, n.x + n.vx * heat));
      n.y = Math.max(n.r + 4, Math.min(H - n.r - 4, n.y + n.vy * heat));
    });
  }
  function draw() {
    G.edges.forEach(e => {
      for (const el of [e.el, e.hit]) {
        el.setAttribute('x1', e.s.x); el.setAttribute('y1', e.s.y); el.setAttribute('x2', e.t.x); el.setAttribute('y2', e.t.y);
      }
    });
    G.nodes.forEach(n => {
      n.c.setAttribute('cx', n.x); n.c.setAttribute('cy', n.y);
      const right = n.x < W - EDGE;
      n.t.setAttribute('x', n.x + (right ? n.r + 6 : -n.r - 6)); n.t.setAttribute('y', n.y);
      n.t.setAttribute('text-anchor', right ? 'start' : 'end');
    });
  }
  function loop() {
    for (let i = 0; i < 2; i++) tick();
    draw();
    heat *= 0.985;
    raf = heat > 0.02 || drag ? requestAnimationFrame(loop) : null;
  }
  function kick() {
    if (reduce) { for (let i = 0; i < 200; i++) tick(); draw(); return; }   // settle at once, no motion
    if (!raf) raf = requestAnimationFrame(loop);
  }

  // technical names, if the page has the table
  const kpiTable = root.querySelector('.rl-kpis tbody');
  if (kpiTable) kpiTable.innerHTML = G.kpis.map(k =>
    `<tr><td>${k.node === k.label ? k.label : `${k.node} <span class="rl-muted">(${k.label})</span>`}</td>` +
    `<td><code>${k.kpi}</code></td><td>${GROUPS[GROUP_OF[k.family]].name}</td></tr>`).join('');

  G.nodes.forEach(n => (n.lw = n.t.getComputedTextLength()));   // label widths, for the layout
  applyThreshold();
  for (let i = 0; i < 250; i++) tick();   // settle before the first paint
  heat = 0.4; draw(); kick();
  if (document.fonts) document.fonts.ready.then(() => { G.nodes.forEach(n => (n.lw = n.t.getComputedTextLength())); heat = Math.max(heat, .3); kick(); });
})();
