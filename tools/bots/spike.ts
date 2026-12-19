/**
 * Vorversuch: Ein Test-Bot spielt über dieselben Schnittstellen wie ein echter Client.
 * Aufruf:  npx tsx tools/bots/spike.ts [Server-Adresse]   (Standard http://localhost:3000)
 * Der Bot nennt sich "[Bot] ..." und ist damit als Testspieler erkennbar.
 */
const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const NAME = '[Bot] Spike 1';

async function api(path: string, token: string | null, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
}
const show = (label: string, r: { status: number; json: any }, keys?: string[]) => {
  const j = r.json;
  const pick = keys ? Object.fromEntries(keys.map((k) => [k, j?.[k]])) : j;
  console.log(`\n== ${label} -> ${r.status}\n`, JSON.stringify(pick).slice(0, 700));
};

const BUILDINGS = ['bonfire','lumber','quarry','hunter','hut','slinger','clubman','dinorider','hero_cave','workshop','scout','infirmary','graveyard','marketplace','warehouse','barricade'];
const startState = (levels: Record<string, number> = {}, workers: Record<string, number> = {}, res = { meat: 100, wood: 160, stone: 50, fur: 35 }) => ({
  resources: res, ember: 92, morale: 100,
  pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: Object.fromEntries(BUILDINGS.map((b) => [b, { level: levels[b] || 0, workers: workers[b] || 0 }])),
  sapphires: 0, vipPoints: 0, inventory: {}, stamina: 120, completedTechs: [],
  troopTiers: { slinger: { 1: 0 }, clubman: { 1: 0 }, dinorider: { 1: 0 } },
  activeTrainings: { slinger: null, clubman: null, dinorider: null },
});

(async () => {
  const g = await api('/api/v1/auth/guest', null, {});
  show('Gast anlegen', g, ['ok', 'uid', 'isNewIdentity']);
  const token = g.json.token as string;

  const s = await api('/api/v1/world/settlement', token, { tribeName: NAME });
  show('Dorf gründen', s, ['ok', 'reason', 'tileX', 'tileY']);

  const sync1 = await api('/api/v1/economy/sync', token, { state: startState(), claims: [] });
  show('Abgleich 1 (Start)', sync1, ['ok', 'mode', 'resources', 'buildingLevels', 'error', 'code']);

  const b1 = await api('/api/v1/economy/command', token, { type: 'build_start', buildingId: 'bonfire' });
  show('Bauen: Signalfeuer', b1, ['ok', 'code', 'error', 'resources', 'build']);

  const b2 = await api('/api/v1/economy/command', token, { type: 'build_finish_free', buildingId: 'bonfire' });
  show('Kostenlos fertigstellen', b2, ['ok', 'code', 'error', 'completed', 'buildings']);

  const lv = b2.json?.buildings ? Object.fromEntries(Object.entries<any>(b2.json.buildings).map(([k, v]) => [k, v.level])) : {};
  const sync2 = await api('/api/v1/economy/sync', token, { state: startState(lv, { bonfire: 1 }, sync1.json.resources), claims: [] });
  show('Abgleich 2 (mit Arbeiter)', sync2, ['ok', 'mode', 'resources', 'corrections', 'buildingLevels', 'error']);

  const pl = await api('/api/v1/world/state', token);
  const mine = (pl.json?.settlements || []).find?.((x: any) => x.tribeName === NAME);
  console.log('\n== Weltkarte: Bot-Dorf sichtbar:', mine ? `${mine.tribeName} @ ${mine.tileX},${mine.tileY}` : 'nein', '| Status', pl.status);
})().catch((e) => { console.error('Fehler:', e); process.exit(1); });
