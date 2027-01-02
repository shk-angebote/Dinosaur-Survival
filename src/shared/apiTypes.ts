import type { BuilderReturn, ConstructionBuilder, ConstructionDTO } from './allianceConstruction.ts';
import type { TraderOffer, TraderResource, TraderState } from './traderRules.ts';
import type { VipShopState } from './shopGoods.ts';
import type { EarnedSkins } from './skinRules.ts';
import type { RouletteSpin, RouletteView } from './rouletteRules.ts';
import type { HeroCaveState } from './heroCaveRules.ts';
import type { VolcanoContribution } from './volcanoGarrison.ts';
import type { PlannedEvents } from './eventCalendar.ts';
import type { FireChunkDTO, FireRainDTO, FireRainTally } from './fireRain.ts';
import type { HeroStateDTO } from "./heroRules.ts";
import type { GearItemDTO } from "./gearRules.ts";
import type { CompanionId, CompanionMarchDTO, CompanionSkin, CompanionsDTO } from './companionRules.ts';
import type { RallyAutoDTO } from './rallyAuto.ts';
import type { AllianceEconomyBonus } from './allianceEconomy.ts';
/**
 * Einheitliche API-Verträge (v1) für Web-Client (React + Three.js),
 * Node.js-Spielserver (Cloud Run) und alle Clients (Web, Android, iOS, Steam).
 */

export interface BuildingLevelDTO {
  level: number;
  workers: number;
}

export interface BuildQueueEntryDTO {
  buildingKey: string;
  startedAt: number;
  completesAt: number;
}

export interface EconomyStateDTO {
  resources: Record<ResourceKey, number>;
  buildings: Record<string, BuildingLevelDTO>;
  queues: {
    builds: BuildQueueEntryDTO[];
  };
  lastUpdatedAt: number;
}

export interface PlayerSaveDTO {
  uid: string;
  schemaVersion: number;
  tribeName: string;
  state: Record<string, unknown>;
  economy?: EconomyStateDTO;
  updatedAt: number;
}

/** Laufender Ausbau auf dem Server (M3a). Zeiten in Serverzeit (ms). */
export interface BuildJobDTO {
  buildingId: string;
  targetLevel: number;
  startedAt: number;
  endsAt: number;
}

export interface BuildStateDTO {
  slot1: BuildJobDTO | null;
  slot2: BuildJobDTO | null;
  /** Ende der zeitlich begrenzten 2. Bauschleife (0 = nicht freigeschaltet). */
  secondQueueUntil: number;
  secondQueuePermanent: boolean;
}

/** Wirtschaftsbuch eines Spielers auf dem Server (M2b): der maßgebliche Bestand an Rohstoffen. */
/** Eine vom Server entschiedene Dinojagd. Beute und Verluste bucht erst `hunt_collect`. */
export interface HuntJobDTO {
  id: string;
  dinoId: string;
  speciesId: string;
  dinoLevel: number;
  heroIds: string[];
  troops: Record<TroopKey, number>;
  /** Mitziehender Begleiter aus dem Stall. */
  companion?: CompanionMarchDTO;
  squadPower: number;
  dinoPower: number;
  victory: boolean;
  /** Verletzte und Gefallene. Nicht `troopsLost`: So hießen sie bis 0.12.2, und Spielseiten von damals ziehen sie unter diesem Namen selbst ab. */
  losses: Record<TroopKey, number>;
  resources: Partial<Record<ResourceKey, number>>;
  items: Record<string, number>;
  xp: number;
  startedAt: number;
  /** Marsch hin: Ankunft beim Dino (Serverzeit), nach einem Rückruf der Zeitpunkt der Umkehr. */
  arriveAt: number;
  /** Rückkehr: ab hier darf `hunt_collect` kommen. */
  returnAt: number;
}

/** Ein vom Server berechneter Sammelzug. Rohstoffe und Zusatzbeute werden erst bei `gather_collect` gutgeschrieben. */
export interface GatherJobDTO {
  id: string;
  /** Sammelstelle oder Glutbrocken (`isFireChunkId`). Beim Brocken stehen Beute und Zeiten schon beim Start fest. */
  nodeId: string;
  resource: ResourceKey;
  /** Stufe der Sammelstelle beim Start (bestimmt Zusatzbeute). */
  level: number;
  heroIds: string[];
  troops: Record<TroopKey, number>;
  /** Mitziehender Begleiter aus dem Stall. */
  companion?: CompanionMarchDTO;
  squadPower: number;
  /** Menge, die der Server beim Start für diesen Trupp aus der Stelle reserviert hat. */
  amount: number;
  /** So viel wird aus einer Einheit der Stelle (1.12 = 12 % mehr: Helden und passende Soldatenstufe). Steht seit der Ankunft fest, fehlt ohne Zuschlag. */
  yieldMult?: number;
  items: Record<string, number>;
  xp: number;
  startedAt: number;
  /** Ankunft an der Stelle (Serverzeit). */
  arriveAt: number;
  gatherEndsAt: number;
  /** Rückkehr: ab hier darf der Ertrag abgeholt werden. */
  returnAt: number;
  /** Marschzeit in Sekunden (einfach). */
  travelSec: number;
  /** Stand der Stelle beim Start; wurde sie inzwischen neu gesetzt, kommt der Trupp mit leeren Händen zurück. */
  nodeVersion: number;
  /** false, solange der Trupp noch unterwegs zur Stelle ist: Menge und Zeiten stehen erst nach der Ankunft fest. */
  resolved: boolean;
  /** Vom Spieler zurückgerufen: Der Zug zählt nicht für das Wochenziel „Sammeln“. */
  recalled?: boolean;
  /** Kampf um die Stelle (als Angreifer oder vertriebener Besetzer), vom Server entschieden. */
  contest?: {
    role: 'attacker' | 'defender';
    won: boolean;
    /** Kampfkraft beider Trupps vor dem Kampf. */
    ownPower: number;
    otherPower: number;
    otherUid: string;
    at: number;
    /** Eigene Verwundete. Vom Trupp sind sie schon abgezogen, fürs Krankenzelt sind sie vorgemerkt. */
    lost: Record<TroopKey, number>;
  };
}

/** Ein Zug durch die Kammern einer Dino-Höhle. Er ist beim Losschicken entschieden; Beute, Fortschritt und Verwundete bucht erst `delve_collect`. */
export interface DelveJobDTO {
  id: string;
  caveId: string;
  /** Kampf, mit dem die Allianz die Höhle gewonnen hat (Beginn, zugleich seine Kennung): Zu dieser Woche zählt der Zug. */
  fight: number;
  /** Erste Kammer und Ziel des Zugs. */
  from: number;
  to: number;
  /** Letzte Kammer, die der Trupp betritt: das Ziel oder die, die zu stark war. */
  reached: number;
  victory: boolean;
  heroIds: string[];
  troops: Record<TroopKey, number>;
  wounded: Record<TroopKey, number>;
  /** Mitziehender Begleiter aus dem Stall. */
  companion?: CompanionMarchDTO;
  startedAt: number;
  /** Ankunft an der Höhle (Serverzeit). */
  arriveAt: number;
  /** Aufbruch zum Heimweg. */
  leavesAt: number;
  /** Rückkehr: ab hier darf die Beute abgeholt werden. */
  returnAt: number;
}

export interface WorldStateDTO {
  stamina: number;
  staminaRegenAt: number;
  marketClaimAt: number;
  hunts: HuntJobDTO[];
  gathers?: GatherJobDTO[];
  delves?: DelveJobDTO[];
  /** Geräumte Kammern je Dino-Höhle, siehe `clearedChambers` in dinoCaves.ts. */
  chambers?: Record<string, import('./dinoCaves.ts').ChamberProgress>;
  /** Zähler für den Glutregen: Brocken je Regen, Asche je Tag. */
  fireRain?: FireRainTally;
}

