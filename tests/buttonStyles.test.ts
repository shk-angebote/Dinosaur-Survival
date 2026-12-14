import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(p, 'utf8');
const css = () => read('src/styles/buttons.css').replace(/\/\*[\s\S]*?\*\//g, '');

function sources(dir: string): string {
  return readdirSync(dir, { withFileTypes: true })
    .map((e) => {
      const p = join(dir, e.name);
      if (e.isDirectory()) return sources(p);
      return /\.(js|ts|tsx)$/.test(e.name) ? read(p) : '';
    })
    .join('\n');
}

test('Der Knopfstil wird nach den alten Stilen geladen und gewinnt deshalb', () => {
  const index = read('src/index.css');
  assert.ok(index.indexOf('buttons.css') > index.indexOf('game.css'));
});

test('Jede Knopfart im Stil gibt es wirklich im Spiel (Tippfehler-Schutz)', () => {
  const code = sources('src') + read('index.html');
  const names = new Set([...css().matchAll(/\.([a-z][a-z0-9_-]*)/g)].map((m) => m[1]));
  assert.ok(names.size >= 30);
  for (const name of names) assert.ok(new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code), name);
});

test('Nicht gelistete Knöpfe werden beim Antippen nicht verschoben', () => {
  // Manche Knöpfe (Schilder im Dorf) sind per transform platziert, "scale" würde sie springen lassen
  for (const [, selector, body] of css().matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/(^|,)\s*button[:[]/.test(selector)) assert.doesNotMatch(body, /(scale|translate|transform)\s*:/);
  }
});
