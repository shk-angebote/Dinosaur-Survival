// Oberfläche der Verwaltung. Alle Texte aus dem Spiel (z. B. Stammesnamen) kommen nur als Text ins Bild, nie als HTML.
const app = document.getElementById('app');
const REFRESH_MS = 30_000;
let user = null;
let skipCode = false; // lokaler Teststart ohne Handy-Code
let timer = 0;

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
function fire() {
  const box = document.createElement('div');
  box.innerHTML = '<svg class="fire" viewBox="0 0 46 52" aria-hidden="true"><path class="log" d="M7 48 39 39M39 48 7 39"/><g class="flame"><path class="outer" d="M23 2c2 9 14 15 14 27a14 14 0 0 1-28 0c0-6 4-9 6-14 2 2 3 4 4 6 3-5 5-11 4-19Z"/><path class="inner" d="M23 21c1 5 7 8 7 14a7 7 0 0 1-14 0c0-5 5-8 7-14Z"/></g></svg>';
  return box.firstChild;
}

class Expired extends Error {}
async function call(path, body, auto = false) {
  let r;
  try {
    r = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers: auto ? { 'x-auto': '1' } : {} });
  } catch {
    throw new Error('Die Verwaltung antwortet nicht. Läuft sie noch?');
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && user) throw new Expired('Deine Anmeldung ist abgelaufen.');
  if (!r.ok) throw new Error(data.error || 'Da ging etwas schief.');
  return data;
}

// ---------- Zeiten ----------
const clock = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const when = (ms) => clock.format(ms);
const count = (n, one, many) => `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`;
function span(ms) {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 1) return 'weniger als 1 Min.';
  if (min < 60) return `${min} Min.`;
  const hours = Math.floor(min / 60);
  if (hours < 48) return `${hours} Std.${min % 60 ? ` ${min % 60} Min.` : ''}`;
  return count(Math.floor(hours / 24), 'Tag', 'Tagen');
}

// ---------- Anmeldung ----------
function gate(title, intro, ...rest) {
  clearTimeout(timer);
  app.replaceChildren(h('main', { class: 'gate' }, fire(), h('h1', {}, title), intro ? h('p', { class: 'sub' }, intro) : '', ...rest.filter(Boolean)));
  app.querySelector('input')?.focus();
}
const field = (label, name, attrs = {}, hint) => h('label', {}, label, h('input', { name, required: true, ...attrs }), hint && h('span', {}, hint));
const codeField = () => !skipCode && field('Code aus der Handy-App', 'code', { inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6 }, '6 Ziffern, alle 30 Sekunden neu');
function form(button, fields, submit) {
  const note = h('p', { class: 'bad', role: 'alert' });
  const go = h('button', { class: 'go' }, button);
  return h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      note.textContent = '';
      go.disabled = true;
      try { await submit(Object.fromEntries(new FormData(e.target)), e.target); } catch (err) { note.textContent = err.message; }
      go.disabled = false;
    },
  }, fields, note, go);
}
function showLogin(message) {
  user = null;
  gate('Ashvale Verwaltung', message ?? 'Melde dich mit deinem Verwaltungs-Konto an.', form('Anmelden', [
    field('Name', 'name', { autocomplete: 'username' }),
    field('Passwort', 'password', { type: 'password', autocomplete: 'current-password' }),
    codeField(),
  ], async (v, el) => {
    if (el.elements.code) el.elements.code.value = '';
    user = (await call('login', v)).name;
    route();
  }));
}
function showSetup() {
  gate('Verwaltung einrichten', 'Es gibt noch kein Konto. Gib den Einrichtungscode ein. Er steht im Fenster, in dem die Verwaltung läuft.', form('Weiter', [
    field('Einrichtungscode', 'setupCode', { autocomplete: 'off' }),
  ], async ({ setupCode }) => showSetupAccount(setupCode, (await call('setup/start', { setupCode })).secret)));
}
function showSetupAccount(setupCode, secret) {
  const uri = `otpauth://totp/Ashvale%20Verwaltung?secret=${secret}&issuer=Ashvale`;
  gate('Dein Konto', skipCode ? 'Teststart ohne Handy-Code. Dieses Konto gilt nur für den lokalen Test.' : null,
    !skipCode && h('ol', { class: 'steps' },
      h('li', {}, 'Öffne am Handy eine Code-App, zum Beispiel Google Authenticator.'),
      h('li', {}, 'Wähle dort „Einrichtungsschlüssel eingeben“, nenne den Eintrag „Ashvale“ und tippe diesen Schlüssel ab:', h('code', { class: 'secret' }, secret.match(/.{1,4}/g).join(' ')), h('a', { href: uri }, 'Am Handy: direkt in der App öffnen')),
      h('li', {}, 'Lege hier Name und Passwort fest und gib den Code aus der App ein.')),
    form('Konto anlegen', [
      field('Name', 'name', { autocomplete: 'username', minlength: 2, maxlength: 24 }),
      field('Passwort', 'password', { type: 'password', autocomplete: 'new-password', minlength: 12 }, 'Mindestens 12 Zeichen. Nimm eines, das du nirgends sonst benutzt.'),
      field('Passwort wiederholen', 'again', { type: 'password', autocomplete: 'new-password' }),
      codeField(),
    ], async ({ again, ...v }) => {
      if (again !== v.password) throw new Error('Die beiden Passwörter sind verschieden.');
      user = (await call('setup', { ...v, setupCode })).name;
      route();
    }));
}