export interface EconomyLedgerDTO {
  /** Serverzeit des letzten Abgleichs (ms). */
  atMs: number;
  resources: Record<ResourceKey, number>;
  ember: number;
  morale: number;
  pop: { total: number; growthProgress: number; injured: number; injuryHealsAt: number };
  buildings: Record<string, BuildingLevelDTO>;
  /** Eingaben der Produktion (vorläufig vom Browser gemeldet). */
  inputs: {
    completedTechs: string[];
    fireMode: 'normal' | 'overheat';
    hero: { meat: number; fur: number; wood: number; stone: number; fireSave: number };
    vipResProdPct: number;
    volcano: { active: boolean; resourceProdPct: number };
    isVolcanoRuler: boolean;
    /** Allianz-Boni, vom Server aus der Allianz bestimmt und begrenzt. In älteren Büchern fehlen einzelne Werte. */
    alliance?: Partial<AllianceEconomyBonus>;
  };
  /** Verbrauchte Gutschrift-Kontingente pro Grund-Code im aktuellen Ein-Stunden-Fenster. */
  usage: Record<string, { windowStartMs: number; used: Record<ResourceKey, number>; items?: Record<string, number>; sapphires?: number }>;
  /** Zuletzt gesehene Gutschrift-Kennungen (gegen Doppelzählung bei Wiederholung). */
  seenClaimIds: string[];
  /** Bauschleifen (M3a). Fehlt bei alten Büchern, dann gilt der Browser noch als Quelle. */
  build?: BuildStateDTO;
  /** Saphir-Konto (M3a, wird mit Etappe 2 abgeglichen). */
  sapphires?: number;
  /** Gegenstände im Rucksack (M3b). Fehlt bei alten Büchern, dann wird der Bestand einmalig übernommen. */
  inventory?: Record<string, number>;
  /** Feuerring: Ende in Serverzeit (ms). */
  shieldUntil?: number;
  /** Bis dahin lässt sich kein neuer Feuerring aktivieren (nach einem Angriff). */
  shieldLockUntil?: number;
  /** Kennung der Spielseite, die gerade dran ist (src/server/onePlace.ts). */
  page?: string;
  /** VIP-Konto (M3c). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  vip?: VipAccountDTO;
  /** Feuerfürst-Skin ausgewählt; setzt der Server bei jedem Zugriff aus dem Vulkan-Stand. */
  fireLordSkin?: boolean;
  /** Tägliche Login-Belohnung (M3c). */
  daily?: DailyLoginDTO;
  /** Forschung (M4a). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  research?: ResearchStateDTO;
  /** Truppen (M4b). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  troops?: TroopStateDTO;
  /** Eingelöste Geschenkcodes (M5): jeder Code einmal pro Konto. */
  giftCodes?: string[];
  /** Vom Bot reservierte Geschenke (höchstens 10). Der Saldo bleibt unberührt, bis der Spieler das nächste Mal abgleicht. */
  pendingGifts?: PendingGiftDTO[];
  /** Gekaufte Shop-Angebote (Anzahl je Angebot), für die Kaufgrenzen. */
  shopPurchases?: Record<string, number>;
  /** Expeditionen (M5 Etappe 2a). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  expeditions?: ExpeditionStateDTO;
  /** Erkundungs-Kampagne (M5 Etappe 2b). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  exploration?: ExplorationStateDTO;
  /** Heute aus Expeditionen erhaltene Vulkanasche (Tageslimit). */
  ashDaily?: { day: number; count: number };
  /** Heutige Zufallsfunde aus Jagd, Sammeln und Expeditionen (Tageslimit, siehe playDrops.ts). */
  playDrops?: { day: number; speedups: number; teleports: number; goldenBones?: number };
  /** Auslage des Wanderhändlers (siehe traderRules.ts). */
  trader?: TraderState;
  /** Käufe dieser Woche im VIP-Laden (siehe shopGoods.ts). */
  vipShop?: VipShopState;
  /** Roulette, Herrscherpunkte und Obsidian-Fragmente (siehe rouletteRules.ts). */
  roulette?: RouletteView;
  /** Wochenziele: Zähler der laufenden Woche (siehe weeklyRules.ts). */
  weekly?: { week: number; counts: Record<string, number>; claimed?: number[] };
  /** Heldenhöhle (M5 Teil 3a): Zeitpunkt, ab dem der Gratis-Knochen wieder bereit ist. */
  heroCave?: HeroCaveState;
  /** Ausdauer und laufende Dinojagden (Aufgabe 10 B). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  world?: WorldStateDTO;
  /** Helden (M5 Teil 3b). Fehlt bei alten Büchern, dann wird der Stand einmalig übernommen. */
  heroes?: Record<string, HeroStateDTO>;
  /** Ausrüstungs-Verzeichnis (M5 Teil 3c-1), nach Gegenstands-Kennung. */
  gear?: Record<string, GearItemDTO>;
  /** Stall: Begleiter. Entsteht nur auf dem Server, eine Meldung des Browsers wird nie übernommen. */
  companions?: CompanionsDTO;
  /** Held im Vordergrund des Profils (Befehl profile_hero). Fehlt er, zeigt das Profil den stärksten. */
  profileHero?: string;
  /** Autobeitritt zu Rallyes (Befehl rally_auto). Fehlt er, war er nie eingeschaltet. */
  rallyAuto?: RallyAutoDTO;
  /** Gutschriften aus abgeschlossenem Spieler-Handel, die der Browser mit der nächsten Antwort einmalig bucht. */
  pendingCredits?: Partial<Record<ResourceKey, number>>;
  /** Geplünderte Rohstoffe: werden beim nächsten Abgleich abgezogen. */
  pendingDebits?: Partial<Record<ResourceKey, number>>;
}

/** Kampfwerte eines Trupps beim Angriff auf eine Siedlung. */
export interface PvpForceDTO {
  heroIds: string[];
  troops: { slinger: number; clubman: number; dinorider: number };
  heroBase: number;
  troopBase: number;
  /** PvP-Fähigkeiten der Helden plus VIP-Bonus in Prozent. */
  bonusPct: number;
  /** Forschung „Schildwall“: eigene Verluste werden kleiner. */
  lossFactor: number;
  /** Begleiter; Angriff und Schutz stecken schon in den Werten oben. */
  companion?: CompanionMarchDTO;
}

/** Eigener laufender Angriff, wie ihn der Browser sieht. */
export interface PvpOwnAttackDTO {
  attackId: string;
  scout?: boolean;
  defenderName: string;
  targetTile: { tileX: number; tileY: number };
  heroIds: string[];
  troops: { slinger: number; clubman: number; dinorider: number };
  startedAt: number;
  arrivesAt: number;
  returnsAt: number;
  /** Trupp zu einer Dino-Höhle. `back`: kehrt schon um; sonst sitzt er nach der Ankunft vielleicht in der Höhle. */
  cave?: { caveId: string; back: boolean };
  /** Zurückgerufen: Hier (Prozent der Karte) hat der Trupp umgedreht, arrivesAt ist dann der Zeitpunkt der Umkehr. */
  turned?: { xPct: number; yPct: number };
}

/** Angriff, der auf die eigene Siedlung zuläuft. Truppenstärke bleibt verborgen. */
export interface PvpIncomingDTO {
  attackId: string;
  attackerName: string;
  arrivesAt: number;
  /** Gesetzt, wenn es nur ein Spähtrupp ist (kein Kampf): Anzeige gelb statt rot. */
  scout?: boolean;
  /** Gesetzt, wenn der Angriff einem Bauwerk der eigenen Allianz gilt (alle Allianzmitglieder werden gewarnt). */
  structure?: { kind: 'hq' | 'hq2' | 'totem' | 'nest'; tileX: number; tileY: number };
}

export interface PvpOverviewDTO {
  own: PvpOwnAttackDTO[];
  incoming: PvpIncomingDTO[];
  /** Ab dieser Signalfeuer-Stufe darf man angreifen und angegriffen werden. */
  minBonfire?: number;
  /** Eigene Trupps in den Dino-Höhlen. */
  garrisons?: { caveId: string; heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number } }[];
  /** Dino-Höhlen, in deren Kammern der Spieler gerade darf. */
  openCaves?: string[];
}

/** Laufender Angriff auf eine Siedlung (docs/pvp.md). */
export interface PvpAttackDTO {
  attackId: string;
  /** Spähtrupp statt Angriff: keine Truppen, kein Kampf, nur ein Bericht. */
  scout?: boolean;
  attackerUid: string;
  defenderUid: string;
  attackerName: string;
  defenderName: string;
  /** Feld des Ziels beim Start: zieht der Verteidiger um, kehrt der Trupp um. */
  targetTile: { tileX: number; tileY: number };
  force: PvpForceDTO;
  startedAt: number;
  arrivesAt: number;
  returnsAt: number;
  status: 'outbound' | 'returning';
  /** Gesetzt bei Angriffen auf Allianz-Bauwerke; defenderUid ist dann `structure:<allianceId>`. */
  structure?: { allianceId: string; allianceName: string; kind: 'hq' | 'hq2' | 'totem' | 'nest'; totemId?: string };
  /** Gesetzt bei Trupps zu einer Dino-Höhle; defenderUid ist dann `cave:<caveId>`. startsAt: für welchen Freitagskampf. */
  cave?: { caveId: string; startsAt: number };
  /** Zurückgerufen: Ort der Umkehr, Prozent der Karte. */
  turned?: { xPct: number; yPct: number };
  lost?: { slinger: number; clubman: number; dinorider: number };
  /** Teil von lost, der gefallen ist. */
  fallen?: { slinger: number; clubman: number; dinorider: number };
  loot?: Partial<Record<ResourceKey, number>>;
}

export interface GiftRedeemDTO {
  code: string;
  title: string;
  summary: string;
  body: string;
  sender: string;
  rewards: { resources: Partial<Record<ResourceKey, number>>; sapphires: number; items: { id: string; label: string; quantity: number }[] };
  /** Ohne eigene Nachricht im Postfach: Ein anderer Bericht nennt die Beute schon. */
  quiet?: boolean;
}

/** Ein vom Bot reserviertes Geschenk: wird beim nächsten Abgleich dem Konto gutgeschrieben und einmalig gemeldet. */
export interface PendingGiftDTO extends GiftRedeemDTO {
  grantedAt: number;
}

