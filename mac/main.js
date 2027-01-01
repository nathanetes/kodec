// Kodec for the Mac. The window shows the very same files as the website, read from inside the app
// instead of from the internet.
const { app, BrowserWindow, Menu, protocol, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// A fixed address of its own, so saved looks and settings are always found again. Never change it.
const HOME = 'kodec://app';
// site/ is where make.mjs puts the website's files; running from the repository uses them in place
const SITE = fs.existsSync(path.join(__dirname, 'site')) ? path.join(__dirname, 'site') : path.join(__dirname, '..');
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2',
};

protocol.registerSchemesAsPrivileged([{ scheme: 'kodec', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

async function serve(request) {
  const at = decodeURIComponent(new URL(request.url).pathname);
  const file = path.join(SITE, at === '/' ? 'index.html' : at);
  if (!file.startsWith(SITE + path.sep)) return new Response('', { status: 404 });
  let body;
  try { body = await fs.promises.readFile(file); } catch (e) { return new Response('', { status: 404 }); }
  return new Response(body, { headers: { 'content-type': TYPES[path.extname(file).slice(1)] || 'application/octet-stream' } });
}

// the window comes back where it was left
const PLACE = path.join(app.getPath('userData'), 'window.json');
function lastPlace() {
  try {
    const { x, y, width, height } = JSON.parse(fs.readFileSync(PLACE, 'utf8'));
    if ([x, y, width, height].every(Number.isFinite)) return { x, y, width, height };
  } catch (e) { /* first time */ }
  return { width: 1440, height: 900 };
}

function openWindow() {
  const win = new BrowserWindow({
    ...lastPlace(), minWidth: 900, minHeight: 600, title: 'Kodec', backgroundColor: '#0c0b0a',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.on('close', () => {
    try { fs.writeFileSync(PLACE, JSON.stringify(win.getNormalBounds())); } catch (e) { /* not worth stopping for */ }
  });
  // links to other sites open in the browser; the window itself never leaves Kodec
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => { if (!e.url.startsWith(HOME + '/')) e.preventDefault(); });
  win.loadURL(HOME + '/');
}

// Undo and Redo are missing here on purpose: Kodec has its own, on the same keys.
const MENU = [
  { role: 'appMenu' },
  { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
  { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }] },
  { role: 'windowMenu' },
];

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(MENU));
  protocol.handle('kodec', serve);
  // full screen is the only permission Kodec uses
  const allowed = (what) => what === 'fullscreen' || what === 'persistent-storage';
  session.defaultSession.setPermissionRequestHandler((_, what, answer) => answer(allowed(what)));
  session.defaultSession.setPermissionCheckHandler((_, what) => allowed(what));
  openWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
