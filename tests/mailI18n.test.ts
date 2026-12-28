import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { localizeMail, tm, MAIL_TEXT_ROWS } from '../src/shared/mailI18n.ts';
import { addPvpCombatReportToMailbox, addScoutReportToMailbox } from '../src/shared/mailboxStore.ts';
import { GIFT_CODE_CATALOG } from '../src/shared/giftCodeStore.ts';
import { volcanoDefenseMail } from '../src/server/serverReports.ts';
import { siegeAbortMail, siegeAttackerMail, siegeDefenderMail } from '../src/server/structureReports.ts';
import { NEST_SPOTS } from '../src/shared/nestSpots.ts';

// Deutsche Spuren, die in einem uebersetzten Bericht nicht mehr vorkommen duerfen (Namen sind hier absichtlich neutral).
const GERMAN = /[äöüß„]|\b(der|die|das|und|bei|von|du|hat|dein|deine|Sieg|Niederlage|Angreifer|Verteidiger|Sammelstelle|Beute|Barrikade|Schwadron|Angriff|Siedlung|Fleisch|Holz|Stein|Fell|Gefecht|Kampf\w*)\b/;

function germanLeft(mail: unknown, path = ''): string[] {
  if (typeof mail === 'string') return /(title|sender|summary|body|ruleSummary|label|role|roundLogs\.\d+|name)$/.test(path) && GERMAN.test(mail) ? [`${path}: ${mail}`] : [];
  if (!mail || typeof mail !== 'object') return [];
  return Object.entries(mail).flatMap(([k, v]) => (k === 'heroes' ? [] : germanLeft(v, `${path}.${k}`)));
}

const base = { attackerName: 'Alpha', defenderName: 'Beta', coordinates: { x: 5, y: 6 }, attackerInjured: 3, attackerFallen: 1, defenderInjured: 2, defenderFallen: 0, createdAt: 1 };

function reports() {
  const list: unknown[] = [];
  for (const battleType of ['settlement', 'resource_node'] as const)
    for (const role of ['attacker', 'defender'] as const)
      for (const victory of [true, false])
        list.push(addPvpCombatReportToMailbox({ ...base, battleType, role, victory, barricadeLevel: victory ? 3 : 0, defenderInfirmaryCap: 12 }));
  for (const resultNote of [
    'Sammelstelle „X“ erobert', 'Angriff auf „X“ abgewehrt', 'Sammelstelle „X“ erfolgreich verteidigt', 'Von Sammelstelle „X“ vertrieben',
    'Sammelstelle „X“ erobert (Trupp sammelt 40 Holz)', 'Siedlungs-Barrikade durchbrochen', 'An der feindlichen Siedlungs-Barrikade abgewehrt', 'Allianz-Rally gegen „X“ abgeschlossen',
  ]) list.push(addPvpCombatReportToMailbox({ ...base, battleType: 'rally', role: 'attacker', victory: true, resultNote }));
  list.push(addPvpCombatReportToMailbox({ ...base, battleType: 'settlement', role: 'attacker', victory: true, attackerName: 'Alpha (Allianz-Rally)', lootResources: { meat: 50, wood: 20, stone: 1, fur: 2 } }));
  list.push(addScoutReportToMailbox({ targetName: 'Beta', coordinates: { x: 5, y: 6 }, createdAt: 1 } as any));
  for (const nest of [false, true]) for (const won of [true, false]) list.push(volcanoDefenseMail({ battleId: 'b', attackerTribeName: 'Alpha', attackerPower: 10, defenderPower: 5, attackerWon: won, defenderWounded: { slinger: 1, clubman: 0, dinorider: 0 }, timestamp: 1 } as any, nest));
  for (const g of Object.values(GIFT_CODE_CATALOG)) list.push({ title: g.title, sender: g.sender, summary: g.summary, body: g.body, rewards: { items: g.items || [] } });
  const siegeAttack: any = { attackId: 'x', attackerName: 'Alpha', defenderName: 'Totempfahl (Beta)', arrivesAt: 1, structure: { allianceId: 'B', allianceName: 'Beta', kind: 'totem' } };
  for (const kind of ['totem', 'hq', 'hq2']) for (const [won, destroyed] of [[true, false], [true, true], [false, false]]) {
    const a = { ...siegeAttack, structure: { ...siegeAttack.structure, kind } };
    const r: any = { won, destroyed, attackerPower: 500, defenderPower: 300, hpDamage: 120, hpAfter: 900, attackerLost: { slinger: 5, clubman: 0, dinorider: 0 }, attackerFallen: { slinger: 2, clubman: 0, dinorider: 0 } };
    list.push(siegeAttackerMail(a, r), siegeDefenderMail(a, r, 'u', { slinger: 3, clubman: 0, dinorider: 0 }), siegeAbortMail(a));
  }
  list.push({
    title: 'Allianz-Verstärkung: Beta', sender: 'Allianz-Kriegsrat',
    body: 'Dein Verstärkungstrupp (12 Einheiten, Kampfkraft 300) hat die verbündete Siedlung von Beta bei [X:5 Y:6] verstärkt und kehrt nun in deine Siedlung zurück.',
  });
  return list;
}

