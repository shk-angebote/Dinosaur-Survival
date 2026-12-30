/**
 * Test-Bots: Spielen wie normale Spieler über dieselben Server-Schnittstellen (kein Browser nötig).
 * Alle Bots heißen "[Bot] ..." und sind damit als Testspieler erkennbar.
 *
 *   npx tsx tools/bots/run.ts --count 4                       (lokaler Server, http://localhost:3000)
 *   npx tsx tools/bots/run.ts --count 6 --server http://localhost:3000 --tick 10
 *
 * Sicherheit:
 *  - Fremde Server nur mit --allow-remote (ohne diesen Schalter laufen die Bots nur lokal).
 *  - Höchstens 20 Bots.
 *  - Mit --alliance <Kürzel> treten alle dieser einen Allianz bei. Dann gibt es keine Angreifer-Bots.
 *  - Notaus: Datei data/bots/STOP anlegen (oder Strg+C). Alle Bots hören sofort auf.
 *  - Die Konten (Kennung, Anmeldeschlüssel) liegen in data/bots/ und gehören nicht in Git.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BUILDING_RULES, FREE_FINISH_SEC } from '../../src/shared/buildingRules.ts';
import { NEUTRAL_INPUTS, projectEconomy } from '../../src/server/economyShadow.ts';
import {
  BOT_ALLIANCE_MIN_BONFIRE, PERSONALITIES, canStartMarch, choosePvpTarget, pvpSquad, PVP_COOLDOWN_MS, PVP_SAME_TARGET_MS, type MapSettlement, chooseGatherTarget, chooseHuntTarget, splitSquads, totalSoldiers, type MapDino, type MapNode, type TroopCounts, PERSONALITY_ORDER, BOT_PREFIX, botTribeName, chooseBuild, chooseDonation, chooseTraining, planWorkers,
  type BotView, type Personality, type Resources,
} from './brain.ts';
import {
  BUILD_SHARE, DONATE_EVERY_MS, RALLY_SHARE, REJOIN_AFTER_MS, boundTroops, chooseContribution, chooseDuty, chooseRally, chooseSkill, findAlliance, squadOf, toRallyTroops,
} from './ally.ts';

// ------------------------------------------------------------ Aufruf

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const FLAG = (name: string) => process.argv.includes(`--${name}`);

const SERVER = arg('server', 'http://localhost:3000').replace(/\/$/, '');
const MAX_BOTS = 20;
const COUNT = Math.max(1, Math.min(MAX_BOTS, Math.floor(Number(arg('count', '3'))) || 3));
const TICK_MS = Math.max(5, Math.floor(Number(arg('tick', '10'))) || 10) * 1000;
const BOT_KEY = process.env.BOT_API_KEY ?? '';
if (BOT_KEY.length < 16) { console.error('Abbruch: Die Umgebungsvariable BOT_API_KEY (mindestens 16 Zeichen) fehlt. Sie muss dieselbe sein wie beim Spielserver.'); process.exit(2); }
const IS_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(SERVER);
const DATA_DIR = path.resolve('data', 'bots');
const STOP_FILE = path.join(DATA_DIR, 'STOP');
const DEV_START = FLAG('dev-start'); // nur lokal: Bots starten mit fertigem Ausbau (zum Testen von Sammeln, Jagd, PvP)
const FIRST = Math.max(0, Math.floor(Number(arg('first', '0'))) || 0); // Namen/Persönlichkeiten ab diesem Index
const ALLIANCE = arg('alliance', '').trim(); // Kürzel einer echten Allianz, der die Bots beitreten sollen
const ACCOUNTS_FILE = path.join(DATA_DIR, `accounts-${SERVER.replace(/[^a-z0-9]+/gi, '_')}${DEV_START ? '-dev' : ''}.json`);

if (!IS_LOCAL && !FLAG('allow-remote')) {
  console.error(`Abbruch: ${SERVER} ist kein lokaler Server. Die Bots laufen nur lokal, außer du gibst --allow-remote an.`);
  process.exit(2);
}
if (DEV_START && !IS_LOCAL) { console.error('Abbruch: --dev-start gibt es nur für lokale Server.'); process.exit(2); }
if (Number(arg('count', '3')) > MAX_BOTS) console.warn(`Hinweis: höchstens ${MAX_BOTS} Bots, es werden ${COUNT} gestartet.`);

// ------------------------------------------------------------ Hilfen

interface SavedBot {
  resources: Resources; ember: number; morale: number; pop: { total: number; growthProgress: number; injured: number; injuryHealsAt: number };
  levels: Record<string, number>; tiers: Record<string, Record<number, number>>; inAlliance: boolean;
}
interface Account { uid: string; token: string; expiresAtMs: number; recoveryKey: string; settled?: boolean; saved?: SavedBot }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stopRequested = () => fs.existsSync(STOP_FILE);
const log = (name: string, msg: string) => console.log(`${new Date().toLocaleTimeString('de-DE')} ${name.padEnd(22)} ${msg}`);

function loadAccounts(): Record<string, Account> {
  try { return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')); } catch { return {}; }
}
function saveAccounts(a: Record<string, Account>): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(a, null, 2));
}

async function http(pathname: string, token: string | null, body?: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(SERVER + pathname, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Bot-Key': BOT_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json: any = {};
  try { json = JSON.parse(text); } catch { json = { ok: false, error: text.slice(0, 120) }; }
  return { status: res.status, json };
}

const BUILDING_IDS = Object.keys(BUILDING_RULES);

// ------------------------------------------------------------ ein Bot

class Bot {
  readonly name: string;
  readonly personality: Personality;
  private acct: Account;
  private resources: Resources = { meat: 100, wood: 160, stone: 50, fur: 35 };
  private ember = 92;
  private morale = 100;
  private pop = { total: 5, growthProgress: 0, injured: 0, injuryHealsAt: 0 };
  private levels: Record<string, number> = {};
  private workers: Record<string, number> = {};
  private tiers: Record<string, Record<number, number>> = { slinger: { 1: 0 }, clubman: { 1: 0 }, dinorider: { 1: 0 } };
  private slots: { buildingId: string; endsAt: number }[] = [];
  private secondQueue = false;
  private lastSimMs = 0;
  private offsetMs = 0;
  private initialized = false;
  private inAlliance = false;
  private nextAllianceTry = 0;
  private nextDonation = 0;
  private donations = 0;
  private nextHeal = 0;
  private bound: { troops: TroopCounts; marches: number } = { troops: { slinger: 0, clubman: 0, dinorider: 0 }, marches: 0 }; // Trupps für die Allianz
  private tile: { tileX: number; tileY: number } | null = null;
  private lastStatus = '';
  private world: { stamina: number; hunts: any[]; gathers: any[] } = { stamina: 0, hunts: [], gathers: [] };
  private village = { xPct: 50, yPct: 50 };
  private map: { settlements: MapSettlement[]; dinos: MapDino[]; nodes: MapNode[]; taken: Set<string>; at: number } = { settlements: [], dinos: [], nodes: [], taken: new Set(), at: 0 };
  private marchSeq = 0;
  private pvpAway: { troops: TroopCounts; until: number }[] = []; // Angriffstrupps unterwegs (zählen nicht als frei)
  private reportedBonfire = 1;
  private heroes = new Set<string>();
  private bones = 0;
  private nextBone = 0;
  private nextAttack = 0;
  private attacked = new Map<string, number>();
  private attackCount = 0;
  private lockedUntil = new Map<string, number>(); // Ziele im Nebel: erst in 10 Minuten wieder versuchen
  private gathered = 0;

  constructor(readonly index: number, acct: Account, private readonly accounts: Record<string, Account>) {
    this.name = botTribeName(index);
    this.personality = ALLIANCE ? PERSONALITIES[index % 2 ? 'gatherer' : 'peaceful'] : PERSONALITIES[PERSONALITY_ORDER[index % PERSONALITY_ORDER.length]];
    this.acct = acct;
  }

  private now(): number { return Date.now() + this.offsetMs; }
  get bonfire(): number { return this.levels.bonfire ?? 0; }

  /** Erneuert den Anmeldeschlüssel kurz vor Ablauf (mit dem Wiederherstellungsschlüssel des Gastes). */
  private async ensureToken(): Promise<boolean> {
    if (this.acct.token && this.acct.expiresAtMs - Date.now() > 120_000) return true;
    const r = await http('/api/v1/auth/guest', null, { existingGuestUid: this.acct.uid || undefined, recoveryKey: this.acct.recoveryKey || undefined });
    if (!r.json.ok) { log(this.name, `Anmeldung fehlgeschlagen: ${r.json.error ?? r.status}`); return false; }
    this.acct = { ...this.acct, uid: r.json.uid, token: r.json.token, expiresAtMs: r.json.expiresAtMs, recoveryKey: r.json.recoveryKey ?? this.acct.recoveryKey };
    this.accounts[String(this.index)] = this.acct;
    saveAccounts(this.accounts);
    return true;
  }

  private view(): BotView {
    const nowMs = this.now();
    const active = this.slots.filter((s) => s.endsAt > nowMs - 5_000);
    return {
      levels: this.levels,
      resources: this.resources,
      pop: { total: this.pop.total },
      buildingNow: active.map((s) => s.buildingId),
      freeSlot: active.length < (this.secondQueue ? 2 : 1),
    };
  }

  private takeServerTime(j: any): void {
    if (typeof j?.serverTimeMs === 'number') this.offsetMs = j.serverTimeMs - Date.now();
  }

  /** Übernimmt, was der Server nach einem Abgleich oder Befehl als maßgeblich meldet. */
  private apply(j: any): void {
    this.takeServerTime(j);
    if (j.resources) this.resources = { meat: j.resources.meat, wood: j.resources.wood, stone: j.resources.stone, fur: j.resources.fur };
    const lv = j.buildingLevels ?? (j.buildings ? Object.fromEntries(Object.entries<any>(j.buildings).map(([k, v]) => [k, v.level])) : null);
    if (lv) this.levels = { ...this.levels, ...lv };
    if (j.build) {
      this.slots = [j.build.slot1, j.build.slot2].filter(Boolean).map((s: any) => ({ buildingId: s.buildingId, endsAt: s.endsAt }));
      this.secondQueue = Boolean(j.build.secondQueuePermanent) || (j.build.secondQueueUntil ?? 0) > this.now();
    }
    if (j.troops?.tiers) this.tiers = j.troops.tiers;
    if (j.inventory && typeof j.inventory === 'object') this.bones = Number(j.inventory.bones) || 0;
    if (j.world) this.world = { stamina: j.world.stamina ?? 0, hunts: j.world.hunts ?? [], gathers: j.world.gathers ?? [] };
  }

  private stateReport() {
    return {
      resources: this.resources,
      ember: this.ember,
      morale: this.morale,
      pop: this.pop,
      buildings: Object.fromEntries(BUILDING_IDS.map((b) => [b, { level: this.levels[b] ?? 0, workers: this.workers[b] ?? 0 }])),
      heroes: {}, heroCaveFreeAt: 0, sapphires: 0, vipPoints: 0, inventory: {}, stamina: 120, completedTechs: [],
      troopTiers: this.tiers,
      activeTrainings: { slinger: null, clubman: null, dinorider: null },
    };
  }

  private async command(type: string, extra: Record<string, unknown> = {}): Promise<any> {
    const r = await http('/api/v1/economy/command', this.acct.token, { type, ...extra });
    if (r.json?.ok) this.apply(r.json);
    else this.takeServerTime(r.json);
    return r.json;
  }

  private async initialize(): Promise<boolean> {
    if (!(await this.ensureToken())) return false;
    const s = await http('/api/v1/world/settlement', this.acct.token, { tribeName: this.name, ...(ALLIANCE ? { nearAlliance: ALLIANCE } : {}) });
    if (!s.json?.ok) { log(this.name, `Dorf konnte nicht gegründet werden: ${s.json?.reason ?? s.json?.error ?? s.status}`); return false; }
    // Nach einem Neustart mit dem eigenen letzten Stand weiterspielen (nicht mit dem Startstand, sonst gälte der Unterschied als Ausgabe)
    if (DEV_START && !this.acct.saved) {
      this.levels = { bonfire: 6, hut: 6, lumber: 4, hunter: 4, quarry: 4, slinger: 3, clubman: 3, marketplace: 1, warehouse: 2, hero_cave: 2 };
      this.resources = { meat: 3000, wood: 3000, stone: 3000, fur: 3000 };
      this.pop = { total: 40, growthProgress: 0, injured: 0, injuryHealsAt: 0 };
      this.tiers = { slinger: { 1: 80 }, clubman: { 1: 40 }, dinorider: { 1: 0 } };
    }
    const sv = this.acct.saved;
    if (sv) {
      this.resources = { ...sv.resources }; this.ember = sv.ember; this.morale = sv.morale; this.pop = { ...sv.pop };
      this.levels = { ...sv.levels }; this.tiers = structuredClone(sv.tiers); this.inAlliance = sv.inAlliance;
    }
    this.lastSimMs = Date.now();
    const sync = await http('/api/v1/economy/sync', this.acct.token, { state: this.stateReport(), claims: [] });
    if (!sync.json?.ok) { log(this.name, `Erster Abgleich abgelehnt: ${sync.json?.error ?? sync.status}`); return false; }
    this.apply(sync.json);
    this.lastSimMs = this.now();
    this.initialized = true;
    if (this.bonfire > 1) { const u = await http('/api/v1/world/settlement', this.acct.token, { tribeName: this.name, bonfireLevel: this.bonfire }); if (u.json?.ok) this.reportedBonfire = this.bonfire; }
    this.acct.settled = true;
    this.accounts[String(this.index)] = this.acct;
    saveAccounts(this.accounts);
    const st = s.json.settlement ?? {};
    if (typeof st.tileX === 'number') this.tile = { tileX: st.tileX, tileY: st.tileY };
    if (typeof st.tileX === 'number') this.village = { xPct: st.tileX / 12, yPct: st.tileY / 12 };
    log(this.name, `bereit (${this.personality.label}), Dorf @ ${st.tileX ?? '?'},${st.tileY ?? '?'}`);
    return true;
  }

  /** Ein Zug des Bots: simulieren, Arbeiter verteilen, abgleichen, bauen, ausbilden, Allianz. */
  async tick(): Promise<void> {
    if (!this.initialized && !(await this.initialize())) return;
    if (!(await this.ensureToken())) return;

    // 1. Bewohner, Glut und Moral wie im Browser mitrechnen (gleiche gemeinsame Regeln)
    const nowMs = this.now();
    if (nowMs > this.lastSimMs) {
      const shadow = {
        resources: { ...this.resources }, ember: this.ember, morale: this.morale, pop: { ...this.pop },
        buildings: Object.fromEntries(BUILDING_IDS.map((b) => [b, { level: this.levels[b] ?? 0, workers: this.workers[b] ?? 0 }])),
      };
      try {
        const p = projectEconomy(shadow as any, { ...NEUTRAL_INPUTS }, this.acct.uid, this.lastSimMs, nowMs);
        // Auch die Ressourcen mitrechnen (wie der Browser): Wer den alten Stand meldet, dessen Produktion zählt der Server als Ausgabe
        this.resources = { meat: p.state.resources.meat, wood: p.state.resources.wood, stone: p.state.resources.stone, fur: p.state.resources.fur };
        this.ember = p.state.ember;
        this.morale = p.state.morale;
        this.pop = { ...p.state.pop };
      } catch { /* im Zweifel mit den alten Werten weiterspielen */ }
      this.lastSimMs = nowMs;
    }

    // 2. Arbeiter verteilen
    this.workers = planWorkers(this.view(), this.personality);

    // 3. Abgleich mit dem Server
    const sync = await http('/api/v1/economy/sync', this.acct.token, { state: this.stateReport(), claims: [] });
    if (!sync.json?.ok) { log(this.name, `Abgleich abgelehnt: ${sync.json?.error ?? sync.status}`); return; }
    this.apply(sync.json);

    // 4. Kurz vor Schluss kostenlos fertigstellen (wie ein Spieler mit dem Gratis-Abschluss)
    for (const s of [...this.slots]) {
      if (s.endsAt - this.now() <= FREE_FINISH_SEC * 1000) {
        const r = await this.command('build_finish_free', { buildingId: s.buildingId });
        if (r.ok) log(this.name, `${s.buildingId} fertig (Stufe ${this.levels[s.buildingId] ?? '?'})`);
      }
    }

    // 5. Bauen
    const pick = chooseBuild(this.view(), this.personality);
    if (pick) {
      const r = await this.command('build_start', { buildingId: pick });
      if (r.ok) log(this.name, `baut ${pick} (Stufe ${(this.levels[pick] ?? 0) + 1})`);
      else if (!['no_slot', 'already_building'].includes(r.code)) log(this.name, `Bau von ${pick} abgelehnt: ${r.code ?? r.error}`);
    }

    // 6. Truppen ausbilden
    const train = chooseTraining(this.view(), this.personality);
    if (train) {
      const r = await this.command('troop_train', { troopType: train.troopType, count: train.count });
      if (r.ok) log(this.name, `bildet ${r.trainedCount ?? train.count} ${train.troopType} aus`);
    }

    // 6a. Das Dorf meldet sein Signalfeuer (wie der Browser), sonst gilt es für andere als Anfänger
    if (this.bonfire !== this.reportedBonfire) {
      const u = await http('/api/v1/world/settlement', this.acct.token, { tribeName: this.name, bonfireLevel: this.bonfire });
      if (u.json?.ok) this.reportedBonfire = this.bonfire;
    }

    // 6b. Märsche: Beute abholen, Sammeln und Jagen
    await this.heroStep();
    // Allianz vor Sammeln: Sonst wären alle Soldaten schon unterwegs
    if (ALLIANCE && this.bonfire >= BOT_ALLIANCE_MIN_BONFIRE) await this.memberStep();
    await this.marchStep();
    await this.pvpStep();

    // 7. Allianz (ab Signalfeuer 6) und Spenden
    if (!ALLIANCE && this.bonfire >= BOT_ALLIANCE_MIN_BONFIRE) await this.allianceStep();

    this.acct.saved = { resources: { ...this.resources }, ember: this.ember, morale: this.morale, pop: { ...this.pop }, levels: { ...this.levels }, tiers: structuredClone(this.tiers), inAlliance: this.inAlliance };
    this.accounts[String(this.index)] = this.acct;
    saveAccounts(this.accounts);

    const status = `Feuer ${this.bonfire}, Bewohner ${Math.floor(this.pop.total)}, Holz ${Math.floor(this.resources.wood)}`;
    if (this.slots.length === 0 && status !== this.lastStatus) { log(this.name, `wartet (${status})`); this.lastStatus = status; }
  }

  private freeSoldiers(): TroopCounts {
    const free: TroopCounts = { slinger: 0, clubman: 0, dinorider: 0 };
    for (const k of Object.keys(free) as (keyof TroopCounts)[]) free[k] = Object.values(this.tiers[k] ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
    const nowMs = this.now();
    this.pvpAway = this.pvpAway.filter((a) => a.until > nowMs);
    for (const j of [...this.world.hunts, ...this.world.gathers, ...this.pvpAway.map((a) => ({ troops: a.troops })), this.bound]) for (const k of Object.keys(free) as (keyof TroopCounts)[]) free[k] = Math.max(0, free[k] - (j.troops?.[k] ?? 0));
    return free;
  }

  private async refreshMap(): Promise<void> {
    if (Date.now() - this.map.at < 30_000) return;
    this.map.at = Date.now();
    const r = await http('/api/v1/world/state', this.acct.token);
    if (!r.json?.dynamicSpawns) return;
    const sp: any[] = r.json.dynamicSpawns;
    this.map.dinos = sp.filter((d) => d.kind === 'dino').map((d) => ({ id: d.id, speciesId: d.speciesId, level: d.level, xPct: d.xPct, yPct: d.yPct, busy: Boolean(d.busy) }));
    this.map.nodes = sp.filter((d) => d.kind === 'node').map((d) => ({ id: d.id, resource: d.resource, remaining: d.remaining, xPct: d.xPct, yPct: d.yPct }));
    this.map.settlements = (r.json.settlements ?? []).map((x: any) => ({ uid: String(x.uid), tribeName: String(x.tribeName ?? ''), bonfireLevel: Number(x.bonfireLevel) || 0, shieldUntil: Number(x.shieldUntil) || 0 }));
    this.map.taken = new Set((r.json.nodeOccupants ?? []).map((o: any) => String(o.nodeId ?? o.id ?? '')));
  }

  /** Heldenhöhle: Gratis-Knochen holen und beschwören (Helden helfen beim Sammeln). */
  private async heroStep(): Promise<void> {
    if ((this.levels.hero_cave ?? 0) < 1) return;
    const nowMs = Date.now();
    if (nowMs >= this.nextBone) {
      this.nextBone = nowMs + 5 * 60_000;
      const r = await this.command('cave_free_bone');
      if (r.ok) this.bones += 1;
      else if (!['cooldown'].includes(r.code)) log(this.name, `Gratis-Knochen abgelehnt: ${r.code ?? r.error}`);
    }
    if (this.bones >= 1) {
      const r = await this.command('cave_summon', { banner: 'normal', count: 1 });
      if (r.ok) {
        this.bones = Math.max(0, this.bones - 1);
        for (const x of r.summonResults ?? []) if (x.kind === 'hero') { if (!this.heroes.has(x.heroId)) log(this.name, `neuer Held: ${x.heroId}`); this.heroes.add(x.heroId); }
      }
    }
  }

  private freeHeroIds(max: number): string[] {
    const away = new Set([...this.world.hunts, ...this.world.gathers].flatMap((j) => j.heroIds ?? []));
    return [...this.heroes].filter((h) => !away.has(h)).slice(0, max);
  }

  /** Angriff auf einen anderen Bot (nur Angreifer-Bots; echte Spieler sind ausgeschlossen). */
  private async pvpStep(): Promise<void> {
    if (this.personality.id !== 'raider' || Date.now() < this.nextAttack) return;
    const free = this.freeSoldiers();
    const out = this.world.hunts.length + this.world.gathers.length;
    if (!canStartMarch(out, this.world.stamina, false)) return;
    await this.refreshMap();
    const target = choosePvpTarget({ uid: this.acct.uid, bonfire: this.bonfire, personality: this.personality.id, soldiers: totalSoldiers(free) }, this.map.settlements, this.attacked, Date.now(), new Set(Object.values(this.accounts).map((a) => a.uid).filter(Boolean)));
    if (!target) return;
    this.nextAttack = Date.now() + PVP_COOLDOWN_MS;
    this.attacked.set(target.uid, Date.now() + PVP_SAME_TARGET_MS);
    const squad = pvpSquad(free);
    const r = await http('/api/v1/world/pvp/attack', this.acct.token, { targetUid: target.uid, heroIds: [], troops: squad, acceptShieldLoss: true });
    if (r.json?.ok) { this.attackCount++; this.pvpAway.push({ troops: squad, until: Number(r.json.attack?.returnsAt) || this.now() + 10 * 60_000 }); log(this.name, `greift ${target.tribeName} an mit ${totalSoldiers(squad)} Soldaten`); }
    else log(this.name, `Angriff auf ${target.tribeName} abgelehnt: ${r.json?.code ?? r.json?.error ?? r.status}`);
  }

  private async marchStep(): Promise<void> {
    const nowMs = this.now();
    // Beute abholen
    for (const g of [...this.world.gathers]) {
      if (g.resolved && nowMs >= g.returnAt) {
        const r = await this.command('gather_collect', { expeditionId: g.id });
        if (r.ok) { this.gathered++; log(this.name, `sammelt ein: ${r.gatherCollected?.amount ?? 0} ${r.gatherCollected?.resource ?? ''}`); }
      }
    }
    for (const h of [...this.world.hunts]) {
      if (nowMs >= h.returnAt) {
        const r = await this.command('hunt_collect', { expeditionId: h.id });
        if (r.ok) log(this.name, `Jagd beendet (${r.huntCollected?.victory ? 'Sieg' : 'verloren'})`);
      }
    }
    const free = this.freeSoldiers();
    // Angreifer-Bots behalten die Hälfte ihrer Soldaten für Angriffe zu Hause
    if (this.personality.id === 'raider' && this.bonfire >= BOT_ALLIANCE_MIN_BONFIRE) for (const k of Object.keys(free) as (keyof TroopCounts)[]) free[k] = Math.floor(free[k] * 0.4);
    // In einer echten Allianz bleibt mindestens ein Trupp für Bau und Rallye daheim
    if (this.inAlliance && ALLIANCE) { const total = this.world.gathers.reduce((n, g) => n + totalSoldiers(g.troops ?? { slinger: 0, clubman: 0, dinorider: 0 }), 0); if (total * 2 >= totalSoldiers(free)) return; for (const k of Object.keys(free) as (keyof TroopCounts)[]) free[k] = Math.floor(free[k] * 0.3); }
    if (totalSoldiers(free) === 0) return;
    await this.refreshMap();
    const out = this.world.hunts.length + this.world.gathers.length + this.bound.marches;
    const mine = new Set(this.world.gathers.map((g) => g.nodeId));
    const lockedNow = [...this.lockedUntil].filter(([, t]) => t > Date.now()).map(([k]) => k);
    const taken = new Set([...this.map.taken, ...mine, ...lockedNow]);
    const personality = this.personality;
    // Erst schauen, ob eine Jagd mit allen freien Soldaten lohnt, dann teilen
    const huntProbe = canStartMarch(out, this.world.stamina, true) ? chooseHuntTarget(this.map.dinos, this.village, free, personality, this.tiers) : null;
    const gatherProbe = canStartMarch(out, this.world.stamina, false) ? chooseGatherTarget(this.map.nodes, this.village, this.resources, taken, personality) : null;
    const { hunt, gather } = splitSquads(free, personality, Boolean(huntProbe), Boolean(gatherProbe));
    const huntTarget = huntProbe && totalSoldiers(hunt) > 0 ? chooseHuntTarget(this.map.dinos, this.village, hunt, personality, this.tiers) : null;
    if (gatherProbe && totalSoldiers(gather) > 0) {
      const id = `bot${this.index}_${Date.now().toString(36)}${this.marchSeq++}`;
      const r = await this.command('gather_start', { expeditionId: id, targetId: gatherProbe.id, itemIds: this.freeHeroIds(1), huntTroops: gather, travelSec: 20 });
      if (r.ok) { log(this.name, `schickt ${totalSoldiers(gather)} Soldaten zum Sammeln (${gatherProbe.resource})`); this.map.nodes = this.map.nodes.filter((n) => n.id !== gatherProbe.id); }
      else if (!['busy', 'stamina', 'node_empty', 'locked', 'node_own_busy'].includes(r.code)) log(this.name, `Sammeln abgelehnt: ${r.code ?? r.error}`);
      else if (r.code === 'node_empty') this.map.nodes = this.map.nodes.filter((n) => n.id !== gatherProbe.id);
      else if (r.code === 'locked') this.lockedUntil.set(gatherProbe.id, Date.now() + 600_000);
    }
    if (huntTarget) {
      const id = `bot${this.index}_${Date.now().toString(36)}${this.marchSeq++}`;
      const r = await this.command('hunt_start', { expeditionId: id, targetId: huntTarget.id, huntTroops: hunt, itemIds: [], travelSec: 20 });
      if (r.ok) { log(this.name, `jagt ${huntTarget.speciesId} Stufe ${huntTarget.level}`); this.map.dinos = this.map.dinos.filter((d) => d.id !== huntTarget.id); }
      else if (!['busy', 'stamina', 'dino_busy', 'locked'].includes(r.code)) log(this.name, `Jagd abgelehnt: ${r.code ?? r.error}`);
    }
  }

  /** Mitglied einer echten Allianz (--alliance): beitreten, Rallye, Baustelle und Besatzung, spenden. */
  private async memberStep(): Promise<void> {
    const mine = await http('/api/v1/alliances/mine', this.acct.token);
    if (!mine.json?.ok) return;
    this.takeServerTime(mine.json);
    const a = mine.json.alliance;
    if (!a || a.tag.toLowerCase() !== ALLIANCE.toLowerCase()) {
      if (this.inAlliance) { this.inAlliance = false; this.nextAllianceTry = Date.now() + REJOIN_AFTER_MS; log(this.name, 'ist nicht mehr in der Allianz'); }
      // Nach dem Entfernen laufen die Trupps noch heim: bis zum nächsten Versuch gelten sie als unterwegs
      if (Date.now() < this.nextAllianceTry) return;
      this.bound = boundTroops(null, [], this.acct.uid, this.now());
      if (!a) await this.joinTarget();
      return;
    }
    this.inAlliance = true;
    // Verwundete aus Rallyes heilen; ohne Verwundete oder Rohstoffe lehnt der Server einfach ab
    if ((this.levels.infirmary ?? 0) > 0 && Date.now() >= this.nextHeal) {
      this.nextHeal = Date.now() + 5 * 60_000;
      const h = await this.command('troop_heal_start', { injured: { slinger: 20, clubman: 20, dinorider: 20 } });
      if (h.ok) log(this.name, `heilt ${h.trainedCount} Verwundete`);
    }
    const list = await http('/api/v1/rallies', this.acct.token);
    const rallies = list.json?.rallies ?? [];
    this.bound = boundTroops(a, rallies, this.acct.uid, this.now());

    const canMarch = () => canStartMarch(this.world.hunts.length + this.world.gathers.length + this.bound.marches, this.world.stamina, false);
    const bind = (t: TroopCounts) => { for (const k of Object.keys(t) as (keyof TroopCounts)[]) this.bound.troops[k] += t[k]; };
    const rally = this.tile && canMarch() ? chooseRally(rallies, this.acct.uid, this.tile, this.now()) : null;
    if (rally) {
      const squad = squadOf(this.freeSoldiers(), RALLY_SHARE, rally.max);
      if (totalSoldiers(squad) > 0) {
        const r = await http('/api/v1/rallies/join', this.acct.token, { rallyId: rally.rallyId, participant: { troops: toRallyTroops(squad), heroIds: [] } });
        if (r.json?.ok) { bind(squad); log(this.name, `zieht bei der Rallye mit (${totalSoldiers(squad)} Soldaten)`); }
        else log(this.name, `Rallye abgelehnt: ${r.json?.error ?? r.status}`);
      }
    }
    const duty = chooseDuty(a, this.acct.uid, this.index, this.now());
    if (duty?.do === 'recall') {
      const r = await http('/api/v1/alliances/construction/recall', this.acct.token, { target: duty.target });
      if (r.json?.ok) log(this.name, 'holt seine Besatzung zurück');
    } else if (duty && canMarch()) {
      const squad = squadOf(this.freeSoldiers(), BUILD_SHARE, duty.max);
      if (totalSoldiers(squad) > 0) {
        const r = await http('/api/v1/alliances/construction/send', this.acct.token, { target: duty.target, troops: squad, heroIds: [] });
        if (r.json?.ok) { bind(squad); this.bound.marches++; log(this.name, `schickt ${totalSoldiers(squad)} Soldaten ${duty.target === 'site' ? 'zur Baustelle' : 'als Besatzung'}`); }
        else log(this.name, `Trupp fürs Bauwerk abgelehnt: ${r.json?.error ?? r.status}`);
      }
    }

    if (Date.now() < this.nextDonation) return;
    // Abwechselnd in die Forschung und ins Lager
    const skillId = this.donations % 2 === 0 ? chooseSkill(a) : null;
    const gift = skillId ? chooseContribution(this.resources) : null;
    this.donations++;
    this.nextDonation = Date.now() + Math.round(DONATE_EVERY_MS * (0.8 + Math.random() * 0.4));
    if (skillId && gift) {
      const r = await http('/api/v1/alliances/skill/contribute', this.acct.token, { skillId, resource: gift.resource, packs: gift.packs });
      const paid = Number(r.json?.charged?.[gift.resource]) || 0;
      if (r.json?.ok) { this.resources = { ...this.resources, [gift.resource]: this.resources[gift.resource] - paid }; log(this.name, `spendet ${paid} ${gift.resource} in die Forschung`); }
      else log(this.name, `Forschungsspende abgelehnt: ${r.json?.error ?? r.status}`);
    } else await this.donateToWarehouse();
  }

  /** Offene Allianz: beitreten. Geschlossene: anfragen, der Anführer entscheidet. */
  private async joinTarget(): Promise<void> {
    this.nextAllianceTry = Date.now() + 10 * 60_000;
    const list = await http(`/api/v1/alliances?q=${encodeURIComponent(ALLIANCE)}`, this.acct.token);
    const goal = findAlliance(list.json?.alliances ?? [], ALLIANCE);
    if (!goal) { log(this.name, `findet die Allianz [${ALLIANCE}] nicht`); return; }
    const r = await http(goal.openJoin ? '/api/v1/alliances/join' : '/api/v1/alliances/requests/send', this.acct.token, { allianceId: goal.allianceId, tribeName: this.name, bonfireLevel: this.bonfire });
    if (r.json?.ok && goal.openJoin) this.inAlliance = true;
    if (r.json?.ok && !goal.openJoin) this.nextAllianceTry = Date.now() + 60 * 60_000; // nicht drängeln
    log(this.name, r.json?.ok ? `${goal.openJoin ? 'tritt bei' : 'fragt an'}: [${goal.tag}] ${goal.name}` : `Beitritt abgelehnt: ${r.json?.error ?? r.status}`);
  }

  private async allianceStep(): Promise<void> {
    const nowMs = Date.now();
    if (this.personality.id === 'raider') return;
    if (!this.inAlliance) {
      if (nowMs < this.nextAllianceTry) return;
      this.nextAllianceTry = nowMs + 60_000;
      const mine = await http('/api/v1/alliances/mine', this.acct.token);
      if (mine.json?.alliance) { this.inAlliance = true; return; }
      const list = await http('/api/v1/alliances?onlyOpen=1&q=bot-bund&sort=members', this.acct.token);
      const open = (list.json?.alliances ?? []).find((a: any) => String(a.name).toLowerCase().startsWith('bot-bund') && String(a.leaderTribeName ?? '').startsWith(BOT_PREFIX));
      if (open) {
        const j = await http('/api/v1/alliances/join', this.acct.token, { allianceId: open.allianceId, tribeName: this.name, bonfireLevel: this.bonfire });
        if (j.json?.ok) { this.inAlliance = true; log(this.name, `tritt [${open.tag}] ${open.name} bei`); }
        return;
      }
      for (let i = 0; i < 26; i++) {
        const tag = `BT${String.fromCharCode(65 + ((this.index + i) % 26))}`;
        const c = await http('/api/v1/alliances/create', this.acct.token, { name: `Bot-Bund ${tag}`, tag, tribeName: this.name, bonfireLevel: this.bonfire, openJoin: true });
        if (c.json?.ok) { this.inAlliance = true; log(this.name, `gründet [${tag}] Bot-Bund ${tag}`); return; }
        if (c.status !== 409) { log(this.name, `Allianz-Gründung abgelehnt: ${c.json?.error ?? c.status}`); return; }
      }
      return;
    }
    if (nowMs < this.nextDonation) return;
    this.nextDonation = nowMs + 90_000;
    await this.donateToWarehouse();
  }

  private async donateToWarehouse(): Promise<void> {
    const d = chooseDonation(this.resources, this.personality);
    if (!d) return;
    const r = await http('/api/v1/alliances/warehouse/donate', this.acct.token, { resource: d.resource, amount: d.amount });
    if (r.json?.ok) {
      log(this.name, `spendet ${d.amount} ${d.resource}`);
      // Die Spende hat der Server aus dem Buch genommen: Bestand beim nächsten Abgleich neu holen
      this.resources = { ...this.resources, [d.resource]: this.resources[d.resource] - d.amount };
    } else if (r.status === 404) this.inAlliance = false;
  }
}