export interface TroopJobDTO {
  troopType: 'slinger' | 'clubman' | 'dinorider';
  count: number;
  mode: 'train' | 'upgrade';
  fromTier?: number;
  toTier: number;
  startedAt: number;
  endsAt: number;
}

export type TroopTiersDTO = Record<'slinger' | 'clubman' | 'dinorider', Record<number, number>>;

/** Verluste aus einer Server-Schlacht (Vulkan). Der Browser sortiert sie in Krankenzelt und Friedhof. */
/** Boss-Dino auf der Weltkarte (nur per Allianz-Rallye angreifbar). */
export interface BossDTO {
  id: string;
  typeId: string;
  xPct: number;
  yPct: number;
  spawnVersion: number;
  /** Besiegt: erscheint zu diesem Zeitpunkt an anderer Stelle neu. */
  respawnAt?: number;
}

export interface TroopCasualtyDTO {
  id: string;
  /** infirmary: alle ins Krankenzelt; split: 5 % Gefallene; capacity: freie Betten, der Rest fällt; rally: genau `fallen` fallen. */
  mode: 'infirmary' | 'split' | 'capacity' | 'rally';
  /** mode 'rally': genau so viele fallen. mode 'capacity': so viele fallen auf jeden Fall (PvP-Angriff). */
  fallen?: Record<'slinger' | 'clubman' | 'dinorider', number>;
  troops: Record<'slinger' | 'clubman' | 'dinorider', number>;
  /** Erst beim Abbuchen gesetzt: Stufen, aus denen abgezogen wurde. */
  byTier?: TroopTiersDTO;
}

export interface TroopStateDTO {
  /** Truppen im Dorf je Typ und Stufe (1 bis 8). */
  tiers: TroopTiersDTO;
  /** Alles, was das Dorf verlassen hat und zurückkehren darf (Rally, Verwundete, Gefallene). */
  away: TroopTiersDTO;
  jobs: Record<'slinger' | 'clubman' | 'dinorider', TroopJobDTO | null>;
  /** Heilung im Krankenzelt (M4c): ein Auftrag. Die Truppen darin stammen aus `away`. */
  heal?: HealJobDTO | null;
  /** true, sobald der Bestand an Verwundeten/Gefallenen aus dem Browser-Bericht einmalig in `away` übernommen wurde. */
  awaySeeded?: boolean;
  /** Vom Server gebuchte Verluste: nur über Heilung oder Wiederbelebung zurück, nie über einen Browser-Bericht. */
  casualties?: TroopTiersDTO;
  /** Verluste, die beim nächsten Abgleich abgebucht werden. */
  pending?: TroopCasualtyDTO[];
  /** Nur für die Antwort: gerade abgebuchte Verluste. */
  justCasualties?: TroopCasualtyDTO[];
  /** Nur für die Antwort: seit dem letzten Aufruf fertig gewordene Aufträge. */
  justCompleted?: CompletedTrainingDTO[];
  justHealed?: CompletedHealingDTO[];
}

export interface HealJobDTO {
  troops: Record<'slinger' | 'clubman' | 'dinorider', number>;
  /** Herkunftsstufen der Truppen im Auftrag (kommen bei Fertigstellung dorthin zurück). */
  byTier: TroopTiersDTO;
  total: number;
  startedAt: number;
  endsAt: number;
  baseDurationMs: number;
}

export interface CompletedHealingDTO {
  troops: Record<'slinger' | 'clubman' | 'dinorider', number>;
  byTier: TroopTiersDTO;
  total: number;
}

export interface CompletedTrainingDTO {
  troopType: 'slinger' | 'clubman' | 'dinorider';
  count: number;
  mode: 'train' | 'upgrade';
  fromTier: number | null;
  toTier: number;
}

export interface ResearchJobDTO {
  techId: string;
  startedAt: number;
  endsAt: number;
}

export interface ResearchStateDTO {
  active: ResearchJobDTO | null;
  completed: string[];
  /** Nur für die Antwort: seit dem letzten Aufruf fertig gewordene Forschungen (wird bei jedem Abgleich neu gefüllt). */
  justCompleted?: CompletedResearchDTO[];
}

export interface CompletedResearchDTO {
  techId: string;
  rewards: BuildRewardDTO;
}

export interface VipAccountDTO {
  points: number;
  /** Tag (UTC, JJJJ-MM-TT) der letzten Abholung der täglichen VIP-Punkte. */
  dailyClaimDay: string | null;
}

export interface DailyLoginDTO {
  lastClaimDay: string | null;
  streak: number;
  total: number;
}

export type EconomyCommandType =
  | 'build_start'
  | 'build_finish_free'
  | 'build_speedup_item'
  | 'build_speedup_sapphires'
  | 'build_unlock_second_queue'
  | 'build_activate_permanent_queue'
  | 'open_crate'
  | 'vip_use_token'
  | 'vip_buy_points'
  | 'vip_claim_daily'
  | 'claim_daily_login'
  | 'research_start'
  | 'research_finish_free'
  | 'research_speedup_item'
  | 'research_speedup_sapphires'
  | 'troop_train'
  | 'troop_upgrade'
  | 'troop_speedup_item'
  | 'troop_speedup_sapphires'
  | 'troop_heal_start'
  | 'troop_heal_finish_free'
  | 'troop_heal_speedup_item'
  | 'troop_heal_speedup_sapphires'
  | 'speedup_all'
  | 'troop_revive'
  | 'teleport'
  | 'rename'
  | 'shield_buy'
  | 'shield_use'
  | 'shield_spy'
  | 'march_boost'
  | 'rally_boost'
  | 'attack_recall'
  | 'shop_buy'
  | 'trader_open'
  | 'trader_refresh'
  | 'trader_buy'
  | 'sapphire_shop_buy'
  | 'vip_shop_buy'
  | 'roulette_spin'
  | 'ruler_shop_buy'
  | 'ruler_skin_buy'
  | 'skin_select'
  | 'support_bonfire'
  | 'gift_redeem'
  | 'expedition_start'
  | 'expedition_collect'
  | 'exploration_fight'
  | 'exploration_claim_idle'
  | 'hunt_start'
  | 'hunt_recall'
  | 'hunt_collect'
  | 'stamina_claim'
  | 'weekly_claim'
  | 'gather_start'
  | 'gather_recall'
  | 'gather_collect'
  | 'cave_free_bone'
  | 'cave_summon'
  | 'hero_level_up'
  | 'hero_ascend'
  | 'hero_convert_shards'
  | 'hero_skill_up'
  | 'profile_hero'
  | 'rally_auto'
  | 'gear_open_chest'
  | 'gear_dismantle'
  | 'gear_equip'
  | 'gear_unequip'
  | 'gear_unequip_all'
  | 'gear_enhance'
  | 'gear_mastery'
  | 'gear_reforge'
  | 'delve_start'
  | 'delve_collect'
  | 'companion_ration'
  | 'companion_parcel'
  | 'companion_exchange'
  | 'companion_recruit'
  | 'companion_unlock'
  | 'companion_train'
  | 'companion_star'
  | 'companion_skin'
  | 'companion_active'
  | 'companion_skill'
  | 'companion_gear_craft'
  | 'companion_gear_improve'
  | 'companion_gear_reroll';

export interface EconomyCommandRequest {
  /** Bestätigung der Warnung: Der Angriff darf den Feuerring kosten. */
  acceptShieldLoss?: boolean;
  type: EconomyCommandType;
  /** Nur rally_auto: an oder aus und die Einstellungen (`until` bestimmt der Server). */
  rallyAuto?: { on?: unknown } & Partial<RallyAutoDTO>;
  /** Begleiter für die Befehle des Stalls. */
  companionId?: string;
  /** Nur rename: neuer Name und womit bezahlt wird. */
  tribeName?: string;
  payment?: 'token' | 'item' | 'sapphires' | 'free';
  /** Nur für teleport. */
  tileX?: number;
  tileY?: number;
  buildingId?: string;
  /** Nur speedup_all: Art des Vorgangs und ob auch allgemeine Beschleuniger verbraucht werden dürfen. */
  speedupKind?: 'build' | 'research' | 'train' | 'heal';
  allowGeneral?: boolean;
  /** Nur für build_speedup_item und open_crate. */
  itemId?: string;
  /** Nur für open_crate: Anzahl (1 bis Bestand). */
  count?: number;
  /** Nur für weekly_claim: Belohnungsstufe (0 bis 2). */
  tier?: number;
  /** Nur für delve_start: Kammer der Dino-Höhle (1 bis 10), bis zu der der Trupp gehen soll. */
  depth?: number;
  /** Nur für vip_buy_points: Anzahl Punkte (Paket oder Rest bis zur nächsten Stufe). */
  points?: number;
  /** Nur für research_start. */
  techId?: string;
  /** Nur für troop_*: Truppentyp (slinger, clubman, dinorider) und bei troop_upgrade die Ausgangsstufe. */
  troopType?: string;
  fromTier?: number;
  /** Nur troop_heal_start: Verwundete je Truppentyp laut Browser (der Server kürzt auf das, was zurückkehren darf). */
  injured?: Record<string, number>;
  /** Nur troop_revive: gewünschte Wiederbelebungen je Truppentyp. */
  revive?: Record<string, number>;
  /** Nur gift_redeem. */
  code?: string;
  /** expedition_start: Ziel. expedition_collect: Kennung. */
  targetId?: string;
  expeditionId?: string;
  /** exploration_fight: vom Browser gemeldete Truppstärke und Helden (bis Aufgabe 10). */
  squadPower?: number;
  heroes?: DinoHuntHeroInput[];
  /** cave_summon: Banner und Anzahl. */
  banner?: 'normal' | 'golden';
  /** Helden-Befehle. */
  heroId?: string;
  /** gear_enhance: Amethysten; gear_enhance/gear_mastery: zu opfernde Gegenstände. */
  smallAmethyst?: number;
  largeAmethyst?: number;
  itemIds?: string[];
  /** gear_unequip: Platz (waffe|ruestung|helm|amulett). */
  slot?: string;
  branch?: 'pvp' | 'pve';
  idx?: number;
  /** hero_ascend: gewählte Menge allgemeiner Splitter (fehlt = automatisch). */
  generalShards?: number;
  /** hunt_start: Art, Stufe, Truppen, Marschzeit (Sekunden, einfach). Ziel = targetId, Marsch-Kennung = expeditionId, Helden = itemIds. */
  speciesId?: string;
  dinoLevel?: number;
  huntTroops?: Record<string, number>;
  travelSec?: number;
}

