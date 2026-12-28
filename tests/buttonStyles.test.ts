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

test('Jeder Knopf hat eine Fläche oder einen Rahmen und sieht nicht aus wie normaler Text', () => {
  const styles = readdirSync('src/styles').map((f) => readFileSync(`src/styles/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const look = new Set<string>();
  for (const m of styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/background|border(-color)?:/.test(m[2])) for (const c of m[1].matchAll(/\.([\w-]+)/g)) look.add(c[1]);
  // Bewusst ohne Fläche: Rückweg mit Pfeil, die ganze Karte „Nächstes Ziel“ samt ihrem ×, Rahmen liegt innen
  const allowed = /back-inline-btn|flex-1 min-w-0 text-left|text-base leading-none|^text-left$/;
  const files = ['src/game/gameRuntime.js', 'src/game/gameShellMarkup.ts', ...readdirSync('src/components', { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => `src/components/${f}`)];
  let checked = 0;
  const bare: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8').replace(/\\"/g, '"');
    for (const m of src.matchAll(/<button\b((?:=>|[^>])*)>/g)) {
      const raw = (m[1].match(/class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\})/) ?? []).slice(1).find(Boolean);
      const names = raw?.replace(/\$\{[^}]*\}/g, ' ').trim();
      if (!names) continue; // Klasse wird erst im Spiel zusammengesetzt
      checked += 1;
      const ok = names.split(/\s+/).some((n) => look.has(n)) || /(^|[\s'"`:])(bg-|border|underline)/.test(raw!) || allowed.test(names) || /style=[\s\S]*(background|border)/.test(m[1]);
      if (!ok) bare.push(`${file}: ${names.slice(0, 80)}`);
    }
  }
  assert.ok(checked > 250, String(checked));
  assert.deepEqual([...new Set(bare)], []);
});
