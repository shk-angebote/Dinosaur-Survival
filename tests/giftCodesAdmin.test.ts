import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { executeEconomyCommand } from '../src/server/economyCommands.ts';
import { reconcileEconomy, sanitizeLedger } from '../src/server/economyAuthority.ts';
import { NEUTRAL_INPUTS } from '../src/server/economyShadow.ts';
import {
  GiftCodeRegistry,
  findUidByPlayerId,
  resolveGiftCodeForBot,
  sanitizePendingGifts,
  validateGiftCodeInput,
} from '../src/server/giftCodeRegistry.ts';
import { createAdminApp } from '../src/server/adminApi.ts';
import type { EconomyLedgerDTO } from '../src/shared/apiTypes.ts';

const T0 = Date.UTC(2027, 0, 10, 12, 0, 0);
const TOKEN = 'a'.repeat(40);

function blob(over: Record<string, unknown> = {}) {
  return {
    resources: { meat: 1000, wood: 1000, stone: 1000, fur: 1000 },
    ember: 80,
    morale: 100,
    pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
    buildings: { bonfire: { level: 4, workers: 0 }, hut: { level: 2, workers: 0 } },
    economyInputs: structuredClone(NEUTRAL_INPUTS),
    sapphires: 10,
    inventory: { bones: 1 },
    vipPoints: 0,
    ...over,
  };
}
function ledgerFor(uid: string): EconomyLedgerDTO {
  const r: any = reconcileEconomy(undefined, blob(), [], uid, T0, { authoritative: true });
  assert.ok(r.ok);
  return r.ledger;
}

const GOOD = {
  code: 'winter2027',
  title: 'Wintergeschenk',
  summary: '200 Saphire und Holz',
  body: 'Frohe Festtage!',
  sapphires: 200,
  resources: { wood: 300 },
  items: [{ id: 'bones', label: 'Urzeit-Knochen', quantity: 5 }],
};

// ---------- Eingabeprüfung ----------

test('Neuer Code: gültige Eingabe wird großgeschrieben und übernommen', () => {
  const r = validateGiftCodeInput(GOOD);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.def.code, 'WINTER2027');
    assert.equal(r.def.sapphires, 200);
    assert.equal(r.def.sender, 'Geschenkcode-System');
  }
});

test('Neuer Code: schlechte Eingaben werden abgelehnt', () => {
  const bad = (over: Record<string, unknown>) => validateGiftCodeInput({ ...GOOD, ...over }).ok;
  assert.equal(bad({ code: 'ab' }), false);
  assert.equal(bad({ code: 'MIT LEERZEICHEN' }), false);
  assert.equal(bad({ code: 'BASALT2026' }), false, 'fester Code');
  assert.equal(bad({ code: 'ADMINTEST2026' }), false, 'Entwickler-Code');
  assert.equal(bad({ title: '' }), false);
  assert.equal(bad({ summary: '  ' }), false);
  assert.equal(bad({ sapphires: -5 }), false);
  assert.equal(bad({ sapphires: 1.5 }), false);
  assert.equal(bad({ sapphires: 999999999 }), false);
  assert.equal(bad({ resources: { gold: 5 } }), false, 'unbekannter Rohstoff');
  assert.equal(bad({ resources: { wood: 0 } }), false);
  assert.equal(bad({ items: [{ id: '../x', quantity: 1 }] }), false);
  assert.equal(bad({ items: [{ id: 'bones', quantity: 0 }] }), false);
  assert.equal(bad({ sapphires: 0, resources: {}, items: [] }), false, 'keine Belohnung');
  assert.equal(validateGiftCodeInput(null).ok, false);
  assert.equal(validateGiftCodeInput('x').ok, false);
});

// ---------- Speicher ----------

