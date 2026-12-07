// Cambridge transfer: where trips end, by neighbourhood, for observed Replica trips, the model fitted on 100
// Cambridge people, and Manhattan's model transferred as it is. Circle area: share of all trips that end in the
// neighbourhood. Hover or tap a neighbourhood to compare the three. Without a selection the side panel shows the
// shares by municipality.
// Data: window.CAMBRIDGE_TRANSFER (data/cambridge_transfer.js, written by tools/export_cambridge_transfer.py).
(function () {
  const D = window.CAMBRIDGE_TRANSFER;
  const root = document.getElementById('transfer');
  if (!D || !root || !window.d3) return;

  const SERIES = [
    { key: 'real', label: 'Observed', cls: 'b-real', color: '#ffffff' },
    { key: 'fitted', label: 'Fitted on 100 Cambridge people', cls: 'b-ag', color: '#ff4f00' },
    { key: 'transferred', label: 'Fitted on 100 Manhattan people', cls: 'b-tr', color: '#ffb38a' },
  ];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pct = v => Math.round(v * 100) + '%';
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const share = (key, id) => D.samples[key].by_neighbourhood[id] || 0;
  const hoods = D.neighbourhoods.features;
  const muniOf = Object.fromEntries(hoods.map(f => [f.properties.id, f.properties.municipality]));

  const mapEl = root.querySelector('.tr-map');
  const info = root.querySelector('.tr-info');
  let src = 'real', focus = null, sticky = false;

  const svg = d3.select(mapEl).append('svg').attr('role', 'img')
    .attr('aria-label', 'Map of the Cambridge area by neighbourhood: circle area shows the share of trips that end in each neighbourhood');
  const gH = svg.append('g'), gM = svg.append('g'), gT = svg.append('g'), gC = svg.append('g');
  let rr = v => v;

  function draw() {
    const W = mapEl.clientWidth, H = mapEl.clientHeight;
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H);
    const fit = { type: 'FeatureCollection', features: hoods.filter(f => f.properties.id !== 'Harbor Islands') };
    const proj = d3.geoMercator().fitExtent([[10, 10], [W - 10, H - 10]], fit);
    const path = d3.geoPath(proj);
    const k = Math.max(0.6, Math.min(1.3, Math.min(W, H) / 600));
    rr = v => Math.sqrt(v * 100) * 4.2 * k;

    const on = sel => sel
      .on('pointerenter', (e, f) => { if (e.pointerType === 'mouse' && !sticky) { focus = f.properties.id; style(); } })
      .on('pointerleave', e => { if (e.pointerType === 'mouse' && !sticky) { focus = null; style(); } })
      .on('click', (e, f) => { e.stopPropagation(); pick(f.properties.id); });

    gH.selectAll('path').data(hoods, f => f.properties.id).join('path')
      .attr('class', 'tr-h-path').attr('d', path).call(on);
    gM.selectAll('path').data(D.municipalities.features, f => f.properties.id).join('path')
      .attr('class', 'tr-m-path').attr('d', path);
    gT.selectAll('text').data(D.municipalities.features, f => f.properties.id).join('text')
      .attr('class', 'tr-m-lab').attr('text-anchor', 'middle')
      .attr('x', f => path.centroid(f)[0]).attr('y', f => path.centroid(f)[1] + 22)
      .text(f => f.properties.id);
    gC.selectAll('circle').data(hoods, f => f.properties.id).join('circle')
      .attr('class', 'tr-c')
      .attr('cx', f => proj([f.properties.cx, f.properties.cy])[0])
      .attr('cy', f => proj([f.properties.cx, f.properties.cy])[1])
      .attr('r', f => rr(share(src, f.properties.id)))
      .attr('fill', SERIES.find(s => s.key === src).color)
      .call(on);
    style();
  }

  function style() {
    gH.selectAll('path').classed('sel', f => f.properties.id === focus);
    gC.selectAll('circle').classed('off', f => !!focus && f.properties.id !== focus);
    writeInfo();
  }

  function rows(items, max) {
    const w = v => Math.max(0.5, (v / max) * 100).toFixed(1) + '%';
    return items.map(([name, v]) => `<div class="fl-row tr-row"><span class="fl-row-n">${esc(name)}</span>` +
      `<span class="fl-bars">${SERIES.map(s => `<i class="${s.cls}" style="width:${w(v[s.key])}"></i>`).join('')}</span>` +
      `<span class="fl-row-v">${SERIES.map(s => pct(v[s.key])).join('<br>')}</span></div>`).join('');
  }

  function writeInfo() {
    if (!focus) {
      const zones = D.zones.slice().sort((a, b) => D.samples.real.by_destination[b] - D.samples.real.by_destination[a]);
      const items = zones.map(z => [z, Object.fromEntries(SERIES.map(s => [s.key, D.samples[s.key].by_destination[z]]))]);
      const max = Math.max(...items.flatMap(([, v]) => SERIES.map(s => v[s.key])));
      info.innerHTML = '<h4>All neighbourhoods, by municipality</h4><p class="fl-sub">Share of all trips that end in each municipality.</p>' + rows(items, max);
      return;
    }
    const v = Object.fromEntries(SERIES.map(s => [s.key, share(s.key, focus)]));
    const m = muniOf[focus];
    const vm = Object.fromEntries(SERIES.map(s => [s.key, D.samples[s.key].by_destination[m] || 0]));
    const max = Math.max(...SERIES.map(s => Math.max(v[s.key], vm[s.key])));
    const title = focus === m ? esc(focus) : `${esc(focus)} <small>${esc(m)}</small>`;
    info.innerHTML = `<h4>${title}</h4><p class="fl-sub">Share of all trips that end here.</p>` +
      rows([[focus === m ? 'This town' : 'This neighbourhood', v], ...(focus === m ? [] : [['All of ' + m, vm]])], max);
  }

  function pick(id) {
    const same = sticky && focus === id;
    sticky = !same; focus = same ? null : id; style();
  }

  root.addEventListener('click', e => {
    if (sticky && !e.target.closest('.tr-info, .fl-toggle')) { sticky = false; focus = null; style(); }
  });

  root.querySelectorAll('.fl-toggle button').forEach(b => b.addEventListener('click', () => {
    src = b.dataset.src;
    root.querySelectorAll('.fl-toggle button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    const color = SERIES.find(s => s.key === src).color;
    gC.selectAll('circle').transition().duration(reduce ? 0 : 700).ease(d3.easeCubicInOut)
      .attr('r', f => rr(share(src, f.properties.id))).attr('fill', color);
  }));

  const stay = Object.fromEntries(SERIES.map(s => [s.key, D.samples[s.key].stay]));
  root.querySelector('.tr-stay').innerHTML = rows([['Same municipality', stay]], 1);
  root.querySelector('.tr-key').innerHTML = SERIES.map(s => `<span class="k-${s.key}">${s.label}</span>`).join('');

  // reserve the height of the tallest panel, so nothing below it moves on hover or tap
  function reserveHeight() {
    const keep = focus;
    info.style.minHeight = '';
    let h = 0;
    [null, ...hoods.map(f => f.properties.id)].forEach(id => { focus = id; writeInfo(); h = Math.max(h, info.offsetHeight); });
    focus = keep; writeInfo();
    info.style.minHeight = h + 'px';
  }

  let lastW = 0;
  new ResizeObserver(() => {
    draw();
    if (info.clientWidth !== lastW) { lastW = info.clientWidth; reserveHeight(); }
  }).observe(mapEl);
  if (document.fonts) document.fonts.ready.then(reserveHeight);
})();
