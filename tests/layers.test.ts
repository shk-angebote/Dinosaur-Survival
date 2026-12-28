import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Was über was liegt, und welche Regel gewinnt (28.12.2026). */
const read = (p: string) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n');
const css = (file: string) => read(`src/styles/${file}`).replace(/\/\*[\s\S]*?\*\//g, '');
const own = (/@import "\.\/styles\/([^"]+)"/g);
const files = () => [...read('src/index.css').matchAll(own)].map((m) => m[1]);

/** Ebene (z-index) einer Klasse in den Stildateien. */
function level(selector: string): number {
  for (const file of files()) {
    for (const [, sel, body] of css(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const z = sel.split(',').some((s) => s.trim() === selector) && body.match(/z-index:\s*(\d+)/);
      if (z) return Number(z[1]);
    }
  }
  throw new Error(`keine Ebene für ${selector}`);
}
const inTsx = (file: string, pattern: RegExp) => Number(read(`src/components/${file}.tsx`).match(pattern)?.[1] ?? NaN);

test('Kein schwebender Knopf liegt über einem offenen Fenster', () => {
  const windows = ['.sheet-backdrop', '.mp-chat-backdrop', '.vtr-backdrop', '.mp-hub-drawer', '.events-modal-backdrop', '.battle-modal-backdrop', '.title-screen', '.center-modal-backdrop'];
  const lowest = Math.min(...windows.map(level));
  const floating: Record<string, number> = {
    'Griff und Schublade links': inTsx('LeftQueueDrawer', /fixed top-1\/2[^"]*z-\[(\d+)\]/),
    'Nächstes Ziel': inTsx('MissionBar', /mission-bar fixed[^"]*z-\[(\d+)\]/),
    Postfach: inTsx('MailboxDrawer', /zIndex: (\d+)/),
    Online: level('.mp-hub-fab'),
    Rangliste: level('.vtr-trigger'),
  };
  for (const [name, z] of Object.entries(floating)) assert.ok(z < lowest, `${name}: ${z}, unterstes Fenster ${lowest}`);
  // Die ausgeklappte Schublade verdeckt die anderen Knöpfe, nicht umgekehrt
  const { 'Griff und Schublade links': drawer, ...others } = floating;
  assert.ok(drawer > Math.max(...Object.values(others)));
});

test('Die Grundregel für Knöpfe schlägt keine Gestaltung aus den Fenstern (sonst sehen Knöpfe aus wie Text)', () => {
  let found = 0;
  for (const file of files()) {
    // Alles in "@layer base { … }" herausnehmen: Diese Regeln verlieren gegen jede Klasse
    const unlayered = css(file).replace(/@layer base\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, inner) => { found += /(^|\s)button\s*\{/.test(inner) ? 1 : 0; return ''; });
    for (const [, sel, body] of unlayered.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!sel.split(',').some((s) => /^button$/.test(s.trim()))) continue;
      assert.doesNotMatch(body, /(^|;|\s)(background|border|padding|color|font)[a-z-]*\s*:/, `${file}: ${sel.trim()}`);
    }
  }
  assert.equal(found, 1, 'die Grundregel gibt es genau einmal');
});

test('Rollbalken passen zu den dunklen Fenstern, überall', () => {
  const root = css('game.css').match(/(?:^|\})\s*html\s*\{([^{}]*)\}/)?.[1] ?? '';
  assert.match(root, /color-scheme:\s*dark/);
  assert.match(root, /scrollbar-color:\s*rgba?\([^)]+\)\s+transparent/);
  // Schmal, als schwächste Regel: Wer seinen Balken versteckt, versteckt ihn weiter
  assert.match(css('game.css').match(/@layer base\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1] ?? '', /\*\s*\{\s*scrollbar-width:\s*thin/);
});

test('Regeln für schmale Bildschirme gelten auch am PC: Die Spielfläche ist nie breiter als 440 Pixel', () => {
  assert.match(css('game.css'), /\.phone-shell\s*\{[^{}]*max-width:\s*440px/);
  // Eine Breitenregel fragt das ganze Browserfenster ab. Ab 440 Pixeln wäre sie am PC aus, obwohl das Spiel dort genauso schmal ist.
  const tooWide = files().flatMap((file) => [...css(file).matchAll(/@media[^{]*max-width:\s*(\d+)px[^{]*/g)].filter((m) => Number(m[1]) >= 440).map((m) => `${file}: ${m[0].trim()}`));
  assert.deepEqual(tooWide, []);
});

test('Der Browser kann den Spielrahmen nicht verschieben, zum Beispiel wenn die Handy-Tastatur aufgeht', () => {
  // "overflow: hidden" lässt sich vom Browser trotzdem scrollen, "clip" nicht. Alte Browser nehmen die erste Angabe.
  assert.match(css('game.css'), /\.phone-shell\s*\{[^{}]*overflow:\s*hidden;\s*overflow:\s*clip;/);
});

const rule = (selector: string) => css('game.css').match(new RegExp(`(?:^|\\})\\s*${selector.replace(/[.>]/g, '\\$&')}\\s*\\{([^{}]*)\\}`))?.[1] ?? '';

test('In der Mitgliederliste bekommen Name und Werte eine eigene Zeile, die Knöpfe stehen darunter', () => {
  assert.match(rule('.ali-member-row'), /flex-wrap:\s*wrap/);
  assert.match(rule('.ali-member-main'), /flex:\s*1 1 100%/);
  assert.match(rule('.ali-member-controls'), /flex:\s*1 1 100%/);
  assert.match(rule('.ali-rank-select'), /flex:\s*1 1 0/);
});

test('Der gewählte Reiter rückt in die Mitte seiner Leiste (die Leiste ist der Bezugspunkt)', () => {
  assert.match(rule('.swipe-tabs-track'), /position:\s*relative/);
});

test('Lange Beschriftungen brechen um, statt aus ihrem Knopf oder Fenster zu ragen', () => {
  // Knöpfe haben sonst "nowrap". Nebeneinander reicht der Platz dafür nicht (Dino-Fenster, VIP-Fenster).
  for (const selector of ['.btn-row > button', '.vip-open-upgrade-texts']) assert.match(rule(selector), /white-space:\s*normal/, selector);
  // Im Angebot muss lesbar sein, was drin ist: "Bau-Beschleuniger (1 Std.)" statt "Bau-Beschleuniger…"
  assert.match(rule('.offers-reward-name'), /hyphens:\s*auto/);
  assert.doesNotMatch(rule('.offers-reward-name'), /nowrap|ellipsis/);
  // Ein langer Wert („Permanently active“) rutscht in die nächste Zeile, statt den Namen auf Buchstabenbreite zu drücken
  assert.match(rule('.offers-reward-chip'), /flex-wrap:\s*wrap/);
  assert.match(rule('.offers-reward-name'), /flex:\s*1 1 50%/);
  // Die Helden des Vulkantrupps stehen in einer eigenen Zeile und werden alle genannt
  assert.match(rule('.volc-mob-heroes'), /flex:\s*1 1 100%/);
  assert.doesNotMatch(rule('.volc-mob-heroes'), /nowrap|ellipsis/);
});

test('Kampfkraft und VIP-Stand stehen oben in einer Zeile, der Name bekommt den Rest', () => {
  assert.match(rule('.hud-line'), /display:\s*flex/);
  for (const selector of ['.hud-power-bar', '.hud-vip-bar']) assert.match(rule(selector), /flex:\s*0 0 auto/, selector);
  assert.match(rule('.hud-vip-bar span'), /white-space:\s*nowrap/);
  assert.match(rule('.hud-profile-meta'), /flex:\s*1 1 0/);
  assert.match(rule('.hud-profile-meta'), /min-width:\s*0/);
});