test('Code-Speicher: überlebt einen Neustart, doppelte Codes werden abgelehnt', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'giftreg-'));
  try {
    const file = path.join(dir, 'gift-codes.json');
    const a = new GiftCodeRegistry(file);
    assert.equal(a.add(GOOD, T0).ok, true);
    const dup = a.add(GOOD, T0);
    assert.equal(dup.ok, false);
    assert.equal(!dup.ok && dup.reason, 'exists');
    const b = new GiftCodeRegistry(file);
    assert.equal(b.get(' winter2027 ')?.sapphires, 200);
    assert.equal(b.list().length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Code-Speicher: kaputte Datei wird zur Seite gelegt, nicht überschrieben', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'giftreg-'));
  try {
    const file = path.join(dir, 'gift-codes.json');
    fs.writeFileSync(file, '{ das ist kein json');
    const reg = new GiftCodeRegistry(file);
    assert.equal(reg.list().length, 0);
    assert.equal(fs.readdirSync(dir).some((f) => f.includes('kaputt')), true);
    assert.equal(reg.add(GOOD, T0).ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Der Bot darf feste Codes, aber nie die Entwickler-Codes vergeben', () => {
  const reg = new GiftCodeRegistry(null);
  assert.ok(resolveGiftCodeForBot(reg, 'basalt2026'));
  assert.equal(resolveGiftCodeForBot(reg, 'ADMINTEST2026'), undefined);
  assert.equal(resolveGiftCodeForBot(reg, 'TEMPO2026'), undefined);
  assert.equal(resolveGiftCodeForBot(reg, 'constructor'), undefined);
  assert.equal(resolveGiftCodeForBot(reg, ''), undefined);
});

// ---------- PlayerID ----------

test('PlayerID: findet das Konto, egal ob groß oder klein geschrieben', () => {
  const saves = [
    { uid: 'u1', tribeName: 'Alpha', state: { playerId: 'GB-1111-2222' } },
    { uid: 'u2', tribeName: 'Beta', state: { playerId: 'GB-3333-4444' } },
    { uid: 'u3', tribeName: 'Gamma', state: {} },
  ];
  const f = findUidByPlayerId(saves, ' gb-3333-4444 ');
  assert.deepEqual(f, { status: 'found', uid: 'u2', tribeName: 'Beta' });
  assert.equal(findUidByPlayerId(saves, 'GB-9999-9999').status, 'none');
  assert.equal(findUidByPlayerId(saves, 'x').status, 'invalid');
  assert.equal(findUidByPlayerId(saves, '').status, 'invalid');
  assert.equal(findUidByPlayerId(saves, undefined).status, 'invalid');
  const twice = [...saves, { uid: 'u9', tribeName: 'Doppelt', state: { playerId: 'GB-1111-2222' } }];
  assert.equal(findUidByPlayerId(twice, 'GB-1111-2222').status, 'ambiguous');
});

// ---------- Einlösen im Spiel mit eigenem Code ----------

test('Eigener Code lässt sich im Spiel einlösen, einmal pro Konto', () => {
  const reg = new GiftCodeRegistry(null);
  reg.add(GOOD, T0);
  const ctx = { lookupGiftCode: (c: string) => reg.get(c) };
  const l = ledgerFor('guest_a1');
  const r: any = executeEconomyCommand(l, 'guest_a1', { type: 'gift_redeem', code: 'winter2027' }, ctx, T0 + 1000);
  assert.equal(r.response.ok, true);
  assert.equal(r.ledger.sapphires, 210);
  assert.equal(r.ledger.inventory.bones, 6);
  assert.deepEqual(r.ledger.giftCodes, ['WINTER2027']);
  const again: any = executeEconomyCommand(r.ledger, 'guest_a1', { type: 'gift_redeem', code: 'WINTER2027' }, ctx, T0 + 2000);
  assert.equal(again.response.code, 'already_redeemed');
  // ohne die Zusatzliste ist der Code unbekannt (der Browser kann sich keinen Code ausdenken)
  const none: any = executeEconomyCommand(l, 'guest_a1', { type: 'gift_redeem', code: 'WINTER2027' }, {}, T0 + 1000);
  assert.equal(none.response.code, 'invalid_code');
});

// ---------- Reservierte Geschenke: Verrechnung beim Abgleich ----------

const GIFT_PENDING = {
  code: 'WINTER2027', title: 'Wintergeschenk', summary: 's', body: 'b', sender: 'Geschenkcode-System',
  rewards: { resources: { wood: 300 }, sapphires: 200, items: [{ id: 'bones', label: 'Knochen', quantity: 5 }] },
  grantedAt: T0,
};

/** Was der Browser meldet: genau den Stand des Kontos (er weiß von dem Geschenk noch nichts). */
function staleReport(l: EconomyLedgerDTO) {
  return blob({ resources: { ...l.resources }, sapphires: l.sapphires, inventory: { ...(l.inventory ?? {}) } });
}

test('Reservierte Geschenke überleben normale Befehle und das Speichern', () => {
  const l = ledgerFor('guest_b1');
  l.pendingGifts = [structuredClone(GIFT_PENDING) as any];
  const cmd: any = executeEconomyCommand(l, 'guest_b1', { type: 'gift_redeem', code: 'BASALT2026' }, {}, T0 + 1000);
  assert.equal(cmd.ledger.pendingGifts?.length, 1);
  assert.equal(cmd.ledger.pendingGifts[0].code, 'WINTER2027');
  const back = sanitizeLedger(JSON.parse(JSON.stringify(cmd.ledger)));
  assert.equal(back!.pendingGifts?.[0].code, 'WINTER2027');
  assert.equal(back!.pendingGifts?.[0].rewards.sapphires, 200);
});

test('Abgleich: Geschenk wird verrechnet, einmalig gemeldet und geht auch bei altem Browser-Stand nicht verloren', () => {
  const l = ledgerFor('guest_c1');
  l.pendingGifts = [structuredClone(GIFT_PENDING) as any];
  const r1: any = reconcileEconomy(l, staleReport(l), [], 'guest_c1', T0 + 10_000, { authoritative: true });
  assert.ok(r1.ok);
  assert.equal(r1.response.giftsDelivered?.length, 1);
  assert.equal(r1.response.giftsDelivered[0].code, 'WINTER2027');
  assert.equal(r1.response.giftsDelivered[0].grantedAt, undefined, 'interne Zeit gehört nicht in die Meldung');
  assert.equal(r1.ledger.sapphires, 210, 'Saphire stehen im Konto, obwohl der Browser noch 10 meldete');
  assert.equal(r1.ledger.inventory.bones, 6);
  assert.ok(r1.response.resources.wood >= l.resources.wood + 290, 'Holz kommt in der Antwort an');
  assert.deepEqual(r1.ledger.giftCodes, ['WINTER2027']);
  assert.equal(r1.ledger.pendingGifts, undefined, 'nichts bleibt zurück, also keine zweite Meldung');

  // Der Browser hat die Meldung nachgebucht und meldet jetzt den neuen Stand: nichts geht verloren, nichts kommt doppelt
  const r2: any = reconcileEconomy(
    r1.ledger,
    blob({ resources: { ...r1.ledger.resources }, sapphires: 210, inventory: { bones: 6 } }),
    [], 'guest_c1', T0 + 20_000, { authoritative: true }
  );
  assert.equal(r2.response.giftsDelivered, undefined);
  assert.equal(r2.ledger.sapphires, 210);
  assert.equal(r2.ledger.inventory.bones, 6);
  assert.deepEqual(r2.ledger.giftCodes, ['WINTER2027']);
});

test('Abgleich ohne Autorität verrechnet nichts und behält das Geschenk', () => {
  const l = ledgerFor('guest_d1');
  l.pendingGifts = [structuredClone(GIFT_PENDING) as any];
  const r: any = reconcileEconomy(l, staleReport(l), [], 'guest_d1', T0 + 10_000, { authoritative: false });
  assert.ok(r.ok);
  assert.equal(r.response.giftsDelivered, undefined);
  assert.equal(r.ledger.pendingGifts?.length, 1);
  assert.equal(r.ledger.sapphires, 10);
});

test('Ein schon eingelöster Code wird aus der Warteschlange verworfen, nie doppelt gutgeschrieben', () => {
  const l = ledgerFor('guest_e1');
  l.giftCodes = ['WINTER2027'];
  l.pendingGifts = [structuredClone(GIFT_PENDING) as any];
  const r: any = reconcileEconomy(l, staleReport(l), [], 'guest_e1', T0 + 10_000, { authoritative: true });
  assert.equal(r.response.giftsDelivered, undefined);
  assert.equal(r.ledger.sapphires, 10);
  assert.equal(r.ledger.pendingGifts, undefined);
});

test('Löst der Spieler einen reservierten Code selbst ein, kommt er danach nicht noch einmal an', () => {
  const reg = new GiftCodeRegistry(null);
  reg.add(GOOD, T0);
  const ctx = { lookupGiftCode: (c: string) => reg.get(c) };
  const l = ledgerFor('guest_f1');
  l.pendingGifts = [structuredClone(GIFT_PENDING) as any];
  const red: any = executeEconomyCommand(l, 'guest_f1', { type: 'gift_redeem', code: 'WINTER2027' }, ctx, T0 + 1000);
  assert.equal(red.response.ok, true);
  assert.equal(red.ledger.pendingGifts, undefined);
  assert.equal(red.ledger.sapphires, 210);
  const r: any = reconcileEconomy(red.ledger, blob({ resources: { ...red.ledger.resources }, sapphires: 210, inventory: { bones: 6 } }), [], 'guest_f1', T0 + 10_000, { authoritative: true });
  assert.equal(r.response.giftsDelivered, undefined);
  assert.equal(r.ledger.sapphires, 210);
});

test('Kaputte oder gefälschte Einträge fliegen beim Laden raus', () => {
  const dirty = sanitizePendingGifts([null, 5, { code: '', title: 'x' }, { ...GIFT_PENDING, code: 'OK1234', rewards: { sapphires: -5, items: [{ id: '../x', quantity: 1 }] } }]);
  assert.equal(dirty.length, 1);
  assert.equal(dirty[0].rewards.sapphires, 0);
  assert.equal(dirty[0].rewards.items.length, 0);
  assert.equal(sanitizePendingGifts('kein array').length, 0);
});

// ---------- Interne Schnittstelle (echter HTTP-Aufruf) ----------

async function withApi(fn: (call: (method: string, url: string, body?: unknown, token?: string | null) => Promise<{ status: number; json: any }>, ctx: { ledgers: Map<string, EconomyLedgerDTO>; reg: GiftCodeRegistry }) => Promise<void>) {
  const ledgers = new Map<string, EconomyLedgerDTO>();
  ledgers.set('guest_p1', ledgerFor('guest_p1'));
  ledgers.set('guest_p2', ledgerFor('guest_p2'));
  const playerSaves = new Map([
    ['guest_p1', { uid: 'guest_p1', tribeName: 'Eins', state: { playerId: 'GB-1111-2222' } }],
    ['guest_p2', { uid: 'guest_p2', tribeName: 'Zwei', state: { playerId: 'GB-3333-4444' } }],
    ['guest_p3', { uid: 'guest_p3', tribeName: 'OhneKonto', state: { playerId: 'GB-5555-6666' } }],
  ]);
  const reg = new GiftCodeRegistry(null);
  const logs: string[] = [];
  const app = createAdminApp({
    token: TOKEN,
    registry: reg,
    now: () => T0 + 5000,
    log: (m) => logs.push(m),
    worldStore: {
      playerSaves,
      getEconomyLedger: (uid) => ledgers.get(uid),
      setEconomyLedger: (uid, l) => void ledgers.set(uid, l),
    },
  });
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as AddressInfo).port;
  const call = async (method: string, url: string, body?: unknown, token: string | null = TOKEN) => {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
  };
  try {
    await fn(call, { ledgers, reg });
    assert.equal(logs.some((l) => l.includes(TOKEN)), false, 'der Schlüssel darf nie im Protokoll stehen');
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
}

test('Schnittstelle: ohne oder mit falschem Schlüssel kommt niemand hinein', async () => {
  await withApi(async (call) => {
    assert.equal((await call('GET', '/admin/v1/health', undefined, null)).status, 401);
    assert.equal((await call('GET', '/admin/v1/health', undefined, 'falsch')).status, 401);
    assert.equal((await call('GET', '/admin/v1/health', undefined, 'a'.repeat(39))).status, 401);
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'BASALT2026', playerId: 'GB-1111-2222' }, null)).status, 401);
    assert.equal((await call('GET', '/admin/v1/health')).status, 200);
  });
});

