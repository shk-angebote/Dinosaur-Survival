// Vorversuch 2: Geht Produktion verloren, wenn der Bot immer nur den letzten Serverstand meldet?
const BASE = 'http://localhost:3000';
async function api(path: string, token: string | null, body?: unknown) {
  const res = await fetch(BASE + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => ({})) as any };
}
const B = ['bonfire','lumber','quarry','hunter','hut','slinger','clubman','dinorider','hero_cave','workshop','scout','infirmary','graveyard','marketplace','warehouse','barricade'];
const st = (lv: Record<string, number>, w: Record<string, number>, res: any) => ({ resources: res, ember: 92, morale: 100, pop: { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 },
  buildings: Object.fromEntries(B.map((b) => [b, { level: lv[b] || 0, workers: w[b] || 0 }])), sapphires: 0, vipPoints: 0, inventory: {}, stamina: 120, completedTechs: [],
  troopTiers: { slinger: { 1: 0 }, clubman: { 1: 0 }, dinorider: { 1: 0 } }, activeTrainings: { slinger: null, clubman: null, dinorider: null } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const g = await api('/api/v1/auth/guest', null, {}); const t = g.json.token;
  await api('/api/v1/world/settlement', t, { tribeName: '[Bot] Spike 2' });
  let s = await api('/api/v1/economy/sync', t, { state: st({}, {}, { meat: 100, wood: 160, stone: 50, fur: 35 }), claims: [] });
  const lv: Record<string, number> = {};
  for (const id of ['bonfire', 'lumber']) {
    const c = await api('/api/v1/economy/command', t, { type: 'build_start', buildingId: id });
    const f = await api('/api/v1/economy/command', t, { type: 'build_finish_free', buildingId: id });
    console.log(id, 'bauen', c.json.ok, c.json.code || '', '| fertig', f.json.ok, f.json.code || '');
    if (f.json.buildings) for (const [k, v] of Object.entries<any>(f.json.buildings)) lv[k] = v.level;
  }
  const w = { bonfire: 1, lumber: 2 };
  let res = s.json.resources;
  for (let i = 0; i < 4; i++) {
    s = await api('/api/v1/economy/sync', t, { state: st(lv, w, res), claims: [] });
    console.log(`Abgleich ${i}: Holz gemeldet ${res.wood.toFixed(2)} -> Server ${s.json.resources?.wood?.toFixed(2)} (Korrektur ${s.json.corrections?.wood})`, s.json.error || '');
    res = s.json.resources;
    await sleep(15000);
  }
})();
