import { type LanguageCode, getLanguage } from './i18n';
import { NODE_NAMES, NODE_RESOURCES } from './worldNodes';

type LangMap<T> = Record<LanguageCode, T>;

export interface DinoSpeciesLocalizedEntry {
  name: string;
  tier: string;
  habitat: string;
  desc: string;
  strengths: string[];
  /** Nennt die Heldenrolle, die gegen diese Art wirklich zählt (`counterRole` in dinoRules.ts), geprüft in tests/dinoCounter.test.ts. */
  weaknessTip: string;
}

export const DINO_SPECIES_I18N: LangMap<Record<string, DinoSpeciesLocalizedEntry>> = {
  de: {
    compsognathus: {
      name: 'Compsognathus-Schwarm',
      tier: 'Niedrig · Schwarm-Plünderer',
      habitat: 'Ufergebüsch & Aschefarn',
      desc: 'Winzige, blitzschnelle Aasfresser, die in großen Rudeln über Vorräte und unachtsame Sammler herfallen.',
      strengths: ['Hohe Ausweichrate im Unterholz', 'Greift in Überzahl an'],
      weaknessTip: 'Nahkampf-Helden sind im Vorteil: Sie zerschlagen den Schwarm, bevor er euch umzingelt.',
    },
    velociraptor: {
      name: 'Velociraptor-Rudel',
      tier: 'Mittel · Rudeljäger',
      habitat: 'Farn-Dickicht & Felsschluchten',
      desc: 'Hochintelligente Sichelklauen-Jäger. Sie umzingeln ihre Beute koordiniert und schlagen aus dem Hinterhalt zu.',
      strengths: ['Tödliche Krit-Treffer mit Sichelklauen', 'Umgeht ungeschützte Flanken'],
      weaknessTip: 'Tank-Helden sind im Vorteil: Sie fangen den ersten Sprungangriff ab.',
    },
    dilophosaurus: {
      name: 'Dilophosaurus',
      tier: 'Mittel · Giftspucker',
      habitat: 'Schwefelsümpfe & Flussdelta',
      desc: 'Spreizt seinen leuchtenden Halskragen und speit ätzendes Schwarzeis-Gift, das Rüstungen und Augen lähmt.',
      strengths: ['Fernkampf-Giftsäure über mittlere Distanz', 'Schwächt Verteidigung der Frontlinie'],
      weaknessTip: 'Fernkampf-Helden sind im Vorteil: Sie treffen ihn, bevor sein Gift sie erreicht.',
    },
    stegosaurus: {
      name: 'Stegosaurus-Koloss',
      tier: 'Mittel-Hoch · Gepanzerter Pflanzenfresser',
      habitat: 'Bernstein-Flussufer & Mammutsteppe',
      desc: 'Friedfertig, solange man ihm nicht zu nahe kommt. Sein mit vier Knochendornen bewehrter Thagomizer-Schwanz zertrümmert Felsen.',
      strengths: ['Massive Knochenplatten-Rüstung', 'Verheerender Rundum-Schwanzhieb'],
      weaknessTip: 'Fernkampf-Helden sind im Vorteil: Sie bleiben außer Reichweite seines Stachelschwanzes.',
    },
    triceratops: {
      name: 'Triceratops-Leitbulle',
      tier: 'Hoch · Sturm-Brecher',
      habitat: 'Basalt-Hochebene',
      desc: 'Ein gepanzerter Dreihorn-Koloss. Wenn er den Kopf senkt und losstürmt, hält keine einfache Holzpalisade stand.',
      strengths: ['Unaufhaltsamer Frontal-Ansturm', 'Nackenschild blockt frontale Geschosse'],
      weaknessTip: 'Nahkampf-Helden sind im Vorteil: Sie greifen von der Seite an, vorbei am Nackenschild.',
    },
    ankylosaurus: {
      name: 'Ankylosaurus-Panzerbestie',
      tier: 'Hoch · Lebende Festung',
      habitat: 'Obsidian-Geröllfelder',
      desc: 'Von Kopf bis Schwanzkeule in verschmolzene Basalt-Osteoderme gehüllt. Fast immun gegen gewöhnliche Pfeile und Schleudersteine.',
      strengths: ['Extrem hohe physische Schadensreduktion', 'Knochenbrecher-Schwanzkeule'],
      weaknessTip: 'Fernkampf-Helden sind im Vorteil: Sie zielen auf die Lücken im Panzer.',
    },
    spinosaurus: {
      name: 'Spinosaurus-Flusstyrann',
      tier: 'Sehr Hoch · Amphibischer Apex-Räuber',
      habitat: 'Heißes Krater-Flussdelta',
      desc: 'Überragt selbst den T-Rex an Länge. Sein glühend gezeichnetes Rückensegel durchschneidet den Dampf der heißen Quellen.',
      strengths: ['Doppelangriff mit Kiefer & Riesenklauen', 'Erhöhter Schaden im Wasser & Nebel'],
      weaknessTip: 'Tank-Helden sind im Vorteil: Sie halten seinem Doppelangriff stand.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Caldera-Alpha)',
      tier: 'Extrem · Legendärer Apex-Predator',
      habitat: 'Zentraler Obsidian-Kraterrand',
      desc: 'Der unangefochtene Herrscher aus Glut & Basalt. Sein Gebrüll lässt die Erde beben, während seine Kiefer selbst härtesten Obsidian zermalmen.',
      strengths: ['Brüll-Schockwelle senkt Truppenmoral', 'Tödlicher Rüstungsdurchschlag'],
      weaknessTip: 'Tank-Helden sind im Vorteil. Noch besser ist ein Trupp aus Nahkampf, Tank und Fernkampf.',
    },
  },
  en: {
    compsognathus: {
      name: 'Compsognathus Swarm',
      tier: 'Low · Swarm Scavenger',
      habitat: 'Riverbank Brush & Ash Ferns',
      desc: 'Tiny, lightning-fast scavengers that descend in large packs upon supplies and unwary gatherers.',
      strengths: ['High evasion in undergrowth', 'Attacks in overwhelming numbers'],
      weaknessTip: 'Melee heroes have the edge: they break up the swarm before it surrounds you.',
    },
    velociraptor: {
      name: 'Velociraptor Pack',
      tier: 'Medium · Pack Hunter',
      habitat: 'Fern Thickets & Rock Gorges',
      desc: 'Highly intelligent sickle-claw hunters. They surround their prey in coordination and strike from ambush.',
      strengths: ['Lethal critical strikes with sickle claws', 'Flanks unprotected backlines'],
      weaknessTip: 'Tank heroes have the edge: they absorb the first pounce.',
    },
    dilophosaurus: {
      name: 'Dilophosaurus',
      tier: 'Medium · Venom Spitter',
      habitat: 'Sulfur Swamps & River Delta',
      desc: 'Flaring its bright neck frill, it spits corrosive black-ash venom that blinds eyes and weakens armor.',
      strengths: ['Mid-range acidic venom spit', 'Weakens frontline defense'],
      weaknessTip: 'Ranged heroes have the edge: they hit it before its venom reaches them.',
    },
    stegosaurus: {
      name: 'Stegosaurus Colossus',
      tier: 'Medium-High · Armored Herbivore',
      habitat: 'Amber Riverbank & Mammoth Steppe',
      desc: 'Peaceful unless provoked. Its four-spiked thagomizer tail shatters solid rock.',
      strengths: ['Massive bone-plate armor', 'Devastating sweeping tail strike'],
      weaknessTip: 'Ranged heroes have the edge: they stay out of reach of its spiked tail.',
    },
    triceratops: {
      name: 'Triceratops Alpha Bull',
      tier: 'High · Charge Breaker',
      habitat: 'Basalt Plateau',
      desc: 'An armored three-horned behemoth. When it lowers its head and charges, no simple wooden palisade can hold.',
      strengths: ['Unstoppable frontal charge', 'Neck frill blocks frontal projectiles'],
      weaknessTip: 'Melee heroes have the edge: they strike from the side, past the neck frill.',
    },
    ankylosaurus: {
      name: 'Ankylosaurus Armored Beast',
      tier: 'High · Living Fortress',
      habitat: 'Obsidian Boulder Fields',
      desc: 'Clad from head to tail-club in fused basalt osteoderms. Nearly impervious to ordinary sling stones.',
      strengths: ['Extremely high physical damage reduction', 'Bone-shattering tail club'],
      weaknessTip: 'Ranged heroes have the edge: they aim for the gaps in its armor.',
    },
    spinosaurus: {
      name: 'Spinosaurus River Tyrant',
      tier: 'Very High · Amphibious Apex Predator',
      habitat: 'Steaming Crater River Delta',
      desc: 'Exceeds even the T-Rex in length. Its ember-marked dorsal sail cuts through the steam of hot springs.',
      strengths: ['Dual assault with jaws & giant claws', 'Increased damage in water & mist'],
      weaknessTip: 'Tank heroes have the edge: they withstand its double attack.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Caldera Alpha)',
      tier: 'Extreme · Legendary Apex Predator',
      habitat: 'Central Obsidian Crater Rim',
      desc: 'The undisputed ruler of Ember & Basalt. Its roar shakes the earth while its jaws crush even the hardest obsidian.',
      strengths: ['Roar shockwave lowers troop morale', 'Lethal armor penetration'],
      weaknessTip: 'Tank heroes have the edge. Even better is a squad of melee, tank and ranged.',
    },
  },
  tr: {
    compsognathus: {
      name: 'Compsognathus Sürüsü',
      tier: 'Düşük · Sürü Leşçili',
      habitat: 'Nehir Kıyısı Çalılıkları ve Kül Eğreltileri',
      desc: 'Büyük sürüler halinde erzaklara ve dikkatsiz toplayıcılara saldıran minik, şimşek hızında leşçiller.',
      strengths: ['Çalılıklarda yüksek kaçınma', 'Sayıca üstün saldırı'],
      weaknessTip: 'Yakın dövüş kahramanları avantajlı: Sürü sizi kuşatmadan onu dağıtırlar.',
    },
    velociraptor: {
      name: 'Velociraptor Sürüsü',
      tier: 'Orta · Sürü Avcısı',
      habitat: 'Eğrelti Çalılıkları ve Kaya Kanyonları',
      desc: 'Yüksek zekâlı orak pençeli avcılar. Avlarını koordineli şekilde kuşatır ve pusudan saldırırlar.',
      strengths: ['Orak pençelerle ölümcül kritik vuruşlar', 'Korunmasız kanatları kuşatır'],
      weaknessTip: 'Tank kahramanlar avantajlı: İlk sıçramayı karşılarlar.',
    },
    dilophosaurus: {
      name: 'Dilophosaurus',
      tier: 'Orta · Zehir Tüküren',
      habitat: 'Kükürt Bataklıkları ve Nehir Deltası',
      desc: 'Parlak boyun yakasını açar ve zırhları eriten yakıcı kara kül zehri tükürür.',
      strengths: ['Orta menzilli asitli zehir', 'Ön cephe savunmasını zayıflatır'],
      weaknessTip: 'Menzilli kahramanlar avantajlı: Zehri onlara ulaşmadan vururlar.',
    },
    stegosaurus: {
      name: 'Stegosaurus Devi',
      tier: 'Orta-Yüksek · Zırhlı Otçul',
      habitat: 'Kehribar Nehir Kıyısı ve Mamut Bozkırı',
      desc: 'Fazla yaklaşılmadıkça sakindir. Dört kemik dikenli kuyruğu kayaları bile parçalar.',
      strengths: ['Devasa kemik plaka zırhı', 'Yıkıcı dairesel kuyruk darbesi'],
      weaknessTip: 'Menzilli kahramanlar avantajlı: Dikenli kuyruğunun erişemeyeceği mesafede kalırlar.',
    },
    triceratops: {
      name: 'Triceratops Alfa Boğası',
      tier: 'Yüksek · Hücum Kıran',
      habitat: 'Bazalt Yaylası',
      desc: 'Zırhlı üç boynuzlu dev. Başını eğip hücuma geçtiğinde hiçbir ahşap çit dayanamaz.',
      strengths: ['Durdurulamaz cephe hücumu', 'Boyun kalkanı önden gelen mermileri engeller'],
      weaknessTip: 'Yakın dövüş kahramanları avantajlı: Boyun kalkanını aşıp yandan saldırırlar.',
    },
    ankylosaurus: {
      name: 'Ankylosaurus Zırhlı Canavarı',
      tier: 'Yüksek · Yaşayan Kale',
      habitat: 'Obsidyen Taşlık Alanları',
      desc: 'Baştan kuyruk topuzuna kadar kaynaşmış bazalt plakalarla kaplıdır. Sıradan sapan taşlarına neredeyse bağışıklıdır.',
      strengths: ['Son derece yüksek fiziksel hasar azaltma', 'Kemik kıran kuyruk topuzu'],
      weaknessTip: 'Menzilli kahramanlar avantajlı: Zırhındaki boşluklara nişan alırlar.',
    },
    spinosaurus: {
      name: 'Spinosaurus Nehir Tiranı',
      tier: 'Çok Yüksek · Amfibi Alfa Yırtıcı',
      habitat: 'Buharlı Krater Nehir Deltası',
      desc: 'Uzunlukta T-Rex’i bile aşar. Kor desenli sırt yelkeni sıcak kaynakların buharını yarar.',
      strengths: ['Çene ve dev pençelerle çifte saldırı', 'Su ve siste artırılmış hasar'],
      weaknessTip: 'Tank kahramanlar avantajlı: Çifte saldırısına dayanırlar.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Kaldera Alfası)',
      tier: 'Çok Yüksek · Efsanevi Alfa Yırtıcı',
      habitat: 'Merkez Obsidyen Krater Kıyısı',
      desc: 'Kor ve Bazalt’ın tartışmasız hükümdarı. Kükremesi yeri sarsar, çenesi en sert obsidyeni bile ezer.',
      strengths: ['Kükreme şok dalgası morali düşürür', 'Ölümcül zırh delme'],
      weaknessTip: 'Tank kahramanlar avantajlı. Daha da iyisi: yakın dövüş, tank ve menzilli kahramandan oluşan bir ekip.',
    },
  },
  fr: {
    compsognathus: {
      name: 'Essaim de Compsognathus',
      tier: 'Faible · Charognard en Meute',
      habitat: 'Buissons de Rive & Fougères de Cendres',
      desc: 'Minuscules charognards ultra-rapides qui fondent en nombre sur les provisions et les récolteurs imprudents.',
      strengths: ['Forte esquive dans les fourrés', 'Attaque en surnombre'],
      weaknessTip: 'Les héros de mêlée ont l’avantage : ils dispersent l’essaim avant qu’il ne vous encercle.',
    },
    velociraptor: {
      name: 'Meute de Vélociraptors',
      tier: 'Moyen · Chasseur en Meute',
      habitat: 'Fourrés de Fougères & Gorges Rocheuses',
      desc: 'Chasseurs très intelligents aux griffes en faucille. Ils encerclent leur proie et frappent en embuscade.',
      strengths: ['Coups critiques mortels', 'Contourne les flancs non protégés'],
      weaknessTip: 'Les héros Tank ont l’avantage : ils encaissent le premier bond.',
    },
    dilophosaurus: {
      name: 'Dilophosaure',
      tier: 'Moyen · Cracheur de Venin',
      habitat: 'Marais de Soufre & Delta',
      desc: 'Déploie sa collerette colorée et crache un venin corrosif qui aveugle et affaiblit les armures.',
      strengths: ['Jet de venin acide à moyenne portée', 'Affaiblit la défense de front'],
      weaknessTip: 'Les héros à distance ont l’avantage : ils le touchent avant que son venin ne les atteigne.',
    },
    stegosaurus: {
      name: 'Colosse Stégosaure',
      tier: 'Moyen-Élevé · Herbivore Cuirassé',
      habitat: 'Rive d’Ambre & Steppe des Mammouths',
      desc: 'Pacifique tant qu’on garde ses distances. Sa queue armée de quatre pointes osseuses brise la roche.',
      strengths: ['Armure massive de plaques osseuses', 'Coup de queue circulaire dévastateur'],
      weaknessTip: 'Les héros à distance ont l’avantage : ils restent hors de portée de sa queue à pointes.',
    },
    triceratops: {
      name: 'Tricératops Alpha',
      tier: 'Élevé · Briseur de Ligne',
      habitat: 'Plateau de Basalte',
      desc: 'Colosse cuirassé à trois cornes. Lorsqu’il baisse la tête et charge, aucune palissade en bois ne résiste.',
      strengths: ['Charge frontale imparable', 'Collerette osseuse bloquant les projectiles'],
      weaknessTip: 'Les héros de mêlée ont l’avantage : ils frappent par le flanc, à côté de la collerette.',
    },
    ankylosaurus: {
      name: 'Ankylosaure Cuirassé',
      tier: 'Élevé · Forteresse Vivante',
      habitat: 'Champs d’Éboulis d’Obsidienne',
      desc: 'Recouvert de plaques d’os et de basalte de la tête à la massue caudale. Presque insensible aux pierres de fronde.',
      strengths: ['Réduction extrême des dégâts physiques', 'Queue-massue briseuse d’os'],
      weaknessTip: 'Les héros à distance ont l’avantage : ils visent les failles de sa carapace.',
    },
    spinosaurus: {
      name: 'Spinosaure Tyran des Rivières',
      tier: 'Très Élevé · Prédateur Apex Amphibie',
      habitat: 'Delta Fumant du Cratère',
      desc: 'Dépasse même le T-Rex en longueur. Sa voile dorsale marquée de braise fend la vapeur des sources chaudes.',
      strengths: ['Double attaque mâchoires & griffes géantes', 'Dégâts accrus dans l’eau et la brume'],
      weaknessTip: 'Les héros Tank ont l’avantage : ils résistent à sa double attaque.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Alpha de la Caldeira)',
      tier: 'Extrême · Prédateur Apex Légendaire',
      habitat: 'Bord du Cratère d’Obsidienne Central',
      desc: 'Le souverain incontesté de Braise & Basalte. Son rugissement fait trembler la terre et ses mâchoires broient l’obsidienne.',
      strengths: ['Onde de choc réduisant le moral', 'Pénétration d’armure mortelle'],
      weaknessTip: 'Les héros Tank ont l’avantage. Mieux encore : une escouade mêlée, Tank et distance.',
    },
  },
  pl: {
    compsognathus: {
      name: 'Rój Kompsognatów',
      tier: 'Niski · Padlinożerca Stadny',
      habitat: 'Zarośla Nadrzeczne i Popielne Paprocie',
      desc: 'Maleńkie, błyskawiczne padlinożerce, które wielkimi stadami napadają na zapasy i nieostrożnych zbieraczy.',
      strengths: ['Wysoki unik w zaroślach', 'Atakuje w przewadze liczebnej'],
      weaknessTip: 'Przewagę mają bohaterowie walczący w zwarciu: rozbijają rój, zanim was otoczy.',
    },
    velociraptor: {
      name: 'Wataha Welociraptorów',
      tier: 'Średni · Drapieżnik Stadny',
      habitat: 'Gęstwiny Paproci i Skalne Wąwozy',
      desc: 'Wyjątkowo inteligentni łowcy ze szponami. Otaczają ofiarę i uderzają z zasadzki.',
      strengths: ['Śmiercionośne trafienia krytyczne', 'Okrąża niechronione flanki'],
      weaknessTip: 'Przewagę mają bohaterowie typu Tank: przyjmują na siebie pierwszy skok.',
    },
    dilophosaurus: {
      name: 'Dilofozaur',
      tier: 'Średni · Plujec Jadem',
      habitat: 'Siarkowe Bagna i Delta Rzeki',
      desc: 'Rozkłada jaskrawy kołnierz i pluje żrącym jadem, który oślepia i osłabia pancerze.',
      strengths: ['Kwasowy jad na średni dystans', 'Osłabia obronę pierwszej linii'],
      weaknessTip: 'Przewagę mają bohaterowie dystansowi: trafiają go, zanim dosięgnie ich jad.',
    },
    stegosaurus: {
      name: 'Kolos Stegozaur',
      tier: 'Średnio-Wysoki · Opancerzony Roślinożerca',
      habitat: 'Brzeg Bursztynowej Rzeki i Step Mamutów',
      desc: 'Spokojny, dopóki nie podejdzie się zbyt blisko. Jego ogon z czterema kolcami kruszy skały.',
      strengths: ['Potężny pancerz z płyt kostnych', 'Niszczycielskie uderzenie ogonem'],
      weaknessTip: 'Przewagę mają bohaterowie dystansowi: pozostają poza zasięgiem kolczastego ogona.',
    },
    triceratops: {
      name: 'Triceratops Alfa',
      tier: 'Wysoki · Łamacz Szeregów',
      habitat: 'Bazaltowy Płaskowyż',
      desc: 'Opancerzony trójrożny kolos. Gdy pochyli głowę i ruszy do szarży, żadna drewniana palisada nie wytrzyma.',
      strengths: ['Niepowstrzymana szarża czołowa', 'Kryza chroni przed pociskami z przodu'],
      weaknessTip: 'Przewagę mają bohaterowie walczący w zwarciu: atakują z boku, omijając kryzę.',
    },
    ankylosaurus: {
      name: 'Opancerzony Ankylozaur',
      tier: 'Wysoki · Żywa Forteca',
      habitat: 'Obsydianowe Rumowiska',
      desc: 'Od głowy po maczugę ogonową pokryty zrośniętymi płytami. Niemal niewrażliwy na zwykłe kamienie z procy.',
      strengths: ['Ekstremalna redukcja obrażeń fizycznych', 'Łamiąca kości maczuga ogonowa'],
      weaknessTip: 'Przewagę mają bohaterowie dystansowi: celują w szczeliny pancerza.',
    },
    spinosaurus: {
      name: 'Spinozaur Rzeczny Tyran',
      tier: 'Bardzo Wysoki · Ziemnowodny Drapieżnik Apex',
      habitat: 'Parująca Delta Krateru',
      desc: 'Przewyższa długością nawet T-Rexa. Jego żarzący się żagiel grzbietowy przecina opary gorących źródeł.',
      strengths: ['Podwójny atak szczękami i szponami', 'Większe obrażenia w wodzie i mgle'],
      weaknessTip: 'Przewagę mają bohaterowie typu Tank: wytrzymują jego podwójny atak.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Alfa Kaldery)',
      tier: 'Ekstremalny · Legendarny Drapieżnik Apex',
      habitat: 'Krawędź Centralnego Krateru Obsydianu',
      desc: 'Niekwestionowany władca Żaru i Bazaltu. Jego ryk wstrząsa ziemią, a szczęki kruszą najtwardszy obsydian.',
      strengths: ['Ryk obniża morale wojsk', 'Śmiercionośne przebicie pancerza'],
      weaknessTip: 'Przewagę mają bohaterowie typu Tank. Jeszcze lepszy jest oddział: zwarcie, Tank i dystans.',
    },
  },
  nl: {
    compsognathus: {
      name: 'Compsognathus-Zwerm',
      tier: 'Laag · Zwerm-Aaseter',
      habitat: 'Oeverstruiken & Asvarens',
      desc: 'Piepkleine, bliksemsnelle aaseters die in grote roedels op voorraden en onoplettende verzamelaars duiken.',
      strengths: ['Hoge ontwijkkans in kreupelhout', 'Valt in overmacht aan'],
      weaknessTip: 'Helden voor nabijgevecht zijn in het voordeel: ze slaan de zwerm uiteen voordat hij jullie omsingelt.',
    },
    velociraptor: {
      name: 'Velociraptor-Roedel',
      tier: 'Gemiddeld · Roedeljager',
      habitat: 'Varenstruikgewas & Rotskloven',
      desc: 'Hoogintelligente sikkelklauw-jagers. Ze omsingelen hun prooi gecoördineerd en slaan vanuit een hinderlaag toe.',
      strengths: ['Dodelijke kritieke treffers met sikkelklauwen', 'Omzeilt onbeschermde flanken'],
      weaknessTip: 'Tank-helden zijn in het voordeel: ze vangen de eerste sprong op.',
    },
    dilophosaurus: {
      name: 'Dilophosaurus',
      tier: 'Gemiddeld · Gifspuwer',
      habitat: 'Zwavelmoerassen & Rivierdelta',
      desc: 'Spreidt zijn felgekleurde halskraag en spuwt bijtend gif dat pantsers aantast en ogen verblindt.',
      strengths: ['Afstandsgifzuur op middellange afstand', 'Verzwakt verdediging van de frontlinie'],
      weaknessTip: 'Afstandshelden zijn in het voordeel: ze raken hem voordat zijn gif hen bereikt.',
    },
    stegosaurus: {
      name: 'Stegosaurus-Kolos',
      tier: 'Gemiddeld-Hoog · Gepantserde Planteneter',
      habitat: 'Barnsteen-Rivieroever & Mammoetsteppe',
      desc: 'Vreedzaam zolang je afstand houdt. Zijn met vier bottendoorns bewapende staart verbrijzelt rotsen.',
      strengths: ['Massief bottenplaatpantser', 'Verwoestende staartslag rondom'],
      weaknessTip: 'Afstandshelden zijn in het voordeel: ze blijven buiten bereik van zijn stekelstaart.',
    },
    triceratops: {
      name: 'Triceratops-Alfabul',
      tier: 'Hoog · Stormbreker',
      habitat: 'Basalt-Hoogvlakte',
      desc: 'Een gepantserde driehoornkolos. Wanneer hij zijn kop laat zakken en stormt, houdt geen enkele houten palissade stand.',
      strengths: ['Onstuitbare frontale stormloop', 'Nekschild blokkeert frontale projectielen'],
      weaknessTip: 'Helden voor nabijgevecht zijn in het voordeel: ze vallen van opzij aan, langs het nekschild.',
    },
    ankylosaurus: {
      name: 'Ankylosaurus-Pantserbeest',
      tier: 'Hoog · Levende Vesting',
      habitat: 'Obsidiaan-Puinvelden',
      desc: 'Van kop tot staartknuppel gehuld in versmolten basaltplaten. Bijna immuun voor gewone slingerstenen.',
      strengths: ['Extreem hoge fysieke schadereductie', 'Bottenbrekende staartknuppel'],
      weaknessTip: 'Afstandshelden zijn in het voordeel: ze mikken op de gaten in zijn pantser.',
    },
    spinosaurus: {
      name: 'Spinosaurus-Riviertiran',
      tier: 'Zeer Hoog · Amfibische Apex-Roofdier',
      habitat: 'Stomende Krater-Rivierdelta',
      desc: 'Overtreft zelfs de T-Rex in lengte. Zijn gloeiend getekende rugzeil snijdt door de stoom van de warmwaterbronnen.',
      strengths: ['Dubbele aanval met kaken & reuzenklauwen', 'Verhoogde schade in water & mist'],
      weaknessTip: 'Tank-helden zijn in het voordeel: ze houden stand tegen zijn dubbele aanval.',
    },
    tyrannosaurus: {
      name: 'Tyrannosaurus Rex (Caldera-Alfa)',
      tier: 'Extreem · Legendarische Apex-Predator',
      habitat: 'Centrale Obsidiaan-Kraterrand',
      desc: 'De onbetwiste heerser van Gloed & Basalt. Zijn gebrul doet de aarde beven terwijl zijn kaken zelfs het hardste obsidiaan vermorzelen.',
      strengths: ['Brul-schokgolf verlaagt troepenmoraal', 'Dodelijke pantserdoorboring'],
      weaknessTip: 'Tank-helden zijn in het voordeel. Nog beter is een ploeg met nabijgevecht, Tank en afstand.',
    },
  },
  ko: {
    compsognathus: {
      name: '콤프소그나투스 무리',
      tier: '낮음 · 무리 청소부',
      habitat: '강변 수풀 & 화산재 양치류',
      desc: '거대한 무리를 지어 보급품과 방심한 채집꾼을 덮치는 작고 번개처럼 빠른 청소부 공룡입니다.',
      strengths: ['수풀 속에서 높은 회피율', '수적 우세로 공격'],
      weaknessTip: '근접 영웅이 유리합니다. 무리가 포위하기 전에 흩어 놓습니다.',
    },
    velociraptor: {
      name: '벨로시랩터 무리',
      tier: '보통 · 무리 사냥꾼',
      habitat: '양치류 덤불 & 바위 협곡',
      desc: '지능이 매우 높은 갈고리 발톱 사냥꾼입니다. 먹잇감을 조직적으로 포위하고 매복 공격을 가합니다.',
      strengths: ['갈고리 발톱을 이용한 치명타 공격', '방어가 취약한 측면 우회'],
      weaknessTip: '탱커 영웅이 유리합니다. 첫 도약 공격을 막아냅니다.',
    },
    dilophosaurus: {
      name: '딜로포사우루스',
      tier: '보통 · 독액 분사자',
      habitat: '유황 늪지대 & 강 삼각주',
      desc: '화려한 목 주름을 펼치고 갑옷을 부식시키며 시야를 마비시키는 강산성 독액을 뿜어냅니다.',
      strengths: ['중거리 산성 독액 공격', '전열의 방어력 약화'],
      weaknessTip: '원거리 영웅이 유리합니다. 독이 닿기 전에 먼저 맞힙니다.',
    },
    stegosaurus: {
      name: '스테고사우루스 거수',
      tier: '중상 · 중장갑 초식공룡',
      habitat: '호박석 강가 & 매머드 초원',
      desc: '가까이 다가가지 않으면 온순합니다. 네 개의 골침이 달린 꼬리를 휘두르면 바위도 박살 납니다.',
      strengths: ['거대한 골판 갑옷', '파괴적인 회전 꼬리 치기'],
      weaknessTip: '원거리 영웅이 유리합니다. 가시 꼬리가 닿지 않는 거리를 유지합니다.',
    },
    triceratops: {
      name: '트리케라톱스 우두머리',
      tier: '높음 · 돌격 파괴자',
      habitat: '현무암 고원',
      desc: '세 개의 뿔을 지닌 중장갑 거수입니다. 머리를 숙이고 돌진하면 평범한 나무 방벽은 버틸 수 없습니다.',
      strengths: ['막을 수 없는 정면 돌진', '목 방패로 정면 투사체 방어'],
      weaknessTip: '근접 영웅이 유리합니다. 목 방패를 피해 측면에서 공격합니다.',
    },
    ankylosaurus: {
      name: '안킬로사우루스 철갑야수',
      tier: '높음 · 살아있는 요새',
      habitat: '흑요석 자갈 지대',
      desc: '머리부터 꼬리 곤봉까지 융합된 현무암 골판으로 덮여 있습니다. 일반 투석 공격에는 거의 피해를 입지 않습니다.',
      strengths: ['극도로 높은 물리 피해 감소', '뼈를 부수는 꼬리 곤봉'],
      weaknessTip: '원거리 영웅이 유리합니다. 갑옷의 틈을 노립니다.',
    },
    spinosaurus: {
      name: '스피노사우루스 강의 폭군',
      tier: '매우 높음 · 수륙양용 최상위 포식자',
      habitat: '증기 피어오르는 분화구 삼각주',
      desc: '몸길이에서 티라노사우루스조차 능가합니다. 잉걸불 무늬 등돛이 온천의 수증기를 가릅니다.',
      strengths: ['턱과 거대한 발톱의 이중 공격', '물가와 안개 속에서 피해량 증가'],
      weaknessTip: '탱커 영웅이 유리합니다. 이중 공격을 버텨 냅니다.',
    },
    tyrannosaurus: {
      name: '티라노사우루스 렉스 (칼데라 알파)',
      tier: '극한 · 전설적인 최상위 포식자',
      habitat: '중앙 흑요석 분화구 가장자리',
      desc: '잉걸불과 현무암의 절대 군주입니다. 포효만으로 대지를 뒤흔들며 턱으로 가장 단단한 흑요석마저 부숴버립니다.',
      strengths: ['포효 충격파로 부대 사기 저하', '치명적인 방어구 관통'],
      weaknessTip: '탱커 영웅이 유리합니다. 근접, 탱커, 원거리가 모두 있는 부대라면 더 좋습니다.',
    },
  },
  zh: {
    compsognathus: {
      name: '美颌龙群',
      tier: '低 · 群居食腐者',
      habitat: '河岸灌木与灰烬蕨丛',
      desc: '体型微小却快如闪电的食腐恐龙，常成群结队扑向物资与疏忽的采集者。',
      strengths: ['在灌木丛中闪避率极高', '以数量优势围攻'],
      weaknessTip: '近战英雄占优势：能在龙群包围你们之前将其击散。',
    },
    velociraptor: {
      name: '迅猛龙群',
      tier: '中 · 群猎杀手',
      habitat: '蕨类密林与岩石峡谷',
      desc: '智力极高的镰刀爪猎手。它们会协同包围猎物，并从伏击中发动致命突袭。',
      strengths: ['镰刀利爪造成致命暴击', '绕击未受保护的侧翼'],
      weaknessTip: '坦克英雄占优势：能挡下第一次扑击。',
    },
    dilophosaurus: {
      name: '双脊龙',
      tier: '中 · 喷毒猎手',
      habitat: '硫磺沼泽与河口三角洲',
      desc: '展开鲜艳的颈褶，喷射腐蚀性的黑灰毒液，麻痹双目并腐蚀护甲。',
      strengths: ['中距离酸性毒液喷射', '削弱前排防御力'],
      weaknessTip: '远程英雄占优势：能在毒液喷到之前先命中它。',
    },
    stegosaurus: {
      name: '剑龙巨兽',
      tier: '中高 · 重甲草食巨兽',
      habitat: '琥珀河畔与猛犸荒原',
      desc: '只要不靠得太近便十分温顺。它那长着四根骨刺的钉尾一击便可击碎岩石。',
      strengths: ['厚重的骨板护甲', '毁灭性的横扫尾击'],
      weaknessTip: '远程英雄占优势：能待在它带刺尾巴的攻击范围之外。',
    },
    triceratops: {
      name: '三角龙首领',
      tier: '高 · 冲锋破阵兽',
      habitat: '玄武岩高原',
      desc: '披甲三脚巨兽。当它低下头颅发起冲锋时，普通的木制栅栏根本无法阻挡。',
      strengths: ['势不可挡的正面冲锋', '颈盾可格挡正面飞弹'],
      weaknessTip: '近战英雄占优势：能绕开颈盾从侧面攻击。',
    },
    ankylosaurus: {
      name: '甲龙重甲巨兽',
      tier: '高 · 移动堡垒',
      habitat: '黑曜石碎石滩',
      desc: '从头到尾锤都包裹在熔合的玄武岩骨板中，几乎免疫普通的投石攻击。',
      strengths: ['极高的物理伤害减免', '碎骨尾锤重击'],
      weaknessTip: '远程英雄占优势：能瞄准护甲的缝隙。',
    },
    spinosaurus: {
      name: '棘龙河谷暴君',
      tier: '极高 · 水陆两栖巅峰掠食者',
      habitat: '蒸汽弥漫的火山口三角洲',
      desc: '体长甚至超过霸王龙。它那带有余烬纹路的背帆划破温泉的水雾。',
      strengths: ['巨颚与利爪双重猛击', '在水域与迷雾中伤害提升'],
      weaknessTip: '坦克英雄占优势：能扛住它的双重攻击。',
    },
    tyrannosaurus: {
      name: '霸王龙（火山口阿尔法）',
      tier: '极危 · 传奇巅峰掠食者',
      habitat: '中央黑曜石火山口边缘',
      desc: '余烬与玄武岩之地无可争议的霸主。它的咆哮令大地颤抖，巨颚甚至能咬碎最坚硬的黑曜石。',
      strengths: ['咆哮冲击波降低部队士气', '致命的护甲穿透'],
      weaknessTip: '坦克英雄占优势。近战、坦克、远程齐全的队伍更好。',
    },
  },
};