test('Schnittstelle: zu kurzer Schlüssel verhindert den Start', () => {
  assert.throws(() => createAdminApp({ token: 'kurz', registry: new GiftCodeRegistry(null), worldStore: {} as any }));
});

test('Schnittstelle: Code anlegen, doppelt anlegen, schlechte Eingabe, kaputtes JSON', async () => {
  await withApi(async (call) => {
    const a = await call('POST', '/admin/v1/gift-codes', GOOD);
    assert.equal(a.status, 200);
    assert.equal(a.json.code, 'WINTER2027');
    assert.equal((await call('POST', '/admin/v1/gift-codes', GOOD)).status, 409);
    assert.equal((await call('POST', '/admin/v1/gift-codes', { ...GOOD, code: 'ADMINTEST2026' })).status, 400);
    assert.equal((await call('POST', '/admin/v1/gift-codes', '{kaputt')).status, 400);
    const list = await call('GET', '/admin/v1/gift-codes');
    assert.equal(list.json.codes.length, 1);
    assert.equal((await call('GET', '/admin/v1/gibtsnicht')).status, 404);
  });
});

test('Schnittstelle: PlayerID prüfen gibt nie die interne Konto-Kennung heraus', async () => {
  await withApi(async (call) => {
    const ok = await call('POST', '/admin/v1/players/lookup', { playerId: 'gb-1111-2222' });
    assert.deepEqual(ok.json, { ok: true, found: true, tribeName: 'Eins', ready: true });
    assert.equal(JSON.stringify(ok.json).includes('guest_'), false);
    const noLedger = await call('POST', '/admin/v1/players/lookup', { playerId: 'GB-5555-6666' });
    assert.equal(noLedger.json.found, true);
    assert.equal(noLedger.json.ready, false);
    assert.equal((await call('POST', '/admin/v1/players/lookup', { playerId: 'GB-0000-0000' })).json.found, false);
    assert.equal((await call('POST', '/admin/v1/players/lookup', { playerId: '!!' })).status, 400);
  });
});

