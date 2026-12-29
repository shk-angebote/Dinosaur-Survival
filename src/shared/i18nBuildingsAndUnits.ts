import { type LanguageCode, getLanguage } from './i18n';

type LangMap<T> = Record<LanguageCode, T>;

export const RESOURCE_I18N: LangMap<Record<string, string>> = {
  de: { meat: 'Fleisch', wood: 'Holz', stone: 'Stein', fur: 'Fell', sapphires: 'Saphire', stamina: 'Ausdauer' },
  en: { meat: 'Meat', wood: 'Wood', stone: 'Stone', fur: 'Fur', sapphires: 'Sapphires', stamina: 'Stamina' },
  tr: { meat: 'Et', wood: 'Odun', stone: 'Taş', fur: 'Kürk', sapphires: 'Safir', stamina: 'Dayanıklılık' },
  fr: { meat: 'Viande', wood: 'Bois', stone: 'Pierre', fur: 'Fourrure', sapphires: 'Saphirs', stamina: 'Endurance' },
  pl: { meat: 'Mięso', wood: 'Drewno', stone: 'Kamień', fur: 'Futro', sapphires: 'Szafiry', stamina: 'Wytrzymałość' },
  nl: { meat: 'Vlees', wood: 'Hout', stone: 'Steen', fur: 'Bont', sapphires: 'Saffieren', stamina: 'Uithouding' },
  ko: { meat: '고기', wood: '목재', stone: '석재', fur: '모피', sapphires: '사파이어', stamina: '스태미나' },
  zh: { meat: '肉类', wood: '木材', stone: '石材', fur: '毛皮', sapphires: '蓝宝石', stamina: '体力' },
};

export interface BuildingLocalizedEntry {
  name: string;
  shortName: string;
  role: string;
  desc: string;
  workerLabel: string;
  workerDesc: string;
}