/** Belohnung beim Fertigstellen eines Ausbaus. */
export interface BuildRewardDTO {
  sapphires: number;
  items: Record<string, number>;
}

export interface CompletedBuildDTO {
  slot: 1 | 2;
  buildingId: string;
  level: number;
  rewards: BuildRewardDTO;
}

/** Ergebnis eines Rekrutier-Versuchs. `fragments` > 0: Den Begleiter gab es schon. */
export interface RecruitResultDTO { id: CompanionId; fragments: number; /** Er hat schon alle Sterne: Es gab allgemeine Fragmente. */ common?: boolean }

export interface EconomyCommandResponse {
  trader?: TraderState;
  /** Käufe dieser Woche im VIP-Laden (siehe shopGoods.ts). */
  vipShop?: VipShopState;
  /** Roulette, Herrscherpunkte und Obsidian-Fragmente (siehe rouletteRules.ts). */
  roulette?: RouletteView;
  /** Nur trader_buy: die gekaufte Ware. */
  traderBought?: TraderOffer;
  /** Nur roulette_spin: jede Drehung der Reihe nach. */
  rouletteSpins?: RouletteSpin[];
  /** Nur sapphire_shop_buy, vip_shop_buy und ruler_shop_buy: was gutgeschrieben wurde. */
  shopBought?: { item?: string; res?: TraderResource; n: number };
  rallyAuto?: RallyAutoDTO;
  /** Stand des Stalls. */
  companions?: CompanionsDTO;
  /** Nur companion_recruit; companion_ration und companion_parcel. */
  recruits?: RecruitResultDTO[];
  ration?: Record<string, number>;
  shieldUntil?: number;
  /** Bis dahin lässt sich kein neuer Feuerring aktivieren (nach einem Angriff). */
  shieldLockUntil?: number;
  shopPurchases?: Record<string, number>;
  ok: boolean;
  error?: string;
  /** Maschinenlesbarer Ablehnungsgrund (z. B. 'no_slot', 'requirements', 'cost'). */
  code?: string;
  serverTimeMs: number;
  resources?: Record<ResourceKey, number>;
  build?: BuildStateDTO;
  buildings?: Record<string, BuildingLevelDTO>;
  sapphires?: number;
  /** Abgeschlossene Ausbauten seit dem letzten Aufruf, inklusive Belohnungen. */
  completed?: CompletedBuildDTO[];
  /** M3b: maßgeblicher Rucksack nach dem Befehl. */
  inventory?: Record<string, number>;
  /** Saphire, die dieser Befehl gekostet hat (der Browser zieht sie ab). */
  sapphiresSpent?: number;
  /** Bei build_speedup_item: eingesetzte Sekunden und Überschuss über die Restzeit hinaus. */
  usedItemSec?: number;
  /** Nur troop_train/troop_upgrade: tatsächlich beauftragte Menge (kann kleiner als angefragt sein). */
  trainedCount?: number;
  excessSec?: number;
  /** Bei Beschleunigern: kleinere Beschleuniger, die der Server für den Überschuss gutgeschrieben hat. */
  speedupRefunds?: { itemId: string; count: number }[];
  /** Nur speedup_all: verbrauchte Beschleuniger. */
  speedupsUsed?: { itemId: string; count: number }[];
  /** Bei open_crate: gutgeschriebene Rohstoffe. */
  crateGain?: Partial<Record<ResourceKey, number>>;
  crateCount?: number;
  /** M3c: Kontostände nach dem Befehl. */
  vip?: VipAccountDTO;
  daily?: DailyLoginDTO;
  research?: ResearchStateDTO;
  completedResearch?: CompletedResearchDTO[];
  troops?: { tiers: TroopTiersDTO; jobs: TroopStateDTO['jobs']; heal?: HealJobDTO | null };
  completedTraining?: CompletedTrainingDTO[];
  completedHealing?: CompletedHealingDTO[];
  /** Nur troop_revive. */
  revived?: Record<string, number>;
  totemsUsed?: number;
  /** Nur gift_redeem: eingelöster Code samt Belohnungen (bereits im Server-Konto gutgeschrieben). */
  gift?: GiftRedeemDTO;
  /** Expeditionen (laufend/fertig) und, einmalig, die eingesammelte Beute. */
  expeditions?: ExpeditionJobDTO[];
  expeditionCollected?: ExpeditionCollectedDTO;
  /** Erkundung: Stand, Kampfergebnis und gutgeschriebene Beute (nur bei Befehlen). */
  exploration?: ExplorationStateDTO;
  explorationResult?: ExplorationBattleResponse;
  /** Heldenhöhle: Zeitpunkt des nächsten Gratis-Knochens und Ziehungsergebnisse. Helden-Treffer bucht der Browser (bis Teil 3b). */
  heroCave?: HeroCaveState;
  /** Ausdauer und Jagden (nach jedem Befehl und Abgleich). */
  world?: WorldStateDTO;
  /** hunt_collect: gutgeschriebene Beute. */
  huntCollected?: { id: string; victory: boolean; resources: Partial<Record<ResourceKey, number>>; items: Record<string, number>; xp: number };
  /** gather_collect: gutgeschriebener Ertrag. */
  /** Nur weekly_claim: abgeholte Wochen-Belohnung. */
  weeklyClaimed?: { tier: number; reward: { resources: Record<ResourceKey, number>; sapphires: number; items: Record<string, number> } };
  gatherCollected?: { id: string; resource: ResourceKey; amount: number; items: Record<string, number>; xp: number; recalled?: boolean };
  /** delve_collect: der heimgekehrte Zug mit der gutgeschriebenen Beute. */
  delveCollected?: DelveJobDTO & { items: Record<string, number> };
  /** stamina_claim: gewonnene Ausdauer. */
  staminaGained?: number;
  summonResults?: SummonResultDTO[];
  /** Helden (alle), nach jedem Befehl und Abgleich. */
  heroes?: Record<string, HeroStateDTO>;
  /** Ausrüstungs-Verzeichnis (alle Gegenstände). */
  gear?: Record<string, GearItemDTO>;
  /** gear_open_chest: neu gewürfelte Gegenstände. */
  gearDrops?: GearItemDTO[];
  /** gear_dismantle: gutgeschriebene Helden-XP. */
  gearXp?: number;
  /** gear_reforge: Rückerstattung. */
  gearRefund?: { large: number; small: number; dodo: number };
  /** Ergebnis eines Helden-Befehls (nur Anzeige). */
  heroResult?: { heroId: string; kind: 'level' | 'unlocked' | 'star_part' | 'star' | 'converted' | 'skill'; deductHero?: number; deductGen?: number };
  explorationRewards?: { resources: Partial<Record<ResourceKey, number>>; items: Record<string, number> };
  vipGain?: number;
  dailyReward?: { day: number; sapphires: number; items: Record<string, number> };
}

/** Vom Browser angemeldete Gutschrift (zum Beispiel eine geöffnete Materialkiste). */
export interface EconomyClaimDTO {
  id: string;
  reason: string;
  amounts: Partial<Record<ResourceKey, number>>;
  /** Gutgeschriebene Gegenstände (M3b), Kennung -> Anzahl. */
  items?: Record<string, number>;
  /** Gutgeschriebene Saphire (M3c). */
  sapphires?: number;
}