test('Schnittstelle: Vergabe reserviert nur, danach verrechnet der Abgleich es genau einmal', async () => {
  await withApi(async (call, { ledgers }) => {
    await call('POST', '/admin/v1/gift-codes', GOOD);
    const before = structuredClone(ledgers.get('guest_p1')!);
    const g = await call('POST', '/admin/v1/gift-codes/grant', { code: 'winter2027', playerId: 'GB-1111-2222' });
    assert.equal(g.status, 200);
    assert.equal(g.json.ok, true);

    // Saldo ist noch unberührt, das Geschenk wartet
    const reserved = ledgers.get('guest_p1')!;
    assert.equal(reserved.sapphires, before.sapphires);
    assert.deepEqual(reserved.resources, before.resources);
    assert.equal(reserved.giftCodes, undefined);
    assert.equal(reserved.pendingGifts?.length, 1);
    assert.equal(reserved.pendingGifts![0].code, 'WINTER2027');
    assert.equal(reserved.pendingGifts![0].grantedAt, T0 + 5000);

    // zweite Vergabe: abgelehnt
    const again = await call('POST', '/admin/v1/gift-codes/grant', { code: 'WINTER2027', playerId: 'GB-1111-2222' });
    assert.equal(again.status, 409);
    assert.equal(again.json.code, 'already_redeemed');
    assert.equal(ledgers.get('guest_p1')!.pendingGifts?.length, 1);

    // Der Spieler gleicht mit altem Stand ab: Geschenk kommt an
    const sync: any = reconcileEconomy(reserved, staleReport(reserved), [], 'guest_p1', T0 + 30_000, { authoritative: true });
    assert.equal(sync.response.giftsDelivered.length, 1);
    assert.equal(sync.ledger.sapphires, (before.sapphires ?? 0) + 200);
    assert.equal(sync.ledger.inventory.bones, (before.inventory!.bones ?? 0) + 5);
    ledgers.set('guest_p1', sync.ledger);

    // eingelöst: auch eine spätere Vergabe wird abgelehnt
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'WINTER2027', playerId: 'GB-1111-2222' })).json.code, 'already_redeemed');

    // anderer Spieler ist unberührt
    assert.equal(ledgers.get('guest_p2')!.sapphires, 10);
    assert.equal(ledgers.get('guest_p2')!.pendingGifts, undefined);
  });
});

