/**
 * Wächter für die reinen JavaScript-Dateien: Dort prüft `npm run lint` nicht, ob es benutzte Namen überhaupt gibt.
 * Eine vergessene Einbindung fällt sonst erst auf, wenn ein Spieler auf den Knopf tippt.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const files = fs.readdirSync('src', { recursive: true }).map((f) => `src/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js'));

test('Der Spielcode benutzt keinen Namen, den es nicht gibt', () => {
  assert.ok(files.includes('src/game/gameRuntime.js'));
  const options = '--noEmit --ignoreConfig --allowJs --checkJs --noResolve --skipLibCheck --target es2022 --module esnext --moduleResolution bundler'.split(' ');
  const out = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', ...options, ...files], { encoding: 'utf8', maxBuffer: 1e8 }).stdout;
  assert.match(out, /error TS2307/, 'die Prüfung ist gelaufen (Einbindungen verfolgt sie nicht)');
  assert.deepEqual(out.split(/\r?\n/).filter((l) => /Cannot find name|No value exists in scope/.test(l)), []);
});