export interface EconomySyncRequest {
  /** Teile des Spielstands, die die Wirtschaft betreffen (Ressourcen, Glut, Moral, Bevölkerung, Gebäude, economyInputs). */
  state: Record<string, unknown>;
  claims?: EconomyClaimDTO[];
  /** Kennung dieser Spielseite, bei jedem Laden neu. */
  page?: string;
  /** Erster Abgleich nach dem Öffnen: Diese Seite übernimmt das Dorf, es gilt das Buch des Servers. */
  takeOver?: boolean;
}

export type EconomyClaimStatus = 'approved' | 'partial' | 'duplicate' | 'rejected';

export interface EconomySyncResponse {
  trader?: TraderState;
  /** Käufe dieser Woche im VIP-Laden (siehe shopGoods.ts). */
  vipShop?: VipShopState;
  /** Roulette, Herrscherpunkte und Obsidian-Fragmente (siehe rouletteRules.ts). */
  roulette?: RouletteView;
  rallyAuto?: RallyAutoDTO;
  companions?: CompanionsDTO;
  shopPurchases?: Record<string, number>;
  ok: boolean;
  /** false = Server protokolliert nur und überschreibt nichts (Feuerschalter). */
  authoritative: boolean;
  mode: 'initial' | 'online' | 'offline';
  serverTimeMs: number;
  /** Maßgeblicher Bestand. */
  resources: Record<ResourceKey, number>;
  /** Maßgeblicher Bestand minus gemeldeter Bestand. Der Browser addiert nur diese Korrektur. */
  corrections: Record<ResourceKey, number>;
  /** Alle Kennungen, die der Server verarbeitet hat (der Browser darf sie löschen). */
  acknowledgedClaimIds: string[];
  claimResults: { id: string; status: EconomyClaimStatus }[];
  /** Seit M3a: Bauschleifen, Gebäudestufen und fertige Ausbauten des Servers (der Server ist hier die Quelle). */
  build?: BuildStateDTO;
  buildingLevels?: Record<string, number>;
  completed?: CompletedBuildDTO[];
  sapphires?: number;
  /** M3b: maßgeblicher Rucksack und Differenz zum gemeldeten Rucksack (ohne Belohnungen aus `completed`). */
  inventory?: Record<string, number>;
  inventoryCorrections?: Record<string, number>;
  /** M3c: Serverwert minus gemeldeter Saphir-Bestand (ohne Bau-Belohnungen aus `completed`), nie positiv. */
  sapphireCorrection?: number;
  /** M3c: maßgebliches VIP-Konto und Login-Belohnung (Browser übernimmt sie). */
  vip?: VipAccountDTO;
  daily?: DailyLoginDTO;
  research?: ResearchStateDTO;
  completedResearch?: CompletedResearchDTO[];
  troops?: { tiers: TroopTiersDTO; jobs: TroopStateDTO['jobs']; heal?: HealJobDTO | null };
  completedHealing?: CompletedHealingDTO[];
  /** Gerade abgebuchte Verluste aus Server-Schlachten (einmalig). */
  casualties?: TroopCasualtyDTO[];
  /** Rallyes, in denen noch eigene Soldaten unterwegs sind. Alle anderen Bindungen gibt der Browser frei. */
  rallies?: string[];
  /** Expeditionen (laufend/fertig, M5 Etappe 2a). */
  expeditions?: ExpeditionJobDTO[];
  exploration?: ExplorationStateDTO;
  heroCave?: HeroCaveState;
  world?: WorldStateDTO;
  heroes?: Record<string, HeroStateDTO>;
  gear?: Record<string, GearItemDTO>;
  /** Gutschriften aus Spieler-Handel, einmalig zu buchen. */
  tradeCredits?: Partial<Record<ResourceKey, number>>;
  /** Vom Bot vergebene Geschenke, die der Server soeben dem Konto gutgeschrieben hat (einmalig; der Browser bucht sie lokal nach und legt den Beleg ins Postfach). */
  giftsDelivered?: GiftRedeemDTO[];
  /** Server-Wert minus Bericht je Truppentyp und Stufe (nur Abweichungen). */
  troopCorrections?: Record<string, Record<number, number>>;
  completedTraining?: CompletedTrainingDTO[];
  error?: string;
  /** Grund einer Ablehnung: import_rejected oder other_place. */
  code?: string;
}

export type ResourceKey = 'meat' | 'wood' | 'stone' | 'fur';
export type TroopKey = 'slinger' | 'clubman' | 'dinorider';
export type HeroRole = 'Nahkampf' | 'Tank' | 'Fernkampf';

export const CLEAN_START_RESET_VERSION = 'glut_basalt_clean_start_v4';
export const INITIAL_SETTLEMENT_BONFIRE_LEVEL = 1;
/** Kampfkraft eines Dorfs, das noch nichts hat. */
export const INITIAL_SETTLEMENT_POWER = 100;
export const INITIAL_SETTLEMENT_TILE_X = 240;
export const INITIAL_SETTLEMENT_TILE_Y = 940;

/** `skin` und `marchSkin` füllt der Server aus dem Wirtschaftsbuch (skinRules.ts). */
export interface WorldSettlementDTO extends EarnedSkins {
  uid: string;
  tribeName: string;
  bonfireLevel: number;
  power: number;
  tileX: number;
  tileY: number;
  chunkKey: string;
  updatedAt: number;
  resetVersion?: string;
  /** Feuerring um die Siedlung bis (Serverzeit, ms). Füllt der Server aus dem Wirtschaftsbuch. */
  shieldUntil?: number;
}

export interface WorldBossViewDTO {
  ok: boolean;
  serverTimeMs: number;
  enabled: boolean;
  open: boolean;
  startsAt: number;
  endsAt: number;
  minBonfire: number;
  unlocked: boolean;
  attacksLeft: number;
  marchMs: number;
  /** Der Trupp, den der Server beim Angriff losschickt. */
  squad: { heroIds: string[]; troops: { slinger: number; clubman: number; dinorider: number } } | null;
  boss: {
    startsAt: number;
    hp: number;
    total: number;
    defeated: boolean;
    damageLeft: number;
    own: number;
    ranking: { place: number; name: string; damage: number; own: boolean }[];
  } | null;
  marches: { id: string; arrivesAt: number; returnsAt: number; status: 'outbound' | 'returning'; damage?: number }[];
}

export interface WorldMarchDTO {
  marchId: string;
  uid: string;
  tribeName: string;
  kind: 'gather' | 'hunt' | 'volcano' | 'rally' | 'swarm' | 'attack';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetLabel: string;
  startedAt: number;
  endsAt: number;
  status: 'active' | 'completed';
}

/** Emote über einem Trupp, an alle verschickt und nicht gespeichert. */
export interface MarchEmoteDTO {
  marchId: string;
  emote: string;
}

import type { SharedReportPayload } from './mailboxStore';

export type WorldChatChannel = 'world' | 'server_events';
export type ServerEventCategory = 'volcano' | 'alliance' | 'world' | 'combat' | 'announcement';

export interface WorldChatMessageDTO {
  messageId: string;
  uid: string;
  tribeName: string;
  bonfireLevel: number;
  text: string;
  channel: WorldChatChannel;
  isSystem?: boolean;
  eventCategory?: ServerEventCategory;
  sharedReport?: SharedReportPayload;
  createdAt: number;
}

export type WorldTradeStatus = 'pending' | 'completed' | 'cancelled';

export interface WorldTradeDTO {
  tradeId: string;
  fromUid: string;
  fromTribeName: string;
  toUid: string;
  toTribeName: string;
  offerResource: ResourceKey;
  offerAmount: number;
  requestResource: ResourceKey;
  requestAmount: number;
  fromConfirmed: boolean;
  toConfirmed: boolean;
  /** true: Der Server hat beide Wirtschaftsbücher umgebucht; der Browser darf nicht selbst buchen. */
  settledByServer?: boolean;
  status: WorldTradeStatus;
  createdAt: number;
  updatedAt: number;
}

export interface WorldNodeOccupantDTO {
  nodeId: string;
  uid: string;
  tribeName: string;
  marchId: string;
  squadPower: number;
  heroIds: string[];
  heroNames: string[];
  troops: Record<TroopKey, number>;
  startedAt: number;
  endsAt: number;
  targetAmount: number;
  resource: ResourceKey;
}

export interface WorldNodeContestResultDTO {
  contestId: string;
  nodeId: string;
  nodeName: string;
  resource: ResourceKey;
  attackerUid: string;
  attackerTribeName: string;
  attackerPower: number;
  defenderUid: string;
  defenderTribeName: string;
  defenderPower: number;
  attackerWon: boolean;
  attackerLossRate: number;
  defenderLossRate: number;
  defenderCollectedBeforeEviction: number;
  timestamp: number;
}

export interface WorldDynamicSpawnDTO {
  key: string;
  kind: 'node' | 'dino';
  id: string;
  xPct: number;
  yPct: number;
  resource?: ResourceKey;
  name?: string;
  level: number;
  capacity?: number;
  remaining?: number;
  speciesId?: string;
  spawnVersion: number;
  updatedAt: number;
  /** Nur Dinos: true, solange ein Jagdtrupp unterwegs ist (der Dino ist dann für andere gesperrt). */
  busy?: boolean;
}