// ---------- Seiten ----------
function headline(worlds) {
  const down = worlds.filter((w) => !w.ok).map((w) => w.name);
  if (down.length) return down.length === 1 ? `${down[0]} antwortet nicht.` : `${down.join(' und ')} antworten nicht.`;
  const online = worlds.reduce((n, w) => n + w.overview.online, 0);
  const lead = worlds.length === 1 ? 'Die Welt läuft.' : worlds.length === 2 ? 'Beide Welten laufen.' : `Alle ${worlds.length} Welten laufen.`;
  return `${lead} ${online === 0 ? 'Gerade ist niemand online.' : online === 1 ? 'Gerade ist ein Gerät verbunden.' : `Gerade sind ${online} Geräte verbunden.`}`;
}
function worldCard(w) {
  if (!w.ok) {
    return h('section', { class: 'world out' }, h('header', {}, fire(), h('div', {}, h('h2', {}, w.name), h('p', { class: 'bad' }, 'Antwortet nicht'))),
      h('p', { class: 'sub' }, 'Die Welt ist aus, startet gerade oder ihr Zugang für die Verwaltung ist nicht eingestellt.'));
  }
  const o = w.overview;
  const age = o.backup.lastAt == null ? null : o.serverTimeMs - o.backup.lastAt;
  const facts = [
    ['Verbundene Geräte', o.online],
    ['Spieler in den letzten 24 Stunden', o.activeDay],
    ['Spieler in den letzten 7 Tagen', o.activeWeek],
    ['Siedlungen', o.villages],
    ['Allianzen', o.alliances],
    ['Offene Gebiete', `${o.phase} von 3`],
    ['Letzte Sicherung', age == null ? 'noch keine' : `vor ${span(age)}`, age == null || age > 86_400_000 ? 'bad' : ''],
    ['Abstürze in 24 Stunden', o.crashesDay, o.crashesDay ? 'bad' : ''],
    ['Verbindungsabbrüche in 24 Stunden', o.lostDay],
    ['Weltstart', new Date(o.startedAt).toLocaleDateString('de-DE')],
    ['Version', o.version],
    ['Arbeitsspeicher', `${o.memoryMb.toLocaleString('de-DE')} MB`],
  ];
  return h('section', { class: 'world' },
    h('header', {}, fire(), h('div', {}, h('h2', {}, o.world.name), h('p', { class: 'good' }, `Läuft seit ${span(o.upMs)}`))),
    h('dl', { class: 'facts' }, facts.flatMap(([k, v, c]) => [h('dt', {}, k), h('dd', { class: c }, String(v))])),
    h('h3', {}, 'Nächste Events'),
    o.events.length
      ? h('ul', { class: 'events' }, o.events.map((e) => h('li', {}, h('span', {}, e.title), h('time', { class: e.live ? 'good' : 'quiet' }, e.at == null ? '' : e.live ? `endet in ${span(e.at - o.serverTimeMs)}` : when(e.at)))))
      : h('p', { class: 'quiet' }, 'Zurzeit ist nichts geplant.'));
}
async function overviewPage(auto) {
  const { worlds } = await call('overview', null, auto);
  return [h('h1', {}, headline(worlds)), h('p', { class: 'sub' }, `Stand ${new Date().toLocaleTimeString('de-DE')}. Aktualisiert sich alle 30 Sekunden.`), h('div', { class: 'worlds' }, worlds.map(worldCard))];
}
async function reportsPage(auto) {
  const { worlds } = await call('overview', null, auto);
  const all = worlds.filter((w) => w.ok).flatMap((w) => w.overview.reports.map((r) => ({ ...r, world: w.overview.world.name }))).sort((a, b) => b.atMs - a.atMs);
  const down = worlds.filter((w) => !w.ok).map((w) => w.name);
  return [
    h('h1', {}, 'Meldungen der Geräte'),
    h('p', { class: 'sub' }, 'Das Spiel meldet sich hier, wenn es auf einem Gerät abgestürzt ist oder länger keine Verbindung hatte.'),
    down.length > 0 && h('p', { class: 'notice' }, `Es fehlen die Meldungen von: ${down.join(', ')}.`),
    all.length === 0
      ? h('p', { class: 'sub' }, 'Bisher keine Meldungen.')
      : h('ul', { class: 'list' }, all.map((r) => h('li', {},
        h('div', { class: 'line' }, h('strong', { class: r.kind === 'crash' ? 'bad' : '' }, r.kind === 'crash' ? 'Absturz' : `Verbindung weg${r.durationMs ? ` für ${r.durationMs < 60_000 ? `${Math.round(r.durationMs / 1000)} Sek.` : span(r.durationMs)}` : ''}`), h('time', { class: 'quiet' }, when(r.atMs))),
        h('p', {}, `${r.player} auf ${r.world}, ${r.device}`),
        r.note && h('p', { class: 'quiet' }, r.note),
        r.trail.length > 0 && h('details', {}, h('summary', {}, 'Was vorher geschah'), h('ul', { class: 'trail' }, r.trail.map((t) => h('li', {}, t)))),
      ))),
  ];
}
async function logPage(auto) {
  const { entries } = await call('log', null, auto);
  return [
    h('h1', {}, 'Protokoll'),
    h('p', { class: 'sub' }, 'Die letzten 100 Anmeldungen und Aktionen in dieser Verwaltung.'),
    h('ul', { class: 'list' }, entries.map((e) => h('li', {},
      h('div', { class: 'line' }, h('strong', { class: e.action.includes('fehlgeschlagen') ? 'bad' : '' }, e.action), h('time', { class: 'quiet' }, when(e.at))),
      h('p', { class: 'quiet' }, `${e.who ? `${e.who}, ` : ''}Adresse ${e.ip}`)))),
  ];
}
const PAGES = { uebersicht: ['Übersicht', overviewPage], meldungen: ['Meldungen', reportsPage], protokoll: ['Protokoll', logPage] };

