// Kodec settings: appearance, layout and which modules show, all kept in this browser. The
// values live in K.ui, and kodecAppearance (in index.html) applies them to the page.
(function () {
  const K = window.Kodec;
  if (!K || !K.engine) return;
  const $ = (id) => document.getElementById(id);
  const { ui, el, icon, toast } = K;
  const { clamp } = K;

  const DEFAULT_LAYOUT = { rackSide: 'right', rackW: 356, browserW: 316, textSize: 1 };

  K.applyLayout = () => {
    window.kodecAppearance(ui);
    K.saveUi();
    K.fitView();
    K.emit('theme');
    K.emit('layout');
  };

  // ------------------------------------------------------------ the two quick buttons
  const looksDark = () => (ui.theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : ui.theme !== 'light');
  $('themeBtn').onclick = () => { ui.theme = looksDark() ? 'light' : 'darkroom'; K.applyLayout(); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (ui.theme === 'system') K.emit('theme'); });

  const tools = $('toolsPop'), toolsBtn = $('toolsBtn');
  toolsBtn.onclick = () => {
    const open = tools.hidden;
    K.closePops();
    if (!open) return;
    tools.hidden = false;
    toolsBtn.setAttribute('aria-expanded', 'true');
    K.placePop(tools, toolsBtn, 'below');
  };

  // ------------------------------------------------------------ dragging the panels apart
  function resizer(id, onMove) {
    const bar = $(id);
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      bar.onpointermove = onMove;
      bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; K.saveUi(); };
    });
  }
  resizer('rackResize', (e) => {
    const box = $('work').getBoundingClientRect();
    const w = ui.rackSide === 'left' ? e.clientX - box.left - 10 : box.right - e.clientX - 10;
    ui.rackW = Math.round(clamp(w, 300, Math.min(640, box.width - 640)));
    document.documentElement.style.setProperty('--rack-w', ui.rackW + 'px');
  });

  resizer('browserResize', (e) => {
    const box = $('work').getBoundingClientRect();
    const w = ui.rackSide === 'left' ? box.right - e.clientX - 10 : e.clientX - box.left - 10;
    ui.browserW = Math.round(clamp(w, 280, Math.min(460, box.width - 640)));
    document.documentElement.style.setProperty('--browser-w', ui.browserW + 'px');
  });

  // ------------------------------------------------------------ the sheet
  const dlg = $('settings'), body = $('settingsBody');
  const group = (title, ...children) => {
    const g = el('section', 'set-group');
    g.append(el('h3', '', title), ...children);
    return g;
  };
  const row = (label, control) => {
    const r = el('div', 'set-row');
    r.append(el('span', '', label), control);
    return r;
  };
  const seg = (items, value, onChange) => {
    const host = el('div');
    K.segmented(host, items, value, onChange);
    const s = host.firstChild;
    s.style.flex = '0 1 280px';
    s.style.width = '280px';
    s.style.maxWidth = '100%';
    return s;
  };

  function shortcuts() {
    const list = el('div', 'keys-list');
    [['⌘Z / ⇧⌘Z', 'Undo and redo'], ['\\ (hold)', 'See the original'], ['C', 'Compare with a split'], ['Z', 'View at 100%'], ['B', 'Dark or light backdrop'],
      ['Double-click', 'Put a slider or pad back'], ['← → ↑ ↓', 'Nudge a pad you clicked']].forEach(([key, what]) => {
      list.append(el('kbd', '', key), el('span', '', what));
    });
    return list;
  }

  function render() {
    const reset = el('button', 'btn btn-secondary btn-xs', 'Reset Layout');
    reset.type = 'button';
    reset.onclick = () => {
      Object.assign(ui, DEFAULT_LAYOUT);
      K.applyLayout();
      render();
      toast('Layout reset.');
    };
    const importBtn = el('button', 'btn btn-secondary btn-xs', 'Import Looks');
    importBtn.type = 'button';
    importBtn.onclick = K.looksIO.importFile;
    const exportBtn = el('button', 'btn btn-secondary btn-xs', 'Export All Looks');
    exportBtn.type = 'button';
    exportBtn.onclick = K.looksIO.exportAll;
    const dataRow = el('div', 'rec-row');
    dataRow.append(exportBtn, importBtn);
    body.replaceChildren(
      group('Appearance',
        row('Text size', seg([[0.92, 'Small'], [1, 'Medium'], [1.12, 'Large']], ui.textSize, (v) => { ui.textSize = v; K.applyLayout(); }))),
      group('Layout',
        row('Effect chain', seg([['left', 'Left'], ['right', 'Right']], ui.rackSide, (v) => { ui.rackSide = v; K.applyLayout(); })),
        el('p', 'fineprint', 'Drag the gaps between panels to resize them.')),
      group('Your looks', el('p', 'fineprint', 'Looks are kept in this browser, at this address. A file keeps them safe anywhere.'), dataRow),
      group('Keyboard', shortcuts()),
      group('Your computer', ...systemInfo()),
      reset,
    );
  }

  // what Kodec asks of the machine, and what this one reports about itself
  function systemInfo() {
    const gl = K.engine.gl;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    let gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    // ANGLE reports "Vendor, [ANGLE Metal Renderer: ]Name (0x…) Direct3D11 …, Version"; keep the name
    const parts = gpu.replace(/^ANGLE \((.*)\)$/, '$1').split(', ');
    if (parts.length >= 3) gpu = parts.slice(1, -1).join(', ');
    gpu = gpu.replace(/^ANGLE \w+ Renderer: /, '').replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/\s+(Direct3D|OpenGL|Vulkan).*$/i, '').slice(0, 90);
    if (/^(WebKit WebGL|Mozilla)$/.test(gpu)) gpu = ''; // the browser keeps the real name private
    const facts = [
      gpu && ['Graphics', gpu],
      navigator.hardwareConcurrency && ['Processor', navigator.hardwareConcurrency + ' threads'],
      navigator.deviceMemory && ['Memory', 'at least ' + navigator.deviceMemory + ' GB'],
      ['Largest picture', K.sizeCap() + ' px'],
    ].filter(Boolean);
    return [
      el('p', 'fineprint', 'Minimum: WebGL2 graphics (integrated from about 2017 on, or any Apple Silicon Mac), 4 cores and 8 GB of memory. 6000 px exports run best with a faster GPU and 16 GB.'),
      ...facts.map(([label, value]) => row(label, el('span', 'fineprint', value))),
      el('p', 'fineprint', 'Kodec rests the GPU whenever nothing is changing, and draws the preview at screen size. Saving renders once at full size.'),
    ];
  }

  $('settingsBtn').onclick =() => { K.closePops(); render(); dlg.showModal(); };
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
})();
