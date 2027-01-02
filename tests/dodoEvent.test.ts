import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DODO_CONFIG,
  DODO_REWARD,
  canStartDodo,
  dodoActive,
  dodoJoinCheck,
  dodoMaxLevel,
  dodoPersonalReward,
  dodoPower,
  dodoRewardRows,
  dodoTarget,
  injuriesOnly,
  ownDodoRally,
  recordDodoDamage,
  registerDodoRally,
  startDodo,
} from '../src/shared/dodoEvent.ts';

const H = 3_600_000;
const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const nest = (level = 1) => ({ tileX: 50, tileY: 60, level });

test('Konfiguration: 30 Minuten Dauer, 47 Stunden Pause, Dodo-Stufe höchstens Nest-Stufe mal 2', () => {
  assert.equal(DODO_CONFIG.durationMs, 30 * 60_000);
  assert.equal(DODO_CONFIG.cooldownMs, 47 * H);
  assert.equal(dodoMaxLevel(1), 2);
  assert.equal(dodoMaxLevel(5), 10);
  assert.ok(dodoPower(2) > dodoPower(1));
});

test('Start: nur R4/R5, Nest muss stehen, nicht doppelt, Pause nach dem Ende', () => {
  const a = { nest: nest(), dodo: null };
  assert.equal(canStartDodo(a, 3, T0).ok, false);
  assert.equal((canStartDodo(a, 3, T0) as any).code, 'no_rank');
  assert.equal((canStartDodo({ nest: null, dodo: null }, 5, T0) as any).code, 'no_nest');
  assert.equal(canStartDodo(a, 4, T0).ok, true);
  assert.equal(canStartDodo(a, 5, T0).ok, true);
  const s = startDodo(a, T0);
  assert.equal((canStartDodo({ nest: nest(), dodo: s }, 5, T0 + 60_000) as any).code, 'already_active');
  const end = s.endsAt;
  assert.equal((canStartDodo({ nest: nest(), dodo: s }, 5, end + 47 * H - 1) as any).code, 'cooldown');
  assert.equal(canStartDodo({ nest: nest(), dodo: s }, 5, end + 47 * H).ok, true);
});

test('startDodo: Fenster 30 Minuten, leere Schadensliste, Stufe auf Nest-Grenze begrenzt, neue Allianz beginnt bei 1', () => {
  const s = startDodo({ nest: nest(1), dodo: null }, T0);
  assert.equal(s.level, 1);
  assert.equal(s.lastStartAt, T0);
  assert.equal(s.endsAt, T0 + 30 * 60_000);
  assert.deepEqual(s.damage, {});
  assert.deepEqual(s.rallies, {});
  assert.ok(dodoActive(s, T0 + 29 * 60_000));
  assert.ok(!dodoActive(s, T0 + 30 * 60_000));
  assert.ok(!dodoActive(null, T0));
  // Stufe 9 gespeichert, Nest nur Stufe 1: begrenzt auf 2
  const capped = startDodo({ nest: nest(1), dodo: { ...s, level: 9, endsAt: 0 } }, T0 + 100 * H);
  assert.equal(capped.level, 2);
});

test('Rallye: nur im Fenster, nur eine eigene gleichzeitig, Mitmachen braucht freie Marschschlange', () => {
  const s = startDodo({ nest: nest(), dodo: null }, T0);
  const ok = { usedQueues: 0, maxQueues: 2 };
  assert.equal(dodoJoinCheck(s, T0 + 1000, ok).ok, true);
  assert.equal((dodoJoinCheck(null, T0, ok) as any).code, 'not_active');
  assert.equal((dodoJoinCheck(s, s.endsAt, ok) as any).code, 'not_active');
  assert.equal((dodoJoinCheck(s, T0, { usedQueues: 2, maxQueues: 2 }) as any).code, 'no_queue');
  const s2 = registerDodoRally(s, 'u1', 'r1');
  assert.equal(s2.rallies.u1, 'r1');
  assert.equal((dodoJoinCheck(s2, T0, ok, true) as any).code, 'rally_running');
  // Ist sie vorbei, darf die nächste los, und die neue ersetzt die alte
  assert.equal(dodoJoinCheck(s2, T0, ok).ok, true);
  assert.equal(registerDodoRally(s2, 'u1', 'r2').rallies.u1, 'r2');
});

