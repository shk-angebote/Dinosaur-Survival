import type {
  TroopKey,
  VolcanoAllianceBuffsDTO,
  VolcanoBuffBreakdownItemDTO,
  WorldVolcanoStateDTO,
} from './apiTypes.ts';
import {
  getHeroDisplayName,
  getHeroDisplayShortName,
  getLanguage,
  getUnitDisplayMeta,
  getVolcanoGarrisonTierLabel,
  getVolcanoHeroBuffMeta,
  t,
} from './i18n';

export interface VolcanoHeroBuffProfile {
  heroId: string;
  name: string;
  shortName: string;
  rarity: 'rare' | 'epic' | 'legendary';
  role: 'Tank' | 'Nahkampf' | 'Fernkampf';
  focus: 'production' | 'speed' | 'hybrid';
  resourceProdPct: number;
  troopSpeedPct: number;
  buffTitle: string;
  note: string;
}

export const VOLCANO_HERO_BUFF_PROFILES: VolcanoHeroBuffProfile[] = [
  {
    heroId: 'aurelia',
    name: 'Aurelia die Glutschamanin',
    shortName: 'Aurelia',
    rarity: 'legendary',
    role: 'Fernkampf',
    focus: 'production',
    resourceProdPct: 12,
    troopSpeedPct: 4,
    buffTitle: 'Kaldera-Glutsegen',
    note: 'Entfacht alle Dorf-Werkstätten mit vulkanischer Wärme.',
  },
  {
    heroId: 'rexar',
    name: 'Rexar der Glutreiter',
    shortName: 'Rexar',
    rarity: 'legendary',
    role: 'Tank',
    focus: 'hybrid',
    resourceProdPct: 10,
    troopSpeedPct: 6,
    buffTitle: 'Glutreiter-Kommando',
    note: 'Stärkt Stein- & Holzlogistik und treibt Reitermärsche an.',
  },
  {
    heroId: 'zara',
    name: 'Zara Raptorjägerin',
    shortName: 'Zara',
    rarity: 'epic',
    role: 'Fernkampf',
    focus: 'speed',
    resourceProdPct: 4,
    troopSpeedPct: 9,
    buffTitle: 'Raptor-Eilmarsch',
    note: 'Leitet schnelle Späh- und Jagdkolonnen durch die Kaldera.',
  },
  {
    heroId: 'mira',
    name: 'Mira Fährtenleserin',
    shortName: 'Mira',
    rarity: 'rare',
    role: 'Fernkampf',
    focus: 'speed',
    resourceProdPct: 0,
    troopSpeedPct: 10,
    buffTitle: 'Pfadfinder-Tempo',
    note: 'Kennt verborgene Lavapfade für maximalen Marschtempo-Schub.',
  },
  {
    heroId: 'valkor',
    name: 'Valkor Mammutbrecher',
    shortName: 'Valkor',
    rarity: 'epic',
    role: 'Tank',
    focus: 'production',
    resourceProdPct: 9,
    troopSpeedPct: 0,
    buffTitle: 'Basalt-Förderung',
    note: 'Steigert den Rohstoff-Ausstoß aller alliierten Dörfer.',
  },
  {
    heroId: 'brak',
    name: 'Brak Holzspalter',
    shortName: 'Brak',
    rarity: 'epic',
    role: 'Nahkampf',
    focus: 'production',
    resourceProdPct: 8,
    troopSpeedPct: 2,
    buffTitle: 'Aschewald-Vorrat',
    note: 'Versorgt die gesamte Allianz mit beschleunigtem Nachschub.',
  },
  {
    heroId: 'krag',
    name: 'Krag Felsenhauer',
    shortName: 'Krag',
    rarity: 'rare',
    role: 'Nahkampf',
    focus: 'production',
    resourceProdPct: 6,
    troopSpeedPct: 0,
    buffTitle: 'Tiefenabbau',
    note: 'Optimiert den Rohstoff-Abbau im gesamten Allianzgebiet.',
  },
  {
    heroId: 'sera',
    name: 'Sera Fellgerberin',
    shortName: 'Sera',
    rarity: 'rare',
    role: 'Tank',
    focus: 'production',
    resourceProdPct: 6,
    troopSpeedPct: 1,
    buffTitle: 'Wintervorrat',
    note: 'Sichert hohe Vorrats-Erträge in allen Siedlungen.',
  },
  {
    heroId: 'torv',
    name: 'Torv Stammhüter',
    shortName: 'Torv',
    rarity: 'rare',
    role: 'Nahkampf',
    focus: 'hybrid',
    resourceProdPct: 5,
    troopSpeedPct: 2,
    buffTitle: 'Stammeslogistik',
    note: 'Ausgewogene Stärkung für Dorf-Erträge und Marschwege.',
  },
];

