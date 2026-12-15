/**
 * Lokaler Persistenz-Fallback für das Allianz-Modul, wenn die App ohne
 * Node.js-Express-Backend betrieben wird (z. B. statisches GitHub-Pages-Hosting).
 * Nutzt dieselben Regeln und Verträge wie die /api/v1/alliances/* Endpunkte.
 */

import type {
  AllianceActivityDTO,
  AllianceChatMessageDTO,
  AllianceDTO,
  AllianceMemberDTO,
  AllianceRank,
  AllianceSummaryDTO,
  AllianceTotemDTO,
  AllianceTradePostDTO,
  ResourceKey,
} from '../shared/apiTypes';
import {
  ALLIANCE_CONTRIBUTION_PACKS,
  ALLIANCE_EMBLEM_COLORS,
  ALLIANCE_HQ_BUILD_COST,
  ALLIANCE_HQ_MIN_MEMBERS,
  ALLIANCE_RANKS,
  ALLIANCE_RESOURCE_LABELS,
  ALLIANCE_SKILL_MAP,
  ALLIANCE_STRUCTURE_MIN_SPACING,
  ALLIANCE_TAG_FORMAT_ERROR,
  ALLIANCE_TAG_REGEX,
  ALLIANCE_TERRITORY_FIELD_SIZE,
  ALLIANCE_TOTEM_BUILD_COST,
  ALLIANCE_WAREHOUSE_XP_PER_UNIT,
  are15x15FieldsConnected,
  canAssignRank,
  canBuildAllianceStructure,
  canEditAllianceSettings,
  canKickMember,
  canSetPrioritySkill,
  canSpendAllianceWarehouse,
  canUpgradeAllianceSkill,
  computeAllianceTerritoryStats,
  createEmptyWarehouse,
  getSkillXpRequiredForNextLevel,
  hasWarehouseResources,
  isSkillPrerequisiteMet,
  isValidAllianceRank,
  normalizeAllianceServerId,
} from '../shared/allianceConfig';
import { getStaticWorldTileState, TILE_FREE } from '../shared/gameEngine';

const LOCAL_ALLIANCES_KEY = 'glut_basalt_local_alliances_v1';
const LOCAL_ALLIANCE_CHAT_KEY = 'glut_basalt_local_alliance_chat_v1';