export interface NodeOccupyRequest {
  nodeId: string;
  nodeName: string;
  marchId: string;
  tribeName: string;
  squadPower: number;
  heroIds: string[];
  heroNames: string[];
  troops: Record<TroopKey, number>;
  gatherSec: number;
  targetAmount: number;
  resource: ResourceKey;
}

export interface NodeOccupyResponse {
  ok: boolean;
  occupied: boolean;
  occupant: WorldNodeOccupantDTO | null;
  contest?: WorldNodeContestResultDTO;
  serverTimeMs: number;
  error?: string;
}

export type VolcanoPhase = 'battle' | 'peace';

export interface WorldVolcanoBattleLogDTO {
  battleId: string;
  cycleNumber: number;
  attackerUid: string;
  attackerTribeName: string;
  attackerPower: number;
  defenderUid: string | null;
  defenderTribeName: string;
  defenderPower: number;
  attackerWon: boolean;
  reinforced?: boolean;
  evicted?: boolean;
  attackerLossRate: number;
  defenderLossRate: number;
  defenderWounded?: Record<TroopKey, number>;
  /** Der Server bucht die Verluste des Verteidigers selbst; der Browser zieht nichts ab. */
  defenderBooked?: boolean;
  timestamp: number;
  /** Verluste je Verteidiger (Eroberer und Mitstreiter). */
  defenders?: Record<string, Record<TroopKey, number>>;
}

export interface VolcanoBuffBreakdownItemDTO {
  sourceId: string;
  sourceLabel: string;
  sourceKind: 'hero' | 'troops' | 'tier';
  resourceProdPct: number;
  troopSpeedPct: number;
  note: string;
}

export interface VolcanoAllianceBuffsDTO {
  active: boolean;
  holderAllianceId: string | null;
  holderAllianceTag: string | null;
  holderAllianceName: string | null;
  holderTribeName: string | null;
  tier: number;
  tierLabel: string;
  stationedTroopsTotal: number;
  nextTierTroops: number | null;
  resourceProdPct: number;
  troopSpeedPct: number;
  heroResourceProdPct: number;
  heroTroopSpeedPct: number;
  troopResourceProdPct: number;
  troopSpeedFromUnitsPct: number;
  expiresAt: number;
  breakdown: VolcanoBuffBreakdownItemDTO[];
}

export interface WorldVolcanoStateDTO {
  cycleNumber: number;
  cycleIntervalMs: number;
  battleDurationMs: number;
  phase: VolcanoPhase;
  cycleStartedAt: number;
  battleEndsAt: number;
  nextBattleStartAt: number;
  holderUid: string | null;
  holderTribeName: string | null;
  holderAllianceId?: string | null;
  holderAllianceTag?: string | null;
  holderAllianceName?: string | null;
  holderSince: number | null;
  /** Besetzungszeit je Seite in dieser Schlacht (shared/volcanoControl.ts). */
  holds?: Record<string, { name: string; ms: number }>;
  holderSide?: string | null;
  holdCreditedAt?: number;
  /** Besatzung je Spieler und wie viele Soldaten hineinpassen. */
  contributions?: VolcanoContribution[];
  garrisonCapacity?: number;
  /** Feuerfürst und gemerkte Boni (shared/volcanoLord.ts). */
  peakBuffs?: Record<string, VolcanoAllianceBuffsDTO>;
  lordUid?: string | null;
  lordName?: string | null;
  lordAllianceId?: string | null;
  lordChosen?: boolean;
  lordBuffs?: VolcanoAllianceBuffsDTO | null;
  /** Der Feuerfürst hat seinen Marschskin ausgewählt. */
  lordSkin?: boolean;
  /** Der Feuerfürst hat seinen Siedlungsskin ausgewählt. */
  lordCastle?: boolean;
  /** Nach Schlachtende: Seite mit der längsten Besetzungszeit. */
  winnerSide?: string | null;
  winnerName?: string | null;
  garrisonPower: number;
  garrisonHeroIds?: string[];
  garrisonHeroNames: string[];
  garrisonTroops: Record<TroopKey, number>;
  activeBuffs?: VolcanoAllianceBuffsDTO;
  reignCount: number;
  recentBattles: WorldVolcanoBattleLogDTO[];
  updatedAt: number;
}

export interface VolcanoAttackRequest {
  tribeName: string;
  squadPower: number;
  heroIds: string[];
  heroNames: string[];
  troops: Record<TroopKey, number>;
}

export interface VolcanoAttackResponse {
  ok: boolean;
  won: boolean;
  reinforced?: boolean;
  attackerLossRate: number;
  defenderLossRate: number;
  attackerSurvivingTroops?: Record<TroopKey, number>;
  defenderWounded?: Record<TroopKey, number>;
  defenderName: string;
  defenderPower: number;
  battle?: WorldVolcanoBattleLogDTO;
  /** Der Server bucht die Verluste des Angreifers selbst; der Browser zieht nichts ab. */
  casualtiesBooked?: boolean;
  /** Beute bei einem Sieg, die der Server schon gebucht hat. */
  loot?: { resources: Partial<Record<ResourceKey, number>>; items: Record<string, number> };
  nests?: NestDTO[];
  volcano: WorldVolcanoStateDTO;
  serverTimeMs: number;
  error?: string;
}

export interface BuildValidationRequest {
  buildingId: string;
  currentLevel: number;
  bonfireLevel: number;
  resources: Record<ResourceKey, number>;
  techBuildSpeedBonus?: number;
}

export interface BuildValidationResponse {
  allowed: boolean;
  reason?: string;
  targetLevel: number;
  cost: Record<ResourceKey, number>;
  durationSec: number;
  serverNowMs: number;
  endsAtMs: number;
}

export interface DinoHuntHeroInput {
  id: string;
  name: string;
  shortName: string;
  role: HeroRole;
  rarity: string;
  color: string;
  level: number;
  skillName: string;
}

export interface DinoHuntCombatRequest {
  dinoId: string;
  speciesId: string;
  dinoLevel: number;
  squadPower: number;
  heroes: DinoHuntHeroInput[];
  troops: Record<TroopKey, number>;
  /** Optional (Erkundung): feste Gegnerstärke statt der Stärke aus Art + Level. */
  dinoPowerOverride?: number;
  /** Optional (Erkundung): Anzeigename des Gegners im Kampflog (z. B. „Alpha …“). */
  dinoNameOverride?: string;
}

export interface DinoCombatRoundDTO {
  round: number;
  actorSide: 'squad' | 'dino';
  heroId: string | null;
  actorName: string;
  actorRole: string;
  actionName: string;
  damage: number;
  isCrit: boolean;
  isShield: boolean;
  squadHp: number;
  dinoHp: number;
  squadHpPct: number;
  dinoHpPct: number;
  logText: string;
}

export interface DinoHuntCombatResponse {
  battleId: string;
  serverTimeMs: number;
  victory: boolean;
  dinoPower: number;
  squadPower: number;
  counterMatched: boolean;
  squadHpMax: number;
  dinoHpMax: number;
  troopsSent: Record<TroopKey, number>;
  troopsLost: Record<TroopKey, number>;
  lostTotal: number;
  resources: Partial<Record<ResourceKey, number>>;
  items: Record<string, number>;
  xp: number;
  nextDinoLevel: number;
  rounds: DinoCombatRoundDTO[];
}

export interface ExplorationBattleRequest {
  /** Zu bekämpfende Stufe (1..EXPLORATION_MAX_STAGE). Gegner und Gegnerstärke bestimmt der Server selbst. */
  stage: number;
  squadPower: number;
  heroes: DinoHuntHeroInput[];
}

export interface ExplorationBattleResponse {
  battleId: string;
  serverTimeMs: number;
  stage: number;
  victory: boolean;
  enemyName: string;
  enemyPower: number;
  squadPower: number;
  counterMatched: boolean;
  squadHpMax: number;
  dinoHpMax: number;
  rounds: DinoCombatRoundDTO[];
}

export type AllianceRank = 1 | 2 | 3 | 4 | 5;

export interface AllianceMemberDTO {
  uid: string;
  tribeName: string;
  rank: AllianceRank;
  bonfireLevel: number;
  power: number;
  contributionXp: number;
  joinedAt: number;
}

export interface AllianceSkillStateDTO {
  level: number;
  xp: number;
}

export interface AllianceChatMessageDTO {
  messageId: string;
  allianceId: string;
  uid: string;
  tribeName: string;
  rank: AllianceRank;
  text: string;
  isSystem?: boolean;
  sharedReport?: SharedReportPayload;
  createdAt: number;
}

export interface AllianceHQDTO {
  tileX: number;
  tileY: number;
  fieldSize: number; // 35x35 Hauptstützpunkt-Feld
  builtAt: number;
  builtByUid: string;
  builtByTribeName: string;
  /** Besatzung: Trupps, die nach dem Bau drin bleiben, bis sie zurückgerufen werden. */
  garrison?: ConstructionBuilder[];
  garrisonCapacity?: number | null;
  /** Haltbarkeit nach Angriffen; fehlt = unbeschädigt. hpAt = bis wann die Reparatur gerechnet ist. */
  hp?: number;
  hpAt?: number;
}