// ------------------------------------------------------------ Hauptprogramm

/** Entfernt alle Bot-Dörfer, die in der Kontendatei stehen, vom Server (der Server prüft zusätzlich den Bot-Namen). */
async function removeAll(): Promise<void> {
  const accounts = loadAccounts();
  const uids = Object.values(accounts).map((a) => a.uid).filter(Boolean);
  if (uids.length === 0) { console.log('Keine Bot-Konten gefunden.'); return; }
  const r = await http('/api/v1/bots/remove', null, { uids });
  if (!r.json?.ok) { console.error('Entfernen fehlgeschlagen:', r.json?.error ?? r.status); process.exit(1); }
  console.log(`${r.json.removed} von ${uids.length} Bot-Dörfern entfernt. Konten-Datei wird geleert.`);
  saveAccounts({});
}

async function main(): Promise<void> {
  if (FLAG('remove-all')) { await removeAll(); return; }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (stopRequested()) { console.log(`Die Datei ${STOP_FILE} existiert noch. Lösche sie, wenn die Bots wieder laufen sollen.`); return; }
  const accounts = loadAccounts();
  const bots: Bot[] = [];
  for (let i = 0; i < COUNT; i++) {
    const acct = accounts[String(FIRST + i)] ?? { uid: '', token: '', expiresAtMs: 0, recoveryKey: '' };
    bots.push(new Bot(FIRST + i, acct, accounts));
  }
  console.log(`Starte ${bots.length} Test-Bots auf ${SERVER}${ALLIANCE ? `, Allianz [${ALLIANCE}]` : ''} (Takt ${TICK_MS / 1000} s). Notaus: Datei ${path.relative(process.cwd(), STOP_FILE)} anlegen oder Strg+C.`);
  for (const b of bots) console.log(`  ${b.name}  ${b.personality.label}`);

  let running = true;
  process.on('SIGINT', () => { running = false; });
  await Promise.all(bots.map(async (bot, i) => {
    await sleep(i * 700); // nicht alle gleichzeitig
    while (running && !stopRequested()) {
      try { await bot.tick(); } catch (e) { log(bot.name, `Fehler: ${(e as Error).message}`); }
      await sleep(TICK_MS + Math.floor(Math.random() * 1500));
    }
  }));
  console.log(stopRequested() ? 'Notaus-Datei gefunden: Alle Bots sind angehalten.' : 'Bots beendet.');
}

main().catch((e) => { console.error('Fehler:', e); process.exit(1); });
