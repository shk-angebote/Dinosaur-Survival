import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPreviewPayload } from '../src/shared/worldPreview.ts';

const NOW = 1_000_000;

test('Welt-Vorschau: Siedlungen werden zu fremden Dörfern (Mitte des 6x6-Feldes)', () => {
  const p = buildPreviewPayload(
    { settlements: [{ uid: 'u1', tileX: 100, tileY: 200, bonfireLevel: 7, tribeName: 'Alpha', shieldUntil: NOW + 5000 }] },
    { openZones: ['start'] as never },
    NOW
  );
  assert.equal(p.settlements.length, 1);
  const s = p.settlements[0];
  assert.equal(s.id, 'u1');
  assert.equal(s.isOwn, false);
  assert.equal(s.wx, 103);
  assert.equal(s.wy, 203);
  assert.equal(s.bonfireLevel, 7);
  assert.equal(s.tribeName, 'Alpha');
  assert.equal(s.shieldUntil, NOW + 5000);
  assert.deepEqual(p.openZones, ['start']);
});

test('Welt-Vorschau: nichts Eigenes – keine Geister, keine Märsche', () => {
  const p = buildPreviewPayload({ settlements: [] }, null, NOW);
  assert.equal(p.teleportGhost.active, false);
  assert.equal(p.allianceBuildGhost?.active, false);
  assert.deepEqual(p.marches, []);
  assert.deepEqual(p.nodes, []);
  assert.deepEqual(p.dinos, []);
  assert.equal(p.openZones, undefined);
});

test('Welt-Vorschau: Allianz-Bauwerke und Sammelstellen der Allianzen', () => {
  const p = buildPreviewPayload(
    {
      alliances: [
        {
          allianceId: 'a1',
          tag: 'TAG',
          emblemColor: '#123456',
          hq: { tileX: 10, tileY: 20 },
          hq2: { tileX: 50, tileY: 60 },
          totems: [{ totemId: 't1', tileX: 30, tileY: 40 }],
        },
      ],
      allianceNodes: [{ nodeId: 'n1', resource: 'wood', tileX: 5, tileY: 6, ownerEmblemColor: '#abcdef' }],
    },
    null,
    NOW
  );
  const byId = Object.fromEntries((p.allianceStructures ?? []).map((a) => [a.id, a]));
  assert.equal(byId['hq:a1'].kind, 'hq');
  assert.equal(byId['hq:a1'].wx, 10.5);
  assert.equal(byId['hq:a1'].fieldSize, 35);
  assert.equal(byId['hq2:a1'].wy, 60.5);
  assert.equal(byId['a1|t1'].kind, 'totem');
  assert.equal(byId['a1|t1'].fieldSize, 25);
  assert.equal(byId['a1|t1'].color, '#123456');
  assert.equal(p.allianceNodes?.[0].ownerColor, '#abcdef');
  assert.equal(p.allianceNodes?.[0].wx, 5.5);
});

test('Welt-Vorschau: Vulkan – Phase läuft mit der Zeit weiter, Halter ist immer fremd', () => {
  const battle = buildPreviewPayload({ volcano: { phase: 'battle', battleEndsAt: NOW + 1000, holderUid: 'x' } }, null, NOW);
  assert.equal(battle.volcano?.phase, 'battle');
  assert.equal(battle.volcano?.holderStatus, 'enemy');
  const over = buildPreviewPayload({ volcano: { phase: 'battle', battleEndsAt: NOW - 1 } }, null, NOW);
  assert.equal(over.volcano?.phase, 'peace');
  assert.equal(over.volcano?.holderStatus, 'neutral');
  const next = buildPreviewPayload({ volcano: { phase: 'peace', nextBattleAt: NOW - 1 } }, null, NOW);
  assert.equal(next.volcano?.phase, 'battle');
});

test('Welt-Vorschau: kaputte Einträge werden übersprungen statt abzustürzen', () => {
  const p = buildPreviewPayload(
    { settlements: [null, { uid: 'ok', tileX: 1, tileY: 2 }, { tileX: 3, tileY: 4 }, { uid: 'bad', tileX: 'x', tileY: 1 }] as never, alliances: [null] as never },
    null,
    NOW
  );
  assert.deepEqual(p.settlements.map((s) => s.id), ['ok']);
  assert.equal(p.settlements[0].tribeName.length > 0, true);
});

test('Welt-Vorschau: Dinos und Sammelstellen aus den Spawns, Besetzung und Leerstand', () => {
  const p = buildPreviewPayload(
    {
      dynamicSpawns: [
        { kind: 'dino', id: 'd1', xPct: 50, yPct: 25, speciesId: 'raptor', level: 4, busy: true },
        { kind: 'dino', id: 'd2', xPct: 10, yPct: 10, level: 2 },
        { kind: 'node', id: 'n1', xPct: 10, yPct: 20, resource: 'stone', level: 3, remaining: 0 },
        { kind: 'node', id: 'n2', xPct: 30, yPct: 40, resource: 'meat', level: 1, remaining: 50 },
      ],
      nodeOccupants: [{ nodeId: 'n2', uid: 'x' }],
    },
    null,
    NOW,
    { accentOf: (id) => (id === 'raptor' ? '#123' : undefined) }
  );
  assert.equal(p.dinos.length, 1); // ohne Art wird übersprungen
  assert.deepEqual([p.dinos[0].wx, p.dinos[0].wy, p.dinos[0].accent, p.dinos[0].activeHunt, p.dinos[0].level], [600, 300, '#123', true, 4]);
  const n = Object.fromEntries(p.nodes.map((x) => [x.id, x]));
  assert.equal(n.n1.depleted, true);
  assert.equal(n.n1.wx, 120);
  assert.equal(n.n2.depleted, false);
  assert.equal(n.n2.enemyOccupied, true);
  assert.equal(n.n1.enemyOccupied, false);
});

test('Welt-Vorschau: nur laufende Märsche, Prozent werden zu Feldern', () => {
  const p = buildPreviewPayload(
    {
      marches: [
        { uid: 'a', marchId: 'm1', kind: 'hunt', status: 'active', fromX: 10, fromY: 20, toX: 50, toY: 60, startedAt: NOW - 1000, endsAt: NOW + 5000 },
        { uid: 'a', marchId: 'm2', kind: 'rally', status: 'active', fromX: 0, fromY: 0, toX: 1, toY: 1, endsAt: NOW - 1 },
        { uid: 'a', marchId: 'm3', kind: 'swarm', status: 'done', fromX: 0, fromY: 0, toX: 1, toY: 1, endsAt: NOW + 9 },
      ],
    },
    null,
    NOW
  );
  assert.equal(p.marches?.length, 1);
  const m = p.marches![0];
  assert.deepEqual([m.id, m.fromWx, m.fromWy, m.toWx, m.toWy, m.startedAt, m.endsAt, m.color], ['mp:m1', 120, 240, 600, 720, NOW - 1000, NOW + 5000, '#38bdf8']);
});
