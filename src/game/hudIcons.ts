/**
 * Selbst gezeichnete Steinzeit-Symbole für den Hauptbildschirm (Menü-Grafik 3, 14.12.2026).
 * Jedes Symbol ist der Inhalt eines SVG mit viewBox 0 0 24 24.
 */
const O = 'stroke="#2a1608" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"';

export const HUD_ICONS = {
  // Keule vom Grill
  meat: `<path d="M13 3c5 0 8.5 3.5 8 8s-5 6.5-9 5l-3 2-3-3 2-3c-1.500-4 .500-9 5-9Z" fill="#d9573a" ${O}/><path d="M13 6c2.500-.500 5 1 5.500 3.500" fill="none" stroke="#ffb39a" stroke-width="1.6" stroke-linecap="round"/><path d="M8 16.500 5.500 19a2 2 0 1 1-2.500-.500A2 2 0 1 1 5 16l2-2.500Z" fill="#f4e6c8" ${O}/>`,
  // Holzstamm
  wood: `<path d="M3 13 15 4.500l5.500 6.500L8.500 20Z" fill="#9a5a2c" ${O}/><ellipse cx="6" cy="16.500" rx="3.600" ry="4.400" transform="rotate(-38 6 16.500)" fill="#e8b878" ${O}/><ellipse cx="6" cy="16.500" rx="1.400" ry="1.900" transform="rotate(-38 6 16.500)" fill="#9a5a2c"/><path d="m10 11 7-5M12 15l6-4.500" fill="none" stroke="#6b3a18" stroke-width="1.2" stroke-linecap="round"/>`,
  // Basaltbrocken
  stone: `<polygon points="2,17 5,9 11,4 18,6 22,13 19,19 8,21" fill="#9b948c" ${O}/><polygon points="5,9 11,4 18,6 13,11" fill="#c9c2b8"/><polygon points="13,11 22,13 19,19 12,18" fill="#6f6861"/>`,
  // Aufgespanntes Fell
  pelt: `<path d="M5 3l4 2h6l4-2 2 4-3 3 1 4 3 4-4 3-3-2h-6l-3 2-4-3 3-4 1-4-3-3Z" fill="#c98d52" ${O}/><path d="M9 9h6l-1 7h-4Z" fill="#e9bd85"/>`,
  // Saphir
  sapphire: `<polygon points="6,4 18,4 22,9.500 12,21 2,9.500" fill="#2f9fe0" ${O}/><polygon points="6,4 18,4 15.500,9.500 8.500,9.500" fill="#a5e4ff"/><polygon points="8.500,9.500 15.500,9.500 12,21" fill="#63c3f5"/>`,
  // Stammesmitglied
  villager: `<circle cx="12" cy="7.500" r="4.500" fill="#f0c08a" ${O}/><path d="M7.500 6c0-4 9-4 9 0-2-1.500-7-1.500-9 0Z" fill="#5a3418"/><path d="M4 21c0-5 3.500-8 8-8s8 3 8 8Z" fill="#c9752f" ${O}/><path d="m8.500 14 6 7" fill="none" stroke="#7a4318" stroke-width="1.8"/>`,
  // Gekreuzte Steinbeile
  power: `<path d="m5 21 11-12M19 21 8 9" fill="none" stroke="#a86a34" stroke-width="2.6" stroke-linecap="round"/><path d="M13 5c2-3 6-3 8-1 1.500 2 1 6-2 8l-3-3Z" fill="#d5cfc4" ${O}/><path d="M11 5C9 2 5 2 3 4c-1.500 2-1 6 2 8l3-3Z" fill="#d5cfc4" ${O}/>`,
  // Häuptlingskrone
  vip: `<path d="M3 8l5 4 4-8 4 8 5-4-2 11H5Z" fill="#f4bd2b" ${O}/><rect x="5" y="17" width="14" height="3.500" rx="1" fill="#c88a14" ${O}/><circle cx="12" cy="13.500" r="1.800" fill="#d9573a"/>`,
  // Fellkarte mit Ziel
  map: `<polygon points="2,6 9,3 15,6 22,3 22,18 15,21 9,18 2,21" fill="#e3c48a" ${O}/><polygon points="9,3 15,6 15,21 9,18" fill="#cda766"/><path d="M5 16c3-6 8 2 11-5" fill="none" stroke="#8a4b1d" stroke-width="1.4" stroke-dasharray="2 2"/><path d="m16 8 4 4m0-4-4 4" fill="none" stroke="#c0392b" stroke-width="2" stroke-linecap="round"/>`,
  // Zelt am Feuer
  village: `<polygon points="3,20 11,5 19,20" fill="#c98d52" ${O}/><polygon points="8,20 11,12 14,20" fill="#4a2a14"/><path d="m9 6-2-3.500M13 6l2-3.500" fill="none" stroke="#a86a34" stroke-width="1.6" stroke-linecap="round"/><path d="M20 13c2 2.500 2.500 4 2.500 5a2.500 2.500 0 0 1-5 0c0-1 .500-2.500 2.500-5Z" fill="#fb8a2e" ${O}/>`,
  // Saurierschädel-Helm
  heroes: `<path d="M5 12C5 6 9 3 12 3s7 3 7 9l-2 8-3 2h-4l-3-2Z" fill="#eadfc4" ${O}/><path d="M5.500 9C2 8 2 5 3 3c1 2.500 3 3 5 3M18.500 9C22 8 22 5 21 3c-1 2.500-3 3-5 3" fill="#c9752f" ${O}/><ellipse cx="9" cy="12" rx="1.900" ry="2.300" fill="#3a2210"/><ellipse cx="15" cy="12" rx="1.900" ry="2.300" fill="#3a2210"/><path d="M9.500 18v3M12 18.500v3M14.500 18v3" fill="none" stroke="#8a7a5a" stroke-width="1.2"/>`,
  // Lederbeutel
  bag: `<path d="M8 8c-4 3-5 6-5 9 0 3 3 4.500 9 4.500s9-1.500 9-4.500c0-3-1-6-5-9Z" fill="#a9682f" ${O}/><path d="M8 8 6.500 3.500 10 5l2-2.500L14 5l3.500-1.500L16 8Z" fill="#c88a4a" ${O}/><path d="M8 8.500h8" fill="none" stroke="#f4d9a8" stroke-width="2"/><circle cx="12" cy="15" r="2.800" fill="#e8b878" ${O}/>`,
  // Vulkan
  wild: `<polygon points="2,21 8.500,9 15.500,9 22,21" fill="#6b554a" ${O}/><path d="M8.500 9h7l-1.500 4-1.500-2-1.500 5-1-4Z" fill="#fb7a24"/><circle cx="10" cy="5.500" r="2.500" fill="#b9b0a8"/><circle cx="14" cy="3.800" r="2" fill="#d8d1ca"/>`,
  // Herrscherpunkt: Bernsteinmünze mit Reißzahn
  ruler: `<circle cx="12" cy="12" r="9.500" fill="#e09a2a" ${O}/><circle cx="12" cy="12" r="6.800" fill="#b86a16" ${O}/><path d="M9 7.500c3-1 5.500-.500 6 1 .500 3-1.500 6-4.500 8.500.800-3.500.300-6.500-1.500-9.500Z" fill="#fff0cf" ${O}/>`,
  // Obsidiansplitter mit Glutader
  obsidian: `<polygon points="11,2 18,8 16,20 8,22 5,12" fill="#2c2436" ${O}/><polygon points="11,2 12,11 5,12" fill="#54466a" ${O}/><path d="m12 11-1 5 2 4" fill="none" stroke="#ff7a2a" stroke-width="1.800"/>`,
  // Marktstand mit Ledermarkise
  shop: `<path d="M4 11h16v10H4Z" fill="#8a4f28" ${O}/><path d="M9 21v-6h6v6" fill="#3a1d10" ${O}/><path d="M2 10 4.500 3h15L22 10c0 1.800-3.200 1.800-3.400 0 0 1.800-3.300 1.800-3.300 0 0 1.800-3.300 1.800-3.300 0 0 1.800-3.300 1.800-3.300 0 0 1.800-3.300 1.800-3.300 0C5.200 11.800 2 11.800 2 10Z" fill="#e8842c" ${O}/><path d="M8.700 10 9.700 3M15.300 10l-1-7" fill="none" stroke="#ffe0ad" stroke-width="1.800"/>`,
  // Stammesbanner
  alliance: `<path d="M5 22V3" fill="none" stroke="#a86a34" stroke-width="2.4" stroke-linecap="round"/><path d="M6 4h14l-3 5 3 6H6Z" fill="#c0392b" ${O}/><path d="M12 6.500c2 2 3 3.500 3 4.500a3 3 0 0 1-6 0c0-1 1-2.500 3-4.500Z" fill="#f7c95a"/>`,
  // Steintafel mit Stern
  events: `<path d="M4 8c0-6 16-6 16 0v13H4Z" fill="#a8a198" ${O}/><path d="M6.500 8.500c0-4 11-4 11 0V19h-11Z" fill="#c9c2b8"/><path d="m12 7.500 1.700 3.600 3.800.500-2.800 2.700.700 3.900-3.400-1.900-3.400 1.900.700-3.900-2.800-2.700 3.800-.500Z" fill="#f4a62b" ${O}/>`,
  // Verschnürtes Gabenbündel
  offers: `<rect x="3" y="9" width="18" height="12" rx="3" fill="#c9752f" ${O}/><path d="M12 9v12M3 15h18" fill="none" stroke="#f7d9a0" stroke-width="2.2"/><path d="M12 9C9 9 5.500 7 7 4.500S11 5 12 9c1-4 3.500-7 5-4.500S15 9 12 9Z" fill="#d9573a" ${O}/>`,
  // Trinkhorn-Pokal
  ranking: `<path d="M6 3h12v6a6 6 0 0 1-12 0Z" fill="#f4bd2b" ${O}/><path d="M6 5H3c0 4 1.500 5.500 4 6M18 5h3c0 4-1.500 5.500-4 6" fill="none" stroke="#c88a14" stroke-width="1.8" stroke-linecap="round"/><path d="M10 15h4v4h3v2.500H7V19h3Z" fill="#c88a14" ${O}/><path d="M9 5v4" fill="none" stroke="#fff0b8" stroke-width="1.8" stroke-linecap="round"/>`,
  // Gerollte Botschaft
  mail: `<rect x="3" y="6" width="18" height="13" rx="2" fill="#e3c48a" ${O}/><path d="m3.500 7 8.500 7 8.500-7" fill="#cda766" ${O}/><circle cx="12" cy="14.500" r="2.800" fill="#c0392b" ${O}/>`,
  // Lagerfeuer
  fire: `<path d="M12 2c3 4 6 6.500 6 10.500a6 6 0 0 1-12 0C6 10 8 8 9 6c.500 2 1.500 2.500 2 3 1-2 1.500-4.500 1-7Z" fill="#fb7a24" ${O}/><path d="M12 11c1.500 2 3 3 3 4.500a3 3 0 0 1-6 0c0-1.500 1.500-2.500 3-4.500Z" fill="#ffd35a"/><path d="m4 22 16-3M4 19l16 3" fill="none" stroke="#a86a34" stroke-width="2.2" stroke-linecap="round"/>`,
  // Dino-Höhle mit Augen im Dunkeln
  cave: `<path d="M1.500 21.500 4 11l4-6 5-2.500 5 3.500 3 6 1.500 9.500Z" fill="#9b948c" ${O}/><path d="m4 11 4-6 5-2.500-3 5.500Z" fill="#c9c2b8"/><path d="M6 21.500c0-7 2.500-11 6-11s6 4 6 11Z" fill="#2a1608"/><circle cx="9.900" cy="16" r="1.300" fill="#ffd35a"/><circle cx="14.100" cy="16" r="1.300" fill="#ffd35a"/>`,
  // Pfotenabdruck: Begleiter aus dem Stall
  paw: `<path d="M12 11.500c3.500 0 6 3 6 6 0 2.500-2 3.500-6 3.500s-6-1-6-3.500c0-3 2.500-6 6-6Z" fill="#c98d52" ${O}/><ellipse cx="4.500" cy="10.500" rx="2" ry="2.800" fill="#c98d52" ${O}/><ellipse cx="9" cy="6" rx="2.100" ry="3" fill="#c98d52" ${O}/><ellipse cx="15" cy="6" rx="2.100" ry="3" fill="#c98d52" ${O}/><ellipse cx="19.500" cy="10.500" rx="2" ry="2.800" fill="#c98d52" ${O}/>`,
  // Gebäudeleiste: Info, Ausbau, Heilung, Forschung, Schutz
  details: `<circle cx="12" cy="12" r="10" fill="#2f9fe0" ${O}/><circle cx="12" cy="7" r="1.700" fill="#eafaff"/><path d="M12 11v7" fill="none" stroke="#eafaff" stroke-width="2.800" stroke-linecap="round"/>`,
  upgrade: `<polygon points="12,2 22,12 16,12 16,21 8,21 8,12 2,12" fill="#3fbf5f" ${O}/><path d="m7 10 5-5 5 5" fill="none" stroke="#c9ffd6" stroke-width="1.600" stroke-linecap="round"/>`,
  heal: `<path d="M8.500 3h7v5.500H21v7h-5.500V21h-7v-5.500H3v-7h5.500Z" fill="#d9573a" ${O}/><path d="M11 6v5H6" fill="none" stroke="#ffb39a" stroke-width="1.600" stroke-linecap="round"/>`,
  research: `<path d="M9 3h6M10 3v6l-5 9a2.500 2.500 0 0 0 2 3.500h10a2.500 2.500 0 0 0 2-3.500l-5-9V3" fill="#d8d1ca" ${O}/><path d="M8 14h8l2.500 4.500a1 1 0 0 1-1 1.500h-11a1 1 0 0 1-1-1.500Z" fill="#8b5cf6"/><circle cx="11" cy="17" r="1.200" fill="#e9ddff"/>`,
  shield: `<path d="M12 2 4 5v6c0 5.500 3.400 9.600 8 11 4.600-1.400 8-5.500 8-11V5Z" fill="#a86a34" ${O}/><path d="M12 5v14M7 10h10" fill="none" stroke="#f4d9a8" stroke-width="2" stroke-linecap="round"/>`,
};

export type HudIconName = keyof typeof HUD_ICONS;

/** Fertiges SVG für Stellen, die HTML als Text bauen. */
export function gameIcon(name: HudIconName, className = ''): string {
  return `<svg class="${className ? className + ' ' : ''}gi" viewBox="0 0 24 24" aria-hidden="true">${HUD_ICONS[name]}</svg>`;
}
