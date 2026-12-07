/**
 * Charakterisierungs-Tests (M1, Teil 1)
 *
 * Diese Tests halten das HEUTIGE Verhalten der Spielregeln im Browser fest (Baukosten, Bauzeiten,
 * Lagerkapazität, Ausdauer, Produktion, Glut und Moral). Sie bewerten nicht, ob die Werte "richtig" sind.
 * Sie sorgen dafür, dass beim späteren Herausziehen der Regeln in gemeinsame Dateien (src/shared) nichts
 * unbemerkt anders wird. Die Goldwerte wurden mit dem unveränderten Code berechnet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore (untypisiertes JavaScript)
import { BUILDINGS, calcBuildingCost, calcBuildingDuration, MAX_LEVEL as CLIENT_MAX_LEVEL } from '../src/game/villageBuildings.js';
import {
  applyStaminaRegenTick,
  calcStaminaRegenIntervalMs,
  calcWarehouseSafeCaps,
  calculateEconomyRates,
  canAffordResources,
  executeMarketStaminaClaim,
  getNextMarketResetTimestamp,
  payResourceCost,
  refundResourceStock,
  spendResourceStock,
  STAMINA_HARD_CAP,
  STAMINA_REGEN_CAP,
  // @ts-ignore (untypisiertes JavaScript)
} from '../src/game/staminaAndResources.js';
import { getBuildingDurationSec, getBuildingUpgradeCost } from '../src/shared/gameEngine.ts';

const GOLDEN: any = {"cost":{"bonfire":{"1":{},"2":{"wood":81,"stone":39,"fur":23},"3":{"wood":131,"stone":63,"fur":37},"4":{"wood":213,"stone":102,"fur":60},"5":{"wood":344,"stone":165,"fur":96},"10":{"wood":3842,"stone":1844,"fur":1076},"11":{"wood":4841,"stone":2324,"fur":1356},"15":{"wood":12203,"stone":5857,"fur":3417},"25":{"wood":123073,"stone":59075,"fur":34460}},"hut":{"1":{"wood":38,"fur":20},"2":{"wood":62,"fur":32},"3":{"wood":100,"fur":52,"stone":28},"4":{"wood":162,"fur":85,"stone":44},"5":{"wood":262,"fur":138,"stone":68},"10":{"wood":2920,"fur":1537,"stone":631},"11":{"wood":3680,"fur":1937,"stone":783},"15":{"wood":9274,"fur":4881,"stone":1851},"25":{"wood":93536,"fur":49229,"stone":15907}},"lumber":{"1":{"wood":32,"stone":14},"2":{"wood":52,"stone":23},"3":{"wood":84,"stone":37},"4":{"wood":136,"stone":60,"fur":24},"5":{"wood":220,"stone":96,"fur":36},"10":{"wood":2459,"stone":1076,"fur":273},"11":{"wood":3099,"stone":1356,"fur":334},"15":{"wood":7810,"stone":3417,"fur":739},"25":{"wood":78767,"stone":34460,"fur":5397}},"quarry":{"1":{"wood":34,"stone":12},"2":{"wood":55,"stone":19},"3":{"wood":89,"stone":31},"4":{"wood":145,"stone":51,"fur":27},"5":{"wood":234,"stone":83,"fur":41},"10":{"wood":2613,"stone":922,"fur":308},"11":{"wood":3292,"stone":1162,"fur":375},"15":{"wood":8298,"stone":2929,"fur":831},"25":{"wood":83690,"stone":29538,"fur":6072}},"hunter":{"1":{"wood":35,"stone":15,"fur":10},"2":{"wood":57,"stone":24,"fur":16},"3":{"wood":92,"stone":39,"fur":26},"4":{"wood":149,"stone":64,"fur":43},"5":{"wood":241,"stone":103,"fur":69},"10":{"wood":2690,"stone":1153,"fur":768},"11":{"wood":3389,"stone":1452,"fur":968},"15":{"wood":8542,"stone":3661,"fur":2441},"25":{"wood":86151,"stone":36922,"fur":24615}},"warehouse":{"1":{"meat":18,"wood":45,"stone":34,"fur":12},"2":{"meat":29,"wood":73,"stone":55,"fur":19},"3":{"meat":47,"wood":118,"stone":89,"fur":31},"4":{"meat":77,"wood":191,"stone":145,"fur":51},"5":{"meat":124,"wood":310,"stone":234,"fur":83},"10":{"meat":1383,"wood":3458,"stone":2613,"fur":922},"11":{"meat":1743,"wood":4357,"stone":3292,"fur":1162},"15":{"meat":4393,"wood":10982,"stone":8298,"fur":2929},"25":{"meat":44306,"wood":110766,"stone":83690,"fur":29538}},"marketplace":{"1":{"meat":24,"wood":42,"stone":24,"fur":18},"2":{"meat":39,"wood":68,"stone":39,"fur":29},"3":{"meat":63,"wood":110,"stone":63,"fur":47},"4":{"meat":102,"wood":179,"stone":102,"fur":77},"5":{"meat":165,"wood":289,"stone":165,"fur":124},"10":{"meat":1844,"wood":3228,"stone":1844,"fur":1383},"11":{"meat":2324,"wood":4067,"stone":2324,"fur":1743},"15":{"meat":5857,"wood":10250,"stone":5857,"fur":4393},"25":{"meat":59075,"wood":103381,"stone":59075,"fur":44306}}},"dur":{"bonfire":{"1":19,"2":43,"3":162,"4":486,"5":1215,"10":21870,"11":31590,"15":97200,"25":699840},"hut":{"1":13,"2":30,"3":114,"4":342,"5":855,"10":15390,"11":22230,"15":68400,"25":492480},"lumber":{"1":14,"2":32,"3":120,"4":360,"5":900,"10":16200,"11":23400,"15":72000,"25":518400},"quarry":{"1":15,"2":34,"3":126,"4":378,"5":945,"10":17010,"11":24570,"15":75600,"25":544320},"hunter":{"1":14,"2":32,"3":120,"4":360,"5":900,"10":16200,"11":23400,"15":72000,"25":518400},"warehouse":{"1":15,"2":34,"3":126,"4":378,"5":945,"10":17010,"11":24570,"15":75600,"25":544320},"marketplace":{"1":15,"2":34,"3":126,"4":378,"5":945,"10":17010,"11":24570,"15":75600,"25":544320}},"durVip":{"bonfire":{"1":16,"2":36,"3":135,"4":405,"5":1013,"10":18225,"11":26325,"15":81000,"25":583200},"hut":{"1":11,"2":25,"3":95,"4":285,"5":713,"10":12825,"11":18525,"15":57000,"25":410400},"lumber":{"1":12,"2":27,"3":100,"4":300,"5":750,"10":13500,"11":19500,"15":60000,"25":432000},"quarry":{"1":12,"2":28,"3":105,"4":315,"5":788,"10":14175,"11":20475,"15":63000,"25":453600},"hunter":{"1":12,"2":27,"3":100,"4":300,"5":750,"10":13500,"11":19500,"15":60000,"25":432000},"warehouse":{"1":12,"2":28,"3":105,"4":315,"5":788,"10":14175,"11":20475,"15":63000,"25":453600},"marketplace":{"1":12,"2":28,"3":105,"4":315,"5":788,"10":14175,"11":20475,"15":63000,"25":453600}},"caps":{"0":{"meat":0,"wood":0,"stone":0,"fur":0},"1":{"meat":500,"wood":500,"stone":350,"fur":250},"2":{"meat":710,"wood":710,"stone":497,"fur":355},"5":{"meat":2033,"wood":2033,"stone":1423,"fur":1016},"10":{"meat":11737,"wood":11737,"stone":8216,"fur":5869},"11":{"meat":14319,"wood":14319,"stone":10024,"fur":7160},"20":{"meat":85736,"wood":85736,"stone":60015,"fur":42868},"25":{"meat":231719,"wood":231719,"stone":162204,"fur":115860}},"regen":{"0":120000,"1":114286,"5":96000,"10":80000,"100":45000},"rates":{"basis":{"targetMorale":100,"meatProd":25.4,"meatCons":8,"meatNet":17.4,"woodProd":36,"woodBurn":4.365,"woodNet":31.635,"stoneNet":6.5,"furNet":9.8,"emberDeltaPerMin":11,"autoFeedActive":true},"alleTechs":{"targetMorale":100,"meatProd":49.53,"meatCons":6,"meatNet":43.53,"woodProd":45,"woodBurn":4.365,"woodNet":40.635,"stoneNet":8.125,"furNet":12.74,"emberDeltaPerMin":11,"autoFeedActive":true},"kalterSturm":{"targetMorale":67,"meatProd":21.209,"meatCons":8,"meatNet":13.209,"woodProd":30.06,"woodBurn":6.32925,"woodNet":23.73075,"stoneNet":5.4275,"furNet":8.183,"emberDeltaPerMin":-2,"autoFeedActive":true},"kalterSturmTanning":{"targetMorale":83,"meatProd":23.241,"meatCons":8,"meatNet":15.241,"woodProd":32.94,"woodBurn":6.32925,"woodNet":26.61075,"stoneNet":5.9475,"furNet":8.967,"emberDeltaPerMin":0.34,"autoFeedActive":true},"ascheSturm":{"targetMorale":100,"meatProd":25.4,"meatCons":8,"meatNet":17.4,"woodProd":36,"woodBurn":6.76575,"woodNet":29.23425,"stoneNet":6.5,"furNet":9.8,"emberDeltaPerMin":-0.5,"autoFeedActive":true},"ueberhitzung":{"targetMorale":100,"meatProd":25.4,"meatCons":8,"meatNet":17.4,"woodProd":36,"woodBurn":7.857,"woodNet":28.143,"stoneNet":6.5,"furNet":9.8,"emberDeltaPerMin":26.5,"autoFeedActive":true},"keinFleisch":{"targetMorale":75,"meatProd":22.225,"meatCons":8,"meatNet":14.225,"woodProd":31.5,"woodBurn":4.365,"woodNet":27.135,"stoneNet":5.6875,"furNet":8.575,"emberDeltaPerMin":11,"autoFeedActive":true},"keinHolz":{"targetMorale":100,"meatProd":25.4,"meatCons":8,"meatNet":17.4,"woodProd":36,"woodBurn":4.365,"woodNet":31.635,"stoneNet":6.5,"furNet":9.8,"emberDeltaPerMin":11,"autoFeedActive":true},"vipVulkanHerrscher":{"targetMorale":100,"meatProd":34.29,"meatCons":8,"meatNet":26.29,"woodProd":48.6,"woodBurn":4.365,"woodNet":44.235,"stoneNet":8.775,"furNet":13.23,"emberDeltaPerMin":11,"autoFeedActive":true},"helden":{"targetMorale":100,"meatProd":27.94,"meatCons":8,"meatNet":19.94,"woodProd":41.4,"woodBurn":3.395,"woodNet":38.005,"stoneNet":6.825,"furNet":11.76,"emberDeltaPerMin":11,"autoFeedActive":true},"keineGebaeude":{"targetMorale":100,"meatProd":0,"meatCons":8,"meatNet":-8,"woodProd":0,"woodBurn":0,"woodNet":0,"stoneNet":0,"furNet":0,"emberDeltaPerMin":8.5,"autoFeedActive":true}}};

const near = (actual: number, expected: number, label: string) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: erwartet ${expected}, erhalten ${actual}`);

// ---------------------------------------------------------------- Baukosten und Bauzeit

test('Baukosten im Browser: Goldwerte für 7 Gebäude auf 9 Stufen', () => {
  for (const [id, levels] of Object.entries<any>(GOLDEN.cost)) {
    for (const [lv, expected] of Object.entries<any>(levels)) {
      assert.deepEqual(calcBuildingCost(id, Number(lv)), expected, `${id} Stufe ${lv}`);
    }
  }
});

test('Baukosten: das erste Signalfeuer ist kostenlos', () => {
  assert.deepEqual(calcBuildingCost('bonfire', 1), {});
});

test('Bauzeit im Browser: Goldwerte, auch mit 20 % VIP-Beschleunigung', () => {
  for (const [id, levels] of Object.entries<any>(GOLDEN.dur)) {
    for (const [lv, expected] of Object.entries<any>(levels)) {
      assert.equal(calcBuildingDuration(id, Number(lv)), expected, `${id} Stufe ${lv}`);
      assert.equal(calcBuildingDuration(id, Number(lv), 20), GOLDEN.durVip[id][lv], `${id} Stufe ${lv} mit VIP`);
    }
  }
});

test('Bauzeit: mindestens 5 Sekunden', () => {
  for (const id of Object.keys(BUILDINGS)) {
    for (let lv = 1; lv <= CLIENT_MAX_LEVEL; lv++) assert.ok(calcBuildingDuration(id, lv, 500) >= 5);
  }
});

// ---------------------------------------------------------------- Lager, Ausdauer

test('Lager-Schutzgrenzen: Goldwerte', () => {
  for (const [lv, expected] of Object.entries<any>(GOLDEN.caps)) {
    assert.deepEqual(calcWarehouseSafeCaps(Number(lv)), expected, `Lager Stufe ${lv}`);
  }
});

test('Ausdauer-Intervall: Goldwerte und Untergrenze von 45 Sekunden', () => {
  for (const [lv, expected] of Object.entries<any>(GOLDEN.regen)) {
    assert.equal(calcStaminaRegenIntervalMs(Number(lv)), expected, `Marktplatz Stufe ${lv}`);
  }
  assert.equal(calcStaminaRegenIntervalMs(100000), 45000);
});

test('Ausdauer-Regeneration: zählt volle Intervalle und merkt sich den Rest', () => {
  const T = 1_800_000_000_000;
  const state: any = { stamina: 100, staminaRegenAt: T, buildings: { marketplace: { level: 0 } } };
  applyStaminaRegenTick(state, T + 5 * 120000 + 30000);
  assert.equal(state.stamina, 105);
  assert.equal(state.staminaRegenAt, T + 5 * 120000);
});

test('Ausdauer-Regeneration: stoppt bei der Regenerationsgrenze', () => {
  const T = 1_800_000_000_000;
  const state: any = { stamina: STAMINA_REGEN_CAP - 2, staminaRegenAt: T, buildings: {} };
  applyStaminaRegenTick(state, T + 10 * 120000);
  assert.equal(state.stamina, STAMINA_REGEN_CAP);
  const later = T + 20 * 120000;
  applyStaminaRegenTick(state, later);
  assert.equal(state.staminaRegenAt, later);
});

test('Marktplatz-Ausdauer: nächster Reset ist 12:00 oder Mitternacht (Ortszeit)', () => {
  const morning = new Date(2026, 11, 6, 9, 30).getTime();
  const afternoon = new Date(2026, 11, 6, 15, 0).getTime();
  assert.equal(getNextMarketResetTimestamp(morning), new Date(2026, 11, 6, 12, 0).getTime());
  assert.equal(getNextMarketResetTimestamp(afternoon), new Date(2026, 11, 7, 0, 0).getTime());
});

test('Marktplatz-Ausdauer abholen: Bedingungen, Menge und Obergrenze', () => {
  const now = new Date(2026, 11, 6, 9, 30).getTime();
  const noMarket: any = { stamina: 100, buildings: { marketplace: { level: 0 } } };
  assert.equal(executeMarketStaminaClaim(noMarket, now).reason, 'no_marketplace');

  const state: any = { stamina: 100, marketClaimAt: 0, buildings: { marketplace: { level: 1 } } };
  const first = executeMarketStaminaClaim(state, now);
  assert.equal(first.ok, true);
  assert.equal(first.gained, 300);
  assert.equal(state.stamina, 400);
  assert.equal(state.marketClaimAt, new Date(2026, 11, 6, 12, 0).getTime());
  assert.equal(executeMarketStaminaClaim(state, now).reason, 'cooldown');

  const high: any = { stamina: 800, marketClaimAt: 0, buildings: { marketplace: { level: 1 } } };
  const capped = executeMarketStaminaClaim(high, now);
  assert.equal(capped.gained, STAMINA_HARD_CAP - 800);
  assert.equal(high.stamina, STAMINA_HARD_CAP);
});

// ---------------------------------------------------------------- Ressourcen bezahlen

test('Ressourcen: bezahlen, prüfen, erstatten', () => {
  const res: any = { meat: 10, wood: 10, stone: 10, fur: 10 };
  assert.equal(canAffordResources(res, { wood: 10 }), true);
  assert.equal(canAffordResources(res, { wood: 11 }), false);
  assert.equal(canAffordResources(null as any, { wood: 1 }), false);

  assert.equal(spendResourceStock(res, { wood: 4, stone: 11 }), false);
  assert.deepEqual(res, { meat: 10, wood: 10, stone: 10, fur: 10 }, 'bei Misserfolg bleibt alles unverändert');
  assert.equal(spendResourceStock(res, { wood: 4, fur: 3.9 }), true);
  assert.deepEqual(res, { meat: 10, wood: 6, stone: 10, fur: 7 }, 'Beträge werden abgerundet');

  assert.equal(refundResourceStock(res, { wood: 4.7, meat: -5 }), true);
  assert.deepEqual(res, { meat: 10, wood: 10, stone: 10, fur: 7 });

  payResourceCost(res, { wood: 100 });
  assert.equal(res.wood, 0, 'bezahlen geht nie unter null');
});

// ---------------------------------------------------------------- Produktion, Glut, Moral

const baseState = (): any => ({
  ember: 80,
  resources: { meat: 100, wood: 100, stone: 50, fur: 20 },
  weather: { phase: 'clear', type: null },
  pop: { total: 5 },
  buildings: {
    hunter: { level: 2, workers: 2 },
    lumber: { level: 3, workers: 2 },
    quarry: { level: 1, workers: 1 },
    bonfire: { level: 2, workers: 1 },
  },
});

const noBuildings = () => ({
  hunter: { level: 0, workers: 0 },
  lumber: { level: 0, workers: 0 },
  quarry: { level: 0, workers: 0 },
  bonfire: { level: 0, workers: 0 },
});

const rates = (state: any, o: any = {}) =>
  calculateEconomyRates({
    state,
    buildingsConfig: BUILDINGS,
    hasTech: (id: string) => (o.techs || []).includes(id),
    isOverheatMode: () => !!o.overheat,
    getHeroBonuses: () => o.hero || { meat: 0, fur: 0, wood: 0, stone: 0, fireSave: 0 },
    getActiveVolcanoAllianceBuffs: () => o.volc || { active: false, resourceProdPct: 0 },
    getVipBonuses: () => o.vip || { resProdPct: 0 },
    isOwnTribeVolcanoRuler: () => !!o.ruler,
  });

const scenarios: Record<string, () => [any, any]> = {
  basis: () => [baseState(), {}],
  alleTechs: () => [baseState(), { techs: ['tanning', 'flint', 'traps', 'smoking', 'axes', 'wedges'] }],
  kalterSturm: () => [{ ...baseState(), ember: 30, weather: { phase: 'storm', type: 'cold' } }, {}],
  kalterSturmTanning: () => [{ ...baseState(), ember: 30, weather: { phase: 'storm', type: 'cold' } }, { techs: ['tanning'] }],
  ascheSturm: () => [{ ...baseState(), weather: { phase: 'storm', type: 'ash' } }, {}],
  ueberhitzung: () => [baseState(), { overheat: true }],
  keinFleisch: () => [{ ...baseState(), resources: { meat: 0, wood: 100, stone: 50, fur: 20 } }, {}],
  keinHolz: () => [{ ...baseState(), resources: { meat: 100, wood: 0, stone: 50, fur: 20 } }, {}],
  vipVulkanHerrscher: () => [baseState(), { vip: { resProdPct: 10 }, volc: { active: true, resourceProdPct: 5 }, ruler: true }],
  helden: () => [baseState(), { hero: { meat: 0.1, fur: 0.2, wood: 0.15, stone: 0.05, fireSave: 0.2 } }],
  keineGebaeude: () => [{ ...baseState(), buildings: noBuildings() }, {}],
};

for (const [name, make] of Object.entries(scenarios)) {
  test(`Produktionsraten, Goldwerte: ${name}`, () => {
    const [state, opts] = make();
    const actual: any = rates(state, opts);
    const expected = GOLDEN.rates[name];
    for (const key of Object.keys(expected)) {
      if (typeof expected[key] === 'number') near(actual[key], expected[key], `${name}.${key}`);
      else assert.equal(actual[key], expected[key], `${name}.${key}`);
    }
  });
}

test('Produktion: Zusammenhänge, die immer gelten müssen', () => {
  const basis: any = rates(baseState());
  const techs: any = rates(baseState(), { techs: ['flint', 'axes', 'wedges'] });
  assert.ok(techs.meatProd > basis.meatProd && techs.woodProd > basis.woodProd && techs.stoneNet > basis.stoneNet);

  const overheat: any = rates(baseState(), { overheat: true });
  near(overheat.woodBurn, basis.woodBurn * 1.8, 'Überhitzung verbrennt 1,8-mal mehr Holz');

  const nothing: any = rates({ ...baseState(), buildings: noBuildings() });
  assert.equal(nothing.meatProd, 0);
  assert.equal(nothing.woodProd, 0);
  assert.equal(nothing.woodBurn, 0);

  for (const make of Object.values(scenarios)) {
    const [state, opts] = make();
    const r: any = rates(state, opts);
    assert.ok(r.targetMorale >= 30 && r.targetMorale <= 100, 'Moral bleibt zwischen 30 und 100');
  }
});

test('Produktion: Kälteschutz (Gerben) mildert Moral-Abfall und Glut-Verlust im kalten Sturm', () => {
  const cold: any = rates({ ...baseState(), ember: 30, weather: { phase: 'storm', type: 'cold' } });
  const tanned: any = rates({ ...baseState(), ember: 30, weather: { phase: 'storm', type: 'cold' } }, { techs: ['tanning'] });
  assert.ok(tanned.targetMorale > cold.targetMorale);
  assert.ok(tanned.emberDeltaPerMin > cold.emberDeltaPerMin);
});

// ---------------------------------------------------------------- Abgleich Server und Browser

test(
  'Server-Regeln und Browser-Regeln für Baukosten und Bauzeit stimmen überein',
  () => {
    for (const id of Object.keys(BUILDINGS)) {
      for (let lv = 1; lv <= CLIENT_MAX_LEVEL; lv++) {
        const client = calcBuildingCost(id, lv);
        const server = getBuildingUpgradeCost(id, lv);
        for (const key of ['meat', 'wood', 'stone', 'fur']) {
          assert.equal(server[key as 'meat'], client[key] || 0, `Kosten ${id} Stufe ${lv} ${key}`);
        }
        assert.equal(getBuildingDurationSec(id, lv), calcBuildingDuration(id, lv), `Bauzeit ${id} Stufe ${lv}`);
      }
    }
  }
);