export const BUILDINGS_I18N: LangMap<Record<string, BuildingLocalizedEntry>> = {
  de: {
    bonfire: {
      name: 'Großes Signalfeuer',
      shortName: 'Signalfeuer',
      role: 'Stammeszentrum & Wärmequelle',
      desc: 'Das schlagende Herz des Stammes. Verbrennt Holz für Wärme & Moral und bestimmt das Maximallevel aller anderen Gebäude.',
      workerLabel: 'Feuerhüter',
      workerDesc: 'Jeder Feuerhüter senkt den Holzverbrauch des Signalfeuers um 12 %.',
    },
    lumber: {
      name: 'Holzfäller-Camp',
      shortName: 'Holzfäller',
      role: 'Holzproduktion',
      desc: 'Schlägt knorrige Urzeit-Stämme am Rand des Aschewaldes. Unverzichtbar für das Signalfeuer und alle Bauwerke.',
      workerLabel: 'Holzfäller',
      workerDesc: 'Jeder zugewiesene Stammesangehörige steigert den Holzertrag.',
    },
    quarry: {
      name: 'Steinbruch',
      shortName: 'Steinbruch',
      role: 'Stein- & Obsidianabbau',
      desc: 'Bricht dunklen Basalt und scharfkantigen Obsidian aus der Flanke des Vulkankraters.',
      workerLabel: 'Steinbrecher',
      workerDesc: 'Jeder zugewiesene Stammesangehörige bricht zusätzlichen Basalt.',
    },
    hunter: {
      name: 'Jagdhütte',
      shortName: 'Jagdhütte',
      role: 'Fleisch- & Fellgewinnung',
      desc: 'Versorgt den Stamm mit nahrhaftem Urzeitfleisch und warmen Fellen gegen die Kälte der Aschenächte.',
      workerLabel: 'Jäger',
      workerDesc: 'Jeder Jäger bringt kontinuierlich Fleisch und wärmendes Fell heim.',
    },
    hut: {
      name: 'Wohnhütte',
      shortName: 'Wohnhütte',
      role: 'Bevölkerungskapazität',
      desc: 'Mit Mammutfellen gedeckte Langhütten. Jede Ausbaustufe bietet Platz für neue Stammesmitglieder.',
      workerLabel: 'Bewohner',
      workerDesc: 'Wohnhütten erhöhen das Bevölkerungslimit des gesamten Stammes.',
    },
    slinger: {
      name: 'Steinschleuderer-Lager',
      shortName: 'Schleuderer',
      role: 'Fernkampf-Ausbildung (T1–T8)',
      desc: 'Bildet flinke Fernkämpfer von Stufe I bis Stufe VIII aus. Höhere Lager-Stufen schalten stärkere Truppenränge und das Aufwerten bestehender Krieger frei.',
      workerLabel: 'Ausbilder',
      workerDesc: 'Beschleunigt die Ausbildung der Steinschleuderer um 15 % pro Ausbilder.',
    },
    clubman: {
      name: 'Keulenschwinger-Arena',
      shortName: 'Arena',
      role: 'Nahkampf-Ausbildung (T1–T8)',
      desc: 'Hier stählen sich wuchtige Nahkämpfer von Stufe I bis Stufe VIII. Höhere Arena-Stufen schalten neue Ränge und das Hochstufen niedrigerer Krieger frei.',
      workerLabel: 'Drillmeister',
      workerDesc: 'Beschleunigt das Training der Keulenschwinger um 15 % pro Drillmeister.',
    },
    dinorider: {
      name: 'Dinoreiter-Gehege',
      shortName: 'Dinogehege',
      role: 'Schwere Kavallerie (T1–T8)',
      desc: 'Zähmt wilde Raptoren, Stegosaurier und T-Rex-Bestien (Stufe I–VIII). Erlaubt Ausbildung und Beförderung von Dinoreitern.',
      workerLabel: 'Bestienmeister',
      workerDesc: 'Zähmt Reitsaurier schneller (+15 % Ausbildungsgeschwindigkeit pro Meister).',
    },
    stable: {
      name: 'Der Stall',
      shortName: 'Stall',
      role: 'Begleiter',
      desc: 'Der Stallmeister wirbt hier Begleiter an, trainiert sie und rüstet sie aus. Der gewählte Begleiter wirkt auf alle deine Märsche und verteidigt dein Dorf mit.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Heldenhöhle',
      shortName: 'Heldenhöhle',
      role: 'Helden-Altar & Beschwörung',
      desc: 'Mit leuchtenden Höhlenmalereien verzierter Felsdom. Hier rufst du Urzeit-Helden am Knochen- oder Glut-Altar herbei und brichst ihre Level-Grenzen.',
      workerLabel: 'Höhlenwächter',
      workerDesc: 'Überwacht die heiligen Relikte der Stammeshelden.',
    },
    workshop: {
      name: 'Werkstatt / Schamanen-Zelt',
      shortName: 'Schamane',
      role: 'Urzeit-Forschung & Totems',
      desc: 'Zwischen rauchenden Kräutern und Obsidian-Klingen werden neue Überlebens-, Werk- und Jagdtechniken erforscht.',
      workerLabel: 'Schamanen-Schüler',
      workerDesc: 'Verkürzt die Forschungsdauer aller Urzeit-Technologien um 15 % pro Schüler.',
    },
    scout: {
      name: 'Späher-Posten',
      shortName: 'Späher',
      role: 'Aufklärung & Frühwarnung',
      desc: 'Hoch auf einem Basaltfelsen errichteter Ausguck. Entdeckt Rohstoffvorkommen und warnt vor nahenden Gefahren.',
      workerLabel: 'Fährtenleser',
      workerDesc: 'Verbessert die Sichtweite und verringert das Risiko auf Expeditionen.',
    },
    infirmary: {
      name: 'Krankenzelt',
      shortName: 'Krankenzelt',
      role: 'Verwundeten-Heilung & Rettung',
      desc: 'Kräuterkundige Schamanen versorgen hier schwer verwundete Krieger nach Schlachten. Höhere Stufen erhöhen die Betten-Kapazität und das Heiltempo.',
      workerLabel: 'Kräuterheiler',
      workerDesc: 'Jeder Heiler beschleunigt die Genesung verwundeter Truppen um 18 %.',
    },
    graveyard: {
      name: 'Friedhof',
      shortName: 'Friedhof',
      role: 'Ahnen-Ruhestätte & Geister-Rückruf',
      desc: 'Heiliger Ahnenhain aus Basalt-Monolithen. Wenn das Krankenzelt überläuft, finden gefallene Krieger hier Ruhe – und ein Teil kann durch Ahnenrituale ins Leben zurückgerufen werden.',
      workerLabel: 'Ahnenhüter',
      workerDesc: 'Jeder Ahnenhüter erhöht die Rückruf-Quote gefallener Krieger um +5 %.',
    },
    marketplace: {
      name: 'Marktplatz',
      shortName: 'Marktplatz',
      role: 'Tauschhandel & Karawanen',
      desc: 'Geschäftiger Tauschplatz mit Fellzelten. Hier handeln wandernde Stämme Überschüsse gegen dringend benötigte Rohstoffe zu besseren Kursen.',
      workerLabel: 'Händler',
      workerDesc: 'Jeder Händler verbessert den Tauschkurs auf dem Stammesmarkt um +6 %.',
    },
    warehouse: {
      name: 'Lagerhaus',
      shortName: 'Lagerhaus',
      role: 'Vorratsschutz & Plünderungssicherheit',
      desc: 'In den Basaltfels getriebene Vorratskammern. Erhöht die maximale Lagerkapazität und schützt einen großen Teil deiner Rohstoffe vor feindlichen Plünderungen.',
      workerLabel: 'Lagermeister',
      workerDesc: 'Jeder Lagermeister erhöht den plünderungssicheren Tresor-Anteil um +8 %.',
    },
    barricade: {
      name: 'Barrikade',
      shortName: 'Barrikade',
      role: 'Siedlungsschutz & Verteidigungswall',
      desc: 'Spitze Mammutstoßzähne, Basaltblöcke und brennende Pechgräben. Verleiht allen verteidigenden Truppen der Siedlung einen massiven Verteidigungs- und Bollwerk-Bonus.',
      workerLabel: 'Torwächter',
      workerDesc: 'Jeder Torwächter verstärkt den Mauer-Verteidigungsbonus um +10 %.',
    },
  },
  en: {
    bonfire: {
      name: 'Great Signal Fire',
      shortName: 'Signal Fire',
      role: 'Tribal Heart & Heat Source',
      desc: 'The beating heart of the tribe. Burns wood for warmth & morale and determines the maximum level of all other buildings.',
      workerLabel: 'Firekeepers',
      workerDesc: 'Each Firekeeper reduces the Signal Fire wood consumption by 12%.',
    },
    lumber: {
      name: 'Lumberjack Camp',
      shortName: 'Lumber Camp',
      role: 'Wood Production',
      desc: 'Fells gnarled primeval trunks at the edge of the ash forest. Essential for the Signal Fire and all structures.',
      workerLabel: 'Lumberjacks',
      workerDesc: 'Each assigned tribe member increases wood yield.',
    },
    quarry: {
      name: 'Stone Quarry',
      shortName: 'Quarry',
      role: 'Stone & Obsidian Mining',
      desc: 'Breaks dark basalt and razor-sharp obsidian from the flank of the volcanic crater.',
      workerLabel: 'Stonebreakers',
      workerDesc: 'Each assigned tribe member quarries additional basalt.',
    },
    hunter: {
      name: 'Hunting Lodge',
      shortName: 'Hunter Lodge',
      role: 'Meat & Fur Gathering',
      desc: 'Supplies the tribe with nutritious primeval meat and warm pelts against the cold ash nights.',
      workerLabel: 'Hunters',
      workerDesc: 'Each Hunter continuously brings home meat and warm fur.',
    },
    hut: {
      name: 'Dwelling Hut',
      shortName: 'Dwelling Hut',
      role: 'Population Capacity',
      desc: 'Longhuts roofed with mammoth hides. Each upgrade level provides room for new tribe members.',
      workerLabel: 'Residents',
      workerDesc: 'Dwelling huts increase the population limit of the entire tribe.',
    },
    slinger: {
      name: 'Slinger Camp',
      shortName: 'Slingers',
      role: 'Ranged Training (T1–T8)',
      desc: 'Trains nimble ranged fighters from Tier I to Tier VIII. Higher camp levels unlock stronger troop tiers and promotion of existing warriors.',
      workerLabel: 'Instructors',
      workerDesc: 'Speeds up Slinger training by 15% per instructor.',
    },
    clubman: {
      name: 'Clubman Arena',
      shortName: 'Arena',
      role: 'Melee Training (T1–T8)',
      desc: 'Heavy melee fighters harden themselves here from Tier I to Tier VIII. Higher arena levels unlock new tiers and promotion of lower-tier warriors.',
      workerLabel: 'Drillmasters',
      workerDesc: 'Speeds up Clubman training by 15% per drillmaster.',
    },
    dinorider: {
      name: 'Dino Rider Enclosure',
      shortName: 'Dino Pen',
      role: 'Heavy Cavalry (T1–T8)',
      desc: 'Tames wild Raptors, Stegosaurs, and T-Rex beasts (Tier I–VIII). Enables training and promotion of Dino Riders.',
      workerLabel: 'Beastmasters',
      workerDesc: 'Tames mount dinosaurs faster (+15% training speed per master).',
    },
    stable: {
      name: 'The Stable',
      shortName: 'Stable',
      role: 'Companions',
      desc: 'The stable master recruits, trains and equips your companions here. The chosen companion helps all your marches and defends your village.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Hero Cave',
      shortName: 'Hero Cave',
      role: 'Hero Altar & Summoning',
      desc: 'A rock dome adorned with glowing cave paintings. Summon primeval heroes at the Bone or Ember Altar and break their level caps.',
      workerLabel: 'Cave Wardens',
      workerDesc: 'Guards the sacred relics of the tribal heroes.',
    },
    workshop: {
      name: 'Workshop / Shaman Tent',
      shortName: 'Shaman',
      role: 'Primeval Research & Totems',
      desc: 'Amid smoking herbs and obsidian blades, new survival, crafting, and hunting technologies are researched.',
      workerLabel: 'Shaman Acolytes',
      workerDesc: 'Reduces research duration of all primeval technologies by 15% per acolyte.',
    },
    scout: {
      name: 'Scout Post',
      shortName: 'Scout Post',
      role: 'Recon & Early Warning',
      desc: 'Lookout built high atop a basalt crag. Discovers resource deposits and warns of approaching threats.',
      workerLabel: 'Pathfinders',
      workerDesc: 'Improves sight range and reduces risk on expeditions.',
    },
    infirmary: {
      name: 'Infirmary Tent',
      shortName: 'Infirmary',
      role: 'Wounded Healing & Recovery',
      desc: 'Herbalist shamans tend to heavily wounded warriors after battle. Higher levels increase bed capacity and healing speed.',
      workerLabel: 'Herbal Healers',
      workerDesc: 'Each healer speeds up recovery of wounded troops by 18%.',
    },
    graveyard: {
      name: 'Ancestral Graveyard',
      shortName: 'Graveyard',
      role: 'Ancestral Rest & Spirit Recall',
      desc: 'Sacred ancestral grove of basalt monoliths. When the Infirmary overflows, fallen warriors rest here—and part of them can be recalled through ancestral rituals.',
      workerLabel: 'Ancestor Keepers',
      workerDesc: 'Each Ancestor Keeper increases the revival rate of fallen warriors by +5%.',
    },
    marketplace: {
      name: 'Marketplace',
      shortName: 'Market',
      role: 'Barter Trade & Caravans',
      desc: 'Bustling trading post with fur tents. Wandering tribes barter surplus goods for urgently needed resources at favorable rates.',
      workerLabel: 'Traders',
      workerDesc: 'Each trader improves the barter exchange rate by +6%.',
    },
    warehouse: {
      name: 'Warehouse',
      shortName: 'Warehouse',
      role: 'Stock Protection & Plunder Vault',
      desc: 'Storage vaults carved deep into basalt rock. Increases max storage capacity and shields a large share of your resources from enemy raids.',
      workerLabel: 'Quartermasters',
      workerDesc: 'Each quartermaster increases the plunder-proof vault share by +8%.',
    },
    barricade: {
      name: 'Barricade',
      shortName: 'Barricade',
      role: 'Settlement Defense & Rampart',
      desc: 'Sharpened mammoth tusks, basalt blocks, and burning pitch trenches. Grants all defending settlement troops a massive defense and bulwark bonus.',
      workerLabel: 'Gate Wardens',
      workerDesc: 'Each Gate Warden boosts the wall defense bonus by +10%.',
    },
  },
  tr: {
    bonfire: {
      name: 'Büyük İşaret Ateşi',
      shortName: 'İşaret Ateşi',
      role: 'Kabile Merkezi ve Isı Kaynağı',
      desc: 'Kabilenin atan kalbi. Isı ve moral için odun yakar ve diğer tüm binaların maksimum seviyesini belirler.',
      workerLabel: 'Ateş Muhafızları',
      workerDesc: 'Her Ateş Muhafızı, İşaret Ateşinin odun tüketimini %12 azaltır.',
    },
    lumber: {
      name: 'Oduncu Kampı',
      shortName: 'Oduncu',
      role: 'Odun Üretimi',
      desc: 'Kül ormanının kıyısındaki boğumlu tarih öncesi gövdeleri keser. İşaret Ateşi ve tüm yapılar için vazgeçilmezdir.',
      workerLabel: 'Oduncular',
      workerDesc: 'Atanan her kabile üyesi odun üretimini artırır.',
    },
    quarry: {
      name: 'Taş Ocağı',
      shortName: 'Taş Ocağı',
      role: 'Taş ve Obsidyen Madenciliği',
      desc: 'Volkan kraterinin yamacından koyu bazalt ve keskin obsidyen çıkarır.',
      workerLabel: 'Taş Kıranlar',
      workerDesc: 'Atanan her kabile üyesi ek bazalt çıkarır.',
    },
    hunter: {
      name: 'Av Kulübesi',
      shortName: 'Av Kulübesi',
      role: 'Et ve Kürk Elde Etme',
      desc: 'Kül gecelerinin soğuğuna karşı kabileyi besleyici et ve sıcak kürklerle besler.',
      workerLabel: 'Avcılar',
      workerDesc: 'Her avcı sürekli olarak eve et ve sıcak kürk getirir.',
    },
    hut: {
      name: 'Yaşam Kulübesi',
      shortName: 'Kulübe',
      role: 'Nüfus Kapasitesi',
      desc: 'Mamut postlarıyla kaplı uzun kulübeler. Her yükseltme seviyesi yeni kabile üyeleri için yer sağlar.',
      workerLabel: 'Sakinler',
      workerDesc: 'Yaşam kulübeleri tüm kabilenin nüfus sınırını artırır.',
    },
    slinger: {
      name: 'Sapancı Kampı',
      shortName: 'Sapancılar',
      role: 'Menzilli Eğitim (T1–T8)',
      desc: 'Seviye I’den Seviye VIII’e kadar çevik menzilli savaşçılar eğitir. Yüksek kamp seviyeleri daha güçlü rütbelerin ve terfilerin kilidini açar.',
      workerLabel: 'Eğitmenler',
      workerDesc: 'Eğitmen başına Sapancı eğitimini %15 hızlandırır.',
    },
    clubman: {
      name: 'Topuzcu Arenası',
      shortName: 'Arena',
      role: 'Yakın Dövüş Eğitimi (T1–T8)',
      desc: 'Ağır yakın dövüşçüler Seviye I’den VIII’e kadar burada çelikleşir. Yüksek arena seviyeleri yeni rütbeleri ve terfileri açar.',
      workerLabel: 'Talim Ustaları',
      workerDesc: 'Talim ustası başına Topuzcu eğitimini %15 hızlandırır.',
    },
    dinorider: {
      name: 'Dino Binicisi Ağılı',
      shortName: 'Dino Ağılı',
      role: 'Ağır Süvari (T1–T8)',
      desc: 'Vahşi Raptorları, Stegosaur’ları ve T-Rex canavarlarını (Seviye I–VIII) evcilleştirir. Dino Binicisi eğitimini ve terfisini sağlar.',
      workerLabel: 'Canavar Ustaları',
      workerDesc: 'Binek dinozorları daha hızlı evcilleştirir (usta başına +%15 eğitim hızı).',
    },
    stable: {
      name: 'Ahır',
      shortName: 'Ahır',
      role: 'Yoldaşlar',
      desc: 'Ahır ustası burada yoldaşları toplar, eğitir ve donatır. Seçilen yoldaş tüm yürüyüşlerine etki eder ve köyünü savunur.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Kahraman Mağarası',
      shortName: 'Kahraman Mağarası',
      role: 'Kahraman Sunağı ve Çağırma',
      desc: 'Parlayan mağara resimleriyle süslü kaya kubbe. Kemik veya Kor Sunağında tarih öncesi kahramanları çağırın ve seviye sınırlarını aşın.',
      workerLabel: 'Mağara Muhafızları',
      workerDesc: 'Kabile kahramanlarının kutsal emanetlerini korur.',
    },
    workshop: {
      name: 'Atölye / Şaman Çadırı',
      shortName: 'Şaman',
      role: 'Tarih Öncesi Araştırma ve Totemler',
      desc: 'Tüten otlar ve obsidyen bıçaklar arasında yeni hayatta kalma, zanaat ve av teknikleri araştırılır.',
      workerLabel: 'Şaman Çırakları',
      workerDesc: 'Çırak başına tüm araştırmaların süresini %15 kısaltır.',
    },
    scout: {
      name: 'Gözcü Noktası',
      shortName: 'Gözcü',
      role: 'Keşif ve Erken Uyarı',
      desc: 'Bir bazalt kayasının tepesine kurulmuş gözetleme kulesi. Kaynak yataklarını keşfeder ve yaklaşan tehlikelere karşı uyarır.',
      workerLabel: 'İz Sürücüler',
      workerDesc: 'Görüş mesafesini artırır ve seferlerdeki riski azaltır.',
    },
    infirmary: {
      name: 'Revir Çadırı',
      shortName: 'Revir',
      role: 'Yaralı İyileştirme ve Kurtarma',
      desc: 'Şifacı şamanlar savaştan sonra ağır yaralanan savaşçıları burada tedavi eder. Yüksek seviyeler yatak kapasitesini ve iyileşme hızını artırır.',
      workerLabel: 'Ot Şifacıları',
      workerDesc: 'Her şifacı yaralı birliklerin iyileşmesini %18 hızlandırır.',
    },
    graveyard: {
      name: 'Mezarlık',
      shortName: 'Mezarlık',
      role: 'Atalar İstirahati ve Ruh Çağırma',
      desc: 'Bazalt monolitlerden oluşan kutsal atalar korusu. Revir dolduğunda düşen savaşçılar burada dinlenir ve bir kısmı atalar ritüeliyle geri çağrılabilir.',
      workerLabel: 'Ata Bekçileri',
      workerDesc: 'Her Ata Bekçisi düşen savaşçıların geri çağrılma oranını +%5 artırır.',
    },
    marketplace: {
      name: 'Pazar Yeri',
      shortName: 'Pazar Yeri',
      role: 'Takas Ticareti ve Kervanlar',
      desc: 'Kürk çadırlı hareketli takas alanı. Göçebe kabileler fazla malları acil ihtiyaç duyulan kaynaklarla daha iyi oranlarda takas eder.',
      workerLabel: 'Tüccarlar',
      workerDesc: 'Her tüccar kabile pazarındaki takas oranını +%6 iyileştirir.',
    },
    warehouse: {
      name: 'Ambar',
      shortName: 'Ambar',
      role: 'Stok Koruması ve Yağma Kasası',
      desc: 'Bazalt kayaya oyulmuş erzak odaları. Maksimum depolama kapasitesini artırır ve kaynaklarınızın büyük kısmını düşman yağmasından korur.',
      workerLabel: 'Ambar Ustaları',
      workerDesc: 'Her ambar ustası yağmaya karşı korumalı kasa payını +%8 artırır.',
    },
    barricade: {
      name: 'Barikat',
      shortName: 'Barikat',
      role: 'Yerleşim Koruması ve Savunma Suru',
      desc: 'Sivri mamut dişleri, bazalt bloklar ve yanan zift hendekleri. Yerleşimi savunan tüm birliklere devasa savunma ve siper bonusu verir.',
      workerLabel: 'Kapı Muhafızları',
      workerDesc: 'Her Kapı Muhafızı sur savunma bonusunu +%10 güçlendirir.',
    },
  },
  fr: {
    bonfire: {
      name: 'Grand Feu de Signal',
      shortName: 'Feu de Signal',
      role: 'Cœur du Clan & Source de Chaleur',
      desc: 'Le cœur battant de la tribu. Brûle du bois pour la chaleur et le moral, et détermine le niveau maximum de tous les autres bâtiments.',
      workerLabel: 'Gardiens du Feu',
      workerDesc: 'Chaque Gardien du Feu réduit la consommation de bois du Feu de Signal de 12 %.',
    },
    lumber: {
      name: 'Camp de Bûcherons',
      shortName: 'Bûcherons',
      role: 'Production de Bois',
      desc: 'Abat des troncs noueux à la lisière de la forêt de cendres. Indispensable pour le Feu de Signal et toutes les constructions.',
      workerLabel: 'Bûcherons',
      workerDesc: 'Chaque membre assigné augmente la production de bois.',
    },
    quarry: {
      name: 'Carrière de Pierre',
      shortName: 'Carrière',
      role: 'Extraction de Pierre & Obsidienne',
      desc: 'Extrait du basalte sombre et de l’obsidienne tranchante sur le flanc du cratère volcanique.',
      workerLabel: 'Tailleurs de Pierre',
      workerDesc: 'Chaque membre assigné extrait du basalte supplémentaire.',
    },
    hunter: {
      name: 'Hutte de Chasse',
      shortName: 'Hutte de Chasse',
      role: 'Récolte de Viande & Fourrure',
      desc: 'Fournit à la tribu de la viande nourrissante et des fourrures chaudes contre le froid des nuits de cendres.',
      workerLabel: 'Chasseurs',
      workerDesc: 'Chaque chasseur rapporte continuellement de la viande et de la fourrure.',
    },
    hut: {
      name: 'Hutte d’Habitation',
      shortName: 'Hutte',
      role: 'Capacité de Population',
      desc: 'Longues huttes couvertes de peaux de mammouth. Chaque niveau offre de la place pour de nouveaux membres du clan.',
      workerLabel: 'Habitants',
      workerDesc: 'Les huttes augmentent la limite de population de toute la tribu.',
    },
    slinger: {
      name: 'Camp de Frondeurs',
      shortName: 'Frondeurs',
      role: 'Entraînement à Distance (T1–T8)',
      desc: 'Forme des tireurs agiles du Rang I au Rang VIII. Les niveaux supérieurs débloquent des troupes plus fortes et la promotion des guerriers.',
      workerLabel: 'Instructeurs',
      workerDesc: 'Accélère l’entraînement des Frondeurs de 15 % par instructeur.',
    },
    clubman: {
      name: 'Arène de Massues',
      shortName: 'Arène',
      role: 'Entraînement de Mêlée (T1–T8)',
      desc: 'Ici s’endurcissent les combattants de mêlée du Rang I au Rang VIII. Les niveaux supérieurs débloquent de nouveaux rangs et promotions.',
      workerLabel: 'Maîtres d’Armes',
      workerDesc: 'Accélère l’entraînement des Porteurs de massue de 15 % par maître.',
    },
    dinorider: {
      name: 'Enclos de Chevaucheurs',
      shortName: 'Enclos Dino',
      role: 'Cavalerie Lourde (T1–T8)',
      desc: 'Dompte Raptors, Stégosaures et T-Rex sauvages (Rang I–VIII). Permet l’entraînement et la promotion des Chevaucheurs de dino.',
      workerLabel: 'Maîtres des Bêtes',
      workerDesc: 'Dompte les dinosaures plus vite (+15 % de vitesse d’entraînement par maître).',
    },
    stable: {
      name: 'L’Étable',
      shortName: 'Étable',
      role: 'Compagnons',
      desc: 'Le maître d’étable recrute, entraîne et équipe ici tes compagnons. Le compagnon choisi aide toutes tes marches et défend ton village.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Grotte des Héros',
      shortName: 'Grotte des Héros',
      role: 'Autel des Héros & Invocation',
      desc: 'Dôme rocheux orné de peintures rupestres lumineuses. Invoquez des héros préhistoriques à l’Autel d’Os ou de Braise.',
      workerLabel: 'Gardiens de la Grotte',
      workerDesc: 'Veille sur les reliques sacrées des héros du clan.',
    },
    workshop: {
      name: 'Atelier / Tente du Chaman',
      shortName: 'Chaman',
      role: 'Recherche Préhistorique & Totems',
      desc: 'Entre herbes fumantes et lames d’obsidienne, de nouvelles techniques de survie, d’artisanat et de chasse sont étudiées.',
      workerLabel: 'Disciples Chamans',
      workerDesc: 'Réduit la durée de recherche de toutes les technologies de 15 % par disciple.',
    },
    scout: {
      name: 'Poste d’Éclaireurs',
      shortName: 'Éclaireurs',
      role: 'Reconnaissance & Alerte',
      desc: 'Vigie dressée sur un piton de basalte. Découvre des gisements et avertit des menaces approchantes.',
      workerLabel: 'Pisteurs',
      workerDesc: 'Améliore la portée de vue et réduit les risques en expédition.',
    },
    infirmary: {
      name: 'Tente d’Infirmerie',
      shortName: 'Infirmerie',
      role: 'Soin des Blessés & Sauvetage',
      desc: 'Les chamans herboristes soignent ici les guerriers gravement blessés. Les niveaux supérieurs augmentent les lits et la vitesse de soin.',
      workerLabel: 'Guérisseurs',
      workerDesc: 'Chaque guérisseur accélère la guérison des troupes blessées de 18 %.',
    },
    graveyard: {
      name: 'Cimetière Ancestral',
      shortName: 'Cimetière',
      role: 'Repos des Ancêtres & Rappel',
      desc: 'Bosquet sacré de monolithes de basalte. Quand l’infirmerie déborde, les guerriers tombés reposent ici et peuvent être rappelés par rituel.',
      workerLabel: 'Gardiens des Ancêtres',
      workerDesc: 'Chaque gardien augmente le taux de rappel des guerriers tombés de +5 %.',
    },
    marketplace: {
      name: 'Place du Marché',
      shortName: 'Marché',
      role: 'Troc & Caravanes',
      desc: 'Place d’échange animée aux tentes de fourrure. Les tribus nomades échangent leurs surplus contre des ressources essentielles.',
      workerLabel: 'Marchands',
      workerDesc: 'Chaque marchand améliore le taux de troc du marché de +6 %.',
    },
    warehouse: {
      name: 'Entrepôt',
      shortName: 'Entrepôt',
      role: 'Protection des Réserves',
      desc: 'Chambres fortes creusées dans le basalte. Augmente la capacité de stockage maximale et protège vos ressources des pillages.',
      workerLabel: 'Intendants',
      workerDesc: 'Chaque intendant augmente la part protégée contre le pillage de +8 %.',
    },
    barricade: {
      name: 'Barricade',
      shortName: 'Barricade',
      role: 'Défense du Village & Rempart',
      desc: 'Défenses de mammouth acérées, blocs de basalte et fossés de poix ardente. Confère un puissant bonus défensif à la garnison.',
      workerLabel: 'Gardiens des Portes',
      workerDesc: 'Chaque gardien renforce le bonus défensif du mur de +10 %.',
    },
  },
  pl: {
    bonfire: {
      name: 'Wielkie Ognisko Sygnałowe',
      shortName: 'Ognisko',
      role: 'Serce Plemienia i Źródło Ciepła',
      desc: 'Bijące serce plemienia. Spala drewno dla ciepła i morale oraz wyznacza maksymalny poziom wszystkich innych budynków.',
      workerLabel: 'Strażnicy Ognia',
      workerDesc: 'Każdy Strażnik Ognia zmniejsza zużycie drewna przez Ognisko o 12%.',
    },
    lumber: {
      name: 'Obóz Drwali',
      shortName: 'Drwal',
      role: 'Produkcja Drewna',
      desc: 'Ścina sękate pnie na skraju popielnego lasu. Niezbędny dla Ogniska Sygnałowego i wszystkich budowli.',
      workerLabel: 'Drwale',
      workerDesc: 'Każdy przydzielony członek plemienia zwiększa uzysk drewna.',
    },
    quarry: {
      name: 'Kamieniołom',
      shortName: 'Kamieniołom',
      role: 'Wydobycie Kamienia i Obsydianu',
      desc: 'Wydobywa ciemny bazalt i ostry obsydian ze zbocza krateru wulkanu.',
      workerLabel: 'Kamieniarze',
      workerDesc: 'Każdy przydzielony członek plemienia wydobywa dodatkowy bazalt.',
    },
    hunter: {
      name: 'Chata Myśliwska',
      shortName: 'Chata Myśliwska',
      role: 'Pozyskiwanie Mięsa i Futra',
      desc: 'Zaopatruje plemię w pożywne mięso i ciepłe futra chroniące przed chłodem popielnych nocy.',
      workerLabel: 'Myśliwi',
      workerDesc: 'Każdy myśliwy stale przynosi mięso i ciepłe futro.',
    },
    hut: {
      name: 'Chata Mieszkalna',
      shortName: 'Chata',
      role: 'Limit Populacji',
      desc: 'Długie chaty kryte skórami mamutów. Każdy poziom rozbudowy daje miejsce dla nowych członków plemienia.',
      workerLabel: 'Mieszkańcy',
      workerDesc: 'Chaty mieszkalne zwiększają limit populacji całego plemienia.',
    },
    slinger: {
      name: 'Obóz Procarzy',
      shortName: 'Procarze',
      role: 'Szkolenie Dystansowe (T1–T8)',
      desc: 'Szkoli zwinnych strzelców od Rangi I do VIII. Wyższe poziomy odblokowują silniejsze jednostki i awansowanie wojowników.',
      workerLabel: 'Instruktorzy',
      workerDesc: 'Przyspiesza szkolenie Procarzy o 15% na instruktora.',
    },
    clubman: {
      name: 'Arena Maczugarzy',
      shortName: 'Arena',
      role: 'Szkolenie w Zwarciu (T1–T8)',
      desc: 'Tutaj hartują się ciężcy wojownicy od Rangi I do VIII. Wyższe poziomy areny odblokowują nowe rangi i awanse.',
      workerLabel: 'Mistrzowie Musztry',
      workerDesc: 'Przyspiesza trening Maczugarzy o 15% na mistrza.',
    },
    dinorider: {
      name: 'Zagroda Jeźdźców Dino',
      shortName: 'Zagroda Dino',
      role: 'Ciężka Kawaleria (T1–T8)',
      desc: 'Poskramia dzikie Raptory, Stegozaury i T-Rexy (Ranga I–VIII). Umożliwia szkolenie i awansowanie Jeźdźców Dinozaurów.',
      workerLabel: 'Poskramiacze Bestii',
      workerDesc: 'Szybciej oswaja wierzchowce (+15% szybkości szkolenia na mistrza).',
    },
    stable: {
      name: 'Stajnia',
      shortName: 'Stajnia',
      role: 'Towarzysze',
      desc: 'Stajenny rekrutuje tu towarzyszy, trenuje ich i wyposaża. Wybrany towarzysz działa na wszystkie marsze i broni twojej wioski.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Jaskinia Bohaterów',
      shortName: 'Jaskinia Bohaterów',
      role: 'Ołtarz Bohaterów i Przywołanie',
      desc: 'Skalna kopuła ozdobiona malowidłami. Przywołuj prehistorycznych bohaterów przy Ołtarzu Kości lub Żaru.',
      workerLabel: 'Strażnicy Jaskini',
      workerDesc: 'Strzeże świętych relikwii bohaterów plemienia.',
    },
    workshop: {
      name: 'Warsztat / Namiot Szamana',
      shortName: 'Szaman',
      role: 'Badania i Totemy',
      desc: 'Wśród dymiących ziół i obsydianowych ostrzy badane są nowe techniki przetrwania, rzemiosła i łowów.',
      workerLabel: 'Uczniowie Szamana',
      workerDesc: 'Skraca czas badań wszystkich technologii o 15% na ucznia.',
    },
    scout: {
      name: 'Posterunek Zwiadowców',
      shortName: 'Zwiadowcy',
      role: 'Zwiad i Wczesne Ostrzeganie',
      desc: 'Strażnica wzniesiona wysoko na bazaltowej skale. Odkrywa złoża surowców i ostrzega przed zagrożeniami.',
      workerLabel: 'Tropiciele',
      workerDesc: 'Zwiększa zasięg wzroku i zmniejsza ryzyko podczas wypraw.',
    },
    infirmary: {
      name: 'Namiot Medyczny',
      shortName: 'Lazaret',
      role: 'Leczenie Rannych i Ratunek',
      desc: 'Szamani zielarze opatrują tu ciężko rannych wojowników po bitwie. Wyższe poziomy zwiększają pojemność łóżek i tempo leczenia.',
      workerLabel: 'Zielarze',
      workerDesc: 'Każdy zielarz przyspiesza powrót rannych do zdrowia o 18%.',
    },
    graveyard: {
      name: 'Cmentarz Przodków',
      shortName: 'Cmentarz',
      role: 'Spoczynek Przodków i Przywołanie',
      desc: 'Święty gaj bazaltowych monolitów. Gdy lazaret jest pełny, polegli wojownicy spoczywają tutaj i mogą zostać przywołani rytuałem.',
      workerLabel: 'Strażnicy Przodków',
      workerDesc: 'Każdy strażnik zwiększa szansę przywołania poległych o +5%.',
    },
    marketplace: {
      name: 'Targowisko',
      shortName: 'Targowisko',
      role: 'Handel Wymienny i Karawany',
      desc: 'Tętniący życiem plac handlowy. Wędrowne plemiona wymieniają tu nadwyżki na pilnie potrzebne surowce po lepszych kursach.',
      workerLabel: 'Kupcy',
      workerDesc: 'Każdy kupiec poprawia kurs wymiany na targu o +6%.',
    },
    warehouse: {
      name: 'Magazyn',
      shortName: 'Magazyn',
      role: 'Ochrona Zapasów i Skarbiec',
      desc: 'Komory wykute w bazaltowej skale. Zwiększa maksymalną pojemność i chroni dużą część surowców przed grabieżą.',
      workerLabel: 'Magazynierzy',
      workerDesc: 'Każdy magazynier zwiększa udział skarbca odpornego na grabież o +8%.',
    },
    barricade: {
      name: 'Barykada',
      shortName: 'Barykada',
      role: 'Obrona Osady i Wał Obronny',
      desc: 'Zaostrzone ciosy mamutów, bloki bazaltu i płonące rowy ze smołą. Daje wszystkim obrońcom osady potężną premię do obrony.',
      workerLabel: 'Strażnicy Bramy',
      workerDesc: 'Każdy Strażnik Bramy wzmacnia bonus obronny muru o +10%.',
    },
  },
  nl: {
    bonfire: {
      name: 'Groot Signaalvuur',
      shortName: 'Signaalvuur',
      role: 'Stamcentrum & Warmtebron',
      desc: 'Het kloppende hart van de stam. Verbrandt hout voor warmte & moraal en bepaalt het maximale niveau van alle andere gebouwen.',
      workerLabel: 'Vuurhoeders',
      workerDesc: 'Elke Vuurhoeder verlaagt het houtverbruik van het Signaalvuur met 12%.',
    },
    lumber: {
      name: 'Houthakkerskamp',
      shortName: 'Houthakker',
      role: 'Houtproductie',
      desc: 'Kapt knoestige oerstammen aan de rand van het aswoud. Onmisbaar voor het Signaalvuur en alle bouwwerken.',
      workerLabel: 'Houthakkers',
      workerDesc: 'Elk toegewezen stamlid verhoogt de houtopbrengst.',
    },
    quarry: {
      name: 'Steengroeve',
      shortName: 'Steengroeve',
      role: 'Steen- & Obsidiaanwinning',
      desc: 'Breekt donker basalt en vlijmscherp obsidiaan uit de flank van de vulkaankrater.',
      workerLabel: 'Steenbrekers',
      workerDesc: 'Elk toegewezen stamlid wint extra basalt.',
    },
    hunter: {
      name: 'Jachthut',
      shortName: 'Jachthut',
      role: 'Vlees- & Bontwinning',
      desc: 'Voorziet de stam van voedzaam oervlees en warme vachten tegen de kou van de asnachten.',
      workerLabel: 'Jagers',
      workerDesc: 'Elke jager brengt voortdurend vlees en warm bont naar huis.',
    },
    hut: {
      name: 'Woonhut',
      shortName: 'Woonhut',
      role: 'Bevolkingscapaciteit',
      desc: 'Met mammoetvachten bedekte langhutten. Elk uitbreidingsniveau biedt ruimte aan nieuwe stamleden.',
      workerLabel: 'Bewoners',
      workerDesc: 'Woonhutten verhogen de bevolkingslimiet van de gehele stam.',
    },
    slinger: {
      name: 'Steenslingeraarskamp',
      shortName: 'Slingeraars',
      role: 'Afstandstraining (T1–T8)',
      desc: 'Traint behendige afstandsstrijders van Rang I tot VIII. Hogere kampniveaus ontgrendelen sterkere rangen en promotie van krijgers.',
      workerLabel: 'Instructeurs',
      workerDesc: 'Versnelt de training van Steenslingeraars met 15% per instructeur.',
    },
    clubman: {
      name: 'Knuppelvechters-Arena',
      shortName: 'Arena',
      role: 'Nabijgevechtstraining (T1–T8)',
      desc: 'Hier harden zware nabijgevechtsstrijders zich van Rang I tot VIII. Hogere arenaniveaus ontgrendelen nieuwe rangen en promoties.',
      workerLabel: 'Drilmeesters',
      workerDesc: 'Versnelt de training van Knuppelvechters met 15% per drilmeester.',
    },
    dinorider: {
      name: 'Dinoruiter-Verblijf',
      shortName: 'Dinoverblijf',
      role: 'Zware Cavalerie (T1–T8)',
      desc: 'Temt wilde Raptors, Stegosauriërs en T-Rex-beesten (Rang I–VIII). Maakt training en promotie van Dinoruiters mogelijk.',
      workerLabel: 'Beestenmeesters',
      workerDesc: 'Temt rijsauriërs sneller (+15% trainingssnelheid per meester).',
    },
    stable: {
      name: 'De Stal',
      shortName: 'Stal',
      role: 'Metgezellen',
      desc: 'De stalmeester werft, traint en rust hier je metgezellen uit. De gekozen metgezel helpt bij al je marsen en verdedigt je dorp.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: 'Heldengrot',
      shortName: 'Heldengrot',
      role: 'Heldenaltaar & Oproeping',
      desc: 'Met gloeiende grotschilderingen versierde rotskoepel. Roep hier oerhelden op bij het Botten- of Gloedaltaar.',
      workerLabel: 'Grotwachters',
      workerDesc: 'Bewaakt de heilige relieken van de stamhelden.',
    },
    workshop: {
      name: 'Werkplaats / Sjamanentent',
      shortName: 'Sjamaan',
      role: 'Oeronderzoek & Totems',
      desc: 'Tussen rokende kruiden en obsidiaanklingen worden nieuwe overlevings-, ambachts- en jachttechnieken onderzocht.',
      workerLabel: 'Sjamanenleerlingen',
      workerDesc: 'Verkort de onderzoeksduur van alle oertechnologieën met 15% per leerling.',
    },
    scout: {
      name: 'Verkennerspost',
      shortName: 'Verkenners',
      role: 'Verkenning & Waarschuwing',
      desc: 'Hoog op een basaltrots gebouwde uitkijkpost. Ontdekt grondstofaders en waarschuwt voor naderend gevaar.',
      workerLabel: 'Spoorzoekers',
      workerDesc: 'Verbetert het zichtbereik en verlaagt het risico op expedities.',
    },
    infirmary: {
      name: 'Ziekentent',
      shortName: 'Ziekentent',
      role: 'Wondgenezing & Redding',
      desc: 'Kruidkundige sjamanen verzorgen hier zwaargewonde krijgers na veldslagen. Hogere niveaus verhogen bedcapaciteit en genezingssnelheid.',
      workerLabel: 'Kruidengenezers',
      workerDesc: 'Elke genezer versnelt het herstel van gewonde troepen met 18%.',
    },
    graveyard: {
      name: 'Kerkhof',
      shortName: 'Kerkhof',
      role: 'Voorouderlijke Rustplaats & Terugroep',
      desc: 'Heilig voorouderlijk bos van basaltmonolieten. Als de ziekenboeg overloopt, rusten gevallen krijgers hier en kunnen deels worden teruggeroepen.',
      workerLabel: 'Voorouderhoeders',
      workerDesc: 'Elke Voorouderhoeder verhoogt het terugroeppercentage van gevallen krijgers met +5%.',
    },
    marketplace: {
      name: 'Marktplaats',
      shortName: 'Marktplaats',
      role: 'Ruilhandel & Karavanen',
      desc: 'Levendige ruilplaats met bonttenten. Rondtrekkende stammen ruilen hier overschotten tegen dringend benodigde grondstoffen.',
      workerLabel: 'Handelaren',
      workerDesc: 'Elke handelaar verbetert de ruilkoers op de stammarkt met +6%.',
    },
    warehouse: {
      name: 'Pakhuis',
      shortName: 'Pakhuis',
      role: 'Voorraadbescherming & Kluis',
      desc: 'In het basalt uitgehouwen voorraadkamers. Verhoogt de maximale opslagcapaciteit en beschermt grondstoffen tegen plundering.',
      workerLabel: 'Magazijnmeesters',
      workerDesc: 'Elke magazijnmeester verhoogt het plunderingvrije kluisaandeel met +8%.',
    },
    barricade: {
      name: 'Barricade',
      shortName: 'Barricade',
      role: 'Nederzettingsbescherming & Wal',
      desc: 'Scherpe mammoetslagtanden, basaltblokken en brandende pekgrachten. Geeft alle verdedigende troepen een enorme verdedigingsbonus.',
      workerLabel: 'Poortwachters',
      workerDesc: 'Elke Poortwachter versterkt de muurverdedigingsbonus met +10%.',
    },
  },
  ko: {
    bonfire: {
      name: '거대 봉화대',
      shortName: '봉화대',
      role: '부족 중심지 & 열원',
      desc: '부족의 고동치는 심장입니다. 온기와 사기를 위해 목재를 태우며 다른 모든 건물의 최대 레벨을 결정합니다.',
      workerLabel: '불꽃지기',
      workerDesc: '불꽃지기 1명당 봉화대의 목재 소모량이 12% 감소합니다.',
    },
    lumber: {
      name: '벌목장',
      shortName: '벌목장',
      role: '목재 생산',
      desc: '화산재 숲 가장자리의 옹이 진 원시 거목을 벌목합니다. 봉화대와 모든 건축물에 필수적입니다.',
      workerLabel: '벌목꾼',
      workerDesc: '배치된 부족원마다 목재 생산량이 증가합니다.',
    },
    quarry: {
      name: '채석장',
      shortName: '채석장',
      role: '석재 & 흑요석 채굴',
      desc: '화산 분화구 측면에서 검은 현무암과 날카로운 흑요석을 채굴합니다.',
      workerLabel: '채석꾼',
      workerDesc: '배치된 부족원마다 추가 현무암을 채굴합니다.',
    },
    hunter: {
      name: '사냥꾼 오두막',
      shortName: '사냥꾼 오두막',
      role: '고기 & 모피 획득',
      desc: '차가운 화산재 밤의 추위를 견디기 위해 영양가 높은 원시 고기와 따뜻한 모피를 공급합니다.',
      workerLabel: '사냥꾼',
      workerDesc: '사냥꾼마다 지속적으로 고기와 따뜻한 모피를 가져옵니다.',
    },
    hut: {
      name: '주거 오두막',
      shortName: '주거 오두막',
      role: '인구 수용량',
      desc: '매머드 가죽으로 지붕을 덮은 긴 오두막입니다. 업그레이드할 때마다 새로운 부족원을 수용할 공간이 늘어납니다.',
      workerLabel: '거주민',
      workerDesc: '주거 오두막은 부족 전체의 인구 한도를 늘려줍니다.',
    },
    slinger: {
      name: '투석병 훈련소',
      shortName: '투석병',
      role: '원거리 훈련 (T1–T8)',
      desc: '1티어부터 8티어까지 민첩한 원거리 전사를 양성합니다. 레벨이 오르면 상위 티어와 병종 승급이 해금됩니다.',
      workerLabel: '교관',
      workerDesc: '교관 1명당 투석병 훈련 속도가 15% 빨라집니다.',
    },
    clubman: {
      name: '곤봉병 투기장',
      shortName: '투기장',
      role: '근접 훈련 (T1–T8)',
      desc: '1티어부터 8티어까지 강력한 근접 전사를 단련합니다. 레벨이 오르면 상위 티어와 승급이 해금됩니다.',
      workerLabel: '훈련교관',
      workerDesc: '훈련교관 1명당 곤봉병 훈련 속도가 15% 빨라집니다.',
    },
    dinorider: {
      name: '공룡 기수 우리',
      shortName: '공룡 우리',
      role: '중기병 (T1–T8)',
      desc: '야생 랩터, 스테고사우루스, 티라노사우루스(1~8티어)를 길들입니다. 공룡 기수 훈련 및 승급이 가능합니다.',
      workerLabel: '조련사',
      workerDesc: '탑승 공룡을 더 빠르게 길들입니다 (조련사당 훈련 속도 +15%).',
    },
    stable: {
      name: '우리',
      shortName: '우리',
      role: '동료',
      desc: '축사지기가 동료를 모집하고 훈련하고 장비를 갖춰 줍니다. 선택한 동료는 모든 행군에 효과를 주고 마을을 함께 지킵니다.',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: '영웅의 동굴',
      shortName: '영웅 동굴',
      role: '영웅 제단 & 소환',
      desc: '빛나는 동굴 벽화로 장식된 바위 돔입니다. 뼈 또는 잉걸불 제단에서 원시 영웅을 소환하고 레벨 한계를 돌파하세요.',
      workerLabel: '동굴 수호자',
      workerDesc: '부족 영웅들의 신성한 유물을 수호합니다.',
    },
    workshop: {
      name: '작업장 / 주술사 천막',
      shortName: '주술사',
      role: '원시 연구 & 토템',
      desc: '연기 나는 약초와 흑요석 칼날 사이에서 새로운 생존, 제작, 사냥 기술을 연구합니다.',
      workerLabel: '주술사 수련생',
      workerDesc: '수련생 1명당 모든 원시 기술의 연구 시간이 15% 단축됩니다.',
    },
    scout: {
      name: '정찰 초소',
      shortName: '정찰 초소',
      role: '정찰 & 조기 경보',
      desc: '현무암 바위 꼭대기에 세운 망루입니다. 자원 매장지를 발견하고 다가오는 위협을 경고합니다.',
      workerLabel: '추적자',
      workerDesc: '시야 범위를 넓히고 탐험 시 위험도를 낮춥니다.',
    },
    infirmary: {
      name: '치료 천막',
      shortName: '치료 천막',
      role: '부상병 치료 & 구호',
      desc: '약초 주술사들이 전투 후 중상을 입은 전사를 치료합니다. 레벨이 오르면 병상 수용량과 치료 속도가 증가합니다.',
      workerLabel: '약초 치유사',
      workerDesc: '치유사 1명당 부상병 회복 속도가 18% 빨라집니다.',
    },
    graveyard: {
      name: '선조의 묘지',
      shortName: '묘지',
      role: '선조의 안식처 & 영혼 소환',
      desc: '현무암 거석으로 이루어진 신성한 숲입니다. 치료 천막이 가득 차면 전사자가 이곳에 잠들며, 선조 의식으로 일부를 되살릴 수 있습니다.',
      workerLabel: '선조 수호자',
      workerDesc: '선조 수호자 1명당 전사자 소생 비율이 +5% 증가합니다.',
    },
    marketplace: {
      name: '시장',
      shortName: '시장',
      role: '물물교환 & 상단',
      desc: '모피 천막이 늘어선 활기찬 교역소입니다. 유목 부족들과 잉여 자원을 필요한 자원으로 유리한 비율에 교환합니다.',
      workerLabel: '상인',
      workerDesc: '상인 1명당 시장 교환 효율이 +6% 향상됩니다.',
    },
    warehouse: {
      name: '창고',
      shortName: '창고',
      role: '비축물 보호 & 약탈 방지 금고',
      desc: '현무암 암반을 파서 만든 저장고입니다. 최대 저장 용량을 늘리고 적의 약탈로부터 자원의 상당 부분을 보호합니다.',
      workerLabel: '창고지기',
      workerDesc: '창고지기 1명당 약탈 보호 금고 비율이 +8% 증가합니다.',
    },
    barricade: {
      name: '바리케이드',
      shortName: '바리케이드',
      role: '정착지 방어 & 성벽',
      desc: '날카로운 매머드 상아, 현무암 블록, 불타는 역청 해자로 구성됩니다. 정착지를 방어하는 모든 부대에 강력한 방어 보너스를 부여합니다.',
      workerLabel: '성문 수비대',
      workerDesc: '성문 수비대 1명당 성벽 방어 보너스가 +10% 강화됩니다.',
    },
  },
  zh: {
    bonfire: {
      name: '巨型烽火台',
      shortName: '烽火台',
      role: '部落中心与热源',
      desc: '部落跳动的心脏。燃烧木材提供温暖与士气，并决定所有其他建筑的最高等级上限。',
      workerLabel: '守火人',
      workerDesc: '每位守火人可使烽火台的木材消耗降低 12%。',
    },
    lumber: {
      name: '伐木营地',
      shortName: '伐木场',
      role: '木材生产',
      desc: '在灰烬森林边缘砍伐苍劲的远古巨木。是维持烽火台与所有建筑不可或缺的资源。',
      workerLabel: '伐木工',
      workerDesc: '每指派一名族人即可提升木材产量。',
    },
    quarry: {
      name: '采石场',
      shortName: '采石场',
      role: '石材与黑曜石开采',
      desc: '从火山口侧翼开采深色玄武岩与锋利的黑曜石。',
      workerLabel: '采石工',
      workerDesc: '每指派一名族人即可开采更多玄武岩。',
    },
    hunter: {
      name: '狩猎小屋',
      shortName: '狩猎小屋',
      role: '肉类与毛皮获取',
      desc: '为部落提供营养丰富的远古兽肉与抵御灰烬寒夜的温暖毛皮。',
      workerLabel: '猎人',
      workerDesc: '每位猎人都会持续带回兽肉与温暖毛皮。',
    },
    hut: {
      name: '居住长屋',
      shortName: '居住屋',
      role: '人口容量',
      desc: '覆盖着猛犸兽皮的长屋。每次升级都能为新族人提供更多居住空间。',
      workerLabel: '居民',
      workerDesc: '居住长屋可提升整个部落的人口上限。',
    },
    slinger: {
      name: '投石兵营地',
      shortName: '投石营',
      role: '远程训练 (T1–T8)',
      desc: '训练一阶至八阶敏捷远程战士。更高等级可解锁强力兵种阶位并晋升现有战士。',
      workerLabel: '教官',
      workerDesc: '每位教官可使投石兵训练速度提升 15%。',
    },
    clubman: {
      name: '巨棍兵竞技场',
      shortName: '竞技场',
      role: '近战训练 (T1–T8)',
      desc: '一阶至八阶重型近战战士在此锤炼。更高竞技场等级可解锁新阶位与低阶战士晋升。',
      workerLabel: '训导官',
      workerDesc: '每位训导官可使巨棍兵训练速度提升 15%。',
    },
    dinorider: {
      name: '恐龙骑兵兽栏',
      shortName: '恐龙兽栏',
      role: '重装骑兵 (T1–T8)',
      desc: '驯服野生迅猛龙、剑龙与霸王龙巨兽（一阶至八阶）。可训练并晋升恐龙骑兵。',
      workerLabel: '驯兽师',
      workerDesc: '更快驯服坐骑恐龙（每位驯兽师使训练速度 +15%）。',
    },
    stable: {
      name: '兽栏',
      shortName: '兽栏',
      role: '伙伴',
      desc: '兽栏管理员在此招募、训练并装备伙伴。选定的伙伴会加成所有行军，并协助守卫村庄。',
      workerLabel: '',
      workerDesc: '',
    },
    hero_cave: {
      name: '英雄洞窟',
      shortName: '英雄洞窟',
      role: '英雄祭坛与召唤',
      desc: '饰有发光岩画的石窟穹顶。在骸骨或余烬祭坛召唤远古英雄，并突破他们的等级上限。',
      workerLabel: '洞窟守卫',
      workerDesc: '守护部落英雄的神圣遗物。',
    },
    workshop: {
      name: '工坊 / 萨满帐篷',
      shortName: '萨满帐篷',
      role: '远古研究与图腾',
      desc: '在缭绕草药与黑曜石刀刃之间，钻研全新的生存、工艺与狩猎技术。',
      workerLabel: '萨满学徒',
      workerDesc: '每位学徒可使所有远古科技的研究时间缩短 15%。',
    },
    scout: {
      name: '斥候哨站',
      shortName: '斥候哨站',
      role: '侦察与预警',
      desc: '建在玄武岩高崖上的瞭望哨。发现资源矿脉并预警逼近的威胁。',
      workerLabel: '寻踪者',
      workerDesc: '扩大视野范围并降低远征风险。',
    },
    infirmary: {
      name: '医疗帐篷',
      shortName: '医疗帐篷',
      role: '伤兵治疗与救护',
      desc: '草药萨满在此救治战后重伤的战士。更高等级可提升床位容量与治疗速度。',
      workerLabel: '草药医者',
      workerDesc: '每位医者可使伤兵恢复速度提升 18%。',
    },
    graveyard: {
      name: '先祖墓地',
      shortName: '墓地',
      role: '先祖安息与英灵召回',
      desc: '由玄武岩巨石组成的神圣林地。当医疗帐篷满员时，阵亡战士在此安息，可通过先祖仪式召回部分战士。',
      workerLabel: '守墓人',
      workerDesc: '每位守墓人可使阵亡战士的召回比例提升 +5%。',
    },
    marketplace: {
      name: '集市',
      shortName: '集市',
      role: '易货贸易与商队',
      desc: '兽皮帐篷林立的繁华交易场。游牧部落在此以更优惠的汇率用富余物资换取急需资源。',
      workerLabel: '商人',
      workerDesc: '每位商人可使部落集市的易货汇率提升 +6%。',
    },
    warehouse: {
      name: '仓库',
      shortName: '仓库',
      role: '物资保护与防掠夺金库',
      desc: '开凿于玄武岩山体中的储藏室。提高最大存储容量，并保护大量资源免遭敌方掠夺。',
      workerLabel: '库管官',
      workerDesc: '每位库管官可使防掠夺安全金库比例提升 +8%。',
    },
    barricade: {
      name: '寨墙防线',
      shortName: '寨墙',
      role: '部落防御与壁垒',
      desc: '尖锐猛犸象牙、玄武岩巨块与燃烧沥青壕沟。为所有驻防部落的部队提供巨额防御与壁垒加成。',
      workerLabel: '守门卫士',
      workerDesc: '每位守门卫士可使城墙防御加成强化 +10%。',
    },
  },
};

