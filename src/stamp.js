// Kodec date stamp: the orange seven-segment date a point-and-shoot burned into the corner of the
// frame. Drawn here on a small canvas with its own glow, then exposed onto the picture by the
// finish shader, so it adds light the way the camera's LEDs did.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  K.stamp = { canvas: null };

  // segments a..g, lit for each digit
  const SEG = {
    0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
  };
  // one segment as a long hexagon, from (x0, y0) to (x1, y1), w thick
  function bar(x0, y0, x1, y1, w) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy * w / 2, ny = ux * w / 2;
    const tip = w / 2;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x0 + ux * tip + nx, y0 + uy * tip + ny);
    g.lineTo(x1 - ux * tip + nx, y1 - uy * tip + ny);
    g.lineTo(x1, y1);
    g.lineTo(x1 - ux * tip - nx, y1 - uy * tip - ny);
    g.lineTo(x0 + ux * tip - nx, y0 + uy * tip - ny);
    g.closePath();
    g.fill();
  }
  // a digit with its top-left at (x, y), h tall, leaning like the real ones
  function digit(ch, x, y, h) {
    const w = h * 0.52, t = h * 0.13, gap = t * 0.32, slant = h * 0.12;
    const P = (px, py) => [x + px + slant * (1 - py / h), y + py];
    const segs = {
      a: [P(gap, 0), P(w - gap, 0)], g: [P(gap, h / 2), P(w - gap, h / 2)], d: [P(gap, h), P(w - gap, h)],
      f: [P(0, gap), P(0, h / 2 - gap)], b: [P(w, gap), P(w, h / 2 - gap)],
      e: [P(0, h / 2 + gap), P(0, h - gap)], c: [P(w, h / 2 + gap), P(w, h - gap)],
    };
    for (const s of SEG[ch] || '') { const [[x0, y0], [x1, y1]] = segs[s]; bar(x0, y0, x1, y1, t); }
    return w + h * 0.24;
  }
  function textOf(p) {
    const y = String(Math.round(p.dsYear)), m = String(Math.round(p.dsMonth)), d = String(Math.round(p.dsDay));
    const yy = "'" + y.slice(-2), pad = (s) => s.padStart(2, ' ');
    switch (Math.round(p.ds)) {
      case 1: return yy + ' ' + pad(m) + ' ' + pad(d);
      case 2: return pad(m) + ' ' + pad(d) + ' ' + yy;
      case 3: return y + '.' + m.padStart(2, '0') + '.' + d.padStart(2, '0');
      default: return d.padStart(2, '0') + '.' + m.padStart(2, '0') + '.' + y;
    }
  }
  const hex = (v) => '#' + Math.round(v).toString(16).padStart(6, '0');

  function draw(p) {
    const H = 72, glow = p.dsGlow, padX = H * 0.7, padY = H * 0.55;
    const str = textOf(p);
    // measure: digits are a fixed width, separators narrower
    let w = 0;
    for (const ch of str) w += /\d/.test(ch) ? H * 0.76 : ch === ' ' ? H * 0.3 : H * 0.36;
    cv.width = Math.ceil(w + padX * 2); cv.height = Math.ceil(H + padY * 2);
    g.clearRect(0, 0, cv.width, cv.height);
    const col = hex(p.dsColor);
    const pass = (blur, alpha) => {
      g.save();
      g.fillStyle = col; g.strokeStyle = col;
      g.shadowColor = col; g.shadowBlur = blur;
      g.globalAlpha = alpha;
      let x = padX;
      for (const ch of str) {
        if (/\d/.test(ch)) x += digit(ch, x, padY, H);
        else if (ch === '.') { g.beginPath(); g.arc(x + H * 0.1, padY + H * 0.95, H * 0.075, 0, Math.PI * 2); g.fill(); x += H * 0.36; }
        else if (ch === "'") { bar(x + H * 0.2, padY - H * 0.02, x + H * 0.13, padY + H * 0.22, H * 0.1); x += H * 0.36; }
        else x += H * 0.3;
      }
      g.restore();
    };
    if (glow > 0.01) pass(H * 0.55 * glow, 0.55 * glow);
    pass(H * 0.08, 0.95);
    return str;
  }

  let key = '';
  K.prepare.push((p) => {
    const E = K.engine;
    if (!(p.ds > 0.5) || !E.expW) { if (key) { key = ''; } return; }
    const aspect = E.expW / E.expH;
    const k = [p.ds, p.dsYear, p.dsMonth, p.dsDay, p.dsColor, p.dsSize, p.dsCorner, p.dsGlow, aspect].join();
    if (k === key) return;
    key = k;
    draw(p);
    // size against the picture's short side, so it reads the same on a portrait or a landscape
    const short = Math.min(1, aspect);
    const digitH = (0.032 + 0.05 * p.dsSize) * short;   // a digit's height, as a share of the picture's height
    const h = digitH * (cv.height / 72);
    const w = h * (cv.width / cv.height) / aspect;
    const my = 0.012 * short, mx = my / aspect;          // the canvas carries its own padding for the glow
    const c = Math.round(p.dsCorner);
    const right = c === 0 || c === 2, top = c === 2 || c === 3;
    const x = right ? 1 - mx - w : mx, y = top ? 1 - my - h : my;
    E.setStamp(cv, [x, y, w, h]);
    K.stamp.canvas = cv;
  });
})();