test('Schnittstelle: feste Codes gehen, Entwickler-Codes und Unbekanntes nicht', async () => {
  await withApi(async (call, { ledgers }) => {
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'BASALT2026', playerId: 'GB-3333-4444' })).status, 200);
    assert.equal(ledgers.get('guest_p2')!.pendingGifts?.[0].rewards.sapphires, 500);
    const admin = await call('POST', '/admin/v1/gift-codes/grant', { code: 'ADMINTEST2026', playerId: 'GB-3333-4444' });
    assert.equal(admin.status, 404);
    assert.equal(admin.json.code, 'unknown_code');
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'NIEGEHOERT', playerId: 'GB-3333-4444' })).json.code, 'unknown_code');
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'BASALT2026', playerId: 'GB-0000-0000' })).json.code, 'unknown_player');
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'BASALT2026', playerId: '?' })).json.code, 'invalid_player_id');
    assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: 'BASALT2026', playerId: 'GB-5555-6666' })).json.code, 'not_synced');
  });
});

test('Schnittstelle: Warteschlange wird auf 10 begrenzt', async () => {
  await withApi(async (call, { ledgers }) => {
    for (let i = 0; i < 12; i++) {
      assert.equal((await call('POST', '/admin/v1/gift-codes', { ...GOOD, code: `TEST${1000 + i}` })).status, 200);
      assert.equal((await call('POST', '/admin/v1/gift-codes/grant', { code: `TEST${1000 + i}`, playerId: 'GB-1111-2222' })).status, 200);
    }
    const pending = ledgers.get('guest_p1')!.pendingGifts!;
    assert.equal(pending.length, 10);
    assert.equal(pending[9].code, 'TEST1011');
  });
});