export const WORLD_NODES_FIXED_I18N: LangMap<Record<string, { name: string; desc: string }>> = {
  de: {
    w_wood1: { name: 'Verkohlter Mammutbaum-Hain', desc: 'Trockenes, harzreiches Hartholz am Rand der Ascheebene.' },
    w_stone1: { name: 'Basalt-Bruchkante', desc: 'Freiliegende Basaltsäulen, ideal für den schnellen Abbau.' },
    w_meat1: { name: 'Stegosaurier-Weidegrund', desc: 'Ergiebige Jagdgründe am flachen Flusslauf.' },
    w_fur1: { name: 'Nebel-Mammutpfad', desc: 'Dichte Urzeitfelle in den kühlen Hochland-Schluchten.' },
    w_wood2: { name: 'Versteinerter Urwald', desc: 'Riesige Stämme mit enormer Holzdichte.' },
    w_stone2: { name: 'Obsidian-Ader', desc: 'Tiefschwarzes Vulkanglas direkt unter der Kruste.' },
    w_meat2: { name: 'Raptoren-Jagdrevier', desc: 'Gefährliches, aber extrem fleischreiches Revier.' },
    w_fur2: { name: 'Altwinter-Felllager', desc: 'Verlassenes Jägerlager voller schwerer Winterfelle.' },
  },
  en: {
    w_wood1: { name: 'Charred Mammoth-Tree Grove', desc: 'Dry, resin-rich hardwood at the edge of the ash plains.' },
    w_stone1: { name: 'Basalt Fault Ridge', desc: 'Exposed basalt columns, ideal for rapid quarrying.' },
    w_meat1: { name: 'Stegosaur Grazing Grounds', desc: 'Rich hunting grounds along the shallow river.' },
    w_fur1: { name: 'Misty Mammoth Trail', desc: 'Thick primeval pelts in the cool highland gorges.' },
    w_wood2: { name: 'Petrified Primeval Forest', desc: 'Massive trunks with extraordinary timber density.' },
    w_stone2: { name: 'Obsidian Vein', desc: 'Pitch-black volcanic glass right beneath the crust.' },
    w_meat2: { name: 'Raptor Hunting Grounds', desc: 'Dangerous territory teeming with primeval game.' },
    w_fur2: { name: 'Old-Winter Pelt Cache', desc: 'Abandoned hunter camp stacked with heavy winter furs.' },
  },
  tr: {
    w_wood1: { name: 'Kavrulmuş Mamut Ağacı Korusu', desc: 'Kül ovasının kıyısında kuru, reçineli sert odun.' },
    w_stone1: { name: 'Bazalt Kırık Hattı', desc: 'Hızlı taş çıkarma için ideal açık bazalt sütunları.' },
    w_meat1: { name: 'Stegosaur Otlakları', desc: 'Sığ nehir boyunca verimli av alanları.' },
    w_fur1: { name: 'Sisli Mamut Patikası', desc: 'Serin yayla kanyonlarında kalın tarih öncesi kürkler.' },
    w_wood2: { name: 'Taşlaşmış Tarih Öncesi Orman', desc: 'Muazzam odun yoğunluğuna sahip dev gövdeler.' },
    w_stone2: { name: 'Obsidyen Damarı', desc: 'Kabuğun hemen altında simsiyah volkanik cam.' },
    w_meat2: { name: 'Raptor Av Bölgesi', desc: 'Tehlikeli ama et açısından son derece zengin bölge.' },
    w_fur2: { name: 'Eski Kış Kürk Deposu', desc: 'Ağır kış kürkleriyle dolu terk edilmiş avcı kampı.' },
  },
  fr: {
    w_wood1: { name: 'Bosquet de Séquoias Calcinés', desc: 'Bois dur sec et résineux au bord de la plaine de cendres.' },
    w_stone1: { name: 'Crête de Basalte', desc: 'Colonnes de basalte exposées, idéales pour une extraction rapide.' },
    w_meat1: { name: 'Pâturage des Stégosaures', desc: 'Terrains de chasse fertiles le long du cours d’eau.' },
    w_fur1: { name: 'Sentier Brumeux des Mammouths', desc: 'Épaisses fourrures dans les gorges fraîches des hautes terres.' },
    w_wood2: { name: 'Forêt Primaire Pétrifiée', desc: 'Troncs géants d’une densité de bois exceptionnelle.' },
    w_stone2: { name: 'Veine d’Obsidienne', desc: 'Verre volcanique noir profond juste sous la croûte.' },
    w_meat2: { name: 'Territoire de Chasse des Raptors', desc: 'Zone dangereuse mais extrêmement riche en gibier.' },
    w_fur2: { name: 'Cache de Fourrures d’Hiver', desc: 'Camp de chasseurs abandonné rempli de lourdes fourrures.' },
  },
  pl: {
    w_wood1: { name: 'Zwęglony Gaj Mamutowców', desc: 'Suche, żywiczne twarde drewno na skraju popielnej równiny.' },
    w_stone1: { name: 'Bazaltowy Uskok', desc: 'Odsłonięte kolumny bazaltowe, idealne do szybkiego wydobycia.' },
    w_meat1: { name: 'Pastwisko Stegozaurów', desc: 'Bogate tereny łowieckie wzdłuż płytkiej rzeki.' },
    w_fur1: { name: 'Mglisty Szlak Mamutów', desc: 'Grube prehistoryczne futra w chłodnych górskich wąwozach.' },
    w_wood2: { name: 'Skamieniała Puszcza', desc: 'Olbrzymie pnie o niezwykłej gęstości drewna.' },
    w_stone2: { name: 'Żyła Obsydianu', desc: 'Kruczoczarne szkło wulkaniczne tuż pod skorupą.' },
    w_meat2: { name: 'Rewir Łowiecki Raptorów', desc: 'Niebezpieczny, ale niezwykle bogaty w mięso teren.' },
    w_fur2: { name: 'Zimowy Skład Futer', desc: 'Opuszczony obóz myśliwych pełen ciężkich zimowych futer.' },
  },
  nl: {
    w_wood1: { name: 'Verkoolde Mammoetbomenbos', desc: 'Droog, harsrijk hardhout aan de rand van de asvlakte.' },
    w_stone1: { name: 'Basaltbreukrand', desc: 'Blootliggende basaltzuilen, ideaal voor snelle winning.' },
    w_meat1: { name: 'Stegosaurus-Weidegrond', desc: 'Rijke jachtgronden langs de ondiepe rivierloop.' },
    w_fur1: { name: 'Mistig Mammoetpad', desc: 'Dikke oervachten in de koele hooglandkloven.' },
    w_wood2: { name: 'Versteend Oerwoud', desc: 'Enorme stammen met buitengewone houtdichtheid.' },
    w_stone2: { name: 'Obsidiaanader', desc: 'Diepzwart vulkaanglas direct onder de korst.' },
    w_meat2: { name: 'Raptor-Jachtgebied', desc: 'Gevaarlijk maar extreem vleesrijk territorium.' },
    w_fur2: { name: 'Oudwinter-Bontopslag', desc: 'Verlaten jagerskamp vol zware wintervachten.' },
  },
  ko: {
    w_wood1: { name: '검게 탄 거목 숲', desc: '화산재 평원 가장자리의 건조하고 송진이 풍부한 단단한 목재입니다.' },
    w_stone1: { name: '현무암 단층 지대', desc: '빠른 채굴에 적합한 노출된 현무암 기둥입니다.' },
    w_meat1: { name: '스테고사우루스 방목지', desc: '얕은 강줄기를 따라 펼쳐진 풍요로운 사냥터입니다.' },
    w_fur1: { name: '안개 낀 매머드 길', desc: '서늘한 고원 협곡에서 얻을 수 있는 두꺼운 원시 모피입니다.' },
    w_wood2: { name: '규화목 원시림', desc: '목재 밀도가 엄청난 거대한 나무줄기입니다.' },
    w_stone2: { name: '흑요석 광맥', desc: '지각 바로 아래에 묻힌 칠흑 같은 화산 유리입니다.' },
    w_meat2: { name: '랩터 사냥 영역', desc: '위험하지만 고기가 매우 풍부한 사냥터입니다.' },
    w_fur2: { name: '겨울 모피 저장소', desc: '두꺼운 겨울 모피로 가득한 버려진 사냥꾼 야영지입니다.' },
  },
  zh: {
    w_wood1: { name: '焦黑巨木林', desc: '灰烬平原边缘干燥且富含树脂的坚硬木材。' },
    w_stone1: { name: '玄武岩断层带', desc: '裸露的玄武岩柱，非常适合快速开采。' },
    w_meat1: { name: '剑龙牧场', desc: '浅滩河畔富饶的狩猎场。' },
    w_fur1: { name: '迷雾猛犸古道', desc: '阴凉高地峡谷中厚实的远古毛皮。' },
    w_wood2: { name: '石化原始森林', desc: '木材密度极高的参天巨木。' },
    w_stone2: { name: '黑曜石矿脉', desc: '地壳浅层下漆黑深邃的火山琉璃。' },
    w_meat2: { name: '迅猛龙猎场', desc: '危机四伏但肉食资源极其丰富的领地。' },
    w_fur2: { name: '寒冬毛皮营地', desc: '堆满厚重冬皮的废弃猎人营地。' },
  },
};