for (const profile of VOLCANO_HERO_BUFF_PROFILES) {
  const fbName = profile.name;
  const fbShort = profile.shortName;
  const fbTitle = profile.buffTitle;
  const fbNote = profile.note;
  Object.defineProperties(profile, {
    name: {
      get: () => getHeroDisplayName({ id: profile.heroId, name: fbName }),
      enumerable: true,
    },
    shortName: {
      get: () => getHeroDisplayShortName({ id: profile.heroId, name: fbShort }),
      enumerable: true,
    },
    buffTitle: {
      get: () =>
        getVolcanoHeroBuffMeta(profile.heroId, {
          buffTitle: fbTitle,
          note: fbNote,
        }).buffTitle,
      enumerable: true,
    },
    note: {
      get: () =>
        getVolcanoHeroBuffMeta(profile.heroId, {
          buffTitle: fbTitle,
          note: fbNote,
        }).note,
      enumerable: true,
    },
  });
}

export const VOLCANO_HERO_BUFF_MAP: Record<string, VolcanoHeroBuffProfile> = Object.fromEntries(
  VOLCANO_HERO_BUFF_PROFILES.map((p) => [p.heroId, p])
);

export interface VolcanoGarrisonTierDef {
  tier: number;
  minTroops: number;
  label: string;
  resourceProdPct: number;
  troopSpeedPct: number;
}

export const VOLCANO_GARRISON_TIERS: VolcanoGarrisonTierDef[] = [
  { tier: 0, minTroops: 0, label: 'Keine Garnison', resourceProdPct: 0, troopSpeedPct: 0 },
  { tier: 1, minTroops: 1, label: 'Stufe I · Vorhut', resourceProdPct: 4, troopSpeedPct: 3 },
  { tier: 2, minTroops: 25, label: 'Stufe II · Garnison', resourceProdPct: 8, troopSpeedPct: 6 },
  { tier: 3, minTroops: 75, label: 'Stufe III · Bollwerk', resourceProdPct: 13, troopSpeedPct: 10 },
  { tier: 4, minTroops: 150, label: 'Stufe IV · Kaldera-Legion', resourceProdPct: 18, troopSpeedPct: 15 },
];

for (const tierDef of VOLCANO_GARRISON_TIERS) {
  const fbLabel = tierDef.label;
  Object.defineProperty(tierDef, 'label', {
    get: () => getVolcanoGarrisonTierLabel(tierDef.tier, fbLabel),
    enumerable: true,
  });
}

export const VOLCANO_BUFF_CAPS = {
  maxResourceProdPct: 60,
  maxTroopSpeedPct: 55,
};

export function getVolcanoHeroBuffProfile(heroIdOrName: string): VolcanoHeroBuffProfile | null {
  const clean = String(heroIdOrName || '').trim().toLowerCase();
  if (!clean) return null;
  if (VOLCANO_HERO_BUFF_MAP[clean]) return VOLCANO_HERO_BUFF_MAP[clean];
  const byName = VOLCANO_HERO_BUFF_PROFILES.find(
    (p) =>
      p.shortName.toLowerCase() === clean ||
      p.name.toLowerCase() === clean ||
      clean.startsWith(p.shortName.toLowerCase())
  );
  return byName || null;
}