// ---------- Jeder Code gilt für immer als eingelöst (28.12.2026) ----------

/** Ein Spieler, der 230 verschiedene Codes eingelöst hat (früher vergaß der Server alles vor den letzten 200). */
function afterManyCodes() {
  const reg = new GiftCodeRegistry(null);
  const code = (i: number) => `SAMMLER-${String(i).padStart(3, '0')}`;
  for (let i = 0; i < 230; i++) assert.equal(reg.add({ ...GOOD, code: code(i) }, T0 + i).ok, true);
  const ctx: any = { lookupGiftCode: (c: string) => reg.get(c) };
  const redeem = (l: EconomyLedgerDTO, i: number): any =>
    executeEconomyCommand(l, 'guest_a1', { type: 'gift_redeem', code: code(i) } as any, ctx, T0 + 1000);
  let ledger = ledgerFor('guest_a1');
  for (let i = 0; i < 230; i++) {
    const r = redeem(ledger, i);
    assert.equal(r.response.ok, true, code(i));
    ledger = r.ledger;
  }
  return { ledger, redeem, code };
}

test('Geschenkcodes: auch nach 230 Codes geht der allererste kein zweites Mal', () => {
  const { ledger, redeem } = afterManyCodes();
  assert.equal(ledger.giftCodes!.length, 230);
  const again = redeem(ledger, 0);
  assert.equal(again.response.code, 'already_redeemed');
  assert.equal(again.ledger.sapphires, ledger.sapphires, 'keine zweite Gutschrift');
});

test('Geschenkcodes: alle eingelösten Codes überstehen Speichern, Laden und Abgleich', () => {
  const { ledger, redeem } = afterManyCodes();
  const loaded = sanitizeLedger(JSON.parse(JSON.stringify(ledger)))!;
  assert.equal(redeem(loaded, 0).response.code, 'already_redeemed', 'nach dem Laden');
  const synced: any = reconcileEconomy(
    loaded, blob({ resources: ledger.resources, sapphires: ledger.sapphires, inventory: ledger.inventory }), [], 'guest_a1', T0 + 5000, { authoritative: true }
  );
  assert.ok(synced.ok);
  assert.equal(redeem(synced.ledger, 0).response.code, 'already_redeemed', 'nach dem Abgleich');
});

test('Geschenkcodes: ein vom Bot geschicktes Geschenk verdrängt keinen alten Code', () => {
  const { ledger, redeem, code } = afterManyCodes();
  ledger.pendingGifts = [{
    code: 'VOM-BOT', title: 'T', summary: 'S', body: 'B', sender: 'Bot',
    rewards: { resources: { wood: 10 }, sapphires: 0, items: [] }, grantedAt: T0,
  }];
  const synced: any = reconcileEconomy(
    ledger, blob({ resources: ledger.resources, sapphires: ledger.sapphires, inventory: ledger.inventory }), [], 'guest_a1', T0 + 5000, { authoritative: true }
  );
  assert.ok(synced.ok);
  assert.ok(synced.ledger.giftCodes.includes('VOM-BOT'), 'das Geschenk ist angekommen');
  assert.ok(synced.ledger.giftCodes.includes(code(0)), 'der erste Code ist noch gemerkt');
  assert.equal(redeem(synced.ledger, 0).response.code, 'already_redeemed');
});
