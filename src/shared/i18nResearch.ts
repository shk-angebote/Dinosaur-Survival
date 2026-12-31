/**
 * Namen und Wirkungen der Forschungsbäume. Reihenfolge je Liste: de, en, tr, fr, pl, nl, ko, zh.
 * {p} = Prozent je Stufe.
 */
import type { LanguageCode } from './i18n.ts';
import { RESEARCH_GREAT, RESEARCH_LEVELS, RESEARCH_LINES } from './researchTree.ts';

const ORDER: LanguageCode[] = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];

const NAMES: Record<string, string[]> = {
  set_build: ['Baumeister', 'Master builders', 'Usta yapıcılar', 'Maîtres bâtisseurs', 'Budowniczowie', 'Bouwmeesters', '건축 장인', '营造大师'],
  set_totem: ['Totemkunde', 'Totem lore', 'Totem bilgisi', 'Savoir des totems', 'Wiedza o totemach', 'Totemkunde', '토템 지식', '图腾学'],
  war_tracker: ['Spurenleser', 'Trackers', 'İz sürücüler', 'Pisteurs', 'Tropiciele', 'Spoorzoekers', '추적자', '追踪者'],
  eco_scouts: ['Kundschafter', 'Pathfinders', 'Kâşifler', 'Éclaireurs', 'Zwiadowcy', 'Verkenners', '정찰대', '斥候'],
  eco_meat: ['Fleischwirtschaft', 'Meat husbandry', 'Et ekonomisi', 'Économie de la viande', 'Gospodarka mięsna', 'Vleeshuishouding', '육류 관리', '肉类经营'],
  eco_wood: ['Waldwirtschaft', 'Forestry', 'Ormancılık', 'Sylviculture', 'Leśnictwo', 'Bosbouw', '임업', '林业'],
  eco_stone: ['Steinwerk', 'Stonework', 'Taş işçiliği', 'Taille de pierre', 'Kamieniarstwo', 'Steenbewerking', '석공술', '石工'],
  eco_fur: ['Fellverarbeitung', 'Hide working', 'Post işleme', 'Travail des peaux', 'Obróbka skór', 'Huidenbewerking', '가죽 가공', '毛皮加工'],
  eco_gather: ['Sammeltechnik', 'Gathering craft', 'Toplama tekniği', 'Art de la récolte', 'Sztuka zbieractwa', 'Verzameltechniek', '채집 기술', '采集技术'],
  eco_carry: ['Tragegestelle', 'Carrying frames', 'Taşıma iskeleleri', 'Claies de portage', 'Nosidła', 'Draagrekken', '운반 지게', '背负架'],
  eco_study: ['Forscherwissen', 'Lore of study', 'Araştırma bilgisi', 'Savoir des anciens', 'Wiedza badaczy', 'Onderzoekskennis', '연구 지식', '钻研之学'],
  eco_harvest: ['Reiche Ernte', 'Rich harvest', 'Bereketli hasat', 'Riche moisson', 'Obfite żniwa', 'Rijke oogst', '풍성한 수확', '丰收'],
  eco_caravan: ['Große Karawanen', 'Great caravans', 'Büyük kervanlar', 'Grandes caravanes', 'Wielkie karawany', 'Grote karavanen', '대상단', '大商队'],
  set_train_speed: ['Drill', 'Drill', 'Talim', 'Exercice', 'Musztra', 'Exercitie', '훈련법', '操练'],
  set_train_cost: ['Sparsame Ausrüstung', 'Thrifty outfitting', 'Tutumlu donanım', 'Équipement économe', 'Oszczędny rynsztunek', 'Zuinige uitrusting', '절약 무장', '节俭装备'],
  set_batch: ['Musterung', 'Muster', 'Asker toplama', 'Levée', 'Pobór', 'Monstering', '징집', '征募'],
  set_heal_speed: ['Kräuterkunde', 'Herb lore', 'Ot bilgisi', 'Herboristerie', 'Zielarstwo', 'Kruidenkunde', '약초학', '草药学'],
  set_beds: ['Krankenlager', 'Sickbeds', 'Hasta yatakları', 'Lits de soins', 'Łoża chorych', 'Ziekenbedden', '병상', '病床'],
  set_march: ['Heerführung', 'Command', 'Komuta', 'Commandement', 'Dowodzenie', 'Legerleiding', '통솔', '统帅'],
  set_rally: ['Stammesruf', 'Tribal call', 'Kabile çağrısı', 'Appel des tribus', 'Zew plemion', 'Stamroep', '부족의 부름', '部落号召'],
  set_warband: ['Kriegszug', 'Warband', 'Savaş kolu', 'Troupe de guerre', 'Drużyna wojenna', 'Krijgsbende', '전투 원정대', '远征战团'],
  set_drums: ['Kriegstrommeln', 'War drums', 'Savaş davulları', 'Tambours de guerre', 'Bębny wojenne', 'Oorlogstrommels', '전쟁의 북', '战鼓'],
  set_host: ['Große Heerschar', 'Great host', 'Büyük ordu', 'Grande armée', 'Wielka armia', 'Grote legerschare', '대군', '大军'],
  set_springs: ['Heilquellen', 'Healing springs', 'Şifalı kaynaklar', 'Sources guérisseuses', 'Lecznicze źródła', 'Helende bronnen', '치유의 샘', '疗愈之泉'],
  war_slinger: ['Schleuderkunst', 'Slingcraft', 'Sapan ustalığı', 'Art de la fronde', 'Sztuka procy', 'Slingerkunst', '투석술', '投石术'],
  war_clubman: ['Keulenkampf', 'Club fighting', 'Gürz dövüşü', 'Combat à la massue', 'Walka maczugą', 'Knotsgevecht', '곤봉술', '棍棒格斗'],
  war_rider: ['Reiterschule', 'Riding school', 'Binicilik okulu', 'École de monte', 'Szkoła jeźdźców', 'Rijschool', '기수 훈련', '骑术'],
  war_heroes: ['Heldenmut', 'Heroism', 'Kahramanlık', 'Héroïsme', 'Bohaterstwo', 'Heldenmoed', '영웅의 용기', '英勇'],
  war_losses: ['Schildwall', 'Shield wall', 'Kalkan duvarı', 'Mur de boucliers', 'Ściana tarcz', 'Schildmuur', '방패벽', '盾墙'],
  war_march: ['Eilmarsch', 'Forced march', 'Cebri yürüyüş', 'Marche forcée', 'Marsz forsowny', 'Geforceerde mars', '강행군', '急行军'],
  war_alpha: ['Alphatöter', 'Alpha slayer', 'Alfa avcısı', 'Tueur d’alpha', 'Pogromca alf', 'Alfadoder', '알파 사냥꾼', '首领杀手'],
  war_veterans: ['Veteranen', 'Veterans', 'Kıdemliler', 'Vétérans', 'Weterani', 'Veteranen', '노련병', '老兵'],
};