export interface EpicTierLocalizedEntry {
  title: string;
  shortBadge: string;
  desc: string;
}

export const BUILDING_EPIC_TIERS_I18N: LangMap<Record<number, EpicTierLocalizedEntry>> = {
  de: {
    0: { title: 'Aufbau-Stufe', shortBadge: 'Stufe', desc: 'Grundausbau aus Holz, Flechtwerk & Feldstein' },
    1: { title: 'Basalt-Fundament', shortBadge: 'Evo I · Basalt', desc: 'Gehärtete Basalt-Sockel, Knochen-Trophäen & erste Glut-Fackeln' },
    2: { title: 'Obsidian-Feste', shortBadge: 'Evo II · Obsidian', desc: 'Geschliffene Obsidian-Kanten, Runen-Schnitzereien & glühende Kohlenbecken' },
    3: { title: 'Magma-Bollwerk', shortBadge: 'Evo III · Magma', desc: 'Offene Magma-Rinnen, vergoldete Hörner & pulsierende Glut-Adern' },
    4: { title: 'Urzeit-Zitadelle', shortBadge: 'Evo IV · Zitadelle', desc: 'Monumentale Drachen-/Dino-Schädel, Saphir-Inschriften & Lavakronen' },
    5: { title: 'Ewiges Vulkan-Heiligtum', shortBadge: 'Evo V · Mythisch', desc: 'Vollendete Urzeit-Architektur aus ewig glühendem Gold-Obsidian & heiligem Feuer' },
  },
  en: {
    0: { title: 'Foundation Stage', shortBadge: 'Stage', desc: 'Basic construction of timber, wattle & fieldstone' },
    1: { title: 'Basalt Foundation', shortBadge: 'Evo I · Basalt', desc: 'Hardened basalt plinths, bone trophies & first ember torches' },
    2: { title: 'Obsidian Stronghold', shortBadge: 'Evo II · Obsidian', desc: 'Honed obsidian edges, rune carvings & glowing braziers' },
    3: { title: 'Magma Bulwark', shortBadge: 'Evo III · Magma', desc: 'Open magma channels, gilded horns & pulsing ember veins' },
    4: { title: 'Primeval Citadel', shortBadge: 'Evo IV · Citadel', desc: 'Monumental dino skulls, sapphire inscriptions & lava crowns' },
    5: { title: 'Eternal Volcano Sanctuary', shortBadge: 'Evo V · Mythic', desc: 'Perfected primeval architecture of ever-glowing gold obsidian & sacred fire' },
  },
  tr: {
    0: { title: 'Temel Aşama', shortBadge: 'Aşama', desc: 'Ahşap, örgü ve tarla taşından temel yapı' },
    1: { title: 'Bazalt Temel', shortBadge: 'Evo I · Bazalt', desc: 'Sertleştirilmiş bazalt kaideler, kemik ganimetler ve ilk kor meşaleler' },
    2: { title: 'Obsidyen Kale', shortBadge: 'Evo II · Obsidyen', desc: 'Bilenmiş obsidyen kenarlar, rün oymaları ve parlayan mangallar' },
    3: { title: 'Magma Siperi', shortBadge: 'Evo III · Magma', desc: 'Açık magma kanalları, yaldızlı boynuzlar ve atımlı kor damarları' },
    4: { title: 'Tarih Öncesi Hisar', shortBadge: 'Evo IV · Hisar', desc: 'Anıtsal dinozor kafatasları, safir yazıtlar ve lav taçları' },
    5: { title: 'Ebedi Volkan Tapınağı', shortBadge: 'Evo V · Mitik', desc: 'Ebediyen parlayan altın obsidyen ve kutsal ateşten kusursuz mimari' },
  },
  fr: {
    0: { title: 'Stade de Base', shortBadge: 'Niveau', desc: 'Construction de base en bois, clayonnage et pierre des champs' },
    1: { title: 'Fondation de Basalte', shortBadge: 'Évo I · Basalte', desc: 'Socles en basalte trempé, trophées d’os et premières torches de braise' },
    2: { title: 'Forteresse d’Obsidienne', shortBadge: 'Évo II · Obsidienne', desc: 'Arêtes d’obsidienne taillées, runes gravées et braseros ardents' },
    3: { title: 'Rempart de Magma', shortBadge: 'Évo III · Magma', desc: 'Rigoles de magma ouvertes, cornes dorées et veines de braise pulsantes' },
    4: { title: 'Citadelle Préhistorique', shortBadge: 'Évo IV · Citadelle', desc: 'Crânes de dinos monumentaux, inscriptions de saphir et couronnes de lave' },
    5: { title: 'Sanctuaire Volcanique Éternel', shortBadge: 'Évo V · Mythique', desc: 'Architecture ultime d’obsidienne dorée incandescente et de feu sacré' },
  },
  pl: {
    0: { title: 'Etap Podstawowy', shortBadge: 'Poziom', desc: 'Podstawowa konstrukcja z drewna, plecionki i kamienia polnego' },
    1: { title: 'Bazaltowy Fundament', shortBadge: 'Ewo I · Bazalt', desc: 'Utwardzone cokoły bazaltowe, kościane trofea i pierwsze pochodnie żaru' },
    2: { title: 'Obsydianowa Twierdza', shortBadge: 'Ewo II · Obsydian', desc: 'Szlifowane krawędzie obsydianu, rzeźbione runy i żarzące się koksowniki' },
    3: { title: 'Magmowy Bastion', shortBadge: 'Ewo III · Magma', desc: 'Otwarte rynny magmowe, złocone rogi i pulsujące żyły żaru' },
    4: { title: 'Pradawna Cytadela', shortBadge: 'Ewo IV · Cytadela', desc: 'Monumentalne czaszki dinozaurów, szafirowe inskrypcje i korony lawy' },
    5: { title: 'Wieczne Sanktuarium Wulkanu', shortBadge: 'Ewo V · Mityczne', desc: 'Doskonała architektura z wiecznie żarzącego się złotego obsydianu i świętego ognia' },
  },
  nl: {
    0: { title: 'Opbouwfase', shortBadge: 'Niveau', desc: 'Basisbouw van hout, vlechtwerk en veldsteen' },
    1: { title: 'Basaltfundament', shortBadge: 'Evo I · Basalt', desc: 'Geharde basaltsokkels, bottentrofeeën & eerste gloedfakkels' },
    2: { title: 'Obsidiaanvesting', shortBadge: 'Evo II · Obsidiaan', desc: 'Geslepen obsidiaanranden, runensnijwerk & gloeiende vuurbekkens' },
    3: { title: 'Magmabolwerk', shortBadge: 'Evo III · Magma', desc: 'Open magmageulen, vergulde hoorns & pulserende gloedaders' },
    4: { title: 'Oercitadel', shortBadge: 'Evo IV · Citadel', desc: 'Monumentale dinoschedels, saffierinscripties & lavakronen' },
    5: { title: 'Eeuwig Vulkaanheiligdom', shortBadge: 'Evo V · Mythisch', desc: 'Volmaakte oerarchitectuur van eeuwig gloeiend goudobsidiaan & heilig vuur' },
  },
  ko: {
    0: { title: '기초 단계', shortBadge: '레벨', desc: '목재, 엮은 가지, 자연석으로 지은 기본 건축물' },
    1: { title: '현무암 토대', shortBadge: '진화 I · 현무암', desc: '단단한 현무암 기단, 뼈 전리품과 첫 잉걸불 횃불' },
    2: { title: '흑요석 요새', shortBadge: '진화 II · 흑요석', desc: '다듬은 흑요석 모서리, 룬 조각과 불타는 화로' },
    3: { title: '마그마 보루', shortBadge: '진화 III · 마그마', desc: '열린 마그마 수로, 금빛 뿔과 맥동하는 잉걸불 맥' },
    4: { title: '태고의 성채', shortBadge: '진화 IV · 성채', desc: '거대한 공룡 두개골, 사파이어 비문과 용암 왕관' },
    5: { title: '영원한 화산 성소', shortBadge: '진화 V · 신화', desc: '영원히 빛나는 황금 흑요석과 성스러운 불꽃으로 완성된 태고 건축' },
  },
  zh: {
    0: { title: '基础阶段', shortBadge: '等级', desc: '由原木、编织枝条与野石搭建的基础建筑' },
    1: { title: '玄武岩基座', shortBadge: '进化 I · 玄武岩', desc: '坚固玄武岩底座、骸骨战利品与初燃余烬火炬' },
    2: { title: '黑曜石堡垒', shortBadge: '进化 II · 黑曜石', desc: '打磨锋利的黑曜石棱角、符文雕刻与炽热火盆' },
    3: { title: '岩浆壁垒', shortBadge: '进化 III · 岩浆', desc: '敞开的岩浆石槽、鎏金兽角与脉动的余烬矿脉' },
    4: { title: '远古要塞', shortBadge: '进化 IV · 要塞', desc: '巨型恐龙头骨、蓝宝石铭文与熔岩王冠' },
    5: { title: '永恒火山圣殿', shortBadge: '进化 V · 神话', desc: '由永恒闪耀的黄金黑曜石与圣火铸就的终极远古建筑' },
  },
};

