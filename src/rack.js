// Kodec controls: the tabs (Effects, Style, Source), the effects browser, the effect chain with its
// sliders, pads and wheels, quick macros, popovers, and this browser's session. The Style tab's styles and looks are in style.js.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const { MASTER, MACROS, GROUPS, SOURCE, DEFAULTS, BY_KEY, KEEP, PRESETS } = window.KodecParams;
  const FX = window.KodecFx;
  const $ = (id) => document.getElementById(id);
  const { state, store, toast, el, icon, ui } = K;
  const clamp = K.clamp;

  // Every change ends here: the session is saved, and history records a step once it settles.
  K.changed = (label) => { persist(); K.history.note(label); };

  // ------------------------------------------------------------ tabs
  const PANES = ['effects', 'style', 'source', 'chain'];
  const phone = matchMedia('(max-width: 900px)');
  function showPane(name) {
    document.documentElement.dataset.pane = name;
    ['effects', 'style', 'source'].forEach((p) => { $('pane-' + p).hidden = p !== (name === 'chain' ? 'effects' : name); });
    store('kodec.pane', name);
    K.emit('pane', name);
  }
  let setPane = () => {};
  function buildTabs() {
    const items = [['effects', 'Effects'], ['style', 'Style'], ['source', 'Source'], ...(phone.matches ? [['chain', 'Chain']] : [])];
    let now = store('kodec.pane');
    if (!items.some(([v]) => v === now)) now = 'style';
    setPane = K.segmented($('browserTabs'), items, now, showPane);
    showPane(now);
  }
  phone.addEventListener('change', buildTabs);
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

  // a control is a slider with its name and value, a menu or a color. The ones under the browser are dials.
  // flat: its details sit beside it.
  function buildControl(c, parent, flat) {
    const row = el('div', 'ctl');
    const box = el('div', 'ctl-box');
    box.append(row);
    const id = 'c_' + c.k;
    const label = el('label', '', c.l);
    label.htmlFor = id;
    label.title = c.u && c.u.length >= 4 ? c.u + ' · double-click to reset' : 'Double-click to reset';
    const under = !flat && c.of && rows.get(c.of);
    if (under) { subsOf(under); parent = under.details; }
    const home = parent;
    const more = el('button', 'ctl-more');
    more.type = 'button';
    more.append(icon('i-chevron'));
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', 'More for ' + c.l);
    more.title = 'Details';
    const r = { c, row, box, more, home };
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
      const dial = parent.id === 'master';
      row.classList.add(dial ? 'is-knob' : 'is-slide');
      const slide = (r.knob = el('div', dial ? 'knob' : 'slide'));
      const input = (r.input = el('input'));
      input.type = 'range';
      if (c.pow) { input.min = 0; input.max = 1; input.step = 0.001; }
      else { input.min = c.min; input.max = c.max; input.step = c.step; }
      slide.style.setProperty('--z', zeroOf(c));
      input.oninput = () => setParam(c.k, c.pow ? fromShare(c, +input.value) : +input.value);
      input.ondblclick = () => setParam(c.k, DEFAULTS[c.k]);
      if (dial) { slide.append(el('i', 'knob-ring'), el('i', 'knob-cap')); turn(input); }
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

  // a dial follows the hand and never jumps to it: up or right turns it up, Shift is fine
  const TRAVEL = 220; // px of drag for the whole range
  function turn(input) {
    input.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const lo = +input.min, hi = +input.max;
      let v = +input.value, x = e.clientX, y = e.clientY;
      input.setPointerCapture(e.pointerId);
      input.focus({ preventScroll: true });
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const d = ev.clientX - x - (ev.clientY - y);
        x = ev.clientX; y = ev.clientY;
        if (!d) return;
        v = clamp(v + (d / TRAVEL) * (hi - lo) * (ev.shiftKey ? 0.15 : 1), lo, hi);
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const stop = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        input.removeEventListener('pointermove', move);
        ['pointerup', 'pointercancel'].forEach((t) => input.removeEventListener(t, stop));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      input.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel'].forEach((t) => input.addEventListener(t, stop));
    });
    // the browser would otherwise jump it to where you pressed
    ['mousedown', 'touchstart'].forEach((t) => input.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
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
      r.knob.style.setProperty('--v', share(r.c, v));
      r.out.textContent = fmtVal(r.c, v);
    }
    r.row.classList.toggle('changed', Math.abs(v - DEFAULTS[k]) > 1e-6);
    r.more.hidden = !r.subs || ![...r.details.children].some((b) => !b.hidden);
  }

  function apply(k, v) {
    state.params[k] = v;
    if (FX.OWNER[k]) state.chain[FX.OWNER[k]] = true; // it stays in the chain, even turned all the way down
    paintRow(k);
    if (state.look && !BY_KEY[k].keep) state.look = null;
    K.emit('param', k);
  }
  function setParam(k, v) {
    apply(k, v);
    paintChain();
    if (k === 'bg') K.updateBadge();
    K.changed(BY_KEY[k].l);
  }
  K.setParam = setParam;
  // several at once, as one step (the pads)
  K.setParams = (obj, label) => {
    for (const k in obj) apply(k, obj[k]);
    paintChain();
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

  // ------------------------------------------------------------ quick + master
  MACROS.forEach((m) => buildControl(m, $('quickRows')));
  MASTER.forEach((c) => buildControl(c, $('master')));
  // Variation gets a dice beside it
  {
    const dice = el('button', 'icon-btn dice');
    dice.type = 'button';
    dice.title = 'Roll a new variation';
    dice.setAttribute('aria-label', dice.title);
    dice.append(icon('i-dice'));
    dice.onclick = () => setParam('seed', Math.floor(Math.random() * 100));
    rows.get('seed').row.append(dice);
  }
  // the Source tab's controls: type, placement and the canvas
  SOURCE.forEach((g) => { const host = $('src-' + g.id); if (host) g.controls.forEach((c) => buildControl(c, host)); });

  // ------------------------------------------------------------ the effect chain
  // One card for each effect, in the order the engine draws them. A card shows while its effect is in
  // the chain: you added it, or the look you picked uses it.
  const cards = new Map();
  const iconBtn = (name, title, cls, fn) => {
    const b = el('button', 'icon-btn ' + cls);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.append(icon(name));
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); fn(); };
    return b;
  };
  FX.LIST.forEach((f) => {
    const one = f.keys.length === 1;
    const d = el(one ? 'div' : 'details', 'fx' + (one ? ' fx-one' : ''));
    d.dataset.fx = f.id;
    const head = el(one ? 'div' : 'summary', 'fx-head');
    const name = el('span', 'fx-name', f.name);
    const power = el('button', 'switch');
    power.type = 'button';
    power.setAttribute('role', 'switch');
    power.title = 'Switch ' + f.name + ' on or off';
    power.setAttribute('aria-label', power.title);
    power.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      state.enabled[f.id] = state.enabled[f.id] === false;
      state.chain[f.id] = true;
      paintChain();
      K.emit('param');
      K.changed(name.textContent + (state.enabled[f.id] ? ' on' : ' off'));
    };
    const out = iconBtn('i-x', 'Take ' + f.name + ' out of the chain', 'fx-out', () => removeFx(f.id));
    const acts = [out, power];
    if (one) {
      const body = el('div', 'fx-solo');
      buildControl(BY_KEY[f.keys[0]], body, true);
      head.append(name, body, ...acts);
      d.append(head);
    } else {
      head.append(icon('i-chevron', 'fx-chev'), name, ...acts);
      const body = el('div', 'knobs');
      // the white balance pad and the color wheels go at the top of theirs
      const pads = (GROUPS.find((g) => g.id === f.id) || {}).pads || [];
      pads.forEach((p) => {
        const host = el('div', 'mod-pads');
        if (p.type === 'xy') K.pads.xy(host, p);
        else K.pads.wheels(host, p);
        body.append(host);
      });
      // an effect that is one control and its details shows them all; a bigger one keeps them in drop downs
      const tops = f.keys.filter((k) => !BY_KEY[k].of).length;
      const glitch = f.cat === 'Glitch';
      f.keys.forEach((k) => buildControl(BY_KEY[k], body, tops === 1 || glitch));
      const first = rows.get(f.keys[0]).row.querySelector('label');
      if (first.textContent === f.name || (f.id !== 'light' && f.keys[0] === BY_KEY[f.keys[1]].of && !BY_KEY[f.keys[0]].opts)) first.textContent = 'Amount';
      d.append(head, body);
      head.title = f.hint;
    }
    $('chain').append(d);
    cards.set(f.id, { f, d, name, power });
  });

  const inChain = (f) => !!state.chain[f.id] || FX.inUse(f, state.params);
  function paintChain() {
    let n = 0;
    const used = new Set();
    for (const [id, { f, d, name, power }] of cards) {
      const on = inChain(f);
      d.hidden = !on;
      if (!on) continue;
      n++;
      used.add(id);
      if (f.cat === 'Glitch') {
        const type = state.params['g' + id.slice(-1) + 'Type'];
        used.add('glitch:' + type);
        name.textContent = FX.GLITCHES[type];
      }
      const live = state.enabled[id] !== false;
      d.classList.toggle('off', !live);
      power.setAttribute('aria-checked', String(live));
    }
    $('chainCount').textContent = n ? String(n) : '';
    $('chainEmpty').hidden = n > 0;
    $('clearBtn').hidden = !n;
    browse.forEach(({ b, e }) => b.classList.toggle('used', used.has(e.id)));
  }
  const paintAll = () => { rows.forEach((_, k) => paintRow(k)); paintChain(); K.emit('param'); K.emit('looks'); };
  K.paintAll = paintAll;

  // bring a card into view and light it up for a moment
  function showCard(id) {
    const { d } = cards.get(id);
    if (phone.matches) { toast(cards.get(id).name.textContent + ' is in the chain'); } else d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    d.classList.remove('fresh');
    void d.offsetWidth;
    d.classList.add('fresh');
  }

  // put an effect in the chain, turned up enough to see. id is an effect, or 'glitch:3' for a kind of glitch.
  function addFx(id) {
    const entry = FX.BROWSER.find((e) => e.id === id);
    let f = FX.BY_ID[id];
    if (entry && entry.type !== undefined) {
      f = FX.LIST.find((x) => x.cat === 'Glitch' && !inChain(x));
      if (!f) { toast('All four glitch slots are in use. Take one out first.'); return; }
    }
    if (inChain(f)) { if (cards.get(f.id).d.tagName === 'DETAILS') cards.get(f.id).d.open = true; showCard(f.id); return; }
    f.keys.forEach((k) => { state.params[k] = k in f.kick ? f.kick[k] : DEFAULTS[k]; });
    if (entry && entry.type !== undefined) state.params['g' + f.id.slice(-1) + 'Type'] = entry.type;
    state.chain[f.id] = true;
    state.enabled[f.id] = true;
    state.look = null;
    const { d } = cards.get(f.id);
    if (d.tagName === 'DETAILS') { cards.forEach((c) => { if (c.d !== d) c.d.open = false; }); d.open = true; }
    f.keys.forEach(paintRow);
    paintChain();
    K.emit('param'); K.emit('looks');
    K.changed('Add ' + (entry ? entry.name : f.name));
    showCard(f.id);
  }
  function emptyFx(f) {
    f.keys.forEach((k) => {
      state.params[k] = f.gates.includes(k) ? BY_KEY[k].n : DEFAULTS[k];
    });
    delete state.chain[f.id];
    state.enabled[f.id] = true;
  }
  function removeFx(id) {
    const name = cards.get(id).name.textContent;
    emptyFx(FX.BY_ID[id]);
    state.look = null;
    K.closePops();
    paintAll();
    K.changed('Remove ' + name);
  }
  K.chain = { add: addFx, remove: removeFx, ids: () => FX.LIST.filter(inChain).map((f) => f.id) };
  $('clearBtn').onclick = () => {
    FX.LIST.forEach(emptyFx);
    state.look = null;
    K.closePops();
    paintAll();
    K.changed('Clear the chain');
    toast('Chain cleared', { label: 'Undo', run: K.history.undo });
  };

  // ------------------------------------------------------------ the effects browser
  const browse = [];
  const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let chosen = null;
  function choose(row) {
    if (chosen) chosen.setAttribute('aria-selected', 'false');
    chosen = row;
    if (row) row.setAttribute('aria-selected', 'true');
  }
  FX.CATS.forEach((cat) => {
    const box = el('section', 'cat-box');
    box.append(el('h3', 'cat-name', cat));
    FX.BROWSER.filter((e) => e.cat === cat).forEach((e) => {
      const b = el('div', 'fx-row');
      b.tabIndex = 0;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', 'false');
      b.dataset.add = e.id;
      const plus = iconBtn('i-plus', 'Add ' + e.name, 'fx-plus', () => addFx(e.id));
      plus.tabIndex = -1;
      const text = el('span', 'fx-text');
      text.append(el('span', 'fx-label', e.name), el('small', '', e.hint));
      const shot = el('canvas', 'fx-thumb');
      shot.width = shot.height = 80;
      e.ctx = shot.getContext('2d');
      b.append(shot, text, el('span', 'fx-dot'), plus);
      box.append(b);
      // search finds an effect by its name or by any control in it
      const own = e.type === undefined && FX.BY_ID[e.id] ? FX.BY_ID[e.id].keys.map((k) => BY_KEY[k].l).join(' ') : '';
      browse.push({ b, e, box, find: plain(e.name + ' ' + e.cat + ' ' + e.hint + ' ' + own) });
    });
    $('fxList').append(box);
  });
  $('fxList').addEventListener('dblclick', (e) => {
    const b = e.target.closest('.fx-row');
    if (b && !e.target.closest('.fx-plus')) addFx(b.dataset.add);
  });
  $('fxList').addEventListener('keydown', (e) => {
    const b = e.target.closest('.fx-row');
    if (!b || e.target !== b) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Enter') { e.preventDefault(); addFx(b.dataset.add); }
    else if (step) {
      e.preventDefault();
      const seen = browse.filter((x) => !x.b.hidden).map((x) => x.b), next = seen[seen.indexOf(b) + step];
      if (next) { next.focus(); choose(next); }
    }
  });
  $('fxSearch').addEventListener('input', (e) => {
    const q = plain(e.target.value);
    let hits = 0;
    browse.forEach((x) => { x.b.hidden = !!q && !x.find.includes(q); if (!x.b.hidden) hits++; });
    [...$('fxList').children].forEach((box) => { box.hidden = ![...box.querySelectorAll('.fx-row')].some((b) => !b.hidden); });
    $('searchNone').hidden = hits > 0;
  });
  $('fxSearch').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const q = plain(e.target.value), seen = browse.filter((x) => !x.b.hidden);
    const best = seen.find((x) => plain(x.e.name).startsWith(q)) || seen[0];
    if (q && best) addFx(best.e.id);
  });

  // drag an effect onto the chain, or onto the picture. A gap opens where it will sit.
  let drag = null;
  const gap = el('div', 'fx-gap');
  const over = (x, y) => { const n = document.elementFromPoint(x, y); return !!n && !!n.closest('#rack, .stage'); };
  function endDrag() {
    if (!drag) return;
    if (drag.ghost) drag.ghost.remove();
    gap.remove();
    document.body.classList.remove('adding', 'adding-over');
    drag = null;
  }
  $('fxList').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.fx-row');
    if (!b || e.button || e.target.closest('.fx-plus')) return;
    choose(b);
    drag = { b, id: b.dataset.add, x: e.clientX, y: e.clientY, p: e.pointerId };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.p) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const entry = FX.BROWSER.find((x) => x.id === drag.id);
      drag.ghost = el('div', 'fx-ghost', entry.name);
      document.body.append(drag.ghost);
      document.body.classList.add('adding');
      drag.b.setPointerCapture(e.pointerId);
      const f = FX.BY_ID[drag.id] || FX.LIST.find((x) => x.cat === 'Glitch' && !inChain(x));
      drag.before = f && !inChain(f) ? cards.get(f.id).d : null;
    }
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    const on = over(e.clientX, e.clientY);
    document.body.classList.toggle('adding-over', on);
    if (on && drag.before) { if (!gap.isConnected) { drag.before.before(gap); gap.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } } else gap.remove();
  });
  addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.p) return;
    const id = drag.ghost && over(e.clientX, e.clientY) ? drag.id : null;
    endDrag();
    if (id) addFx(id);
  });
  addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.p) endDrag(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag && drag.ghost) { e.stopPropagation(); endDrag(); } }, true);

  // ------------------------------------------------------------ looks, undo and the session
  // a look changes the effects and leaves the Source tab (type, placement, background) and the
  // photographic style as they are
  const withLayout = (p) => { KEEP.forEach((k) => { p[k] = state.params[k]; }); return p; };
  function applyLook(look) {
    state.params = withLayout({ ...DEFAULTS, ...look.p });
    state.enabled = FX.enabledOf(look.enabled);
    state.chain = {};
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
    state.enabled = s.enabled;
    state.chain = { ...s.chain };
    state.look = s.look;
    if (s.text) { Object.assign(state.text, s.text); K.emit('text'); }
    K.closePops();
    paintAll();
    persist();
  };

  function persist() {
    clearTimeout(persist.t);
    persist.t = setTimeout(() => store('kodec.session.v4', {
      params: state.params, enabled: state.enabled, chain: state.chain, look: state.look, text: state.text,
    }), 300);
  }
  const saved = store('kodec.session.v4') || store('kodec.session.v3');
  if (saved && saved.params) {
    for (const k in saved.params) if (k in DEFAULTS && Number.isFinite(saved.params[k])) state.params[k] = saved.params[k];
    state.enabled = FX.enabledOf(saved.enabled);
    state.chain = { ...saved.chain };
    state.look = saved.look || null;
    if (saved.text && typeof saved.text.str === 'string') Object.assign(state.text, saved.text);
  } else {
    state.look = 'Original';
  }
  buildTabs();
  paintAll();
  K.presets = PRESETS;
})();
