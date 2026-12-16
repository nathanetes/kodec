// Kodec saving: a PNG that keeps its transparency, or a JPEG for sharing. Either renders the
// picture once at full size, without the compare split, then puts the preview back.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const $ = (id) => document.getElementById(id);
  const canvas = $('out');
  const { src, state, toast, el, store } = K;

  // Inside the Claude viewer, saving goes through the downloads capability;
  // opened as a plain file, a normal download link works.
  const dlReady = window.claude && typeof window.claude.use === 'function'
    ? window.claude.use('downloads').catch(() => null)
    : Promise.resolve(null);

  const SAVE_ERRORS = {
    declined: 'Save cancelled.',
    too_large: 'That file is too large to save here. Try a smaller size.',
    rejected_extension: 'This file type cannot be saved here.',
    rate_limited: 'A save is already waiting for your answer.',
  };

  K.saveFile = saveFile;
  async function saveFile(blob, filename) {
    const dl = await dlReady;
    if (dl) {
      try {
        await dl.save({ filename, data: blob });
        toast('Saved ' + filename);
        return true;
      } catch (err) {
        toast(SAVE_ERRORS[err && err.code] || 'Saving is not available in this view.');
        return false;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
    toast('Saved ' + filename);
    return true;
  }

  // one clean full-size frame, copied synchronously, then the fitted preview again
  function capture(type, quality) {
    return new Promise((resolve) => {
      K.engine.setView(null);
      K.renderNow({ uSplit: -1 });
      let from = canvas;
      if (type === 'image/jpeg') {
        // JPEG has no transparency: lay the picture over the background colour, or white
        const flat = document.createElement('canvas');
        flat.width = canvas.width; flat.height = canvas.height;
        const g = flat.getContext('2d');
        g.fillStyle = state.params.bg > 0.5 ? '#' + Math.round(state.params.bgColor).toString(16).padStart(6, '0') : '#ffffff';
        g.fillRect(0, 0, flat.width, flat.height);
        g.drawImage(canvas, 0, 0);
        from = flat;
      }
      from.toBlob(resolve, type, quality);
      K.fitView();
      K.redraw();
    });
  }

  const look = () => (state.look && state.look !== 'Original' ? '-' + state.look.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') : '');
  async function save(fmt) {
    if (!src.el) return;
    const jpg = fmt === 'jpeg';
    const q = jpg ? +$('jpgQ').value / 100 : undefined;
    const blob = await capture(jpg ? 'image/jpeg' : 'image/png', q);
    if (!blob) { toast('The picture could not be captured.'); return; }
    K.closePops();
    saveFile(blob, src.name + look() + '-kodec.' + (jpg ? 'jpg' : 'png'));
  }

  // ------------------------------------------------------------ the export menu
  const pop = $('exportPop'), btn = $('exportBtn');
  const q = $('jpgQ');
  q.value = store('kodec.jpgQ') || 92;
  const paintQ = () => { $('jpgQv').textContent = q.value; q.style.setProperty('--pct', ((q.value - 60) / 40) * 100 + '%'); };
  q.oninput = () => { store('kodec.jpgQ', +q.value); paintQ(); };
  paintQ();
  function paintMenu() {
    const E = K.engine;
    $('exportSize').textContent = E.expW + ' × ' + E.expH + ' px';
    const clear = !(state.params.bg > 0.5) && src.kind === 'text';
    $('pngNote').textContent = clear ? 'Lossless, with the transparent background' : 'Lossless, full quality';
  }
  btn.onclick = () => {
    const open = pop.hidden;
    K.closePops();
    if (!open) return;
    paintMenu();
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    K.placePop(pop, btn, 'below');
  };
  $('savePng').onclick = () => save('png');
  $('saveJpg').onclick = () => save('jpeg');
  $('sizeLink').onclick = () => { K.closePops(); K.showPane('source'); $('outSize').focus(); };
  // ⌘S saves the PNG, ⇧⌘S the JPEG
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(e.shiftKey ? 'jpeg' : 'png'); }
  });

  K.history.reset();
})();
