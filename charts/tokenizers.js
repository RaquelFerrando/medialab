// Conversation-optimized tokenizers: three small charts built from the paper's results.
//  #tk-fert   tokens per word on web text (C4) and on chatbot conversations (LMSYS), for eight tokenizers
//  #tk-change change in token count with the tokenizer retrained on conversations, on conversations or on web text
//  #tk-lang   that change by language, for the ten most common languages of the conversational test set
// Hover or tap a row or a cell to read it. Data: window.TOKENIZERS (data/tokenizers.js, tools/export_tokenizers.py).
(function () {
  const T = window.TOKENIZERS;
  if (!T) return;
  const ACCENT = '#ff4f00', GREY = '#8a8a8a';
  const f2 = v => v.toFixed(2);
  const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%';
  const words = v => v < 0 ? `${Math.abs(v).toFixed(1)}% fewer tokens` : v > 0 ? `${v.toFixed(1)}% more tokens` : 'no change';

  // hover (mouse) previews, tap or click pins; the panel goes back to its default text when nothing is shown
  function hoverable(items, show, reset, root) {
    let pinned = null;
    items.forEach(el => {
      el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !pinned) show(el); });
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pinned) reset(); });
      el.addEventListener('click', e => { e.stopPropagation(); pinned = pinned === el ? null : el; pinned ? show(el) : reset(); });
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    });
    root.addEventListener('click', () => { if (pinned) { pinned = null; reset(); } });
  }

  // ---------- tokens per word ----------
  (function () {
    const root = document.getElementById('tk-fert');
    if (!root) return;
    const rows = root.querySelector('.tk-rows'), info = root.querySelector('.tk-info');
    const LO = 1.1, HI = 1.7, x = v => ((v - LO) / (HI - LO) * 100).toFixed(2) + '%';
    rows.innerHTML = T.fertility.map((r, i) => `<div class="tk-row" tabindex="0" data-i="${i}">
        <span class="tk-name">${r.model}</span>
        <span class="tk-track"><i class="tk-link" style="left:${x(r.web)};width:calc(${x(r.conversation)} - ${x(r.web)})"></i>
          <i class="tk-dot tk-web" style="left:${x(r.web)}"></i><i class="tk-dot tk-conv" style="left:${x(r.conversation)}"></i></span>
        <span class="tk-val">${f2(r.web)}<br>${f2(r.conversation)}</span></div>`).join('') +
      `<div class="tk-row tk-axis" aria-hidden="true"><span></span><span class="tk-track">${[1.2, 1.3, 1.4, 1.5, 1.6].map(v => `<b style="left:${x(v)}">${v.toFixed(1)}</b>`).join('')}</span><span></span></div>`;
    const reset = () => { info.innerHTML = '<p class="rl-muted">Hover or tap a tokenizer to split its conversations into user messages and assistant replies.</p>'; rows.classList.remove('has-sel'); };
    const show = el => {
      const r = T.fertility[+el.dataset.i];
      rows.classList.add('has-sel'); rows.querySelectorAll('.tk-row').forEach(x => x.classList.toggle('sel', x === el));
      info.innerHTML = `<h4>${r.model}</h4><p>Web text: <b>${f2(r.web)}</b> tokens per word.<br>Conversations: <b>${f2(r.conversation)}</b>, user messages ${f2(r.user)} and assistant replies ${f2(r.assistant)}.</p>`;
    };
    hoverable([...rows.querySelectorAll('.tk-row:not(.tk-axis)')], show, reset, root);
    reset();
  })();

  // ---------- change in token count ----------
  (function () {
    const root = document.getElementById('tk-change');
    if (!root) return;
    const rows = root.querySelector('.tk-rows'), info = root.querySelector('.tk-info');
    const buttons = [...root.querySelectorAll('.fl-toggle button')];
    const LO = -14, HI = 4, x = v => (v - LO) / (HI - LO) * 100, zero = x(0);
    const order = T.change.slice().sort((a, b) => a.conversations.conversation - b.conversations.conversation);
    let src = 'conversations';
    rows.innerHTML = order.map((r, i) => `<div class="tk-row" tabindex="0" data-i="${i}">
        <span class="tk-name">${r.model}</span>
        <span class="tk-track tk-div"><i class="tk-zero" style="left:${zero}%"></i><i class="tk-bar"></i><em class="tk-lab"></em></span></div>`).join('') +
      `<div class="tk-row tk-axis" aria-hidden="true"><span></span><span class="tk-track">${[-12, -8, -4, 0, 4].map(v => `<b style="left:${x(v)}%">${v === 0 ? '0' : sgn(v, 0)}</b>`).join('')}</span></div>`;
    function draw() {
      rows.querySelectorAll('.tk-row:not(.tk-axis)').forEach(el => {
        const v = order[+el.dataset.i][src].conversation, bar = el.querySelector('.tk-bar'), lab = el.querySelector('.tk-lab');
        const a = Math.min(x(v), zero), w = Math.abs(x(v) - zero);
        bar.style.left = a + '%'; bar.style.width = w + '%'; bar.style.background = v < 0 ? ACCENT : GREY;
        lab.textContent = sgn(v, 2);
        lab.style.left = (v < 0 ? a : a + w) + '%'; lab.classList.toggle('neg', v < 0);
      });
    }
    const where = () => src === 'conversations' ? 'held-out chatbot conversations' : 'web text (C4), the kind of text the original tokenizers were built for';
    const reset = () => { info.innerHTML = `<p class="rl-muted">Tokenizers retrained on whole conversations, measured on ${where()}. Hover or tap a model to compare retraining on user messages only or on assistant replies only.</p>`; rows.classList.remove('has-sel'); };
    const show = el => {
      const r = order[+el.dataset.i][src];
      rows.classList.add('has-sel'); rows.querySelectorAll('.tk-row').forEach(x => x.classList.toggle('sel', x === el));
      info.innerHTML = `<h4>${order[+el.dataset.i].model}</h4><p class="rl-muted">On ${src === 'conversations' ? 'conversations' : 'web text (C4)'}, retrained on</p>` +
        [['whole conversations', r.conversation], ['user messages only', r.user], ['assistant replies only', r.assistant]]
          .map(([k, v]) => `<p>${k}: <b>${words(v)}</b></p>`).join('');
    };
    buttons.forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      src = b.dataset.src;
      buttons.forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      draw(); reset();
    }));
    hoverable([...rows.querySelectorAll('.tk-row:not(.tk-axis)')], show, reset, root);
    draw(); reset();
  })();

  // ---------- by language ----------
  (function () {
    const root = document.getElementById('tk-lang');
    if (!root) return;
    const grid = root.querySelector('.tk-grid'), info = root.querySelector('.tk-info');
    const models = Object.keys(T.by_language), MAX = 50;
    // one hue: the larger the reduction, the stronger the orange; an increase is grey
    const bg = v => v < 0 ? `rgba(255,79,0,${(0.12 + 0.88 * Math.min(-v, MAX) / MAX).toFixed(3)})` : '#2a2a2a';
    grid.style.gridTemplateColumns = `minmax(0, 7.5em) repeat(${models.length}, minmax(0, 1fr))`;
    grid.innerHTML = '<span></span>' + models.map((m, j) => `<span class="tk-col" data-j="${j}">${m}</span>`).join('') +
      T.languages.map((l, i) => `<span class="tk-lang-n" data-i="${i}">${l}</span>` + models.map((m, j) => {
        const v = T.by_language[m][i];
        return `<span class="tk-cell" tabindex="0" data-i="${i}" data-j="${j}" style="background:${bg(v)}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}</span>`;
      }).join('')).join('');
    const reset = () => {
      info.innerHTML = '<p class="rl-muted">Change in token count, in %, with the tokenizer retrained on whole conversations. Hover or tap a cell to read it.</p>';
      grid.classList.remove('has-sel'); grid.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
    };
    const show = el => {
      const i = +el.dataset.i, j = +el.dataset.j, v = T.by_language[models[j]][i];
      grid.classList.add('has-sel'); grid.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
      grid.querySelectorAll(`[data-i="${i}"].tk-lang-n, [data-j="${j}"].tk-col`).forEach(e => e.classList.add('on'));
      el.classList.add('on');
      info.innerHTML = `<h4>${T.languages[i]}, ${models[j]}</h4><p><b>${words(v)}</b> with the tokenizer retrained on conversations.</p>`;
    };
    hoverable([...grid.querySelectorAll('.tk-cell')], show, reset, root);
    reset();
  })();
})();