const VALID_EMBLEM_HEXES = new Set(ALLIANCE_EMBLEM_COLORS.map((c) => c.hex.toLowerCase()));
const VALID_RESOURCES = new Set<ResourceKey>(['meat', 'wood', 'stone', 'fur']);
const CONTRIBUTION_PACK_MAP = new Map(ALLIANCE_CONTRIBUTION_PACKS.map((p) => [p.resource, p]));

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function readAlliancesRecord(): Record<string, AllianceDTO> {
  try {
    const raw = localStorage.getItem(LOCAL_ALLIANCES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AllianceDTO>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeAlliancesRecord(rec: Record<string, AllianceDTO>): void {
  try {
    localStorage.setItem(LOCAL_ALLIANCES_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}

function readChatRecord(): Record<string, AllianceChatMessageDTO[]> {
  try {
    const raw = localStorage.getItem(LOCAL_ALLIANCE_CHAT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AllianceChatMessageDTO[]>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeChatRecord(rec: Record<string, AllianceChatMessageDTO[]>): void {
  try {
    localStorage.setItem(LOCAL_ALLIANCE_CHAT_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota errors
  }
}

export function toAllianceSummary(a: AllianceDTO): AllianceSummaryDTO {
  const memberUids = Array.isArray(a.members)
    ? a.members.map((m) => m.uid)
    : Array.isArray(a.memberUids)
      ? a.memberUids
      : [];
  return {
    allianceId: a.allianceId,
    serverId: normalizeAllianceServerId(a.serverId),
    name: a.name,
    tag: a.tag,
    description: a.description,
    emblemColor: a.emblemColor,
    emblemSymbol: a.emblemSymbol,
    openJoin: a.openJoin,
    leaderUid: a.leaderUid,
    leaderTribeName: a.leaderTribeName,
    memberCount: a.memberCount,
    memberLimit: a.memberLimit,
    memberUids,
    totalPower: a.totalPower,
    territoryCenter: a.territoryCenter,
    territoryRadius: a.territoryRadius,
    totalSkillLevels: a.totalSkillLevels,
    hq: a.hq,
    totems: a.totems,
    maxTotems: a.maxTotems,
    hqUnlocked: a.hqUnlocked,
    totemUnlocked: a.totemUnlocked,
    capturedNodeCount: a.capturedNodeCount,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

function normalizeAlliance(alliance: AllianceDTO): AllianceDTO {
  const stats = computeAllianceTerritoryStats(alliance.skills);
  const members = [...(alliance.members || [])].sort(
    (a, b) => b.rank - a.rank || b.power - a.power || a.joinedAt - b.joinedAt
  );
  const leader = members.find((m) => m.rank === 5) || members[0];
  const warehouse = {
    meat: Math.max(0, Math.floor(alliance.warehouse?.meat || 0)),
    wood: Math.max(0, Math.floor(alliance.warehouse?.wood || 0)),
    stone: Math.max(0, Math.floor(alliance.warehouse?.stone || 0)),
    fur: Math.max(0, Math.floor(alliance.warehouse?.fur || 0)),
  };
  const totems = Array.isArray(alliance.totems) ? alliance.totems : [];
  return {
    ...alliance,
    serverId: normalizeAllianceServerId(alliance.serverId),
    members,
    memberUids: members.map((m) => m.uid),
    leaderUid: leader?.uid || alliance.leaderUid,
    leaderTribeName: leader?.tribeName || alliance.leaderTribeName,
    memberCount: members.length,
    memberLimit: stats.memberLimit,
    totalPower: members.reduce((sum, m) => sum + (Number(m.power) || 0), 0),
    territoryRadius: stats.territoryRadius,
    totalSkillLevels: stats.totalSkillLevels,
    hqUnlocked: stats.hqUnlocked,
    totemUnlocked: stats.totemUnlocked,
    maxTotems: stats.maxTotems,
    warehouse,
    warehouseCapacity: stats.warehouseCapacity,
    totems,
    activityLog: Array.isArray(alliance.activityLog) ? alliance.activityLog.slice(0, 60) : [],
    tradePosts: Array.isArray(alliance.tradePosts) ? alliance.tradePosts.slice(0, 40) : [],
    updatedAt: Date.now(),
  };
}

function appendSystemChat(allianceId: string, text: string, nowMs: number): void {
  const chats = readChatRecord();
  const list = Array.isArray(chats[allianceId]) ? chats[allianceId] : [];
  list.push({
    messageId: `alisys_${nowMs}_${Math.floor(Math.random() * 9999)}`,
    allianceId,
    uid: 'system_alliance',
    tribeName: 'Allianz-Chronik',
    rank: 5,
    text,
    isSystem: true,
    createdAt: nowMs,
  });
  chats[allianceId] = list.slice(-100);
  writeChatRecord(chats);
}

function pushActivity(
  alliance: AllianceDTO,
  entry: Omit<AllianceActivityDTO, 'activityId'>
): void {
  const list = Array.isArray(alliance.activityLog) ? [...alliance.activityLog] : [];
  list.unshift({
    activityId: `act_${entry.createdAt.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
  });
  alliance.activityLog = list.slice(0, 60);
}

function findAllianceByUid(
  rec: Record<string, AllianceDTO>,
  uid: string,
  serverId?: string
): AllianceDTO | null {
  const targetServerId = serverId ? normalizeAllianceServerId(serverId) : null;
  for (const ali of Object.values(rec)) {
    if (targetServerId && normalizeAllianceServerId(ali.serverId) !== targetServerId) {
      continue;
    }
    if (Array.isArray(ali.members) && ali.members.some((m) => m.uid === uid)) {
      return ali;
    }
  }
  return null;
}

export function localGetAllAllianceSummaries(params?: {
  serverId?: string;
  q?: string;
  onlyOpen?: boolean;
  sort?: 'power' | 'members' | 'newest';
}): AllianceSummaryDTO[] {
  const rec = readAlliancesRecord();
  const targetServerId = normalizeAllianceServerId(params?.serverId);
  let list = Object.values(rec)
    .filter((a) => normalizeAllianceServerId(a.serverId) === targetServerId)
    .map((a) => toAllianceSummary(normalizeAlliance(a)));
  const q = sanitizeText(params?.q || '', 40).toLowerCase();
  if (params?.onlyOpen) {
    list = list.filter((a) => a.openJoin && a.memberCount < a.memberLimit);
  }
  if (q) {
    list = list.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.tag.toLowerCase().includes(q) ||
        a.leaderTribeName.toLowerCase().includes(q)
    );
  }
  if (params?.sort === 'members') {
    list.sort((a, b) => b.memberCount - a.memberCount || b.totalPower - a.totalPower);
  } else if (params?.sort === 'newest') {
    list.sort((a, b) => b.createdAt - a.createdAt);
  } else {
    list.sort((a, b) => b.totalPower - a.totalPower || b.memberCount - a.memberCount);
  }
  return list;
}

export function localGetMyAlliance(
  uid: string,
  serverId?: string
): {
  alliance: AllianceDTO | null;
  chat: AllianceChatMessageDTO[];
} {
  const rec = readAlliancesRecord();
  const found = findAllianceByUid(rec, uid, serverId);
  if (!found) return { alliance: null, chat: [] };
  const normalized = normalizeAlliance(found);
  const chats = readChatRecord();
  return {
    alliance: normalized,
    chat: Array.isArray(chats[normalized.allianceId]) ? chats[normalized.allianceId] : [],
  };
}

export function localCreateAlliance(
  uid: string,
  payload: {
    serverId?: string;
    name: string;
    tag: string;
    description: string;
    emblemSymbol?: string;
    emblemColor: string;
    openJoin: boolean;
    tribeName: string;
    bonfireLevel: number;
    power: number;
    tileX: number;
    tileY: number;
  }
): { ok: boolean; alliance?: AllianceDTO; chat?: AllianceChatMessageDTO[]; error?: string } {
  const serverId = normalizeAllianceServerId(payload.serverId);
  const rec = readAlliancesRecord();
  if (findAllianceByUid(rec, uid, serverId)) {
    return { ok: false, error: 'Du bist bereits Mitglied einer Allianz.' };
  }

  const name = sanitizeText(payload.name, 32);
  if (name.length < 3) {
    return { ok: false, error: 'Allianzname muss zwischen 3 und 32 Zeichen lang sein.' };
  }
  const rawTag = sanitizeText(payload.tag, 20).toUpperCase();
  if (!ALLIANCE_TAG_REGEX.test(rawTag)) {
    return { ok: false, error: ALLIANCE_TAG_FORMAT_ERROR };
  }
  for (const existing of Object.values(rec)) {
    if (normalizeAllianceServerId(existing.serverId) !== serverId) continue;
    if (existing.name.toLowerCase() === name.toLowerCase()) {
      return { ok: false, error: 'Bereits vergeben: Dieser Allianzname existiert auf diesem Server bereits.' };
    }
    if (existing.tag.toUpperCase() === rawTag) {
      return { ok: false, error: `Bereits vergeben: Das Kürzel [${rawTag}] existiert auf diesem Server bereits.` };
    }
  }

  const description =
    sanitizeText(payload.description, 160) || 'Gemeinsam stark in der vulkanischen Urzeit.';
  const rawColor = (payload.emblemColor || '').trim().toLowerCase();
  const emblemColor = VALID_EMBLEM_HEXES.has(rawColor) ? rawColor : '#ea580c';
  const nowMs = Date.now();
  const tribeName = sanitizeText(payload.tribeName || 'Glutstamm', 28) || 'Glutstamm';
  const bonfireLevel = Math.max(1, Math.min(25, Math.floor(Number(payload.bonfireLevel || 1))));
  const power = Math.max(0, Math.min(100_000_000, Math.floor(Number(payload.power || 120))));
  const tileX = Math.max(10, Math.min(1190, Math.floor(Number(payload.tileX || 240))));
  const tileY = Math.max(10, Math.min(1190, Math.floor(Number(payload.tileY || 940))));

  const allianceId = `ali_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const baseStats = computeAllianceTerritoryStats({});
  const founder: AllianceMemberDTO = {
    uid,
    tribeName,
    rank: 5,
    bonfireLevel,
    power,
    contributionXp: 0,
    joinedAt: nowMs,
  };

  const created = normalizeAlliance({
    allianceId,
    serverId,
    name,
    tag: rawTag,
    description,
    notice:
      'Willkommen! Spendet Rohstoffe ins Allianz-Lager, schaltet den Hauptstützpunkt (ab 10 Mitgliedern) und 25×25 Totempfähle frei!',
    emblemColor,
    openJoin: payload.openJoin !== false,
    leaderUid: uid,
    leaderTribeName: tribeName,
    memberCount: 1,
    memberLimit: baseStats.memberLimit,
    totalPower: power,
    territoryCenter: { tileX, tileY },
    territoryRadius: baseStats.territoryRadius,
    totalSkillLevels: 0,
    hq: null,
    totems: [],
    maxTotems: 0,
    hqUnlocked: false,
    totemUnlocked: false,
    capturedNodeCount: 0,
    prioritySkillId: 'territory_capacity',
    warehouse: createEmptyWarehouse(),
    warehouseCapacity: baseStats.warehouseCapacity,
    warehouseTotalDonated: 0,
    lastWarehouseHarvestAt: nowMs,
    members: [founder],
    skills: {},
    activityLog: [
      {
        activityId: `act_create_${nowMs.toString(36)}`,
        category: 'member',
        actorUid: uid,
        actorName: tribeName,
        title: 'Allianz gegründet',
        detail: `${tribeName} hat [${rawTag}] ${name} gegründet (R5: Anführer).`,
        createdAt: nowMs,
      },
    ],
    tradePosts: [],
    createdAt: nowMs,
    updatedAt: nowMs,
  });

  rec[allianceId] = created;
  writeAlliancesRecord(rec);
  appendSystemChat(
    allianceId,
    `${tribeName} hat die Allianz [${created.tag}] ${created.name} gegründet (Rang 5: Anführer).`,
    nowMs
  );
  const chats = readChatRecord();
  return { ok: true, alliance: created, chat: chats[allianceId] || [] };
}

export function localJoinAlliance(
  uid: string,
  payload: {
    serverId?: string;
    allianceId: string;
    tribeName: string;
    bonfireLevel: number;
    power: number;
  }
): { ok: boolean; alliance?: AllianceDTO; chat?: AllianceChatMessageDTO[]; error?: string } {
  const serverId = normalizeAllianceServerId(payload.serverId);
  const rec = readAlliancesRecord();
  if (findAllianceByUid(rec, uid, serverId)) {
    return { ok: false, error: 'Du bist bereits Mitglied einer Allianz.' };
  }
  const target = rec[payload.allianceId];
  if (!target || normalizeAllianceServerId(target.serverId) !== serverId) {
    return { ok: false, error: 'Allianz nicht gefunden.' };
  }
  const normalized = normalizeAlliance(target);
  if (!normalized.openJoin) {
    return { ok: false, error: 'Diese Allianz nimmt aktuell keine freien Beitritte an.' };
  }
  if (normalized.members.length >= normalized.memberLimit) {
    return { ok: false, error: 'Allianz ist voll. Erweitert zuerst „Stammes-Versammlung“.' };
  }

  const nowMs = Date.now();
  const tribeName = sanitizeText(payload.tribeName || 'Glutstamm', 28) || 'Glutstamm';
  normalized.members.push({
    uid,
    tribeName,
    rank: 1,
    bonfireLevel: Math.max(1, Math.min(25, Math.floor(Number(payload.bonfireLevel || 1)))),
    power: Math.max(0, Math.min(100_000_000, Math.floor(Number(payload.power || 100)))),
    contributionXp: 0,
    joinedAt: nowMs,
  });
  pushActivity(normalized, {
    category: 'member',
    actorUid: uid,
    actorName: tribeName,
    title: 'Neues Mitglied beigetreten',
    detail: `${tribeName} ist der Allianz als Rekrut (R1) beigetreten.`,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(normalized);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, `${tribeName} ist der Allianz als Rekrut (R1) beigetreten.`, nowMs);
  const chats = readChatRecord();
  return { ok: true, alliance: updated, chat: chats[updated.allianceId] || [] };
}

export function localLeaveAlliance(uid: string): {
  ok: boolean;
  dissolved?: boolean;
  allianceId?: string;
  error?: string;
} {
  const rec = readAlliancesRecord();
  const current = findAllianceByUid(rec, uid);
  if (!current) {
    return { ok: false, error: 'Du bist in keiner Allianz.' };
  }
  const nowMs = Date.now();
  const leavingMember = current.members.find((m) => m.uid === uid);
  const remaining = current.members.filter((m) => m.uid !== uid);

  if (remaining.length === 0) {
    delete rec[current.allianceId];
    writeAlliancesRecord(rec);
    const chats = readChatRecord();
    delete chats[current.allianceId];
    writeChatRecord(chats);
    return { ok: true, dissolved: true, allianceId: current.allianceId };
  }

  let promotedName: string | null = null;
  if (leavingMember?.rank === 5) {
    remaining.sort((a, b) => b.rank - a.rank || b.power - a.power || a.joinedAt - b.joinedAt);
    remaining[0].rank = 5;
    promotedName = remaining[0].tribeName;
  }
  current.members = remaining;
  const notice = promotedName
    ? `${leavingMember?.tribeName || 'Ein Mitglied'} hat die Allianz verlassen. ${promotedName} übernimmt als neuer Anführer (R5).`
    : `${leavingMember?.tribeName || 'Ein Mitglied'} hat die Allianz verlassen.`;
  pushActivity(current, {
    category: 'member',
    actorUid: uid,
    actorName: leavingMember?.tribeName || 'Mitglied',
    title: promotedName ? 'Austritt & Führungswechsel' : 'Mitglied ausgetreten',
    detail: notice,
    createdAt: nowMs,
  });
  rec[current.allianceId] = normalizeAlliance(current);
  writeAlliancesRecord(rec);
  appendSystemChat(current.allianceId, notice, nowMs);
  return { ok: true, dissolved: false, allianceId: current.allianceId };
}

export function localSetMemberRank(
  uid: string,
  targetUid: string,
  nextRank: AllianceRank
): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  if (!isValidAllianceRank(nextRank)) {
    return { ok: false, error: 'Ungültiger Rang (1–5).' };
  }
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  const target = alliance.members.find((m) => m.uid === targetUid);
  if (!actor || !target || actor.uid === target.uid) {
    return { ok: false, error: 'Zielmitglied nicht gefunden.' };
  }
  if (!canAssignRank(actor.rank, target.rank, nextRank)) {
    return { ok: false, error: 'Dein Rang reicht für diese Beförderung/Degradierung nicht aus.' };
  }
  const nowMs = Date.now();
  let noticeText: string;
  if (actor.rank === 5 && nextRank === 5) {
    target.rank = 5;
    actor.rank = 4;
    noticeText = `${actor.tribeName} hat die Führung an ${target.tribeName} (R5: Anführer) übergeben und ist nun Vize-Anführer (R4).`;
  } else {
    target.rank = nextRank;
    const meta = ALLIANCE_RANKS[nextRank];
    noticeText = `${actor.tribeName} hat ${target.tribeName} auf ${meta.code}: ${meta.name} gesetzt.`;
  }
  pushActivity(alliance, {
    category: 'member',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: actor.rank === 4 && target.rank === 5 ? 'Führung übergeben' : 'Rang geändert',
    detail: noticeText,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, noticeText, nowMs);
  return { ok: true, alliance: updated };
}

export function localKickMember(
  uid: string,
  targetUid: string
): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  const target = alliance.members.find((m) => m.uid === targetUid);
  if (!actor || !target || actor.uid === target.uid) {
    return { ok: false, error: 'Mitglied nicht gefunden.' };
  }
  if (!canKickMember(actor.rank, target.rank)) {
    return { ok: false, error: 'Keine Berechtigung, dieses Mitglied zu entfernen.' };
  }
  const nowMs = Date.now();
  alliance.members = alliance.members.filter((m) => m.uid !== targetUid);
  const kickNotice = `${target.tribeName} wurde von ${actor.tribeName} (${ALLIANCE_RANKS[actor.rank].name}) aus der Allianz entfernt.`;
  pushActivity(alliance, {
    category: 'member',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: 'Mitglied entfernt',
    detail: kickNotice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, kickNotice, nowMs);
  return { ok: true, alliance: updated };
}

export function localUpdateSettings(
  uid: string,
  payload: {
    description?: string;
    notice?: string;
    openJoin?: boolean;
    emblemSymbol?: string;
    emblemColor?: string;
    prioritySkillId?: string | null;
  }
): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };

  const editingGeneral =
    payload.description !== undefined ||
    payload.notice !== undefined ||
    payload.openJoin !== undefined ||
    payload.emblemColor !== undefined;
  if (editingGeneral && !canEditAllianceSettings(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Einstellungen ändern.' };
  }
  if (payload.prioritySkillId !== undefined && !canSetPrioritySkill(actor.rank)) {
    return { ok: false, error: 'Mindestens Rang 3 (Kriegsherr) erforderlich, um den Fokus-Skill zu wählen.' };
  }

  if (typeof payload.description === 'string') {
    alliance.description = sanitizeText(payload.description, 160);
  }
  if (typeof payload.notice === 'string') {
    alliance.notice = sanitizeText(payload.notice, 240);
  }
  if (typeof payload.openJoin === 'boolean') {
    alliance.openJoin = payload.openJoin;
  }
  if (typeof payload.emblemColor === 'string') {
    const hex = payload.emblemColor.trim().toLowerCase();
    if (VALID_EMBLEM_HEXES.has(hex)) alliance.emblemColor = hex;
  }
  if (payload.prioritySkillId !== undefined) {
    if (payload.prioritySkillId === null || payload.prioritySkillId === '') {
      alliance.prioritySkillId = null;
    } else if (ALLIANCE_SKILL_MAP[payload.prioritySkillId]) {
      alliance.prioritySkillId = payload.prioritySkillId;
    } else {
      return { ok: false, error: 'Unbekannter Allianz-Skill.' };
    }
  }

  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated };
}

export function localSendAllianceChat(
  uid: string,
  text: string,
  sharedReport?: AllianceChatMessageDTO['sharedReport']
): { ok: boolean; message?: AllianceChatMessageDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Nur Allianzmitglieder können den Allianzchat nutzen.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };
  const clean = sanitizeText(text, 240);
  if (!clean) return { ok: false, error: 'Nachricht darf nicht leer sein.' };

  const nowMs = Date.now();
  const msg: AllianceChatMessageDTO = {
    messageId: `alimsg_${nowMs}_${Math.floor(Math.random() * 9999)}`,
    allianceId: alliance.allianceId,
    uid,
    tribeName: actor.tribeName,
    rank: actor.rank,
    text: clean,
    ...(sharedReport ? { sharedReport } : {}),
    createdAt: nowMs,
  };
  const chats = readChatRecord();
  const list = Array.isArray(chats[alliance.allianceId]) ? chats[alliance.allianceId] : [];
  list.push(msg);
  chats[alliance.allianceId] = list.slice(-100);
  writeChatRecord(chats);
  return { ok: true, message: msg };
}

export function localContributeSkill(
  uid: string,
  skillId: string,
  resource: ResourceKey
): { ok: boolean; alliance?: AllianceDTO; xpGained?: number; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };

  const skillDef = ALLIANCE_SKILL_MAP[skillId];
  if (!skillDef) return { ok: false, error: 'Unbekannter Allianz-Skill.' };
  const pack = CONTRIBUTION_PACK_MAP.get(resource);
  if (!pack) return { ok: false, error: 'Ungültige Spenden-Ressource.' };

  const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
  if (!pre.met) {
    return { ok: false, error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.` };
  }
  const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
  if (cur.level >= skillDef.maxLevel) {
    return { ok: false, error: `${skillDef.name} hat bereits die Maximalstufe erreicht.` };
  }
  const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
  if (cur.xp >= reqXp) {
    return {
      ok: false,
      error: `${skillDef.name} ist bereit zum Ausbau! Ein Anführer (R5) oder Vize-Anführer (R4) kann die Stufe freischalten.`,
    };
  }

  alliance.skills[skillId] = { level: cur.level, xp: Math.min(reqXp, cur.xp + pack.xpGain) };
  actor.contributionXp = (actor.contributionXp || 0) + pack.xpGain;
  const nowMs = Date.now();
  pushActivity(alliance, {
    category: 'donation',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: `Skill-Spende: ${skillDef.name}`,
    detail: `${actor.tribeName} spendete ${pack.amount} ${ALLIANCE_RESOURCE_LABELS[pack.resource]} für „${skillDef.name}“ (+${pack.xpGain} XP).`,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated, xpGained: pack.xpGain };
}

export function localUpgradeSkill(
  uid: string,
  skillId: string
): { ok: boolean; alliance?: AllianceDTO; upgradedLevel?: number; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canUpgradeAllianceSkill(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Allianz-Skills freischalten oder ausbauen.' };
  }
  const skillDef = ALLIANCE_SKILL_MAP[skillId];
  if (!skillDef) return { ok: false, error: 'Unbekannter Allianz-Skill.' };
  const pre = isSkillPrerequisiteMet(skillId, alliance.skills);
  if (!pre.met) {
    return { ok: false, error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.` };
  }
  const cur = alliance.skills[skillId] || { level: 0, xp: 0 };
  if (cur.level >= skillDef.maxLevel) {
    return { ok: false, error: `${skillDef.name} ist bereits vollständig ausgebaut.` };
  }
  const reqXp = getSkillXpRequiredForNextLevel(skillId, cur.level);
  if (cur.xp < reqXp) {
    return { ok: false, error: `Noch nicht genug Allianz-XP (${cur.xp}/${reqXp}). Mitglieder können Rohstoffe spenden.` };
  }

  const nowMs = Date.now();
  const nextLevel = cur.level + 1;
  alliance.skills[skillId] = { level: nextLevel, xp: Math.max(0, cur.xp - reqXp) };
  const notice = `${actor.tribeName} (${ALLIANCE_RANKS[actor.rank].name}) hat „${skillDef.name}“ auf Stufe ${nextLevel} im Allianzgebiet ausgebaut!`;
  pushActivity(alliance, {
    category: 'project',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: `Projekt abgeschlossen: ${skillDef.name} St.${nextLevel}`,
    detail: notice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, notice, nowMs);
  return { ok: true, alliance: updated, upgradedLevel: nextLevel };
}

export function localDonateWarehouse(
  uid: string,
  resource: ResourceKey,
  amount: number
): { ok: boolean; alliance?: AllianceDTO; donatedAmount?: number; xpEarned?: number; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };
  if (!VALID_RESOURCES.has(resource)) {
    return { ok: false, error: 'Ungültige Ressource (meat, wood, stone, fur).' };
  }
  const rawAmount = Math.floor(Number(amount || 0));
  if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 50000) {
    return { ok: false, error: 'Spendenmenge muss zwischen 1 und 50.000 liegen.' };
  }

  const stats = computeAllianceTerritoryStats(alliance.skills);
  const currentStock = alliance.warehouse?.[resource] || 0;
  const freeSpace = Math.max(0, stats.warehouseCapacity - currentStock);
  if (freeSpace <= 0) {
    return {
      ok: false,
      error: `Allianz-Lager für ${ALLIANCE_RESOURCE_LABELS[resource]} ist voll (${stats.warehouseCapacity}). Baut „Allianz-Lagerhaus“ aus.`,
    };
  }
  const donatedAmount = Math.min(rawAmount, freeSpace);
  const xpEarned = Math.max(1, Math.round(donatedAmount * 0.5));
  if (!alliance.warehouse) alliance.warehouse = createEmptyWarehouse();
  alliance.warehouse[resource] = currentStock + donatedAmount;
  alliance.warehouseTotalDonated = (alliance.warehouseTotalDonated || 0) + donatedAmount;
  actor.contributionXp = (actor.contributionXp || 0) + xpEarned;

  const nowMs = Date.now();
  pushActivity(alliance, {
    category: 'donation',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: `Lager-Spende (+${donatedAmount} ${ALLIANCE_RESOURCE_LABELS[resource]})`,
    detail: `${actor.tribeName} spendete ${donatedAmount} ${ALLIANCE_RESOURCE_LABELS[resource]} ins gemeinsame Allianz-Lager (+${xpEarned} XP).`,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated, donatedAmount, xpEarned };
}

export function localFundSkillFromWarehouse(
  uid: string,
  payload: { skillId: string; resource?: ResourceKey; amount?: number; autoFill?: boolean }
): { ok: boolean; alliance?: AllianceDTO; xpGained?: number; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canSpendAllianceWarehouse(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Ressourcen aus dem Allianz-Lager einsetzen.' };
  }
  const skillDef = ALLIANCE_SKILL_MAP[payload.skillId];
  if (!skillDef) return { ok: false, error: 'Unbekannter Allianz-Skill.' };
  const pre = isSkillPrerequisiteMet(payload.skillId, alliance.skills);
  if (!pre.met) {
    return { ok: false, error: `Voraussetzung fehlt: ${pre.requiredSkillName} Stufe ${pre.requiredLevel} benötigt.` };
  }
  const cur = alliance.skills[payload.skillId] || { level: 0, xp: 0 };
  if (cur.level >= skillDef.maxLevel) {
    return { ok: false, error: `${skillDef.name} hat bereits die Maximalstufe erreicht.` };
  }
  const reqXp = getSkillXpRequiredForNextLevel(payload.skillId, cur.level);
  const neededXp = Math.max(0, reqXp - cur.xp);
  if (neededXp <= 0) {
    return { ok: false, error: `${skillDef.name} hat bereits 100 % XP und kann sofort ausgebaut werden.` };
  }

  if (!alliance.warehouse) alliance.warehouse = createEmptyWarehouse();
  const spent: Partial<Record<ResourceKey, number>> = {};
  let xpGained = 0;

  if (payload.autoFill) {
    const order: ResourceKey[] = ['meat', 'wood', 'stone', 'fur'];
    let remXp = neededXp;
    for (const resKey of order) {
      if (remXp <= 0) break;
      const available = Math.max(0, Math.floor(alliance.warehouse[resKey] || 0));
      if (available <= 0) continue;
      const rate = ALLIANCE_WAREHOUSE_XP_PER_UNIT[resKey];
      const toSpend = Math.min(available, Math.ceil(remXp / rate));
      if (toSpend <= 0) continue;
      alliance.warehouse[resKey] = available - toSpend;
      spent[resKey] = toSpend;
      const gained = Math.min(remXp, Math.round(toSpend * rate));
      xpGained += gained;
      remXp = Math.max(0, remXp - gained);
    }
    if (xpGained <= 0) {
      return { ok: false, error: 'Das Allianz-Lager ist leer. Mitglieder müssen zuerst Rohstoffe spenden.' };
    }
  } else {
    const resKey = payload.resource as ResourceKey;
    if (!VALID_RESOURCES.has(resKey)) return { ok: false, error: 'Ungültige Lager-Ressource.' };
    const reqAmount = Math.floor(Number(payload.amount || 0));
    if (!Number.isFinite(reqAmount) || reqAmount < 1 || reqAmount > 50000) {
      return { ok: false, error: 'Ungültige Einsatzmenge (1–50.000).' };
    }
    const available = Math.max(0, Math.floor(alliance.warehouse[resKey] || 0));
    if (available < 1) {
      return { ok: false, error: `Kein ${ALLIANCE_RESOURCE_LABELS[resKey]} im Allianz-Lager vorhanden.` };
    }
    const rate = ALLIANCE_WAREHOUSE_XP_PER_UNIT[resKey];
    const toSpend = Math.min(available, reqAmount, Math.ceil(neededXp / rate));
    alliance.warehouse[resKey] = available - toSpend;
    spent[resKey] = toSpend;
    xpGained = Math.min(neededXp, Math.max(1, Math.round(toSpend * rate)));
  }

  const nextXp = Math.min(reqXp, cur.xp + xpGained);
  alliance.skills[payload.skillId] = { level: cur.level, xp: nextXp };
  const nowMs = Date.now();
  const spentSummary = Object.entries(spent)
    .filter(([, amt]) => (amt || 0) > 0)
    .map(([k, amt]) => `${amt} ${ALLIANCE_RESOURCE_LABELS[k as ResourceKey]}`)
    .join(', ');
  pushActivity(alliance, {
    category: nextXp >= reqXp ? 'project' : 'donation',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: nextXp >= reqXp ? `Projekt bereit: ${skillDef.name}` : `Lager-Förderung: ${skillDef.name}`,
    detail: `${actor.tribeName} investierte ${spentSummary || 'Lager-Ressourcen'} in „${skillDef.name}“ (+${xpGained} XP).`,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  if (nextXp >= reqXp) {
    appendSystemChat(
      updated.allianceId,
      `${actor.tribeName} hat „${skillDef.name}“ mit Mitteln aus dem Allianz-Lager vollständig gefüllt (${reqXp} XP)!`,
      nowMs
    );
  }
  return { ok: true, alliance: updated, xpGained };
}

export function localBuildHQ(
  uid: string,
  tileXRaw: number,
  tileYRaw: number
): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canBuildAllianceStructure(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können den Allianz-Hauptstützpunkt bauen.' };
  }
  const stats = computeAllianceTerritoryStats(alliance.skills);
  if (!stats.hqUnlocked) {
    return { ok: false, error: 'Schaltet zuerst den Skill „Allianz-Hauptstützpunkt“ (Stufe 1) im Allianz-Skillbaum frei.' };
  }
  if (alliance.members.length < ALLIANCE_HQ_MIN_MEMBERS) {
    return {
      ok: false,
      error: `Mindestens ${ALLIANCE_HQ_MIN_MEMBERS} Allianz-Mitglieder erforderlich (aktuell ${alliance.members.length}/${ALLIANCE_HQ_MIN_MEMBERS}).`,
    };
  }
  if (alliance.hq) {
    return { ok: false, error: `Euer Hauptstützpunkt steht bereits bei (${alliance.hq.tileX} | ${alliance.hq.tileY}).` };
  }
  const tileX = Math.floor(Number(tileXRaw));
  const tileY = Math.floor(Number(tileYRaw));
  if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 12 || tileY < 12 || tileX > 1188 || tileY > 1188) {
    return { ok: false, error: 'Koordinaten liegen zu nah am Kartenrand.' };
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (getStaticWorldTileState(tileX + dx, tileY + dy) !== TILE_FREE) {
        return { ok: false, error: 'Bauplatz blockiert (Vulkan-Caldera, Klippe oder NPC-Lager). Bitte freies Terrain wählen.' };
      }
    }
  }
  if (!hasWarehouseResources(alliance.warehouse, ALLIANCE_HQ_BUILD_COST)) {
    return {
      ok: false,
      error: `Nicht genug Rohstoffe im Allianz-Lager (benötigt: ${ALLIANCE_HQ_BUILD_COST.meat} Fleisch, ${ALLIANCE_HQ_BUILD_COST.wood} Holz, ${ALLIANCE_HQ_BUILD_COST.stone} Stein, ${ALLIANCE_HQ_BUILD_COST.fur} Fell).`,
    };
  }

  const nowMs = Date.now();
  alliance.warehouse.meat -= ALLIANCE_HQ_BUILD_COST.meat;
  alliance.warehouse.wood -= ALLIANCE_HQ_BUILD_COST.wood;
  alliance.warehouse.stone -= ALLIANCE_HQ_BUILD_COST.stone;
  alliance.warehouse.fur -= ALLIANCE_HQ_BUILD_COST.fur;
  alliance.hq = {
    tileX,
    tileY,
    fieldSize: ALLIANCE_TERRITORY_FIELD_SIZE,
    builtAt: nowMs,
    builtByUid: actor.uid,
    builtByTribeName: actor.tribeName,
  };
  alliance.territoryCenter = { tileX, tileY };
  const hqNotice = `${actor.tribeName} hat den Allianz-Hauptstützpunkt bei (${tileX} | ${tileY}) errichtet!`;
  pushActivity(alliance, {
    category: 'territory',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: 'Hauptstützpunkt errichtet',
    detail: hqNotice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, hqNotice, nowMs);
  return { ok: true, alliance: updated };
}

export function localDismantleHQ(uid: string): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canBuildAllianceStructure(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können den Hauptstützpunkt abbauen.' };
  }
  if (!alliance.hq) return { ok: false, error: 'Kein Hauptstützpunkt vorhanden.' };
  const nowMs = Date.now();
  alliance.hq = null;
  alliance.totems = [];
  const notice = `${actor.tribeName} hat den Allianz-Hauptstützpunkt abgebaut.`;
  pushActivity(alliance, {
    category: 'territory',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: 'Hauptstützpunkt abgebaut',
    detail: notice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, notice, nowMs);
  return { ok: true, alliance: updated };
}

export function localBuildTotem(
  uid: string,
  tileXRaw: number,
  tileYRaw: number
): { ok: boolean; alliance?: AllianceDTO; capturedNodes?: number; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canBuildAllianceStructure(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Totempfähle errichten.' };
  }
  if (!alliance.hq) {
    return { ok: false, error: 'Errichtet zuerst den Allianz-Hauptstützpunkt.' };
  }
  const stats = computeAllianceTerritoryStats(alliance.skills);
  if (!stats.totemUnlocked || (alliance.totems || []).length >= stats.maxTotems) {
    return { ok: false, error: `Totempfahl-Limit erreicht (${(alliance.totems || []).length}/${stats.maxTotems}).` };
  }
  const tileX = Math.floor(Number(tileXRaw));
  const tileY = Math.floor(Number(tileYRaw));
  if (!Number.isFinite(tileX) || !Number.isFinite(tileY) || tileX < 12 || tileY < 12 || tileX > 1188 || tileY > 1188) {
    return { ok: false, error: 'Koordinaten liegen zu nah am Kartenrand.' };
  }
  if (getStaticWorldTileState(tileX, tileY) !== TILE_FREE) {
    return { ok: false, error: 'Bauplatz blockiert. Bitte freies Terrain wählen.' };
  }
  const anchors = [
    { tileX: alliance.hq.tileX, tileY: alliance.hq.tileY },
    ...(alliance.totems || []).map((t) => ({ tileX: t.tileX, tileY: t.tileY })),
  ];
  const connected = anchors.some((a) => are15x15FieldsConnected(a.tileX, a.tileY, tileX, tileY));
  if (!connected) {
    return { ok: false, error: 'Totempfahl muss an den Hauptstützpunkt oder einen bestehenden Totempfahl angrenzen.' };
  }
  const tooClose = anchors.some(
    (a) => Math.max(Math.abs(a.tileX - tileX), Math.abs(a.tileY - tileY)) < ALLIANCE_STRUCTURE_MIN_SPACING
  );
  if (tooClose) {
    return { ok: false, error: `Mindestabstand von ${ALLIANCE_STRUCTURE_MIN_SPACING} Feldern zu anderen Bauwerken erforderlich.` };
  }
  if (!hasWarehouseResources(alliance.warehouse, ALLIANCE_TOTEM_BUILD_COST)) {
    return {
      ok: false,
      error: `Nicht genug Rohstoffe im Allianz-Lager (benötigt: ${ALLIANCE_TOTEM_BUILD_COST.meat} Fleisch, ${ALLIANCE_TOTEM_BUILD_COST.wood} Holz, ${ALLIANCE_TOTEM_BUILD_COST.stone} Stein, ${ALLIANCE_TOTEM_BUILD_COST.fur} Fell).`,
    };
  }

  const nowMs = Date.now();
  alliance.warehouse.meat -= ALLIANCE_TOTEM_BUILD_COST.meat;
  alliance.warehouse.wood -= ALLIANCE_TOTEM_BUILD_COST.wood;
  alliance.warehouse.stone -= ALLIANCE_TOTEM_BUILD_COST.stone;
  alliance.warehouse.fur -= ALLIANCE_TOTEM_BUILD_COST.fur;
  const totem: AllianceTotemDTO = {
    totemId: `totem_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    tileX,
    tileY,
    fieldSize: ALLIANCE_TERRITORY_FIELD_SIZE,
    builtAt: nowMs,
    builtByUid: actor.uid,
    builtByTribeName: actor.tribeName,
  };
  alliance.totems = [...(alliance.totems || []), totem];
  const notice = `${actor.tribeName} hat einen Allianz-Totempfahl bei (${tileX} | ${tileY}) errichtet.`;
  pushActivity(alliance, {
    category: 'territory',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: 'Totempfahl errichtet',
    detail: notice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, notice, nowMs);
  return { ok: true, alliance: updated, capturedNodes: 0 };
}

export function localDismantleTotem(
  uid: string,
  totemId: string
): { ok: boolean; alliance?: AllianceDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor || !canBuildAllianceStructure(actor.rank)) {
    return { ok: false, error: 'Nur Anführer (R5) und Vize-Anführer (R4) können Totempfähle abbauen.' };
  }
  const existing = (alliance.totems || []).find((t) => t.totemId === totemId);
  if (!existing) return { ok: false, error: 'Totempfahl nicht gefunden.' };
  const nowMs = Date.now();
  alliance.totems = (alliance.totems || []).filter((t) => t.totemId !== totemId);
  const notice = `${actor.tribeName} hat einen Totempfahl bei (${existing.tileX} | ${existing.tileY}) abgebaut.`;
  pushActivity(alliance, {
    category: 'territory',
    actorUid: actor.uid,
    actorName: actor.tribeName,
    title: 'Totempfahl abgebaut',
    detail: notice,
    createdAt: nowMs,
  });
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  appendSystemChat(updated.allianceId, notice, nowMs);
  return { ok: true, alliance: updated };
}

export function localCreateTradePost(
  uid: string,
  payload: {
    requestResource: ResourceKey;
    requestAmount: number;
    offerResource: ResourceKey;
    offerAmount: number;
    note?: string;
  }
): { ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };
  if (!VALID_RESOURCES.has(payload.requestResource) || !VALID_RESOURCES.has(payload.offerResource)) {
    return { ok: false, error: 'Ungültige Ressource.' };
  }
  if (payload.requestResource === payload.offerResource) {
    return { ok: false, error: 'Gesuchte und gebotene Ressource müssen unterschiedlich sein.' };
  }
  const requestAmount = Math.floor(Number(payload.requestAmount || 0));
  const offerAmount = Math.floor(Number(payload.offerAmount || 0));
  if (requestAmount < 10 || requestAmount > 50000 || offerAmount < 10 || offerAmount > 50000) {
    return { ok: false, error: 'Handelsmengen müssen zwischen 10 und 50.000 liegen.' };
  }

  const nowMs = Date.now();
  const post: AllianceTradePostDTO = {
    postId: `tp_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    allianceId: alliance.allianceId,
    creatorUid: actor.uid,
    creatorTribeName: actor.tribeName,
    creatorRank: actor.rank,
    requestResource: payload.requestResource,
    requestAmount,
    offerResource: payload.offerResource,
    offerAmount,
    note: sanitizeText(payload.note || '', 120) || undefined,
    status: 'open',
    createdAt: nowMs,
  };
  alliance.tradePosts = [post, ...(alliance.tradePosts || [])].slice(0, 40);
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated, post };
}

export function localAcceptTradePost(
  uid: string,
  postId: string
): { ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };
  const posts = [...(alliance.tradePosts || [])];
  const idx = posts.findIndex((p) => p.postId === postId);
  if (idx === -1) return { ok: false, error: 'Handelsanfrage nicht gefunden.' };
  const target = posts[idx];
  if (target.status !== 'open') return { ok: false, error: 'Handelsanfrage ist nicht mehr offen.' };
  if (target.creatorUid === actor.uid) return { ok: false, error: 'Du kannst deine eigene Handelsanfrage nicht annehmen.' };

  const nowMs = Date.now();
  const completed: AllianceTradePostDTO = {
    ...target,
    status: 'completed',
    acceptedByUid: actor.uid,
    acceptedByTribeName: actor.tribeName,
    completedAt: nowMs,
  };
  posts[idx] = completed;
  alliance.tradePosts = posts;
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated, post: completed };
}

export function localCancelTradePost(
  uid: string,
  postId: string
): { ok: boolean; alliance?: AllianceDTO; post?: AllianceTradePostDTO; error?: string } {
  const rec = readAlliancesRecord();
  const alliance = findAllianceByUid(rec, uid);
  if (!alliance) return { ok: false, error: 'Du bist in keiner Allianz.' };
  const actor = alliance.members.find((m) => m.uid === uid);
  if (!actor) return { ok: false, error: 'Kein Mitglied dieser Allianz.' };
  const posts = [...(alliance.tradePosts || [])];
  const idx = posts.findIndex((p) => p.postId === postId);
  if (idx === -1) return { ok: false, error: 'Handelsanfrage nicht gefunden.' };
  const target = posts[idx];
  if (target.status !== 'open') return { ok: false, error: 'Anfrage ist nicht mehr offen.' };
  if (target.creatorUid !== actor.uid && actor.rank < 4) {
    return { ok: false, error: 'Nur der Ersteller oder die Allianzführung (R4/R5) kann diese Anfrage zurückziehen.' };
  }

  const nowMs = Date.now();
  const cancelled: AllianceTradePostDTO = {
    ...target,
    status: 'cancelled',
    completedAt: nowMs,
  };
  posts[idx] = cancelled;
  alliance.tradePosts = posts;
  const updated = normalizeAlliance(alliance);
  rec[updated.allianceId] = updated;
  writeAlliancesRecord(rec);
  return { ok: true, alliance: updated, post: cancelled };
}