/** Dodonest: Allianz-Gebäude für die Dodo-Jagd. Steht im Allianzgebiet, hat kein eigenes Gebietsfeld. */
export interface AllianceNestDTO extends AllianceHQDTO {
  level: number;
}

/** Dodo-Jagd einer Allianz (Event am Dodonest). Siehe src/shared/dodoEvent.ts. */
export interface DodoStateDTO {
  /** Stufe des Dodos beim nächsten oder laufenden Event. */
  level: number;
  /** Zeitpunkt des letzten Starts. */
  lastStartAt: number;
  /** Ende des Fensters; die Wartezeit läuft ab hier. */
  endsAt: number;
  /** Schaden je Spieler in diesem Event. */
  damage: Record<string, number>;
  /** Die zuletzt in diesem Event gestartete Rallye je Spieler (höchstens eine gleichzeitig). */
  rallies: Record<string, string>;
  /** Belohnung nach dem Ende ist bereits ausgezahlt. */
  settled?: boolean;
}

/** Vorgemerkte Startzeit der Dodo-Jagd. Siehe src/shared/dodoPlan.ts. */
export interface DodoPlanDTO {
  startAt: number;
  /** Danach automatisch alle 48 Stunden wieder. */
  repeat: boolean;
}

export interface AllianceTotemDTO {
  totemId: string;
  tileX: number;
  tileY: number;
  fieldSize: number; // 25x25 Allianz-Gebietsfeld
  builtAt: number;
  builtByUid: string;
  builtByTribeName: string;
  garrison?: ConstructionBuilder[];
  garrisonCapacity?: number | null;
  hp?: number;
  hpAt?: number;
  /** Wird vom Server gesetzt: keine Verbindung mehr zu HQ oder zweitem HQ, die Gebietswirkung ruht. */
  inactive?: boolean;
}

export interface WorldAllianceNodeDTO {
  nodeId: string;
  name: string;
  resource: ResourceKey;
  tileX: number;
  tileY: number;
  ratePerMin: number;
  ownerAllianceId: string | null;
  ownerAllianceTag: string | null;
  ownerAllianceName: string | null;
  ownerEmblemColor: string | null;
  capturedByStructureId: string | null;
  totalHarvested: number;
  lastHarvestAt: number;
}

export interface AllianceSummaryDTO {
  allianceId: string;
  serverId?: string;
  name: string;
  tag: string;
  description: string;
  emblemColor: string;
  /** Wappen-Symbol (ALLIANCE_EMBLEM_SYMBOLS), fehlt bei alten Allianzen. */
  emblemSymbol?: string;
  openJoin: boolean;
  /** Mindest-Stufe des Signalfeuers und Mindest-Kampfkraft für den Beitritt (0 = keine Voraussetzung). */
  minBonfire?: number;
  minPower?: number;
  leaderUid: string;
  leaderTribeName: string;
  memberCount: number;
  memberLimit: number;
  memberUids?: string[];
  totalPower: number;
  territoryCenter: { tileX: number; tileY: number };
  territoryRadius: number;
  totalSkillLevels: number;
  /** Allianz-Level (1 bis 10), vom Server aus den EP berechnet. */
  allianceLevel?: number;
  hq: AllianceHQDTO | null;
  /** Zweites Hauptquartier, nur im toten Land. */
  hq2?: AllianceHQDTO | null;
  /** Dodonest (höchstens eines). */
  nest?: AllianceNestDTO | null;
  /** Dodo-Jagd (Event); fehlt, solange nie gestartet. */
  dodo?: DodoStateDTO | null;
  /** Geplante Dodo-Jagd, nur für die eigene Allianz sichtbar. */
  dodoPlan?: DodoPlanDTO | null;
  /** Laufende Baustelle (immer nur eine je Allianz). */
  construction?: ConstructionDTO | null;
  /** Soldaten, die nach einem Bau noch heimwandern (nur Server). */
  constructionReturns?: BuilderReturn[];
  totems: AllianceTotemDTO[];
  maxTotems: number;
  /** Mindestmitglieder für den Hauptstützpunkt (Standard 10; im Testbetrieb vom Server gesenkt). */
  hqMinMembers?: number;
  /** Mindestmitglieder für das zweite Hauptquartier (Standard 25). */
  hq2MinMembers?: number;
  hqUnlocked: boolean;
  totemUnlocked: boolean;
  capturedNodeCount: number;
  createdAt: number;
  updatedAt: number;
}

/** Ein Spieler, der in die Allianz möchte. Stufe und Kampfkraft rechnet der Server. */
export interface JoinApplicantDTO {
  uid: string;
  tribeName: string;
  bonfireLevel: number;
  power: number;
  createdAt: number;
  expiresAt: number;
}

/** Beitrittsanfragen aus Sicht eines Spielers. */
export interface JoinRequestViewDTO {
  /** Eigene offene Anfragen */
  mine: Array<{ allianceId: string; expiresAt: number }>;
  /** Allianzen, die abgelehnt haben: bis dahin ist keine neue Anfrage möglich */
  blocked: Array<{ allianceId: string; until: number }>;
  /** Anfragen an die eigene Allianz, nur für R4 und R5 gefüllt */
  incoming: JoinApplicantDTO[];
}

export type AllianceActivityCategory = 'donation' | 'member' | 'project' | 'territory';

export interface AllianceActivityDTO {
  activityId: string;
  category: AllianceActivityCategory;
  actorUid?: string;
  actorName: string;
  title: string;
  detail: string;
  createdAt: number;
}

/** Angebot am Handelsposten (offener Marktstand für alle Spieler). */
export interface MarketPostDTO {
  postId: string;
  creatorUid: string;
  creatorTribeName: string;
  offerResource: ResourceKey;
  offerAmount: number;
  requestResource: ResourceKey;
  requestAmount: number;
  status: 'open' | 'completed' | 'cancelled' | 'expired';
  createdAt: number;
  expiresAt: number;
  acceptedByUid?: string;
  acceptedByTribeName?: string;
  completedAt?: number;
}

export interface AllianceTradePostDTO {
  postId: string;
  allianceId: string;
  creatorUid: string;
  creatorTribeName: string;
  creatorRank: AllianceRank;
  requestResource: ResourceKey;
  requestAmount: number;
  offerResource: ResourceKey;
  offerAmount: number;
  note?: string;
  status: 'open' | 'completed' | 'cancelled';
  acceptedByUid?: string;
  acceptedByTribeName?: string;
  createdAt: number;
  completedAt?: number;
  /** Die angebotene Ware ist beim Server hinterlegt. */
  escrowed?: boolean;
}

/** Laufende Allianzforschung (nur eine gleichzeitig, siehe `allianceResearch.ts`). */
export interface AllianceActiveResearchDTO {
  skillId: string;
  targetLevel: number;
  startedAt: number;
  endsAt: number;
}

export interface AllianceDTO extends AllianceSummaryDTO {
  /** Gesamte Allianz-Erfahrung (EP). Nur der Server verändert sie. */
  ep?: number;
  notice: string;
  /** Laufende Forschung; fehlt oder null, wenn gerade keine läuft. */
  activeResearch?: AllianceActiveResearchDTO | null;
  prioritySkillId: string | null;
  warehouse: Record<ResourceKey, number>;
  warehouseCapacity: number;
  warehouseTotalDonated: number;
  lastWarehouseHarvestAt: number;
  members: AllianceMemberDTO[];
  skills: Record<string, AllianceSkillStateDTO>;
  activityLog?: AllianceActivityDTO[];
  tradePosts?: AllianceTradePostDTO[];
}

export interface WorldStateResponse {
  serverTimeMs: number;
  /** Beginn dieser Welt. Ändert er sich, wurde sie zurückgesetzt. */
  worldStartedAt?: number;
  onlinePlayers: number;
  settlements: WorldSettlementDTO[];
  marches: WorldMarchDTO[];
  chat: WorldChatMessageDTO[];
  trades?: WorldTradeDTO[];
  nodeOccupants?: WorldNodeOccupantDTO[];
  dynamicSpawns?: WorldDynamicSpawnDTO[];
  volcano?: WorldVolcanoStateDTO;
  alliances?: AllianceSummaryDTO[];
  allianceNodes?: WorldAllianceNodeDTO[];
  /** Bosse, die gerade auf der Karte stehen, und die nächste Freischaltung. */
  bosses?: BossDTO[];
  nests?: NestDTO[];
  nextUnlockAt?: number | null;
  /** Glutregen: Zeiten und Brocken. Fehlt, wenn er abgeschaltet ist. */
  fireRain?: FireRainDTO;
  /** Kampf um die Dino-Höhlen. Fehlt, wenn er abgeschaltet ist. */
  caves?: CavesDTO;
  /** Von der Verwaltung geänderte Termine für das Monatsblatt. */
  plannedEvents?: PlannedEvents;
}

export interface TeleportRequest {
  uid: string;
  tribeName: string;
  bonfireLevel: number;
  power: number;
  tileX: number;
  tileY: number;
  reset?: boolean;
  resetVersion?: string;
}