export const WORLD_NODE_TEMPLATES_I18N: LangMap<Record<string, { names: string[]; desc: string }>> = {
  de: {
    wood: {
      names: NODE_NAMES.wood,
      desc: 'Harzreiches Urzeitholz am Rand der Vulkanschlucht.',
    },
    stone: {
      names: NODE_NAMES.stone,
      desc: 'Massiver Basalt und scharfkantiges Vulkangestein.',
    },
    meat: {
      names: NODE_NAMES.meat,
      desc: 'Wildreiche Jagdgründe in der Urzeit-Wildnis.',
    },
    fur: {
      names: NODE_NAMES.fur,
      desc: 'Wärmende Urzeitfelle aus den kühlen Höhenlagen.',
    },
  },
  en: {
    wood: {
      names: ['Ash-Pine Grove', 'Charred Mammoth-Tree Grove', 'Thornwood Thicket', 'Petrified Primeval Forest', 'Embercore Rootwood'],
      desc: 'Resin-rich primeval timber at the edge of the volcanic gorge.',
    },
    stone: {
      names: ['Basalt Boulders', 'Basalt Fault Ridge', 'Greyrock Quarry', 'Obsidian Vein', 'Magmacore Basalt Cliff'],
      desc: 'Solid basalt and razor-sharp volcanic stone.',
    },
    meat: {
      names: ['Riverbank Hunting Ground', 'Stegosaur Grazing Grounds', 'Giant Stag Ford', 'Raptor Hunting Grounds', 'Primeval Mammoth Waterhole'],
      desc: 'Game-rich hunting grounds in the primeval wilderness.',
    },
    fur: {
      names: ['Highland Pelt Trail', 'Misty Mammoth Trail', 'Sabertooth Cave Rim', 'Old-Winter Pelt Cache', 'Royal Mammoth Resting Ground'],
      desc: 'Warm primeval pelts from the cool highland ridges.',
    },
  },
  tr: {
    wood: {
      names: ['Kül Çamı Korusu', 'Kavrulmuş Mamut Ağacı Korusu', 'Dikenli Ağaç Çalılığı', 'Taşlaşmış Tarih Öncesi Orman', 'Kor Çekirdek Kök Ormanı'],
      desc: 'Volkan kanyonunun kıyısında reçineli tarih öncesi kereste.',
    },
    stone: {
      names: ['Bazalt Kayaları', 'Bazalt Kırık Hattı', 'Bozkaya Taş Ocağı', 'Obsidyen Damarı', 'Magma Çekirdekli Bazalt Yamacı'],
      desc: 'Masif bazalt ve keskin volkanik kaya.',
    },
    meat: {
      names: ['Nehir Kıyısı Avlağı', 'Stegosaur Otlakları', 'Dev Geyik Geçidi', 'Raptor Av Bölgesi', 'Tarih Öncesi Mamut Sulak Alanı'],
      desc: 'Tarih öncesi vahşi doğada av hayvanlarıyla dolu avlaklar.',
    },
    fur: {
      names: ['Yayla Kürk Patikası', 'Sisli Mamut Patikası', 'Kılıçdiş Mağara Kıyısı', 'Eski Kış Kürk Deposu', 'Kral Mamut Dinlenme Alanı'],
      desc: 'Serin yayla sırtlarından sıcak tutan tarih öncesi kürkler.',
    },
  },
  fr: {
    wood: {
      names: ['Bosquet de Pins de Cendres', 'Bosquet de Séquoias Calcinés', 'Fourré de Bois-Épine', 'Forêt Primaire Pétrifiée', 'Forêt de Racines Cœur-de-Braise'],
      desc: 'Bois préhistorique résineux au bord de la gorge volcanique.',
    },
    stone: {
      names: ['Blocs de Basalte', 'Crête de Basalte', 'Carrière de Rochegrise', 'Veine d’Obsidienne', 'Falaise de Basalte Magmatique'],
      desc: 'Basalte massif et roche volcanique tranchante.',
    },
    meat: {
      names: ['Terrain de Chasse Riverain', 'Pâturage des Stégosaures', 'Gué du Cerf Géant', 'Territoire de Chasse des Raptors', 'Point d’Eau des Mammouths'],
      desc: 'Terrains de chasse giboyeux dans les terres sauvages.',
    },
    fur: {
      names: ['Piste des Hautes Terres', 'Sentier Brumeux des Mammouths', 'Bord de Grotte Dents-de-Sabre', 'Cache de Fourrures d’Hiver', 'Halte du Mammouth Royal'],
      desc: 'Fourrures préhistoriques chaudes provenant des hauteurs fraîches.',
    },
  },
  pl: {
    wood: {
      names: ['Gaj Popielnej Sosny', 'Zwęglony Gaj Mamutowców', 'Gąszcz Ciernistego Drewna', 'Skamieniała Puszcza', 'Las Korzeni Żarowego Rdzenia'],
      desc: 'Żywiczne prehistoryczne drewno na skraju wulkanicznego wąwozu.',
    },
    stone: {
      names: ['Głazy Bazaltowe', 'Bazaltowy Uskok', 'Kamieniołom Szarej Skały', 'Żyła Obsydianu', 'Magmowy Klif Bazaltowy'],
      desc: 'Masywny bazalt i ostra skała wulkaniczna.',
    },
    meat: {
      names: ['Nadrzeczne Łowisko', 'Pastwisko Stegozaurów', 'Bród Wielkiego Jelenia', 'Rewir Łowiecki Raptorów', 'Wodopój Mamutów'],
      desc: 'Bogate w zwierzynę tereny łowieckie w dziczy.',
    },
    fur: {
      names: ['Górski Szlak Futer', 'Mglisty Szlak Mamutów', 'Skraj Jaskini Szablozębnych', 'Zimowy Skład Futer', 'Legowisko Królewskiego Mamuta'],
      desc: 'Ciepłe prehistoryczne futra z chłodnych wyżyn.',
    },
  },
  nl: {
    wood: {
      names: ['Asdennenbos', 'Verkoolde Mammoetbomenbos', 'Doornhoutstruikgewas', 'Versteend Oerwoud', 'Gloedkern-Wortelwoud'],
      desc: 'Harsrijk oerhout aan de rand van de vulkaankloof.',
    },
    stone: {
      names: ['Basaltkeien', 'Basaltbreukrand', 'Grijsrots-Steengroeve', 'Obsidiaanader', 'Magmakern-Basaltklif'],
      desc: 'Massief basalt en scherpe vulkaansteen.',
    },
    meat: {
      names: ['Rivieroever-Jachtgrond', 'Stegosaurus-Weidegrond', 'Reuzenhert-Voorde', 'Raptor-Jachtgebied', 'Oermammoet-Drinkplaats'],
      desc: 'Wildrijke jachtgronden in de oerwildernis.',
    },
    fur: {
      names: ['Hoogland-Bontpad', 'Mistig Mammoetpad', 'Sabeltand-Grotrand', 'Oudwinter-Bontopslag', 'Koningsmammoet-Rustplaats'],
      desc: 'Warme oervachten uit de koele hooglanden.',
    },
  },
  ko: {
    wood: {
      names: ['화산재 소나무 숲', '검게 탄 거목 숲', '가시나무 덤불', '규화목 원시림', '잉걸불 핵 뿌리숲'],
      desc: '화산 협곡 가장자리의 송진이 풍부한 원시 목재입니다.',
    },
    stone: {
      names: ['현무암 바위지대', '현무암 단층 지대', '회색바위 채석장', '흑요석 광맥', '마그마 핵 현무암 절벽'],
      desc: '단단한 현무암과 날카로운 화산암입니다.',
    },
    meat: {
      names: ['강변 사냥터', '스테고사우루스 방목지', '거대 사슴 여울', '랩터 사냥 영역', '원시 매머드 물웅덩이'],
      desc: '원시 야생의 사냥감이 풍부한 사냥터입니다.',
    },
    fur: {
      names: ['고원 모피 길', '안개 낀 매머드 길', '검치호 동굴 가장자리', '겨울 모피 저장소', '제왕 매머드 휴식처'],
      desc: '서늘한 고원 지대에서 얻는 따뜻한 원시 모피입니다.',
    },
  },
  zh: {
    wood: {
      names: ['灰烬松林', '焦黑巨木林', '荆棘木密林', '石化原始森林', '余烬之核根林'],
      desc: '火山峡谷边缘富含树脂的远古原木。',
    },
    stone: {
      names: ['玄武岩巨石滩', '玄武岩断层带', '灰岩采石场', '黑曜石矿脉', '岩浆核玄武岩崖'],
      desc: '坚固的玄武岩与锋利的火山石。',
    },
    meat: {
      names: ['河岸猎场', '剑龙牧场', '巨鹿浅滩', '迅猛龙猎场', '远古猛犸饮水处'],
      desc: '远古荒野中猎物丰富的狩猎场。',
    },
    fur: {
      names: ['高地毛皮小径', '迷雾猛犸古道', '剑齿虎洞窟边缘', '寒冬毛皮营地', '帝王猛犸栖息地'],
      desc: '来自高寒山地的温暖远古毛皮。',
    },
  },
};

