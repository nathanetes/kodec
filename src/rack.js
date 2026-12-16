// Kodec controls: the Source, Style and Adjust tabs, every module's controls and pads, quick
// macros, popovers, and this browser's session. The Style tab's styles and looks are in style.js.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const { MASTER, MACROS, GROUPS, FAMILIES, SOURCE, DEFAULTS, BY_KEY, KEEP, PRESETS } = window.KodecParams;
  const $ = (id) => document.getElementById(id);
  const { state, store, el, icon, ui } = K;
  const clamp = K.clamp;

  // Every change ends here: the session is saved, and history records a step once it settles.
  K.changed = (label) => { persist(); K.history.note(label); };

  // ------------------------------------------------------------ tabs
  const PANES = ['source', 'style', 'adjust'];
  function showPane(name) {
    PANES.forEach((p) => { $('pane-' + p).hidden = p !== name; });
    store('kodec.pane', name);
    K.emit('pane', name);
  }
  const setPane = K.segmented($('rackTabs'), [['source', 'Source'], ['style', 'Style'], ['adjust', 'Adjust']], 'style', showPane);
  K.showPane = (name) => { setPane(name); showPane(name); };

  // ------------------------------------------------------------ one control row
  const rows = new Map();
  K.rows = rows;
  const decimals = (c) => (c.dp !== undefined ? c.dp : c.step >= 1 ? 0 : c.step >= 0.1 ? 1 : c.step >= 0.01 ? 2 : 3);
  const fmtVal = (K.fmtVal = (c, v) => {
    if (c.opts) { const o = c.opts.find((x) => x.v === v); return o ? o.l : String(v); }
    // bipolar controls read as signed percentages, the way a raw developer shows them
    if (c.min === -1 && c.max === 1) { const n = Math.round(v * 100); return (n > 0 ? '+' : '') + n; }
    return v.toFixed(decimals(c)) + (c.u && c.u.length < 4 ? ' ' + c.u : '');
  });
  // where a value sits on its slider, 0..1. A control with pow gives small values most of the travel.
  const share = (c, v) => {
    const u = (v - c.min) / (c.max - c.min);
    return c.pow ? Math.pow(Math.max(0, u), 1 / c.pow) : u;
  };
  const fromShare = (c, x) => c.min + (c.max - c.min) * Math.pow(x, c.pow);
  // where the fill starts: the middle for controls that go both ways from neutral
  const zeroOf = (c) => (c.min < 0 && c.max > 0 ? share(c, 0) : c.n !== undefined && c.n > c.min && c.n < c.max ? share(c, c.n) : 0);

  function subsOf(r) {
    if (r.subs) return r.subs;
    r.subs = el('div', 'micro');
    r.subs.hidden = true;
    r.details = el('div', 'ctls');
    r.subs.append(r.details);
    r.box.append(r.subs);
    return r.subs;
  }
  function toggleSubs(r, open = r.subs ? r.subs.hidden : true) {
    subsOf(r).hidden = !open;
    r.more.setAttribute('aria-expanded', String(open));
  }

  const byPad = new Set(GROUPS.flatMap((g) => (g.pads || []).flatMap((p) => (p.type === 'xy' ? [p.x, p.y] : p.wheels.flatMap((w) => [w.hue, w.amt])))));

  function buildControl(c, parent, group) {
    const row = el('div', 'ctl');
    const box = el('div', 'ctl-box');
    box.append(row);
    const id = 'c_' + c.k;
    const label = el('label', '', c.l);
    label.htmlFor = id;
    label.title = c.u && c.u.length >= 4 ? c.u + ' · double-click to reset' : 'Double-click to reset';
    const under = c.of && rows.get(c.of);
    if (under) { subsOf(under); parent = under.details; }
    const more = el('button', 'ctl-more');
    more.type = 'button';
    more.append(icon('i-chevron'));
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', 'More for ' + c.l);
    more.title = 'Details';
    const r = { c, row, box, more, home: parent, search: (c.l + ' ' + (group || '')).toLowerCase() };
    more.onclick = () => toggleSubs(r);
    row.append(more, label);
    if (c.color) {
      row.classList.add('is-select');
      const input = (r.input = el('input', 'color-well'));
      input.type = 'color';
      input.oninput = () => setParam(c.k, parseInt(input.value.slice(1), 16));
      row.append(input);
    } else if (c.opts) {
      row.classList.add('is-select');
      const input = (r.input = el('select', 'select'));
      c.opts.forEach((o) => { const op = el('option', '', o.l); op.value = String(o.v); input.append(op); });
      input.onchange = () => setParam(c.k, +input.value);
      row.append(input);
    } else {
      const slide = el('div', 'slider');
      const input = (r.input = el('input'));
      input.type = 'range';
      if (c.pow) { input.min = 0; input.max = 1; input.step = 0.001; }
      else { input.min = c.min; input.max = c.max; input.step = c.step; }
      input.style.setProperty('--zero', zeroOf(c) * 100 + '%');
      if (zeroOf(c) > 0) slide.classList.add('bipolar');
      input.oninput = () => setParam(c.k, c.pow ? fromShare(c, +input.value) : +input.value);
      input.ondblclick = () => setParam(c.k, DEFAULTS[c.k]);
      slide.append(input);
      r.out = el('button', 'ctl-value');
      r.out.type = 'button';
      r.out.title = 'Click to type a value';
      r.out.onclick = () => typeValue(r);
      row.append(slide, r.out);
    }
    r.input.id = id;
    label.ondblclick = () => setParam(c.k, DEFAULTS[c.k]);
    if (c.hide || byPad.has(c.k)) box.hidden = r.gone = true;
    parent.append(box);
    rows.set(c.k, r);
  }

  function typeValue(r) {
    const c = r.c, field = el('input', 'ctl-edit');
    field.type = 'text';
    field.inputMode = 'decimal';
    field.value = c.min === -1 && c.max === 1 ? Math.round(state.params[c.k] * 100) : state.params[c.k].toFixed(decimals(c));
    field.setAttribute('aria-label', c.l);
    r.out.replaceWith(field);
    field.focus();
    field.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      field.replaceWith(r.out);
      let n = parseFloat(field.value);
      if (c.min === -1 && c.max === 1) n /= 100;
      if (keep && Number.isFinite(n)) setParam(c.k, clamp(n, c.min, c.max));
    };
    field.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      else if (e.key === 'Escape') finish(false);
    };
    field.onblur = () => finish(true);
  }

  function paintRow(k) {
    const r = rows.get(k);
    if (!r) return;
    const v = state.params[k];
    if (r.c.color) r.input.value = '#' + Math.round(v).toString(16).padStart(6, '0');
    else if (r.c.opts) r.input.value = String(v);
    else {
      r.input.value = r.c.pow ? share(r.c, v) : v;
      r.input.style.setProperty('--pct', share(r.c, v) * 100 + '%');
      r.out.textContent = fmtVal(r.c, v);
    }
    r.row.classList.toggle('changed', Math.abs(v - DEFAULTS[k]) > 1e-6);
    r.more.hidden = !r.subs || ![...r.details.children].some((b) => !b.hidden);
  }

  function apply(k, v) {
    state.params[k] = v;
    paintRow(k);
    if (state.look && !BY_KEY[k].keep) state.look = null;
    K.emit('param', k);
  }
  function setParam(k, v) {
    apply(k, v);
    paintModules();
    if (k === 'bg') K.updateBadge();
    K.changed(BY_KEY[k].l);
  }
  K.setParam = setParam;
  // several at once, as one step (the pads)
  K.setParams = (obj, label) => {
    for (const k in obj) apply(k, obj[k]);
    paintModules();
    K.changed(label);
  };

  // ------------------------------------------------------------ popovers
  const POP_TRIGGERS = () => document.querySelectorAll('[aria-expanded="true"]:not(.ctl-more)');
  K.closePops = () => {
    document.querySelectorAll('.pop').forEach((p) => { p.hidden = true; });
    POP_TRIGGERS().forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  // next to the thing that opened it, or as a sheet from the bottom on a phone
  K.placePop = (pop, anchor, side) => {
    const sheet = matchMedia('(max-width: 900px)').matches && !pop.classList.contains('tools-pop');
    pop.classList.toggle('as-sheet', sheet);
    if (sheet) { pop.style.left = ''; pop.style.top = ''; return; }
    const a = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, m = 12;
    let x, y;
    if (side === 'below') { x = a.right - w; y = a.bottom + 8; }
    else if (side === 'above') { x = a.left; y = a.top - h - 8; }
    else { x = a.left - w - m; if (x < m) x = a.right + m; y = a.top - 20; }
    pop.style.left = clamp(x, m, innerWidth - w - m) + 'px';
    pop.style.top = clamp(y, m, innerHeight - h - m) + 'px';
  };
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.pop, [aria-expanded="true"]')) K.closePops();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') K.closePops(); });

  // ------------------------------------------------------------ quick, master and the modules
  const quickRows = el('div', 'ctls'), masterRows = el('div', 'ctls');
  $('quickRows').append(quickRows);
  $('masterSec').append(masterRows);
  buildControl(MASTER[0], quickRows, 'Quick');
  MACROS.forEach((m) => buildControl(m, quickRows, 'Quick macro'));
  MASTER.slice(1).forEach((c) => buildControl(c, masterRows, 'Master'));
  // Variation gets a dice beside it
  {
    const r = rows.get('seed');
    const dice = el('button', 'icon-btn dice');
    dice.type = 'button';
    dice.title = 'Roll a new variation';
    dice.setAttribute('aria-label', dice.title);
    dice.append(icon('i-dice'));
    dice.onclick = () => setParam('seed', Math.floor(Math.random() * 100));
    r.row.append(dice);
    r.row.classList.add('has-dice');
  }

  const mods = new Map();
  const famHeads = new Map();
  FAMILIES.forEach((f) => {
    const h = el('h2', 'fam-title', f === 'Glitch' ? 'Glitch' : f === 'Type' ? 'Type & Shape' : f);
    famHeads.set(f, h);
  });
  GROUPS.forEach((g) => {
    const d = el('details', 'mod');
    d.dataset.family = g.family;
    d.open = (ui.modOpen || ['light', 'color', 'film']).includes(g.id);
    const s = el('summary');
    const power = el('button', 'switch');
    power.type = 'button';
    power.setAttribute('role', 'switch');
    power.title = 'Switch ' + g.title + ' on or off';
    power.setAttribute('aria-label', power.title);
    power.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      state.enabled[g.id] = !state.enabled[g.id];
      paintModules();
      K.emit('param');
      K.changed(g.title + (state.enabled[g.id] ? ' on' : ' off'));
    };
    const reset = el('button', 'icon-btn mod-reset');
    reset.type = 'button';
    reset.title = 'Return ' + g.title + ' to its defaults';
    reset.setAttribute('aria-label', reset.title);
    reset.append(icon('i-reset'));
    reset.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      g.controls.forEach((c) => { state.params[c.k] = DEFAULTS[c.k]; paintRow(c.k); });
      state.look = null;
      paintModules();
      K.emit('param');
      K.changed('Reset ' + g.title);
    };
    const dot = el('span', 'mod-dot');
    dot.title = 'Changed';
    s.append(icon('i-chevron', 'mod-chev'), el('span', 'mod-title', g.title), dot, el('span', 'mod-spacer'), reset, power);
    const body = el('div', 'mod-body');
    if (g.hint) body.append(el('p', 'hint', g.hint));
    (g.pads || []).forEach((p) => {
      const host = el('div', 'mod-pads');
      if (p.type === 'xy') K.pads.xy(host, p);
      else K.pads.wheels(host, p);
      body.append(host);
    });
    g.controls.forEach((c) => buildControl(c, body, g.title));
    d.append(s, body);
    d.addEventListener('toggle', () => {
      if (searching) return;
      ui.modOpen = [...mods.values()].filter((m) => m.d.open).map((m) => m.g.id);
      K.saveUi();
      if (d.open) K.emit('param');
    });
    $('modules').append(d);
    mods.set(g.id, { g, d, power, dot });
  });

  // the Source tab's controls: type, placement and the canvas
  SOURCE.forEach((g) => { const host = $('src-' + g.id); if (host) g.controls.forEach((c) => buildControl(c, host, g.title)); });

  function paintModules() {
    for (const { g, d, power, dot } of mods.values()) {
      const on = state.enabled[g.id];
      d.classList.toggle('off', !on);
      power.setAttribute('aria-checked', String(on));
      dot.hidden = !g.controls.some((c) => Math.abs(state.params[c.k] - DEFAULTS[c.k]) > 1e-6 && c.n !== undefined);
    }
  }
  const paintAll = () => { rows.forEach((_, k) => paintRow(k)); paintModules(); K.emit('param'); K.emit('looks'); };
  K.paintAll = paintAll;

  // the module order, hidden modules and pinned controls from Settings
  K.modules = () => GROUPS.map((g) => ({ id: g.id, title: g.title }));
  K.layoutModules = () => {
    const ids = GROUPS.map((g) => g.id);
    const order = ui.modOrder.filter((id) => mods.has(id));
    ids.forEach((id, i) => { if (!order.includes(id)) order.splice(i ? order.indexOf(ids[i - 1]) + 1 : 0, 0, id); });
    ui.modOrder = order;
    // each family under its own heading, in the order of its first module
    const fams = [];
    order.forEach((id) => { const f = mods.get(id).g.family; if (!fams.includes(f)) fams.push(f); });
    fams.forEach((f) => {
      $('modules').append(famHeads.get(f));
      order.forEach((id) => {
        const m = mods.get(id);
        if (m.g.family !== f) return;
        $('modules').append(m.d);
        m.hideByUser = ui.modHidden.includes(id);
        m.d.hidden = m.hideByUser;
      });
    });
    paintFamilies();
  };
  function paintFamilies() {
    famHeads.forEach((h, f) => { h.hidden = ![...mods.values()].some((m) => m.g.family === f && !m.d.hidden); });
  }

  // search
  let searching = false, openBefore = [];
  $('paramSearch').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (q && !searching) openBefore = [...mods.values()].filter((m) => m.d.open);
    searching = !!q;
    let total = 0;
    rows.forEach((r) => {
      if (r.home === quickRows || r.c.keep || r.gone) return;
      const hit = !q || r.search.includes(q);
      r.box.hidden = !hit;
      if (hit) total++;
    });
    // a match inside a dropdown shows its parent, open
    rows.forEach((r) => {
      if (!r.c.of || r.gone) return;
      const up = rows.get(r.c.of);
      if (q && !r.box.hidden) { up.box.hidden = false; subsOf(up).hidden = false; }
      else if (!q && up.subs) up.subs.hidden = up.more.getAttribute('aria-expanded') !== 'true';
    });
    for (const m of mods.values()) {
      const titleHit = q && m.g.title.toLowerCase().includes(q);
      const hits = titleHit || m.g.controls.some((c) => !rows.get(c.k).box.hidden);
      if (titleHit) total++;
      m.d.hidden = m.hideByUser || (q && !hits);
      m.d.open = q ? hits : openBefore.includes(m);
      const hint = m.d.querySelector('.hint');
      if (hint) hint.hidden = !!q;
    }
    paintFamilies();
    $('masterSec').hidden = !!q && !MASTER.slice(1).some((c) => !rows.get(c.k).box.hidden);
    $('searchNone').hidden = !q || total > 0;
  });

  // ------------------------------------------------------------ looks, undo and the session
  // a look changes the effects and leaves the Source tab (type, placement, background) and the
  // photographic style as they are
  const withLayout = (p) => { KEEP.forEach((k) => { p[k] = state.params[k]; }); return p; };
  function applyLook(look) {
    state.params = withLayout({ ...DEFAULTS, ...look.p });
    state.enabled = Object.fromEntries(GROUPS.map((g) => [g.id, look.enabled ? look.enabled[g.id] !== false : true]));
    state.look = look.name;
    K.closePops();
    paintAll();
    K.changed(look.name ? 'Look: ' + look.name : 'Reset');
  }
  K.applyLook = applyLook;
  K.lookParams = (look) => withLayout({ ...DEFAULTS, ...look.p });

  // undo and redo land here
  K.restoreState = (s) => {
    state.params = { ...DEFAULTS, ...s.params };
    state.enabled = { ...Object.fromEntries(GROUPS.map((g) => [g.id, true])), ...s.enabled };
    state.look = s.look;
    if (s.text) { Object.assign(state.text, s.text); K.emit('text'); }
    K.closePops();
    paintAll();
    persist();
  };

  function persist() {
    clearTimeout(persist.t);
    persist.t = setTimeout(() => store('kodec.session.v4', {
      params: state.params, enabled: state.enabled, look: state.look, text: state.text,
    }), 300);
  }
  const saved = store('kodec.session.v4') || store('kodec.session.v3');
  if (saved && saved.params) {
    for (const k in saved.params) if (k in DEFAULTS && Number.isFinite(saved.params[k])) state.params[k] = saved.params[k];
    for (const k in saved.enabled || {}) if (k in state.enabled) state.enabled[k] = saved.enabled[k];
    state.look = saved.look || null;
    if (saved.text && typeof saved.text.str === 'string') Object.assign(state.text, saved.text);
  } else {
    state.look = 'Original';
  }
  const pane = PANES.includes(store('kodec.pane')) ? store('kodec.pane') : 'style';
  setPane(pane);
  showPane(pane);
  K.layoutModules();
  paintAll();
  K.presets = PRESETS;
})();