test('alle Systemberichte lassen sich vollstaendig uebersetzen', () => {
  const left = reports().flatMap((m) => germanLeft(localizeMail(m as any, 'en')));
  assert.deepEqual([...new Set(left)], []);
});

test('Meldung zum eroberten Dinonest und Absender der Berichte werden uebersetzt', () => {
  assert.equal(tm('Nest-Wache', 'en'), 'Nest Watch');
  for (const spot of NEST_SPOTS) {
    const text = tm(`🥚 Stamm „Alpha“ hat das ${spot.name} eingenommen!`, 'en');
    assert.match(text, /^🥚 Tribe “Alpha” has taken the \w+ dino nest!$/);
  }
});

test('Namen, Zahlen und Koordinaten bleiben, Deutsch bleibt unveraendert', () => {
  const mail = volcanoDefenseMail({ battleId: 'b', attackerTribeName: 'Feuerklan', attackerPower: 5000, defenderPower: 3000, attackerWon: true, defenderWounded: { slinger: 6, clubman: 0, dinorider: 0 }, timestamp: 1 } as any);
  const fr = localizeMail(mail, 'fr');
  for (const part of ['Feuerklan', '5.000', '3.000', '6 ']) assert.ok(fr.body.includes(part), part);
  assert.equal(fr.id, mail.id);
  assert.deepEqual(localizeMail(mail, 'de'), mail);
  assert.equal(tm('Völlig unbekannter Text', 'en'), 'Völlig unbekannter Text');
});

test('jede Zeile hat alle 8 Sprachen mit denselben Platzhaltern', () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const row of MAIL_TEXT_ROWS) {
    assert.equal(row.length, 8, row[0]);
    for (const cell of row) assert.equal(holes(cell), holes(row[0]), `${row[0]} -> ${cell}`);
    assert.ok(row.every(Boolean), row[0]);
  }
});

test('jede Beschriftung im Postfach steht in der Tabelle', () => {
  const known = new Set(MAIL_TEXT_ROWS.map((r) => r[0]));
  const missing: string[] = [];
  let count = 0;
  for (const f of ['MailboxDrawer', 'MailboxCombatReportView', 'MailboxScoutReportView', 'ChatSharedReportCard'])
    for (const m of fs.readFileSync(`src/components/${f}.tsx`, 'utf8').matchAll(/\btm\(\s*'([^']+)'/g)) {
      count++;
      if (!known.has(m[1])) missing.push(m[1]);
    }
  assert.ok(count > 40, String(count));
  assert.deepEqual(missing, []);
});

test('Ein Symbol vor dem Text stört die Übersetzung nicht', () => {
  assert.equal(tm('🥚 Dinonest Nordwest', 'en'), '🥚 Northwest dino nest');
  assert.equal(tm('⚔️ → Dinonest Südost', 'en'), '⚔️ → ' + tm('Dinonest Südost', 'en'), 'auch mehrere Zeichen');
  assert.equal(tm('🥚 Stamm „Lea“ hat das Dinonest Nordwest eingenommen!', 'en'), '🥚 Tribe “Lea” has taken the Northwest dino nest!', 'eigene Zeilen mit Symbol gehen vor');
  assert.equal(tm('🥚 Unbekanntes', 'en'), '🥚 Unbekanntes');
});

test('Beschriftungen mit „ · “: jeder Teil wird für sich übersetzt, eigene Zeilen gehen vor', () => {
  assert.equal(tm('St. 5 · 5/5', 'zh'), '5级 · 5/5', 'die Stufe gilt nur für ihren Teil');
  assert.equal(tm('Barrikade · Ruhig · Unbekanntes', 'en'), 'Barricade · Quiet · Unbekanntes');
  assert.equal(tm('20 Kn · 5 Gold', 'en'), '20 bones · 5 gold');
});

test('Eine Zahl am Satzende nimmt den Punkt nicht mit', () => {
  assert.equal(tm('Erfordert Späher-Posten Stufe 3.', 'ko'), '정찰 초소 3레벨이 필요합니다.');
  assert.equal(tm('Unbekanntes Gebäude Stufe 3.', 'ko'), 'Unbekanntes Gebäude Stufe 3.', 'lieber ganz deutsch als halb übersetzt');
  assert.equal(tm('St. 5', 'en'), 'Lv. 5');
  assert.equal(tm('Kampfkraft 1.234,5k', 'en'), 'Power 1.234,5k');
});