test('Eigene Rallye: vorbei ist sie erst, wenn der eigene Trupp wieder zu Hause ist', () => {
  const lead = { playerId: 'u1', joinedAt: T0, claimed: false };
  const r: any = { rallyId: 'r1', leaderId: 'u1', target: { type: 'dodo' }, status: 'gathering', gatherEndsAt: T0 + 60_000, marchDurationMs: 20_000, returnDurationMs: 20_000, participants: [lead], battleResult: null };
  assert.deepEqual(ownDodoRally([r], 'u1', T0), { rally: r, homeAt: T0 + 100_000 });
  assert.equal(ownDodoRally([r], 'u2', T0), null, 'beigetreten ist keine eigene');
  assert.equal(ownDodoRally([{ ...r, target: { type: 'dino_boss' } }], 'u1', T0), null);
  // Ohne Kampfergebnis läuft sie weiter, auch wenn die Zeit um ist
  assert.ok(ownDodoRally([r], 'u1', T0 + 200_000));
  const fought = { ...r, status: 'resolved', battleResult: { returnEndsAt: T0 + 95_000 } };
  assert.equal(ownDodoRally([fought], 'u1', T0 + 94_999)?.homeAt, T0 + 95_000);
  assert.equal(ownDodoRally([fought], 'u1', T0 + 95_000), null);
  assert.equal(ownDodoRally([{ ...fought, participants: [{ ...lead, claimed: true }] }], 'u1', T0 + 81_000), null);
});

test('Belohnungstabelle: lückenlose Spannen, die eigene ist genau eine davon', () => {
  const rows = dodoRewardRows(1);
  assert.equal(rows[0].from, DODO_REWARD.stepDamage);
  rows.forEach((r, i) => assert.equal(r.to, rows[i + 1]?.from ?? null));
  assert.deepEqual(rows[0].reward, dodoPersonalReward(rows[0].from, 1));
  for (const damage of [5_000, 24_999, 25_000, 1_234_567, 9e9]) assert.equal(rows.filter((r) => damage >= r.from && (r.to === null || damage < r.to)).length, 1, String(damage));
});

test('Schaden wird je Spieler summiert, nie negativ, Original bleibt unverändert', () => {
  const s = startDodo({ nest: nest(), dodo: null }, T0);
  const a = recordDodoDamage(s, 'u1', 1500);
  const b = recordDodoDamage(a, 'u1', 700.9);
  const c = recordDodoDamage(b, 'u2', -50);
  assert.equal(c.damage.u1, 2200);
  assert.equal(c.damage.u2 ?? 0, 0);
  assert.deepEqual(s.damage, {});
});

test('Ziel für die Rallye: Typ dodo, Stärke nach Stufe, Ort am Nest, keine Beute', () => {
  const t = dodoTarget('A1', 3, nest(2));
  assert.equal(t.type, 'dodo');
  assert.equal(t.targetId, 'dodo_A1');
  assert.equal(t.level, 3);
  assert.equal(t.power, dodoPower(3));
  assert.equal(t.rewardResources.meat + t.rewardResources.wood + t.rewardResources.stone + t.rewardResources.fur, 0);
  assert.equal(t.x, 50);
  assert.equal(t.y, 60);
});

test('Truppen werden nur verletzt: Tote werden zu Verwundeten, keine Beute', () => {
  const out = injuriesOnly({
    surviving: { slinger: 90, rider: 10, clubber: 0 },
    wounded: { slinger: 7, rider: 1, clubber: 0 },
    dead: { slinger: 3, rider: 0, clubber: 0 },
    loot: { meat: 5, wood: 5, stone: 5, fur: 5 },
  });
  assert.deepEqual(out.dead, { slinger: 0, rider: 0, clubber: 0 });
  assert.deepEqual(out.wounded, { slinger: 10, rider: 1, clubber: 0 });
  assert.deepEqual(out.surviving, { slinger: 90, rider: 10, clubber: 0 });
  assert.deepEqual(out.loot, { meat: 0, wood: 0, stone: 0, fur: 0 });
});

test('Gespeicherter Zustand wird gesäubert: Müll wird verworfen, Zahlen begrenzt', async () => {
  const { cleanDodoState } = await import('../src/shared/dodoEvent.ts');
  assert.equal(cleanDodoState(null), null);
  assert.equal(cleanDodoState('x'), null);
  assert.equal(cleanDodoState({ level: 3 }), null);
  const c = cleanDodoState({ level: -4, lastStartAt: 10, endsAt: 20.7, damage: { a: 5.9, b: -1, c: 'x' }, rallies: { a: 'r1', b: 7, '': 'r' } })!;
  assert.deepEqual(c, { level: 1, lastStartAt: 10, endsAt: 20, damage: { a: 5 }, rallies: { a: 'r1' }, settled: false });
});

