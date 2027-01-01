// Kodec app core: the engine, effective parameters (macros and switched-off modules), the source,
// the render loop and the preview. The controls are in rack.js, the Style tab in style.js, the pads
// in pads.js, the Source tab and the type setter in source.js, the date stamp in stamp.js, the
// interface settings in settings.js and saving in export.js.
(function () {
  const { MACROS, DEFAULTS, BY_KEY } = window.KodecParams;
  const $ = (id) => document.getElementById(id);
  const canvas = $('out');
  const K = (window.Kodec = {});

  let engine;
  try {
    engine = new window.KodecEngine(canvas);
  } catch (err) {
    $('app').innerHTML = '<div class="fatal"><h2>Kodec needs WebGL2</h2><p>' +
      'This browser could not start the GPU renderer. Open the page in a current Chrome, Edge, Safari or Firefox.</p>' +
      '<p class="fineprint"></p></div>';
    $('app').querySelector('p:last-child').textContent = String(err.message || err).slice(0, 400);
    return;
  }
  K.engine = engine;
  const colorKeys = Object.values(BY_KEY).filter((c) => c.color).map((c) => c.k);
  engine.colorKeys = colorKeys;

  const state = (K.state = {
    params: { ...DEFAULTS },
    enabled: window.KodecFx.enabledOf(null), // effect -> false when it's switched off in the chain
    chain: {}, // effects that stay in the chain even while they do nothing
    look: null,
    out: 'source', // the long side of the export in pixels, or 'source' (a photo's own size; 3000 for type)
    shape: 0,      // canvas shape, width over height; 0 keeps the source's
    split: 0.5,
    compare: false,
    text: { str: 'KODEC', font: 'Helvetica Neue', align: 'center', caps: true },
  });

  // ------------------------------------------------------------ helpers
  // action: { label, run } adds a button, such as Undo, and gives it longer on screen
  function toast(msg, action) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.timer);
    if (action) {
      const b = K.el('button', 'toast-act', action.label);
      b.type = 'button';
      b.onclick = () => { t.hidden = true; action.run(); };
      t.append(b);
    }
    toast.timer = setTimeout(() => { t.hidden = true; }, action ? 7000 : 3200);
  }
  K.toast = toast;
  K.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  K.store = store;
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }

  // small interface helpers, shared by the panels
  K.el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  K.icon = (name, cls) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', 'i' + (cls ? ' ' + cls : ''));
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#' + name);
    s.append(u);
    return s;
  };
  // a segmented control: items are [value, label]; returns set(value) to move it from outside
  K.segmented = (host, items, value, onChange, cls) => {
    const seg = K.el('div', 'segmented' + (cls ? ' ' + cls : ''));
    seg.setAttribute('role', 'tablist');
    seg.style.setProperty('--n', items.length);
    const thumb = K.el('span', 'segment-thumb');
    const buttons = items.map(([v, label]) => {
      const b = K.el('button', 'segment', label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.onclick = () => { set(v); onChange(v); };
      seg.append(b);
      return b;
    });
    seg.append(thumb);
    function set(v) {
      const i = items.findIndex(([x]) => x === v);
      seg.style.setProperty('--i', Math.max(0, i));
      buttons.forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
    }
    set(value);
    host.replaceChildren(seg);
    return set;
  };

  const listeners = {};
  K.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  K.emit = (ev, arg) => (listeners[ev] || []).forEach((fn) => fn(arg));

  // how this person has arranged the interface
  K.ui = Object.assign({
    theme: 'darkroom', accent: '', textSize: 1, rackSide: 'right', rackW: 356, browserW: 316,
    backdrop: 'dark',
  }, store('kodec.ui') || {});
  K.saveUi = () => store('kodec.ui', K.ui);

  // ------------------------------------------------------------ effective parameters
  // Stills have no clock. Variation stands in for it: each value is a different roll of the grain,
  // dust, glitches and anything else that used to move.
  K.timeNow = () => state.params.seed * 1.7371;
  K.frameNow = () => Math.round(state.params.seed * 37);

  // what the shaders get: the sliders, with the macros applied and switched-off modules neutral
  K.effectiveOf = function (base, enabled) {
    const p = { ...base };
    const clamp = (c, v) => Math.min(c.max, Math.max(c.min, v));
    for (const m of MACROS) {
      const f = p[m.k];
      delete p[m.k];
      if (Math.abs(f - 1) < 1e-4) continue;
      for (const k of m.keys) {
        const c = BY_KEY[k], n = c.n !== undefined ? c.n : c.min;
        p[k] = clamp(c, n + (p[k] - n) * f);
      }
    }
    for (const f of window.KodecFx.LIST) if (enabled[f.id] === false) for (const k of f.keys) if (BY_KEY[k].n !== undefined) p[k] = BY_KEY[k].n;
    return p;
  };
  K.effective = () => K.effectiveOf(state.params, state.enabled);

  // ------------------------------------------------------------ the source
  // kind: 'text' (set in source.js) or 'image'. The last photo opened is kept as K.media, so
  // switching between Text and Photo in the Source tab doesn't lose it.
  const src = (K.src = { kind: null, el: null, name: 'kodec', w: 0, h: 0, stamp: 0 });
  K.media = null;

  function useSource(kind, el, w, h, name) {
    Object.assign(src, { kind, el, w, h, name });
    src.stamp++;
    engine.setSource(el, w, h, false);
    applyOutput();
    updateBadge();
    K.emit('source');
  }
  K.useSource = useSource;
  K.useMedia = () => { const m = K.media; if (m) useSource(m.kind, m.el, m.w, m.h, m.name); };

  function releaseMedia() {
    const m = K.media;
    if (!m) return;
    if (m.url) URL.revokeObjectURL(m.url);
    K.media = null;
  }

  // the biggest picture this GPU is asked to hold
  K.sizeCap = () => Math.min(6000, engine.maxTex);

  function loadImage(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      releaseMedia();
      let el = img, w = img.naturalWidth, h = img.naturalHeight;
      const cap = K.sizeCap();
      if (Math.max(w, h) > cap) {
        const s = cap / Math.max(w, h);
        el = document.createElement('canvas');
        el.width = Math.round(w * s); el.height = Math.round(h * s);
        el.getContext('2d').drawImage(img, 0, 0, el.width, el.height);
        w = el.width; h = el.height;
      }
      K.media = { kind: 'image', el, w, h, name: baseName(file.name), url };
      K.useMedia();
      $('stage').classList.add('has-photo');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('That image could not be opened. Try a PNG, JPG, HEIC export or WebP.'); };
    img.src = url;
  }

  const baseName = (n) => (n.replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim() || 'kodec').slice(0, 60);

  function loadFile(file) {
    if (!file) return;
    if (file.type.startsWith('image/')) loadImage(file);
    else if (/\.(ttf|otf|woff2?)$/i.test(file.name)) K.emit('fontfile', file);
    else if (file.type.startsWith('video/')) toast('Kodec works on photos and type. Save a frame of the video as a picture first.');
    else toast('Kodec opens pictures and font files. "' + file.name + '" is neither.');
  }
  K.loadFile = loadFile;

  $('openBtn').onclick = () => $('file').click();
  $('file').onchange = (e) => { loadFile(e.target.files[0]); e.target.value = ''; };

  // drop a file anywhere on the page
  const vp = $('viewport'), drop = $('drop');
  let dragDepth = 0;
  document.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; drop.classList.add('show'); });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; drop.classList.remove('show'); } });
  document.addEventListener('drop', (e) => {
    e.preventDefault(); dragDepth = 0; drop.classList.remove('show');
    loadFile(e.dataTransfer.files[0]);
  });
  // an image on the clipboard opens too
  document.addEventListener('paste', (e) => {
    if (e.target.closest('input, textarea')) return;
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); loadFile(f); }
  });

  // ------------------------------------------------------------ output
  // the export's long side in pixels: the chosen size, or the source's own
  K.longSide = () => {
    const cap = K.sizeCap();
    if (state.out !== 'source') return Math.min(cap, +state.out);
    return src.kind === 'text' ? Math.min(cap, 3000) : Math.min(cap, Math.max(src.w, src.h));
  };
  function applyOutput() {
    if (!src.w) return;
    const aspect = state.shape || src.w / src.h, long = K.longSide();
    engine.setShape(state.shape);
    engine.setOutput(aspect >= 1 ? long : long * aspect, aspect >= 1 ? long / aspect : long);
    fitView();
    updateBadge();
    K.emit('output');
  }
  K.applyOutput = applyOutput;

  // title bar: the source on the left, the export's size beside it
  function updateBadge() {
    if (!engine.expW) return;
    $('srcName').textContent = src.kind === 'text' ? 'Type' : src.name;
    $('badge').textContent = `${engine.expW} × ${engine.expH}` + (state.params.bg > 0.5 || src.kind === 'image' ? '' : ' · transparent');
  }
  K.updateBadge = updateBadge;

  K.setOut = (o) => { state.out = o; K.emit('size'); applyOutput(); };
  K.setShape = (ratio) => { state.shape = ratio; applyOutput(); };

  // ------------------------------------------------------------ render loop
  K.hooks = [];
  K.prepare = []; // run on the frame's parameters before it is drawn (the type setter, the date stamp)

  // The picture only changes when something feeds it: a control, the view, a new source. Each frame
  // sums those up, and once they hold still the GPU rests instead of drawing the same frame again.
  const SETTLE_FRAMES = 2;
  let idleKey = '', settle = 0;
  K.redraw = () => { idleKey = ''; };

  // one frame, used by the loop and by saving
  K.renderNow = (extra) => {
    const params = K.effective();
    K.prepare.forEach((fn) => fn(params));
    return engine.render(params, K.timeNow(), K.frameNow(), extra);
  };

  function tick() {
    requestAnimationFrame(tick);
    if (!src.el) return;
    const split = state.compare ? state.split : state.peek ? 1.01 : -1;
    const params = K.effective();
    K.prepare.forEach((fn) => fn(params));
    const key = JSON.stringify(params) + '|' + [split, canvas.width, canvas.height, engine.outW, engine.outH, engine.expW, engine.viewW,
      engine.ratio, engine.srcDirty, src.stamp, src.w, src.h, engine.stampRect.join()].join();
    if (key !== idleKey) { idleKey = key; settle = SETTLE_FRAMES; }
    if (settle > 0) {
      settle--;
      engine.render(params, K.timeNow(), K.frameNow(), { uSplit: split });
    }
    K.hooks.forEach((fn) => fn());
  }
  requestAnimationFrame(tick);

  // ------------------------------------------------------------ the stage toolbar
  // what shows through the transparent parts of the preview: a dark or a light checkerboard
  function paintBackdrop() {
    vp.dataset.backdrop = K.ui.backdrop;
    $('bdBtn').setAttribute('aria-pressed', String(K.ui.backdrop === 'light'));
  }
  $('bdBtn').onclick = () => { K.ui.backdrop = K.ui.backdrop === 'light' ? 'dark' : 'light'; K.saveUi(); paintBackdrop(); };
  paintBackdrop();

  // compare: a split you can drag across the picture
  function placeSplit() {
    const line = $('split');
    line.hidden = !state.compare;
    if (!state.compare) return;
    const c = canvas.getBoundingClientRect(), v = vp.getBoundingClientRect();
    line.style.left = (c.left - v.left + vp.scrollLeft + c.width * state.split) + 'px';
    line.style.top = (c.top - v.top + vp.scrollTop) + 'px';
    line.style.height = c.height + 'px';
  }
  K.hooks.push(placeSplit);
  function setCompare(on) {
    state.compare = on;
    $('compareBtn').setAttribute('aria-pressed', String(on));
    placeSplit();
  }
  $('compareBtn').onclick = () => setCompare(!state.compare);
  canvas.addEventListener('pointerdown', (e) => {
    if (!state.compare) return;
    canvas.setPointerCapture(e.pointerId);
    const move = (ev) => {
      const r = canvas.getBoundingClientRect();
      state.split = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    };
    move(e);
    canvas.onpointermove = move;
    canvas.onpointerup = () => { canvas.onpointermove = null; };
  });

  // hold to see the original, as in Photos
  const peek = $('peekBtn');
  const peekOn = (on) => { state.peek = on; peek.setAttribute('aria-pressed', String(on)); $('stage').classList.toggle('peeking', on); };
  peek.addEventListener('pointerdown', (e) => { e.preventDefault(); peek.setPointerCapture(e.pointerId); peekOn(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => peek.addEventListener(ev, () => peekOn(false)));

  // Preview sizing. Fitted to the window, the canvas renders at screen resolution; at 100% and
  // while saving it renders at full size.
  function fitView() {
    if (!engine.expW) return;
    const zoomed = vp.classList.contains('zoomed');
    const dpr = window.devicePixelRatio || 1;
    let cw, ch;
    if (zoomed) {
      cw = engine.expW / dpr; ch = engine.expH / dpr;
    } else {
      const stacked = matchMedia('(max-width: 900px)').matches;
      const aw = Math.max(60, vp.clientWidth - (stacked ? 16 : 64));
      const ah = Math.max(60, stacked ? window.innerHeight * 0.42 : vp.clientHeight - 128);
      const s = Math.min(aw / engine.expW, ah / engine.expH);
      cw = engine.expW * s; ch = engine.expH * s;
    }
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    engine.setView(zoomed ? null : Math.ceil(cw * dpr));
    placeSplit();
  }
  K.fitView = fitView;
  new ResizeObserver(() => fitView()).observe(vp);

  $('zoomBtn').onclick = () => {
    const on = !vp.classList.contains('zoomed');
    vp.classList.toggle('zoomed', on);
    $('zoomBtn').setAttribute('aria-pressed', String(on));
    fitView();
  };
  $('fsBtn').onclick = () => {
    const box = $('stage');
    const req = box.requestFullscreen || box.webkitRequestFullscreen;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (req) Promise.resolve(req.call(box)).catch(() => toast('Full screen is not available here.'));
    else toast('Full screen is not available here.');
  };

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input:not([type=range]), select, textarea') || e.metaKey || e.ctrlKey) return;
    if (e.key === 'c' || e.key === 'C') setCompare(!state.compare);
    else if (e.key === 'z' || e.key === 'Z') $('zoomBtn').click();
    else if (e.key === 'b' || e.key === 'B') $('bdBtn').click();
    else if (e.key === '\\' && !e.repeat) peekOn(true);
  });
  document.addEventListener('keyup', (e) => { if (e.key === '\\') peekOn(false); });

  window.addEventListener('resize', fitView);
})();