export const SPEEDUP_QUEUE_I18N: LangMap<Record<string, { title: string; categoryLabel: string }>> = {
  de: {
    build: { title: 'Gebäude-Ausbau beschleunigen', categoryLabel: 'Bau- & Universal-Beschleuniger' },
    train: { title: 'Truppen-Training beschleunigen', categoryLabel: 'Trainings- & Universal-Beschleuniger' },
    research: { title: 'Schamanen-Forschung beschleunigen', categoryLabel: 'Forschungs- & Universal-Beschleuniger' },
    heal: { title: 'Verwundeten-Heilung beschleunigen', categoryLabel: 'Heilungs- & Universal-Beschleuniger' },
  },
  en: {
    build: { title: 'Speed Up Building Upgrade', categoryLabel: 'Construction & Universal Speedups' },
    train: { title: 'Speed Up Troop Training', categoryLabel: 'Training & Universal Speedups' },
    research: { title: 'Speed Up Shaman Research', categoryLabel: 'Research & Universal Speedups' },
    heal: { title: 'Speed Up Wounded Healing', categoryLabel: 'Healing & Universal Speedups' },
  },
  tr: {
    build: { title: 'Bina Yükseltmesini Hızlandır', categoryLabel: 'İnşaat ve Genel Hızlandırıcılar' },
    train: { title: 'Birlik Eğitimini Hızlandır', categoryLabel: 'Eğitim ve Genel Hızlandırıcılar' },
    research: { title: 'Şaman Araştırmasını Hızlandır', categoryLabel: 'Araştırma ve Genel Hızlandırıcılar' },
    heal: { title: 'Yaralı İyileştirmesini Hızlandır', categoryLabel: 'İyileştirme ve Genel Hızlandırıcılar' },
  },
  fr: {
    build: { title: 'Accélérer la Construction', categoryLabel: 'Accélérateurs de Construction & Universels' },
    train: { title: 'Accélérer l’Entraînement', categoryLabel: 'Accélérateurs d’Entraînement & Universels' },
    research: { title: 'Accélérer la Recherche Chamane', categoryLabel: 'Accélérateurs de Recherche & Universels' },
    heal: { title: 'Accélérer le Soin des Blessés', categoryLabel: 'Accélérateurs de Soin & Universels' },
  },
  pl: {
    build: { title: 'Przyspiesz Rozbudowę Budynku', categoryLabel: 'Przyspieszacze Budowy i Uniwersalne' },
    train: { title: 'Przyspiesz Szkolenie Wojsk', categoryLabel: 'Przyspieszacze Szkolenia i Uniwersalne' },
    research: { title: 'Przyspiesz Badania Szamana', categoryLabel: 'Przyspieszacze Badań i Uniwersalne' },
    heal: { title: 'Przyspiesz Leczenie Rannych', categoryLabel: 'Przyspieszacze Leczenia i Uniwersalne' },
  },
  nl: {
    build: { title: 'Gebouwuitbreiding Versnellen', categoryLabel: 'Bouw- & Universele Versnellers' },
    train: { title: 'Troepentraining Versnellen', categoryLabel: 'Trainings- & Universele Versnellers' },
    research: { title: 'Sjamanenonderzoek Versnellen', categoryLabel: 'Onderzoeks- & Universele Versnellers' },
    heal: { title: 'Wondgenezing Versnellen', categoryLabel: 'Genezings- & Universele Versnellers' },
  },
  ko: {
    build: { title: '건물 업그레이드 가속', categoryLabel: '건설 & 공용 가속 아이템' },
    train: { title: '병력 훈련 가속', categoryLabel: '훈련 & 공용 가속 아이템' },
    research: { title: '주술사 연구 가속', categoryLabel: '연구 & 공용 가속 아이템' },
    heal: { title: '부상병 치료 가속', categoryLabel: '치료 & 공용 가속 아이템' },
  },
  zh: {
    build: { title: '加速建筑升级', categoryLabel: '建造与通用加速道具' },
    train: { title: '加速部队训练', categoryLabel: '训练与通用加速道具' },
    research: { title: '加速萨满研究', categoryLabel: '研究与通用加速道具' },
    heal: { title: '加速伤兵治疗', categoryLabel: '治疗与通用加速道具' },
  },
};

