/**
 * Angebote-Shop (Pakete aus offersCatalog.ts) und Handelsposten im Marktplatz: Übersetzungen der deutschen Texte.
 * Spalten: de | en | tr | fr | pl | nl | ko | zh. Muster mit {platzhalter}. Benutzt von mailI18n.ts (tm).
 */
const ROWS = `
Glut-Starterpaket|Ember Starter Pack|Kor Başlangıç Paketi|Pack de départ Braise|Pakiet startowy Żar|Gloed-startpakket|잉걸불 스타터 패키지|余烬新手礼包
Idealer Einstieg für Signalfeuer, erste Helden und zügigen Ausbau|The ideal start for your signal fire, first heroes and fast building|İşaret ateşi, ilk kahramanlar ve hızlı gelişim için ideal başlangıç|Le départ idéal : feu de signal, premiers héros et construction rapide|Idealny start: ognisko, pierwsi bohaterowie i szybka rozbudowa|Ideale start voor signaalvuur, eerste helden en snel bouwen|봉화대, 첫 영웅, 빠른 건설을 위한 최고의 출발|烽火台、首批英雄与快速建设的理想开局
Bestseller|Bestseller|Çok satan|Meilleure vente|Bestseller|Bestseller|베스트셀러|热销
+{num}% Wert|+{num}% value|+%{num} değer|+{num} % de valeur|+{num}% wartości|+{num}% waarde|+{num}% 가치|+{num}% 超值
{num}× pro Spieler|{num}× per player|Oyuncu başına {num}×|{num}× par joueur|{num}× na gracza|{num}× per speler|플레이어당 {num}회|每位玩家限{num}次
Max. {num}× pro Spieler|Max. {num}× per player|Oyuncu başına en çok {num}×|Max. {num}× par joueur|Maks. {num}× na gracza|Max. {num}× per speler|플레이어당 최대 {num}회|每位玩家最多{num}次
Unbegrenzt|Unlimited|Sınırsız|Illimité|Bez limitu|Onbeperkt|무제한|不限次数
Häuptlings-Aufbruch|Chieftain’s Rise|Şefin Yükselişi|L’essor du chef|Wyprawa wodza|Opmars van het stamhoofd|족장의 출정|酋长崛起
Starker Schub für Kaserne, Forschung und epische Stammes-Helden|A strong boost for barracks, research and epic tribe heroes|Kışla, araştırma ve destansı kahramanlar için güçlü destek|Un bel élan pour la caserne, la recherche et les héros épiques|Mocne wsparcie koszar, badań i epickich bohaterów|Sterke impuls voor kazerne, onderzoek en epische helden|병영, 연구, 영웅급 부족 영웅을 위한 강력한 지원|大力助推兵营、研究与史诗英雄
Empfohlen|Recommended|Önerilen|Recommandé|Polecane|Aanbevolen|추천|推荐
Obsidian-Gründertruhe|Obsidian Founder’s Chest|Obsidyen Kurucu Sandığı|Coffre fondateur d’obsidienne|Obsydianowa skrzynia założyciela|Obsidiaan-oprichterskist|흑요석 창설자 상자|黑曜石奠基宝箱
Große Gründer-Ausstattung mit legendären Splittern & 24h-Beschleunigern|Big founder’s kit with legendary shards & 24h speedups|Efsanevi parçalar ve 24 saatlik hızlandırıcılarla büyük kurucu donanımı|Grand équipement de fondateur : éclats légendaires & accélérateurs 24 h|Duży zestaw założyciela: legendarne odłamki i przyspieszacze 24 h|Grote oprichtersuitrusting met legendarische scherven & 24-uursversnellers|전설 조각과 24시간 가속권이 담긴 대형 창설자 세트|含传说碎片与24小时加速道具的豪华奠基套装
Exklusiv|Exclusive|Özel|Exclusif|Ekskluzywne|Exclusief|한정|专属
Basalt-Baumeister-Set|Basalt Builder Set|Bazalt Usta Seti|Set du bâtisseur de basalte|Zestaw bazaltowego budowniczego|Basalt-bouwmeesterset|현무암 건축가 세트|玄武岩建造师套装
Bau-Beschleuniger sowie Holz & Stein für mehrere Signalfeuer-Stufen|Building speedups plus wood & stone for several signal fire levels|Birkaç işaret ateşi seviyesi için inşaat hızlandırıcıları, odun ve taş|Accélérateurs de construction, bois & pierre pour plusieurs niveaux du feu de signal|Przyspieszacze budowy oraz drewno i kamień na kilka poziomów ogniska|Bouwversnellers plus hout & steen voor meerdere signaalvuurniveaus|봉화대를 여러 레벨 올릴 건설 가속권과 목재, 석재|建造加速道具，外加可供烽火台升多级的木材与石材
Schamanen-Forschungspaket|Shaman Research Pack|Şaman Araştırma Paketi|Pack de recherche du chaman|Pakiet badawczy szamana|Sjamanen-onderzoekspakket|주술사 연구 패키지|萨满研究礼包
Beschleunigt Technologien in der Werkstatt und füllt alle Lager|Speeds up technologies in the workshop and fills all stores|Atölyedeki teknolojileri hızlandırır ve tüm depoları doldurur|Accélère les technologies de l’atelier et remplit toutes les réserves|Przyspiesza technologie w warsztacie i napełnia wszystkie magazyny|Versnelt technologieën in de werkplaats en vult alle voorraden|작업장의 연구를 앞당기고 모든 창고를 채웁니다|加快工坊的科技研究并填满所有仓库
Forschung|Research|Araştırma|Recherche|Badania|Onderzoek|연구|研究
Großes Caldera-Lager|Great Caldera Store|Büyük Kaldera Deposu|Grande réserve de la caldeira|Wielki magazyn kaldery|Grote Caldera-voorraad|대형 칼데라 창고|大型火山口仓储
Massive Rohstoff-Lieferung plus 24-Stunden-Beschleuniger ohne Limit|Massive resource delivery plus 24-hour speedups, no purchase limit|Dev kaynak teslimatı ve 24 saatlik hızlandırıcılar, satın alma sınırı yok|Énorme livraison de ressources et accélérateurs de 24 h, sans limite d’achat|Ogromna dostawa surowców i przyspieszacze 24-godzinne, bez limitu zakupów|Enorme grondstoflevering plus 24-uursversnellers, zonder kooplimiet|구매 제한 없는 대량 자원과 24시간 가속권|海量资源配送加24小时加速道具，不限购买次数
Vorrat|Supplies|Erzak|Réserves|Zapasy|Voorraad|비축품|物资
2. Bauschleife (Dauerhaft)|2nd Build Queue (Permanent)|2. İnşaat Kuyruğu (Kalıcı)|2e file de construction (permanente)|2. kolejka budowy (na stałe)|2e bouwwachtrij (permanent)|2번째 건설 대기열 (영구)|第2建造队列（永久）
Schaltet den zweiten Bauslot dauerhaft für diese PlayerID frei — baue zwei Gebäude gleichzeitig aus!|Permanently unlocks the second build slot for this PlayerID — upgrade two buildings at once!|Bu PlayerID için ikinci inşaat yuvasını kalıcı olarak açar — aynı anda iki bina yükselt!|Débloque définitivement le second emplacement de construction pour ce PlayerID — améliore deux bâtiments à la fois !|Odblokowuje na stałe drugie miejsce budowy dla tego PlayerID — rozbudowuj dwa budynki naraz!|Ontgrendelt het tweede bouwslot permanent voor deze PlayerID — bouw aan twee gebouwen tegelijk!|이 PlayerID의 두 번째 건설 슬롯을 영구히 해금합니다 — 건물 두 채를 동시에 증축하세요!|为此PlayerID永久解锁第二建造位——可同时升级两座建筑！
Permanent|Permanent|Kalıcı|Permanent|Na stałe|Permanent|영구|永久
Bauschleife {num}|Build queue {num}|İnşaat kuyruğu {num}|File de construction {num}|Kolejka budowy {num}|Bouwwachtrij {num}|건설 대기열 {num}|建造队列{num}
Helden-Reliquiar|Hero Reliquary|Kahraman Emanetleri|Reliquaire des héros|Relikwiarz bohaterów|Heldenreliekschrijn|영웅 성물함|英雄圣物匣
Allgemeine Heldensplitter aller Stufen & Goldene Knochen für die Heldenhöhle|General hero shards of every rarity & golden bones for the hero cave|Her nadirlikte genel kahraman parçaları ve kahraman mağarası için altın kemikler|Éclats de héros universels de toutes raretés & os dorés pour la grotte des héros|Uniwersalne odłamki bohaterów każdej rzadkości i złote kości do jaskini bohaterów|Algemene heldenscherven van elke zeldzaamheid & gouden botten voor de heldengrot|모든 등급의 공용 영웅 조각과 영웅의 동굴용 황금 뼈|各品质通用英雄碎片与英雄洞窟所需的黄金兽骨
Kriegszug-Ausrüstung|Warband Gear|Sefer Teçhizatı|Équipement de campagne|Ekwipunek wyprawy wojennej|Krijgstochtuitrusting|원정대 장비|出征装备
Rüstet deine Truppen & Helden für Vulkan-Schlachten und Dinojagden|Equips your troops & heroes for volcano battles and dino hunts|Birliklerini ve kahramanlarını volkan savaşları ile dino avlarına hazırlar|Équipe tes troupes & héros pour les batailles du volcan et la chasse aux dinos|Wyposaża wojska i bohaterów na bitwy o wulkan i polowania na dinozaury|Rust je troepen & helden uit voor vulkaanveldslagen en dinojachten|화산 전투와 공룡 사냥에 나설 부대와 영웅을 무장시킵니다|为你的部队与英雄备战火山之战和恐龙狩猎
Souverän der Asche|Sovereign of Ash|Külün Hükümdarı|Souverain des cendres|Władca popiołów|Heerser van de as|재의 군주|灰烬君主
Das größte Elite-Paket mit {num} Saphiren, legendären Splittern & 24h-Schub|The biggest elite pack with {num} sapphires, legendary shards & 24h boost|{num} safir, efsanevi parçalar ve 24 saatlik destekle en büyük elit paket|Le plus grand pack élite : {num} saphirs, éclats légendaires & coup de pouce de 24 h|Największy pakiet elitarny: {num} szafirów, legendarne odłamki i wsparcie na 24 h|Het grootste elitepakket met {num} saffieren, legendarische scherven & 24-uursimpuls|사파이어 {num}개, 전설 조각, 24시간 가속이 담긴 최대 정예 패키지|最大的精英礼包：{num}蓝宝石、传说碎片与24小时加速
Premium|Premium|Premium|Premium|Premium|Premium|프리미엄|尊享
Handelsposten|Trading post|Ticaret noktası|Comptoir|Placówka handlowa|Handelspost|교역소|贸易站
Handelsposten wird geladen …|Loading trading post …|Ticaret noktası yükleniyor …|Chargement du comptoir …|Wczytywanie placówki handlowej …|Handelspost wordt geladen …|교역소를 불러오는 중 …|正在加载贸易站 …
Angebote aller Spieler|Offers from all players|Tüm oyuncuların teklifleri|Offres de tous les joueurs|Oferty wszystkich graczy|Aanbiedingen van alle spelers|모든 플레이어의 제안|所有玩家的报价
Am Handelsposten liegt gerade kein Angebot.|There are no offers at the trading post right now.|Ticaret noktasında şu anda teklif yok.|Aucune offre au comptoir pour le moment.|W placówce handlowej nie ma teraz żadnej oferty.|Er zijn nu geen aanbiedingen bij de handelspost.|지금은 교역소에 올라온 제안이 없습니다.|贸易站目前没有报价。
Deine Angebote|Your offers|Tekliflerin|Tes offres|Twoje oferty|Jouw aanbiedingen|내 제안|你的报价
Neues Angebot einstellen|Post a new offer|Yeni teklif ver|Publier une nouvelle offre|Wystaw nową ofertę|Nieuwe aanbieding plaatsen|새 제안 올리기|发布新报价
Angebot einstellen|Post offer|Teklif ver|Publier l’offre|Wystaw ofertę|Aanbieding plaatsen|제안 올리기|发布报价
Angebot eingestellt.|Offer posted.|Teklif verildi.|Offre publiée.|Oferta wystawiona.|Aanbieding geplaatst.|제안을 올렸습니다.|报价已发布。
Aktualisieren|Refresh|Yenile|Actualiser|Odśwież|Vernieuwen|새로 고침|刷新
`;

export const SHOP_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
