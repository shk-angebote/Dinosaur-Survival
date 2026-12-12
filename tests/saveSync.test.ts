import test from 'node:test';
import assert from 'node:assert/strict';
import { decideSaveSync, isUntouchedState, SERVER_NEWER_MARGIN_MS } from '../src/shared/saveSync.ts';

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

test('Neues Gerät: leerer Browser überschreibt das Konto nicht, auch wenn seine Uhrzeit neuer ist', () => {
  assert.equal(decideSaveSync({ server: server(10), local: fresh(9_999_999), localOwner: null, uid: 'u' }), 'take-server');
  assert.equal(decideSaveSync({ server: server(10), local: fresh(9_999_999), localOwner: 'u', uid: 'u' }), 'take-server');
});

test('Anderes Konto im Browser: der Stand des Kontos gilt', () => {
  assert.equal(decideSaveSync({ server: server(10), local: played(9_999_999), localOwner: 'gast', uid: 'konto' }), 'take-server');
});

test('Selbes Konto (oder unbekannt) mit Fortschritt: der neuere Stand gilt', () => {
  for (const localOwner of ['u', null]) {
    assert.equal(decideSaveSync({ server: server(1_000_000), local: played(1_000_000), localOwner, uid: 'u' }), 'push-local');
    assert.equal(decideSaveSync({ server: server(1_000_000 + SERVER_NEWER_MARGIN_MS), local: played(1_000_000), localOwner, uid: 'u' }), 'push-local');
    assert.equal(decideSaveSync({ server: server(1_000_001 + SERVER_NEWER_MARGIN_MS), local: played(1_000_000), localOwner, uid: 'u' }), 'take-server');
  }
});

test('Beide Stände unberührt: kein Grund zum Überschreiben des Browsers', () => {
  assert.equal(decideSaveSync({ server: server(10, fresh()), local: fresh(1_000_000), localOwner: null, uid: 'u' }), 'push-local');
});