export const TROOPS_I18N: LangMap<Record<string, { name: string; role: string }>> = {
  de: {
    slinger: { name: 'Steinschleuderer', role: 'Fernkampf · Hoher Schaden, leicht gepanzert' },
    clubman: { name: 'Keulenschwinger', role: 'Nahkampf · Solide Frontlinie, hohe Traglast' },
    dinorider: { name: 'Dinoreiter', role: 'Schwere Kavallerie · Durchbricht feindliche Reihen' },
  },
  en: {
    slinger: { name: 'Slingers', role: 'Ranged · High damage, light armor' },
    clubman: { name: 'Clubmen', role: 'Melee · Solid frontline, high load capacity' },
    dinorider: { name: 'Dino Riders', role: 'Heavy Cavalry · Breaks enemy lines' },
  },
  tr: {
    slinger: { name: 'Sapancılar', role: 'Menzilli · Yüksek hasar, hafif zırhlı' },
    clubman: { name: 'Topuzcular', role: 'Yakın Dövüş · Sağlam ön cephe, yüksek yük kapasitesi' },
    dinorider: { name: 'Dino Binicileri', role: 'Ağır Süvari · Düşman hatlarını yarar' },
  },
  fr: {
    slinger: { name: 'Frondeurs', role: 'Distance · Dégâts élevés, armure légère' },
    clubman: { name: 'Porteurs de Massue', role: 'Mêlée · Ligne de front solide, forte charge' },
    dinorider: { name: 'Chevaucheurs de Dino', role: 'Cavalerie Lourde · Brise les lignes ennemies' },
  },
  pl: {
    slinger: { name: 'Procarze', role: 'Dystans · Wysokie obrażenia, lekki pancerz' },
    clubman: { name: 'Maczugarze', role: 'Zwarcie · Solidna pierwsza linia, duży udźwig' },
    dinorider: { name: 'Jeźdźcy Dinozaurów', role: 'Ciężka Kawaleria · Przełamuje szeregi wroga' },
  },
  nl: {
    slinger: { name: 'Steenslingeraars', role: 'Afstand · Hoge schade, licht gepantserd' },
    clubman: { name: 'Knuppelvechters', role: 'Nabijgevecht · Solide frontlinie, hoge draaglast' },
    dinorider: { name: 'Dinoruiters', role: 'Zware Cavalerie · Doorbreekt vijandelijke linies' },
  },
  ko: {
    slinger: { name: '투석병', role: '원거리 · 높은 피해량, 경갑' },
    clubman: { name: '곤봉병', role: '근접 · 든든한 전열, 높은 적재량' },
    dinorider: { name: '공룡 기수', role: '중기병 · 적 진형을 돌파' },
  },
  zh: {
    slinger: { name: '投石兵', role: '远程 · 高伤害，轻甲' },
    clubman: { name: '巨棍兵', role: '近战 · 稳固前排，高负重' },
    dinorider: { name: '恐龙骑兵', role: '重装骑兵 · 冲破敌方阵线' },
  },
};

