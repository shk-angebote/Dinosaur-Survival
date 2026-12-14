/**
 * Namen und Wirkungen der Forschungsbäume. Reihenfolge je Liste: de, en, tr, fr, pl, nl, ko, zh.
 * {p} = Prozent je Stufe.
 */
import type { LanguageCode } from './i18n.ts';
import { RESEARCH_GREAT, RESEARCH_LEVELS, RESEARCH_LINES } from './researchTree.ts';

const ORDER: LanguageCode[] = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];

const NAMES: Record<string, string[]> = {
  eco_meat: ['Fleischwirtschaft', 'Meat husbandry', 'Et ekonomisi', 'Économie de la viande', 'Gospodarka mięsna', 'Vleeshuishouding', '육류 관리', '肉类经营'],
  eco_wood: ['Waldwirtschaft', 'Forestry', 'Ormancılık', 'Sylviculture', 'Leśnictwo', 'Bosbouw', '임업', '林业'],
  eco_stone: ['Steinwerk', 'Stonework', 'Taş işçiliği', 'Taille de pierre', 'Kamieniarstwo', 'Steenbewerking', '석공술', '石工'],
  eco_fur: ['Fellverarbeitung', 'Hide working', 'Post işleme', 'Travail des peaux', 'Obróbka skór', 'Huidenbewerking', '가죽 가공', '毛皮加工'],
  eco_gather: ['Sammeltechnik', 'Gathering craft', 'Toplama tekniği', 'Art de la récolte', 'Sztuka zbieractwa', 'Verzameltechniek', '채집 기술', '采集技术'],
  eco_carry: ['Tragegestelle', 'Carrying frames', 'Taşıma iskeleleri', 'Claies de portage', 'Nosidła', 'Draagrekken', '운반 지게', '背负架'],
  eco_study: ['Forscherwissen', 'Lore of study', 'Araştırma bilgisi', 'Savoir des anciens', 'Wiedza badaczy', 'Onderzoekskennis', '연구 지식', '钻研之学'],
  eco_harvest: ['Reiche Ernte', 'Rich harvest', 'Bereketli hasat', 'Riche moisson', 'Obfite żniwa', 'Rijke oogst', '풍성한 수확', '丰收'],
  eco_caravan: ['Große Karawanen', 'Great caravans', 'Büyük kervanlar', 'Grandes caravanes', 'Wielkie karawany', 'Grote karavanen', '대상단', '大商队'],
};

const EFFECTS: Record<string, string[]> = {
  eco_meat: ['+{p} % Fleisch aus der Jagdhütte', '+{p}% meat from the hunter lodge', 'Avcı kulübesinden +%{p} et', '+{p} % de viande du pavillon de chasse', '+{p}% mięsa z chaty łowców', '+{p}% vlees uit de jagershut', '사냥꾼 오두막 고기 +{p}%', '猎人小屋肉类+{p}%'],
  eco_wood: ['+{p} % Holz aus dem Holzfäller-Camp', '+{p}% wood from the lumber camp', 'Oduncu kampından +%{p} odun', '+{p} % de bois du camp de bûcherons', '+{p}% drewna z obozu drwali', '+{p}% hout uit het houthakkerskamp', '벌목장 나무 +{p}%', '伐木营木材+{p}%'],
  eco_stone: ['+{p} % Stein aus dem Steinbruch', '+{p}% stone from the quarry', 'Taş ocağından +%{p} taş', '+{p} % de pierre de la carrière', '+{p}% kamienia z kamieniołomu', '+{p}% steen uit de steengroeve', '채석장 돌 +{p}%', '采石场石头+{p}%'],
  eco_fur: ['+{p} % Fell aus der Jagdhütte', '+{p}% hide from the hunter lodge', 'Avcı kulübesinden +%{p} post', '+{p} % de fourrure du pavillon de chasse', '+{p}% skór z chaty łowców', '+{p}% vacht uit de jagershut', '사냥꾼 오두막 가죽 +{p}%', '猎人小屋毛皮+{p}%'],
  eco_gather: ['+{p} % Sammeltempo auf der Weltkarte', '+{p}% gathering speed on the world map', 'Dünya haritasında +%{p} toplama hızı', '+{p} % de vitesse de récolte sur la carte', '+{p}% tempa zbierania na mapie świata', '+{p}% verzamelsnelheid op de wereldkaart', '월드맵 채집 속도 +{p}%', '世界地图采集速度+{p}%'],
  eco_carry: ['+{p} % Tragkraft beim Sammeln', '+{p}% carry capacity when gathering', 'Toplarken +%{p} taşıma kapasitesi', '+{p} % de capacité de transport en récolte', '+{p}% udźwigu przy zbieraniu', '+{p}% draagkracht bij verzamelen', '채집 적재량 +{p}%', '采集负重+{p}%'],
  eco_study: ['+{p} % Forschungstempo', '+{p}% research speed', '+%{p} araştırma hızı', '+{p} % de vitesse de recherche', '+{p}% tempa badań', '+{p}% onderzoekssnelheid', '연구 속도 +{p}%', '研究速度+{p}%'],
  eco_harvest: ['+20 % Fleisch, Holz, Stein und Fell', '+20% meat, wood, stone and hide', '+%20 et, odun, taş ve post', '+20 % de viande, bois, pierre et fourrure', '+20% mięsa, drewna, kamienia i skór', '+20% vlees, hout, steen en vacht', '고기·나무·돌·가죽 +20%', '肉、木材、石头、毛皮+20%'],
  eco_caravan: ['+25 % Sammeltempo und Tragkraft', '+25% gathering speed and carry capacity', '+%25 toplama hızı ve taşıma kapasitesi', '+25 % de vitesse de récolte et de transport', '+25% tempa zbierania i udźwigu', '+25% verzamelsnelheid en draagkracht', '채집 속도·적재량 +25%', '采集速度与负重+25%'],
};

export const RESEARCH_TREE_IDS: string[] = [
  ...RESEARCH_LINES.flatMap((l) => Array.from({ length: RESEARCH_LEVELS }, (_, i) => `${l.key}_${i + 1}`)),
  ...RESEARCH_GREAT.map((g) => g.key),
];

/** Name und Wirkung einer Baum-Forschung; null für die alten Forschungen (deren Texte stehen woanders). */
export function researchText(id: string, lang: LanguageCode): { name: string; effect: string; detail: string } | null {
  const line = RESEARCH_LINES.find((l) => id.startsWith(`${l.key}_`));
  const key = line?.key ?? id;
  if (!NAMES[key]) return null;
  const col = Math.max(0, ORDER.indexOf(lang));
  const effect = EFFECTS[key][col].replace('{p}', String(Math.round((line?.perLevel ?? 0) * 100)));
  const name = line ? `${NAMES[key][col]} ${id.slice(key.length + 1)}/${RESEARCH_LEVELS}` : NAMES[key][col];
  // Keine eigene Beschreibung: das Detailfenster zeigt die Wirkung schon an
  return { name, effect, detail: '' };
}
