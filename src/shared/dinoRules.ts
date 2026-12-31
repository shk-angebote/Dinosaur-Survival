/**
 * Dino-Arten (Aufgabe 10, Etappe A): die echten Spielwerte (Stärke-Faktor, Gegen-Rolle, Beute) für Browser und Server.
 * Vorher nur im Browser (worldHuntAndCombat.js); gameConfig.ts hatte abweichende Kennungen und Zahlen.
 * Anzeigetexte stehen hier nur, damit der Browser dieselbe Liste benutzen kann. Die Tipps gegen jede Art stehen in i18nWorldAndCombat.ts.
 */
export interface DinoLootEntryRule { label: string; resKey?: 'meat' | 'wood' | 'stone' | 'fur'; itemKey?: string; chancePct: number; min: number; max: number }
export interface DinoSpeciesRule {
  id: string; name: string; tier: string; levelRange: [number, number]; accent: string; powerFactor: number;
  /** Feste Stärke je Stufe, beginnend bei der untersten. Was hier fehlt, rechnet die Formel in `getDinoCombatPower`. */
  powerByLevel?: number[];
  counterRole: 'Nahkampf' | 'Tank' | 'Fernkampf'; habitat: string; desc: string; strengths: string[];
  lootTable: DinoLootEntryRule[];
}

export const DINO_SPECIES: DinoSpeciesRule[] = [
  {
    id: 'compsognathus',
    name: 'Asche-Compsognathus',
    tier: 'Rudeljäger',
    levelRange: [1, 3],
    accent: '#4ade80',
    powerFactor: 0.85,
    // Beute für Einsteiger (Entscheidung des Auftraggebers, 27.12.2026): sicherer Sieg ab 8, 96 und 429 Dinoreitern
    powerByLevel: [300, 4000, 18000],
    counterRole: 'Nahkampf',
    habitat: 'Bernstein-Flussbett & Südwest-Aschefeld',
    desc: 'Flinke Kleinsaurier, die in Schwärmen durch die warmen Ascheebenen streifen und unachtsame Vorräte plündern.',
    strengths: ['Hohe Schwarm-Beweglichkeit', 'Weicht einzelnen Fernangriffen aus'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 30, max: 55 },
      { label: 'Fell', resKey: 'fur', chancePct: 85, min: 14, max: 28 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 55, min: 1, max: 1 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 35, min: 1, max: 2 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 15, min: 1, max: 1 }
    ]
  },
  {
    id: 'velociraptor',
    name: 'Glutklauen-Raptor',
    tier: 'Raubsaurier',
    levelRange: [3, 6],
    accent: '#fb923c',
    powerFactor: 0.98,
    powerByLevel: [90_000],
    counterRole: 'Tank',
    habitat: 'Raptor-Gelege & Lavagrat',
    desc: 'Intelligente Jäger mit sichelförmigen Krallen, die Beutetrupps gezielt einkreisen und flankieren.',
    strengths: ['Hoher kritischer Klauenschaden', '+15 % Schaden gegen ungeschützte Fernkämpfer'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 55, max: 95 },
      { label: 'Fell', resKey: 'fur', chancePct: 90, min: 28, max: 50 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 68, min: 1, max: 2 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 45, min: 1, max: 3 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 22, min: 1, max: 1 }
    ]
  },
  {
    id: 'dilophosaurus',
    name: 'Schwefel-Dilophosaurus',
    tier: 'Giftspucker',
    levelRange: [6, 9],
    accent: '#a3e635',
    powerFactor: 1.05,
    counterRole: 'Fernkampf',
    habitat: 'Schwefel-Quellen & Nordwest-Kliff',
    desc: 'Speit brennenden Schwefelschleim aus der Deckung heraus und blendet vorrückende Krieger.',
    strengths: ['Ätzender Distanz-Giftspuck', 'Schwächt feindliche Frontreihen'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 80, max: 135 },
      { label: 'Stein', resKey: 'stone', chancePct: 80, min: 45, max: 80 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 75, min: 1, max: 2 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 52, min: 2, max: 3 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 28, min: 1, max: 1 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 6, min: 1, max: 1 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 18, min: 1, max: 1 }
    ]
  },
  {
    id: 'stegosaurus',
    name: 'Basalt-Stegosaurus',
    tier: 'Gepanzert',
    levelRange: [9, 13],
    accent: '#38bdf8',
    powerFactor: 1.12,
    counterRole: 'Fernkampf',
    habitat: 'Süd-Knochenfeld & Mammut-Friedhof',
    desc: 'Seine vulkanharten Rückenplatten leiten Hitze ab, während sein Stachelschwanz ganze Formationen zerschmettert.',
    strengths: ['Dicke Rückenplatten-Rüstung', 'Wuchtiger Schwanz-Konter im Nahkampf'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 120, max: 190 },
      { label: 'Fell', resKey: 'fur', chancePct: 95, min: 70, max: 115 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 82, min: 2, max: 3 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 60, min: 2, max: 4 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 35, min: 1, max: 1 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 8, min: 1, max: 1 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 25, min: 1, max: 1 }
    ]
  },
  {
    id: 'triceratops',
    name: 'Obsidian-Triceratops',
    tier: 'Schwerer Koloss',
    levelRange: [12, 16],
    accent: '#f59e0b',
    powerFactor: 1.2,
    counterRole: 'Nahkampf',
    habitat: 'Ost-Hochland & Mammut-Friedhof',
    desc: 'Ein gewaltiger Dreihorn-Koloss mit massivem Nackenschild, der feindliche Linien im vollen Ansturm durchbricht.',
    strengths: ['Unaufhaltsamer Horn-Ansturm', 'Blockt frontale Fernangriffe ab'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 165, max: 260 },
      { label: 'Stein', resKey: 'stone', chancePct: 90, min: 100, max: 160 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 90, min: 2, max: 3 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 68, min: 3, max: 5 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 42, min: 1, max: 2 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 12, min: 1, max: 1 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 32, min: 1, max: 1 }
    ]
  },
  {
    id: 'ankylosaurus',
    name: 'Magma-Ankylosaurus',
    tier: 'Lebende Festung',
    levelRange: [15, 19],
    accent: '#c084fc',
    powerFactor: 1.28,
    counterRole: 'Fernkampf',
    habitat: 'Obsidian-Krater & Nordost-Basaltgrat',
    desc: 'Von geschmolzenem Basalt verkrustete Panzerplatten machen ihn nahezu unverwundbar gegen stumpfe Keulen.',
    strengths: ['Extreme Panzerung (+30 % Schadensminderung)', 'Schockwellen-Schwanzkeule'],
    lootTable: [
      { label: 'Stein', resKey: 'stone', chancePct: 100, min: 160, max: 260 },
      { label: 'Fleisch', resKey: 'meat', chancePct: 95, min: 180, max: 290 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 95, min: 2, max: 4 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 76, min: 3, max: 6 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 50, min: 1, max: 2 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 24, min: 1, max: 1 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 40, min: 1, max: 2 }
    ]
  },
  {
    id: 'spinosaurus',
    name: 'Lavastrom-Spinosaurus',
    tier: 'Apex-Räuber',
    levelRange: [18, 22],
    accent: '#f43f5e',
    powerFactor: 1.38,
    counterRole: 'Tank',
    habitat: 'Nord-Caldera-Fluss & Obsidian-Krater',
    desc: 'Sein glühendes Rückensegel strahlt gewaltige Hitze aus. Mit rasiermesserscharfem Kiefer zerreißt er selbst Dinoreiter.',
    strengths: ['Hitzewellen-Brüllen', 'Reißender Doppelangriff auf Front & Mitte'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 250, max: 390 },
      { label: 'Fell', resKey: 'fur', chancePct: 100, min: 160, max: 250 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 100, min: 3, max: 5 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 85, min: 4, max: 7 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 60, min: 1, max: 2 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 34, min: 1, max: 2 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 52, min: 1, max: 2 }
    ]
  },
  {
    id: 'tyrannosaurus',
    name: 'Caldera-Tyrannosaurus',
    tier: 'Alpha-Bestie',
    levelRange: [22, 25],
    accent: '#ef4444',
    powerFactor: 1.55,
    counterRole: 'Tank',
    habitat: 'Zentralcaldera-Rand (Endgame-Boss)',
    desc: 'Der unangefochtene Herrscher des Vulkantals. Nur voll ausgerüstete Helden aller drei Klassen mit einer starken Armee bezwingen ihn.',
    strengths: ['Zermalmender Kieferbiss', 'Vulkan-Wut (+25 % Angriff)', 'Angst-Brüllen'],
    lootTable: [
      { label: 'Fleisch', resKey: 'meat', chancePct: 100, min: 360, max: 540 },
      { label: 'Urzeit-Knochen', itemKey: 'bones', chancePct: 100, min: 4, max: 6 },
      { label: 'PvE-Malerei', itemKey: 'pvePaint', chancePct: 100, min: 6, max: 10 },
      { label: 'Ausrüstungskiste', itemKey: 'gearChest', chancePct: 75, min: 2, max: 3 },
      { label: 'Goldener Knochen', itemKey: 'goldenBones', chancePct: 55, min: 1, max: 2 },
      { label: 'PvP-Malerei', itemKey: 'pvpPaint', chancePct: 45, min: 3, max: 5 },
      { label: 'Schamanen-Totem', itemKey: 'shamanTotem', chancePct: 72, min: 2, max: 3 }
    ]
  }
];

