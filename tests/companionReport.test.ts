/** Begleiter und Ausrüstung in den Kampfberichten. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FightCompanions } from '../src/components/FightCompanions.tsx';
import { MailboxCombatReportView } from '../src/components/MailboxCombatReportView.tsx';
import { companionReportHtml } from '../src/game/companionStore.ts';
import { gatherFightMails } from '../src/server/gatherReports.ts';
import { assaultVolcano } from '../src/server/volcanoAssault.ts';
import { garrisonContribution } from '../src/server/economyCombat.ts';
import { cleanCompanionReport, companionReport, fightCompanions, mailCompanions, REPORT_COMPANIONS_PER_SIDE } from '../src/shared/companionReport.ts';
import { activeCompanion, cleanCompanionMarch, COMPANION_IDS, COMPANION_SLOTS, sanitizeCompanions, type CompanionId } from '../src/shared/companionRules.ts';
import { setLanguage } from '../src/shared/i18n.ts';
import { sanitizeMail, MAIL_MAX_CHARS } from '../src/shared/mailSync.ts';
import { mergeContribution } from '../src/shared/volcanoGarrison.ts';
import { rallyReturnMail } from '../src/shared/rallyReport.ts';
import { caveFight, ledger, MIN, NOW } from './fixtures/caveFight.ts';

const T0 = Date.UTC(2027, 0, 10, 12);
const GEAR = Object.fromEntries(COMPANION_SLOTS.map((s) => [s, { tier: 5, level: 20 }]));
const stable = (active: CompanionId, gear: object = GEAR) =>
  sanitizeCompanions({ pets: Object.fromEntries(COMPANION_IDS.map((id) => [id, { unlocked: true, level: 12, stars: 2, gear }])), active });
const march = (id: CompanionId, gear?: object) => activeCompanion(stable(id, gear), T0)!;

test('Der Trupp merkt sich Stufe, Sterne und Ausrüstung, auch über das Speichern hinweg', () => {
  const m = march('wolf', { collar: { tier: 2, level: 3 } });
  assert.deepEqual(companionReport(m), { id: 'wolf', skill: false, level: 12, stars: 2, skin: 'natural', gear: { collar: { tier: 2, level: 3 } } });
  assert.deepEqual(cleanCompanionMarch(JSON.parse(JSON.stringify(m))), m);
  assert.equal(companionReport(undefined), undefined);
  assert.equal(companionReport({ id: 'wolf', skill: false, bonus: {} }), undefined, 'Trupp von vor der Umstellung');
});

test('Liste: je Spieler einer, der eigene zuerst, nie zu groß fürs Postfach', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ uid: `u${i}`, name: 'N'.repeat(28), companion: march('bear') }));
  const all = fightCompanions([...many, many[0]], [{ uid: 'd', name: 'D' }]);
  assert.equal(all.length, 40);
  const { companions } = mailCompanions(all.map((c) => (c.uid === 'u39' ? { ...c, name: 'ich' } : c)), 'u39');
  assert.equal(companions!.length, REPORT_COMPANIONS_PER_SIDE);
  assert.equal(companions![0].name, 'ich');
  const both = mailCompanions(fightCompanions(many, many), 'u0').companions!;
  const mail = { id: 'x', category: 'combat', title: 't', body: 'b', createdAt: 1, companions: both };
  assert.ok(sanitizeMail(mail), 'das Postfach nimmt ihn an');
  assert.ok(JSON.stringify(mail).length < MAIL_MAX_CHARS / 2);
  assert.deepEqual(mailCompanions([], 'x'), {});
});

test('Dino-Höhle: Angreifer und Besatzung sehen beide Begleiter', () => {
  const w = caveFight();
  w.ledgers.get('a1').companions = stable('mammoth');
  w.ledgers.get('b1').companions = stable('raptor');
  w.hold('cave_west', { a1: 100, a2: 100 });
  w.mails.length = 0;
  const attack = w.sent('b1', 'cave_west', 300, NOW + 5 * MIN);
  w.tick(attack.arrivesAt);
  for (const uid of ['a1', 'a2', 'b1']) {
    assert.deepEqual(w.mailsOf(uid)[0].companions!.map((c: any) => [c.side, c.name, c.id]), [['attacker', 'Stamm b1', 'raptor'], ['defender', 'Stamm a1', 'mammoth']], uid);
  }
});

test('Vulkan und Nest: Die Besatzung behält ihren Begleiter, Nachschub ohne Begleiter nimmt ihn mit dem Zuschlag weg', () => {
  const l = ledger(100);
  const part = (uid: string, companions?: object) => garrisonContribution({ ...l, companions } as any, { uid, name: uid, heroIds: [], heroNames: [], troops: { slinger: 50, clubman: 0, dinorider: 0 } }, 0, true, T0);
  const v: any = { holderUid: 'd', garrisonPower: 1, contributions: [part('d', stable('bear'))], recentBattles: [] };
  const fight = assaultVolcano(v, [part('a', stable('wolf'))], { leaderUid: 'a', side: { key: 'u:a', name: 'a' } as any, capacity: 100, lossFactorOf: () => 1, rand: () => 0.5, nowMs: T0 });
  assert.deepEqual(fight.companions.map((c) => [c.side, c.uid, c.id]), [['attacker', 'a', 'wolf'], ['defender', 'd', 'bear']]);
  assert.equal(v.contributions[0].companion.id, 'wolf');
  const [merged] = mergeContribution(v.contributions, part('a'));
  assert.equal('companion' in merged, false);
  assert.equal(merged.vipPct, part('a').vipPct);
});

test('Sammelstelle: Die Begleiter stehen bei ihrer Seite', () => {
  const side = (uid: string, won: boolean, companion?: object) => ({ uid, ledger: ledger(100), job: { id: uid, resource: 'wood', level: 1, amount: 0, heroIds: [], troops: { slinger: 5, clubman: 0, dinorider: 0 }, squadPower: 1, companion, contest: { won, ownPower: 1, lost: { slinger: 0, clubman: 0, dinorider: 0 } } } });
  const mails = gatherFightMails({ node: { resource: 'wood', level: 1, xPct: 1, yPct: 1 }, atMs: T0, attacker: side('a', true, march('wolf')), defender: side('b', false) } as any, (name) => ({ name, tile: { x: 1, y: 1 } }));
  for (const { mail } of mails) {
    assert.equal(mail.combatDetail!.attacker.companion!.id, 'wolf');
    assert.equal('companion' in mail.combatDetail!.defender, false);
  }
  const html = renderToStaticMarkup(createElement(MailboxCombatReportView, { mail: mails[0].mail, detail: mails[0].mail.combatDetail! }));
  assert.match(html, /Wolf/);
  assert.equal(html.match(/companion-gear"/g)?.length, 6);
});

test('Rallye: Boss-Bericht zeigt die Begleiter der Teilnehmer, ohne Kampf keinen', () => {
  const troops = { slinger: 10, rider: 0, clubber: 0 };
  const p = (playerId: string, companion?: object) => ({ playerId, name: playerId, troops, totalTroops: 10, power: 10, joinedAt: T0, companion });
  const zero = { slinger: 0, rider: 0, clubber: 0 };
  const outcome: any = { surviving: troops, wounded: zero, dead: zero, loot: {} };
  const rally = (result: object = {}): any => ({
    rallyId: 'r', leaderId: 'lea', target: { type: 'dino_boss', targetName: 'Alpha', x: 1, y: 1 }, createdAt: T0, gatherEndsAt: T0 + 1000, marchDurationMs: 1, returnDurationMs: 1,
    participants: [p('lea', march('wolf')), p('max', march('bear'))], battleResult: { victory: true, totalRallyPower: 1, targetPower: 1, battleTimestamp: T0, returnEndsAt: T0, participantOutcomes: {}, ...result },
  });
  const r = rally();
  assert.deepEqual(rallyReturnMail(r, r.participants[1], outcome).companions!.map((c) => [c.name, c.id]), [['max', 'bear'], ['lea', 'wolf']]);
  const missed = rally({ missed: true });
  assert.equal(rallyReturnMail(missed, missed.participants[0], outcome).companions, undefined);
  const nest = rally({ companions: fightCompanions([{ uid: 'lea', name: 'lea', companion: march('wolf') }], [{ uid: 'x', name: 'Feind', companion: march('boar') }]) });
  assert.deepEqual(rallyReturnMail(nest, nest.participants[0], outcome).companions!.map((c) => c.side), ['attacker', 'defender']);
});

test('Anzeige: sechs Plätze mit Farbe und Stufe, leere sind leer; Untergeschobenes aus geteilten Berichten wird nicht eingesetzt', () => {
  const html = companionReportHtml({ ...companionReport(march('wolf', { collar: { tier: 2, level: 3 } })), skill: true });
  assert.match(html, /Halsband: Blau \+3/);
  assert.equal(html.match(/is-empty/g)?.length, 5);
  assert.match(html, /Heulen des Rudels/);
  const evil = '"><img src=x onerror=alert(1)>';
  assert.equal(companionReportHtml({ id: evil }), '');
  assert.equal(companionReportHtml(null), '');
  const dirty = companionReportHtml({ id: 'wolf', skin: evil, level: evil, stars: 1e9, gear: { collar: { tier: 99, level: evil }, [evil]: { tier: 1 } } });
  assert.doesNotMatch(dirty, /onerror/);
  assert.deepEqual(cleanCompanionReport({ id: 'wolf', stars: 1e9 }), { id: 'wolf', skill: false, level: 1, stars: 5, skin: 'natural', gear: {} });
  const owner = renderToStaticMarkup(createElement(FightCompanions, { list: [{ side: 'attacker', name: evil, ...companionReport(march('wolf'))! }] }));
  assert.doesNotMatch(owner, /<img src=x/);
  setLanguage('en');
  assert.match(companionReportHtml(companionReport(march('wolf', {}))), /Collar: empty/i);
  setLanguage('de');
});