export interface TeleportResponse {
  ok: boolean;
  reason?: string;
  settlement?: WorldSettlementDTO;
  serverTimeMs: number;
}

export interface GuestAuthResponse {
  ok: boolean;
  uid: string;
  token: string;
  expiresAtMs: number;
  /** Geheimer Schlüssel zum späteren Erneuern derselben Gast-Kennung (nur im eigenen Gerät speichern). */
  recoveryKey?: string;
  /** true, wenn der Server eine neue Kennung vergeben hat. */
  isNewIdentity?: boolean;
  serverTimeMs: number;
}

export interface PlayerSaveDTO {
  uid: string;
  schemaVersion: number;
  tribeName: string;
  state: Record<string, unknown>;
  updatedAt: number;
}

export interface MigrateGuestResponse {
  ok: boolean;
  removedGuestUid: string | null;
  settlement: WorldSettlementDTO | null;
  serverTimeMs: number;
}

import type { RallyDTO } from './rallyEngine';

export type RealtimeEvent =
  | { type: 'world:init'; payload: WorldStateResponse }
  | { type: 'world:settlement'; payload: WorldSettlementDTO }
  | { type: 'world:settlement_removed'; payload: { uid: string } }
  | { type: 'world:march'; payload: WorldMarchDTO }
  | { type: 'world:march_emote'; payload: MarchEmoteDTO }
  | { type: 'world:trade'; payload: WorldTradeDTO }
  | { type: 'world:node_occupant'; payload: { nodeId: string; occupant: WorldNodeOccupantDTO | null } }
  | { type: 'world:node_contest'; payload: WorldNodeContestResultDTO }
  | { type: 'world:spawn_update'; payload: WorldDynamicSpawnDTO }
  | { type: 'world:bosses'; payload: { bosses: BossDTO[]; nextUnlockAt: number | null } }
  | { type: 'world:fire_rain'; payload: FireRainDTO }
  | { type: 'world:fire_chunk'; payload: FireChunkDTO }
  | { type: 'world:volcano'; payload: WorldVolcanoStateDTO }
  | { type: 'world:nests'; payload: NestDTO[] }
  | { type: 'world:caves'; payload: CavesDTO }
  | { type: 'world:planned_events'; payload: PlannedEvents }
  | { type: 'world:alliance_nodes'; payload: WorldAllianceNodeDTO[] }
  | { type: 'alliance:summary'; payload: AllianceSummaryDTO }
  | { type: 'alliance:removed'; payload: { allianceId: string } }
  | { type: 'alliance:detail'; payload: AllianceDTO }
  /** Nur an den Spieler selbst */
  | { type: 'alliance:requests'; payload: JoinRequestViewDTO }
  | { type: 'alliance:chat'; payload: AllianceChatMessageDTO }
  | { type: 'rally:update'; payload: RallyDTO }
  | { type: 'chat:message'; payload: WorldChatMessageDTO }
  /** Nur an den Spieler selbst: Ein neuer Brief liegt auf dem Server. */
  | { type: 'mailbox:new'; payload: Record<string, never> }
  | { type: 'world:presence'; payload: { onlinePlayers: number; serverTimeMs: number } };

export type {
  RallyDTO,
  RallyTargetDTO,
  RallyParticipantDTO,
  RallyBattleResultDTO,
  RallyParticipantOutcomeDTO,
  RallyTroopsDTO,
  RallyStatus,
} from './rallyEngine';




/** Laufende oder fertige Expedition im Wirtschaftsbuch (M5 Etappe 2a). */
export interface ExpeditionJobDTO {
  id: string;
  targetId: string;
  scouts: number;
  startedAt: number;
  endsAt: number;
  completed: boolean;
  /** Erst nach Abschluss gesetzt (vom Server gewürfelt). */
  loot: Record<ResourceKey, number> | null;
  injured: number;
  /** Zusatzbeute (Gegenstände) und gefundene Art, vom Server gewürfelt. */
  items?: Record<string, number>;
  heroXp?: number;
  speciesId?: string | null;
}

export interface ExpeditionStateDTO {
  active: ExpeditionJobDTO[];
}

export interface ExpeditionCollectedDTO {
  id: string;
  targetId: string;
  loot: Record<ResourceKey, number>;
  items: Record<string, number>;
  heroXp: number;
  injured: number;
  speciesId: string | null;
}

/** Stand der Erkundungs-Kampagne im Wirtschaftsbuch (M5 Etappe 2b). */
export interface ExplorationStateDTO {
  /** Durchgang (EXPLORATION_SEASON). Fehlt oder ist er älter, beginnt die Erkundung wieder bei Stufe 1. */
  season?: number;
  highestCleared: number;
  idleSince: number;
  battles: number;
  wins: number;
  /** Angefangene Vulkanasche aus dem Auto-Idle. */
  ashCarry?: number;
}

export type SummonResultDTO =
  | { kind: 'hero'; heroId: string; rarity: 'rare' | 'epic' | 'legendary'; isNew?: boolean }
  | { kind: 'item'; itemId: string; quantity: number }
  | { kind: 'resource'; resource: ResourceKey; amount: number };

/** Ranglisten (GET /api/v1/rankings). */
export const RANKING_KEYS = ['power', 'alliance', 'hero', 'heroTotal', 'companion', 'companionTotal', 'exploration', 'bonfire', 'pvp'] as const;
export type RankingKey = (typeof RANKING_KEYS)[number];

export interface RankingEntryDTO {
  rank: number;
  /** Spieler-Kennung, in der Allianzliste die Allianz-Kennung. */
  id: string;
  name: string;
  tag?: string;
  value: number;
  /** Nur in der Allianzliste. */
  emblem?: { symbol: string; color: string };
  /** Nur in der Liste "staerkster Held". */
  heroId?: string;
  /** Nur in der Liste "stärkster Begleiter". */
  companionId?: CompanionId;
  /** Eigener Eintrag (bzw. eigene Allianz). */
  self: boolean;
}

export interface RankingListDTO {
  top: RankingEntryDTO[];
  own: RankingEntryDTO | null;
  total: number;
}

export type AvatarDTO = { type: 'hero'; heroId: string } | { type: 'upload'; src: string };

/** Profil, wie es jeder sehen darf (GET /api/v1/profile). Vom Begleiter nur Art und Fell. */
export interface PlayerProfileDTO {
  uid: string;
  name: string;
  power: number;
  bonfireLevel: number;
  alliance: { tag: string; name: string } | null;
  avatar: AvatarDTO | null;
  heroId: string | null;
  companion: { id: CompanionId; skin: CompanionSkin } | null;
  /** Name der Welt. */
  world: string;
}

export interface RankingsResponse {
  ok: boolean;
  serverTimeMs: number;
  /** Profilbilder der angezeigten Spieler (Schlüssel = Kennung). */
  avatars: Record<string, AvatarDTO>;
  lists: Record<RankingKey, RankingListDTO>;
  /** Die drei besten PvP-Spieler des Vormonats. */
  pvpPrevious?: { season: string; top: { name: string; points: number }[] };
}

/** Freitagskampf um die Dino-Höhlen (docs/api.md). */
export interface CavesDTO {
  /** Zeitpunkt, zu dem die Besetzungszeiten gerechnet sind. */
  asOf: number;
  /** Laufender Kampf. */
  fight: { startsAt: number; endsAt: number } | null;
  /** Beginn des laufenden oder letzten Kampfs: Dazu gehören Besitzer und Kammerstand. */
  week: number;
  nextStartsAt: number | null;
  /** Allianzen mit einer Höhle aus der Vorwoche: Sie dürfen im laufenden oder nächsten Kampf zwei gewinnen. */
  previousOwners: string[];
  caves: CaveDTO[];
  /** Testschalter CAVE_EASY: Kammern mit einem Hundertstel der Stärke. */
  easy?: boolean;
}

export interface CaveDTO {
  id: string;
  name: string;
  x: number;
  y: number;
  /** Wer im Kampf drin sitzt; null = die Wächter. */
  holder: { allianceId: string; tag: string; name: string; tribeName: string; since: number } | null;
  /** Besatzung oder Wächter. */
  power: number;
  soldiers: number;
  capacity: number;
  /** Besetzungszeiten im laufenden oder letzten Kampf, die längste zuerst. */
  standings: { allianceId: string; name: string; ms: number }[];
  /** Besitzer bis zum Beginn des nächsten Kampfs. */
  owner: { allianceId: string; tag: string; name: string; ms: number } | null;
}

/** Ein Dinonest beim Vulkan (docs/vulkan.md). */
export interface NestDTO {
  id: string;
  name: string;
  x: number;
  y: number;
  holderUid: string | null;
  holderTribeName: string | null;
  holderSide: string | null;
  holderSince: number | null;
  contributions: import('./volcanoGarrison.ts').VolcanoContribution[];
  garrisonPower: number;
  garrisonCapacity: number;
  garrisonTroops: { slinger: number; clubman: number; dinorider: number };
  updatedAt: number;
}
