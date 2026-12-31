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
        h('div', { class: 'line' }, h('strong', { class: r.kind === 'crash' ? 'bad' : '' }, r.kind === 'crash' ? 'Absturz' : `${r.kind === 'gpu' ? 'Schwarzes Bild' : 'Verbindung weg'}${r.durationMs ? ` für ${r.durationMs < 60_000 ? `${Math.round(r.durationMs / 1000)} Sek.` : span(r.durationMs)}` : ''}`), h('time', { class: 'quiet' }, when(r.atMs))),
        h('p', {}, `${r.player} auf ${r.world}, ${r.device}`),
        r.note && h('p', { class: 'quiet' }, r.kind === 'gpu' ? r.note.replace('restored', 'kam vom Gerät zurück').replace('rebuilt', 'vom Spiel neu aufgebaut').replace('failed', 'nicht zurückgeholt, Hinweis zum Neuladen gezeigt') : r.note),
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
      e.target && h('p', {}, e.target), e.note && h('p', { class: 'quiet' }, e.note), h('p', { class: 'quiet' }, `${e.who ? `${e.who}, ` : ''}Adresse ${e.ip}`)))),
  ];
}

// ---------- Spieler und Geschenke ----------
let world = 0; // gewählte Welt, bleibt beim Wechsel zwischen den Seiten
let giftFor = null; // Spieler-ID, mit der die Geschenkseite öffnet
async function worldPicker(onchange) {
  const { worlds } = await call('worlds');
  if (world >= worlds.length) world = 0;
  return h('label', {}, 'Welt', h('select', { onchange: (e) => { world = Number(e.target.value); onchange(); } },
    worlds.map((name, i) => h('option', { value: i, selected: i === world }, name))));
}
/** Auswahl für Aktionen, die auf mehreren Welten zugleich gehen. `.value` = Stelle oder 'all'. */
async function worldsSelect() {
  const { worlds } = await call('worlds');
  return h('select', {}, worlds.length > 1 && h('option', { value: 'all' }, 'Alle Welten'), worlds.map((name, i) => h('option', { value: i }, name)));
}
const worldValue = (select) => (select.value === 'all' ? 'all' : Number(select.value));
/** Ergebnis je Welt anzeigen; true = überall geklappt. */
function showResults(note, results, done) {
  const ok = results.every((r) => r.ok);
  note.className = ok ? 'good' : 'bad';
  note.textContent = results.map((r) => `${r.world}: ${r.ok ? done(r) : r.error}`).join(' ');
  return ok;
}
function confirmDialog(title, text, button, run) {
  const dialog = h('dialog', {}, h('h2', {}, title), h('p', { class: 'sub' }, text),
    form(button, [], async () => { await run(); dialog.close(); }),
    h('button', { class: 'plain', onclick: () => dialog.close() }, 'Abbrechen'));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
const players = (q) => call(`players?world=${world}&q=${encodeURIComponent(q)}`);
const until = (p) => (p.until == null ? 'ohne Ende' : `bis ${when(p.until)}`);
const nameOf = (p) => `${p.name || 'Ohne Namen'}${p.second ? ' (2. Charakter)' : ''}`;
/** Fehler einer Aktion anzeigen; abgelaufene Anmeldung führt zur Anmeldung. */
function problem(err, note) {
  if (err instanceof Expired) showLogin(err.message);
  else { note.className = 'bad'; note.textContent = err.message; }
}

const DURATIONS = [[60, '1 Stunde'], [1440, '1 Tag'], [4320, '3 Tage'], [10080, '7 Tage'], [43200, '30 Tage'], ['', 'Ohne Ende']];
const ASK = {
  ban: ['Sperren', 'Der Spieler fliegt sofort raus und kann auf dieser Welt nicht mehr spielen, mit keinem seiner Charaktere. Sein Dorf bleibt stehen.', true, 'Den Grund sieht der Spieler.'],
  mute: ['Stummschalten', 'Der Spieler kann im Welt- und Allianzchat nichts mehr schreiben, sonst aber normal spielen.', true, 'Der Grund steht nur im Protokoll.'],
  kick: ['Rauswerfen', 'Der Spieler fliegt raus und kann nach 5 Minuten wieder spielen.', false, 'Den Grund sieht der Spieler.'],
};
function askDialog(p, action, done) {
  const [title, text, timed, hint] = ASK[action];
  const dialog = h('dialog', {}, h('h2', {}, `${nameOf(p)}: ${title}`), h('p', { class: 'sub' }, text),
    form(title, [
      timed && h('label', {}, 'Dauer', h('select', { name: 'minutes' }, DURATIONS.map(([v, l]) => h('option', { value: v, selected: v === 1440 }, l)))),
      h('label', {}, 'Grund (freiwillig)', h('input', { name: 'reason', maxlength: 200 }), h('span', {}, hint)),
    ].filter(Boolean), async (v) => {
      await call('players/action', { world, uid: p.uid, action, reason: v.reason, minutes: v.minutes ? Number(v.minutes) : null });
      dialog.close();
      done();
    }),
    h('button', { class: 'plain', onclick: () => dialog.close() }, 'Abbrechen'));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
function resetDialog(p, done) {
  const key = p.playerId || p.name;
  const dialog = h('dialog', {}, h('h2', {}, `${nameOf(p)}: Dorf zurücksetzen`),
    h('p', { class: 'sub' }, 'Dorf, Rohstoffe, Truppen, Helden und Gegenstände sind dann weg, und der Spieler verlässt seine Allianz. Er behält sein Konto und seine Briefe und beginnt neu. Davor wird die Welt gesichert.'),
    form('Dorf zurücksetzen', [
      h('label', {}, `Zum Bestätigen abtippen: ${key}`, h('input', { name: 'confirm', required: true, maxlength: 80, autocomplete: 'off', spellcheck: false })),
      h('label', {}, 'Grund (freiwillig)', h('input', { name: 'reason', maxlength: 200 }), h('span', {}, 'Der Grund steht nur im Protokoll.')),
    ], async (v) => {
      await call('players/reset', { world, uid: p.uid, confirm: v.confirm, reason: v.reason });
      dialog.close();
      done();
    }),
    h('button', { class: 'plain', onclick: () => dialog.close() }, 'Abbrechen'));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
function playerRow(p, reload) {
  const note = h('p', { role: 'status' });
  const lift = (action, label) => h('button', { class: 'small', onclick: async () => {
    try { await call('players/action', { world, uid: p.uid, action }); reload(); } catch (err) { problem(err, note); }
  } }, label);
  const ask = (action, label) => h('button', { class: 'small', onclick: () => askDialog(p, action, reload) }, label);
  return h('li', {},
    h('div', { class: 'line' }, h('strong', {}, nameOf(p)), h('span', { class: p.online ? 'good' : 'quiet' }, p.online ? 'Konto verbunden' : `Zuletzt da: ${when(p.lastSeen)}`)),
    h('p', { class: 'quiet' }, [p.playerId || 'Keine Spieler-ID', p.bonfire ? `Signalfeuer ${p.bonfire}` : 'Noch kein Dorf', p.bonfire ? `Stärke ${p.power.toLocaleString('de-DE')}` : '', p.alliance ? `Allianz ${p.alliance}` : ''].filter(Boolean).join(', ')),
    p.ban && h('p', { class: 'bad' }, `Gesperrt ${until(p.ban)}${p.ban.reason ? `: ${p.ban.reason}` : ''}`),
    p.mute && h('p', { class: 'bad' }, `Stummgeschaltet ${until(p.mute)}${p.mute.reason ? `: ${p.mute.reason}` : ''}`),
    h('div', { class: 'acts' },
      p.playerId && h('button', { class: 'small', onclick: () => { giftFor = p.playerId; location.hash = 'geschenke'; } }, 'Geschenk schicken'),
      p.mute ? lift('unmute', 'Stummschaltung aufheben') : ask('mute', 'Stummschalten'),
      !p.ban && ask('kick', 'Rauswerfen'),
      p.ban ? lift('unban', 'Sperre aufheben') : ask('ban', 'Sperren'),
      (p.playerId || p.name) && h('button', { class: 'small', onclick: () => resetDialog(p, reload) }, 'Zurücksetzen')),
    note);
}
async function playersPage() {
  const list = h('div', {});
  const search = h('input', { type: 'search', placeholder: 'Name oder Spieler-ID', maxlength: 60 });
  let run = 0;
  const reload = async () => {
    const mine = ++run;
    const q = search.value.trim();
    try {
      const { players: found, total } = await players(q);
      if (mine !== run) return;
      const title = q ? count(total, 'Treffer', 'Treffer') : `${count(total, 'Spieler', 'Spieler')}, zuletzt aktive zuerst`;
      list.replaceChildren(h('p', { class: 'sub', role: 'status' }, found.length < total ? `${title}. Zu sehen sind die ersten ${found.length}.` : `${title}.`), h('ul', { class: 'list' }, found.map((p) => playerRow(p, reload))));
    } catch (err) {
      if (mine !== run) return;
      const note = h('p', { role: 'alert' });
      list.replaceChildren(note);
      problem(err, note);
    }
  };
  let wait = 0;
  search.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(reload, 250); });
  const picker = await worldPicker(reload);
  await reload();
  return [h('h1', {}, 'Spieler'), h('div', { class: 'tools' }, picker, h('label', {}, 'Suchen', search)), list];
}

const GROUPS = { heroes: 'Helden und Ausrüstung', boosts: 'Beschleuniger', travel: 'Marsch und Schutz', crates: 'Vorratskisten', stable: 'Stall', roulette: 'Roulette und Skins', other: 'Sonstiges' };
const giftId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
const MODES = {
  one: ['Ein Spieler', 'Ins Postfach schicken', 'Der Inhalt wird dem Spieler direkt gutgeschrieben, im Postfach liegt dazu ein Brief. Ohne Auswahl geht nur der Brief raus.'],
  all: ['Alle Spieler', 'An alle schicken', 'Geht an jedes Dorf, das es jetzt gibt. Wer zwei Charaktere hat, bekommt es für beide. Wer später anfängt, bekommt nichts.'],
  code: ['Geschenkcode', 'Code anlegen', 'Jedes Dorf kann den Code einmal im Spiel einlösen.'],
};
async function giftPage() {
  const { items, limits } = await call('items');
  const rows = [
    ...[['meat', 'Fleisch'], ['wood', 'Holz'], ['stone', 'Stein'], ['fur', 'Fell']].map(([id, name]) => ({ kind: 'resources', id, name, max: limits.resource, group: 'Rohstoffe und Saphire' })),
    { kind: 'sapphires', id: 'sapphires', name: 'Saphire', max: limits.sapphires, group: 'Rohstoffe und Saphire' },
    ...items.map((i) => ({ kind: 'items', id: i.id, name: i.name, max: i.max ?? limits.item, group: GROUPS[i.group] })),
  ];
  let mode = 'one';
  let found = null;
  let id = giftId();
  const idInput = h('input', { value: giftFor ?? '', placeholder: 'GB-1234-5678', maxlength: 40, autocomplete: 'off', spellcheck: 'false' });
  giftFor = null;
  const who = h('div', { class: 'who', role: 'status' });
  const filter = h('input', { type: 'search', placeholder: 'Zum Beispiel Feuerring' });
  const message = h('textarea', { rows: 3, maxlength: limits.message, placeholder: 'Zum Beispiel: Danke für eure Geduld!' });
  const worlds = await worldsSelect();
  const codeInput = h('input', { placeholder: 'Zum Beispiel FROHESNEUES', maxlength: 32, autocomplete: 'off', spellcheck: 'false' });
  const days = h('select', {}, [['1', '1 Tag'], ['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage'], ['', 'Ohne Ende']].map(([v, l]) => h('option', { value: v, selected: v === '7' }, l)));
  const intro = h('p', { class: 'sub' });
  const codes = h('section', {});
  const chosen = h('p', {});
  const note = h('p', { role: 'status' });
  const send = h('button', { class: 'go', type: 'button' }, 'Ins Postfach schicken');
  const picked = () => rows.filter((r) => Number(r.input.value) > 0);
  const update = () => {
    const p = picked();
    const letter = mode !== 'code' && message.value.trim();
    chosen.textContent = p.length ? p.map((r) => `${Number(r.input.value).toLocaleString('de-DE')} × ${r.name}`).join(', ') : letter ? 'Nur ein Brief, ohne Geschenk.' : 'Noch nichts ausgewählt.';
    send.disabled = (mode === 'one' && !found) || (mode === 'code' && !codeInput.value.trim()) || (!p.length && !letter);
    for (const r of rows) r.el.classList.toggle('on', Number(r.input.value) > 0);
  };
  for (const r of rows) {
    r.input = h('input', { type: 'number', min: 0, max: r.max, step: 1, inputmode: 'numeric', placeholder: '0', oninput: () => { id = giftId(); update(); } });
    r.el = h('label', { class: 'item' }, h('span', {}, r.name), r.input);
  }
  message.addEventListener('input', () => { id = giftId(); update(); });
  codeInput.addEventListener('input', update);
  const pick = (p) => { found = p; id = giftId(); who.replaceChildren(h('p', { class: 'good' }, `Geht an ${nameOf(p)}, Signalfeuer ${p.bonfire}${p.alliance ? `, Allianz ${p.alliance}` : ''}.`)); update(); };
  let run = 0;
  const lookup = async () => {
    const mine = ++run;
    found = null;
    update();
    const typed = idInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (typed.length < 3) return who.replaceChildren(h('p', { class: 'quiet' }, 'Die Spieler-ID steht im Spiel im Profil des Spielers.'));
    try {
      const { players: hits } = await players(idInput.value.trim());
      if (mine !== run) return;
      const exact = hits.filter((p) => p.playerId.replace(/[^A-Z0-9]/g, '') === typed);
      if (exact.length === 1) return pick(exact[0]);
      if (exact.length > 1) return who.replaceChildren(h('p', {}, 'Mehrere Dörfer haben diese ID. Wen meinst du?'), ...exact.map((p) => h('button', { class: 'small', type: 'button', onclick: () => pick(p) }, `${nameOf(p)}, Signalfeuer ${p.bonfire}`)));
      who.replaceChildren(h('p', { class: 'bad' }, 'Kein Spieler mit dieser ID auf dieser Welt.'));
    } catch (err) {
      if (mine !== run) return;
      const text = h('p', {});
      who.replaceChildren(text);
      problem(err, text);
    }
  };
  let wait = 0;
  idInput.addEventListener('input', () => { clearTimeout(wait); found = null; update(); wait = setTimeout(lookup, 300); });
  const groups = [...new Set(rows.map((r) => r.group))].map((g) => ({ g, rows: rows.filter((r) => r.group === g) }));
  for (const x of groups) x.el = h('section', {}, h('h2', {}, x.g), h('div', { class: 'items' }, x.rows.map((r) => r.el)));
  filter.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    for (const x of groups) {
      for (const r of x.rows) r.el.hidden = !r.name.toLowerCase().includes(q);
      x.el.hidden = x.rows.every((r) => r.el.hidden);
    }
  });
  const clear = () => {
    for (const r of rows) r.input.value = '';
    message.value = '';
    codeInput.value = '';
    id = giftId();
  };
  const loadCodes = async () => {
    try {
      const { worlds: all } = await call('codes');
      codes.replaceChildren(h('h2', {}, 'Angelegte Codes'), ...all.map((w, i) => h('div', {},
        all.length > 1 && h('h3', {}, w.name),
        !w.ok ? h('p', { class: 'bad' }, 'Diese Welt antwortet nicht.')
          : !w.codes.length ? h('p', { class: 'quiet' }, 'Noch keine Codes.')
          : h('ul', { class: 'list tight' }, w.codes.map((c) => h('li', {},
            h('div', { class: 'line' }, h('strong', {}, c.code), h('span', { class: c.active ? 'good' : 'quiet' }, c.active ? (c.expiresAt ? `Gültig bis ${when(c.expiresAt)}` : 'Gültig ohne Ende') : `Beendet ${when(c.expiresAt)}`)),
            h('p', { class: 'quiet' }, [...rows.filter((r) => r.kind === 'resources' && c.resources[r.id]).map((r) => `${c.resources[r.id]} ${r.name}`), c.sapphires && `${c.sapphires} Saphire`, ...c.items.map((x) => `${x.quantity} × ${x.label}`)].filter(Boolean).join(', ')),
            h('p', { class: 'quiet' }, `${count(c.uses, 'Mal', 'Mal')} eingelöst`),
            c.active && h('div', { class: 'acts' }, h('button', { class: 'small', type: 'button', onclick: () => confirmDialog(`${c.code} beenden`, `Der Code gilt dann auf ${w.name} nicht mehr. Das lässt sich nicht zurücknehmen, auch der Name ist vergeben.`, 'Code beenden', async () => {
              const { results } = await call('codes/stop', { world: i, code: c.code });
              if (!results[0].ok) throw new Error(results[0].error);
              loadCodes();
            }) }, 'Beenden'))))))));
    } catch (err) {
      const text = h('p', {});
      codes.replaceChildren(text);
      problem(err, text);
    }
  };
  const submit = async () => {
    const of = (kind) => Object.fromEntries(picked().filter((r) => r.kind === kind).map((r) => [r.id, Number(r.input.value)]));
    const body = { id, resources: of('resources'), sapphires: of('sapphires').sapphires ?? 0, items: of('items'), message: message.value };
    send.disabled = true;
    note.className = 'quiet';
    note.textContent = 'Wird verschickt …';
    try {
      if (mode === 'one') {
        const p = found;
        await call('gift', { world, uid: p.uid, ...body });
        clear();
        note.className = 'good';
        note.textContent = `Verschickt an ${nameOf(p)}. ${p.online ? 'Es kommt in wenigen Sekunden an.' : 'Es kommt an, sobald der Spieler das nächste Mal spielt. Geschenke verfallen nach 30 Tagen.'}`;
      } else if (mode === 'all') {
        const { results } = await call('gift-all', { world: worldValue(worlds), ...body });
        // Hat eine Welt nicht geantwortet, bleibt alles stehen: Nochmal schicken erreicht nur die, die noch fehlen
        if (showResults(note, results, (r) => `an ${count(r.sent, 'Dorf', 'Dörfer')} verschickt${r.skipped ? `, ${r.skipped} ausgelassen (noch nie gespielt oder Geschenke voll)` : ''}.`)) clear();
      } else {
        const { results } = await call('codes', { world: worldValue(worlds), code: codeInput.value, days: days.value ? Number(days.value) : null, ...body });
        if (showResults(note, results, () => 'Code angelegt.')) clear();
        loadCodes();
      }
    } catch (err) {
      problem(err, note);
    }
    update();
  };
  send.addEventListener('click', () => {
    const bad = picked().find((r) => !r.input.checkValidity());
    if (bad) { note.className = 'bad'; note.textContent = `${bad.name}: höchstens ${bad.max.toLocaleString('de-DE')}, nur ganze Zahlen.`; return; }
    if (mode === 'all') confirmDialog('An alle schicken', `${chosen.textContent.replace(/\.$/, '')}. Das geht an jedes Dorf (${worlds.selectedOptions[0].textContent}) und lässt sich nicht zurückholen.`, 'An alle schicken', submit);
    else submit();
  });
  const picker = await worldPicker(lookup);
  await lookup();
  const onePart = [h('div', { class: 'tools' }, picker, h('label', {}, 'Spieler-ID', idInput)), who];
  const manyPart = h('div', { class: 'tools' }, h('label', {}, 'Welt', worlds));
  const codePart = h('div', { class: 'tools' }, h('label', {}, 'Code', codeInput), h('label', {}, 'Gültig', days));
  const show = () => {
    for (const el of onePart) el.hidden = mode !== 'one';
    manyPart.hidden = mode === 'one';
    codePart.hidden = codes.hidden = mode !== 'code';
    intro.textContent = MODES[mode][2];
    send.textContent = MODES[mode][1];
    note.textContent = '';
    id = giftId();
    if (mode === 'code') loadCodes();
    update();
  };
  const modes = h('fieldset', { class: 'modes' }, h('legend', {}, 'Für wen?'), Object.entries(MODES).map(([key, [title]]) =>
    h('label', {}, h('input', { type: 'radio', name: 'mode', value: key, checked: key === mode, onchange: () => { mode = key; show(); } }), title)));
  show();
  return [
    h('h1', {}, 'Geschenke'), modes, intro, ...onePart, manyPart, codePart,
    h('div', { class: 'tools' }, h('label', {}, 'Gegenstand suchen', filter)),
    ...groups.map((x) => x.el),
    h('label', { class: 'message' }, 'Nachricht (freiwillig, wird nicht übersetzt)', message),
    h('div', { class: 'send' }, chosen, send, note), codes,
  ];
}

