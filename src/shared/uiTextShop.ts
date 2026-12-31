/**
 * Angebote-Shop (Pakete aus offersCatalog.ts) und Handelsposten im Marktplatz: Übersetzungen der deutschen Texte.
 * Spalten: de | en | tr | fr | pl | nl | ko | zh. Muster mit {platzhalter}. Benutzt von mailI18n.ts (tm).
 */
const ROWS = `
Roulette|Roulette|Rulet|Roulette|Ruletka|Roulette|룰렛|轮盘
Einsetzbare VIP-Punkte|VIP points you can stake|Yatırılabilir VIP puanı|Points VIP à miser|Punkty VIP do postawienia|Inzetbare VIP-punten|걸 수 있는 VIP 포인트|可下注的VIP点数
Drehungen heute|Spins today|Bugünkü çevirmeler|Tours aujourd’hui|Obroty dzisiaj|Draaien vandaag|오늘 남은 회전|今日剩余次数
Schwarz|Black|Siyah|Noir|Czarny|Zwart|검정|黑色
Farbe wählen|Choose a colour|Renk seç|Choisir une couleur|Wybierz kolor|Kies een kleur|색 선택|选择颜色
{num}× drehen|Spin {num}×|{num}× çevir|Tourner {num}×|Zakręć {num}×|{num}× draaien|{num}번 돌리기|转{num}次
Chancen: Rot 7 von 15, Schwarz 7 von 15, Grün 1 von 15. Landet das Rad auf Grün, bekommst du immer ein Obsidian-Fragment, egal was du gewählt hast.|Odds: red 7 in 15, black 7 in 15, green 1 in 15. If the wheel lands on green, you always get an obsidian fragment, whatever you picked.|Şanslar: kırmızı 7/15, siyah 7/15, yeşil 1/15. Çark yeşilde durursa ne seçmiş olursan ol bir obsidyen parçası alırsın.|Chances : rouge 7 sur 15, noir 7 sur 15, vert 1 sur 15. Si la roue s’arrête sur le vert, tu reçois toujours un fragment d’obsidienne, quel que soit ton choix.|Szanse: czerwone 7 na 15, czarne 7 na 15, zielone 1 na 15. Gdy koło stanie na zielonym, zawsze dostajesz odłamek obsydianu, bez względu na wybór.|Kansen: rood 7 op 15, zwart 7 op 15, groen 1 op 15. Stopt het rad op groen, dan krijg je altijd een obsidiaanfragment, wat je ook koos.|확률: 빨강 15분의 7, 검정 15분의 7, 초록 15분의 1. 초록에 멈추면 무엇을 골랐든 항상 흑요석 조각을 받습니다.|概率：红色7/15，黑色7/15，绿色1/15。停在绿色时，无论选了什么，都会获得一个黑曜石碎片。
Die ersten {num} VIP-Punkte kannst du nicht einsetzen. So behältst du VIP 10.|You can’t stake your first {num} VIP points. That way you keep VIP 10.|İlk {num} VIP puanını yatıramazsın. Böylece VIP 10 sende kalır.|Tu ne peux pas miser tes {num} premiers points VIP. Tu gardes ainsi VIP 10.|Pierwszych {num} punktów VIP nie możesz postawić. Dzięki temu zachowasz VIP 10.|Je eerste {num} VIP-punten kun je niet inzetten. Zo houd je VIP 10.|처음 {num} VIP 포인트는 걸 수 없습니다. 그래서 VIP 10이 유지됩니다.|前{num}点VIP点数不能下注，这样你会一直保有VIP 10。
Herrscherpunkte|Ruler points|Hükümdar puanı|Points de souverain|Punkty władcy|Heerserspunten|지배자 포인트|统治者点数
{num} Herrscherpunkte|{num} ruler points|{num} hükümdar puanı|{num} points de souverain|{num} punktów władcy|{num} heerserspunten|지배자 포인트 {num}|{num}统治者点数
+{num} Herrscherpunkte|+{num} ruler points|+{num} hükümdar puanı|+{num} points de souverain|+{num} punktów władcy|+{num} heerserspunten|지배자 포인트 +{num}|+{num}统治者点数
Obsidian-Fragmente: +{num}|Obsidian fragments: +{num}|Obsidyen parçası: +{num}|Fragments d’obsidienne : +{num}|Odłamki obsydianu: +{num}|Obsidiaanfragmenten: +{num}|흑요석 조각: +{num}|黑曜石碎片：+{num}
+{num} Herrscherpunkte · Obsidian-Fragmente: +{num2}|+{num} ruler points · Obsidian fragments: +{num2}|+{num} hükümdar puanı · Obsidyen parçası: +{num2}|+{num} points de souverain · Fragments d’obsidienne : +{num2}|+{num} punktów władcy · Odłamki obsydianu: +{num2}|+{num} heerserspunten · Obsidiaanfragmenten: +{num2}|지배자 포인트 +{num} · 흑요석 조각: +{num2}|+{num}统治者点数 · 黑曜石碎片：+{num2}
Diesmal kein Gewinn.|No win this time.|Bu sefer kazanç yok.|Pas de gain cette fois.|Tym razem bez wygranej.|Dit keer geen winst.|이번에는 당첨되지 않았습니다.|这次没有中奖。
Wie viele möchtest du für Herrscherpunkte einlösen?|How many do you want for ruler points?|Hükümdar puanıyla kaç tane istersin?|Combien en veux-tu contre des points de souverain ?|Ile chcesz za punkty władcy?|Hoeveel wil je er voor heerserspunten?|지배자 포인트로 몇 개를 받으시겠습니까?|要用统治者点数兑换多少？
Nicht genügend Herrscherpunkte.|Not enough ruler points.|Yeterli hükümdar puanı yok.|Pas assez de points de souverain.|Za mało punktów władcy.|Niet genoeg heerserspunten.|지배자 포인트가 부족합니다.|统治者点数不足。
Nicht genügend einsetzbare VIP-Punkte.|Not enough VIP points to stake.|Yatırılabilir VIP puanı yetersiz.|Pas assez de points VIP à miser.|Za mało punktów VIP do postawienia.|Niet genoeg inzetbare VIP-punten.|걸 수 있는 VIP 포인트가 부족합니다.|可下注的VIP点数不足。
So viele Drehungen hast du heute nicht mehr.|You don’t have that many spins left today.|Bugün o kadar çevirme hakkın kalmadı.|Il ne te reste pas autant de tours aujourd’hui.|Nie masz już dziś tylu obrotów.|Zoveel draaien heb je vandaag niet meer.|오늘은 그만큼 회전할 수 없습니다.|今天没有这么多次数了。
Das Roulette ist zurzeit geschlossen.|Roulette is closed at the moment.|Rulet şu anda kapalı.|La roulette est fermée pour le moment.|Ruletka jest obecnie zamknięta.|De roulette is op dit moment gesloten.|룰렛은 현재 닫혀 있습니다.|轮盘目前已关闭。
Siedlungsskin Obsidianvulkan|Obsidian Volcano settlement skin|Obsidyen Yanardağ yerleşim görünümü|Apparence de village Volcan d’obsidienne|Skórka osady Obsydianowy Wulkan|Nederzettingsskin Obsidiaanvulkaan|흑요석 화산 정착지 스킨|黑曜石火山定居点皮肤
{num} von {num2} Fragmenten|{num} of {num2} fragments|{num}/{num2} parça|{num} fragments sur {num2}|{num} z {num2} odłamków|{num} van {num2} fragmenten|조각 {num}/{num2}|碎片 {num}/{num2}
Marschskin des Herrschers|Ruler’s march skin|Hükümdarın yürüyüş görünümü|Apparence de marche du souverain|Skórka marszu władcy|Marsskin van de heerser|지배자의 행군 스킨|统治者行军皮肤
Kommt bald|Coming soon|Yakında|Bientôt|Wkrótce|Binnenkort|곧 출시|即将推出
VIP-Laden|VIP shop|VIP dükkânı|Boutique VIP|Sklep VIP|VIP-winkel|VIP 상점|VIP商店
Übrig: {num}|Left: {num}|Kalan: {num}|Reste : {num}|Zostało: {num}|Over: {num}|남음: {num}|剩余：{num}
Ausverkauft|Sold out|Tükendi|Épuisé|Wyprzedane|Uitverkocht|품절|已售罄
Ab VIP {num}|From VIP {num}|VIP {num} ve üstü|Dès VIP {num}|Od VIP {num}|Vanaf VIP {num}|VIP {num}부터|VIP {num}起
Der Rabatt gilt gegenüber dem Saphir-Laden. Rohstoffpakete werden mit deinem Signalfeuer größer.|Discounts are compared with the sapphire shop. Resource packs grow with your signal fire.|İndirimler safir dükkânına göredir. Kaynak paketleri işaret ateşinle büyür.|Les réductions sont calculées par rapport à la boutique de saphirs. Les lots de ressources grandissent avec ton feu de signal.|Rabaty liczone są względem sklepu szafirowego. Paczki surowców rosną z twoim ogniskiem.|Kortingen gelden ten opzichte van de saffierwinkel. Grondstofpakketten groeien mee met je signaalvuur.|할인은 사파이어 상점 가격 기준입니다. 자원 묶음은 봉화대에 따라 커집니다.|折扣以蓝宝石商店价格为准。资源包会随烽火台等级增大。
Wie viele möchtest du für Saphire kaufen?|How many do you want to buy with sapphires?|Safirle kaç tane almak istersin?|Combien veux-tu en acheter avec des saphirs ?|Ile chcesz kupić za szafiry?|Hoeveel wil je er met saffieren kopen?|사파이어로 몇 개를 구매하시겠습니까?|要用蓝宝石购买多少？
{num}× für {num2}|{num}× for {num2}|{num2} safire {num}×|{num}× pour {num2}|{num}× za {num2}|{num}× voor {num2}|{num}개 {num2}|{num}个 {num2}
So viele gibt es diese Woche nicht mehr.|There aren’t that many left this week.|Bu hafta o kadar kalmadı.|Il n’en reste pas autant cette semaine.|W tym tygodniu nie ma już tylu sztuk.|Zoveel zijn er deze week niet meer.|이번 주에는 그만큼 남아 있지 않습니다.|本周已没有这么多了。
Deine VIP-Stufe reicht dafür noch nicht.|Your VIP level isn’t high enough yet.|VIP seviyen bunun için henüz yeterli değil.|Ton niveau VIP est encore trop bas.|Twój poziom VIP jest jeszcze za niski.|Je VIP-niveau is nog te laag.|VIP 등급이 아직 부족합니다.|你的VIP等级还不够。
Wanderhändler|Travelling trader|Gezgin tüccar|Marchand ambulant|Wędrowny kupiec|Rondreizende handelaar|떠돌이 상인|流浪商人
Saphir-Laden|Sapphire shop|Safir dükkânı|Boutique de saphirs|Sklep szafirowy|Saffierwinkel|사파이어 상점|蓝宝石商店
Neue Waren in|New goods in|Yeni ürünlere|Nouveautés dans|Nowe towary za|Nieuwe waren over|새 상품까지|新货倒计时
Gratis aktualisieren|Refresh for free|Ücretsiz yenile|Actualiser gratuitement|Odśwież za darmo|Gratis vernieuwen|무료 새로고침|免费刷新
Heute noch {num}× gratis|{num}× free left today|Bugün {num}× ücretsiz|Encore {num}× gratuit aujourd’hui|Dziś jeszcze {num}× gratis|Vandaag nog {num}× gratis|오늘 무료 {num}회 남음|今日还可免费{num}次
Morgen wieder gratis|Free again tomorrow|Yarın yine ücretsiz|De nouveau gratuit demain|Jutro znów gratis|Morgen weer gratis|내일 다시 무료|明天恢复免费
Gekauft|Bought|Satın alındı|Acheté|Kupione|Gekocht|구매 완료|已购买
Jede Ware gibt es nur einmal. Beim Aktualisieren bringt der Händler sechs neue.|Each item can be bought only once. A refresh brings six new ones.|Her ürün yalnızca bir kez alınabilir. Yenileyince tüccar altı yeni ürün getirir.|Chaque article ne s’achète qu’une fois. En actualisant, le marchand en apporte six nouveaux.|Każdy towar można kupić tylko raz. Po odświeżeniu kupiec przynosi sześć nowych.|Elk artikel is maar één keer te koop. Bij vernieuwen brengt de handelaar zes nieuwe.|각 상품은 한 번만 살 수 있습니다. 새로고침하면 새 상품 6개가 나옵니다.|每件商品只能购买一次。刷新后商人会带来六件新货。
Der Händler packt gerade seine Waren aus.|The trader is unpacking the goods.|Tüccar ürünlerini açıyor.|Le marchand déballe ses articles.|Kupiec właśnie rozpakowuje towary.|De handelaar pakt zijn waren uit.|상인이 상품을 꺼내는 중입니다.|商人正在摆货。
Der Händler hat neue Waren.|The trader has new goods.|Tüccarın yeni ürünleri var.|Le marchand a de nouveaux articles.|Kupiec ma nowe towary.|De handelaar heeft nieuwe waren.|상인이 새 상품을 가져왔습니다.|商人有新货了。
Gekauft! Die Ware gehört dir.|Bought! The item is yours.|Satın alındı! Ürün senin.|Acheté ! L’article est à toi.|Kupione! Towar jest twój.|Gekocht! Het artikel is van jou.|구매했습니다! 이제 당신의 것입니다.|购买成功！商品归你了。
Möchtest du dafür {num} Saphire ausgeben?|Do you want to spend {num} sapphires on this?|Bunun için {num} safir harcamak ister misin?|Veux-tu dépenser {num} saphirs pour cela ?|Czy chcesz wydać na to {num} szafirów?|Wil je hier {num} saffieren aan uitgeven?|사파이어 {num}개를 사용하시겠습니까?|要为此花费{num}颗蓝宝石吗？
Kaufen|Buy|Satın al|Acheter|Kup|Kopen|구매|购买
Nicht genügend Rohstoffe.|Not enough resources.|Yeterli kaynak yok.|Pas assez de ressources.|Za mało surowców.|Niet genoeg grondstoffen.|자원이 부족합니다.|资源不足。
Der Preis hat sich geändert. Bitte noch einmal versuchen.|The price has changed. Please try again.|Fiyat değişti. Lütfen tekrar dene.|Le prix a changé. Réessaie.|Cena się zmieniła. Spróbuj ponownie.|De prijs is veranderd. Probeer het opnieuw.|가격이 변경되었습니다. 다시 시도해 주세요.|价格已变化，请重试。
Diese Ware hast du schon gekauft.|You have already bought this item.|Bu ürünü zaten aldın.|Tu as déjà acheté cet article.|Ten towar już kupiłeś.|Dit artikel heb je al gekocht.|이미 구매한 상품입니다.|你已经买过这件商品。
VIP-Punkte|VIP points|VIP puanları|Points VIP|Punkty VIP|VIP-punten|VIP 포인트|VIP点数
Laden|Shop|Dükkân|Boutique|Sklep|Winkel|상점|商店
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
