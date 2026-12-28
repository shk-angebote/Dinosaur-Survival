import test from 'node:test';
import assert from 'node:assert/strict';
import { decideSaveSync as decide, isUntouchedState, type SaveSyncInput } from '../src/shared/saveSync.ts';

const decideSaveSync = (i: Omit<SaveSyncInput, 'knownServerAt'> & { knownServerAt?: number }) => decide({ knownServerAt: null, ...i });
const fresh = (lastTick = 1_000_000) => ({ lastTick, sapphires: 0, vipPoints: 0, buildings: { bonfire: { level: 0 } }, troops: { slinger: 0 }, heroes: { zara: { unlocked: false } } });
const played = (lastTick = 1_000_000) => ({ ...fresh(lastTick), buildings: { bonfire: { level: 5 } } });
const server = (updatedAt: number, state: unknown = played()) => ({ updatedAt, state });

test('Unberührt: nur ohne Gebäude, Truppen, Helden, Saphire und VIP', () => {
  assert.equal(isUntouchedState(fresh()), true);
  assert.equal(isUntouchedState(undefined), true);
  assert.equal(isUntouchedState(played()), false);
  assert.equal(isUntouchedState({ ...fresh(), sapphires: 1 }), false);
  assert.equal(isUntouchedState({ ...fresh(), vipPoints: 1 }), false);
  assert.equal(isUntouchedState({ ...fresh(), troops: { slinger: 1 } }), false);
  assert.equal(isUntouchedState({ ...fresh(), heroes: { zara: { unlocked: true } } }), false);
});

test('Ohne Server-Stand gilt der Browser', () => {
  assert.equal(decideSaveSync({ server: null, local: fresh(), localOwner: 'x', uid: 'u' }), 'push-local');
});

test('Dorf eines anderen Kontos und selbst noch keins: Der Spieler entscheidet, gespeichert wird bis dahin nichts', () => {
  assert.equal(decideSaveSync({ server: null, local: played(), localOwner: 'konto', uid: 'gast' }), 'foreign');
  assert.equal(decideSaveSync({ server: null, local: played(), localOwner: 'gast', uid: 'gast' }), 'push-local', 'eigenes Dorf');
  assert.equal(decideSaveSync({ server: null, local: played(), localOwner: null, uid: 'gast' }), 'push-local', 'Besitzer unbekannt: der Server prüft die Übernahme');
  assert.equal(decideSaveSync({ server: null, local: fresh(), localOwner: 'konto', uid: 'gast' }), 'push-local', 'noch nichts gebaut, nichts zu entscheiden');
});

test('Neues Gerät: leerer Browser überschreibt das Konto nicht, auch wenn seine Uhrzeit neuer ist', () => {
  assert.equal(decideSaveSync({ server: server(10), local: fresh(9_999_999), localOwner: null, uid: 'u' }), 'take-server');
  assert.equal(decideSaveSync({ server: server(10), local: fresh(9_999_999), localOwner: 'u', uid: 'u' }), 'take-server');
});

test('Anderes Konto im Browser: der Stand des Kontos gilt', () => {
  assert.equal(decideSaveSync({ server: server(10), local: played(9_999_999), localOwner: 'gast', uid: 'konto' }), 'take-server');
});

test('Altes Gerät: Hat inzwischen ein anderes gespeichert, gilt der Server, auch wenn die Uhr hier gerade auf „jetzt“ gestellt wurde', () => {
  for (const localOwner of ['u', null]) {
    assert.equal(decideSaveSync({ server: server(2000), local: played(9_999_999), localOwner, uid: 'u', knownServerAt: 1000 }), 'take-server');
    assert.equal(decideSaveSync({ server: server(2000), local: played(9_999_999), localOwner, uid: 'u' }), 'take-server', 'unbekannt: lieber der Server');
    assert.equal(decideSaveSync({ server: server(2000), local: played(1), localOwner, uid: 'u', knownServerAt: 2000 }), 'push-local', 'hier wurde zuletzt gespeichert');
  }
});

test('Ein leerer Server-Stand überschreibt kein richtiges Dorf', () => {
  assert.equal(decideSaveSync({ server: server(2000, fresh()), local: played(), localOwner: 'u', uid: 'u', knownServerAt: 1000 }), 'push-local');
});

test('Beide Stände unberührt: kein Grund zum Überschreiben des Browsers', () => {
  assert.equal(decideSaveSync({ server: server(10, fresh()), local: fresh(1_000_000), localOwner: null, uid: 'u' }), 'push-local');
});