export function getVolcanoGarrisonTier(totalTroops: number): {
  current: VolcanoGarrisonTierDef;
  next: VolcanoGarrisonTierDef | null;
} {
  const count = Math.max(0, Math.floor(Number(totalTroops) || 0));
  let current = VOLCANO_GARRISON_TIERS[0];
  for (const tDef of VOLCANO_GARRISON_TIERS) {
    if (count >= tDef.minTroops) current = tDef;
  }
  const next = VOLCANO_GARRISON_TIERS.find((tDef) => tDef.tier === current.tier + 1) || null;
  return { current, next };
}

export function previewVolcanoSquadBuffs(
  heroIds: string[] = [],
  heroNames: string[] = [],
  troops?: Partial<Record<TroopKey, number>> | null
): {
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
  breakdown: VolcanoBuffBreakdownItemDTO[];
} {
  const slinger = Math.max(0, Math.floor(Number(troops?.slinger || 0)));
  const clubman = Math.max(0, Math.floor(Number(troops?.clubman || 0)));
  const dinorider = Math.max(0, Math.floor(Number(troops?.dinorider || 0)));
  const totalTroops = slinger + clubman + dinorider;

  const breakdown: VolcanoBuffBreakdownItemDTO[] = [];

  let heroResourceProdPct = 0;
  let heroTroopSpeedPct = 0;
  const seenHeroKeys = new Set<string>();
  const heroCount = Math.max(heroIds.length, heroNames.length);
  for (let i = 0; i < Math.min(3, heroCount); i++) {
    const rawId = heroIds[i] || '';
    const rawName = heroNames[i] || '';
    const profile = getVolcanoHeroBuffProfile(rawId) || getVolcanoHeroBuffProfile(rawName);
    if (profile) {
      if (seenHeroKeys.has(profile.heroId)) continue;
      seenHeroKeys.add(profile.heroId);
      heroResourceProdPct += profile.resourceProdPct;
      heroTroopSpeedPct += profile.troopSpeedPct;
      breakdown.push({
        sourceId: `hero:${profile.heroId}`,
        sourceLabel: profile.shortName,
        sourceKind: 'hero',
        resourceProdPct: profile.resourceProdPct,
        troopSpeedPct: profile.troopSpeedPct,
        note: profile.buffTitle,
      });
    } else if (rawName && rawName !== 'Vulkan-Wächter' && rawName !== 'Kaldera-Wache') {
      const fallbackKey = rawId || rawName.toLowerCase();
      if (seenHeroKeys.has(fallbackKey)) continue;
      seenHeroKeys.add(fallbackKey);
      heroResourceProdPct += 4;
      heroTroopSpeedPct += 3;
      breakdown.push({
        sourceId: `hero:${fallbackKey}`,
        sourceLabel: rawName,
        sourceKind: 'hero',
        resourceProdPct: 4,
        troopSpeedPct: 3,
        note: t('ev.buff.citadelCommand'),
      });
    }
  }

  const { current: tierDef, next: nextTierDef } = getVolcanoGarrisonTier(totalTroops);
  let troopResourceProdPct = tierDef.resourceProdPct;
  let troopSpeedFromUnitsPct = tierDef.troopSpeedPct;

  if (tierDef.tier > 0) {
    breakdown.push({
      sourceId: `tier:${tierDef.tier}`,
      sourceLabel: tierDef.label,
      sourceKind: 'tier',
      resourceProdPct: tierDef.resourceProdPct,
      troopSpeedPct: tierDef.troopSpeedPct,
      note: t('ev.buff.unitsStationed', { count: totalTroops }),
    });
  }

  const clubProd = Math.min(10, Math.round(clubman * 0.14));
  const slingerProd = Math.min(5, Math.round(slinger * 0.08));
  const slingerSpeed = Math.min(6, Math.round(slinger * 0.1));
  const riderSpeed = Math.min(15, Math.round(dinorider * 0.25));

  const unitProdExtra = clubProd + slingerProd;
  const unitSpeedExtra = slingerSpeed + riderSpeed;

  troopResourceProdPct += unitProdExtra;
  troopSpeedFromUnitsPct += unitSpeedExtra;

  if (unitProdExtra > 0 || unitSpeedExtra > 0) {
    const parts: string[] = [];
    if (clubman > 0) parts.push(`${clubman} ${getUnitDisplayMeta('clubman').name}`);
    if (slinger > 0) parts.push(`${slinger} ${getUnitDisplayMeta('slinger').name}`);
    if (dinorider > 0) parts.push(`${dinorider} ${getUnitDisplayMeta('dinorider').name}`);
    breakdown.push({
      sourceId: 'troops:composition',
      sourceLabel: t('ev.buff.troopComposition'),
      sourceKind: 'troops',
      resourceProdPct: unitProdExtra,
      troopSpeedPct: unitSpeedExtra,
      note: parts.join(' · '),
    });
  }

  const resourceProdPct = Math.min(
    VOLCANO_BUFF_CAPS.maxResourceProdPct,
    Math.max(0, Math.round(heroResourceProdPct + troopResourceProdPct))
  );
  const troopSpeedPct = Math.min(
    VOLCANO_BUFF_CAPS.maxTroopSpeedPct,
    Math.max(0, Math.round(heroTroopSpeedPct + troopSpeedFromUnitsPct))
  );

  return {
    tier: tierDef.tier,
    tierLabel: tierDef.label,
    stationedTroopsTotal: totalTroops,
    nextTierTroops: nextTierDef ? nextTierDef.minTroops : null,
    resourceProdPct,
    troopSpeedPct,
    heroResourceProdPct,
    heroTroopSpeedPct,
    troopResourceProdPct,
    troopSpeedFromUnitsPct,
    breakdown,
  };
}

