/** Ansicht der Kampfberichte: zeigt, was im Bericht steht, und nichts Erfundenes dazu. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MailboxCombatReportView } from '../src/components/MailboxCombatReportView.tsx';
import type { CombatSideSummary, MailEntry } from '../src/shared/mailboxStore.ts';

const side = (over: Partial<CombatSideSummary>): CombatSideSummary => ({
  name: 'Alpha', allianceTag: null, coordinates: { x: 1, y: 2 }, power: 900, powerLost: 60, squadTotal: 90, fallen: 0, injured: 6, lightlyInjured: 0, survivors: 84,
  heroes: [], troops: { slinger: 90, clubman: 0, dinorider: 0, tier: 1 }, statBonuses: [], ...over,
});
const report = (attacker: Partial<CombatSideSummary> = {}, defender: Partial<CombatSideSummary> = {}): MailEntry => ({
  id: 'srv_gather_1_a_attacker', category: 'combat', title: 'Angreifer Sieg', sender: 'Kriegsrat', summary: '', body: '', createdAt: 1, read: false,
  combatDetail: {
    battleType: 'resource_node', role: 'attacker', victory: true, coordinates: { x: 5, y: 6, label: 'Basalt-Findlinge' }, ruleSummary: 'Regel', roundLogs: [],
    attacker: side(attacker), defender: side({ name: 'Beta', squadTotal: 40, injured: 14, survivors: 26, troops: { slinger: 30, clubman: 10, dinorider: 0, tier: 1 }, ...defender }),
  },
});
const html = (mail: MailEntry) => renderToStaticMarkup(createElement(MailboxCombatReportView, { mail, detail: mail.combatDetail! }));

test('Server-Bericht: keine Zeile „Leicht verletzt“ und keine Stat-Boni, wenn es dazu keine Zahlen gibt', () => {
  const real = html(report());
  assert.doesNotMatch(real, /Leicht verletzt|Stat-Boni/);
  for (const count of [90, 40, 6, 14, 84, 26]) assert.ok(real.includes(`>${count}</span>`), String(count));
});

test('Alter Bericht: was darin gespeichert ist, bleibt zu sehen', () => {
  const row = { unit: 'clubman', stat: 'attack', label: 'Keulen Angriff', valuePct: 12.5 } as never;
  const old = html(report({ lightlyInjured: 3, statBonuses: [row] }, { statBonuses: [row] }));
  assert.match(old, /Leicht verletzt/);
  assert.match(old, /Stat-Boni/);
  assert.match(old, /Keulen Angriff/);
});

test('Truppenbalken: der Angreifer ist rot wie im Kopf, der Verteidiger blau, ohne Soldaten steht es gleich', () => {
  const bars = [...html(report()).matchAll(/bg-(\S+?)"><div class="h-full bg-(\S+?) transition-all" style="width:(\d+)%"/g)].map((m) => m.slice(1));
  // Keulen 0 gegen 10, Reiter 0 gegen 0, Schleuderer 90 gegen 30
  assert.deepEqual(bars, [['sky-500', 'red-600/85', '8'], ['sky-500', 'red-600/85', '50'], ['sky-500', 'red-600/85', '75']]);
});
