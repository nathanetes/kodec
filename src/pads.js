// Kodec pads: two controls in one drag, the way the iPhone camera sets a photographic style.
//   xy     a square of dots; one control across, one up (white balance, the style's Tone and Color)
//   wheel  a colour wheel; the angle is the hue, the distance from the middle is how much
// Dots near the knob swell and brighten, so you can see where you are without reading numbers.
// Double-click (or double-tap) a pad to put it back; arrow keys nudge it.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const { BY_KEY, DEFAULTS, STYLES } = window.KodecParams;
  const { el, state } = K;
  const clamp = K.clamp;
  const pads = [];

  // map a control's value to -1..1 (or 0..1) and back
  const norm = (k, v) => { const c = BY_KEY[k]; return ((v - c.min) / (c.max - c.min)) * 2 - 1; };
  const denorm = (k, u) => { const c = BY_KEY[k]; const v = c.min + ((u + 1) / 2) * (c.max - c.min); return Math.round(v / c.step) * c.step; };

  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const rgb = (c, alpha = 1) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${alpha})`;
  const lum = (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

  // ------------------------------------------------------------ what each dot shows
  const LOOKS = {
    // white balance: blue to amber across, green to magenta up
    wb(x, y) {
      const grey = [0.55, 0.55, 0.56];
      let c = mix(grey, x < 0 ? [0.36, 0.6, 1] : [1, 0.68, 0.24], Math.abs(x) * 0.95);
      c = mix(c, y < 0 ? [0.42, 0.85, 0.5] : [1, 0.45, 0.85], Math.abs(y) * 0.7);
      return c;
    },
    // the style: its swatch, darker and deeper down the Tone axis, richer across Color
    style(x, y) {
      const s = STYLES[Math.round(state.params.stStyle)] || STYLES[0];
      const pal = state.params.stAmt;
      // the photo's own strongest colour, turned toward the style
      const base = K.photoTint || [0.62, 0.6, 0.58];
      const sw = s.mono ? s.sw : mix(base, s.sw, Math.round(state.params.stStyle) === 0 ? 0 : 0.55 * pal);
      const l = lum(sw);
      let c = mix([l, l, l], sw, s.mono ? 0 : clamp(0.55 + x * 0.6, 0, 1.6));
      const lift = 0.5 + y * 0.42;
      c = c.map((v) => clamp(v * (0.35 + lift * 1.1) + (y > 0 ? y * 0.12 : 0), 0, 1));
      return c;
    },
  };

  // ------------------------------------------------------------ one square pad
  function xy(host, spec) {
    const box = el('div', 'pad');
    box.setAttribute('role', 'slider');
    box.tabIndex = 0;
    box.setAttribute('aria-label', spec.name + ': ' + BY_KEY[spec.x].l + ' across, ' + BY_KEY[spec.y].l + ' up');
    const cv = el('canvas', 'pad-dots');
    const knob = el('span', 'pad-knob');
    box.append(cv, knob);
    const labels = el('div', 'pad-axes');
    const xl = el('span', 'pad-x'), yl = el('span', 'pad-y');
    xl.append(el('span', '', spec.xl[0]), el('strong', '', spec.xn || BY_KEY[spec.x].l), el('span', '', spec.xl[1]));
    yl.append(el('span', '', spec.yl[0]), el('strong', '', spec.yn || BY_KEY[spec.y].l), el('span', '', spec.yl[1]));
    const read = el('div', 'pad-read');
    const rx = el('span'), ry = el('span');
    read.append(rx, ry);
    const wrap = el('div', 'pad-wrap' + (spec.cls ? ' ' + spec.cls : ''));
    const head = el('div', 'pad-head');
    head.append(el('span', 'pad-name', spec.name), read);
    if (spec.name) wrap.append(head);
    const grid = el('div', 'pad-grid');
    grid.append(yl, box, el('span'), xl);
    wrap.append(grid);
    host.append(wrap);

    const N = spec.dots || 13;
    let cur = [0, 0];
    const at = () => [norm(spec.x, state.params[spec.x]), norm(spec.y, state.params[spec.y])];

    function draw() {
      const r = box.getBoundingClientRect();
      if (!r.width) return;
      const dpr = window.devicePixelRatio || 1;
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const g = cv.getContext('2d');
      g.clearRect(0, 0, W, H);
      const [kx, ky] = cur;
      const look = LOOKS[spec.look] || LOOKS.wb;
      const pad = W * 0.09, step = (W - 2 * pad) / (N - 1), stepY = (H - 2 * pad) / (N - 1);
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = (i / (N - 1)) * 2 - 1, y = 1 - (j / (N - 1)) * 2;
          const d = Math.hypot(x - kx, y - ky);
          const near = Math.exp(-d * d * 3.2);
          const c = look(x, y);
          const rad = (step * 0.11 + step * 0.2 * near) ;
          g.beginPath();
          g.arc(pad + i * step, pad + j * stepY, rad, 0, Math.PI * 2);
          g.fillStyle = rgb(c, 0.32 + 0.68 * near);
          g.fill();
        }
      }
      // the crosshair through the middle, faint
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.lineWidth = dpr;
      g.beginPath(); g.moveTo(W / 2, pad * 0.6); g.lineTo(W / 2, H - pad * 0.6); g.moveTo(pad * 0.6, H / 2); g.lineTo(W - pad * 0.6, H / 2); g.stroke();
    }
    function paint() {
      cur = at();
      knob.style.left = (50 + cur[0] * 41) + '%';
      knob.style.top = (50 - cur[1] * 41) + '%';
      const c = (LOOKS[spec.look] || LOOKS.wb)(cur[0], cur[1]);
      knob.style.setProperty('--k', rgb(c));
      rx.textContent = (spec.xn || BY_KEY[spec.x].l) + ' ' + fmt(spec.x);
      ry.textContent = (spec.yn || BY_KEY[spec.y].l) + ' ' + fmt(spec.y);
      box.setAttribute('aria-valuetext', rx.textContent + ', ' + ry.textContent);
      draw();
    }
    const fmt = (k) => { const u = norm(k, state.params[k]); const v = Math.round(u * 100); return (v > 0 ? '+' : '') + v; };

    function setFrom(e) {
      const r = box.getBoundingClientRect();
      const x = clamp(((e.clientX - r.left) / r.width - 0.5) / 0.41, -1, 1);
      const y = clamp(-((e.clientY - r.top) / r.height - 0.5) / 0.41, -1, 1);
      // a little gravity at the middle, so neutral is easy to find
      const snap = (u) => (Math.abs(u) < 0.04 ? 0 : u);
      K.setParams({ [spec.x]: denorm(spec.x, snap(x)), [spec.y]: denorm(spec.y, snap(y)) }, spec.name);
    }
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      box.focus({ preventScroll: true });
      box.setPointerCapture(e.pointerId);
      box.classList.add('dragging');
      setFrom(e);
      box.onpointermove = setFrom;
      box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; box.classList.remove('dragging'); };
    });
    box.addEventListener('dblclick', () => K.setParams({ [spec.x]: DEFAULTS[spec.x], [spec.y]: DEFAULTS[spec.y] }, spec.name + ' reset'));
    box.addEventListener('keydown', (e) => {
      const d = e.shiftKey ? 0.2 : 0.05;
      const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
      if (!move) return;
      e.preventDefault();
      const [x, y] = at();
      K.setParams({ [spec.x]: denorm(spec.x, clamp(x + move[0], -1, 1)), [spec.y]: denorm(spec.y, clamp(y + move[1], -1, 1)) }, spec.name);
    });
    new ResizeObserver(draw).observe(box);
    const p = { keys: [spec.x, spec.y, ...(spec.also || [])], paint, wrap };
    pads.push(p);
    paint();
    return p;
  }

  // ------------------------------------------------------------ a colour wheel
  function wheel(host, spec) {
    const wrap = el('div', 'wheel-wrap');
    const box = el('div', 'wheel');
    box.setAttribute('role', 'slider');
    box.tabIndex = 0;
    box.setAttribute('aria-label', spec.name + ' tint: angle is the colour, distance is the amount');
    const knob = el('span', 'pad-knob');
    box.append(knob);
    const name = el('span', 'wheel-name', spec.name);
    const val = el('span', 'wheel-val');
    wrap.append(box, name, val);
    host.append(wrap);

    function paint() {
      const h = state.params[spec.hue], a = state.params[spec.amt];
      const rad = (h * Math.PI) / 180;
      knob.style.left = (50 + Math.sin(rad) * a * 44) + '%';
      knob.style.top = (50 - Math.cos(rad) * a * 44) + '%';
      knob.style.setProperty('--k', a > 0.02 ? `hsl(${h} 85% 60%)` : '#fff');
      val.textContent = a > 0.005 ? Math.round(h) + '° · ' + Math.round(a * 100) : 'Off';
      box.setAttribute('aria-valuetext', val.textContent);
    }
    function setFrom(e) {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      let amt = clamp(Math.hypot(x, y) / 0.44, 0, 1);
      if (amt < 0.05) amt = 0;
      let hue = (Math.atan2(x, -y) * 180) / Math.PI;
      if (hue < 0) hue += 360;
      K.setParams({ [spec.hue]: Math.round(hue), [spec.amt]: Math.round(amt * 100) / 100 }, spec.name + ' tint');
    }
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      box.focus({ preventScroll: true });
      box.setPointerCapture(e.pointerId);
      box.classList.add('dragging');
      setFrom(e);
      box.onpointermove = setFrom;
      box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; box.classList.remove('dragging'); };
    });
    box.addEventListener('dblclick', () => K.setParams({ [spec.amt]: 0 }, spec.name + ' tint off'));
    box.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
      if (!step) return;
      e.preventDefault();
      K.setParams({ [spec.hue]: (state.params[spec.hue] + step[0] + 360) % 360, [spec.amt]: clamp(state.params[spec.amt] + step[1], 0, 1) }, spec.name + ' tint');
    });
    const p = { keys: [spec.hue, spec.amt], paint, wrap };
    pads.push(p);
    paint();
    return p;
  }

  function wheels(host, spec) {
    const row = el('div', 'wheels');
    spec.wheels.forEach((w) => wheel(row, w));
    host.append(row);
  }

  // repaint the pads whose controls changed (k undefined: all of them)
  K.on('param', (k) => pads.forEach((p) => { if (!k || p.keys.includes(k)) p.paint(); }));
  K.on('theme', () => pads.forEach((p) => p.paint()));

  K.pads = { xy, wheel, wheels };
})();
