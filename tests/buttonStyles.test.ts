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

/** Teilt eine Auswahl an den Kommas, die nicht in Klammern stehen. */
function splitSelectors(text: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && !depth) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Alle Regeln mit Fläche oder Rahmen: jeweils die Klassen, die ein Element dafür selbst tragen muss (ohne Antippen, Überfahren, Gesperrt). */
function lookRules(styles: string): string[][] {
  const classes = (s: string) => [...s.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const rules: string[][] = [];
  for (const [, selectors, body] of styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/(^|[;\s])(background(-color|-image)?|border(-color)?|box-shadow)\s*:\s*(?!none|transparent|0\b)/.test(body)) continue;
    for (const selector of splitSelectors(selectors)) {
      let depth = 0;
      let last = '';
      for (const c of selector) {
        if (c === '(') depth++;
        if (c === ')') depth--;
        if (!depth && /[\s>+~]/.test(c)) last = '';
        else last += c;
      }
      if (/::|:(hover|active|focus|focus-visible|disabled|checked)/.test(last.replace(/:not\([^)]*\)/g, ''))) continue;
      const own = classes(last.replace(/:(is|not|has|where)\([^)]*\)/g, ''));
      const either = last.match(/:is\(([^)]*)\)/);
      for (const alt of either ? splitSelectors(either[1]) : ['']) rules.push([...own, ...classes(alt)]);
    }
  }
  return rules.filter((r) => r.length);
}

test('Jeder Knopf hat eine Fläche oder einen Rahmen und sieht nicht aus wie normaler Text', () => {
  const styles = readdirSync('src/styles').map((f) => readFileSync(`src/styles/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const looks = lookRules(styles);
  // Bewusst ohne Fläche: Rückweg mit Pfeil, die ganze Karte „Nächstes Ziel“ samt ihrem ×, Rahmen liegt innen (Heldenwahl, Kopf mit Namen)
  const allowed = [/back-inline-btn|flex-1 min-w-0 text-left|text-base leading-none|^text-left$|hud-profile-meta/,
    // Reiter in einer gemeinsamen Leiste, der gewählte ist hervorgehoben
    /^(sheet-tab-btn|mode-lg-btn|volc-tab-btn|tab-btn)$/,
    // Die Fläche kommt immer dazu: Farbe der Seltenheit, PvP oder Dino, bereit oder abgeholt
    /^(rk-gear-tile( gm-bottom-slot)? is-|skill-up-btn|vip-daily-claim-btn)$/];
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
      const own = new Set(names.split(/\s+/));
      const ok = looks.some((need) => need.every((n) => own.has(n))) || /(^|[\s'"`:])(bg-|border|underline)/.test(raw!)
        || allowed.some((a) => a.test([...own].join(' '))) || /style=[\s\S]*(background|border)/.test(m[1]);
      if (!ok) bare.push(`${file}: ${names.slice(0, 80)}`);
    }
  }
  assert.ok(checked > 250, String(checked));
  assert.deepEqual([...new Set(bare)], []);
});