export const TROOP_TIERS_I18N: LangMap<Record<number, { title: string; name: Record<string, string>; shortName: Record<string, string> }>> = {
  de: {
    1: { title: 'Stufe I · Kiesel-Rekrut', name: { slinger: 'Kiesel-Schleuderer I', clubman: 'Holzkeulen-Krieger I', dinorider: 'Jung-Raptor-Reiter I' }, shortName: { slinger: 'Schleuderer I', clubman: 'Keule I', dinorider: 'Dino I' } },
    2: { title: 'Stufe II · Feuerstein-Krieger', name: { slinger: 'Feuerstein-Schleuderer II', clubman: 'Knochenkeulen-Krieger II', dinorider: 'Späh-Raptor-Reiter II' }, shortName: { slinger: 'Schleuderer II', clubman: 'Keule II', dinorider: 'Dino II' } },
    3: { title: 'Stufe III · Basalt-Plänkler', name: { slinger: 'Basalt-Schleuderer III', clubman: 'Basaltkeulen-Brecher III', dinorider: 'Kamm-Raptor-Reiter III' }, shortName: { slinger: 'Schleuderer III', clubman: 'Keule III', dinorider: 'Dino III' } },
    4: { title: 'Stufe IV · Obsidian-Veteran', name: { slinger: 'Obsidian-Schleuderer IV', clubman: 'Obsidian-Streitkeule IV', dinorider: 'Stego-Sturmreiter IV' }, shortName: { slinger: 'Schleuderer IV', clubman: 'Keule IV', dinorider: 'Dino IV' } },
    5: { title: 'Stufe V · Glutkern-Wächter', name: { slinger: 'Glutkern-Schleuderer V', clubman: 'Mammutschädel-Brecher V', dinorider: 'Triceratops-Lanzenreiter V' }, shortName: { slinger: 'Schleuderer V', clubman: 'Keule V', dinorider: 'Dino V' } },
    6: { title: 'Stufe VI · Magma-Champion', name: { slinger: 'Magma-Schleuderer VI', clubman: 'Magma-Zermalmer VI', dinorider: 'Ankylo-Panzerreiter VI' }, shortName: { slinger: 'Schleuderer VI', clubman: 'Keule VI', dinorider: 'Dino VI' } },
    7: { title: 'Stufe VII · Caldera-Garde', name: { slinger: 'Caldera-Scharfschütze VII', clubman: 'Caldera-Koloss VII', dinorider: 'Spino-Kriegsreiter VII' }, shortName: { slinger: 'Schleuderer VII', clubman: 'Keule VII', dinorider: 'Dino VII' } },
    8: { title: 'Stufe VIII · Urzeit-Apex-Legende', name: { slinger: 'Apex-Vulkanschleuderer VIII', clubman: 'Apex-Titanenbrecher VIII', dinorider: 'Apex-Rex-Kriegsreiter VIII' }, shortName: { slinger: 'Schleuderer VIII', clubman: 'Keule VIII', dinorider: 'Dino VIII' } },
  },
  en: {
    1: { title: 'Tier I · Pebble Recruit', name: { slinger: 'Pebble Slinger I', clubman: 'Wood-Club Warrior I', dinorider: 'Young Raptor Rider I' }, shortName: { slinger: 'Slinger I', clubman: 'Clubman I', dinorider: 'Dino I' } },
    2: { title: 'Tier II · Flint Warrior', name: { slinger: 'Flint Slinger II', clubman: 'Bone-Club Warrior II', dinorider: 'Scout Raptor Rider II' }, shortName: { slinger: 'Slinger II', clubman: 'Clubman II', dinorider: 'Dino II' } },
    3: { title: 'Tier III · Basalt Skirmisher', name: { slinger: 'Basalt Slinger III', clubman: 'Basalt-Club Crusher III', dinorider: 'Crest Raptor Rider III' }, shortName: { slinger: 'Slinger III', clubman: 'Clubman III', dinorider: 'Dino III' } },
    4: { title: 'Tier IV · Obsidian Veteran', name: { slinger: 'Obsidian Slinger IV', clubman: 'Obsidian Warclub IV', dinorider: 'Stego Stormrider IV' }, shortName: { slinger: 'Slinger IV', clubman: 'Clubman IV', dinorider: 'Dino IV' } },
    5: { title: 'Tier V · Embercore Warden', name: { slinger: 'Embercore Slinger V', clubman: 'Mammoth-Skull Breaker V', dinorider: 'Triceratops Lancer V' }, shortName: { slinger: 'Slinger V', clubman: 'Clubman V', dinorider: 'Dino V' } },
    6: { title: 'Tier VI · Magma Champion', name: { slinger: 'Magma Slinger VI', clubman: 'Magma Mauler VI', dinorider: 'Ankylo Armored Rider VI' }, shortName: { slinger: 'Slinger VI', clubman: 'Clubman VI', dinorider: 'Dino VI' } },
    7: { title: 'Tier VII · Caldera Guard', name: { slinger: 'Caldera Sharpshooter VII', clubman: 'Caldera Colossus VII', dinorider: 'Spino War-Rider VII' }, shortName: { slinger: 'Slinger VII', clubman: 'Clubman VII', dinorider: 'Dino VII' } },
    8: { title: 'Tier VIII · Primeval Apex Legend', name: { slinger: 'Apex Volcano Slinger VIII', clubman: 'Apex Titanbreaker VIII', dinorider: 'Apex Rex War-Rider VIII' }, shortName: { slinger: 'Slinger VIII', clubman: 'Clubman VIII', dinorider: 'Dino VIII' } },
  },
  tr: {
    1: { title: 'Seviye I · Çakıl Acemisi', name: { slinger: 'Çakıl Sapancısı I', clubman: 'Ahşap Topuzlu Savaşçı I', dinorider: 'Genç Raptor Binicisi I' }, shortName: { slinger: 'Sapancı I', clubman: 'Topuzcu I', dinorider: 'Dino I' } },
    2: { title: 'Seviye II · Çakmaktaşı Savaşçısı', name: { slinger: 'Çakmaktaşı Sapancısı II', clubman: 'Kemik Topuzlu Savaşçı II', dinorider: 'Gözcü Raptor Binicisi II' }, shortName: { slinger: 'Sapancı II', clubman: 'Topuzcu II', dinorider: 'Dino II' } },
    3: { title: 'Seviye III · Bazalt Avcısı', name: { slinger: 'Bazalt Sapancısı III', clubman: 'Bazalt Topuz Kıran III', dinorider: 'İbikli Raptor Binicisi III' }, shortName: { slinger: 'Sapancı III', clubman: 'Topuzcu III', dinorider: 'Dino III' } },
    4: { title: 'Seviye IV · Obsidyen Kıdemlisi', name: { slinger: 'Obsidyen Sapancısı IV', clubman: 'Obsidyen Savaş Topuzu IV', dinorider: 'Stego Fırtına Binicisi IV' }, shortName: { slinger: 'Sapancı IV', clubman: 'Topuzcu IV', dinorider: 'Dino IV' } },
    5: { title: 'Seviye V · Kor Çekirdek Muhafızı', name: { slinger: 'Kor Çekirdek Sapancısı V', clubman: 'Mamut Kafatası Kıran V', dinorider: 'Triceratops Mızrakçısı V' }, shortName: { slinger: 'Sapancı V', clubman: 'Topuzcu V', dinorider: 'Dino V' } },
    6: { title: 'Seviye VI · Magma Şampiyonu', name: { slinger: 'Magma Sapancısı VI', clubman: 'Magma Ezici VI', dinorider: 'Ankylo Zırhlı Binicisi VI' }, shortName: { slinger: 'Sapancı VI', clubman: 'Topuzcu VI', dinorider: 'Dino VI' } },
    7: { title: 'Seviye VII · Kaldera Muhafızı', name: { slinger: 'Kaldera Keskin Nişancısı VII', clubman: 'Kaldera Devi VII', dinorider: 'Spino Savaş Binicisi VII' }, shortName: { slinger: 'Sapancı VII', clubman: 'Topuzcu VII', dinorider: 'Dino VII' } },
    8: { title: 'Seviye VIII · Tarih Öncesi Alfa Efsanesi', name: { slinger: 'Alfa Volkan Sapancısı VIII', clubman: 'Alfa Titan Kıran VIII', dinorider: 'Alfa Rex Savaş Binicisi VIII' }, shortName: { slinger: 'Sapancı VIII', clubman: 'Topuzcu VIII', dinorider: 'Dino VIII' } },
  },
  fr: {
    1: { title: 'Rang I · Recrue des Galets', name: { slinger: 'Frondeur de Galets I', clubman: 'Guerrier à Massue de Bois I', dinorider: 'Jeune Cavalier Raptor I' }, shortName: { slinger: 'Frondeur I', clubman: 'Massue I', dinorider: 'Dino I' } },
    2: { title: 'Rang II · Guerrier de Silex', name: { slinger: 'Frondeur de Silex II', clubman: 'Guerrier à Massue d’Os II', dinorider: 'Cavalier Raptor Éclaireur II' }, shortName: { slinger: 'Frondeur II', clubman: 'Massue II', dinorider: 'Dino II' } },
    3: { title: 'Rang III · Tirailleur de Basalte', name: { slinger: 'Frondeur de Basalte III', clubman: 'Briseur à Massue de Basalte III', dinorider: 'Cavalier Raptor à Crête III' }, shortName: { slinger: 'Frondeur III', clubman: 'Massue III', dinorider: 'Dino III' } },
    4: { title: 'Rang IV · Vétéran d’Obsidienne', name: { slinger: 'Frondeur d’Obsidienne IV', clubman: 'Massue de Guerre d’Obsidienne IV', dinorider: 'Cavalier Tempête Stégo IV' }, shortName: { slinger: 'Frondeur IV', clubman: 'Massue IV', dinorider: 'Dino IV' } },
    5: { title: 'Rang V · Gardien Cœur-de-Braise', name: { slinger: 'Frondeur Cœur-de-Braise V', clubman: 'Brise-Crâne de Mammouth V', dinorider: 'Lancier Tricératops V' }, shortName: { slinger: 'Frondeur V', clubman: 'Massue V', dinorider: 'Dino V' } },
    6: { title: 'Rang VI · Champion de Magma', name: { slinger: 'Frondeur de Magma VI', clubman: 'Broyeur de Magma VI', dinorider: 'Cavalier Cuirassé Ankylo VI' }, shortName: { slinger: 'Frondeur VI', clubman: 'Massue VI', dinorider: 'Dino VI' } },
    7: { title: 'Rang VII · Garde de la Caldeira', name: { slinger: 'Tireur d’Élite Caldeira VII', clubman: 'Colosse de la Caldeira VII', dinorider: 'Cavalier de Guerre Spino VII' }, shortName: { slinger: 'Frondeur VII', clubman: 'Massue VII', dinorider: 'Dino VII' } },
    8: { title: 'Rang VIII · Légende Apex Préhistorique', name: { slinger: 'Frondeur Volcanique Apex VIII', clubman: 'Brise-Titan Apex VIII', dinorider: 'Cavalier de Guerre Rex Apex VIII' }, shortName: { slinger: 'Frondeur VIII', clubman: 'Massue VIII', dinorider: 'Dino VIII' } },
  },
  pl: {
    1: { title: 'Ranga I · Kamykowy Rekrut', name: { slinger: 'Kamykowy Procarz I', clubman: 'Wojownik z Drewnianą Maczugą I', dinorider: 'Młody Jeździec Raptora I' }, shortName: { slinger: 'Procarz I', clubman: 'Maczuga I', dinorider: 'Dino I' } },
    2: { title: 'Ranga II · Krzemienny Wojownik', name: { slinger: 'Krzemienny Procarz II', clubman: 'Wojownik z Kościaną Maczugą II', dinorider: 'Zwiadowczy Jeździec Raptora II' }, shortName: { slinger: 'Procarz II', clubman: 'Maczuga II', dinorider: 'Dino II' } },
    3: { title: 'Ranga III · Bazaltowy Harcownik', name: { slinger: 'Bazaltowy Procarz III', clubman: 'Bazaltowy Łamacz III', dinorider: 'Grzebieniasty Jeździec Raptora III' }, shortName: { slinger: 'Procarz III', clubman: 'Maczuga III', dinorider: 'Dino III' } },
    4: { title: 'Ranga IV · Obsydianowy Weteran', name: { slinger: 'Obsydianowy Procarz IV', clubman: 'Obsydianowa Maczuga Bojowa IV', dinorider: 'Szturmowy Jeździec Stego IV' }, shortName: { slinger: 'Procarz IV', clubman: 'Maczuga IV', dinorider: 'Dino IV' } },
    5: { title: 'Ranga V · Strażnik Żarowego Rdzenia', name: { slinger: 'Żarowy Procarz V', clubman: 'Łamacz Czaszek Mamuta V', dinorider: 'Lansjer Triceratopsa V' }, shortName: { slinger: 'Procarz V', clubman: 'Maczuga V', dinorider: 'Dino V' } },
    6: { title: 'Ranga VI · Magmowy Czempion', name: { slinger: 'Magmowy Procarz VI', clubman: 'Magmowy Miażdżyciel VI', dinorider: 'Opancerzony Jeździec Ankylo VI' }, shortName: { slinger: 'Procarz VI', clubman: 'Maczuga VI', dinorider: 'Dino VI' } },
    7: { title: 'Ranga VII · Gwardia Kaldery', name: { slinger: 'Strzelec Wyborowy Kaldery VII', clubman: 'Kolos Kaldery VII', dinorider: 'Bojowy Jeździec Spino VII' }, shortName: { slinger: 'Procarz VII', clubman: 'Maczuga VII', dinorider: 'Dino VII' } },
    8: { title: 'Ranga VIII · Pradawna Legenda Apex', name: { slinger: 'Wulkaniczny Procarz Apex VIII', clubman: 'Łamacz Tytanów Apex VIII', dinorider: 'Bojowy Jeździec Rex Apex VIII' }, shortName: { slinger: 'Procarz VIII', clubman: 'Maczuga VIII', dinorider: 'Dino VIII' } },
  },
  nl: {
    1: { title: 'Rang I · Kiezelrekruut', name: { slinger: 'Kiezelslingeraar I', clubman: 'Houtknuppelkrijger I', dinorider: 'Jonge Raptorruiter I' }, shortName: { slinger: 'Slingeraar I', clubman: 'Knuppel I', dinorider: 'Dino I' } },
    2: { title: 'Rang II · Vuursteenkrijger', name: { slinger: 'Vuursteenslingeraar II', clubman: 'Bottenknuppelkrijger II', dinorider: 'Verkenners-Raptorruiter II' }, shortName: { slinger: 'Slingeraar II', clubman: 'Knuppel II', dinorider: 'Dino II' } },
    3: { title: 'Rang III · Basaltvoorvechter', name: { slinger: 'Basaltslingeraar III', clubman: 'Basaltknuppelbreker III', dinorider: 'Kam-Raptorruiter III' }, shortName: { slinger: 'Slingeraar III', clubman: 'Knuppel III', dinorider: 'Dino III' } },
    4: { title: 'Rang IV · Obsidiaanveteraan', name: { slinger: 'Obsidiaanslingeraar IV', clubman: 'Obsidiaan-Strijdknuppel IV', dinorider: 'Stego-Stormruiter IV' }, shortName: { slinger: 'Slingeraar IV', clubman: 'Knuppel IV', dinorider: 'Dino IV' } },
    5: { title: 'Rang V · Gloedkernwachter', name: { slinger: 'Gloedkernslingeraar V', clubman: 'Mammoetschedelbreker V', dinorider: 'Triceratops-Lansruiter V' }, shortName: { slinger: 'Slingeraar V', clubman: 'Knuppel V', dinorider: 'Dino V' } },
    6: { title: 'Rang VI · Magmakampioen', name: { slinger: 'Magmaslingeraar VI', clubman: 'Magmaverpletteraar VI', dinorider: 'Ankylo-Pantserruiter VI' }, shortName: { slinger: 'Slingeraar VI', clubman: 'Knuppel VI', dinorider: 'Dino VI' } },
    7: { title: 'Rang VII · Calderagarde', name: { slinger: 'Caldera-Scherpschutter VII', clubman: 'Caldera-Kolos VII', dinorider: 'Spino-Oorlogsruiter VII' }, shortName: { slinger: 'Slingeraar VII', clubman: 'Knuppel VII', dinorider: 'Dino VII' } },
    8: { title: 'Rang VIII · Oer-Apexlegende', name: { slinger: 'Apex-Vulkaanslingeraar VIII', clubman: 'Apex-Titanenbreker VIII', dinorider: 'Apex-Rex-Oorlogsruiter VIII' }, shortName: { slinger: 'Slingeraar VIII', clubman: 'Knuppel VIII', dinorider: 'Dino VIII' } },
  },
  ko: {
    1: { title: '1티어 · 조약돌 신병', name: { slinger: '조약돌 투석병 I', clubman: '나무곤봉 전사 I', dinorider: '어린 랩터 기수 I' }, shortName: { slinger: '투석병 I', clubman: '곤봉병 I', dinorider: '공룡 기수 I' } },
    2: { title: '2티어 · 부싯돌 전사', name: { slinger: '부싯돌 투석병 II', clubman: '뼈곤봉 전사 II', dinorider: '정찰 랩터 기수 II' }, shortName: { slinger: '투석병 II', clubman: '곤봉병 II', dinorider: '공룡 기수 II' } },
    3: { title: '3티어 · 현무암 척후병', name: { slinger: '현무암 투석병 III', clubman: '현무암 곤봉 파괴자 III', dinorider: '볏 랩터 기수 III' }, shortName: { slinger: '투석병 III', clubman: '곤봉병 III', dinorider: '공룡 기수 III' } },
    4: { title: '4티어 · 흑요석 베테랑', name: { slinger: '흑요석 투석병 IV', clubman: '흑요석 전투곤봉병 IV', dinorider: '스테고 폭풍기수 IV' }, shortName: { slinger: '투석병 IV', clubman: '곤봉병 IV', dinorider: '공룡 기수 IV' } },
    5: { title: '5티어 · 잉걸불 핵 수호자', name: { slinger: '잉걸불 핵 투석병 V', clubman: '매머드 해골 분쇄자 V', dinorider: '트리케라톱스 창기병 V' }, shortName: { slinger: '투석병 V', clubman: '곤봉병 V', dinorider: '공룡 기수 V' } },
    6: { title: '6티어 · 마그마 챔피언', name: { slinger: '마그마 투석병 VI', clubman: '마그마 분쇄자 VI', dinorider: '안킬로 중갑기수 VI' }, shortName: { slinger: '투석병 VI', clubman: '곤봉병 VI', dinorider: '공룡 기수 VI' } },
    7: { title: '7티어 · 칼데라 근위대', name: { slinger: '칼데라 저격수 VII', clubman: '칼데라 거신병 VII', dinorider: '스피노 전투기수 VII' }, shortName: { slinger: '투석병 VII', clubman: '곤봉병 VII', dinorider: '공룡 기수 VII' } },
    8: { title: '8티어 · 태고 에이펙스 전설', name: { slinger: '에이펙스 화산 투석병 VIII', clubman: '에이펙스 타이탄 파괴자 VIII', dinorider: '에이펙스 렉스 전쟁기수 VIII' }, shortName: { slinger: '투석병 VIII', clubman: '곤봉병 VIII', dinorider: '공룡 기수 VIII' } },
  },
  zh: {
    1: { title: '一阶 · 砾石新兵', name: { slinger: '砾石投石兵 I', clubman: '木棍战士 I', dinorider: '幼年迅猛龙骑兵 I' }, shortName: { slinger: '投石兵 I', clubman: '巨棍兵 I', dinorider: '龙骑 I' } },
    2: { title: '二阶 · 燧石战士', name: { slinger: '燧石投石兵 II', clubman: '骨棍战士 II', dinorider: '侦察迅猛龙骑兵 II' }, shortName: { slinger: '投石兵 II', clubman: '巨棍兵 II', dinorider: '龙骑 II' } },
    3: { title: '三阶 · 玄武岩散兵', name: { slinger: '玄武岩投石兵 III', clubman: '玄武岩巨棍破阵者 III', dinorider: '冠羽迅猛龙骑兵 III' }, shortName: { slinger: '投石兵 III', clubman: '巨棍兵 III', dinorider: '龙骑 III' } },
    4: { title: '四阶 · 黑曜石老兵', name: { slinger: '黑曜石投石兵 IV', clubman: '黑曜石战棍卫士 IV', dinorider: '剑龙风暴骑兵 IV' }, shortName: { slinger: '投石兵 IV', clubman: '巨棍兵 IV', dinorider: '龙骑 IV' } },
    5: { title: '五阶 · 余烬之核守卫', name: { slinger: '余烬之核投石兵 V', clubman: '猛犸颅骨粉碎者 V', dinorider: '三角龙枪骑兵 V' }, shortName: { slinger: '投石兵 V', clubman: '巨棍兵 V', dinorider: '龙骑 V' } },
    6: { title: '六阶 · 岩浆勇士', name: { slinger: '岩浆投石兵 VI', clubman: '岩浆碾碎者 VI', dinorider: '甲龙重装骑兵 VI' }, shortName: { slinger: '投石兵 VI', clubman: '巨棍兵 VI', dinorider: '龙骑 VI' } },
    7: { title: '七阶 · 火山口近卫', name: { slinger: '火山口神射手 VII', clubman: '火山口巨像兵 VII', dinorider: '棘龙战争骑兵 VII' }, shortName: { slinger: '投石兵 VII', clubman: '巨棍兵 VII', dinorider: '龙骑 VII' } },
    8: { title: '八阶 · 远古巅峰传奇', name: { slinger: '巅峰火山投石兵 VIII', clubman: '巅峰泰坦粉碎者 VIII', dinorider: '巅峰霸王龙战骑 VIII' }, shortName: { slinger: '投石兵 VIII', clubman: '巨棍兵 VIII', dinorider: '龙骑 VIII' } },
  },
};