export function computeVolcanoAllianceBuffs(
  volcano: Partial<WorldVolcanoStateDTO> | null | undefined,
  holderAlliance?: { allianceId: string; tag: string; name: string } | null
): VolcanoAllianceBuffsDTO {
  const hasPlayerHolder = Boolean(volcano && volcano.holderUid);
  const allianceId = holderAlliance?.allianceId ?? volcano?.holderAllianceId ?? null;
  const allianceTag = holderAlliance?.tag ?? volcano?.holderAllianceTag ?? null;
  const allianceName = holderAlliance?.name ?? volcano?.holderAllianceName ?? null;
  const expiresAt =
    volcano?.phase === 'battle'
      ? Number(volcano?.battleEndsAt || Date.now())
      : Number(volcano?.nextBattleStartAt || Date.now());

  if (!hasPlayerHolder || !volcano) {
    return {
      active: false,
      holderAllianceId: null,
      holderAllianceTag: null,
      holderAllianceName: null,
      holderTribeName: null,
      tier: 0,
      tierLabel: t('ev.buff.unoccupied'),
      stationedTroopsTotal: 0,
      nextTierTroops: 1,
      resourceProdPct: 0,
      troopSpeedPct: 0,
      heroResourceProdPct: 0,
      heroTroopSpeedPct: 0,
      troopResourceProdPct: 0,
      troopSpeedFromUnitsPct: 0,
      expiresAt,
      breakdown: [],
    };
  }

  const preview = previewVolcanoSquadBuffs(
    Array.isArray(volcano.garrisonHeroIds) ? volcano.garrisonHeroIds : [],
    Array.isArray(volcano.garrisonHeroNames) ? volcano.garrisonHeroNames : [],
    volcano.garrisonTroops || { slinger: 0, clubman: 0, dinorider: 0 }
  );

  return {
    active: preview.resourceProdPct > 0 || preview.troopSpeedPct > 0,
    holderAllianceId: allianceId,
    holderAllianceTag: allianceTag,
    holderAllianceName: allianceName,
    holderTribeName: volcano.holderTribeName || null,
    tier: preview.tier,
    tierLabel: preview.tierLabel,
    stationedTroopsTotal: preview.stationedTroopsTotal,
    nextTierTroops: preview.nextTierTroops,
    resourceProdPct: preview.resourceProdPct,
    troopSpeedPct: preview.troopSpeedPct,
    heroResourceProdPct: preview.heroResourceProdPct,
    heroTroopSpeedPct: preview.heroTroopSpeedPct,
    troopResourceProdPct: preview.troopResourceProdPct,
    troopSpeedFromUnitsPct: preview.troopSpeedFromUnitsPct,
    expiresAt,
    breakdown: preview.breakdown,
  };
}
