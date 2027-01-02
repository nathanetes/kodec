// Looks Nathan made public, shown to everyone under "Nathan's presets", and the Make public and Take back
// buttons, which only answer to him. The list lives on nathanetes.com. The same file is in Atlas and Kodec.
//
// Everyone: the list is read once when the page opens, without cookies, and cleaned like an imported file.
// The last good one is kept in this browser, so the tool works the same when the list can't be reached.
//
// Nathan: opening the tool's address with #nathan at the end shows the sign-in on that browser from then
// on. That only saves everyone else from seeing it. What keeps others out is the server: it refuses every
// change that doesn't come with his dashboard login. No key or password is in here.
window.PublicLooks = function ({ tool, app, store, toast, el, clean, isTaken, changed, open }) {
  const HOST = 'https://www.nathanetes.com', LIST = HOST + '/api/looks/' + tool, ADMIN = HOST + '/api/admin/looks/' + tool;
  const KEPT = tool + '.public', FLAG = tool + '.owner';
  const WAIT = 10000, LIST_MAX = 2e6;
  const web = location.protocol === 'https:'; // the Mac app shows the looks, and has no sign-in of its own

  if (web && location.hash === '#nathan') {
    store(FLAG, true);
    history.replaceState(null, '', location.pathname + location.search);
  }
  const owner = web && store(FLAG) === true;
  let looks = [], signedIn = false, checking = owner, busy = false;

  // ------------------------------------------------------------ the list
  function take(raw) {
    const names = new Set(), ids = new Set();
    return (Array.isArray(raw) ? raw : []).slice(0, 200).map((x) => {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.look || typeof x.look !== 'object') return null;
      const look = clean({ ...x.look, name: x.name });
      if (!look || ids.has(x.id) || names.has(look.name.toLowerCase())) return null;
      ids.add(x.id); names.add(look.name.toLowerCase());
      return { ...look, pub: x.id };
    }).filter(Boolean);
  }
  function got(raw) {
    if (JSON.stringify(raw) === JSON.stringify(store(KEPT))) return;
    looks = take(raw);
    store(KEPT, raw);
    changed();
  }
  async function ask(url, opts) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), WAIT);
    try {
      const res = await fetch(url, { ...opts, signal: stop.signal });
      const text = await res.text();
      if (text.length > LIST_MAX) throw new Error('too big');
      return { ok: res.ok, status: res.status, data: JSON.parse(text) };
    } finally { clearTimeout(timer); }
  }
  async function refresh() {
    const r = await ask(LIST, { credentials: 'omit' });
    if (!r.ok || !r.data || !Array.isArray(r.data.looks)) throw new Error('no list');
    return r.data.looks;
  }

  // ------------------------------------------------------------ Nathan's side
  // Signed out, Cloudflare answers with a login page instead, which a script may not read: that lands in catch.
  async function admin(body) {
    let r;
    try {
      // plain text, or the browser asks for permission first and the login turns that question away
      r = await ask(ADMIN, { credentials: 'include', redirect: 'error', cache: 'no-store', ...(body ? { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) } : {}) });
    } catch (e) {
      const list = await refresh().catch(() => null);
      if (!list) throw new Error('down');
      signedIn = false;
      got(list);
      throw new Error('login');
    }
    if (r.status === 401) { signedIn = false; refresh().then(got).catch(() => {}); throw new Error('login'); }
    if (!r.ok || !r.data || !Array.isArray(r.data.looks)) throw new Error((r.data && typeof r.data.message === 'string' && r.data.message.slice(0, 200)) || 'down');
    signedIn = true;
    got(r.data.looks);
    return r.data.done;
  }
  const words = (e) => (e.message === 'login' ? 'Your sign-in ran out. Sign in again, then press the button once more.'
    : e.message === 'down' ? 'Nothing changed: nathanetes.com didn\'t answer. Try again in a minute.' : e.message);

  let last = 0;
  async function check() {
    if (!owner || signedIn || busy || Date.now() - last < 2000) return;
    last = Date.now();
    checking = true;
    paintBar();
    await admin().catch(() => {});
    checking = false;
    paintBar();
    paintDialog();
  }
  const signIn = () => { last = 0; window.open(HOST + '/admin/', '_blank', 'noopener'); };

  async function takeBack(look) {
    if (busy) return;
    busy = true;
    paintBar();
    try {
      await admin({ do: 'takeback', id: look.pub });
      toast('"' + look.name + '" is taken back', { label: 'Undo', run: async () => {
        try { await admin({ do: 'putback', id: look.pub }); toast('"' + look.name + '" is public again'); } catch (e) { toast(words(e)); }
      } });
    } catch (e) { toast(words(e)); }
    busy = false;
    paintBar();
  }

  // ------------------------------------------------------------ the name it gets
  let dlg = null, field, note, go, login, chosen;
  function button(cls, text, run) {
    const b = el('button', 'btn btn-sm ' + cls, text);
    b.type = 'button';
    b.onclick = run;
    return b;
  }
  function build() {
    dlg = el('dialog', 'sheet public-sheet');
    dlg.setAttribute('aria-labelledby', 'publicTitle');
    const head = el('div', 'sheet-head'), form = el('form', 'sheet-body'), row = el('div', 'rec-row');
    const title = el('h2', '', 'Make it public');
    title.id = 'publicTitle';
    head.append(title);
    const line = el('div', 'save-look');
    field = el('input', 'public-name');
    field.type = 'text';
    field.maxLength = 40;
    field.placeholder = 'Public name';
    field.autocomplete = 'off';
    field.setAttribute('aria-label', 'Public name');
    field.oninput = () => say('');
    note = el('p', 'fineprint public-note');
    note.setAttribute('role', 'alert');
    login = button('btn-secondary', 'Sign in', signIn);
    go = button('btn-primary', 'Make public');
    go.type = 'submit';
    row.append(button('btn-secondary', 'Cancel', () => dlg.close()), login, go);
    line.append(field);
    form.append(el('p', 'fineprint public-about'), line, note, row);
    form.onsubmit = (e) => { e.preventDefault(); publish(); };
    dlg.append(head, form);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('keydown', (e) => e.stopPropagation()); // typing isn't a shortcut
    document.body.append(dlg);
  }
  const say = (text) => { note.textContent = text; note.hidden = !text; };
  function paintDialog() {
    if (!dlg) return;
    go.disabled = busy;
    login.hidden = signedIn;
    if (signedIn && /^Your sign-in/.test(note.textContent)) say('You\'re signed in. Press Make public.');
  }
  function askName(look) {
    if (!dlg) build();
    chosen = look;
    dlg.querySelector('.public-about').textContent = 'Everyone sees this name. Your own "' + look.name + '" stays in Mine as it is.';
    field.value = '';
    say('');
    paintDialog();
    dlg.showModal();
    field.focus();
  }
  async function publish() {
    const name = field.value.trim().replace(/\s+/g, ' ');
    if (busy) return;
    if (!name) { say('Type a public name first.'); field.focus(); return; }
    if (isTaken(name) || looks.some((l) => l.name.toLowerCase() === name.toLowerCase())) { say('"' + name + '" is already a look in ' + app + '. Pick another name.'); field.focus(); return; }
    const { name: own, pub, ...look } = clean(chosen);
    busy = true;
    paintDialog();
    try {
      const done = await admin({ do: 'add', name, look });
      dlg.close();
      toast('"' + done.name + '" is public', { label: 'Show', run: open });
    } catch (e) { say(words(e)); }
    busy = false;
    paintDialog();
    paintBar();
  }

  // ------------------------------------------------------------ the bar under the looks
  let bar = null, where = {};
  // at: 'mine', 'public' or '', look: the one that's picked there
  function paintBar(at) {
    if (!owner) return;
    if (at) where = at;
    if (!where.host) return;
    if (!bar) { bar = el('div', 'look-tools public-bar'); where.host.after(bar); }
    bar.hidden = !where.at;
    if (!where.at) return;
    const { look } = where;
    const parts = [];
    const line = (t) => parts.push(el('p', 'fineprint', t));
    if (!signedIn) {
      if (checking) line('Checking your sign-in.');
      else {
        parts.push(button('btn-secondary', 'Sign in', signIn));
        line(where.at === 'mine' ? 'Sign in to your site admin to make a look public. Then come back to this tab.' : 'Sign in to your site admin to take a look back. Then come back to this tab.');
      }
    } else if (where.at === 'mine') {
      if (look) parts.push(button('btn-primary', 'Make public', () => askName(look)));
      line(look ? 'Puts a copy of "' + look.name + '" in Nathan\'s presets, for everyone.' : 'Pick one of your looks above to make it public.');
    } else {
      if (look && look.pub) parts.push(button('btn-secondary', 'Take back', () => takeBack(look)));
      line(!look ? 'Pick a look you made public to take it back.' : look.pub ? '"' + look.name + '" goes away for everyone. Yours in Mine stays.' : '"' + look.name + '" is built into ' + app + ', so it can\'t be taken back here.');
    }
    parts.forEach((p) => { if (p.tagName === 'BUTTON') { p.classList.replace('btn-sm', 'btn-xs'); p.disabled = busy; } });
    bar.replaceChildren(...parts);
  }

  // ------------------------------------------------------------ start
  looks = take(store(KEPT));
  if (owner) {
    addEventListener('focus', check);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }
  return {
    list: () => looks,
    paint: paintBar,
    // once the tool is ready to draw them. A list that can't be reached changes nothing.
    start() {
      if (owner) check(); // this answers with the list too
      else refresh().then(got).catch(() => {});
    },
  };
};
