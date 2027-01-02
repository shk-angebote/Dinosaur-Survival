import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cut, fn, source } from './fixtures/gameRuntime';

const read = (p: string) => readFileSync(p, 'utf8');
const css = () => read('src/styles/overlap.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

test('Die Regeln gegen Überlappung werden zuletzt geladen', () => {
  const index = read('src/index.css');
  assert.ok(index.indexOf('overlap.css') > index.indexOf('hud.css'));
});

test('Der laufende Bau steht nur beim Pfeil links: keine Bauleiste unten, keine Bau-Karten oben', () => {
  const runtime = read('src/game/gameRuntime.js');
  assert.doesNotMatch(read('src/game/gameShellMarkup.ts') + runtime, /villageQueueBar|btnQueue(Free|Sapphire)Finish/);
  assert.doesNotMatch(runtime, /title: `(Ausbau gestartet|Baufortschritt|Fast fertig)/);
  // Einzige Ausnahme: Beschleuniger zu viel eingesetzt, dann nennt die Karte die Rückerstattung
  assert.equal(runtime.split("title: 'Ausbau abgeschlossen'").length - 1, 1);
  // Gratis fertig und Saphire bleiben im Gebäudefenster, beide Bauschleifen in der Schublade
  assert.match(runtime, /data-action="free-build"/);
  assert.match(runtime, /data-sapphire-speedup="build:/);
  assert.match(read('src/components/LeftQueueDrawer.tsx'), /onOpenSpeedup\('build', activeBuild2\.buildingId\)/);
});

test('Der Online-Knopf verdeckt keine Leisten und keine letzte Heldenkarte', () => {
  assert.match(css(), /\.wm-teleport-bar\.visible[^{]*\.mp-hub-fab \{ display: none/);
  assert.match(css(), /:has\(\.mp-hub-fab\) :is\(\.tab-scroll, \.hl-scroll-body\) \{ padding-bottom: \d+px/);
});

test('Dorf-Meldungen stehen unter dem Kasten „Nächstes Ziel“, nicht dahinter', () => {
  const [, top] = css().match(/body:has\(\.mission-bar\) \.village-notify-bar \{ top: (\d+)px/) ?? [];
  // Der Kasten endet mit zwei Zeilen Text 80 px unter dem oberen Rand des Dorfs
  assert.ok(Number(top) >= 84, `top: ${top}`);
  assert.match(read('src/components/MissionBar.tsx'), /className="mission-bar /);
});

test('Griff und Schublade links verschwinden, solange ein Kartenfenster offen ist', () => {
  // Das Infofenster der Sammelstellen liegt im Spielrahmen (Ebene 36), der Griff außerhalb davon (Ebene 45)
  assert.match(css(), /body:has\(\.wm-node-info-popup\.visible\) \.queue-drawer \{ display: none/);
  assert.match(read('src/components/LeftQueueDrawer.tsx'), /className="queue-drawer fixed /);
});

test('Texte des Spiels brechen um, statt mitten im Wort zu enden', () => {
  // Abgeschnitten wird nur, was der Spieler selbst schreibt (Namen) oder was beim Antippen ganz aufgeht (Nachrichtenliste)
  const allowed: Record<string, number> = {
    'ChatSharedReportCard.tsx': 2, 'MailboxCombatReportView.tsx': 2, 'MailboxDrawer.tsx': 2, 'PlayerProfileModal.tsx': 1, 'RallyBonusModal.tsx': 1, 'WorldPlayerTargetModal.tsx': 2,
  };
  const cut = Object.fromEntries(readdirSync('src/components', { recursive: true }).map(String).filter((f) => f.endsWith('.tsx'))
    .map((f) => [f, (read(`src/components/${f}`).match(/\b(?:truncate|line-clamp-\d)\b/g) ?? []).length] as const).filter(([, n]) => n > 0));
  assert.deepEqual(cut, allowed);
});

test('Fenster in der Mitte (Einstellungen, VIP, Tagesbelohnung) sind nie höher als der Bildschirm und lassen sich rollen', () => {
  const css = readFileSync('src/styles/game.css', 'utf8').replace(/\s+/g, ' ');
  const rule = css.match(/\.center-modal \{([^}]*)\}/)![1];
  assert.match(rule, /max-height: 100%/);
  assert.match(rule, /overflow-y: auto/);
  // Kein Inhalt wird zusammengedrückt, und „Zurück ins Lager“ bleibt beim Rollen immer sichtbar
  assert.match(css, /\.center-modal > \* \{ flex-shrink: 0/);
  assert.match(css, /\.center-modal > #btnCloseCenterModal \{ position: sticky; bottom: 0/);
});

test('Ein neues Fenster beginnt oben, dasselbe Fenster behält beim Neuzeichnen seinen Rollstand', () => {
  const open = new Set<string>();
  const content = {
    scrollTop: 0,
    title: '',
    set innerHTML(html: string) { this.title = html; },
    querySelector() { return this.title ? { textContent: this.title } : null; },
  };
  const page = { centerModalBackdrop: { classList: { add: (c: string) => open.add(c), contains: (c: string) => open.has(c), remove: (c: string) => open.delete(c) } }, centerModalContent: content };
  const show = new Function('document', `let activeSpeedupModal = null; ${fn('openCenterModal')} return openCenterModal;`)({ getElementById: (id: keyof typeof page) => page[id] });
  content.scrollTop = 200; // Rest vom letzten Fenster
  show('Einstellungen');
  assert.equal(content.scrollTop, 0);
  content.scrollTop = 150;
  show('Einstellungen');
  assert.equal(content.scrollTop, 150);
  show('Tagesbelohnung');
  assert.equal(content.scrollTop, 0);
});

test('Auch in den alten Fenstern wird nur gekürzt, was Spieler geschrieben haben, dazu die Zahlen im Kopf', () => {
  const allowed = new Set([
    // Namen und Nachrichten von Spielern und Allianzen
    'hud-tribe-name', 'mp-chat-preview-line', 'mp-world-row-name', 'ali-title', 'events-terr-rank-copy', 'rank-name', 'prof-name',
    // Zahlen in der Kopfleiste, dort ist die Breite fest
    'res-rate', 'hud-power-val',
    // Kurzname des Helden unter seinem Bild
    'hunt-slot-name', 'battle-hero-name',
    // Unsichtbares Kasernen-Fenster
    'vtr-primary-btn',
  ]);
  const code = [read('src/game/gameRuntime.js'), read('src/game/gameShellMarkup.ts'), ...readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.tsx')).map((f) => read(`src/${f}`))].join('\n');
  const cut = readdirSync('src/styles').flatMap((file) =>
    [...read(`src/styles/${file}`).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*text-overflow: ellipsis/g)].flatMap((m) => m[1].match(/\.[\w-]+/g)!.slice(-1).map((c) => c.slice(1))));
  const wrong = [...new Set(cut)].filter((name) => !allowed.has(name) && new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code));
  assert.deepEqual(wrong, []);
  // Auch nicht direkt am Element
  assert.doesNotMatch(code, /text-overflow:|textOverflow/);
});

test('Kopfzeilen mit zwei Texten brechen um, statt aus dem Kasten zu ragen; drei Reiter stehen in einer Reihe', () => {
  const css = read('src/styles/game.css').replace(/\s+/g, ' ');
  const title = css.match(/\.queue-title \{([^}]*)\}/)![1];
  assert.match(title, /flex-wrap: wrap/);
  assert.doesNotMatch(title, /nowrap;/);
  const tabs = css.match(/\.sheet-tabs \{([^}]*)\}/)![1];
  assert.match(tabs, /grid-auto-flow: column/);
  assert.match(tabs, /grid-auto-columns: minmax\(0, 1fr\)/);
});

test('Ausrüstungsfenster: Die Pfeile zum nächsten Teil verdecken keinen Text', () => {
  const game = read('src/styles/game.css').replace(/\r/g, '');
  const rule = (sel: string) => game.match(new RegExp(`(?:^|\\n)${sel.replace(/\./g, '\\.')}(?:,[^{]*)? \\{([^}]*)\\}`))![1];
  const px = (sel: string, prop: RegExp) => Number(rule(sel).match(new RegExp(`(?:^|\\s)${prop.source}`))![1]);
  // Beide stehen am Rand des Fensters: So weit reichen sie hinein …
  const reach = px('.gm-side-nav', /width: (\d+)px/) + px('.gm-side-nav.left', /left: (-?\d+)px/);
  assert.equal(px('.gm-side-nav.left', /left: (-?\d+)px/), px('.gm-side-nav.right', /right: (-?\d+)px/));
  // … und so weit innen beginnt der Text in jedem Teil des Fensters
  const body = px('.gm-white-dialog', /border: (\d+)px/) + px('.gm-dialog-body', /padding: \d+px (\d+)px/);
  for (const [sel, inset] of [['.gm-sec-title', /padding: 0 (\d+)px/], ['.gm-stats-box', /padding: \d+px (\d+)px/], ['.gm-enhance-stat-card', /padding: \d+px (\d+)px/]] as const) {
    assert.ok(body + px(sel, inset) >= reach, `${sel}: ${body + px(sel, inset)} < ${reach}`);
  }
});

test('Schmiede: Die Beschriftungen unter den zwei Feldern laufen nicht ineinander', () => {
  const caption = read('src/styles/game.css').match(/\.gm-req-caption \{([^}]*)\}/)![1];
  assert.doesNotMatch(caption, /nowrap/);
  assert.match(caption, /width: \d+px/);
});

test('Nach dem Öffnen mehrerer Kisten ist jedes Teil zu sehen', () => {
  const drops = Array.from({ length: 10 }, (_, i) => ({ rarity: 'blue', stat: `+${i} KK` }));
  const html = new Function('lastGearDrops', 't', 'getGearItemDisplayName', `${cut("    let dropsHtml = '';", '\n            }\n')} return dropsHtml;`)(drops, String, () => 'Teil') as string;
  assert.equal(html.match(/hd-drop-chip/g)?.length, 10);
});

test('Der rote Punkt sitzt an seinem Knopf und nicht am Rand des Fensters', () => {
  const css = read('src/styles/game.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
  const buttons = [...source.matchAll(/<button\b[^>]*?class="([^"]+)"(?:(?!<button)[\s\S])*?<span class="hl-dot-badge">/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, ' ').trim().split(/\s+/));
  assert.ok(buttons.length >= 4, String(buttons.length));
  const loose = buttons.filter((names) => !names.some((n) => new RegExp(`\\.${n}(?:, [^{]*)? \\{[^}]*position: relative`).test(css)));
  assert.deepEqual(loose, []);
});