/** Die Namen der Sammelstellen, je Zeile in allen acht Sprachen (Reihenfolge wie in mailI18n.ts): Der Server schreibt sie deutsch in seine Berichte. */
export const WORLD_NODE_NAME_ROWS: string[][] = NODE_RESOURCES.flatMap((res) =>
  NODE_NAMES[res].map((_, i) => (['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const).map((lang) => WORLD_NODE_TEMPLATES_I18N[lang][res].names[i]))
);

export function getDinoSpeciesDisplayMeta(
  speciesId?: string,
  fallback?: Partial<DinoSpeciesLocalizedEntry>
): DinoSpeciesLocalizedEntry {
  const id = String(speciesId || '');
  const lang = getLanguage();
  const dict = DINO_SPECIES_I18N[lang] || DINO_SPECIES_I18N.en;
  const entry = dict[id] || DINO_SPECIES_I18N.en[id] || DINO_SPECIES_I18N.de[id];
  if (entry) return entry;
  return {
    name: fallback?.name || id,
    tier: fallback?.tier || '',
    habitat: fallback?.habitat || '',
    desc: fallback?.desc || '',
    strengths: fallback?.strengths || [],
    weaknessTip: fallback?.weaknessTip || '',
  };
}

export function getWorldNodeDisplayMeta(
  node?: { id?: string; resource?: string; level?: number; name?: string; desc?: string } | null
): { name: string; desc: string } {
  if (!node) return { name: '', desc: '' };
  const lang = getLanguage();
  const id = String(node.id || '');
  const fixedDict = WORLD_NODES_FIXED_I18N[lang] || WORLD_NODES_FIXED_I18N.en;
  const fixedEntry = fixedDict[id] || WORLD_NODES_FIXED_I18N.en[id] || WORLD_NODES_FIXED_I18N.de[id];
  if (fixedEntry) return fixedEntry;

  const res = String(node.resource || '');
  const tplDict = WORLD_NODE_TEMPLATES_I18N[lang] || WORLD_NODE_TEMPLATES_I18N.en;
  const tpl = tplDict[res] || WORLD_NODE_TEMPLATES_I18N.en[res] || WORLD_NODE_TEMPLATES_I18N.de[res];
  if (tpl) {
    const lvIdx = Math.max(0, Math.min(tpl.names.length - 1, (Number(node.level) || 1) - 1));
    return {
      name: tpl.names[lvIdx] || node.name || id,
      desc: tpl.desc || node.desc || '',
    };
  }
  return {
    name: node.name || id,
    desc: node.desc || '',
  };
}