import { canSettleDodo, dodoEffectiveTier, dodoTier, settleDodo } from '../src/shared/dodoEvent.ts';
import { epForEvent } from '../src/shared/allianceLevel.ts';

const wh = (n = 0) => ({ meat: n, wood: n, stone: n, fur: n });
const active = (level: number, damage: Record<string, number>) => ({ level, lastStartAt: T0, endsAt: T0 + 30 * 60_000, damage, rallies: { a: 'r1' } });

test('Stufen sind unbegrenzt: je 5000 Schaden eine Stufe, darunter keine', () => {
  assert.equal(DODO_REWARD.stepDamage, 5000);
  assert.equal(dodoTier(0), 0);
  assert.equal(dodoTier(4999), 0);
  assert.equal(dodoTier(5000), 1);
  assert.equal(dodoTier(9999), 1);
  assert.equal(dodoTier(10_000), 2);
  assert.equal(dodoTier(6_170_000), 1234);
});

test('Persönliche Belohnung wächst mit der Stufe und mit der Dodo-Stufe, bleibt unter der Geschenk-Obergrenze', () => {
  assert.equal(dodoPersonalReward(2_500, 1).tier, 0);
  assert.deepEqual(dodoPersonalReward(2_500, 1).items, {});
  const t1 = dodoPersonalReward(5_000, 1);
  const t2 = dodoPersonalReward(10_000, 1);
  const t10 = dodoPersonalReward(50_000, 1);
  assert.ok(t1.resources.meat! > 0 && t1.items.goldenBones! >= 1 && t1.items.heroXp! > 0);
  assert.equal(t2.resources.meat, t1.resources.meat! * 2);
  assert.equal(t10.resources.meat, t1.resources.meat! * 10);
  assert.ok(dodoPersonalReward(5_000, 5).resources.meat! > t1.resources.meat!);
  const huge = dodoPersonalReward(50_000_000_000, 10);
  for (const v of Object.values(huge.resources)) assert.ok(v! <= 1_000_000);
});

test('Hohe Stufen zählen nur noch teilweise, Goldene Knochen sind pro Event begrenzt', () => {
  assert.equal(dodoEffectiveTier(0), 0);
  assert.equal(dodoEffectiveTier(30), 30);
  assert.equal(dodoEffectiveTier(40), 35);
  assert.equal(dodoEffectiveTier(60), 45);
  assert.equal(dodoEffectiveTier(100), 55);
  assert.equal(dodoEffectiveTier(300), 105);
  assert.equal(dodoEffectiveTier(400), 115);
  const t30 = dodoPersonalReward(150_000, 1);
  const t60 = dodoPersonalReward(300_000, 1);
  const t250 = dodoPersonalReward(1_250_000, 1);
  assert.equal(t60.resources.meat, Math.floor(200 * 45));
  assert.ok(t60.resources.meat! < t30.resources.meat! * 2, 'zweite 30 Stufen bringen weniger');
  assert.equal(dodoPersonalReward(5_000, 1).items.goldenBones, 1);
  assert.equal(dodoPersonalReward(15_000, 1).items.goldenBones, 2);
  assert.equal(t30.items.goldenBones, 15);
  assert.equal(t250.items.goldenBones, 20, 'höchstens 20 Knochen');
  assert.equal(dodoPersonalReward(1_250_000, 10).items.goldenBones, 20, 'Dodo-Stufe erhöht die Knochen nicht');
  assert.equal(dodoTier(1_250_000), 250, 'Stufen bleiben unbegrenzt');
  assert.equal(dodoPersonalReward(2_500, 1).items.dodoEssence, undefined);
  assert.equal(dodoPersonalReward(40_000, 1).items.dodoEssence, 12, 'Stufe 8: 1,6 je Stufe');
  assert.equal(dodoPersonalReward(300_000, 1).items.dodoEssence, 72, 'Stufe 60 zählt wie 45');
  assert.equal(dodoPersonalReward(500_000, 1).items.dodoEssence, 88, 'Stufe 100 zählt wie 55: 88');
  assert.equal(t250.items.dodoEssence, 148, 'Stufe 250 zählt wie 92,5');
  assert.equal(dodoPersonalReward(50_000_000, 1).items.dodoEssence, 150, 'höchstens 150');
});

test('Abrechnung erst nach dem Ende, nicht doppelt, erst wenn alle Rallyes ausgewertet sind', () => {
  const s = active(1, {});
  assert.equal(canSettleDodo(s, T0 + 1000, () => 'resolved'), false, 'Fenster läuft noch');
  assert.equal(canSettleDodo(s, s.endsAt, () => 'open'), false, 'Rallye noch offen');
  assert.equal(canSettleDodo(s, s.endsAt, () => 'resolved'), true);
  assert.equal(canSettleDodo(s, s.endsAt, () => 'gone'), true);
  assert.equal(canSettleDodo({ ...s, settled: true }, s.endsAt, () => 'resolved'), false);
  assert.equal(canSettleDodo(null, s.endsAt, () => 'resolved'), false);
});