/** Schwierigkeit der Jagd, passend zu den großen Märschen (marchSize.ts). Über `LEVEL_EXPONENT` werden hohe Stufen zusätzlich stärker. */
export const DINO_STRENGTH_MULTIPLIER = 13.6;
const LEVEL_EXPONENT = 0.8;

/** Stärke eines Dinos der Art auf der Stufe. */
export function getDinoCombatPower(species: Pick<DinoSpeciesRule, 'powerFactor' | 'levelRange' | 'powerByLevel'> | null | undefined, level: number): number {
  if (!species) return 500;
  return species.powerByLevel?.[level - species.levelRange[0]]
    ?? Math.round((480 + level * 310 + Math.pow(level, 2.15) * 85) * (species.powerFactor * 1.5) * DINO_STRENGTH_MULTIPLIER * Math.pow(level, LEVEL_EXPONENT));
}

/** Rohstoffbeute wächst mit der Stufe, weil auch die Trupps und ihre Heilkosten wachsen. Der Anfänger-Dino bleibt, wie er war. Gegenstände wachsen nicht mit. */
export function dinoResourceFactor(species: Pick<DinoSpeciesRule, 'id' | 'levelRange'>, level: number): number {
  return (1 + (level - species.levelRange[0]) * 0.14) * (species.id === 'compsognathus' ? 1 : 4 * level);
}

/** Spanne eines Beute-Eintrags von der niedrigsten bis zur höchsten Stufe der Art, für die Anzeige. */
export function dinoLootSpan(species: Pick<DinoSpeciesRule, 'id' | 'levelRange'>, entry: DinoLootEntryRule): [number, number] {
  const [from, to] = species.levelRange;
  return entry.resKey ? [Math.round(entry.min * dinoResourceFactor(species, from)), Math.round(entry.max * dinoResourceFactor(species, to))] : [entry.min, entry.max];
}
