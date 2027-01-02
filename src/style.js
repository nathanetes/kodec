// Kodec's Style tab. At the top, photographic styles as in the iPhone camera: a strip of live
// previews, the Tone and Color pad, and Palette. Below, the looks, each one a live thumbnail of
// your own picture, your saved looks with import and export, and the quick macros.
// Thumbnails come from a second, small engine, so the main preview never stalls for them.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const { GROUPS, DEFAULTS, BY_KEY, STYLES, PRESETS, CATS, KEEP } = window.KodecParams;
  const $ = (id) => document.getElementById(id);
  const { state, store, toast, el, icon } = K;

  // ------------------------------------------------------------ the thumbnail engine
  const tcv = document.createElement('canvas');
  let T = null;
  try { T = new window.KodecEngine(tcv); T.colorKeys = K.engine.colorKeys; } catch (e) { T = null; }
  const LONG = 340;
  let srcKey = '';
  function syncThumbSource() {
    if (!T || !K.src.el) return false;
    const key = [K.src.stamp, K.src.w, K.src.h, state.shape].join();
    T.srcDirty = true; // the words are set again in place, so always upload
    if (key === srcKey) return true;
    srcKey = key;
    T.setSource(K.src.el, K.src.w, K.src.h, false);
    T.setShape(state.shape);
    const aspect = state.shape || K.src.w / K.src.h;
    T.setOutput(aspect >= 1 ? LONG : LONG * aspect, aspect >= 1 ? LONG / aspect : LONG);
    T.setView(null);
    sampleTint();
    pad.paint();
    return true;
  }
  // the photo's strongest colour, for the style pad's dots: the most colourful of a 12×12 sample
  const probe = document.createElement('canvas');
  probe.width = probe.height = 12;
  function sampleTint() {
    T.render(K.effectiveOf({ ...DEFAULTS, ...Object.fromEntries(KEEP.map((k) => [k, state.params[k]])), stStyle: 0, stTone: 0, stColor: 0 }, state.enabled), 0, 0, { uSplit: -1 });
    const g = probe.getContext('2d', { willReadFrequently: true });
    g.clearRect(0, 0, 12, 12);
    g.drawImage(tcv, 0, 0, 12, 12);
    const d = g.getImageData(0, 0, 12, 12).data;
    let best = null, score = -1;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, a = d[i + 3] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), s = (mx - mn) * a * (0.4 + mx);
      if (s > score) { score = s; best = [r, gg, b]; }
    }
    if (!best || score < 0.05) { K.photoTint = null; return; }
    const mx = Math.max(...best);
    K.photoTint = best.map((v) => v / mx * 0.85);
  }

  // draw a picture into a card's canvas, cropped to fill it
  function cover(ctx, w, h) {
    const sw = tcv.width, sh = tcv.height, s = Math.max(w / sw, h / sh);
    const cw = w / s, ch = h / s;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(tcv, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
  }
  const ALL_ON = window.KodecFx.enabledOf(null);
  function renderThumb(params, ctx, enabled = state.enabled) {
    const p = K.effectiveOf(params, enabled);
    T.render(p, K.timeNow(), K.frameNow(), { uSplit: -1 });
    cover(ctx, ctx.canvas.width, ctx.canvas.height);
  }

  // Jobs run a few a frame, and a newer request for the same card replaces an older one.
  const jobs = new Map();
  function queue(id, run) { jobs.set(id, run); if (jobs.size === 1) requestAnimationFrame(work); }
  function work() {
    if (!jobs.size || !syncThumbSource()) { jobs.clear(); return; }
    if (K.stamp && K.stamp.canvas) T.setStamp(K.stamp.canvas, K.engine.stampRect);
    const t0 = performance.now();
    for (const [id, run] of jobs) {
      jobs.delete(id);
      run();
      if (performance.now() - t0 > 10) break;
    }
    if (jobs.size) requestAnimationFrame(work);
  }

  const card = (cls, name, w, h) => {
    const b = el('button', cls);
    b.type = 'button';
    const cv = el('canvas', 'thumb');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const frame = el('span', 'thumb-frame');
    frame.append(cv);
    b.append(frame, el('span', 'card-name', name));
    b.ctx = cv.getContext('2d');
    return b;
  };

  // ------------------------------------------------------------ photographic styles
  const strip = $('styleStrip');
  const styleCards = STYLES.map((s, i) => {
    const b = card('style-card', s.name, 74, 96);
    b.onclick = () => {
      K.setParams({ stStyle: i }, 'Style: ' + s.name);
      b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    };
    strip.append(b);
    return b;
  });
  // the strip scrolls sideways with a wheel too
  strip.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { strip.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });

  const pad = K.pads.xy($('stylePad'), {
    x: 'stColor', y: 'stTone', name: '', xl: ['Muted', 'Rich'], yl: ['Deep', 'Bright'], look: 'style', also: ['stStyle', 'stAmt'], cls: 'style-pad', dots: 15,
  });
  // the Palette slider lives in the Source group 'style'; show only it
  ['stStyle', 'stTone', 'stColor'].forEach((k) => { K.rows.get(k).box.hidden = true; });

  function paintStyles() {
    const i = Math.round(state.params.stStyle);
    styleCards.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    $('styleName').textContent = STYLES[i] ? STYLES[i].name : '';
    const changed = i !== 0 || Math.abs(state.params.stTone) > 1e-3 || Math.abs(state.params.stColor) > 1e-3 || state.params.stAmt !== 1;
    $('styleReset').hidden = !changed;
  }
  $('styleReset').onclick = () => K.setParams({ stStyle: 0, stAmt: 1, stTone: 0, stColor: 0 }, 'Style reset');

  // ------------------------------------------------------------ the looks
  const LOOKS = 'kodec.looks', BACKUP = 'kodec.looks.backup';
  const mine = () => { const l = store(LOOKS); return Array.isArray(l) ? l : []; };
  const idb = (fn) => new Promise((res, rej) => {
    const open = indexedDB.open('kodec', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('kv', 'readwrite'), req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { db.close(); res(req.result); };
      tx.onerror = () => { db.close(); rej(tx.error); };
    };
  });
  const mirror = (list) => idb((s) => s.put(list, 'looks')).catch(() => {});
  function saveMine(list) {
    const before = mine();
    if (before.length) store(BACKUP, { when: Date.now(), looks: before });
    store(LOOKS, list);
    mirror(list);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  // a browser that lost the main copy may still have a mirror; an empty list means they were deleted on purpose
  async function recoverLooks() {
    let missing = false;
    try { missing = localStorage.getItem(LOOKS) === null; } catch (e) { return; }
    if (!missing) { mirror(mine()); return; }
    const fromDb = await idb((s) => s.get('looks')).catch(() => null);
    const bak = store(BACKUP);
    const list = fromDb && fromDb.length ? fromDb : (bak && bak.looks) || [];
    if (!list.length) return;
    store(LOOKS, list);
    paintLooks(true);
    toast('Recovered ' + list.length + ' saved looks from this browser\'s backup.');
  }
  const lookFile = (list) => new Blob([JSON.stringify({ app: 'kodec', type: 'looks', version: 2, exported: new Date().toISOString(), looks: list }, null, 2)], { type: 'application/json' });
  const today = () => new Date().toISOString().slice(0, 10);
  function cleanLook(raw) {
    if (!raw || typeof raw.name !== 'string' || !raw.p || typeof raw.p !== 'object') return null;
    const p = {};
    for (const k in raw.p) if (k in DEFAULTS && Number.isFinite(raw.p[k]) && !BY_KEY[k].keep) p[k] = raw.p[k];
    const enabled = window.KodecFx.enabledOf(raw.enabled);
    return { name: raw.name.trim().slice(0, 40) || 'Imported look', p, enabled };
  }
  async function importLooks(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { toast('That file isn\'t a looks file.'); return; }
    const incoming = (Array.isArray(data) ? data : Array.isArray(data.looks) ? data.looks : [data]).map(cleanLook).filter(Boolean);
    if (!incoming.length) { toast('No looks found in that file.'); return; }
    const list = mine();
    let added = 0;
    const same = (a, b) => JSON.stringify(a.p) === JSON.stringify(b.p);
    incoming.forEach((look) => {
      if (list.some((m) => m.name === look.name && same(m, look))) return;
      let name = look.name;
      for (let n = 2; list.some((m) => m.name === name); n++) name = look.name + ' ' + n;
      list.push({ ...look, name });
      added++;
    });
    saveMine(list);
    cat = 'Mine';
    paintLooks(true);
    toast(added ? 'Imported ' + added + (added === 1 ? ' look.' : ' looks.') : 'You already have those looks.');
  }

  // looks Nathan made public (public-looks.js). The tab only shows once there is one.
  const NATHANS = 'Nathan\'s presets';
  const nathans = () => [...PRESETS.filter((p) => p.cat === NATHANS), ...pub.list()];
  const pub = window.PublicLooks({
    tool: 'kodec', app: 'Kodec', store, toast, el, clean: cleanLook,
    isTaken: (name) => name.toLowerCase() === 'original' || PRESETS.some((p) => p.name.toLowerCase() === name.toLowerCase()),
    changed: () => paintLooks(true),
    open: () => { cat = NATHANS; store('kodec.cat', cat); K.showPane('style'); paintLooks(true); },
  });

  const TABS = [...CATS.filter((c) => c !== NATHANS), NATHANS, 'Mine'];
  let cat = store('kodec.cat') || CATS[0];
  if (!TABS.includes(cat) || (cat === NATHANS && !nathans().length)) cat = CATS[0];
  TABS.forEach((name) => {
    const b = el('button', 'chip', name);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.dataset.cat = name;
    b.onclick = () => { cat = name; store('kodec.cat', name); paintLooks(true); };
    $('catTabs').append(b);
  });

  let lookCards = [];
  function paintLooks(rebuild) {
    [...$('catTabs').children].forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.cat === cat));
      if (b.dataset.cat === NATHANS) b.hidden = cat !== NATHANS && !nathans().length;
    });
    const isMine = cat === 'Mine';
    $('mineTools').hidden = !isMine;
    if (rebuild) {
      const grid = $('presetGrid');
      const list = isMine ? mine() : cat === NATHANS ? nathans() : PRESETS.filter((p) => p.cat === cat);
      grid.replaceChildren();
      $('exportLooks').disabled = !list.length;
      if (!list.length) grid.append(el('p', 'empty-note', 'Looks you save appear here. Export them to a file to keep them anywhere.'));
      lookCards = list.map((look) => {
        const b = card('look-card', look.name, 112, 112);
        b.look = look;
        b.onclick = () => K.applyLook(look);
        if (isMine) {
          const acts = el('span', 'look-acts');
          const act = (name, title, fn) => {
            const x = el('span', 'look-act');
            x.title = title;
            x.setAttribute('role', 'button');
            x.setAttribute('aria-label', title);
            x.append(icon(name));
            x.onclick = (e) => { e.stopPropagation(); fn(); };
            return x;
          };
          acts.append(
            act('i-download', 'Export this look', () => K.saveFile(lookFile([look]), look.name.replace(/[^\w\- ]+/g, '').trim() + '.json')),
            act('i-trash', 'Delete this look', () => {
              const before = mine();
              saveMine(before.filter((m) => m.name !== look.name));
              paintLooks(true);
              toast('Deleted "' + look.name + '"', { label: 'Undo', run: () => { saveMine(before); paintLooks(true); } });
            }),
          );
          b.append(acts);
        }
        grid.append(b);
        return b;
      });
      lookKey = '';
      refresh();
    }
    lookCards.forEach((b) => b.setAttribute('aria-pressed', String(state.look === b.look.name)));
    const picked = lookCards.find((b) => b.look.name === state.look);
    pub.paint({ host: $('mineTools'), at: isMine ? 'mine' : cat === NATHANS ? 'public' : '', look: picked && picked.look });
  }

  $('saveForm').onsubmit = (e) => {
    e.preventDefault();
    const name = $('presetName').value.trim();
    if (!name) { $('presetName').focus(); toast('Type a name for the look first.'); return; }
    const p = {};
    for (const k in state.params) if (!BY_KEY[k].keep && state.params[k] !== DEFAULTS[k]) p[k] = state.params[k];
    const list = mine().filter((m) => m.name !== name);
    list.push({ name, p, enabled: { ...state.enabled } });
    saveMine(list);
    if (!mine().some((m) => m.name === name)) { toast('This browser blocked saving, so looks cannot be kept here.'); return; }
    $('presetName').value = '';
    state.look = name; cat = 'Mine';
    paintLooks(true);
    toast('Saved "' + name + '"');
  };
  $('exportLooks').onclick = () => K.saveFile(lookFile(mine()), 'kodec-looks-' + today() + '.json');
  $('importLooks').onclick = () => $('looksFile').click();
  $('looksFile').onchange = (e) => { if (e.target.files[0]) importLooks(e.target.files[0]); e.target.value = ''; };
  K.looksIO = { exportAll: () => $('exportLooks').click(), importFile: () => $('looksFile').click() };

  $('randomBtn').onclick = () => {
    const p = { ...DEFAULTS };
    const pickFrom = (keys) => keys[Math.floor(Math.random() * keys.length)];
    GROUPS.forEach((g) => g.controls.forEach((c) => {
      if (c.hide || c.color || c.keep) return;
      if (c.opts) { if (Math.random() < 0.15) p[c.k] = c.opts[Math.floor(Math.random() * c.opts.length)].v; return; }
      if (c.n !== undefined && Math.random() > 0.2) return;
      const span = c.max - c.min;
      const v = c.min < 0 ? (Math.random() * 2 - 1) * 0.5 * span / 2 : c.min + span * Math.pow(Math.random(), 1.8) * (c.n !== undefined ? 0.6 : 1);
      p[c.k] = Math.round(v / c.step) * c.step;
    }));
    // keep it a photograph: a stock, some grain, a lens, and the occasional loud move
    p.stock = 1 + Math.floor(Math.random() * 14);
    p.stockAmt = 0.6 + Math.random() * 0.4;
    ['invert', 'solar', 'thr', 'ht', 'dith', 'warp', 'drag', 'scan', 'mask', 'spread', 'rough', 'soften', 'split', 'toner', 'gmap', 'poster', 'burn',
      'g1Amt', 'g2Amt', 'g3Amt', 'g4Amt', 'lowres', 'jpeg', 'chanSwap', 'mono', 'knock', 'dist'].forEach((k) => { if (Math.random() > 0.12) p[k] = DEFAULTS[k]; });
    ['mxRR', 'mxRG', 'mxRB', 'mxGR', 'mxGG', 'mxGB', 'mxBR', 'mxBG', 'mxBB', 'preExp', 'preBright', 'preContrast', 'preSat', 'preTemp', 'preTint', 'preHue', 'scanMode', 'dragSkew', 'dragJitter', 'lift', 'gamma']
      .forEach((k) => { p[k] = DEFAULTS[k]; });
    p.film = 0.15 + Math.random() * 0.4;
    p[pickFrom(['vignette', 'halation', 'edgeBlur', 'glow'])] = 0.2 + Math.random() * 0.4;
    K.applyLook({ name: null, p });
  };
  $('resetBtn').onclick = () => {
    Object.assign(state.params, { stStyle: 0, stAmt: 1, stTone: 0, stColor: 0 });
    K.applyLook({ name: 'Original', p: {} });
  };

  // ------------------------------------------------------------ keeping the thumbnails current
  let styleKey = '', lookKey = '';
  const visible = () => !$('pane-style').hidden && K.src.el;
  // the effects browser shows each effect on your own picture
  let fxKey = '';
  function refreshEffects() {
    const k = KEEP.map((x) => state.params[x]).join() + srcSig();
    if (k === fxKey) return;
    fxKey = k;
    window.KodecFx.BROWSER.forEach((e) => queue('e' + e.id, () => renderThumb(K.lookParams({ p: e.p }), e.ctx, ALL_ON)));
  }
  function refresh() {
    if (T && K.src.el && !$('pane-effects').hidden) refreshEffects();
    if (!T || !visible()) return;
    const base = { ...state.params };
    const sk = JSON.stringify(base) + JSON.stringify(state.enabled) + srcSig();
    if (sk !== styleKey) {
      styleKey = sk;
      styleCards.forEach((b, i) => queue('s' + i, () => renderThumb({ ...base, stStyle: i }, b.ctx)));
    }
    const lk = KEEP.map((k) => state.params[k]).join() + srcSig() + cat;
    if (lk !== lookKey) {
      lookKey = lk;
      lookCards.forEach((b, i) => queue('l' + i, () => renderThumb(K.lookParams(b.look), b.ctx, b.look.enabled ? window.KodecFx.enabledOf(b.look.enabled) : ALL_ON)));
    }
  }
  const srcSig = () => [K.src.stamp, K.src.w, K.src.h, state.shape, state.text.str, state.text.font, K.engine.stampRect.join()].join('|');
  let timer = 0;
  const soon = (ms = 260) => { clearTimeout(timer); timer = setTimeout(refresh, ms); };
  K.on('param', () => { paintStyles(); soon(); });
  K.on('source', () => soon(60));
  K.on('output', () => soon(120));
  K.on('text', () => soon());
  K.on('looks', () => paintLooks(false));
  K.on('pane', (p) => { soon(30); });
  // a look applied or changed by hand: just the highlight moves
  K.hooks.push(() => {
    if (paintLooks.last !== state.look) { paintLooks.last = state.look; paintLooks(false); }
  });

  paintStyles();
  paintLooks(true);
  recoverLooks();
  pub.start();
  pad.paint();
})();