const current = () => (PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'uebersicht');
function shell(id) {
  app.replaceChildren(
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('img', { src: 'favicon.svg', alt: '' }), 'Ashvale Verwaltung'),
      h('nav', { class: 'tabs' }, Object.entries(PAGES).map(([key, [title]]) => h('a', { href: `#${key}`, 'aria-current': key === id ? 'page' : null }, title))),
      h('button', { class: 'plain', onclick: async () => { try { await call('logout', {}); } catch { /* war schon abgemeldet */ } showLogin('Du bist abgemeldet.'); } }, 'Abmelden')),
    h('main', {}, h('p', { class: 'quiet' }, 'Lädt …')));
}
async function load(id, auto) {
  clearTimeout(timer);
  const main = app.querySelector('main');
  try {
    // Aufgeklappte Meldungen nicht unter der Hand zuklappen
    if (!auto || (!document.hidden && !main.querySelector('details[open]'))) {
      const nodes = await PAGES[id][1](auto);
      if (!main.isConnected) return;
      main.replaceChildren(...nodes.filter(Boolean));
    }
  } catch (err) {
    if (!main.isConnected) return;
    if (err instanceof Expired) return showLogin(err.message);
    main.querySelector('.notice.load')?.remove();
    main.prepend(h('p', { class: 'notice load', role: 'alert' }, err.message));
  }
  clearTimeout(timer);
  timer = setTimeout(() => load(id, true), REFRESH_MS);
}
function route() {
  if (!user) return;
  shell(current());
  load(current(), false);
}
addEventListener('hashchange', route);

try {
  const state = await call('state');
  user = state.name;
  skipCode = state.skipCode;
  if (state.setup) showSetup();
  else if (user) route();
  else showLogin();
} catch (err) {
  gate('Ashvale Verwaltung', err.message);
}
