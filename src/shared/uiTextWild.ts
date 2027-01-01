/**
 * Texte von Wildnis, Erkundung und Kampfberichten. Je Zeile: de|en|tr|fr|pl|nl|ko|zh.
 * {num}, {num2} … stehen für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
Goldene Knochen: höchstens {num} am Tag aus Jagd, Sammeln und Expeditionen|Golden bones: at most {num} per day from hunting, gathering and expeditions|Altın kemik: av, toplama ve keşiflerden günde en fazla {num}|Os dorés : au plus {num} par jour via la chasse, la récolte et les expéditions|Złote kości: najwyżej {num} dziennie z polowań, zbierania i wypraw|Gouden botten: hoogstens {num} per dag uit jacht, verzamelen en expedities|황금 뼈: 사냥, 채집, 원정에서 하루 최대 {num}개|黄金骨头：狩猎、采集和远征每天最多{num}根
Zufallsfund: {num} % Beschleuniger · {num2} % Siedlungs-Teleport|Lucky find: {num}% speedup · {num2}% village teleport|Şanslı bulgu: %{num} hızlandırıcı · %{num2} köy ışınlaması|Trouvaille : {num} % accélérateur · {num2} % téléportation du village|Szczęśliwe znalezisko: {num}% przyspieszenie · {num2}% teleport osady|Gelukstreffer: {num}% versneller · {num2}% dorpsteleport|행운의 발견: 가속 아이템 {num}% · 마을 순간이동 {num2}%|幸运发现：加速道具{num}% · 村庄传送{num2}%
Ein Name für deinen Stamm|A name for your tribe|Kabilen için bir isim|Un nom pour ta tribu|Imię dla twojego plemienia|Een naam voor je stam|부족을 위한 이름|给你的部落一个名字
Beute vom Vulkan|Volcano loot|Yanardağ ganimeti|Butin du volcan|Łup z wulkanu|Buit van de vulkaan|화산 전리품|火山战利品
Du hast die Vulkan-Zitadelle erobert|You conquered the Volcano Citadel|Yanardağ Kalesi’ni ele geçirdin|Tu as conquis la citadelle du volcan|Cytadela Wulkanu zdobyta|Je hebt de Vulkaancitadel veroverd|화산 요새를 점령했습니다|你占领了火山要塞
Dein Trupp hat die Vulkan-Zitadelle erobert. Die Beute liegt schon in deinem Lager und im Rucksack.|Your squad conquered the Volcano Citadel. The loot is already in your storage and backpack.|Birliğin Yanardağ Kalesi’ni ele geçirdi. Ganimet şimdiden deponda ve çantanda.|Ton escouade a conquis la citadelle du volcan. Le butin est déjà dans ton entrepôt et ton sac.|Twój oddział zdobył Cytadelę Wulkanu. Łup jest już w magazynie i plecaku.|Je troep heeft de Vulkaancitadel veroverd. De buit ligt al in je opslag en rugzak.|부대가 화산 요새를 점령했습니다. 전리품은 이미 창고와 배낭에 있습니다.|你的部队占领了火山要塞。战利品已放入仓库和背包。
Geschenk: 1 Namens-Token|Gift: 1 name token|Hediye: 1 isim jetonu|Cadeau : 1 jeton de nom|Prezent: 1 żeton imienia|Geschenk: 1 naamtoken|선물: 이름 토큰 1개|礼物：1个改名令牌
Dein Signalfeuer hat Stufe {num} erreicht. Mit dem Namens-Token kannst du deinen Anzeigenamen einmal kostenlos ändern (im Profil).|Your signal fire has reached level {num}. The name token lets you change your display name once for free (in your profile).|İşaret ateşin {num}. seviyeye ulaştı. İsim jetonuyla görünen adını bir kez ücretsiz değiştirebilirsin (profilinde).|Ton feu de signal a atteint le niveau {num}. Le jeton de nom te permet de changer ton nom affiché une fois gratuitement (dans ton profil).|Twój ogień sygnałowy osiągnął poziom {num}. Żeton imienia pozwala raz bezpłatnie zmienić wyświetlaną nazwę (w profilu).|Je signaalvuur heeft niveau {num} bereikt. Met de naamtoken kun je je weergavenaam één keer gratis wijzigen (in je profiel).|신호불이 {num}레벨에 도달했습니다. 이름 토큰으로 표시 이름을 한 번 무료로 바꿀 수 있습니다 (프로필).|你的烽火台已达到{num}级。使用改名令牌可以免费更改一次显示名称（在个人资料中）。
Erkundung ({num})|Exploration ({num})|Keşif ({num})|Exploration ({num})|Zwiad ({num})|Verkenning ({num})|탐험 ({num})|探索（{num}）
Laufende & abgeschlossene Expeditionen|Current & finished expeditions|Süren ve biten keşifler|Expéditions en cours et terminées|Trwające i zakończone wyprawy|Lopende & voltooide expedities|진행 중·완료 원정|进行中与已完成的远征
{num} Späher unterwegs|{num} scouts out|{num} gözcü yolda|{num} éclaireurs en route|zwiadowcy w drodze: {num}|{num} verkenners onderweg|정찰병 {num}명 이동 중|{num}名侦察兵外出
{num} Späher unterwegs · Zurück im Lager|{num} scouts out · back at camp|{num} gözcü · kampa döndü|{num} éclaireurs · de retour au camp|zwiadowcy: {num} · wrócili|{num} verkenners · terug in het kamp|정찰병 {num}명 · 거점 귀환|{num}名侦察兵 · 已回营
· Zurück im Lager|· back at camp|· kampa döndü|· de retour au camp|· z powrotem w obozie|· terug in het kamp|· 거점 귀환|· 已回营
Beute bereit|Loot ready|Ganimet hazır|Butin prêt|Łup gotowy|Buit klaar|전리품 준비|战利品就绪
Beute einsammeln|Collect loot|Ganimeti topla|Récupérer le butin|Zbierz łup|Buit ophalen|전리품 받기|领取战利品
Expeditionsziele|Expedition targets|Keşif hedefleri|Destinations d’expédition|Cele wypraw|Expeditiedoelen|원정 목표|远征目标
Schlingen & Netze aktiv (-{num}% Zeit)|Snares & nets active (-{num}% time)|Tuzak ve ağlar etkin (-%{num} süre)|Pièges et filets actifs (-{num} % de temps)|Sidła i sieci aktywne (-{num}% czasu)|Strikken & netten actief (-{num}% tijd)|올가미·그물 적용 (시간 -{num}%)|套索与网生效（时间-{num}%）
{num} Späher · Risiko:|{num} scouts · risk:|{num} gözcü · risk:|{num} éclaireurs · risque :|zwiadowcy: {num} · ryzyko:|{num} verkenners · risico:|정찰병 {num}명 · 위험:|{num}名侦察兵 · 风险：
Späher St. {num}|Scouts Lv. {num}|Gözcü Sv. {num}|Éclaireurs niv. {num}|Zwiadowcy poz. {num}|Verkenners nv. {num}|정찰병 Lv.{num}|侦察兵{num}级
Entsenden|Send|Gönder|Envoyer|Wyślij|Sturen|파견|派遣
Entdeckt:|Discovered:|Keşfedilen:|Découverts :|Odkryte:|Ontdekt:|발견:|已发现：
· Erjagt:|· Hunted:|· Avlanan:|· Chassés :|· Upolowane:|· Gejaagd:|· 사냥:|· 已猎杀：
Auf Weltkarte jagen|Hunt on the world map|Haritada avlan|Chasser sur la carte|Poluj na mapie|Op de wereldkaart jagen|월드맵에서 사냥|到世界地图狩猎
Alle ({num})|All ({num})|Tümü ({num})|Tous ({num})|Wszystkie ({num})|Alle ({num})|전체 ({num})|全部（{num}）
Entdeckt ({num})|Discovered ({num})|Keşfedilen ({num})|Découverts ({num})|Odkryte ({num})|Ontdekt ({num})|발견 ({num})|已发现（{num}）
Erjagt ({num})|Hunted ({num})|Avlanan ({num})|Chassés ({num})|Upolowane ({num})|Gejaagd ({num})|사냥 ({num})|已猎杀（{num}）
Noch keine Saurier in dieser Kategorie|No dinosaurs in this category yet|Bu kategoride henüz dinozor yok|Aucun dinosaure dans cette catégorie|Brak dinozaurów w tej kategorii|Nog geen dino’s in deze categorie|이 분류에 공룡이 아직 없습니다|该分类暂无恐龙
Entsende Jagdtrupps mit Helden und Soldaten auf der Weltkarte oder schließe Wildnis-Expeditionen ab, um Saurierarten zu entdecken und zu erjagen.|Send hunting squads with heroes and soldiers on the world map or finish wilderness expeditions to discover and hunt dinosaur species.|Dinozor türlerini keşfedip avlamak için haritada kahraman ve askerli av ekipleri gönder veya keşifleri tamamla.|Envoie des chasseurs avec héros et soldats sur la carte ou termine des expéditions pour découvrir et chasser les espèces.|Wysyłaj oddziały łowieckie na mapie lub kończ wyprawy, aby odkrywać i polować na gatunki.|Stuur jachtgroepen op de wereldkaart of voltooi expedities om soorten te ontdekken en te bejagen.|월드맵에 영웅·병사 사냥대를 보내거나 원정을 완료해 공룡 종을 발견하고 사냥하세요.|在世界地图派出英雄与士兵的狩猎队，或完成荒野远征，以发现并猎杀恐龙。
Zur Weltkarte|To the world map|Dünya haritasına|Vers la carte|Na mapę świata|Naar de wereldkaart|월드맵으로|前往世界地图
Unbekannter Saurier (???)|Unknown dinosaur (???)|Bilinmeyen dinozor (???)|Dinosaure inconnu (???)|Nieznany dinozaur (???)|Onbekende dino (???)|미지의 공룡 (???)|未知恐龙（???）
Lebensraum: {name}|Habitat: {name}|Yaşam alanı: {name}|Habitat : {name}|Siedlisko: {name}|Leefgebied: {name}|서식지: {name}|栖息地：{name}
Auf Weltkarte angreifen oder Expedition abschließen zum Entdecken|Attack on the world map or finish an expedition to discover it|Keşfetmek için haritada saldır veya keşif tamamla|Attaque sur la carte ou termine une expédition pour le découvrir|Zaatakuj na mapie lub ukończ wyprawę, aby odkryć|Val aan op de kaart of voltooi een expeditie om te ontdekken|월드맵에서 공격하거나 원정을 완료하면 발견|在世界地图进攻或完成远征即可发现
Auf Karte suchen|Find on map|Haritada ara|Chercher sur la carte|Szukaj na mapie|Zoek op de kaart|지도에서 찾기|在地图上查找
{num}× erjagt · Rekord St. {num2}|Hunted {num}× · record Lv. {num2}|{num}× avlandı · rekor Sv. {num2}|Chassé {num}× · record niv. {num2}|Upolowano {num}× · rekord poz. {num2}|{num}× gejaagd · record nv. {num2}|{num}회 사냥 · 최고 Lv.{num2}|猎杀{num}次 · 最高{num2}级
Entdeckt · Noch nicht erlegt|Discovered · not yet slain|Keşfedildi · henüz avlanmadı|Découvert · pas encore abattu|Odkryty · jeszcze nie upolowany|Ontdekt · nog niet geveld|발견 · 아직 미처치|已发现 · 尚未猎杀
Stärken|Strengths|Güçlü yanlar|Points forts|Mocne strony|Sterke punten|강점|优势
Beute-Chancen bei Jagdsieg|Loot chances for a won hunt|Başarılı avda ganimet şansı|Chances de butin en cas de victoire|Szanse na łup po wygranej|Buitkansen bij een geslaagde jacht|사냥 성공 시 전리품 확률|狩猎胜利的掉落概率
Gebiet: {name}|Area: {name}|Bölge: {name}|Zone : {name}|Obszar: {name}|Gebied: {name}|지역: {name}|区域：{name}
Jagen gehen|Go hunting|Ava çık|Partir chasser|Na łowy|Gaan jagen|사냥 가기|去狩猎
Siege:|Wins:|Zafer:|Victoires :|Wygrane:|Overwinningen:|승리:|胜场：
· Niederlagen:|· losses:|· yenilgi:|· défaites :|· porażki:|· nederlagen:|· 패배:|· 败场：
XP-Beute:|XP loot:|XP ganimeti:|Butin d’XP :|Zdobyte XP:|XP-buit:|획득 XP:|经验收获：
Helden: {name}|Heroes: {name}|Kahramanlar: {name}|Héros : {name}|Bohaterowie: {name}|Helden: {name}|영웅: {name}|英雄：{name}
Nur Soldaten|Soldiers only|Yalnız askerler|Soldats seuls|Sami żołnierze|Alleen soldaten|병사만|仅士兵
{num} Soldaten · Macht {num2}|{num} soldiers · power {num2}|{num} asker · güç {num2}|{num} soldats · puissance {num2}|żołnierze: {num} · moc {num2}|{num} soldaten · kracht {num2}|병사 {num} · 전투력 {num2}|士兵{num} · 战力{num2}
Hinmarsch · Kampf in {time}|Marching out · fight in {time}|Gidiş · savaşa {time}|Aller · combat dans {time}|Wymarsz · walka za {time}|Heenmars · gevecht over {time}|출정 · {time} 후 전투|出征 · {time}后交战
Rückmarsch · Ankunft in {time}|Returning · arrival in {time}|Dönüş · varışa {time}|Retour · arrivée dans {time}|Powrót · przybycie za {time}|Terugmars · aankomst over {time}|귀환 · {time} 후 도착|返程 · {time}后抵达
Kampf abspielen|Watch the battle|Savaşı izle|Revoir le combat|Odtwórz walkę|Gevecht afspelen|전투 다시보기|回放战斗
Karte|Map|Harita|Carte|Mapa|Kaart|지도|地图
Keine|None|Yok|Aucun|Brak|Geen|없음|无
Siege ({num})|Wins ({num})|Zaferler ({num})|Victoires ({num})|Wygrane ({num})|Overwinningen ({num})|승리 ({num})|胜利（{num}）
Niederlagen ({num})|Losses ({num})|Yenilgiler ({num})|Défaites ({num})|Porażki ({num})|Nederlagen ({num})|패배 ({num})|失败（{num}）
Alle gelesen|Mark all read|Tümü okundu|Tout marquer comme lu|Oznacz jako przeczytane|Alles gelezen|모두 읽음|全部已读
Entsende auf der Weltkarte einen Jagdtrupp (bis zu {num} Helden + Soldaten) gegen einen wilden Dino, um hier die animierten Kampfberichte abzuspielen.|Send a hunting squad (up to {num} heroes + soldiers) against a wild dinosaur on the world map to watch the animated battle reports here.|Canlandırmalı savaş raporlarını burada izlemek için haritada vahşi bir dinoya av ekibi (en çok {num} kahraman + asker) gönder.|Envoie des chasseurs (jusqu’à {num} héros + soldats) contre un dino sauvage pour voir ici les rapports animés.|Wyślij na mapie oddział (do {num} bohaterów + żołnierzy) na dzikiego dinozaura, aby obejrzeć tu raporty.|Stuur een jachtgroep (tot {num} helden + soldaten) op een wilde dino om hier de gevechten te bekijken.|월드맵에서 야생 공룡에게 사냥대(영웅 {num}명까지+병사)를 보내면 여기서 전투를 볼 수 있습니다.|在世界地图派狩猎队（最多{num}名英雄+士兵）攻击野生恐龙，即可在此观看战斗动画。
Zur Weltkarte (Dinos jagen)|To the world map (hunt dinos)|Haritaya (dino avla)|Vers la carte (chasser des dinos)|Na mapę (polowanie)|Naar de kaart (dino’s jagen)|월드맵으로 (공룡 사냥)|前往世界地图（猎龙）
Noch keine Dino-Gefechte aufgezeichnet|No dino battles recorded yet|Henüz dino savaşı yok|Aucun combat de dino enregistré|Brak zapisanych walk z dinozaurami|Nog geen dinogevechten|아직 공룡 전투 기록이 없습니다|暂无恐龙战斗记录
Keine Gefechte in diesem Filter|No battles in this filter|Bu filtrede savaş yok|Aucun combat avec ce filtre|Brak walk w tym filtrze|Geen gevechten in dit filter|이 조건의 전투 없음|该筛选下没有战斗
{name} · {num} Runden · Macht {num2} vs {num3}|{name} · {num} rounds · power {num2} vs {num3}|{name} · {num} tur · güç {num2} - {num3}|{name} · {num} tours · puissance {num2} vs {num3}|{name} · rundy: {num} · moc {num2} vs {num3}|{name} · {num} rondes · kracht {num2} vs {num3}|{name} · {num}라운드 · 전투력 {num2} vs {num3}|{name} · {num}回合 · 战力{num2}对{num3}
(0 Verluste)|(0 losses)|(0 kayıp)|(0 perte)|(0 strat)|(0 verliezen)|(손실 0)|（0损失）
Beute: {name}|Loot: {name}|Ganimet: {name}|Butin : {name}|Łup: {name}|Buit: {name}|전리품: {name}|战利品：{name}
Keine Beute|No loot|Ganimet yok|Aucun butin|Brak łupu|Geen buit|전리품 없음|无战利品
Neu im Bestiarium!|New in the bestiary!|Canavar kitabında yeni!|Nouveau au bestiaire !|Nowość w bestiariuszu!|Nieuw in het bestiarium!|도감에 새로 등록!|图鉴新增！
Rückzug nach hartem Gefecht|Retreat after a hard fight|Zorlu savaştan sonra geri çekilme|Repli après un rude combat|Odwrót po ciężkiej walce|Terugtocht na een zwaar gevecht|격전 끝에 후퇴|苦战后撤退
Rückzug nach hartem Gefecht · Tipp: {name}|Retreat after a hard fight · tip: {name}|Zorlu savaştan sonra çekilme · ipucu: {name}|Repli après un rude combat · astuce : {name}|Odwrót po ciężkiej walce · wskazówka: {name}|Terugtocht na zwaar gevecht · tip: {name}|격전 끝에 후퇴 · 팁: {name}|苦战后撤退 · 提示：{name}
· Tipp: {name}|· tip: {name}|· ipucu: {name}|· astuce : {name}|· wskazówka: {name}|· tip: {name}|· 팁: {name}|· 提示：{name}
★ Bestiary!|★ Bestiary!|★ Canavar kitabı!|★ Bestiaire !|★ Bestiariusz!|★ Bestiarium!|★ 도감!|★ 图鉴！
Stammes-Trupp|Tribe squad|Kabile ekibi|Troupe de la tribu|Oddział plemienny|Stamgroep|부족 부대|部落部队
{num} Soldaten|{num} soldiers|{num} asker|{num} soldats|żołnierze: {num}|{num} soldaten|병사 {num}|士兵{num}
{num} Schleud.|{num} slingers|{num} sapan.|{num} frond.|procarze: {num}|{num} sling.|투석병 {num}|投石兵{num}
{num} Keulen|{num} clubs|{num} topuz.|{num} massiers|maczugi: {num}|{num} knots.|곤봉병 {num}|棍棒兵{num}
{num} Reiter|{num} riders|{num} binici|{num} cavaliers|jeźdźcy: {num}|{num} ruiters|기수 {num}|骑兵{num}
Jagd-Gefecht · {name}|Hunt battle · {name}|Av savaşı · {name}|Combat de chasse · {name}|Walka łowiecka · {name}|Jachtgevecht · {name}|사냥 전투 · {name}|狩猎战斗 · {name}
Überspringen|Skip|Atla|Passer|Pomiń|Overslaan|건너뛰기|跳过
Nochmal|Replay|Tekrar|Rejouer|Jeszcze raz|Opnieuw|다시보기|重播
Kampfbericht schließen|Close battle report|Savaş raporunu kapat|Fermer le rapport|Zamknij raport|Gevechtsverslag sluiten|전투 보고 닫기|关闭战报
Gefecht beginnt...|Battle begins...|Savaş başlıyor...|Le combat commence...|Walka się zaczyna...|Het gevecht begint...|전투 시작...|战斗开始...
Konter +{num}%|Counter +{num}%|Karşı +%{num}|Contre +{num} %|Kontra +{num}%|Counter +{num}%|상성 +{num}%|克制+{num}%
Standard-Formation|Standard formation|Standart düzen|Formation standard|Zwykły szyk|Standaardformatie|기본 대형|标准阵型
Besiege Stufe {num}, um Beute freizuschalten, die sich auch ansammelt, während du nicht spielst.|Beat stage {num} to unlock loot that also builds up while you are away.|Sen oynamazken de biriken ganimeti açmak için {num}. aşamayı yen.|Bats l’étape {num} pour débloquer un butin qui s’accumule même hors ligne.|Pokonaj etap {num}, aby odblokować łup zbierany także offline.|Versla fase {num} voor buit die ook groeit als je weg bent.|{num}단계를 이기면 접속하지 않아도 쌓이는 보상이 열립니다.|击败第{num}关即可解锁离线也会累积的战利品。
Angesammelt: {num} Std. {num2} Min.|Collected: {num} h {num2} min|Biriken: {num} sa {num2} dk|Accumulé : {num} h {num2} min|Zebrano: {num} godz. {num2} min|Verzameld: {num} u {num2} min|누적: {num}시간 {num2}분|已累积：{num}小时{num2}分
Angesammelt: {num} Std. {num2} Min. (Lager voll)|Collected: {num} h {num2} min (storage full)|Biriken: {num} sa {num2} dk (depo dolu)|Accumulé : {num} h {num2} min (plein)|Zebrano: {num} godz. {num2} min (pełne)|Verzameld: {num} u {num2} min (vol)|누적: {num}시간 {num2}분 (가득 참)|已累积：{num}小时{num2}分（已满）
max. {num} Std.|max {num} h|en çok {num} sa|max {num} h|maks. {num} godz.|max. {num} u|최대 {num}시간|最多{num}小时
Pro Stunde: {name}|Per hour: {name}|Saatte: {name}|Par heure : {name}|Na godzinę: {name}|Per uur: {name}|시간당: {name}|每小时：{name}
Beute abholen|Collect loot|Ganimeti al|Récupérer le butin|Odbierz łup|Buit ophalen|보상 받기|领取战利品
(Lager voll)|(storage full)|(depo dolu)|(réserve pleine)|(pełne)|(vol)|(가득 참)|（已满）
Noch nichts angesammelt|Nothing collected yet|Henüz bir şey birikmedi|Rien d’accumulé|Nic jeszcze nie zebrano|Nog niets verzameld|아직 쌓인 것이 없습니다|暂无累积
{name} · Stufe {num}|{name} · stage {num}|{name} · aşama {num}|{name} · étape {num}|{name} · etap {num}|{name} · fase {num}|{name} · {num}단계|{name} · 第{num}关
{name} · Trupp {num} gegen {num2}|{name} · squad {num} vs {num2}|{name} · ekip {num} - {num2}|{name} · troupe {num} contre {num2}|{name} · oddział {num} vs {num2}|{name} · groep {num} tegen {num2}|{name} · 부대 {num} vs {num2}|{name} · 部队{num}对{num2}
{name} · Trupp {num} gegen {num2} · Konter-Bonus aktiv|{name} · squad {num} vs {num2} · counter bonus active|{name} · ekip {num} - {num2} · karşı bonusu etkin|{name} · troupe {num} contre {num2} · bonus de contre actif|{name} · oddział {num} vs {num2} · premia kontry|{name} · groep {num} tegen {num2} · counterbonus actief|{name} · 부대 {num} vs {num2} · 상성 보너스|{name} · 部队{num}对{num2} · 克制加成生效
· Konter-Bonus aktiv|· counter bonus active|· karşı bonusu etkin|· bonus de contre actif|· premia kontry|· counterbonus actief|· 상성 보너스 적용|· 克制加成生效
· lokal berechnet|· calculated locally|· yerelde hesaplandı|· calculé localement|· obliczone lokalnie|· lokaal berekend|· 기기에서 계산|· 本地计算
Sieg|Victory|Zafer|Victoire|Zwycięstwo|Overwinning|승리|胜利
Niederlage|Defeat|Yenilgi|Défaite|Porażka|Nederlaag|패배|失败
Weiter!|Onward!|Devam!|En avant !|Dalej!|Verder!|계속!|继续！
Höchste Stufe:|Highest stage:|En yüksek aşama:|Étape la plus haute :|Najwyższy etap:|Hoogste fase:|최고 단계:|最高关卡：
Alle Gebiete bezwungen|All areas conquered|Tüm bölgeler fethedildi|Toutes les zones conquises|Wszystkie obszary zdobyte|Alle gebieden bedwongen|모든 지역 정복|已征服所有区域
Gebiet:|Area:|Bölge:|Zone :|Obszar:|Gebied:|지역:|区域：
Erkundung abgeschlossen|Exploration complete|Keşif tamamlandı|Exploration terminée|Zwiad ukończony|Verkenning voltooid|탐험 완료|探索完成
Du hast alle {num} Stufen besiegt. Deine Idle-Beute sammelt sich weiter an.|You beat all {num} stages. Your idle loot keeps building up.|{num} aşamanın hepsini yendin. Bekleme ganimetin birikmeye devam ediyor.|Tu as vaincu les {num} étapes. Ton butin continue de s’accumuler.|Pokonano wszystkie {num} etapów. Łup nadal się zbiera.|Je hebt alle {num} fases verslagen. Je buit blijft groeien.|{num}단계를 모두 정복했습니다. 방치 보상은 계속 쌓입니다.|你已通过全部{num}关。挂机收益继续累积。
Sieg sicher|Victory certain|Zafer kesin|Victoire assurée|Pewna wygrana|Zege zeker|승리 확실|必胜
Knapp – Sieg möglich|Close – you can win|Zor – kazanabilirsin|Serré – victoire possible|Na styk – da się wygrać|Krap – winnen kan|아슬아슬 – 승리 가능|势均 – 可能取胜
Dein Trupp|Your squad|Ekibin|Ta troupe|Twój oddział|Jouw groep|내 부대|你的部队
Gegner (empfohlen)|Enemy (recommended)|Düşman (önerilen)|Ennemi (conseillé)|Wróg (zalecane)|Vijand (aanbevolen)|적 (권장)|敌人（建议）
Erstbelohnung:|First reward:|İlk ödül:|Première récompense :|Pierwsza nagroda:|Eerste beloning:|첫 보상:|首胜奖励：
Erkundungstrupp|Exploration squad|Keşif ekibi|Troupe d’exploration|Oddział zwiadowczy|Verkenningsgroep|탐험 부대|探索部队
Hier kämpfen nur Helden, je Klasse dein stärkster. Fähigkeiten, Forschung und Begleiter machen den Trupp stärker. Helden auf Märschen sind nicht verfügbar.|Only heroes fight here, your strongest of each class. Skills, research and companions make the squad stronger. Heroes on marches are unavailable.|Burada yalnızca kahramanlar savaşır, her sınıftan en güçlün. Yetenekler, araştırma ve yoldaşlar ekibi güçlendirir. Yürüyüşteki kahramanlar kullanılamaz.|Seuls les héros combattent ici, ton plus fort de chaque classe. Compétences, recherche et compagnons renforcent la troupe. Les héros en marche sont indisponibles.|Walczą tu tylko bohaterowie, najsilniejszy z każdej klasy. Umiejętności, badania i towarzysze wzmacniają oddział. Bohaterowie w marszu są niedostępni.|Hier vechten alleen helden, je sterkste van elke klasse. Vaardigheden, onderzoek en metgezellen maken de groep sterker. Helden op mars zijn niet beschikbaar.|여기서는 영웅만 싸우며, 직업마다 가장 강한 영웅이 나섭니다. 스킬, 연구, 동료가 부대를 강화합니다. 행군 중인 영웅은 쓸 수 없습니다.|这里只有英雄出战，每个职业出最强的一名。技能、研究和伙伴会增强队伍。行军中的英雄不可用。
Stufe {num} verloren – stärke deine Helden und versuche es erneut.|Stage {num} lost – strengthen your heroes and try again.|Aşama {num} kaybedildi – kahramanlarını güçlendirip tekrar dene.|Étape {num} perdue – renforce tes héros et réessaie.|Etap {num} przegrany – wzmocnij bohaterów i spróbuj ponownie.|Fase {num} verloren – maak je helden sterker en probeer het opnieuw.|{num}단계 패배 – 영웅을 강화하고 다시 도전하세요.|第{num}关失败 – 强化英雄后再试一次。
Die Erkundung beginnt neu|Exploration starts over|Keşif yeniden başlıyor|L’exploration recommence|Zwiad zaczyna się od nowa|De verkenning begint opnieuw|탐험이 새로 시작됩니다|探索重新开始
Ab jetzt kämpfen dort nur noch deine Helden.|From now on, only your heroes fight there.|Artık orada yalnızca kahramanların savaşıyor.|Désormais, seuls tes héros y combattent.|Od teraz walczą tam tylko twoi bohaterowie.|Vanaf nu vechten daar alleen je helden.|이제 그곳에서는 영웅만 싸웁니다.|从现在起，那里只有你的英雄出战。
In der Erkundung zählt jetzt allein die Kraft deiner Helden, Soldaten kämpfen dort nicht mehr mit. Deshalb starten alle wieder bei Stufe 1 und bekommen die Belohnungen der Stufen noch einmal. Beute, die du noch nicht abgeholt hattest, liegt diesem Brief bei.|In exploration only the power of your heroes counts now; soldiers no longer fight there. That is why everyone starts again at stage 1 and can earn the stage rewards once more. Loot you had not collected yet is attached to this letter.|Keşifte artık yalnızca kahramanlarının gücü sayılır, askerler orada savaşmaz. Bu yüzden herkes yeniden 1. aşamadan başlar ve aşama ödüllerini bir kez daha kazanabilir. Henüz toplamadığın ganimet bu mektuba eklendi.|En exploration, seule la puissance de tes héros compte désormais, les soldats n’y combattent plus. Tout le monde repart donc de l’étape 1 et peut gagner à nouveau les récompenses des étapes. Le butin que tu n’avais pas encore récupéré est joint à cette lettre.|W zwiadzie liczy się teraz tylko siła bohaterów, żołnierze już tam nie walczą. Dlatego wszyscy zaczynają od etapu 1 i mogą ponownie zdobyć nagrody za etapy. Nieodebrany łup jest dołączony do tego listu.|Bij het verkennen telt nu alleen de kracht van je helden, soldaten vechten daar niet meer mee. Daarom begint iedereen weer bij fase 1 en kun je de beloningen van de fases opnieuw verdienen. Buit die je nog niet had opgehaald, zit bij deze brief.|탐험에서는 이제 영웅의 전투력만 반영되며 병사는 더 이상 싸우지 않습니다. 그래서 모두 1단계부터 다시 시작하고 단계 보상을 한 번 더 받을 수 있습니다. 아직 받지 않은 전리품은 이 편지에 첨부되어 있습니다.|探索现在只计算英雄的战力，士兵不再参战。因此所有人从第1关重新开始，并可再次获得关卡奖励。你尚未领取的战利品已附在这封信中。
Boss ·|Boss ·|Boss ·|Chef ·|Boss ·|Boss ·|보스 ·|首领 ·
Boss · Stufe {num} · {name}|Boss · stage {num} · {name}|Boss · aşama {num} · {name}|Chef · étape {num} · {name}|Boss · etap {num} · {name}|Boss · fase {num} · {name}|보스 · {num}단계 · {name}|首领 · 第{num}关 · {name}
Kampf läuft…|Fighting…|Savaş sürüyor…|Combat en cours…|Trwa walka…|Gevecht bezig…|전투 중…|战斗中…
Stufe {num} angreifen|Attack stage {num}|{num}. aşamaya saldır|Attaquer l’étape {num}|Atakuj etap {num}|Val fase {num} aan|{num}단계 공격|进攻第{num}关
Kein freier Held|No free hero|Boş kahraman yok|Aucun héros libre|Brak wolnego bohatera|Geen vrije held|대기 영웅 없음|没有空闲英雄
Boni für den ganzen Trupp|Bonuses for the whole squad|Tüm ekip için bonuslar|Bonus pour toute la troupe|Premie dla całego oddziału|Bonussen voor het hele team|부대 전체 보너스|全队加成
Fähigkeit gegen diesen Gegner|Skill against this enemy|Bu düşmana karşı yetenek|Compétence contre cet ennemi|Umiejętność przeciw temu wrogowi|Vaardigheid tegen deze vijand|이 적에 대한 기술|针对此敌人的技能
Heldenforschung|Hero research|Kahraman araştırması|Recherche des héros|Badania bohaterów|Heldenonderzoek|영웅 연구|英雄研究
Wildnis-Fähigkeiten|Wilderness skills|Vahşi doğa yetenekleri|Compétences de nature|Umiejętności dziczy|Wildernisvaardigheden|야생 기술|荒野技能
Feuerfürst-Skin|Fire Lord skin|Ateş Lordu görünümü|Skin Seigneur du feu|Skórka Władcy Ognia|Vuurheer-skin|화염 군주 스킨|火焰领主皮肤
Konter-Bonus|Counter bonus|Karşı bonusu|Bonus de contre|Premia kontry|Counterbonus|상성 보너스|克制加成
Gesamtkraft|Total power|Toplam güç|Puissance totale|Łączna moc|Totale kracht|총 전투력|总战力
Die Prozente werden zusammengezählt und erhöhen die Kraft aller Helden im Trupp.|The percentages are added up and raise the power of all heroes in the squad.|Yüzdeler toplanır ve ekipteki tüm kahramanların gücünü artırır.|Les pourcentages s’additionnent et augmentent la puissance de tous les héros de la troupe.|Procenty sumują się i zwiększają moc wszystkich bohaterów w oddziale.|De percentages worden opgeteld en verhogen de kracht van alle helden in het team.|비율은 모두 합산되어 부대 내 모든 영웅의 전투력을 높입니다.|百分比相加后，提升队伍中所有英雄的战力。
Mit einem {name}-Helden im Trupp gibt es einen Konter-Bonus.|A {name} hero in the squad gives a counter bonus.|Ekipte {name} kahramanı varsa karşı bonusu alırsın.|Un héros {name} dans la troupe donne un bonus de contre.|Bohater typu {name} daje premię kontry.|Een {name}-held in de groep geeft een counterbonus.|부대에 {name} 영웅이 있으면 상성 보너스를 받습니다.|队伍中有{name}英雄可获得克制加成。
Idle-Beute|Idle loot|Bekleme ganimeti|Butin passif|Łup bierny|Idle-buit|방치 보상|挂机收益
Sammelt sich automatisch an, auch wenn du nicht spielst.|Builds up automatically, even while you are away.|Sen oynamasan da kendiliğinden birikir.|S’accumule tout seul, même hors ligne.|Zbiera się samo, także gdy nie grasz.|Groeit vanzelf, ook als je niet speelt.|접속하지 않아도 자동으로 쌓입니다.|即使不在线也会自动累积。
Nächste Stufen|Next stages|Sonraki aşamalar|Étapes suivantes|Następne etapy|Volgende fases|다음 단계|后续关卡
Holzfäller-Lichtung|Lumber clearing|Oduncu açıklığı|Clairière des bûcherons|Polana drwali|Houthakkersweide|벌목꾼 공터|伐木林地
Trockene Urzeit-Stämme und angeschwemmtes Brennholz nahe der eigenen Siedlung.|Dry ancient trunks and driftwood near your settlement.|Yerleşimine yakın kuru eski kütükler ve sürüklenen odun.|Troncs anciens secs et bois flotté près de ton village.|Suche pradawne pnie i drewno wyrzucone przez wodę blisko osady.|Droge oerstammen en aangespoeld hout bij je dorp.|거점 근처의 마른 고목과 떠내려온 장작.|据点附近干燥的远古树干和漂来的柴火。
Bernstein-Lager|Amber deposit|Kehribar yatağı|Gisement d’ambre|Złoże bursztynu|Barnsteenlaag|호박석 지대|琥珀矿点
Glühende Bernsteinfelsen im Raptor-Streifgebiet — reich an dichten Fellen und Häuten.|Glowing amber rocks in raptor territory — rich in thick furs and hides.|Raptor bölgesinde kızıl kehribar kayaları — bol kalın post.|Rochers d’ambre en terre de raptors — riches en fourrures épaisses.|Bursztynowe skały na terenie raptorów — bogate w grube skóry.|Gloeiende barnsteenrotsen in raptorgebied — rijk aan dikke vachten.|랩터 영역의 빛나는 호박 바위 — 두꺼운 가죽이 풍부.|迅猛龙出没地的琥珀岩——盛产厚实毛皮。
Urzeit-Jagdgrund|Primal hunting ground|İlkel av sahası|Terrain de chasse primitif|Pradawne łowisko|Oerjachtgrond|원시 사냥터|远古猎场
Rauchendes Jägerlager neben weidenden Pflanzenfressern am westlichen Kraterhang.|A smoking hunter camp beside grazing herbivores on the western crater slope.|Batı krater yamacında otlayan hayvanların yanında dumanlı avcı kampı.|Camp de chasseurs fumant près d’herbivores sur le flanc ouest.|Dymiący obóz łowców obok roślinożerców na zachodnim zboczu.|Rokend jagerskamp naast grazende planteneters op de westhelling.|서쪽 분화구 비탈, 초식공룡 옆의 연기 나는 사냥 야영지.|西侧火山坡上，食草恐龙旁冒烟的猎人营地。
Basalt-Steinbruch|Basalt quarry|Bazalt ocağı|Carrière de basalte|Kamieniołom bazaltu|Basaltgroeve|현무암 채석장|玄武岩采石场
Lava-erleuchteter Geröllbruch mit hochwertigen Basaltblöcken.|Lava-lit rubble pit with fine basalt blocks.|Lav ışığında, kaliteli bazalt bloklu taş yığını.|Éboulis éclairé par la lave, blocs de basalte de qualité.|Oświetlone lawą rumowisko z dobrymi blokami bazaltu.|Door lava verlichte puingroeve met mooie basaltblokken.|용암빛에 비친 좋은 현무암 더미.|熔岩映照的碎石场，盛产优质玄武岩。
Vulkan-Holzschlag|Volcano logging site|Yanardağ ağaç kesim alanı|Coupe du volcan|Wyrąb pod wulkanem|Vulkaankap|화산 벌목장|火山伐木场
Dichtes Holzdepot oberhalb des Lavarings mit kräftigem Bau- und Brennholz.|Dense timber store above the lava ring with sturdy building and fire wood.|Lav halkasının üstünde sağlam yapı ve yakacak odun deposu.|Réserve de bois au-dessus de l’anneau de lave.|Gęsty skład drewna nad pierścieniem lawy.|Dichte houtvoorraad boven de lavaring.|용암 고리 위의 튼튼한 목재 더미.|熔岩环上方的密集木料，结实耐用。
Süd-Knochenfeld|South bone field|Güney kemik sahası|Champ d’os du sud|Południowe pole kości|Zuidelijk bottenveld|남쪽 뼈 벌판|南部骨场
Uralte Lagerstätte zwischen Stegosaurier-Pfaden mit robusten Winterfellen.|Ancient deposit between stegosaur trails with tough winter furs.|Stegosaurus yolları arasında sağlam kış postlu eski yatak.|Ancien gisement entre les pistes de stégosaures, fourrures d’hiver.|Stare złoże wśród ścieżek stegozaurów, mocne zimowe skóry.|Oude vindplaats tussen stegosauruspaden met stevige wintervachten.|스테고사우루스 길 사이의 오래된 터, 튼튼한 겨울 가죽.|剑龙小径间的古老矿点，出产结实冬皮。
Nord-Kraterlager|North crater camp|Kuzey krater kampı|Camp du cratère nord|Obóz przy północnym kraterze|Noordelijk kraterkamp|북쪽 분화구 야영지|北部火山口营地
Hochgelegenes Aschewald-Lager im Norden mit großen Holzreserven.|High ash-forest camp in the north with large wood reserves.|Kuzeyde, bol odunlu yüksek kül ormanı kampı.|Camp en altitude au nord, grandes réserves de bois.|Wysoki obóz w popielnym lesie na północy, dużo drewna.|Hooggelegen asboskamp in het noorden met veel hout.|북쪽 고지의 잿숲 야영지, 목재 풍부.|北方高处的灰烬林营地，木材储量丰富。
Asche-Steinbruch|Ash quarry|Kül ocağı|Carrière de cendres|Popielny kamieniołom|Asgroeve|화산재 채석장|灰烬采石场
Ergiebige Vulkanstein-Ader an der Ostflanke der Zentralcaldera.|Rich volcanic stone vein on the east flank of the central caldera.|Merkez kalderanın doğu yamacında bol volkanik taş damarı.|Riche filon volcanique sur le flanc est de la caldeira.|Bogata żyła skał wulkanicznych na wschodnim zboczu.|Rijke vulkaansteenader op de oostflank van de caldera.|중앙 칼데라 동쪽의 풍부한 화산암 광맥.|中央火山口东坡丰富的火山岩脉。
Mammut-Jagdlager|Mammoth hunting camp|Mamut av kampı|Camp de chasse au mammouth|Obóz łowców mamutów|Mammoetjachtkamp|매머드 사냥 야영지|猛犸猎场营地
Fernes Hochland-Lager nahe gewaltiger Herden mit riesigen Fleischvorräten.|Remote highland camp near mighty herds with huge meat stores.|Dev sürülere yakın, bol etli uzak yayla kampı.|Camp lointain des hauts plateaux près d’immenses troupeaux.|Daleki obóz na wyżynie przy wielkich stadach, mnóstwo mięsa.|Ver hooglandkamp bij grote kuddes met veel vlees.|거대한 무리 근처의 먼 고원 야영지, 고기 풍부.|远方高地营地，毗邻巨大兽群，肉食充足。
Obsidian-Kristallader|Obsidian crystal vein|Obsidyen kristal damarı|Filon de cristal d’obsidienne|Żyła kryształów obsydianu|Obsidiaankristalader|흑요석 수정맥|黑曜石晶脉
Seltene Kristall- und Obsidianformation im Südosten für den späten Siedlungsausbau.|Rare crystal and obsidian formation in the south-east for late upgrades.|Güneydoğuda ileri yapılar için nadir kristal ve obsidyen.|Formation rare de cristal et d’obsidienne au sud-est.|Rzadkie kryształy i obsydian na południowym wschodzie.|Zeldzame kristal- en obsidiaanformatie in het zuidoosten.|후반 증축에 쓰는 남동쪽의 희귀 수정·흑요석.|东南方稀有的水晶黑曜岩，用于后期扩建。
Trockene Urzeit-Stämme und angeschwemmtes Brennholz.|Dry ancient trunks and driftwood.|Kuru eski kütükler ve sürüklenen odun.|Troncs anciens secs et bois flotté.|Suche pradawne pnie i drewno z rzeki.|Droge oerstammen en aangespoeld hout.|마른 고목과 떠내려온 장작.|干燥的远古树干和漂来的柴火。
Dichtes Holzdepot mit kräftigem Bau- und Brennholz.|Dense timber store with sturdy building and fire wood.|Sağlam yapı ve yakacak odun deposu.|Dépôt de bois de construction et de chauffage.|Gęsty skład mocnego drewna.|Dichte voorraad stevig hout.|튼튼한 건축·땔감 목재 더미.|结实的建材与柴火堆。
Aschewald-Forst|Ash forest grove|Kül ormanı korusu|Futaie de la forêt de cendres|Popielny las|Asbosperceel|잿숲 산림|灰烬林场
Hohe Urzeit-Kiefern mit reichem Harz und Bauholz.|Tall ancient pines rich in resin and timber.|Reçine ve kereste dolu yüksek eski çamlar.|Grands pins anciens riches en résine et en bois.|Wysokie pradawne sosny pełne żywicy i drewna.|Hoge oerdennen vol hars en timmerhout.|송진과 목재가 풍부한 키 큰 원시 소나무.|高大的远古松树，富含树脂与木材。
Hochgelegenes Aschewald-Lager mit großen Holzreserven.|High ash-forest camp with large wood reserves.|Bol odunlu yüksek kül ormanı kampı.|Camp en altitude aux grandes réserves de bois.|Wysoki obóz w popielnym lesie, dużo drewna.|Hooggelegen asboskamp met veel hout.|목재가 풍부한 고지 잿숲 야영지.|高处的灰烬林营地，木材丰富。
Ergiebige Vulkanstein-Ader an den Hängen der Caldera.|Rich volcanic stone vein on the caldera slopes.|Kaldera yamaçlarında bol volkanik taş damarı.|Riche filon sur les pentes de la caldeira.|Bogata żyła na zboczach kaldery.|Rijke vulkaansteenader op de calderahellingen.|칼데라 비탈의 풍부한 화산암 광맥.|火山口坡地上丰富的火山岩脉。
Granit-Geröllfeld|Granite boulder field|Granit taş tarlası|Éboulis de granit|Granitowe rumowisko|Granietpuinveld|화강암 돌밭|花岗岩碎石场
Massives Felsfeld für starke Siedlungsmauern.|Massive rock field for strong settlement walls.|Sağlam surlar için dev kaya sahası.|Champ de roches pour des murs solides.|Wielkie pole skał na mocne mury.|Groot rotsveld voor sterke muren.|튼튼한 성벽용 거대한 바위 지대.|适合修筑坚固城墙的巨岩地带。
Seltene Kristall- und Obsidianformation für den späten Ausbau.|Rare crystal and obsidian formation for late upgrades.|İleri yapılar için nadir kristal ve obsidyen.|Formation rare de cristal et d’obsidienne.|Rzadkie kryształy i obsydian na późne rozbudowy.|Zeldzame kristallen en obsidiaan voor latere uitbreidingen.|후반 증축용 희귀 수정·흑요석.|用于后期扩建的稀有水晶黑曜岩。
Rauchendes Jägerlager neben weidenden Pflanzenfressern.|A smoking hunter camp beside grazing herbivores.|Otlayan hayvanların yanında dumanlı avcı kampı.|Camp de chasseurs fumant près d’herbivores.|Dymiący obóz łowców obok roślinożerców.|Rokend jagerskamp naast grazende planteneters.|초식공룡 옆의 연기 나는 사냥 야영지.|食草恐龙旁冒烟的猎人营地。
Hochland-Lager nahe gewaltiger Herden mit reichen Fleischvorräten.|Highland camp near mighty herds with rich meat stores.|Dev sürülere yakın, bol etli yayla kampı.|Camp des hauts plateaux près d’immenses troupeaux.|Obóz na wyżynie przy wielkich stadach.|Hooglandkamp bij grote kuddes met veel vlees.|거대한 무리 근처의 고원 야영지.|高地营地，毗邻兽群，肉食丰富。
Weide-Senke|Grazing hollow|Otlak çukuru|Cuvette aux pâtures|Kotlina pastwisk|Weidekom|방목 분지|牧草洼地
Fruchtbare Ebene mit zahlreichen Urzeit-Herden.|Fertile plain with many primal herds.|Çok sayıda ilkel sürülü bereketli ova.|Plaine fertile aux nombreux troupeaux.|Żyzna równina z wieloma stadami.|Vruchtbare vlakte met veel oerkuddes.|원시 무리가 많은 비옥한 평원.|兽群众多的肥沃平原。
Saurier-Tränke|Dinosaur watering hole|Dinozor sulağı|Abreuvoir des sauriens|Wodopój dinozaurów|Dinodrinkplaats|공룡 물웅덩이|恐龙饮水地
Lebendige Wasserstelle mit reichlich frischer Jagdbeute.|Lively water hole with plenty of fresh game.|Bol taze avlı canlı su başı.|Point d’eau animé, gibier abondant.|Ruchliwy wodopój pełen zwierzyny.|Levendige drinkplaats met veel wild.|신선한 사냥감이 많은 물가.|生机勃勃的水源，猎物充足。
Glühende Bernsteinfelsen — reich an dichten Fellen und Häuten.|Glowing amber rocks — rich in thick furs and hides.|Kızıl kehribar kayaları — bol kalın post.|Rochers d’ambre — riches en fourrures épaisses.|Bursztynowe skały — bogate w grube skóry.|Gloeiende barnsteenrotsen — rijk aan dikke vachten.|빛나는 호박 바위 — 두꺼운 가죽이 풍부.|琥珀岩——盛产厚实毛皮。
Uralte Lagerstätte mit robusten Winterfellen.|Ancient deposit with tough winter furs.|Sağlam kış postlu eski yatak.|Ancien gisement de fourrures d’hiver.|Stare złoże mocnych zimowych skór.|Oude vindplaats met stevige wintervachten.|튼튼한 겨울 가죽이 있는 오래된 터.|出产结实冬皮的古老矿点。
Pelzjäger-Versteck|Trapper hideout|Kürk avcısı sığınağı|Cache des trappeurs|Kryjówka futrzarzy|Schuilplaats van pelsjagers|모피 사냥꾼 은신처|毛皮猎人藏身处
Geschütztes Tal mit warmen Fellen gegen die Eiszeit.|Sheltered valley with warm furs against the cold.|Soğuğa karşı sıcak postlu korunaklı vadi.|Vallée abritée aux fourrures chaudes.|Osłonięta dolina z ciepłymi skórami.|Beschut dal met warme vachten tegen de kou.|추위를 막는 따뜻한 가죽이 있는 골짜기.|避风山谷，出产御寒毛皮。
Frostgrat-Lager|Frost ridge camp|Ayaz sırtı kampı|Camp de la crête gelée|Obóz na mroźnej grani|Vorstkamkamp|서릿발 능선 야영지|霜脊营地
Windumtoste Felsen voller dichter Mammut- und Bärenfelle.|Windswept rocks full of thick mammoth and bear furs.|Kalın mamut ve ayı postlu rüzgârlı kayalar.|Rochers battus par les vents, fourrures de mammouth et d’ours.|Wietrzne skały pełne skór mamutów i niedźwiedzi.|Winderige rotsen vol mammoet- en berenvachten.|매머드와 곰 가죽이 가득한 바람 부는 바위.|狂风岩地，盛产猛犸与熊皮。
Prankenhieb|Claw swipe|Pençe darbesi|Coup de griffe|Cios łapą|Klauwslag|발톱 후려치기|利爪重击
Urzeit-Brüllen|Primal roar|İlkel kükreme|Rugissement primitif|Pradawny ryk|Oergebrul|원시의 포효|远古咆哮
Truppe|Troop|Birlik|Troupe|Oddział|Troep|부대|部队
{name}-Vorstoß|{name} advance|{name} hamlesi|Assaut des {name}|Natarcie: {name}|{name}-uitval|{name} 돌격|{name}突击
Soldaten-Salve|Soldier volley|Asker yaylımı|Salve des soldats|Salwa żołnierzy|Soldatensalvo|병사 일제 공격|士兵齐射
(Konter-Bonus!)|(counter bonus!)|(karşı bonusu!)|(bonus de contre !)|(premia kontry!)|(counterbonus!)|(상성 보너스!)|（克制加成！）
Jagdtrupp|Hunting squad|Av ekibi|Chasseurs|Oddział łowiecki|Jachtgroep|사냥대|狩猎队
{name} setzt „{name2}“ ein und bezwingt {name3} mit {num} Schaden!|{name} uses “{name2}” and brings down {name3} with {num} damage!|{name} “{name2}” kullanıp {name3} hedefini {num} hasarla yendi!|{name} utilise « {name2} » et terrasse {name3} avec {num} dégâts !|{name} używa „{name2}” i powala: {name3} ({num} obrażeń)!|{name} gebruikt “{name2}” en velt {name3} met {num} schade!|{name}이(가) “{name2}”(으)로 {name3}을(를) {num} 피해를 주며 쓰러뜨림!|{name}使用“{name2}”以{num}伤害击败{name3}！
{name} trifft mit „{name2}“ für {num} Schaden.|{name} hits with “{name2}” for {num} damage.|{name} “{name2}” ile {num} hasar verdi.|{name} touche avec « {name2} » : {num} dégâts.|{name} trafia „{name2}” za {num} obrażeń.|{name} raakt met “{name2}” voor {num} schade.|{name}의 “{name2}” 공격, {num} 피해.|{name}以“{name2}”造成{num}伤害。
{name} trifft mit „{name2}“ für {num} Schaden — Kritischer Treffer!|{name} hits with “{name2}” for {num} damage — critical hit!|{name} “{name2}” ile {num} hasar verdi — kritik vuruş!|{name} touche avec « {name2} » : {num} dégâts — coup critique !|{name} trafia „{name2}” za {num} obrażeń — trafienie krytyczne!|{name} raakt met “{name2}” voor {num} schade — voltreffer!|{name}의 “{name2}” 공격, {num} 피해 — 치명타!|{name}以“{name2}”造成{num}伤害——暴击！
— Kritischer Treffer!|— critical hit!|— kritik vuruş!|— coup critique !|— trafienie krytyczne!|— voltreffer!|— 치명타!|——暴击！
{name} fängt den Stoß ab!|{name} blocks the blow!|{name} darbeyi karşıladı!|{name} encaisse le coup !|{name} przyjmuje cios!|{name} vangt de klap op!|{name}이(가) 공격을 막아냄!|{name}挡下了攻击！
{name} greift mit „{name2}“ an ({num} Schaden).|{name} attacks with “{name2}” ({num} damage).|{name} “{name2}” ile saldırıyor ({num} hasar).|{name} attaque avec « {name2} » ({num} dégâts).|{name} atakuje „{name2}” ({num} obrażeń).|{name} valt aan met “{name2}” ({num} schade).|{name}의 “{name2}” 공격 ({num} 피해).|{name}使用“{name2}”进攻（{num}伤害）。
Asche-Compsognathus|Ash compsognathus|Kül compsognathus’u|Compsognathus des cendres|Popielny kompsognat|Ascompsognathus|잿빛 콤프소그나투스|灰烬美颌龙
Glutklauen-Raptor|Emberclaw raptor|Kor pençeli raptor|Raptor griffe-de-braise|Raptor o żarzących szponach|Gloedklauwraptor|불씨발톱 랩터|烬爪迅猛龙
Schwefel-Dilophosaurus|Sulphur dilophosaurus|Kükürt dilophosaurus|Dilophosaure soufré|Siarkowy dilofozaur|Zwaveldilophosaurus|유황 딜로포사우루스|硫磺双脊龙
Basalt-Stegosaurus|Basalt stegosaurus|Bazalt stegosaurus|Stégosaure de basalte|Bazaltowy stegozaur|Basaltstegosaurus|현무암 스테고사우루스|玄武岩剑龙
Obsidian-Triceratops|Obsidian triceratops|Obsidyen triceratops|Tricératops d’obsidienne|Obsydianowy triceratops|Obsidiaantriceratops|흑요석 트리케라톱스|黑曜石三角龙
Magma-Ankylosaurus|Magma ankylosaurus|Magma ankylosaurus|Ankylosaure de magma|Magmowy ankylozaur|Magma-ankylosaurus|마그마 안킬로사우루스|岩浆甲龙
Lavastrom-Spinosaurus|Lava-flow spinosaurus|Lav akıntısı spinosaurus|Spinosaure de lave|Lawowy spinozaur|Lavaspinosaurus|용암류 스피노사우루스|熔流棘龙
Caldera-Tyrannosaurus|Caldera tyrannosaurus|Kaldera tyrannosaurus|Tyrannosaure de la caldeira|Tyranozaur z kaldery|Calderatyrannosaurus|칼데라 티라노사우루스|火山口暴龙
Beutejäger|Scavenger hunter|Ganimet avcısı|Chapardeur|Łupieżca|Buitjager|약탈자|掠食者
Raubsaurier|Predator|Yırtıcı|Prédateur|Drapieżnik|Roofsaurus|포식자|猛兽
Spucker|Spitter|Tükürücü|Cracheur|Plujący|Spuger|독 뱉기|喷毒者
Gepanzert|Armoured|Zırhlı|Cuirassé|Opancerzony|Gepantserd|장갑|装甲
Bollwerk|Bulwark|Kale duvarı|Rempart|Przedmurze|Bolwerk|방벽|壁垒
Festung|Fortress|Hisar|Forteresse|Twierdza|Vesting|요새|堡垒
Apex-Jäger|Apex hunter|Zirve avcısı|Superprédateur|Szczytowy łowca|Toppredator|최상위 포식자|顶级猎手
Urzeit-König|Primal king|İlkel kral|Roi primordial|Pradawny król|Oerkoning|원시의 왕|远古之王
Flinkes Rudel|Nimble pack|Çevik sürü|Meute agile|Zwinne stado|Vlugge roedel|날쌘 무리|敏捷群体
Schneller Flankenangriff|Fast flank attack|Hızlı kanat saldırısı|Attaque de flanc rapide|Szybki atak z flanki|Snelle flankaanval|빠른 측면 공격|快速侧袭
Scharfe Sprungklauen|Sharp leaping claws|Keskin sıçrama pençeleri|Griffes bondissantes|Ostre szpony w skoku|Scherpe springklauwen|날카로운 도약 발톱|锋利跳爪
Hohe Krit-Treffer|Strong critical hits|Güçlü kritik vuruş|Coups critiques puissants|Mocne trafienia krytyczne|Zware voltreffers|강한 치명타|高暴击
Ätzender Schwefel-Speichel|Corrosive sulphur spit|Aşındırıcı kükürt salyası|Crachat de soufre corrosif|Żrąca siarkowa ślina|Bijtend zwavelspeeksel|부식성 유황 침|腐蚀硫磺唾液
Fernkampf-Störung|Disrupts ranged units|Menzilli birlikleri bozar|Gêne les tireurs|Zakłóca strzelców|Stoort schutters|원거리 방해|干扰远程
Obsidian-Rückenplatten|Obsidian back plates|Obsidyen sırt plakaları|Plaques d’obsidienne|Obsydianowe płyty|Obsidiaanrugplaten|흑요석 등판|黑曜石背板
Schwerer Stachelschwanz|Heavy spiked tail|Ağır dikenli kuyruk|Lourde queue à pointes|Ciężki kolczasty ogon|Zware stekelstaart|무거운 가시 꼬리|沉重尾刺
Dreifach-Hornsturm|Triple horn charge|Üçlü boynuz hücumu|Charge à trois cornes|Szarża trzech rogów|Drievoudige hoornstoot|삼중 뿔 돌진|三角冲锋
Massiver Nackenschild|Massive neck frill|Dev boyun kalkanı|Énorme collerette|Potężna kryza|Enorm nekschild|거대한 목 방패|巨型颈盾
Vulkangestein-Panzer|Volcanic rock armour|Volkanik kaya zırhı|Armure de roche volcanique|Pancerz ze skał wulkanicznych|Pantser van vulkaangesteente|화산암 갑옷|火山岩护甲
Erdbeben-Keulenschwanz|Quake club tail|Deprem topuz kuyruk|Queue-massue sismique|Ogon-maczuga|Bevende knotsstaart|지진 곤봉 꼬리|震地尾锤
Glühendes Rückensegel|Glowing back sail|Kızıl sırt yelkeni|Voile dorsale ardente|Żarzący się żagiel|Gloeiend rugzeil|빛나는 등 돛|炽热背帆
Reißende Kiefer-Kombo|Tearing jaw combo|Parçalayıcı çene serisi|Enchaînement de mâchoires|Seria kłapnięć szczęk|Verscheurende kaakcombo|물어뜯기 연속기|撕咬连击
Königs-Brüllen|King’s roar|Kral kükremesi|Rugissement royal|Królewski ryk|Koningsgebrul|왕의 포효|王者咆哮
Knochenbrecher-Biss|Bone-crushing bite|Kemik kıran ısırık|Morsure broie-os|Ugryzienie łamiące kości|Bottenkrakende beet|뼈 분쇄 물기|碎骨撕咬
Unbändige Ausdauer|Untamed stamina|Tükenmez güç|Endurance indomptable|Nieposkromiona wytrzymałość|Ontembaar uithoudingsvermogen|끝없는 지구력|无尽耐力
Meine Siedlung|My settlement|Yerleşimim|Mon village|Moja osada|Mijn dorp|내 거점|我的据点
{num} / {num2} (nächste St. {num3})|{num} / {num2} (next Lv. {num3})|{num} / {num2} (sonraki Sv. {num3})|{num} / {num2} (prochain niv. {num3})|{num} / {num2} (następny poz. {num3})|{num} / {num2} (volgende nv. {num3})|{num} / {num2} (다음 Lv.{num3})|{num} / {num2}（下一级{num3}）
{num}× St.{num2}+ ({num3} frei)|{num}× Lv.{num2}+ ({num3} free)|{num}× Sv.{num2}+ ({num3} boş)|{num}× niv.{num2}+ ({num3} libres)|{num}× poz.{num2}+ ({num3} wolnych)|{num}× nv.{num2}+ ({num3} vrij)|Lv.{num2}+ {num}명 (여유 {num3})|{num2}级以上{num}名（空闲{num3}）
Ausgebildete Soldaten ({num} gewählt)|Trained soldiers ({num} chosen)|Eğitimli askerler ({num} seçildi)|Soldats formés ({num} choisis)|Wyszkoleni żołnierze (wybrano {num})|Getrainde soldaten ({num} gekozen)|훈련된 병사 ({num}명 선택)|受训士兵（已选{num}）
Urzeit-Knochen|Primal bones|İlkel kemik|Os primitifs|Pradawne kości|Oerbotten|원시 뼈|远古骨头
Ausrüstungskiste|Gear chest|Ekipman sandığı|Coffre d’équipement|Skrzynia ekwipunku|Uitrustingskist|장비 상자|装备宝箱
{name} ({num}–{num2})|{name} ({num}–{num2})|{name} ({num}–{num2})|{name} ({num} à {num2})|{name} ({num}–{num2})|{name} ({num}–{num2})|{name} ({num}~{num2})|{name}（{num}–{num2}）
{name} ({num})|{name} ({num})|{name} ({num})|{name} (× {num})|{name} ({num})|{name} ({num})|{name} ({num})|{name}（{num}）
Level {num} · {name}|Level {num} · {name}|Seviye {num} · {name}|Niveau {num} · {name}|Poziom {num} · {name}|Niveau {num} · {name}|{num}레벨 · {name}|{num}级 · {name}
St.{num}|Lv.{num}|Sv.{num}|Niv.{num}|Poz.{num}|Nv.{num}|Lv.{num}|{num}级
Aschetal|Ash Valley|Kül Vadisi|Vallée de Cendres|Dolina Popiołu|Asvallei|재의 골짜기|灰烬谷
Basaltpfad|Basalt Path|Bazalt Yolu|Sentier de Basalte|Bazaltowa Ścieżka|Basaltpad|현무암 길|玄武岩小径
Schwefelsumpf|Sulphur Marsh|Kükürt Bataklığı|Marais de Soufre|Siarkowe Bagno|Zwavelmoeras|유황 늪|硫磺沼泽
Knochenfeld|Bone Field|Kemik Sahası|Champ d’Os|Pole Kości|Bottenveld|뼈 벌판|骨场
Obsidianklippen|Obsidian Cliffs|Obsidyen Kayalıkları|Falaises d’Obsidienne|Obsydianowe Klify|Obsidiaankliffen|흑요석 절벽|黑曜石悬崖
Geysir-Ebene|Geyser Plain|Gayzer Ovası|Plaine des Geysers|Równina Gejzerów|Geiservlakte|간헐천 평원|间歇泉平原
Lavadelta|Lava Delta|Lav Deltası|Delta de Lave|Delta Lawy|Lavadelta|용암 삼각주|熔岩三角洲
Nebelwald|Mist Forest|Sis Ormanı|Forêt de Brume|Mglisty Las|Nevelwoud|안개 숲|迷雾森林
Magma-Schlucht|Magma Gorge|Magma Geçidi|Gorge de Magma|Wąwóz Magmy|Magmakloof|마그마 협곡|岩浆峡谷
Klauengrat|Claw Ridge|Pençe Sırtı|Crête des Griffes|Grzbiet Pazurów|Klauwkam|발톱 능선|利爪山脊
Donnerhochland|Thunder Highlands|Gök Gürültüsü Yaylası|Hautes Terres du Tonnerre|Grzmiące Wyżyny|Donderhoogland|천둥 고원|雷鸣高地
Calderarand|Caldera Rim|Kaldera Kenarı|Bord de la Caldeira|Krawędź Kaldery|Calderarand|칼데라 가장자리|火山口边缘
Zu schwach|Too weak|Çok zayıf|Trop faible|Za słabo|Te zwak|너무 약함|太弱
St. {num}–{num2}|Lv. {num}–{num2}|Sv. {num}–{num2}|Niv. {num}–{num2}|Poz. {num}–{num2}|Nv. {num}–{num2}|Lv.{num}–{num2}|{num}–{num2}级
KK {num}–{num2}|CP {num}–{num2}|SG {num}–{num2}|PC {num}–{num2}|SB {num}–{num2}|GK {num}–{num2}|전투력 {num}–{num2}|战力 {num}–{num2}
vor {num}s|{num}s ago|{num} sn önce|il y a {num} s|{num} s temu|{num} s geleden|{num}초 전|{num}秒前
vor {num}m|{num} min ago|{num} dk önce|il y a {num} min|{num} min temu|{num} min geleden|{num}분 전|{num}分钟前
vor {num} Std.|{num} h ago|{num} sa önce|il y a {num} h|{num} godz. temu|{num} u geleden|{num}시간 전|{num}小时前
vor {num} Tg.|{num} d ago|{num} gün önce|il y a {num} j|{num} dni temu|{num} d geleden|{num}일 전|{num}天前
{num} Soldaten (0 Verluste)|{num} soldiers (0 losses)|{num} asker (0 kayıp)|{num} soldats (0 perte)|żołnierze: {num} (0 strat)|{num} soldaten (0 verliezen)|병사 {num} (손실 0)|士兵{num}（损失0）
{num} Soldaten (−{num2})|{num} soldiers (−{num2})|{num} asker (−{num2})|{num} soldats (−{num2})|żołnierze: {num} (−{num2})|{num} soldaten (−{num2})|병사 {num} (−{num2})|士兵{num}（−{num2}）
+{num} {name}|+{num} {name}|+{num} {name}|+{num} {name}|+{num} {name}|+{num} {name}|+{num} {name}|+{num} {name}
Macht {num} vs {num2}|Power {num} vs {num2}|Güç {num} - {num2}|Puissance {num} vs {num2}|Moc {num} vs {num2}|Kracht {num} vs {num2}|전투력 {num} vs {num2}|战力{num}对{num2}
−{num} GEBLOCKT|−{num} BLOCKED|−{num} ENGELLENDİ|−{num} BLOQUÉ|−{num} ZABLOKOWANE|−{num} GEBLOKT|−{num} 방어|−{num} 格挡
−{num} KRIT!|−{num} CRIT!|−{num} KRİTİK!|−{num} CRITIQUE !|−{num} KRYTYK!|−{num} KRITIEK!|−{num} 치명타!|−{num} 暴击！
BLOCK −{num}|BLOCK −{num}|ENGEL −{num}|BLOCAGE −{num}|BLOK −{num}|BLOK −{num}|방어 −{num}|格挡−{num}
Runde {num} / {num2}|Round {num} / {num2}|Tur {num} / {num2}|Tour {num} / {num2}|Runda {num} / {num2}|Ronde {num} / {num2}|{num} / {num2} 라운드|第{num} / {num2}回合
R{num} · {name} ({skill})|R{num} · {name} ({skill})|T{num} · {name} ({skill})|T{num} · {name} ({skill})|R{num} · {name} ({skill})|R{num} · {name} ({skill})|{num}R · {name} ({skill})|R{num} · {name}（{skill}）
Urzeit-Angriff|Primal attack|İlkel saldırı|Attaque primitive|Pradawny atak|Oeraanval|원시의 공격|远古攻击
{name} greift mit „{name2}“ an ({num} Schaden). {name3} fängt den Stoß ab!|{name} attacks with “{name2}” ({num} damage). {name3} blocks the blow!|{name} “{name2}” ile saldırıyor ({num} hasar). {name3} darbeyi karşıladı!|{name} attaque avec « {name2} » ({num} dégâts). {name3} encaisse le coup !|{name} atakuje „{name2}” ({num} obrażeń). {name3} przyjmuje cios!|{name} valt aan met “{name2}” ({num} schade). {name3} vangt de klap op!|{name}의 “{name2}” 공격 (피해 {num}). {name3}이(가) 공격을 막아냄!|{name}使用“{name2}”攻击（{num}伤害）。{name3}挡下了攻击！
{name} trifft mit „{name2}“ für {num} Schaden. (Konter-Bonus!)|{name} hits with “{name2}” for {num} damage. (counter bonus!)|{name} “{name2}” ile {num} hasar verdi. (karşı bonusu!)|{name} touche avec « {name2} » : {num} dégâts. (bonus de contre !)|{name} trafia „{name2}” za {num} obrażeń. (premia kontry!)|{name} raakt met “{name2}” voor {num} schade. (counterbonus!)|{name}의 “{name2}” 공격, 피해 {num}. (상성 보너스!)|{name}以“{name2}”造成{num}伤害。（克制加成！）
{name} trifft mit „{name2}“ für {num} Schaden — Kritischer Treffer! (Konter-Bonus!)|{name} hits with “{name2}” for {num} damage — critical hit! (counter bonus!)|{name} “{name2}” ile {num} hasar verdi — kritik vuruş! (karşı bonusu!)|{name} touche avec « {name2} » : {num} dégâts — coup critique ! (bonus de contre !)|{name} trafia „{name2}” za {num} obrażeń — trafienie krytyczne! (premia kontry!)|{name} raakt met “{name2}” voor {num} schade — voltreffer! (counterbonus!)|{name}의 “{name2}” 공격, 피해 {num} — 치명타! (상성 보너스!)|{name}以“{name2}”造成{num}伤害——暴击！（克制加成！）
{name} setzt „{name2}“ ein und bezwingt {name3} mit {num} Schaden! (Konter-Bonus!)|{name} uses “{name2}” and brings down {name3} with {num} damage! (counter bonus!)|{name} “{name2}” kullanıp {name3} hedefini {num} hasarla yendi! (karşı bonusu!)|{name} utilise « {name2} » et terrasse {name3} avec {num} dégâts ! (bonus de contre !)|{name} używa „{name2}” i powala: {name3} za {num} obrażeń! (premia kontry!)|{name} gebruikt “{name2}” en velt {name3} met {num} schade! (counterbonus!)|{name}이(가) “{name2}”(으)로 피해 {num}을 입혀 {name3}을(를) 쓰러뜨림! (상성 보너스!)|{name}使用“{name2}”，以{num}伤害击败{name3}！（克制加成！）
{name} (Fernkampf)|{name} (Ranged)|{name} (Uzak dövüş)|{name} (Distance)|{name} (Dystans)|{name} (Afstand)|{name} (원거리)|{name}（远程）
{name} (Nahkampf)|{name} (Melee)|{name} (Yakın dövüş)|{name} (Mêlée)|{name} (Walka wręcz)|{name} (Nabij)|{name} (근접)|{name}（近战）
{name} (Tank)|{name} (Tank)|{name} (Tank)|{name} (Tank)|{name} (Tank)|{name} (Tank)|{name} (탱커)|{name}（坦克）
{name} (Lv.{num} · {name2})|{name} (Lv.{num} · {name2})|{name} (Sv.{num} · {name2})|{name} (niv. {num} · {name2})|{name} (poz. {num} · {name2})|{name} (nv.{num} · {name2})|{name} (Lv.{num} · {name2})|{name}（{num}级 · {name2}）
`;

export const WILD_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