export const TECH_I18N: LangMap<Record<string, { name: string; effect: string; detail: string }>> = {
  de: {
    smoking: { name: 'Räucherkunst', effect: '-25 % Fleischverbrauch aller Bewohner', detail: 'Geräuchertes Fleisch hält lange, so reichen die Vorräte weiter.' },
    tanning: { name: 'Fellgerbung', effect: '-50 % Kälte-Malus bei schwacher Glut', detail: 'Dicht gegerbte Felle halten Hütten und Kleidung warm.' },
    flint: { name: 'Feuerstein-Schlag', effect: '+30 % Fleisch und Fell der Jäger', detail: 'Scharfe Feuersteinspitzen machen jede Jagd ergiebiger.' },
    axes: { name: 'Obsidian-Äxte', effect: '+25 % Holz aus dem Holzfäller-Camp', detail: 'Schwere Obsidian-Äxte fällen Bäume schneller.' },
    wedges: { name: 'Basalt-Keile', effect: '+25 % Stein aus dem Steinbruch', detail: 'Harte Keile sprengen Basaltblöcke mit weniger Kraft.' },
    traps: { name: 'Schlingen & Fallen', effect: '+1 zusätzlicher Jäger für Fleisch', detail: 'Fallen entlang der Wildwechsel liefern stetig Fleisch.' },
    nets: { name: 'Dino-Fangnetze', effect: '-20 % Expeditionsdauer, halbes Verletzungsrisiko', detail: 'Robuste Netze schützen die Späher und bergen die Beute schneller.' },
  },
  en: {
    smoking: { name: 'Meat Smoking', effect: '-25% meat eaten by all villagers', detail: 'Smoked meat keeps for a long time, so the stores last longer.' },
    tanning: { name: 'Pelt Tanning', effect: '-50% cold penalty when the embers are low', detail: 'Tightly tanned hides keep huts and clothes warm.' },
    flint: { name: 'Flint Striking', effect: '+30% meat and hide from hunters', detail: 'Sharp flint points make every hunt more rewarding.' },
    axes: { name: 'Obsidian Axes', effect: '+25% wood from the lumber camp', detail: 'Heavy obsidian axes fell trees faster.' },
    wedges: { name: 'Basalt Wedges', effect: '+25% stone from the quarry', detail: 'Hard wedges split basalt blocks with less effort.' },
    traps: { name: 'Snares & Traps', effect: '+1 extra hunter for meat', detail: 'Traps along game trails bring in meat steadily.' },
    nets: { name: 'Dino Capture Nets', effect: '-20% expedition time, half the injury risk', detail: 'Sturdy nets protect the scouts and bring loot home faster.' },
  },
  tr: {
    smoking: { name: 'Tütsüleme Sanatı', effect: 'Tüm köylülerin et tüketimi -%25', detail: 'Tütsülenmiş et uzun dayanır, stoklar daha uzun yeter.' },
    tanning: { name: 'Kürk الدباغlığı', effect: 'Kor zayıfken soğuk cezası -%50', detail: 'Sıkı tabaklanmış postlar kulübeleri ve giysileri sıcak tutar.' },
    flint: { name: 'Çakmaktaşı Kıvılcımı', effect: 'Avcılardan +%30 et ve post', detail: 'Keskin çakmaktaşı uçları her avı daha verimli kılar.' },
    axes: { name: 'Obsidyen Baltalar', effect: 'Oduncu kampından +%25 odun', detail: 'Ağır obsidyen baltalar ağaçları daha hızlı devirir.' },
    wedges: { name: 'Bazalt Kamalar', effect: 'Taş ocağından +%25 taş', detail: 'Sert kamalar bazalt blokları daha az güçle yarar.' },
    traps: { name: 'Kapanlar ve Tuzaklar', effect: 'Et için +1 ek avcı', detail: 'Av yollarındaki tuzaklar sürekli et sağlar.' },
    nets: { name: 'Dinozor Ağları', effect: 'Sefer süresi -%20, yaralanma riski yarıya', detail: 'Sağlam ağlar gözcüleri korur, ganimeti daha hızlı getirir.' },
  },
  fr: {
    smoking: { name: 'Art du Fumage', effect: '-25 % de viande consommée par les habitants', detail: 'La viande fumée se garde longtemps et les réserves durent plus.' },
    tanning: { name: 'Tannage des Fourrures', effect: '-50 % de malus de froid quand les braises faiblissent', detail: 'Des peaux bien tannées gardent huttes et vêtements au chaud.' },
    flint: { name: 'Taille du Silex', effect: '+30 % de viande et de fourrure des chasseurs', detail: 'Des pointes de silex rendent chaque chasse plus fructueuse.' },
    axes: { name: 'Haches d’Obsidienne', effect: '+25 % de bois du camp de bûcherons', detail: 'De lourdes haches d’obsidienne abattent les arbres plus vite.' },
    wedges: { name: 'Coins de Basalte', effect: '+25 % de pierre de la carrière', detail: 'Des coins durs fendent le basalte avec moins d’effort.' },
    traps: { name: 'Collets & Pièges', effect: '+1 chasseur supplémentaire pour la viande', detail: 'Des pièges sur les pistes du gibier fournissent de la viande en continu.' },
    nets: { name: 'Filets à Dinosaures', effect: '-20 % de durée d’expédition, risque de blessure divisé par deux', detail: 'De solides filets protègent les éclaireurs et ramènent le butin plus vite.' },
  },
  pl: {
    smoking: { name: 'Sztuka Wędzenia', effect: '-25% zużycia mięsa przez mieszkańców', detail: 'Wędzone mięso długo się trzyma, więc zapasy starczają dłużej.' },
    tanning: { name: 'Garbowanie Futer', effect: '-50% kary za zimno przy słabym żarze', detail: 'Dobrze wyprawione skóry ogrzewają chaty i ubrania.' },
    flint: { name: 'Krzesanie Krzemienia', effect: '+30% mięsa i skór od łowców', detail: 'Ostre krzemienne groty czynią każde łowy obfitszymi.' },
    axes: { name: 'Obsydianowe Topory', effect: '+25% drewna z obozu drwali', detail: 'Ciężkie obsydianowe topory szybciej ścinają drzewa.' },
    wedges: { name: 'Bazaltowe Kliny', effect: '+25% kamienia z kamieniołomu', detail: 'Twarde kliny rozłupują bazalt mniejszym wysiłkiem.' },
    traps: { name: 'Sidła i Pułapki', effect: '+1 dodatkowy łowca na mięso', detail: 'Sidła przy szlakach zwierzyny stale dostarczają mięsa.' },
    nets: { name: 'Sieci na Dinozaury', effect: '-20% czasu wypraw, połowa ryzyka ran', detail: 'Mocne sieci chronią zwiadowców i przyspieszają zbieranie łupu.' },
  },
  nl: {
    smoking: { name: 'Rookkunst', effect: '-25% vleesverbruik van alle bewoners', detail: 'Gerookt vlees blijft lang goed, zo gaan de voorraden verder.' },
    tanning: { name: 'Bontlooien', effect: '-50% koudestraf bij zwakke gloed', detail: 'Goed gelooide huiden houden hutten en kleding warm.' },
    flint: { name: 'Vuursteenslag', effect: '+30% vlees en vacht van jagers', detail: 'Scherpe vuurstenen punten maken elke jacht rijker.' },
    axes: { name: 'Obsidiaanbijlen', effect: '+25% hout uit het houthakkerskamp', detail: 'Zware obsidiaanbijlen vellen bomen sneller.' },
    wedges: { name: 'Basaltwiggen', effect: '+25% steen uit de steengroeve', detail: 'Harde wiggen splijten basalt met minder kracht.' },
    traps: { name: 'Strikken & Vallen', effect: '+1 extra jager voor vlees', detail: 'Vallen langs wildpaden leveren gestaag vlees.' },
    nets: { name: 'Dino-Vangnetten', effect: '-20% expeditietijd, half zoveel kans op gewonden', detail: 'Stevige netten beschermen de verkenners en brengen buit sneller thuis.' },
  },
  ko: {
    smoking: { name: '훈제 기술', effect: '모든 주민의 고기 소비 -25%', detail: '훈제 고기는 오래 가서 비축분이 더 오래 버팁니다.' },
    tanning: { name: '모피 무두질', effect: '불씨가 약할 때 추위 페널티 -50%', detail: '촘촘히 무두질한 가죽이 오두막과 옷을 따뜻하게 지킵니다.' },
    flint: { name: '부싯돌 점화술', effect: '사냥꾼의 고기와 가죽 +30%', detail: '날카로운 부싯돌 촉이 사냥의 수확을 늘립니다.' },
    axes: { name: '흑요석 도끼', effect: '벌목장 나무 +25%', detail: '묵직한 흑요석 도끼가 나무를 더 빨리 벱니다.' },
    wedges: { name: '현무암 쐐기', effect: '채석장 돌 +25%', detail: '단단한 쐐기가 적은 힘으로 현무암을 쪼갭니다.' },
    traps: { name: '올가미와 함정', effect: '고기 사냥꾼 +1', detail: '짐승 길목의 덫이 꾸준히 고기를 가져옵니다.' },
    nets: { name: '공룡 포획망', effect: '원정 시간 -20%, 부상 위험 절반', detail: '튼튼한 그물이 정찰병을 지키고 전리품을 빨리 거둡니다.' },
  },
  zh: {
    smoking: { name: '熏肉技艺', effect: '全体居民肉类消耗-25%', detail: '熏肉保存长久，储备更耐用。' },
    tanning: { name: '毛皮鞣制', effect: '余烬微弱时寒冷惩罚-50%', detail: '精鞣的毛皮让屋舍与衣物保暖。' },
    flint: { name: '燧石击火', effect: '猎人肉类与毛皮+30%', detail: '锋利的燧石矛尖让每次狩猎收获更多。' },
    axes: { name: '黑曜石巨斧', effect: '伐木营木材+25%', detail: '沉重的黑曜石斧伐木更快。' },
    wedges: { name: '玄武岩劈楔', effect: '采石场石头+25%', detail: '坚硬的楔子更省力地劈开玄武岩。' },
    traps: { name: '绳套与陷阱', effect: '肉类猎人+1', detail: '兽道上的陷阱持续带来肉食。' },
    nets: { name: '恐龙捕网', effect: '探险时间-20%，受伤风险减半', detail: '结实的网保护斥候，更快带回战利品。' },
  },
};

export const EXPEDITION_RISK_I18N: LangMap<Record<string, string>> = {
  de: { Niedrig: 'Niedrig', Mittel: 'Mittel', Hoch: 'Hoch', Extrem: 'Extrem' },
  en: { Niedrig: 'Low', Mittel: 'Medium', Hoch: 'High', Extrem: 'Extreme' },
  tr: { Niedrig: 'Düşük', Mittel: 'Orta', Hoch: 'Yüksek', Extrem: 'Çok Yüksek' },
  fr: { Niedrig: 'Faible', Mittel: 'Moyen', Hoch: 'Élevé', Extrem: 'Extrême' },
  pl: { Niedrig: 'Niskie', Mittel: 'Średnie', Hoch: 'Wysokie', Extrem: 'Ekstremalne' },
  nl: { Niedrig: 'Laag', Mittel: 'Gemiddeld', Hoch: 'Hoog', Extrem: 'Extreem' },
  ko: { Niedrig: '낮음', Mittel: '보통', Hoch: '높음', Extrem: '매우 높음' },
  zh: { Niedrig: '低', Mittel: '中', Hoch: '高', Extrem: '极高' },
};

export const EXPEDITIONS_I18N: LangMap<Record<string, { name: string; desc: string }>> = {
  de: {
    amber_river: { name: 'Bernstein-Flussufer', desc: 'Flaches Ufer voller Treibholz und grasender Stegosaurier. Ideal für schnelle Sammeltrupps.' },
    raptor_nest: { name: 'Raptoren-Brutgebiet', desc: 'Dichtes Farndickicht. Ein Rudel flinker Velociraptoren bewacht reiche Jagdgründe.' },
    mammoth_grave: { name: 'Mammut-Friedhof', desc: 'Neblige Schlucht voller gigantischer Stoßzähne, Felllager und massiver Basaltbrocken.' },
    obsidian_crater: { name: 'Obsidian-Kraterrand', desc: 'Ein ausgewachsener Tyrannosaurus Rex streift durch die glühenden Schwefelquellen. Höchste Gefahr!' },
  },
  en: {
    amber_river: { name: 'Amber Riverbank', desc: 'Shallow shore full of driftwood and grazing Stegosaurs. Ideal for quick gathering squads.' },
    raptor_nest: { name: 'Raptor Nesting Grounds', desc: 'Dense fern thicket. A pack of swift Velociraptors guards rich hunting grounds.' },
    mammoth_grave: { name: 'Mammoth Graveyard', desc: 'Misty gorge filled with gigantic tusks, fur caches, and massive basalt boulders.' },
    obsidian_crater: { name: 'Obsidian Crater Rim', desc: 'A full-grown Tyrannosaurus Rex prowls the glowing sulfur springs. Extreme danger!' },
  },
  tr: {
    amber_river: { name: 'Kehribar Nehir Kıyısı', desc: 'Dalgaların getirdiği odunlar ve otlayan Stegosaur’larla dolu sığ kıyı. Hızlı toplama birlikleri için ideal.' },
    raptor_nest: { name: 'Raptor Yuvalama Alanı', desc: 'Yoğun eğrelti otu çalılığı. Çevik bir Velociraptor sürüsü zengin avlakları koruyor.' },
    mammoth_grave: { name: 'Mamut Mezarlığı', desc: 'Devasa dişler, kürk depoları ve iri bazalt kayalarla dolu sisli kanyon.' },
    obsidian_crater: { name: 'Obsidyen Krater Kıyısı', desc: 'Yetişkin bir Tyrannosaurus Rex parlayan kükürt kaynaklarında dolaşıyor. Maksimum tehlike!' },
  },
  fr: {
    amber_river: { name: 'Rive de la Rivière d’Ambre', desc: 'Rivage peu profond rempli de bois flotté et de Stégosaures. Idéal pour des groupes rapides.' },
    raptor_nest: { name: 'Nid de Raptors', desc: 'Fourré dense de fougères. Une meute de Vélociraptors garde de riches terrains de chasse.' },
    mammoth_grave: { name: 'Cimetière des Mammouths', desc: 'Gorge brumeuse remplie de défenses géantes, de fourrures et de blocs de basalte.' },
    obsidian_crater: { name: 'Bord du Cratère d’Obsidienne', desc: 'Un Tyrannosaurus Rex adulte rôde près des sources de soufre incandescentes. Danger extrême !' },
  },
  pl: {
    amber_river: { name: 'Brzeg Bursztynowej Rzeki', desc: 'Płytki brzeg pełen dryfującego drewna i pasących się Stegozaurów. Idealny dla szybkich oddziałów.' },
    raptor_nest: { name: 'Lęgowisko Raptorów', desc: 'Gęste zarośla paproci. Stado zwinnych Welociraptorów strzeże bogatych terenów łowieckich.' },
    mammoth_grave: { name: 'Cmentarzysko Mamutów', desc: 'Mglisty wąwóz pełen gigantycznych ciosów, składów futer i masywnych głazów bazaltowych.' },
    obsidian_crater: { name: 'Krawędź Obsydianowego Krateru', desc: 'Dorosły Tyranozaur krąży wśród żarzących się źródeł siarki. Najwyższe niebezpieczeństwo!' },
  },
  nl: {
    amber_river: { name: 'Barnsteen-Rivieroever', desc: 'Ondiepe oever vol drijfhout en grazende Stegosauriërs. Ideaal voor snelle verzameltroepen.' },
    raptor_nest: { name: 'Raptor-Broedgebied', desc: 'Dicht varenstruikgewas. Een roedel snelle Velociraptors bewaakt rijke jachtgronden.' },
    mammoth_grave: { name: 'Mammoetkerkhof', desc: 'Mistige kloof vol gigantische slagtanden, bontvoorraden en massieve basaltblokken.' },
    obsidian_crater: { name: 'Obsidiaan-Kraterrand', desc: 'Een volgroeide Tyrannosaurus Rex dwaalt door de gloeiende zwavelbronnen. Hoogste gevaar!' },
  },
  ko: {
    amber_river: { name: '호박석 강가', desc: '유목과 풀을 뜯는 스테고사우루스로 가득한 얕은 강변입니다. 빠른 채집 부대에 적합합니다.' },
    raptor_nest: { name: '랩터 번식지', desc: '우거진 양치류 숲입니다. 민첩한 벨로시랩터 무리가 풍요로운 사냥터를 지키고 있습니다.' },
    mammoth_grave: { name: '매머드 무덤', desc: '거대한 상아, 모피 더미, 묵직한 현무암 바위로 가득한 안개 낀 협곡입니다.' },
    obsidian_crater: { name: '흑요석 분화구 가장자리', desc: '다 자란 티라노사우루스 렉스가 불타는 유황 온천 주변을 배회합니다. 최고 위험 지역!' },
  },
  zh: {
    amber_river: { name: '琥珀河畔', desc: '遍布浮木与吃草剑龙的浅滩。非常适合快速采集小队。' },
    raptor_nest: { name: '迅猛龙巢穴', desc: '茂密的蕨类丛林。一群敏捷的迅猛龙守卫着富饶的猎场。' },
    mammoth_grave: { name: '猛犸象墓地', desc: '迷雾笼罩的峡谷，遍布巨大的象牙、毛皮储藏与厚重的玄武岩块。' },
    obsidian_crater: { name: '黑曜石火山口边缘', desc: '一头成年霸王龙在炽热的硫磺泉间游荡。极度危险！' },
  },
};