const EFFECTS: Record<string, string[]> = {
  set_build: ['+{p} % Bautempo', '+{p}% building speed', '+%{p} inşaat hızı', '+{p} % de vitesse de construction', '+{p}% tempa budowy', '+{p}% bouwsnelheid', '건설 속도 +{p}%', '建造速度+{p}%'],
  set_totem: ['+{p} % Wiederbelebte je Schamanen-Totem', '+{p}% revived per shaman totem', 'Şaman totemi başına +%{p} diriltme', '+{p} % de ressuscités par totem', '+{p}% wskrzeszonych na totem', '+{p}% herrezenen per totem', '토템당 부활 인원 +{p}%', '每个图腾复活人数+{p}%'],
  war_tracker: ['+{p} % Rohstoffe aus der Dinojagd', '+{p}% resources from dino hunts', 'Dino avından +%{p} kaynak', '+{p} % de ressources de la chasse aux dinos', '+{p}% surowców z polowań na dinozaury', '+{p}% grondstoffen uit dinojachten', '공룡 사냥 자원 +{p}%', '猎龙资源+{p}%'],
  eco_scouts: ['+{p} % Rohstoffe aus Expeditionen', '+{p}% resources from expeditions', 'Seferlerden +%{p} kaynak', '+{p} % de ressources des expéditions', '+{p}% surowców z wypraw', '+{p}% grondstoffen uit expedities', '원정 자원 +{p}%', '远征资源+{p}%'],
  eco_meat: ['+{p} % Fleisch aus der Jagdhütte', '+{p}% meat from the hunter lodge', 'Avcı kulübesinden +%{p} et', '+{p} % de viande du pavillon de chasse', '+{p}% mięsa z chaty łowców', '+{p}% vlees uit de jagershut', '사냥꾼 오두막 고기 +{p}%', '猎人小屋肉类+{p}%'],
  eco_wood: ['+{p} % Holz aus dem Holzfäller-Camp', '+{p}% wood from the lumber camp', 'Oduncu kampından +%{p} odun', '+{p} % de bois du camp de bûcherons', '+{p}% drewna z obozu drwali', '+{p}% hout uit het houthakkerskamp', '벌목장 나무 +{p}%', '伐木营木材+{p}%'],
  eco_stone: ['+{p} % Stein aus dem Steinbruch', '+{p}% stone from the quarry', 'Taş ocağından +%{p} taş', '+{p} % de pierre de la carrière', '+{p}% kamienia z kamieniołomu', '+{p}% steen uit de steengroeve', '채석장 돌 +{p}%', '采石场石头+{p}%'],
  eco_fur: ['+{p} % Fell aus der Jagdhütte', '+{p}% hide from the hunter lodge', 'Avcı kulübesinden +%{p} post', '+{p} % de fourrure du pavillon de chasse', '+{p}% skór z chaty łowców', '+{p}% vacht uit de jagershut', '사냥꾼 오두막 가죽 +{p}%', '猎人小屋毛皮+{p}%'],
  eco_gather: ['+{p} % Sammeltempo auf der Weltkarte', '+{p}% gathering speed on the world map', 'Dünya haritasında +%{p} toplama hızı', '+{p} % de vitesse de récolte sur la carte', '+{p}% tempa zbierania na mapie świata', '+{p}% verzamelsnelheid op de wereldkaart', '월드맵 채집 속도 +{p}%', '世界地图采集速度+{p}%'],
  eco_carry: ['+{p} % Tragkraft beim Sammeln', '+{p}% carry capacity when gathering', 'Toplarken +%{p} taşıma kapasitesi', '+{p} % de capacité de transport en récolte', '+{p}% udźwigu przy zbieraniu', '+{p}% draagkracht bij verzamelen', '채집 적재량 +{p}%', '采集负重+{p}%'],
  eco_study: ['+{p} % Forschungstempo', '+{p}% research speed', '+%{p} araştırma hızı', '+{p} % de vitesse de recherche', '+{p}% tempa badań', '+{p}% onderzoekssnelheid', '연구 속도 +{p}%', '研究速度+{p}%'],
  eco_harvest: ['+20 % Fleisch, Holz, Stein und Fell', '+20% meat, wood, stone and hide', '+%20 et, odun, taş ve post', '+20 % de viande, bois, pierre et fourrure', '+20% mięsa, drewna, kamienia i skór', '+20% vlees, hout, steen en vacht', '고기·나무·돌·가죽 +20%', '肉、木材、石头、毛皮+20%'],
  eco_caravan: ['+25 % Sammeltempo und Tragkraft', '+25% gathering speed and carry capacity', '+%25 toplama hızı ve taşıma kapasitesi', '+25 % de vitesse de récolte et de transport', '+25% tempa zbierania i udźwigu', '+25% verzamelsnelheid en draagkracht', '채집 속도·적재량 +25%', '采集速度与负重+25%'],
  set_train_speed: ['+{p} % Ausbildungstempo', '+{p}% training speed', '+%{p} eğitim hızı', '+{p} % de vitesse d’entraînement', '+{p}% tempa szkolenia', '+{p}% trainingssnelheid', '훈련 속도 +{p}%', '训练速度+{p}%'],
  set_train_cost: ['-{p} % Kosten beim Ausbilden', '-{p}% training cost', 'Eğitim maliyeti -%{p}', '-{p} % de coût d’entraînement', '-{p}% kosztu szkolenia', '-{p}% trainingskosten', '훈련 비용 -{p}%', '训练费用-{p}%'],
  set_batch: ['+{p} % Truppen je Ausbildung', '+{p}% troops per training batch', 'Eğitim başına +%{p} asker', '+{p} % de troupes par entraînement', '+{p}% wojska na szkolenie', '+{p}% troepen per training', '1회 훈련 병력 +{p}%', '每次训练兵力+{p}%'],
  set_heal_speed: ['+{p} % Heiltempo im Krankenzelt', '+{p}% healing speed', '+%{p} iyileştirme hızı', '+{p} % de vitesse de soin', '+{p}% tempa leczenia', '+{p}% geneessnelheid', '치료 속도 +{p}%', '治疗速度+{p}%'],
  set_beds: ['+{p} % Betten im Krankenzelt', '+{p}% infirmary beds', 'Revirde +%{p} yatak', '+{p} % de lits à l’infirmerie', '+{p}% łóżek w lazarecie', '+{p}% bedden in de ziekentent', '병상 +{p}%', '病床+{p}%'],
  set_march: ['+{p} % Marschgröße', '+{p}% march size', '+%{p} yürüyüş büyüklüğü', '+{p} % de taille de marche', '+{p}% wielkości marszu', '+{p}% marsgrootte', '행군 규모 +{p}%', '行军规模+{p}%'],
  set_rally: ['+{p} Plätze in deinen Rallyes', '+{p} places in your rallies', 'Seferlerine +{p} yer', '+{p} places dans tes ralliements', '+{p} miejsc w twoich rajdach', '+{p} plaatsen in jouw rallies', '내 집결 정원 +{p}', '你的集结名额+{p}'],
  set_warband: ['+{p} % Marschgröße', '+{p}% march size', '+%{p} yürüyüş büyüklüğü', '+{p} % de taille de marche', '+{p}% wielkości marszu', '+{p}% marsgrootte', '행군 규모 +{p}%', '行军规模+{p}%'],
  set_drums: ['+{p} Plätze in deinen Rallyes', '+{p} places in your rallies', 'Seferlerine +{p} yer', '+{p} places dans tes ralliements', '+{p} miejsc w twoich rajdach', '+{p} plaatsen in jouw rallies', '내 집결 정원 +{p}', '你的集结名额+{p}'],
  set_host: ['+25 % Marschgröße', '+25% march size', '+%25 yürüyüş büyüklüğü', '+25 % de taille de marche', '+25% wielkości marszu', '+25% marsgrootte', '행군 규모 +25%', '行军规模+25%'],
  set_springs: ['+25 % Heiltempo und Betten', '+25% healing speed and beds', '+%25 iyileştirme hızı ve yatak', '+25 % de vitesse de soin et de lits', '+25% tempa leczenia i łóżek', '+25% geneessnelheid en bedden', '치료 속도·병상 +25%', '治疗速度与病床+25%'],
  war_slinger: ['+{p} % Kraft der Schleuderer', '+{p}% slinger power', 'Sapancı gücü +%{p}', '+{p} % de puissance des frondeurs', '+{p}% siły procarzy', '+{p}% kracht van slingeraars', '투석병 전투력 +{p}%', '投石兵战力+{p}%'],
  war_clubman: ['+{p} % Kraft der Keulenkämpfer', '+{p}% clubman power', 'Gürzlü gücü +%{p}', '+{p} % de puissance des massues', '+{p}% siły maczugowników', '+{p}% kracht van knotsvechters', '곤봉병 전투력 +{p}%', '棍棒兵战力+{p}%'],
  war_rider: ['+{p} % Kraft der Saurierreiter', '+{p}% dino rider power', 'Dino binicisi gücü +%{p}', '+{p} % de puissance des cavaliers dino', '+{p}% siły jeźdźców dinozaurów', '+{p}% kracht van dinoruiters', '공룡 기병 전투력 +{p}%', '恐龙骑兵战力+{p}%'],
  war_heroes: ['+{p} % Heldenkraft im Trupp', '+{p}% hero power in squads', 'Birlikteki kahraman gücü +%{p}', '+{p} % de puissance des héros', '+{p}% siły bohaterów w oddziale', '+{p}% heldenkracht in de groep', '부대 영웅 전투력 +{p}%', '队伍英雄战力+{p}%'],
  war_losses: ['-{p} % Verluste im Kampf', '-{p}% battle losses', 'Savaş kaybı -%{p}', '-{p} % de pertes au combat', '-{p}% strat w walce', '-{p}% verliezen in gevechten', '전투 손실 -{p}%', '战斗损失-{p}%'],
  war_march: ['+{p} % Marschtempo', '+{p}% march speed', '+%{p} yürüyüş hızı', '+{p} % de vitesse de marche', '+{p}% tempa marszu', '+{p}% marssnelheid', '행군 속도 +{p}%', '行军速度+{p}%'],
  war_alpha: ['+15 % Kraft aller Truppen', '+15% power for all troops', 'Tüm askerlerin gücü +%15', '+15 % de puissance pour toutes les troupes', '+15% siły wszystkich wojsk', '+15% kracht voor alle troepen', '모든 병력 전투력 +15%', '全部兵种战力+15%'],
  war_veterans: ['-10 % Verluste, +15 % Heldenkraft', '-10% losses, +15% hero power', 'Kayıp -%10, kahraman gücü +%15', '-10 % de pertes, +15 % de puissance des héros', '-10% strat, +15% siły bohaterów', '-10% verliezen, +15% heldenkracht', '손실 -10%, 영웅 전투력 +15%', '损失-10%，英雄战力+15%'],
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
  const per = line?.perLevel ?? 0;
  const value = line?.effect === 'rally' ? new Intl.NumberFormat(ORDER[col]).format(per) : String(Math.round(per * 100));
  const effect = EFFECTS[key][col].replace('{p}', value);
  const name = line ? `${NAMES[key][col]} ${id.slice(key.length + 1)}/${RESEARCH_LEVELS}` : NAMES[key][col];
  // Keine eigene Beschreibung: das Detailfenster zeigt die Wirkung schon an
  return { name, effect, detail: '' };
}
