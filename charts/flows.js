// City Science: interactive map of flexible-trip flows between Manhattan's community districts,
// observed (Replica, held-out households) vs simulated agents. A toggle switches the source;
// hovering or tapping a district shows where its trips go, as % of the trips that start or end in it.
// Data: data/manhattan_flows.js (exported by tools/export_manhattan_flows.py). Needs d3 v7.
{
  const D = window.MANHATTAN_FLOWS;
  const root = document.getElementById('flows');
  if (D && window.d3 && root) init();

  function init() {
    const LABEL = { real: 'Observed', agents: 'Simulated' };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pct = v => Math.round(v * 100) + '%';
    const features = D.districts.features;
    const byId = new Map(features.map(f => [f.properties.id, f]));
    const nameOf = id => (byId.get(id) ? byId.get(id).properties.name : id);
    const keys = new Set([...Object.keys(D.flows.real.shares), ...Object.keys(D.flows.agents.shares)]);
    const pairs = [...keys].map(k => {
      const [a, b] = k.split('-');
      return { k, a, b, self: a === b, real: D.flows.real.shares[k] || 0, agents: D.flows.agents.shares[k] || 0 };
    });
    const links = pairs.filter(p => !p.self && byId.has(p.a) && byId.has(p.b));
    const selfShare = (id, s) => D.flows[s].shares[id + '-' + id] || 0;
    const trips = (v, s) => Math.round(v * D.flows[s].trips);

    // Shares of one district's own trips (start or end in it): its pairs sum to 100%.
    function districtRows(id) {
      const mine = pairs.filter(p => p.a === id || p.b === id);
      const total = { real: d3.sum(mine, p => p.real), agents: d3.sum(mine, p => p.agents) };
      const row = (label, r, a) => ({ label, r, a, rp: total.real ? r / total.real : 0, ap: total.agents ? a / total.agents : 0 });
      const others = mine.filter(p => !p.self).sort((x, y) => Math.max(y.real, y.agents) - Math.max(x.real, x.agents));
      const top = others.slice(0, 4), rest = others.slice(4);
      const rows = [row('Inside the district', selfShare(id, 'real'), selfShare(id, 'agents'))];
      top.forEach(p => rows.push(row(nameOf(p.a === id ? p.b : p.a), p.real, p.agents)));
      if (rest.length) rows.push(row('Other districts', d3.sum(rest, p => p.real), d3.sum(rest, p => p.agents)));
      return { rows, total };
    }

    let src = 'real';
    let focus = null;    // district id
    let sticky = false;

    const mapEl = root.querySelector('.fl-map');
    const info = root.querySelector('.fl-info');
    const svg = d3.select(mapEl).append('svg').attr('role', 'img')
      .attr('aria-label', 'Map of Manhattan community districts: lines show the share of trips between two districts, circles the share of trips inside one district');
    const gD = svg.append('g'), gLab = svg.append('g'), gL = svg.append('g'), gC = svg.append('g');
    let pt = {}, lw = v => v, rr = v => v;

    function drawMap() {
      const W = mapEl.clientWidth, H = mapEl.clientHeight;
      svg.attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H);
      const labelW = W >= 420 ? Math.min(190, W * 0.42) : 0;
      const proj = d3.geoMercator().angle(29).fitExtent([[labelW + 16, 10], [W - 10, H - 10]], D.districts);
      const path = d3.geoPath(proj);
      features.forEach(f => { pt[f.properties.id] = proj([f.properties.cx, f.properties.cy]); });
      const k = Math.max(0.7, Math.min(1.4, H / 620));
      lw = v => (v < D.min_share ? 0 : v * 100 * 1.6 * k);
      rr = v => Math.sqrt(v * 100) * 3.8 * k;

      const on = sel => sel
        .on('pointerenter', (e, d) => hover(e, d.id || d.properties.id))
        .on('pointerleave', e => unhover(e))
        .on('click', (e, d) => { e.stopPropagation(); pick(d.id || d.properties.id); });

      gD.selectAll('path').data(features, f => f.properties.id).join('path')
        .attr('d', path)
        .attr('class', f => 'fl-d' + (f.properties.id === 'MN64' ? ' park' : ''))
        .call(on);

      // labels in a column west of the island, spread so they do not touch
      const ids = features.map(f => f.properties.id).filter(id => id !== 'MN64').sort((a, b) => pt[a][1] - pt[b][1]);
      const ys = [];
      ids.forEach((id, i) => ys.push(i ? Math.max(pt[id][1], ys[i - 1] + 20) : Math.max(pt[id][1], 12)));
      const over = ys.length ? Math.max(0, ys[ys.length - 1] - (H - 10)) : 0;
      gLab.selectAll('g').data(labelW ? ids.map((id, i) => ({ id, y: ys[i] - over })) : [], d => d.id)
        .join(enter => { const g = enter.append('g').attr('class', 'fl-lab'); g.append('line'); g.append('text'); return g; })
        .each(function (d) {
          const g = d3.select(this);
          g.select('line').attr('x1', labelW + 2).attr('y1', d.y).attr('x2', pt[d.id][0]).attr('y2', pt[d.id][1]);
          g.select('text').attr('x', labelW - 2).attr('y', d.y).attr('dy', '0.35em').attr('text-anchor', 'end').text(nameOf(d.id));
        })
        .call(on);

      gL.selectAll('line').data(links, p => p.k).join('line')
        .attr('class', 'fl-l')
        .attr('x1', p => pt[p.a][0]).attr('y1', p => pt[p.a][1])
        .attr('x2', p => pt[p.b][0]).attr('y2', p => pt[p.b][1])
        .attr('stroke-width', p => lw(p[src]));

      gC.selectAll('circle').data(features.filter(f => f.properties.id !== 'MN64'), f => f.properties.id).join('circle')
        .attr('class', 'fl-c')
        .attr('cx', f => pt[f.properties.id][0]).attr('cy', f => pt[f.properties.id][1])
        .attr('r', f => rr(selfShare(f.properties.id, src)))
        .call(on);

      style();
    }

    function style() {
      gD.selectAll('path').classed('sel', f => f.properties.id === focus);
      gLab.selectAll('g').classed('sel', d => d.id === focus);
      gL.selectAll('line').classed('off', p => !!focus && p.a !== focus && p.b !== focus);
      gC.selectAll('circle').classed('off', f => !!focus && f.properties.id !== focus);
      writeInfo();
    }

    function writeInfo() {
      if (!focus) {
        info.innerHTML = '';
        return;
      }
      const { rows, total } = districtRows(focus);
      const max = d3.max(rows, r => Math.max(r.rp, r.ap)) || 1;
      const w = v => Math.max(0.5, (v / max) * 100).toFixed(1) + '%';
      const cls = s => (s === src ? ' cur' : '');
      info.innerHTML = `<h4>${esc(nameOf(focus))}</h4>` +
        `<p class="fl-sub">Share of the trips that start or end here: ` +
        `${trips(total.real, 'real').toLocaleString('en-US')} observed, ${trips(total.agents, 'agents').toLocaleString('en-US')} simulated.</p>` +
        `<p class="fl-key"><span class="k-real${cls('real')}">Observed</span><span class="k-ag${cls('agents')}">Simulated</span></p>` +
        rows.map(r => `<div class="fl-row"><span class="fl-row-n">${esc(r.label)}</span>` +
          `<span class="fl-bars"><i class="b-real" style="width:${w(r.rp)}"></i><i class="b-ag" style="width:${w(r.ap)}"></i></span>` +
          `<span class="fl-row-v">${pct(r.rp)}<br>${pct(r.ap)}</span></div>`).join('');
    }

    function hover(e, id) { if (e.pointerType === 'mouse' && !sticky) { focus = id; style(); } }
    function unhover(e) { if (e.pointerType === 'mouse' && !sticky) { focus = null; style(); } }
    function pick(id) {
      const same = sticky && focus === id;
      sticky = !same; focus = same ? null : id; style();
    }
    root.addEventListener('click', e => {
      if (e.target.closest('.fl-toggle') || e.target.closest('.fl-info')) return;
      if (sticky) { sticky = false; focus = null; style(); }
    });

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.querySelectorAll('.fl-toggle button').forEach(b => b.addEventListener('click', () => {
      src = b.dataset.src;
      root.querySelectorAll('.fl-toggle button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      const t = d3.transition().duration(reduce ? 0 : 700).ease(d3.easeCubicInOut);
      gL.selectAll('line').transition(t).attr('stroke-width', p => lw(p[src]));
      gC.selectAll('circle').transition(t).attr('r', f => rr(selfShare(f.properties.id, src)));
      root.querySelector('.fl-count').textContent =
        `${D.flows[src].trips.toLocaleString('en-US')} ${LABEL[src].toLowerCase()} trips`;
      writeInfo();
    }));
    root.querySelector('.fl-count').textContent = `${D.flows.real.trips.toLocaleString('en-US')} observed trips`;

    // Reserve the height of the tallest district view, so nothing below the panel moves on hover or tap.
    function reserveHeight() {
      const keep = focus;
      info.style.minHeight = '';
      let h = 0;
      features.map(f => f.properties.id).filter(id => id !== 'MN64').forEach(id => {
        focus = id; writeInfo(); h = Math.max(h, info.offsetHeight);
      });
      focus = keep; writeInfo();
      info.style.minHeight = h + 'px';
    }

    let lastW = 0;
    const ro = new ResizeObserver(() => {
      drawMap();
      const w = info.clientWidth;
      if (w !== lastW) { lastW = w; reserveHeight(); }
    });
    if (document.fonts) document.fonts.ready.then(reserveHeight);   // heights change once the web font loads
    ro.observe(mapEl);
  }
}