export const VIP_TITLES_I18N: LangMap<Record<number, string>> = {
  de: {
    1: 'Funke des Stammes',
    2: 'Hüter der Glut',
    3: 'Basalt-Wächter',
    4: 'Obsidian-Häuptling',
    5: 'Raptor-Gebieter',
    6: 'Mammut-Bezwingung',
    7: 'Caldera-Kriegsherr',
    8: 'Aschesturm-Champion',
    9: 'Urzeit-Patriarch',
    10: 'Ewiger Vulkan-Souverän',
  },
  en: {
    1: 'Spark of the Tribe',
    2: 'Keeper of the Ember',
    3: 'Basalt Warden',
    4: 'Obsidian Chieftain',
    5: 'Raptor Commander',
    6: 'Mammoth Conqueror',
    7: 'Caldera Warlord',
    8: 'Ashstorm Champion',
    9: 'Primeval Patriarch',
    10: 'Eternal Volcano Sovereign',
  },
  tr: {
    1: 'Kabilenin Kıvılcımı',
    2: 'Kor Muhafızı',
    3: 'Bazalt Bekçisi',
    4: 'Obsidyen Şefi',
    5: 'Raptor Hükümdarı',
    6: 'Mamut Fatihi',
    7: 'Kaldera Savaş Lordu',
    8: 'Kül Fırtınası Şampiyonu',
    9: 'Tarih Öncesi Patrik',
    10: 'Ebedi Volkan Hükümdarı',
  },
  fr: {
    1: 'Étincelle du Clan',
    2: 'Gardien de la Braise',
    3: 'Sentinelle de Basalte',
    4: 'Chef d’Obsidienne',
    5: 'Maître des Raptors',
    6: 'Conquérant de Mammouth',
    7: 'Seigneur de la Caldeira',
    8: 'Champion de Cendres',
    9: 'Patriarche Préhistorique',
    10: 'Souverain Volcanique Éternel',
  },
  pl: {
    1: 'Iskra Plemienia',
    2: 'Strażnik Żaru',
    3: 'Wartownik Bazaltu',
    4: 'Obsydianowy Wódz',
    5: 'Władca Raptorów',
    6: 'Pogromca Mamutów',
    7: 'Watażka Kaldery',
    8: 'Czempion Popielnej Burzy',
    9: 'Pradawny Patriarcha',
    10: 'Wieczny Suweren Wulkanu',
  },
  nl: {
    1: 'Vonk van de Stam',
    2: 'Hoeder van de Gloed',
    3: 'Basaltwachter',
    4: 'Obsidiaanstamhoofd',
    5: 'Raptorbevelhebber',
    6: 'Mammoetbedwinger',
    7: 'Caldera-Krijgsheer',
    8: 'Asstormkampioen',
    9: 'Oerpatriarch',
    10: 'Eeuwige Vulkaansoeverein',
  },
  ko: {
    1: '부족의 불씨',
    2: '잉걸불 수호자',
    3: '현무암 파수꾼',
    4: '흑요석 족장',
    5: '랩터 지배자',
    6: '매머드 정복자',
    7: '칼데라 전쟁군주',
    8: '화산재 폭풍 챔피언',
    9: '태고의 대족장',
    10: '영원한 화산 군주',
  },
  zh: {
    1: '部落火种',
    2: '余烬守卫',
    3: '玄武岩卫士',
    4: '黑曜石酋长',
    5: '迅猛龙统帅',
    6: '猛犸征服者',
    7: '火山口督军',
    8: '灰烬风暴勇士',
    9: '远古族长',
    10: '永恒火山君主',
  },
};

export const DAILY_LOGIN_I18N: LangMap<Record<number, { title: string; amount: string }>> = {
  de: {
    1: { title: 'Holz- & Fleisch-Vorrat', amount: '+400 Holz · +300 Fleisch' },
    2: { title: 'Saphir-Fund & Bau-Schub', amount: '+120 Saphire · 2x 5m Bau' },
    3: { title: 'Schamanen-Segen', amount: '+600 Stein · +300 Fell · 2x 15m' },
    4: { title: 'Kriegstrommel-Ruf', amount: '+250 Saphire · 3x 15m Training' },
    5: { title: 'Caldera-Schatztruhe', amount: '+1.200 Rohstoffe · 1x 1h Schub' },
    6: { title: 'Obsidian-Tribut', amount: '+450 Saphire · 2x 1h Universal' },
    7: { title: 'Mythische Ahnentruhe', amount: '+1.000 Saphire · +100 VIP-Punkte' },
  },
  en: {
    1: { title: 'Wood & Meat Supply', amount: '+400 Wood · +300 Meat' },
    2: { title: 'Sapphire Find & Build Boost', amount: '+120 Sapphires · 2x 5m Build' },
    3: { title: 'Shaman Blessing', amount: '+600 Stone · +300 Fur · 2x 15m' },
    4: { title: 'War Drum Call', amount: '+250 Sapphires · 3x 15m Training' },
    5: { title: 'Caldera Treasure Chest', amount: '+1,200 Resources · 1x 1h Boost' },
    6: { title: 'Obsidian Tribute', amount: '+450 Sapphires · 2x 1h Universal' },
    7: { title: 'Mythic Ancestor Chest', amount: '+1,000 Sapphires · +100 VIP Points' },
  },
  tr: {
    1: { title: 'Odun ve Et Erzağı', amount: '+400 Odun · +300 Et' },
    2: { title: 'Safir Buluntusu ve İnşaat İvmesi', amount: '+120 Safir · 2x 5dk İnşaat' },
    3: { title: 'Şaman Kutsaması', amount: '+600 Taş · +300 Kürk · 2x 15dk' },
    4: { title: 'Savaş Davulu Çağrısı', amount: '+250 Safir · 3x 15dk Eğitim' },
    5: { title: 'Kaldera Hazine Sandığı', amount: '+1.200 Kaynak · 1x 1sa Hız' },
    6: { title: 'Obsidyen Haracı', amount: '+450 Safir · 2x 1sa Genel' },
    7: { title: 'Mitik Atalar Sandığı', amount: '+1.000 Safir · +100 VIP Puanı' },
  },
  fr: {
    1: { title: 'Réserve de Bois & Viande', amount: '+400 Bois · +300 Viande' },
    2: { title: 'Découverte de Saphirs & Boost', amount: '+120 Saphirs · 2x 5m Constr.' },
    3: { title: 'Bénédiction du Chaman', amount: '+600 Pierre · +300 Fourrure · 2x 15m' },
    4: { title: 'Appel des Tambours de Guerre', amount: '+250 Saphirs · 3x 15m Entraîn.' },
    5: { title: 'Coffre de la Caldeira', amount: '+1 200 Ressources · 1x 1h Boost' },
    6: { title: 'Tribut d’Obsidienne', amount: '+450 Saphirs · 2x 1h Universel' },
    7: { title: 'Coffre Mythique des Ancêtres', amount: '+1 000 Saphirs · +100 Points VIP' },
  },
  pl: {
    1: { title: 'Zapas Drewna i Mięsa', amount: '+400 Drewna · +300 Mięsa' },
    2: { title: 'Szafiry i Impuls Budowy', amount: '+120 Szafirów · 2x 5m Budowa' },
    3: { title: 'Błogosławieństwo Szamana', amount: '+600 Kamienia · +300 Futra · 2x 15m' },
    4: { title: 'Zew Bębnów Wojennych', amount: '+250 Szafirów · 3x 15m Szkolenie' },
    5: { title: 'Skrzynia Skarbów Kaldery', amount: '+1200 Surowców · 1x 1h Impuls' },
    6: { title: 'Obsydianowy Trybut', amount: '+450 Szafirów · 2x 1h Uniwersalny' },
    7: { title: 'Mityczna Skrzynia Przodków', amount: '+1000 Szafirów · +100 Pkt VIP' },
  },
  nl: {
    1: { title: 'Hout- & Vleesvoorraad', amount: '+400 Hout · +300 Vlees' },
    2: { title: 'Saffiervondst & Bouwboost', amount: '+120 Saffieren · 2x 5m Bouw' },
    3: { title: 'Sjamanenzegen', amount: '+600 Steen · +300 Bont · 2x 15m' },
    4: { title: 'Oorlogstromgeroffel', amount: '+250 Saffieren · 3x 15m Training' },
    5: { title: 'Caldera-Schatkist', amount: '+1.200 Grondstoffen · 1x 1u Boost' },
    6: { title: 'Obsidiaantribuut', amount: '+450 Saffieren · 2x 1u Universeel' },
    7: { title: 'Mythische Voorouderkist', amount: '+1.000 Saffieren · +100 VIP-Punten' },
  },
  ko: {
    1: { title: '목재 & 고기 보급품', amount: '+400 목재 · +300 고기' },
    2: { title: '사파이어 발견 & 건설 가속', amount: '+120 사파이어 · 2x 5분 건설' },
    3: { title: '주술사의 축복', amount: '+600 석재 · +300 모피 · 2x 15분' },
    4: { title: '전쟁 북의 부름', amount: '+250 사파이어 · 3x 15분 훈련' },
    5: { title: '칼데라 보물상자', amount: '+1,200 자원 · 1x 1시간 가속' },
    6: { title: '흑요석 공물', amount: '+450 사파이어 · 2x 1시간 공용' },
    7: { title: '신화 선조의 상자', amount: '+1,000 사파이어 · +100 VIP 포인트' },
  },
  zh: {
    1: { title: '木材与肉类补给', amount: '+400 木材 · +300 肉类' },
    2: { title: '蓝宝石发现与建造加速', amount: '+120 蓝宝石 · 2x 5分钟建造' },
    3: { title: '萨满祝福', amount: '+600 石材 · +300 毛皮 · 2x 15分钟' },
    4: { title: '战鼓召唤', amount: '+250 蓝宝石 · 3x 15分钟训练' },
    5: { title: '火山口宝箱', amount: '+1,200 资源 · 1x 1小时加速' },
    6: { title: '黑曜石贡品', amount: '+450 蓝宝石 · 2x 1小时通用' },
    7: { title: '神话先祖宝箱', amount: '+1,000 蓝宝石 · +100 VIP点数' },
  },
};

export function getResourceDisplayLabel(resKey?: string, fallback?: string): string {
  const key = String(resKey || '').toLowerCase();
  const lang = getLanguage();
  const dict = RESOURCE_I18N[lang] || RESOURCE_I18N.en;
  return dict[key] || RESOURCE_I18N.en[key] || RESOURCE_I18N.de[key] || fallback || String(resKey || '');
}

export function getBuildingDisplayMeta(
  buildingId?: string,
  fallback?: Partial<BuildingLocalizedEntry>
): BuildingLocalizedEntry {
  const id = String(buildingId || '');
  const lang = getLanguage();
  const dict = BUILDINGS_I18N[lang] || BUILDINGS_I18N.en;
  const entry = dict[id] || BUILDINGS_I18N.en[id] || BUILDINGS_I18N.de[id];
  if (entry) return entry;
  return {
    name: fallback?.name || id,
    shortName: fallback?.shortName || fallback?.name || id,
    role: fallback?.role || '',
    desc: fallback?.desc || '',
    workerLabel: fallback?.workerLabel || '',
    workerDesc: fallback?.workerDesc || '',
  };
}

export function getBuildingEpicTierDisplayMeta(
  tier: number,
  fallback?: Partial<EpicTierLocalizedEntry>
): EpicTierLocalizedEntry {
  const lang = getLanguage();
  const dict = BUILDING_EPIC_TIERS_I18N[lang] || BUILDING_EPIC_TIERS_I18N.en;
  const entry = dict[tier] || BUILDING_EPIC_TIERS_I18N.en[tier] || BUILDING_EPIC_TIERS_I18N.de[tier];
  if (entry) return entry;
  return {
    title: fallback?.title || `Tier ${tier}`,
    shortBadge: fallback?.shortBadge || `Tier ${tier}`,
    desc: fallback?.desc || '',
  };
}

export function getSpeedupQueueDisplayMeta(kind?: string): { title: string; categoryLabel: string } {
  const k = String(kind || 'build');
  const lang = getLanguage();
  const dict = SPEEDUP_QUEUE_I18N[lang] || SPEEDUP_QUEUE_I18N.en;
  return dict[k] || SPEEDUP_QUEUE_I18N.en[k] || SPEEDUP_QUEUE_I18N.de[k] || { title: k, categoryLabel: k };
}

export function getTroopDisplayMeta(
  troopId?: string,
  fallback?: { name?: string; role?: string }
): { name: string; role: string } {
  const id = String(troopId || '');
  const lang = getLanguage();
  const dict = TROOPS_I18N[lang] || TROOPS_I18N.en;
  return (
    dict[id] ||
    TROOPS_I18N.en[id] ||
    TROOPS_I18N.de[id] || {
      name: fallback?.name || id,
      role: fallback?.role || '',
    }
  );
}

export const getUnitDisplayMeta = getTroopDisplayMeta;

export function getTroopTierDisplayMeta(tier: number): {
  title: string;
  name: Record<string, string>;
  shortName: Record<string, string>;
} {
  const lang = getLanguage();
  const dict = TROOP_TIERS_I18N[lang] || TROOP_TIERS_I18N.en;
  return (
    dict[tier] ||
    TROOP_TIERS_I18N.en[tier] ||
    TROOP_TIERS_I18N.de[tier] || {
      title: `Tier ${tier}`,
      name: { slinger: `Slinger ${tier}`, clubman: `Clubman ${tier}`, dinorider: `Dino ${tier}` },
      shortName: { slinger: `Slinger ${tier}`, clubman: `Clubman ${tier}`, dinorider: `Dino ${tier}` },
    }
  );
}

const TROOP_TIER_SHORT_FORMAT: LangMap<(tier: number, roman: string, title: string) => { title: string; name: string; shortName: string }> = {
  de: (t, r, title) => ({ title, name: `Stufe ${t} · Kat. ${r} (${title})`, shortName: `St. ${t} (Kat. ${r})` }),
  en: (t, r, title) => ({ title, name: `Tier ${t} · Cat. ${r} (${title})`, shortName: `Lv. ${t} (Cat. ${r})` }),
  tr: (t, r, title) => ({ title, name: `Seviye ${t} · Kat. ${r} (${title})`, shortName: `Sv. ${t} (Kat. ${r})` }),
  fr: (t, r, title) => ({ title, name: `Rang ${t} · Cat. ${r} (${title})`, shortName: `Rg. ${t} (Cat. ${r})` }),
  pl: (t, r, title) => ({ title, name: `Ranga ${t} · Kat. ${r} (${title})`, shortName: `Rg. ${t} (Kat. ${r})` }),
  nl: (t, r, title) => ({ title, name: `Rang ${t} · Cat. ${r} (${title})`, shortName: `Rg. ${t} (Cat. ${r})` }),
  ko: (t, r, title) => ({ title, name: `${t}티어 · 등급 ${r} (${title})`, shortName: `T${t} (${r})` }),
  zh: (t, r, title) => ({ title, name: `${t}阶 · ${r}级 (${title})`, shortName: `T${t} (${r}阶)` }),
};

export function getTroopTierFlatDisplayMeta(
  tier: number,
  romanOrFallback: string | { title?: string } = 'I'
): { title: string; name: string; shortName: string } {
  const lang = getLanguage();
  const roman = typeof romanOrFallback === 'string' ? romanOrFallback : 'I';
  const raw = getTroopTierDisplayMeta(tier);
  const cleanTitle = raw.title.includes('·') ? raw.title.split('·')[1].trim() : raw.title;
  const fmt = TROOP_TIER_SHORT_FORMAT[lang] || TROOP_TIER_SHORT_FORMAT.en;
  return fmt(tier, roman, cleanTitle);
}

export function getTechDisplayMeta(techId?: string): { name: string; effect: string; detail: string } {
  const id = String(techId || '');
  const lang = getLanguage();
  const dict = TECH_I18N[lang] || TECH_I18N.en;
  return dict[id] || TECH_I18N.en[id] || TECH_I18N.de[id] || { name: id, effect: '', detail: '' };
}

export function getExpeditionRiskDisplayLabel(riskKey?: string): string {
  const key = String(riskKey || '');
  const lang = getLanguage();
  const dict = EXPEDITION_RISK_I18N[lang] || EXPEDITION_RISK_I18N.en;
  return dict[key] || EXPEDITION_RISK_I18N.en[key] || EXPEDITION_RISK_I18N.de[key] || key;
}

export function getExpeditionDisplayMeta(expId?: string): { name: string; desc: string } {
  const id = String(expId || '');
  const lang = getLanguage();
  const dict = EXPEDITIONS_I18N[lang] || EXPEDITIONS_I18N.en;
  return dict[id] || EXPEDITIONS_I18N.en[id] || EXPEDITIONS_I18N.de[id] || { name: id, desc: '' };
}

export function getVipLevelDisplayTitle(level: number): string {
  const lang = getLanguage();
  const dict = VIP_TITLES_I18N[lang] || VIP_TITLES_I18N.en;
  return dict[level] || VIP_TITLES_I18N.en[level] || VIP_TITLES_I18N.de[level] || `VIP ${level}`;
}

export function getDailyLoginDisplayMeta(day: number): { title: string; amount: string } {
  const lang = getLanguage();
  const dict = DAILY_LOGIN_I18N[lang] || DAILY_LOGIN_I18N.en;
  return dict[day] || DAILY_LOGIN_I18N.en[day] || DAILY_LOGIN_I18N.de[day] || { title: `Day ${day}`, amount: '' };
}
