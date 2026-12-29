import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isNativeApp, SIGN_IN_PROBLEM_TEXT } from '../src/shared/signInProblem.ts';

test('nur die App gilt als App (dort sperrt Google die Anmeldung)', () => {
  assert.equal(isNativeApp({ Capacitor: { isNativePlatform: () => true } }), true);
  assert.equal(isNativeApp({ Capacitor: { isNativePlatform: () => false } }), false);
  assert.equal(isNativeApp({}), false);
  assert.equal(isNativeApp(undefined), false);
  assert.match(SIGN_IN_PROBLEM_TEXT.app, /App/);
});

test('die App lädt das Spiel verschlüsselt vom eigenen Server', () => {
  const config = fs.readFileSync('capacitor.config.ts', 'utf8');
  assert.match(config, /'https:\/\/play\.dinosurvival\.dpdns\.org'/);
  const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.doesNotMatch(manifest, /usesCleartextTraffic="true"/);
});
