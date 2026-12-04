import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GAME_SESSION_SECRET = 'test-secret-test-secret-test-secret-123456';
const { issueGuestSessionToken, verifyGuestSessionToken } = await import('../src/server/firebaseTokenVerifier.ts');

test('Neuer Gast bekommt Kennung, gültiges Token und Schlüssel', () => {
  const a = issueGuestSessionToken();
  assert.match(a.uid, /^guest_/);
  assert.equal(a.isNewIdentity, true);
  assert.equal(verifyGuestSessionToken(a.token)?.uid, a.uid);
  assert.ok(a.recoveryKey.length > 20);
});

test('Erneuerung mit richtigem Schlüssel behält die Kennung', () => {
  const a = issueGuestSessionToken();
  const b = issueGuestSessionToken(a.uid, a.recoveryKey);
  assert.equal(b.uid, a.uid);
  assert.equal(b.isNewIdentity, false);
});

test('ANGRIFF: fremde Kennung ohne Schlüssel liefert eine andere Kennung', () => {
  const victim = issueGuestSessionToken();
  const attacker = issueGuestSessionToken(victim.uid);
  assert.notEqual(attacker.uid, victim.uid);
  assert.notEqual(verifyGuestSessionToken(attacker.token)?.uid, victim.uid);
});

test('ANGRIFF: falscher, fremder oder viel zu langer Schlüssel wird abgelehnt', () => {
  const victim = issueGuestSessionToken();
  const other = issueGuestSessionToken();
  assert.notEqual(issueGuestSessionToken(victim.uid, other.recoveryKey).uid, victim.uid);
  assert.notEqual(issueGuestSessionToken(victim.uid, 'x'.repeat(500)).uid, victim.uid);
  assert.notEqual(issueGuestSessionToken(victim.uid, '').uid, victim.uid);
});

test('Ungültiges Kennungsformat bekommt eine neue Kennung', () => {
  const a = issueGuestSessionToken();
  const r = issueGuestSessionToken('../../etc', a.recoveryKey);
  assert.equal(r.isNewIdentity, true);
  assert.match(r.uid, /^guest_/);
});

test('Gefälschtes Token wird abgelehnt', () => {
  const a = issueGuestSessionToken();
  const sig = a.token.split('.')[2];
  const payload = Buffer.from(JSON.stringify({ uid: 'guest_victim123', exp: Date.now() + 1e9 })).toString('base64url');
  assert.equal(verifyGuestSessionToken(`guest.${payload}.${sig}`), null);
});
