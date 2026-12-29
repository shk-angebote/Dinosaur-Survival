/** Konto im Browser: Auswahl auf dem Sperrbildschirm, Hinweise bei der Anmeldung, und was zum Dorf statt zum Gerät gehört (28.12.2026). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { serverLockView } from '../src/game/serverLockView.ts';
import { SUPPORTED_LANGUAGES } from '../src/shared/i18n.ts';
import { tm } from '../src/shared/mailI18n.ts';
import { isHomeScreenApp, SIGN_IN_PROBLEM_TEXT, signInProblem } from '../src/shared/signInProblem.ts';
import { fn } from './fixtures/gameRuntime.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const bridge = read('src/multiplayerBridge.ts');
const runtime = read('src/game/gameRuntime.js');
const method = (name: string) => {
  const start = bridge.search(new RegExp(`\\n  (private )?(async )?${name}\\(`));
  assert.ok(start > 0, name);
  return bridge.slice(start, bridge.indexOf('\n  }\n', start));
};

test('Sperrbildschirm: nach dem Abmelden und bei zwei Geräten gibt es einen Ausweg', () => {
  const actions = (link: Parameters<typeof serverLockView>[0]) => serverLockView(link)?.buttons.map((b) => b.action);
  assert.deepEqual(actions('foreign'), ['signIn', 'newVillage']);
  assert.deepEqual(actions('elsewhere'), ['playHere']);
  assert.deepEqual([actions('lost'), actions('connecting'), actions('ok')], [['retry'], ['retry'], undefined]);
  assert.deepEqual((['reset', 'foreign', 'elsewhere', 'banned', 'lost', 'connecting'] as const).map((l) => serverLockView(l)?.poll), [false, false, false, false, true, true]);
  assert.equal(serverLockView('lost', true), null, 'Offline-Spiel erlaubt');
  assert.ok(serverLockView('foreign', true), 'die Frage nach dem Dorf bleibt');
});

test('Alle Texte rund ums Konto sind übersetzt', () => {
  const texts = [
    ...(['reset', 'foreign', 'elsewhere', 'banned', 'lost', 'connecting'] as const).flatMap((l) => { const v = serverLockView(l)!; return [v.title, v.text, ...v.buttons.map((b) => b.label)]; }),
    ...Object.values(SIGN_IN_PROBLEM_TEXT), 'Name gespeichert', 'Gesichert', 'Der Spielserver ist gerade nicht erreichbar.',
    'Dein Konto ist gesperrt.', 'Du bist im Chat stummgeschaltet.', 'Geschenk der Spielleitung', 'Die Spielleitung hat dir etwas geschickt.', 'Spielleitung', 'Nachricht der Spielleitung', 'Geschenkcode eingelöst: WINTER', 'Dein Geschenkcode „WINTER“ wurde erfolgreich bestätigt!',
  ];
  for (const { code } of SUPPORTED_LANGUAGES) if (code !== 'de') for (const text of texts) assert.notEqual(tm(text, code), text, `${code}: ${text}`);
});

test('Anmeldung: Der Hinweis passt zur Ursache', () => {
  assert.equal(signInProblem({ code: 'auth/popup-blocked' }), 'blocked');
  assert.equal(signInProblem({ code: 'auth/popup-closed-by-user' }), 'closed');
  assert.equal(signInProblem(new Error('x')), 'failed');
  assert.equal(signInProblem(null), 'failed');
  assert.deepEqual([isHomeScreenApp({ standalone: true }), isHomeScreenApp({ standalone: false }), isHomeScreenApp({}), isHomeScreenApp(undefined)], [true, false, false, false]);
  const signIn = method('signInWithGoogle');
  assert.ok(signIn.indexOf('isHomeScreenApp(navigator)') < signIn.indexOf('signInWithGooglePopup()'), 'vom Startbildschirm geht kein Fenster auf');
});

test('Spieler-ID: Die im Spielstand gilt, nicht die des Geräts', () => {
  const run = (own: string | null, stored: string | null, uid = 'konto') => {
    const store = new Map<string, string>(stored ? [['K', stored]] : []);
    const state = { playerId: own };
    const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const id = new Function('localStorage', 'state', 'mpWorld', 'IMMUTABLE_PLAYER_ID_STORAGE_KEY', `${fn('getImmutablePlayerId')}; return getImmutablePlayerId();`)(localStorage, state, { session: { uid } }, 'K');
    return [id, state.playerId, store.get('K')];
  };
  assert.deepEqual(run('GB-1111-1111', 'GB-2222-2222'), ['GB-1111-1111', 'GB-1111-1111', 'GB-1111-1111']);
  assert.deepEqual(run(null, 'GB-2222-2222'), ['GB-2222-2222', 'GB-2222-2222', 'GB-2222-2222']);
  const fresh = run(null, null);
  assert.match(String(fresh[0]), /^GB-\d{4}-\d{4}$/);
  assert.notEqual(run(null, null, 'anderes')[0], fresh[0]);
});

test('Brücke: Was dem Dorf gehört, wechselt mit dem Konto', () => {
  const keys = bridge.slice(bridge.indexOf('const VILLAGE_KEYS'), bridge.indexOf('];', bridge.indexOf('const VILLAGE_KEYS')));
  for (const key of ['TRIBE_NAME_KEY', 'glut_basalt_profile_avatar_v1', 'glut_und_basalt_immutable_player_id_v1', 'SAVE_SERVER_AT_KEY']) assert.ok(keys.includes(key), key);
  assert.doesNotMatch(keys, /bookmarks/, 'Lesezeichen gibt es nur auf dem Gerät');
  const sync = method('runSaveSync');
  assert.match(sync, /writeKey\(TRIBE_NAME_KEY, tribeName\)/);
  assert.match(sync, /pullAvatar\(uid\)/);
  assert.ok(sync.indexOf('moveGuestVillage()') < sync.indexOf('fetchServerPlayerSave('), 'erst umziehen, dann vergleichen');
  assert.match(method('syncAvatar'), /if \(!mark\) return;/, 'nur ein hier geändertes Bild wird geschickt');
});

test('Brücke: Solange der Spieler sich nicht entschieden hat, wird nichts gespeichert und nichts gemeldet', () => {
  assert.match(method('stopFor'), /this\.saveSyncedUid = null/);
  assert.match(method('runSaveSync'), /if \(this\.stopped\?\.uid === this\.getSession\(\)\.uid\) return this\.stopped\.reason;/);
  assert.match(method('runEconomySyncInner'), /res\.code === 'other_place' \|\| res\.code === 'import_rejected'/);
  assert.match(method('persistToServer'), /if \(!stateObj\.started\) return;/, 'wer nur schaut, bekommt kein Dorf');
  assert.match(method('syncSettlement'), /\?\.started === true/);
  assert.match(runtime, /if \(serverLinkState === 'elsewhere'\) return;/);
  assert.match(method('signOut'), /getActiveSlot\(\) === 2\) switchToSlot\(1\)/);
});

test('Brücke: Ein Neuanfang läuft in der Kette des Abgleichs und vor ihm', () => {
  const inner = method('runEconomySyncInner');
  assert.ok(inner.indexOf('runPendingReset()') > 0 && inner.indexOf('runPendingReset()') < inner.indexOf('ensureSaveSynced()'));
  assert.doesNotMatch(method('resetServerAndCloudState'), /saveToCloud|syncSettlement\(/);
});

test('Startbild: „Lager fortsetzen“ steht dort erst, wenn das Dorf betreten wurde', () => {
  const text = (started: boolean) => {
    const el: Record<string, { textContent: string }> = { btnStartGame: { textContent: '' }, titleSaveNote: { textContent: '' } };
    const document = { getElementById: (id: string) => el[id] ?? null, querySelector: () => null, querySelectorAll: () => [] };
    const state = { started, buildings: { bonfire: { level: 0 } }, pop: { total: 5 } };
    const src = fn('applyStaticTranslations');
    const cut = `${src.slice(0, src.indexOf('const navHeroesSpan'))}}`;
    new Function('document', 'state', 't', `${cut}; applyStaticTranslations();`)(document, state, (k: string) => k);
    return [el.btnStartGame.textContent, el.titleSaveNote.textContent];
  };
  assert.deepEqual(text(false), ['title.start.new', 'title.save.new']);
  assert.deepEqual(text(true), ['title.start.continue', 'title.save.existing']);
});

test('Google-Anmeldung: Der echte Vorname wird nicht zum öffentlichen Stammesnamen', () => {
  // Bis 29.12.2026 hieß ein unbenannter Stamm nach der Anmeldung „<Vorname>s Stamm“, sichtbar für alle auf der Weltkarte
  assert.doesNotMatch(bridge, /s Stamm`/);
  for (const line of bridge.split('\n').filter((l) => /displayName/.test(l))) assert.doesNotMatch(line, /tribeName|split\(/, line.trim());
  assert.match(bridge, /const fallback = `Glutstamm \$\{num\}`/, 'wer keinen Namen wählt, behält den neutralen');
});