test('Abrechnung: Stufe je Spieler, Allianz-Belohnung ab Mindestschaden, Lager-Obergrenze, Dodo-Stufe steigt', () => {
  const s = active(1, { a: 17_500, b: 2000, c: 10_000 });
  const r = settleDodo(s, { level: 1 }, wh(100), 1000);
  assert.equal(r.players.a.tier, 3);
  assert.equal(r.players.c.tier, 2);
  assert.equal(r.players.b, undefined, 'ohne Stufe keine Belohnung');
  assert.equal(r.total, 29_500);
  assert.equal(r.allianceReached, true);
  // Lager hat 100, Kapazität 1000: höchstens 900 je Ressource
  assert.equal(r.allianceResources.meat, 900);
  assert.equal(r.ep, epForEvent('dodo', 1));
  assert.ok(r.ep > 0);
  assert.equal(r.state.level, 2);
  assert.equal(r.state.settled, true);
  assert.equal(r.state.damage.a, 17_500, 'Schadensliste bleibt für die Anzeige');
});

test('Abrechnung: zu wenig Gesamtschaden gibt keine Allianz-Belohnung und keinen Stufenanstieg; Stufe bleibt an Nest-Grenze', () => {
  const low = settleDodo(active(1, { a: 7500 }), { level: 1 }, wh(0), 1_000_000);
  assert.equal(low.allianceReached, false);
  assert.equal(low.ep, 0);
  assert.deepEqual(low.allianceResources, {});
  assert.equal(low.state.level, 1);
  assert.equal(low.players.a.tier, 1, 'persönliche Belohnung gibt es trotzdem');
  const capped = settleDodo(active(2, { a: DODO_REWARD.alliance.minTotalDamage }), { level: 1 }, wh(0), 1_000_000);
  assert.equal(capped.state.level, 2, 'Nest Stufe 1 erlaubt höchstens Dodo-Stufe 2');
  const gone = settleDodo(active(1, { a: DODO_REWARD.alliance.minTotalDamage }), null, wh(0), 1_000_000);
  assert.equal(gone.state.level, 2, 'Ohne Nest zählt Nest-Stufe 1');
});

import { dodoNextTier, dodoPhase, dodoRanking } from '../src/shared/dodoEvent.ts';

test('Anzeige: Phase des Events (kein Nest, bereit, läuft, Wartezeit)', () => {
  assert.deepEqual(dodoPhase({ nest: null, dodo: null }, T0), { phase: 'no_nest', remainingMs: 0 });
  assert.deepEqual(dodoPhase({ nest: nest(), dodo: null }, T0), { phase: 'ready', remainingMs: 0 });
  const s = startDodo({ nest: nest(), dodo: null }, T0);
  assert.deepEqual(dodoPhase({ nest: nest(), dodo: s }, T0 + 60_000), { phase: 'active', remainingMs: 29 * 60_000 });
  assert.deepEqual(dodoPhase({ nest: nest(), dodo: s }, s.endsAt), { phase: 'cooldown', remainingMs: 47 * H });
  assert.equal(dodoPhase({ nest: nest(), dodo: s }, s.endsAt + 47 * H).phase, 'ready');
});

test('Anzeige: Rangliste sortiert nach Schaden, bei Gleichstand nach Name der Kennung, mit Stufe', () => {
  const s = { ...startDodo({ nest: nest(), dodo: null }, T0), damage: { b: 12_500, a: 12_500, c: 500, d: 45_000 } };
  const r = dodoRanking(s);
  assert.deepEqual(r.map((x) => x.uid), ['d', 'a', 'b', 'c']);
  assert.deepEqual(r.map((x) => x.rank), [1, 2, 3, 4]);
  assert.equal(r[0].tier, 9);
  assert.equal(r[3].tier, 0);
  assert.deepEqual(dodoRanking(null), []);
});

test('Anzeige: nächste Stufe und fehlender Schaden', () => {
  assert.deepEqual(dodoNextTier(0), { tier: 0, nextAt: 5000, missing: 5000 });
  assert.deepEqual(dodoNextTier(7500), { tier: 1, nextAt: 10_000, missing: 2500 });
  assert.deepEqual(dodoNextTier(10_000), { tier: 2, nextAt: 15_000, missing: 5000 });
});
