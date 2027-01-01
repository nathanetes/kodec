// Kodec effects: what you can add to the chain. Each one is a set of the controls in params.js, in the
// order the picture goes through them: warps, then glitches, then everything done to the light and color.
// id, name, cat (its place in the browser), hint, keys (its controls, main one first), kick: the values it
// starts with when you add it, and show: what its preview uses when the kick leaves the picture alone.
(function () {
  const { GROUPS, DEFAULTS, BY_KEY } = window.KodecParams;
  const of = (id) => GROUPS.find((g) => g.id === id).controls.map((c) => c.k);
  const withDetails = (...ks) => ks.flatMap((k) => [k, ...Object.values(BY_KEY).filter((c) => c.of === k).map((c) => c.k)]);
  const fx = (id, name, cat, hint, keys, kick = {}, show) => ({ id, name, cat, hint, keys, kick, show });

  const LIST = [
    fx('warp', 'Warp', 'Shape', 'Bends the whole picture: flow, liquid, swirl, fold, pinch and more.', withDetails('warp'), { warp: 0.4 }),
    fx('scan', 'Scan Drag', 'Shape', 'The page moved while the scanner was reading it.', [...withDetails('drag'), 'dragSkew', 'dragJitter'], { drag: 0.5 }),
    ...[1, 2, 3, 4].map((i) => fx('glitch' + i, 'Glitch ' + i, 'Glitch', 'Breaks part of the picture.', of('glitch' + i), { ['g' + i + 'Amt']: 1 })),
    fx('edge', 'Ink & Edge', 'Shape', 'Ink soaking into paper, a worn photocopy edge. Best on words and cut-outs.', ['spread', 'rough', 'roughSize', 'soften', 'edgeSize'], { spread: 0.3, rough: 0.5 }),
    fx('split', 'Misregister', 'Shape', 'The color plates printed out of line.', withDetails('split'), { split: 0.4 }),
    fx('pregrade', 'Pre Grade', 'Light & Color', 'Exposure and color before anything else touches the picture.', of('pregrade'), {}, { preExp: 0.5, preSat: 1.3 }),
    fx('light', 'Light', 'Light & Color', 'Exposure, contrast, highlights, shadows, whites, blacks and clarity.', of('light'), {}, { postExp: 0.35, contrast: 1.35, clarity: 0.4 }),
    fx('color', 'Color', 'Light & Color', 'The white balance pad, the shadow and highlight wheels, vibrance and saturation.', of('color'), {}, { temp: 0.4, vib: 0.3, shAmt: 0.35, hiAmt: 0.25 }),
    fx('stock', 'Film Stock', 'Film', 'Fourteen films, each with its own curve and colors.', withDetails('stock'), { stock: 1 }),
    fx('film', 'Film Grain', 'Film', 'Grain that clumps like the real thing.', withDetails('film'), { film: 0.45 }),
    fx('halation', 'Halation', 'Film', 'The red glow film gets around bright lights.', withDetails('halation'), { halation: 0.5 }),
    fx('sharp', 'Sharpness', 'Lens', 'Soft focus to the left, crisp to the right.', ['sharp'], { sharp: 0.5 }),
    fx('ca', 'Color Fringing', 'Lens', 'Color edges toward the corners.', ['ca'], { ca: 0.5 }),
    fx('dist', 'Distortion', 'Lens', 'Barrel one way, pincushion the other.', ['dist'], { dist: 0.5 }),
    fx('edgeBlur', 'Edge Blur', 'Lens', 'Blurs away from the middle.', ['edgeBlur'], { edgeBlur: 0.6 }),
    fx('vignette', 'Vignette', 'Lens', 'Darker corners.', withDetails('vignette'), { vignette: 0.5 }),
    fx('bloom', 'Bloom', 'Lens', 'Bright areas spill their light.', withDetails('glow'), { glow: 0.5 }),
    fx('lowres', 'Low Resolution', 'Digicam', 'A small sensor, blown up.', ['lowres'], { lowres: 0.85 }),
    fx('jpeg', 'JPEG Artifacts', 'Digicam', 'Saved far too small, far too often.', ['jpeg'], { jpeg: 0.6 }),
    fx('ccd', 'CCD Smear', 'Digicam', 'The purple streak above a very bright light, like a lamp or the sun.', ['ccd'], { ccd: 0.6 }),
    fx('noise', 'Sensor Noise', 'Digicam', 'Color noise from a camera in the dark.', ['noise'], { noise: 0.5 }),
    fx('over', 'Oversharpen', 'Digicam', 'Crunchy edges with halos.', ['edgeSharp'], { edgeSharp: 0.6 }),
    fx('stamp', 'Date Stamp', 'Digicam', 'The orange date in the corner.', withDetails('ds'), { ds: 1 }),
    fx('gmap', 'Gradient Map', 'Light & Color', 'Swaps every shade for a color of yours.', withDetails('gmap'), { gmap: 0.85 }),
    fx('cross', 'Cross Process', 'Light & Color', 'Film developed in the wrong chemicals.', ['cross'], { cross: 0.6 }),
    fx('leak', 'Light Leak', 'Film', 'Light spilling in from the side.', withDetails('leak'), { leak: 0.6 }),
    fx('burn', 'Burn', 'Light & Color', 'Scorches the highlights.', ['burn'], { burn: 0.5 }),
    fx('irid', 'Iridescence', 'Light & Color', 'Oil-slick color over the picture.', withDetails('irid'), { irid: 0.6 }),
    fx('hues', 'Hue Spread', 'Light & Color', 'Turns the colors by brightness, or across the picture.', ['hueLuma', 'huePos', 'hueSpeed'], { hueLuma: 0.4 }),
    fx('solar', 'Solarize', 'Light & Color', 'Highlights flip over to dark.', ['solar'], { solar: 0.6 }),
    fx('poster', 'Posterize', 'Print', 'Flattens the picture to a few shades.', ['poster'], { poster: 0.5 }),
    fx('invert', 'Invert', 'Light & Color', 'A negative.', ['invert'], { invert: 1 }),
    fx('swap', 'Channel Swap', 'Light & Color', 'Trades red, green and blue.', ['chanSwap'], { chanSwap: 1 }),
    fx('mixer', 'Channel Mixer', 'Light & Color', 'How much of each color goes into each channel.', of('mixer'), {}, { mxRR: 0.5, mxRB: 0.5, mxBB: 0.5, mxBR: 0.5 }),
    fx('dust', 'Dust', 'Film', 'Specks and hairs on the negative.', withDetails('dust'), { dust: 0.6 }),
    fx('scratch', 'Scratches', 'Film', 'Thin lines down the film.', ['scratch'], { scratch: 0.7 }),
    fx('fibre', 'Paper Fibre', 'Print', 'The tooth of the paper.', withDetails('fibre'), { fibre: 0.6 }),
    fx('toner', 'Toner Specks', 'Print', 'Stray toner from a photocopier.', withDetails('toner'), { toner: 0.5 }),
    fx('stipple', 'Stipple', 'Print', 'Two inks, made of grainy dots.', withDetails('thr'), { thr: 1 }),
    fx('halftone', 'Halftone', 'Print', 'Printed dots, lines, diamonds or squares.', withDetails('ht'), { ht: 1 }),
    fx('dither', 'Dither', 'Print', 'An old computer doing its best.', withDetails('dith'), { dith: 1 }),
    fx('lines', 'Scanlines', 'Screen', 'Raster lines, or cuts right through the shape.', withDetails('scan'), { scan: 0.6 }),
    fx('mask', 'Phosphor Grid', 'Screen', 'The dots of a monitor.', withDetails('mask'), { mask: 0.7 }),
    fx('tube', 'Tube Color', 'Screen', 'A one-color monitor: green, amber, white or yours.', ['mono', 'monoColor'], { mono: 1 }),
    fx('alpha', 'Transparency', 'Shape', 'Clears the light or dark parts for the export.', of('alpha'), { knock: 1 }),
  ];
  const BY_ID = Object.fromEntries(LIST.map((f) => [f.id, f]));
  const OWNER = {}; // control -> the effect it's part of
  LIST.forEach((f) => {
    f.keys.forEach((k) => { OWNER[k] = f.id; });
    // the controls that do nothing at their neutral value: the effect is in use when one has moved
    f.gates = f.keys.filter((k) => BY_KEY[k].n !== undefined);
  });
  BY_ID.stock.gates = ['stock'];

  const CATS = ['Light & Color', 'Film', 'Lens', 'Digicam', 'Print', 'Screen', 'Shape', 'Glitch'];
  const GLITCHES = [['Slices', 'Strips slide sideways.'], ['Blocks', 'Squares land in the wrong place.'], ['Line Hold', 'One line stretches over the ones below.'],
    ['Mosaic', 'Patches turn to big pixels.'], ['Pixel Sort', 'Pixels line up by brightness.'], ['Sparkle Dashes', 'Short bright dashes.'], ['Streaks', 'Long smears of color.'],
    ['RGB Tear', 'The colors tear apart.'], ['Erase', 'Patches go missing.'], ['Negative', 'Patches flip to a negative.']];
  const BROWSER = [
    ...LIST.filter((f) => f.cat !== 'Glitch').map((f) => ({ id: f.id, name: f.name, cat: f.cat, hint: f.hint })),
    ...GLITCHES.map(([name, hint], type) => ({ id: 'glitch:' + type, name, cat: 'Glitch', hint, type })),
  ];
  // what a row's preview draws
  BROWSER.forEach((e) => {
    if (e.type !== undefined) { e.p = { g1Amt: 1, g1Type: e.type }; return; }
    const f = BY_ID[e.id];
    e.p = f.show || f.kick;
  });

  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const inUse = (f, p) => f.gates.some((k) => !near(p[k], BY_KEY[k].n));
  // on and off, effect by effect. Looks saved before the chain switched whole modules instead.
  function enabledOf(raw) {
    const out = { fx: true };
    LIST.forEach((f) => {
      if (raw && raw.fx) out[f.id] = raw[f.id] !== false;
      else {
        const g = GROUPS.find((x) => x.controls.some((c) => c.k === f.keys[0]));
        out[f.id] = !(raw && raw[g.id] === false);
      }
    });
    return out;
  }

  window.KodecFx = { LIST, BY_ID, OWNER, CATS, BROWSER, GLITCHES: GLITCHES.map((g) => g[0]), inUse, enabledOf };
})();
