import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(p, 'utf8');

function sources(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((e) => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return sources(p);
      return /\.(js|ts|tsx)$/.test(e.name) ? read(p) : '';
    })
    .join('\n');
}

test('Der Fensterstil wird nach den alten Stilen geladen', () => {
  const index = read('src/index.css');
  assert.ok(index.indexOf('windows.css') > index.indexOf('game.css'));
});

test('Jede Fensterklasse im Stil gibt es wirklich im Spiel (Tippfehler-Schutz)', () => {
  const code = sources('src') + read('index.html');
  const css = read('src/styles/windows.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set([...css.matchAll(/\.([a-z][a-z0-9_-]*)/g)].map((m) => m[1]));
  assert.ok(names.size >= 20);
  for (const name of names) assert.ok(new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code), name);
});

test('Auch die Fenster aus React benutzen den gemeinsamen Rahmen', () => {
  const files = [
    'MailboxDrawer',
    'PlayerProfileModal',
    'PlayerPowerStatsModal',
    'RallyTroopModal',
    'RallyBattleReportModal',
    'SecondBuildQueueModal',
    'WorldPlayerTargetModal',
  ];
  for (const f of files) assert.match(read(`src/components/${f}.tsx`), /[\s"'`]ui-window[\s"'`]/, f);
});