// ---------- Events ----------
const EVENTS = {
  fire_rain: ['Glutregen', 'Die übrigen Glutbrocken verschwinden. Trupps, die schon einen Brocken sicher haben, bringen ihn heim.'],
  caves: ['Höhlenkampf', 'Es wird sofort ausgewertet: Wer eine Höhle bis jetzt am längsten gehalten hat, bekommt sie.'],
  volcano: ['Vulkankampf', 'Es wird sofort ausgewertet: Wer den Vulkan bis jetzt am längsten gehalten hat, gewinnt und stellt den Feuerfürsten.'],
  worldboss: ['Weltboss', 'Es wird sofort ausgewertet und die Belohnungen gehen raus. Trupps, die noch auf dem Weg sind, treffen ihn nicht mehr.'],
};
const NEW_FIGHT = {
  caves: ' Mit dem Beginn verlieren die jetzigen Besitzer ihre Höhlen.',
  volcano: ' Mit dem Beginn verliert der jetzige Feuerfürst sein Amt.',
};
const reloadEvents = () => { if (current() === 'events') load('events', true); };
/** Für das Eingabefeld: Ortszeit ohne Zeitzone. */
const localInput = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const lengthText = (minutes) => (minutes >= 120 ? `${(minutes / 60).toLocaleString('de-DE')} Stunden` : `${minutes} Minuten`);
/** Dialog für Starten, zusätzlichen Termin und Verschieben. Lange Events fragen nach Stunden, kurze nach Minuten. */
function eventDialog(world, e, action, w) {
  const name = EVENTS[e.kind][0];
  const unit = e.minutes.usual >= 120 ? 60 : 1;
  const usual = w ? Math.round((w.endsAt - w.startsAt) / 60_000) : e.minutes.usual;
  const [title, button, text] = {
    start: [`${name} starten`, 'Jetzt starten', 'Das Event beginnt sofort für alle Spieler. Die geplanten Termine bleiben.'],
    add: [`${name}: neuer Termin`, 'Termin eintragen', 'Dieser Termin kommt zu den geplanten dazu.'],
    move: [`${name} verschieben`, 'Verschieben', w && `Bisher: ${when(w.startsAt)} Uhr. Alle anderen Termine bleiben, wie sie sind.`],
  }[action];
  const dialog = h('dialog', {}, h('h2', {}, title), h('p', { class: 'sub' }, text + (NEW_FIGHT[e.kind] ?? '')),
    form(button, [
      action !== 'start' && h('label', {}, 'Beginn', h('input', { type: 'datetime-local', name: 'at', required: true, value: w ? localInput(w.startsAt) : null }), h('span', {}, 'In der Uhrzeit deines Geräts.')),
      h('label', {}, unit === 60 ? 'Dauer in Stunden' : 'Dauer in Minuten', h('input', { type: 'number', name: 'length', required: true, value: usual / unit, min: e.minutes.min / unit, max: e.minutes.max / unit, step: unit === 60 ? 0.5 : 1 }), h('span', {}, `Üblich: ${lengthText(e.minutes.usual)}`)),
    ].filter(Boolean), async (v) => {
      await call('events', { world, kind: e.kind, action, start: w?.startsAt, at: v.at ? new Date(v.at).getTime() : undefined, minutes: Math.round(Number(v.length) * unit) });
      dialog.close();
      reloadEvents();
    }),
    h('button', { class: 'plain', onclick: () => dialog.close() }, 'Abbrechen'));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
function eventBox(world, e, now) {
  const [name, endText] = EVENTS[e.kind];
  const button = (label, onclick) => h('button', { class: 'small', type: 'button', onclick }, label);
  const send = async (action, start) => { await call('events', { world, kind: e.kind, action, start }); reloadEvents(); };
  const title = (status, cls) => h('div', { class: 'line' }, h('h3', {}, name), h('span', { class: cls }, status));
  if (e.state === 'off') return h('li', {}, title('Abgeschaltet', 'quiet'), h('p', { class: 'quiet' }, 'Auf dem Server per Einstellung abgeschaltet.'));
  if (e.state === 'test') return h('li', {}, title('Testbetrieb', 'quiet'), h('p', { class: 'quiet' }, 'Ein Testschalter gibt die Zeiten vor. Ändern geht erst ohne ihn.'));
  return h('li', {},
    title(e.running ? `Läuft noch ${span(e.running.endsAt - now)}` : e.locked ? 'Gebiet noch im Nebel' : 'Läuft nicht', e.running ? 'good' : 'quiet'),
    h('ul', { class: 'events' }, e.upcoming.map((w) => h('li', {},
      h('span', {}, h('time', { class: w.status === 'cancelled' ? 'gone' : '' }, when(w.startsAt)),
        h('span', { class: 'quiet' }, w.status === 'cancelled' ? ' fällt aus' : ` ${lengthText(Math.round((w.endsAt - w.startsAt) / 60_000))}${w.status === 'extra' ? ', eigener Termin' : ''}`)),
      h('span', { class: 'dates' }, w.status === 'cancelled'
        ? button('Doch stattfinden lassen', () => confirmDialog(`${name} wieder ansetzen`, `Der Termin ${when(w.startsAt)} Uhr findet dann wieder statt.`, 'Wieder ansetzen', () => send('restore', w.startsAt)))
        : [button('Verschieben', () => eventDialog(world, e, 'move', w)),
          button('Absagen', () => confirmDialog(`${name} absagen`, `Der Termin ${when(w.startsAt)} Uhr fällt aus. Alle anderen bleiben. Die Spieler bekommen dazu keine Nachricht.`, 'Absagen', () => send('cancel', w.startsAt)))])))),
    h('div', { class: 'acts' },
      e.running
        ? button('Jetzt beenden', () => confirmDialog(`${name} beenden`, `${endText} Das lässt sich nicht zurücknehmen.`, 'Jetzt beenden', () => send('end')))
        : !e.locked && button('Jetzt starten', () => eventDialog(world, e, 'start')),
      button('Termin hinzufügen', () => eventDialog(world, e, 'add'))));
}
async function eventsPage(auto) {
  const { worlds } = await call('events', null, auto);
  return [
    h('h1', {}, 'Events'),
    h('p', { class: 'sub' }, 'Starten, beenden, verschieben oder absagen. Danach geht es mit dem normalen Zeitplan weiter. Uhrzeiten sind die deines Geräts.'),
    h('div', { class: 'worlds' }, worlds.map((w, i) => h('section', { class: 'world' }, h('h2', {}, w.name),
      w.ok ? h('ul', { class: 'plan' }, w.events.map((e) => eventBox(i, e, w.serverTimeMs))) : h('p', { class: 'bad' }, 'Diese Welt antwortet nicht.')))),
  ];
}

async function announcePage() {
  const { limits } = await call('items');
  const worlds = await worldsSelect();
  const text = h('textarea', { rows: 4, maxlength: limits.announcement, placeholder: 'Zum Beispiel: Heute um 18 Uhr ist das Spiel für 5 Minuten nicht erreichbar.' });
  const left = h('span', { class: 'quiet' });
  const note = h('p', { role: 'status' });
  const send = h('button', { class: 'go', type: 'button' }, 'Ankündigen');
  const update = () => { left.textContent = `Noch ${limits.announcement - text.value.length} Zeichen`; send.disabled = !text.value.trim(); };
  text.addEventListener('input', update);
  update();
  send.addEventListener('click', () => confirmDialog('Ankündigen', `„${text.value.trim()}“ Das sehen sofort alle Spieler (${worlds.selectedOptions[0].textContent}).`, 'Ankündigen', async () => {
    const { results } = await call('announce', { world: worldValue(worlds), text: text.value });
    if (showResults(note, results, () => 'angekündigt.')) { text.value = ''; update(); }
  }));
  return [
    h('h1', {}, 'Ankündigung'),
    h('p', { class: 'sub' }, 'Wer gerade spielt, sieht sie als Einblendung. Für alle anderen steht sie im Chat unter „Server Ereignisse“, bis neuere Einträge sie verdrängen. Soll sie sicher jeden erreichen, schick zusätzlich unter „Geschenke“ einen Brief an alle.'),
    h('div', { class: 'tools' }, h('label', {}, 'Welt', worlds)),
    h('label', { class: 'message' }, 'Text (wird nicht übersetzt)', text, left),
    h('div', { class: 'acts' }, send), note,
  ];
}

// ---------- Welt zurücksetzen ----------
async function resetPage() {
  const { worlds } = await call('overview');
  const saved = await Promise.all(worlds.map(async (w, i) => (w.ok ? (await call(`world/backups?world=${i}`)).backups : [])));
  const status = h('p', { role: 'status' });
  /** Danach: warten, bis die Welt neu gestartet ist. */
  const watch = async (i, name, before, what) => {
    status.className = 'notice';
    status.textContent = `${name} ist ${what} und startet neu. Lokal startest du die Welt selbst wieder, mit npm run dev.`;
    while (status.isConnected) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const { worlds: now } = await call('overview', null, true);
        const w = now[i];
        if (!w.ok || w.overview.serverTimeMs - w.overview.upMs < before + 1000) continue;
        status.className = 'good';
        status.textContent = `${name} läuft wieder.`;
        saved[i] = (await call(`world/backups?world=${i}`, null, true)).backups;
        list.replaceChildren(...now.map(box));
        return;
      } catch (err) {
        if (err instanceof Expired) return showLogin(err.message);
      }
    }
  };
  const box = (w, i) => {
    if (!w.ok) return h('li', {}, h('strong', {}, w.name), h('p', { class: 'bad' }, 'Antwortet nicht. Zurücksetzen geht nur, wenn die Welt läuft.'));
    const o = w.overview;
    return h('li', {},
      h('div', { class: 'line' }, h('strong', {}, o.world.name), h('span', { class: 'quiet' }, `Weltstart ${new Date(o.startedAt).toLocaleDateString('de-DE')}`)),
      h('p', { class: 'quiet' }, `${count(o.villages, 'Dorf', 'Dörfer')}, ${count(o.alliances, 'Allianz', 'Allianzen')}, ${count(o.activeDay, 'Spieler', 'Spieler')} in den letzten 24 Stunden`),
      h('div', { class: 'acts' }, h('button', { class: 'small', onclick: () => worldResetDialog(i, o, () => watch(i, o.world.name, o.serverTimeMs - o.upMs, 'zurückgesetzt')) }, 'Welt zurücksetzen')),
      saved[i].length > 0 && h('details', {}, h('summary', {}, `Sicherungen (${saved[i].length})`),
        h('ul', { class: 'trail' }, saved[i].map((b) => h('li', {}, h('div', { class: 'line' }, h('span', {}, `${when(b.atMs)}, ${backupName(b)}`),
          h('button', { class: 'small', onclick: () => worldRestoreDialog(i, o, b, () => watch(i, o.world.name, o.serverTimeMs - o.upMs, 'zurückgeholt')) }, 'Zurückholen')))))));
  };
  const list = h('ul', { class: 'list' }, worlds.map(box));
  return [
    h('h1', {}, 'Welt zurücksetzen'),
    h('p', { class: 'sub' }, 'Alle Spieler dieser Welt fangen neu an, und der Weltstart zählt ab sofort. Ein einzelnes Dorf setzt du auf der Seite „Spieler“ zurück.'),
    status,
    list,
  ];
}
const backupName = (b) => (b.label === 'welt' ? 'vor dem Zurücksetzen der Welt' : b.label === 'vorher' ? 'vor einem Zurückholen' : `vor dem Zurücksetzen von ${b.player}`);
const worldRestoreDialog = (i, o, b, done) => worldDialog(i, o, 'zurückholen', `Alle Spieler landen auf dem Stand vom ${when(b.atMs)}. Was seitdem passiert ist, ist weg. Der Stand von heute wird vorher gesichert, du kannst ihn also wieder zurückholen.`, { backup: b.name }, done);
const worldResetDialog = (i, o, done) => worldDialog(i, o, 'zurücksetzen', `Weg sind ${count(o.villages, 'Dorf', 'Dörfer')}, alle Allianzen, Briefe, Chats, Ranglisten und geplanten Event-Änderungen. Es bleiben Anmeldungen, Sperren und Geschenkcodes. Davor wird die Welt gesichert.`, {}, done);
function worldDialog(i, o, verb, text, extra, done) {
  const dialog = h('dialog', {}, h('h2', {}, `${o.world.name} ${verb}`),
    h('p', { class: 'sub' }, text),
    form(`Welt ${verb}`, [
      h('label', {}, `Zum Bestätigen abtippen: ${o.world.name}`, h('input', { name: 'confirm', required: true, maxlength: 80, autocomplete: 'off', spellcheck: 'false' })),
      !skipCode && field('Dein Passwort', 'password', { type: 'password', autocomplete: 'current-password' }),
      codeField(),
      h('label', {}, 'Grund (freiwillig)', h('input', { name: 'reason', maxlength: 200 }), h('span', {}, 'Der Grund steht nur im Protokoll.')),
    ].filter(Boolean), async (v, el) => {
      if (el.elements.code) el.elements.code.value = '';
      await call('world/reset', { ...v, ...extra, world: i });
      dialog.close();
      done();
    }),
    h('button', { class: 'plain', onclick: () => dialog.close() }, 'Abbrechen'));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

const PAGES = { uebersicht: ['Übersicht', overviewPage], spieler: ['Spieler', playersPage, true], geschenke: ['Geschenke', giftPage, true], events: ['Events', eventsPage], ankuendigung: ['Ankündigung', announcePage, true], meldungen: ['Meldungen', reportsPage], protokoll: ['Protokoll', logPage], zuruecksetzen: ['Zurücksetzen', resetPage, true] };

const current = () => (PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'uebersicht');
function shell(id) {
  app.replaceChildren(
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('img', { src: 'favicon.svg', alt: '' }), 'Ashvale Verwaltung'),
      h('nav', { class: 'tabs' }, Object.entries(PAGES).map(([key, [title]]) => h('a', { href: `#${key}`, 'aria-current': key === id ? 'page' : null }, title))),
      h('button', { class: 'plain', onclick: async () => { try { await call('logout', {}); } catch { /* war schon abgemeldet */ } showLogin('Du bist abgemeldet.'); } }, 'Abmelden')),
    h('main', {}, h('p', { class: 'quiet' }, 'Lädt …')));
  app.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); // am Handy ist die Leiste breiter als der Bildschirm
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
  // Seiten mit Eingaben nicht von selbst neu laden, sonst wären die Eingaben weg
  if (!PAGES[id][2]) timer = setTimeout(() => load(id, true), REFRESH_MS);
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
