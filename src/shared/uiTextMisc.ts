/**
 * Texte zu Beschleunigern, Tagesbelohnung, Wiederbelebung, Bauplatz-Wahl und Kopfzeile.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
Ungültiger Beschleuniger.|Invalid speed-up.|Geçersiz hızlandırıcı.|Accélérateur invalide.|Nieprawidłowe przyspieszenie.|Ongeldige versneller.|잘못된 가속 아이템입니다.|无效的加速道具。
{name} ist nicht mehr vorrätig.|{name} is out of stock.|{name} tükendi.|{name} est épuisé.|{name}: brak w zapasie.|{name} is op.|{name} 재고가 없습니다.|{name}已用完。
{name} passt nicht zu diesem Vorgang.|{name} cannot be used here.|{name} bu işleme uygun değil.|{name} ne convient pas ici.|{name} nie pasuje do tej czynności.|{name} past niet bij deze taak.|{name}은(는) 여기에 쓸 수 없습니다.|{name}不适用于此操作。
Kein aktiver Gebäude-Ausbau zum Beschleunigen.|No building upgrade to speed up.|Hızlandırılacak bina işi yok.|Aucun chantier à accélérer.|Brak rozbudowy do przyspieszenia.|Geen bouwtaak om te versnellen.|가속할 건설이 없습니다.|没有可加速的建筑升级。
Keine aktive Technologie-Forschung zum Beschleunigen.|No research to speed up.|Hızlandırılacak araştırma yok.|Aucune recherche à accélérer.|Brak badania do przyspieszenia.|Geen onderzoek om te versnellen.|가속할 연구가 없습니다.|没有可加速的研究。
Keine aktive Truppen-Ausbildung zum Beschleunigen.|No training to speed up.|Hızlandırılacak eğitim yok.|Aucun entraînement à accélérer.|Brak szkolenia do przyspieszenia.|Geen training om te versnellen.|가속할 훈련이 없습니다.|没有可加速的训练。
Keine aktive Heilung im Krankenzelt zum Beschleunigen.|No healing to speed up.|Hızlandırılacak tedavi yok.|Aucun soin à accélérer.|Brak leczenia do przyspieszenia.|Geen genezing om te versnellen.|가속할 치료가 없습니다.|没有可加速的治疗。
Kein aktiver Vorgang zum Beschleunigen.|Nothing to speed up.|Hızlandırılacak işlem yok.|Rien à accélérer.|Nie ma czego przyspieszać.|Niets om te versnellen.|가속할 작업이 없습니다.|没有可加速的任务。
Beschleunigt.|Sped up.|Hızlandırıldı.|Accéléré.|Przyspieszono.|Versneld.|가속했습니다.|已加速。
Wird beim Server ausgeführt …|The server is working on it …|Sunucu işliyor …|Traitement par le serveur …|Serwer wykonuje …|De server voert het uit …|서버에서 처리 중 …|服务器处理中 …
{name} (St. {num}) fertiggestellt! Überschuss erstattet: {name2}|{name} (Lv. {num}) completed! Surplus refunded: {name2}|{name} (Sv. {num}) tamamlandı! Fazlası iade: {name2}|{name} (niv. {num}) terminé ! Surplus remboursé : {name2}|{name} (poz. {num}) ukończone! Zwrot nadwyżki: {name2}|{name} (nv. {num}) voltooid! Overschot terug: {name2}|{name} (Lv.{num}) 완료! 남은 시간 환급: {name2}|{name}（{num}级）已完成！返还多余：{name2}
{name} erreicht Stufe {num}! (+{num2} Knochen, +Saphire)|{name} reached level {num}! (+{num2} bone, +sapphires)|{name} seviye {num} oldu! (+{num2} kemik, +safir)|{name} atteint le niveau {num} ! (+{num2} os, +saphirs)|{name} osiąga poziom {num}! (+{num2} kość, +szafiry)|{name} bereikt niveau {num}! (+{num2} bot, +saffieren)|{name} {num}레벨 달성! (뼈 +{num2}, 사파이어)|{name}达到{num}级！（骨头+{num2}，蓝宝石）
Forschung „{name}“ abgeschlossen! Überschuss erstattet: {name2}|Research “{name}” completed! Surplus refunded: {name2}|“{name}” araştırması bitti! Fazlası iade: {name2}|Recherche « {name} » terminée ! Surplus remboursé : {name2}|Badanie „{name}” ukończone! Zwrot: {name2}|Onderzoek “{name}” voltooid! Overschot terug: {name2}|“{name}” 연구 완료! 환급: {name2}|研究“{name}”完成！返还：{name2}
Forschung „{name}“ abgeschlossen! (+{num} Knochen, +{num2} Saphire)|Research “{name}” completed! (+{num} bone, +{num2} sapphires)|“{name}” araştırması bitti! (+{num} kemik, +{num2} safir)|Recherche « {name} » terminée ! (+{num} os, +{num2} saphirs)|Badanie „{name}” ukończone! (+{num} kość, +{num2} szafirów)|Onderzoek “{name}” voltooid! (+{num} bot, +{num2} saffieren)|“{name}” 연구 완료! (뼈 +{num}, 사파이어 +{num2})|研究“{name}”完成！（骨头+{num}，蓝宝石+{num2}）
Ausbildung fertig: +{num} {name}! Überschuss erstattet: {name2}|Training done: +{num} {name}! Surplus refunded: {name2}|Eğitim bitti: +{num} {name}! Fazlası iade: {name2}|Entraînement terminé : +{num} {name} ! Surplus remboursé : {name2}|Szkolenie gotowe: +{num} {name}! Zwrot: {name2}|Training klaar: +{num} {name}! Overschot terug: {name2}|훈련 완료: {name} +{num}! 환급: {name2}|训练完成：{name}+{num}！返还：{name2}
Ausbildung fertig: +{num} {name}!|Training done: +{num} {name}!|Eğitim bitti: +{num} {name}!|Entraînement terminé : +{num} {name} !|Szkolenie gotowe: +{num} {name}!|Training klaar: +{num} {name}!|훈련 완료: {name} +{num}!|训练完成：{name}+{num}！
Krankenzelt: {num} Einheiten geheilt! Überschuss erstattet: {name}|Infirmary: {num} units healed! Surplus refunded: {name}|Revir: {num} birlik iyileşti! Fazlası iade: {name}|Infirmerie : {num} unités soignées ! Surplus remboursé : {name}|Lazaret: wyleczono {num}! Zwrot: {name}|Ziekentent: {num} eenheden genezen! Overschot terug: {name}|치료소: {num}명 치료! 환급: {name}|医疗帐篷：治愈{num}单位！返还：{name}
Krankenzelt: {num} Einheiten vollständig genesen!|Infirmary: {num} units fully recovered!|Revir: {num} birlik tamamen iyileşti!|Infirmerie : {num} unités rétablies !|Lazaret: {num} jednostek w pełni zdrowych!|Ziekentent: {num} eenheden volledig hersteld!|치료소: {num}명 완치!|医疗帐篷：{num}单位完全康复！
Abgeschlossen! Überschuss erstattet: {name}|Completed! Surplus refunded: {name}|Tamamlandı! Fazlası iade: {name}|Terminé ! Surplus remboursé : {name}|Ukończono! Zwrot: {name}|Voltooid! Overschot terug: {name}|완료! 환급: {name}|完成！返还：{name}
Ausrüstungs-Filter und Sortierung|Gear filter and sorting|Ekipman filtresi ve sıralama|Filtre et tri d’équipement|Filtr i sortowanie ekwipunku|Uitrusting filteren en sorteren|장비 필터·정렬|装备筛选与排序
{num}★ Max|{num}★ max|{num}★ azami|{num}★ au max|{num}★ maks.|{num}★ max.|{num}★ 최대|{num}★已满
Max. Lv. {num}/{num2}|Max Lv. {num}/{num2}|Azami Sv. {num}/{num2}|Niv. max {num}/{num2}|Maks. poz. {num}/{num2}|Max. nv. {num}/{num2}|최대 Lv.{num}/{num2}|最高{num}/{num2}级
Aktives Ritual-Item · Friedhof St. {num} · {num2}× verfügbar|Ritual item · graveyard Lv. {num} · {num2}× available|Ritüel eşyası · mezarlık Sv. {num} · {num2}× mevcut|Objet de rituel · cimetière niv. {num} · {num2}× disponibles|Przedmiot rytualny · cmentarz poz. {num} · dostępne: {num2}×|Ritueelitem · begraafplaats nv. {num} · {num2}× beschikbaar|의식 아이템 · 묘지 Lv.{num} · {num2}개 보유|仪式道具 · 墓地{num}级 · 可用{num2}个
Aktives Ritual-Item · {num}× im Inventar|Ritual item · {num}× in inventory|Ritüel eşyası · envanterde {num}×|Objet de rituel · {num}× dans l’inventaire|Przedmiot rytualny · w ekwipunku: {num}×|Ritueelitem · {num}× in de inventaris|의식 아이템 · 가방에 {num}개|仪式道具 · 背包中{num}个
Friedhof erforderlich|Graveyard required|Mezarlık gerekli|Cimetière requis|Wymagany cmentarz|Begraafplaats vereist|묘지 필요|需要墓地
{num}× Totem|{num}× totem|{num}× totem|{num}× totem rituel|{num}× totem|{num}× totem|토템 {num}개|{num}×图腾
Um gefallene Krieger mit einem|To bring fallen warriors back with a|Ölen savaşçıları bir|Pour ranimer les guerriers tombés avec un|Aby wskrzesić poległych za pomocą|Om gesneuvelden te wekken met een|전사자를|要用
wiederzubeleben, muss der|the|ile diriltmek için|il faut que le|trzeba, aby|moet de|(으)로 부활시키려면|复活阵亡战士，需先在村中建造
Friedhof|graveyard|mezarlık|cimetière|cmentarz|begraafplaats|묘지|墓地
im Dorf errichtet sein.|must be built in the village.|köyde kurulmuş olmalı.|soit construit au village.|stał w wiosce.|in het dorp staan.|마을에 지어야 합니다.|。
Aktuell warten|Right now|Şu anda|Actuellement,|Obecnie|Op dit moment wachten er|현재|目前有
auf ihre Wiedererweckung.|are waiting to be revived.|diriltilmeyi bekliyor.|attendent d’être ranimés.|czeka na wskrzeszenie.|op hun opwekking.|부활을 기다리고 있습니다.|等待复活。
Friedhof errichten →|Build graveyard →|Mezarlık kur →|Construire le cimetière →|Postaw cmentarz →|Begraafplaats bouwen →|묘지 건설 →|建造墓地 →
Voraussetzung: {name}|Requirement: {name}|Şart: {name}|Condition : {name}|Wymaganie: {name}|Vereiste: {name}|조건: {name}|条件：{name}
Krankenzelt St. {num}|Infirmary Lv. {num}|Revir Sv. {num}|Infirmerie niv. {num}|Lazaret poz. {num}|Ziekentent nv. {num}|치료소 Lv.{num}|医疗帐篷{num}级
Gewählt: {num} / {num2} gefallen|Selected: {num} / {num2} fallen|Seçilen: {num} / {num2} ölü|Choisis : {num} / {num2} tombés|Wybrano: {num} / {num2} poległych|Gekozen: {num} / {num2} gesneuveld|선택: 전사 {num} / {num2}|已选：{num} / {num2}阵亡
Gefallene (Friedhof St. {num})|Fallen (graveyard Lv. {num})|Ölenler (mezarlık Sv. {num})|Tombés (cimetière niv. {num})|Polegli (cmentarz poz. {num})|Gesneuvelden (begraafplaats nv. {num})|전사자 (묘지 Lv.{num})|阵亡者（墓地{num}级）
Einheiten wählen ({num} / {num2} pro Totem)|Choose units ({num} / {num2} per totem)|Birlik seç (totem başı {num} / {num2})|Choisir les unités ({num} / {num2} par totem)|Wybierz jednostki ({num} / {num2} na totem)|Eenheden kiezen ({num} / {num2} per totem)|병사 선택 (토템당 {num} / {num2})|选择单位（每图腾{num} / {num2}）
Wiederbelebung auslösen|Start revival|Diriltmeyi başlat|Lancer la résurrection|Rozpocznij wskrzeszenie|Opwekking starten|부활 실행|发动复活
Wiederbelebte Krieger kehren sofort kampfbereit in dein Stammesheer zurück. Ein Ausbau des Friedhofs erhöht die Kapazität pro Totem (+{num} Einheiten/Stufe).|Revived warriors rejoin your army at once, ready to fight. Upgrading the graveyard raises the capacity per totem (+{num} units per level).|Dirilen savaşçılar hemen orduna döner. Mezarlığı yükseltmek totem kapasitesini artırır (seviye başı +{num}).|Les guerriers ranimés rejoignent aussitôt l’armée. Améliorer le cimetière augmente la capacité par totem (+{num} unités/niveau).|Wskrzeszeni od razu wracają do armii. Rozbudowa cmentarza zwiększa pojemność totemu (+{num}/poziom).|Gewekte krijgers keren meteen terug. Een grotere begraafplaats verhoogt de capaciteit per totem (+{num} per niveau).|부활한 전사는 즉시 전투에 복귀합니다. 묘지를 증축하면 토템당 인원이 늘어납니다 (레벨당 +{num}).|复活的战士立即归队。升级墓地可提高每个图腾的容量（每级+{num}单位）。
Einheiten auswählen|Select units|Birlik seç|Sélectionner des unités|Wybierz jednostki|Eenheden selecteren|병사를 선택하세요|请选择单位
{num}× Schamanen-Totem einsetzen ({num2} Einh. wiederbeleben)|Use {num}× shaman totem (revive {num2} units)|{num}× şaman totemi kullan ({num2} birlik dirilt)|Utiliser {num}× totem (ranimer {num2} unités)|Użyj {num}× totemu (wskrześ {num2})|{num}× sjamanentotem inzetten ({num2} wekken)|주술 토템 {num}개 사용 ({num2}명 부활)|使用{num}×萨满图腾（复活{num2}单位）
Alle mit {num}× Schamanen-Totems wiederbeleben|Revive all with {num}× shaman totems|Hepsini {num}× şaman totemiyle dirilt|Tout ranimer avec {num}× totems|Wskrześ wszystkich ({num}× totem)|Allen wekken met {num}× totems|토템 {num}개로 모두 부활|用{num}×图腾全部复活
Schließt sofort ab · Erstattung: {name}|Finishes now · refund: {name}|Hemen biter · iade: {name}|Termine tout de suite · remboursement : {name}|Kończy od razu · zwrot: {name}|Meteen klaar · terug: {name}|즉시 완료 · 환급: {name}|立即完成 · 返还：{name}
Schließt Vorgang sofort ab|Finishes the task now|İşlemi hemen bitirir|Termine la tâche immédiatement|Kończy zadanie od razu|Rondt de taak meteen af|작업을 즉시 완료|立即完成任务
Bestand:|Owned:|Stok:|En stock :|W zapasie:|Voorraad:|보유:|库存：
Verbleibende Zeit|Time remaining|Kalan süre|Temps restant|Pozostały czas|Resterende tijd|남은 시간|剩余时间
Allgemeine Beschleuniger|General speed-ups|Genel hızlandırıcılar|Accélérateurs généraux|Zwykłe przyspieszacze|Algemene versnellers|일반 가속 아이템|通用加速道具
Abgeschlossen: {name}|Completed: {name}|Tamamlandı: {name}|Terminé : {name}|Ukończono: {name}|Voltooid: {name}|완료: {name}|已完成：{name}
Erforscht: {name}|Researched: {name}|Araştırıldı: {name}|Recherché : {name}|Zbadano: {name}|Onderzocht: {name}|연구 완료: {name}|已研究：{name}
{num} Expedition(en) zurückgekehrt|{num} expedition(s) returned|{num} keşif döndü|{num} expédition(s) revenue(s)|Wróciły wyprawy: {num}|{num} expeditie(s) terug|원정 {num}개 귀환|{num}支远征队归来
{num} Sammeltrupp(s) von der Weltkarte geliefert|{num} gathering squad(s) delivered from the world map|Haritadan {num} toplama ekibi teslim etti|{num} troupe(s) de récolte livrée(s)|Dostawy zbieraczy: {num}|{num} verzamelgroep(en) geleverd|채집대 {num}개가 자원 전달|{num}支采集队已送达
+{num} neue(r) Bewohner|+{num} new resident(s)|+{num} yeni sakin|+{num} nouvel(aux) habitant(s)|+{num} nowych mieszkańców|+{num} nieuwe bewoner(s)|새 주민 +{num}|新居民+{num}
Ressourcen|Resources|Kaynaklar|Ressources|Surowce|Grondstoffen|자원|资源
Log|Log|Kayıt|Journal|Dziennik|Logboek|기록|记录
✓ Erhalten|✓ Received|✓ Alındı|✓ Reçu|✓ Odebrane|✓ Ontvangen|✓ 수령 완료|✓ 已获得
TAG {num}|DAY {num}|{num}. GÜN|JOUR {num}|DZIEŃ {num}|DAG {num}|{num}일차|第{num}天
HEUTE|TODAY|BUGÜN|AUJOURD’HUI|DZIŚ|VANDAAG|오늘|今天
sowie|plus|ve ayrıca|ainsi que|oraz|en ook|및|以及
Tag {num}|Day {num}|{num}. gün|Jour {num}|Dzień {num}|Dag {num}|{num}일차|第{num}天
Tägliche Login-Belohnung|Daily login reward|Günlük giriş ödülü|Récompense quotidienne|Codzienna nagroda|Dagelijkse beloning|매일 접속 보상|每日登录奖励
Sichere dir jeden Tag beim ersten Spielstart Saphire und wertvolle Ressourcen-Pakete für dein Dorf.|Get sapphires and resource packs for your village on your first visit each day.|Her gün ilk girişte köyün için safir ve kaynak paketleri al.|Chaque jour, à ta première connexion, reçois saphirs et paquets de ressources.|Codziennie przy pierwszym wejściu odbierz szafiry i paczki surowców.|Haal elke dag bij je eerste bezoek saffieren en grondstofpakketten op.|매일 첫 접속 시 사파이어와 자원 꾸러미를 받으세요.|每天首次进入游戏即可为村庄领取蓝宝石和资源包。
Aktueller Login-Tag|Current login day|Güncel giriş günü|Jour de connexion actuel|Bieżący dzień logowania|Huidige logindag|현재 접속 일차|当前登录天数
Tag {num} / {num2} ({num3} gesamt)|Day {num} / {num2} ({num3} total)|Gün {num} / {num2} (toplam {num3})|Jour {num} / {num2} ({num3} au total)|Dzień {num} / {num2} (łącznie {num3})|Dag {num} / {num2} ({num3} totaal)|{num} / {num2}일 (누적 {num3})|第{num} / {num2}天（累计{num3}）
{num} Saphire|{num} sapphires|{num} safir|{num} saphirs|szafiry: {num}|{num} saffieren|사파이어 {num}|{num}蓝宝石
(im Rucksack einlösbar).|(redeem in your backpack).|(sırt çantasında kullanılır).|(à utiliser dans le sac).|(do użycia w plecaku).|(in de rugzak te gebruiken).|(가방에서 사용).|（在背包中使用）。
Bereit zum Abholen|Ready to collect|Alınmaya hazır|Prêt à récupérer|Gotowe do odbioru|Klaar om op te halen|수령 가능|可领取
Heute bereits abgeholt ✓|Already collected today ✓|Bugün alındı ✓|Déjà récupéré aujourd’hui ✓|Dziś już odebrane ✓|Vandaag al opgehaald ✓|오늘 수령 완료 ✓|今日已领取 ✓
Belohnung abholen (+{num} Saphire & Pakete)|Collect reward (+{num} sapphires & packs)|Ödülü al (+{num} safir ve paket)|Récupérer (+{num} saphirs et paquets)|Odbierz nagrodę (+{num} szafirów i paczki)|Beloning ophalen (+{num} saffieren & pakketten)|보상 받기 (+{num} 사파이어·꾸러미)|领取奖励（+{num}蓝宝石与礼包）
Rucksack öffnen|Open backpack|Sırt çantasını aç|Ouvrir le sac|Otwórz plecak|Rugzak openen|가방 열기|打开背包
Weiter ins Dorf|Continue to the village|Köye devam|Continuer au village|Dalej do wioski|Door naar het dorp|마을로|进入村庄
Feuer|Fire|Ateş|Feu|Ogień|Vuur|불|火
Ausbau läuft|Upgrading|Yükseltiliyor|Chantier en cours|Trwa rozbudowa|Uitbreiding bezig|증축 중|扩建中
Gratis fertig|Finish free|Ücretsiz bitir|Finir gratis|Za darmo|Gratis klaar|무료 완료|免费完成
Leere Fläche|Empty area|Boş alan|Zone libre|Puste pole|Leeg veld|빈 구역|空地
6×6 Bauplatz frei für Siedlungs-Teleport|6×6 site free for a settlement teleport|Işınlanma için 6×6 alan boş|Terrain 6×6 libre pour téléporter|Wolne pole 6×6 na teleport|6×6-bouwplek vrij voor teleport|거점 이동 가능한 6×6 부지|可传送据点的6×6空地
Siedlung teleportieren|Teleport settlement|Yerleşimi ışınla|Téléporter le village|Teleportuj osadę|Dorp teleporteren|거점 이동|传送据点
✓ {num}×{num2} Fläche frei ({num3}/{num4} Kacheln)|✓ {num}×{num2} area free ({num3}/{num4} tiles)|✓ {num}×{num2} alan boş ({num3}/{num4} karo)|✓ Zone {num}×{num2} libre ({num3}/{num4} cases)|✓ Pole {num}×{num2} wolne ({num3}/{num4})|✓ {num}×{num2}-veld vrij ({num3}/{num4} tegels)|✓ {num}×{num2} 구역 비어 있음 ({num3}/{num4}칸)|✓ {num}×{num2}区域空闲（{num3}/{num4}格）
Grid [{num}, {num2}]|Grid [{num}, {num2}]|Izgara [{num}, {num2}]|Grille [{num}, {num2}]|Siatka [{num}, {num2}]|Raster [{num}, {num2}]|좌표 [{num}, {num2}]|网格[{num}, {num2}]
Ziehe die 6×6-Vorschau über das Raster oder tippe ein Ziel an · Karte bleibt verschieb- & zoombar.|Drag the 6×6 preview or tap a target · you can still move and zoom the map.|6×6 önizlemeyi sürükle veya hedefe dokun · harita kaydırılıp yakınlaştırılabilir.|Glisse l’aperçu 6×6 ou touche une cible · la carte reste mobile et zoomable.|Przeciągnij podgląd 6×6 lub dotknij celu · mapę nadal można przesuwać i powiększać.|Sleep het 6×6-voorbeeld of tik een doel aan · de kaart blijft schuif- en zoombaar.|6×6 미리보기를 끌거나 목표를 누르세요 · 지도 이동·확대 가능.|拖动6×6预览或点击目标 · 地图仍可移动缩放。
Abbrechen|Cancel|İptal|Annuler|Anuluj|Annuleren|취소|取消
Teleportieren|Teleport|Işınlan|Téléporter|Teleportuj|Teleporteren|이동|传送
✓ 15×15 Bauplatz gültig|✓ 15×15 site valid|✓ 15×15 alan geçerli|✓ Terrain 15×15 valide|✓ Pole 15×15 poprawne|✓ 15×15-bouwplek geldig|✓ 15×15 부지 가능|✓ 15×15场地有效
Tippe oder ziehe das 15×15 Allianz-Gebietsfeld auf der Karte · umschlossene Allianz-Sammelstellen sammeln automatisch fürs Allianz-Lager.|Tap or drag the 15×15 alliance territory on the map · alliance gathering spots inside it gather automatically for the alliance storage.|15×15 ittifak alanına dokun veya sürükle · içindeki ittifak noktaları depo için otomatik toplar.|Touche ou glisse le territoire 15×15 · les points d’alliance inclus récoltent automatiquement pour l’entrepôt.|Dotknij lub przeciągnij teren 15×15 · złoża sojuszu w środku same zbierają do magazynu.|Tik of sleep het 15×15-alliantiegebied · plekken erbinnen verzamelen vanzelf voor de alliantie.|15×15 연맹 영토를 누르거나 끌어 놓으세요 · 안의 연맹 채집지는 자동으로 창고에 모읍니다.|点击或拖动15×15联盟领地 · 范围内的联盟采集点会自动为联盟仓库采集。
Jetzt errichten|Build now|Şimdi kur|Construire|Buduj teraz|Nu bouwen|지금 건설|立即建造
Details|Details|Ayrıntılar|Détails|Szczegóły|Details|상세|详情
Aufwerten|Upgrade|Yükselt|Améliorer|Ulepsz|Upgraden|강화|升级
Bauen|Build|İnşa et|Construire|Buduj|Bouwen|건설|建造
Bewohner|Villagers|Köylüler|Habitants|Mieszkańcy|Bewoners|주민|居民
Ausbilden|Train|Eğit|Entraîner|Szkól|Trainen|훈련|训练
Forschen|Research|Araştır|Rechercher|Badaj|Onderzoek|연구|研究
Beschwören|Summon|Çağır|Invoquer|Przywołaj|Oproepen|소환|召唤
Heilen|Heal|İyileştir|Soigner|Lecz|Genezen|치료|治疗
Wiederbeleben|Revive|Dirilt|Ranimer|Wskrześ|Opwekken|부활|复活
Tresor|Vault|Kasa|Coffre|Skarbiec|Kluis|금고|金库
Schutz|Defense|Savunma|Défense|Obrona|Verdediging|방어|防御
Schlacht|Battle|Savaş|Bataille|Bitwa|Strijd|전투|战斗
Wirtschaft|Economy|Ekonomi|Économie|Gospodarka|Economie|경제|经济
Grundlagen|Basics|Temeller|Bases|Podstawy|Basis|기초|基础
Stufenforschungen|Tiered research|Aşamalı araştırmalar|Recherches par paliers|Badania stopniowe|Trapsgewijs onderzoek|단계 연구|分级研究
Große Forschungen|Great research|Büyük araştırmalar|Grandes recherches|Wielkie badania|Groot onderzoek|대형 연구|重大研究
Diese Forschungen kommen mit der nächsten Etappe.|This research arrives in the next stage.|Bu araştırmalar bir sonraki aşamada gelecek.|Ces recherches arrivent à la prochaine étape.|Te badania pojawią się w następnym etapie.|Dit onderzoek komt in de volgende fase.|이 연구는 다음 단계에서 추가됩니다.|这些研究将在下一阶段推出。
Marschgröße: {num} von {num2} Soldaten|March size: {num} of {num2} soldiers|Yürüyüş büyüklüğü: {num} / {num2} asker|Taille de marche : {num} sur {num2} soldats|Wielkość marszu: {num} z {num2} żołnierzy|Marsgrootte: {num} van {num2} soldaten|행군 규모: 병사 {num} / {num2}|行军规模：士兵{num}/{num2}
Vulkanasche|Volcanic Ash|Volkan Külü|Cendre volcanique|Popiół wulkaniczny|Vulkaanas|화산재|火山灰
Vulkanasche pro Stunde: {num}|Volcanic ash per hour: {num}|Saatlik volkan külü: {num}|Cendre volcanique par heure : {num}|Popiół wulkaniczny na godzinę: {num}|Vulkaanas per uur: {num}|시간당 화산재: {num}|每小时火山灰：{num}
Vulkanasche: {num} · höchstens {num2} pro Tag|Volcanic ash: {num} · at most {num2} per day|Volkan külü: {num} · günde en fazla {num2}|Cendre volcanique : {num} · {num2} par jour au maximum|Popiół wulkaniczny: {num} · najwyżej {num2} dziennie|Vulkaanas: {num} · hoogstens {num2} per dag|화산재: {num} · 하루 최대 {num2}|火山灰：{num} · 每天最多{num2}
Vulkanasche: {num} % Chance auf {num2} · höchstens {num3} pro Tag|Volcanic ash: {num}% chance of {num2} · at most {num3} per day|Volkan külü: %{num} ihtimalle {num2} · günde en fazla {num3}|Cendre volcanique : {num} % de chance d’en trouver {num2} · {num3} par jour au maximum|Popiół wulkaniczny: {num}% szans na {num2} · najwyżej {num3} dziennie|Vulkaanas: {num}% kans op {num2} · hoogstens {num3} per dag|화산재: {num}% 확률로 {num2} · 하루 최대 {num3}|火山灰：{num}%几率获得{num2} · 每天最多{num3}
Rohstoff für die Forschung im Schamanenzelt. Fundort: Expeditionen & Auto-Idle der Erkundung.|Needed for research in the shaman tent. Found on expeditions and in the exploration idle loot.|Şaman çadırındaki araştırmalar için gerekir. Seferlerden ve keşfin bekleme ganimetinden gelir.|Nécessaire aux recherches de la tente du chaman. Trouvée en expédition et dans le butin passif de l’exploration.|Potrzebny do badań w namiocie szamana. Zdobywany na wyprawach i z bezczynnego łupu eksploracji.|Nodig voor onderzoek in de sjamanentent. Te vinden op expedities en in de inactieve buit van de verkenning.|주술사 천막의 연구에 필요합니다. 원정과 탐험의 방치 보상에서 얻습니다.|萨满帐篷研究所需。通过远征和探索的挂机收益获得。
Noch hat niemand den Vulkan besetzt.|Nobody has held the volcano yet.|Volkanı henüz kimse tutmadı.|Personne n’a encore tenu le volcan.|Nikt jeszcze nie zajął wulkanu.|Nog niemand heeft de vulkaan bezet.|아직 아무도 화산을 점령하지 않았습니다.|还没有人占领过火山。
Sieger der letzten Schlacht:|Winner of the last battle:|Son savaşın galibi:|Vainqueur de la dernière bataille :|Zwycięzca ostatniej bitwy:|Winnaar van de laatste slag:|지난 전투의 승자:|上一场战斗的胜者：
Besetzungszeit dieser Schlacht|Holding time in this battle|Bu savaştaki tutma süresi|Temps d’occupation de cette bataille|Czas okupacji w tej bitwie|Bezettingstijd in deze slag|이번 전투의 점령 시간|本场战斗占领时间
Die längste Besetzungszeit gewinnt. Allianzmitglieder zählen zusammen.|The longest holding time wins. Alliance members count together.|En uzun tutma süresi kazanır. İttifak üyeleri birlikte sayılır.|Le plus long temps d’occupation gagne. Les membres d’une alliance comptent ensemble.|Wygrywa najdłuższy czas okupacji. Członkowie sojuszu liczą się razem.|De langste bezettingstijd wint. Alliantieleden tellen samen.|점령 시간이 가장 긴 쪽이 승리합니다. 연맹원은 합산됩니다.|占领时间最长的一方获胜。联盟成员合并计算。
Besatzung|Garrison|Garnizon|Garnison|Załoga|Bezetting|주둔군|驻军
{num} von {num2} Soldaten|{num} of {num2} soldiers|{num2} askerden {num}|{num} sur {num2} soldats|{num} z {num2} żołnierzy|{num} van {num2} soldaten|병사 {num}/{num2}|士兵 {num}/{num2}
👑 Eroberer: alle Fähigkeiten seiner Helden zählen. ★ Startheld, dessen Fähigkeit mitzählt.|👑 Conqueror: all skills of their heroes count. ★ Lead hero whose skill counts.|👑 Fatih: kahramanlarının tüm yetenekleri sayılır. ★ Yeteneği sayılan öncü kahraman.|👑 Conquérant : toutes les compétences de ses héros comptent. ★ Héros de tête dont la compétence compte.|👑 Zdobywca: liczą się wszystkie umiejętności jego bohaterów. ★ Bohater prowadzący, którego umiejętność się liczy.|👑 Veroveraar: alle vaardigheden van zijn helden tellen. ★ Voorste held wiens vaardigheid meetelt.|👑 정복자: 영웅의 모든 기술이 적용됩니다. ★ 기술이 적용되는 선두 영웅.|👑 征服者：其英雄的所有技能生效。★ 技能生效的首位英雄。
Deine Helden und Soldaten bleiben im Vulkan, bis die Besatzung vertrieben wird. Verletzte aus abgewehrten Angriffen landen direkt im Krankenzelt.|Your heroes and soldiers stay in the volcano until the garrison is driven out. Those wounded in repelled attacks go straight to the infirmary.|Kahramanların ve askerlerin garnizon kovulana dek volkanda kalır. Püskürtülen saldırılarda yaralananlar doğrudan revire gider.|Tes héros et soldats restent dans le volcan jusqu’à ce que la garnison soit chassée. Les blessés des attaques repoussées vont directement à l’infirmerie.|Twoi bohaterowie i żołnierze zostają w wulkanie, dopóki załoga nie zostanie wypędzona. Ranni z odpartych ataków trafiają prosto do lazaretu.|Je helden en soldaten blijven in de vulkaan tot de bezetting wordt verdreven. Gewonden bij afgeslagen aanvallen gaan direct naar de ziekentent.|영웅과 병사는 주둔군이 쫓겨날 때까지 화산에 남습니다. 격퇴한 공격의 부상자는 바로 의무 천막으로 갑니다.|你的英雄和士兵会留在火山中，直到驻军被赶走。击退进攻中受伤者直接送往医疗帐篷。
Feuerfürst|Fire Lord|Ateş Lordu|Seigneur du feu|Władca Ognia|Vuurheer|화염 군주|火焰领主
Wähle den Feuerfürsten (nur einmal möglich):|Choose the Fire Lord (only once):|Ateş Lordu’nu seç (yalnızca bir kez):|Choisis le Seigneur du feu (une seule fois) :|Wybierz Władcę Ognia (tylko raz):|Kies de Vuurheer (slechts één keer):|화염 군주를 선택하세요(한 번만 가능):|选择火焰领主（仅限一次）：
+{num} % Kampfkraft im Vulkan bis zum Ende der nächsten Schlacht.|+{num}% combat power in the volcano until the end of the next battle.|Sonraki savaşın sonuna dek volkanda +%{num} savaş gücü.|+{num} % de puissance au volcan jusqu’à la fin de la prochaine bataille.|+{num}% siły bojowej w wulkanie do końca następnej bitwy.|+{num}% gevechtskracht in de vulkaan tot het einde van de volgende slag.|다음 전투가 끝날 때까지 화산에서 전투력 +{num}%.|直到下一场战斗结束，火山中战力+{num}%。
Aus der letzten Schlacht: der höchste Stand der Siegerbesatzung. Gilt bis zur nächsten Schlacht.|From the last battle: the winning garrison’s best level. Applies until the next battle.|Son savaştan: galip garnizonun en yüksek düzeyi. Sonraki savaşa kadar geçerli.|De la dernière bataille : le meilleur niveau de la garnison victorieuse. Valable jusqu’à la prochaine bataille.|Z ostatniej bitwy: najwyższy poziom zwycięskiej załogi. Obowiązuje do następnej bitwy.|Uit de laatste slag: het hoogste niveau van de winnende bezetting. Geldt tot de volgende slag.|지난 전투 기준: 승리한 주둔군의 최고 수준. 다음 전투까지 적용됩니다.|来自上一场战斗：获胜驻军的最高水平。持续到下一场战斗。
Weltkarte|World map|Dünya haritası|Carte du monde|Mapa świata|Wereldkaart|월드맵|世界地图
Helden|Heroes|Kahramanlar|Héros|Bohaterowie|Helden|영웅|英雄
Inventar|Inventory|Envanter|Inventaire|Ekwipunek|Inventaris|가방|背包
Gebäude|Building|Bina|Bâtiment|Budynek|Gebouw|건물|建筑
Ressourcenübersicht|Resource overview|Kaynak özeti|Aperçu des ressources|Przegląd surowców|Grondstoffenoverzicht|자원 현황|资源总览
Spielerprofil & Einstellungen öffnen|Open profile & settings|Profil ve ayarları aç|Ouvrir profil et réglages|Otwórz profil i ustawienia|Profiel & instellingen openen|프로필·설정 열기|打开个人资料与设置
Spielerprofil und Einstellungen öffnen|Open profile and settings|Profil ve ayarları aç|Ouvrir le profil et les réglages|Otwórz profil oraz ustawienia|Profiel en instellingen openen|프로필 및 설정 열기|打开个人资料和设置
Spielerprofilbild|Player avatar|Oyuncu resmi|Avatar du joueur|Awatar gracza|Spelersavatar|플레이어 사진|玩家头像
Fleisch (Nahrung)|Meat (food)|Et (yiyecek)|Viande (nourriture)|Mięso (żywność)|Vlees (voedsel)|고기 (식량)|肉（食物）
Holz (Bau & Brennstoff)|Wood (building & fuel)|Odun (yapı ve yakıt)|Bois (construction et feu)|Drewno (budowa i opał)|Hout (bouw & brandstof)|나무 (건설·연료)|木材（建造与燃料）
Stein (Bau & Werkzeuge)|Stone (building & tools)|Taş (yapı ve alet)|Pierre (construction et outils)|Kamień (budowa i narzędzia)|Steen (bouw & werktuigen)|돌 (건설·도구)|石头（建造与工具）
Fell (Isolierung & Kleidung)|Hide (insulation & clothing)|Post (yalıtım ve giysi)|Fourrure (isolation et vêtements)|Skóry (izolacja i odzież)|Vacht (isolatie & kleding)|가죽 (보온·의복)|毛皮（保温与衣物）
Saphire (Statt Beschleuniger für Sofort-Abschluss)|Sapphires (finish instantly instead of speed-ups)|Safir (hızlandırıcı yerine anında bitirme)|Saphirs (terminer sans accélérateur)|Szafiry (natychmiastowe ukończenie)|Saffieren (direct afronden i.p.v. versnellers)|사파이어 (가속 대신 즉시 완료)|蓝宝石（代替加速道具立即完成）
Bewohner: Frei / Gesamt|Residents: free / total|Sakinler: boş / toplam|Habitants : libres / total|Mieszkańcy: wolni / razem|Bewoners: vrij / totaal|주민: 여유 / 전체|居民：空闲/总数
Gesamte Kampfkraft anzeigen|Show total power|Toplam gücü göster|Voir la puissance totale|Pokaż łączną moc|Totale kracht tonen|총 전투력 보기|查看总战力
VIP-System & Boni öffnen|Open VIP system & bonuses|VIP sistemi ve bonusları aç|Ouvrir le VIP et les bonus|Otwórz VIP i premie|VIP-systeem & bonussen openen|VIP 시스템·보너스 열기|打开VIP系统与加成
VIP-System und Boni öffnen|Open VIP system and bonuses|VIP sistemini ve bonusları aç|Ouvrir le système VIP et les bonus|Otwórz system VIP i premie|VIP-systeem en bonussen openen|VIP 시스템 및 보너스 열기|打开VIP系统和加成
Stammesprofil öffnen|Open tribe profile|Kabile profilini aç|Ouvrir le profil de tribu|Otwórz profil plemienia|Stamprofiel openen|부족 프로필 열기|打开部落资料
3D Dorf-Ansicht|3D village view|3B köy görünümü|Vue 3D du village|Widok 3D wioski|3D-dorpsweergave|3D 마을 보기|3D村庄视图
Animierte 3D-Urzeit-Siedlung|Animated 3D primal settlement|Canlandırmalı 3B ilkel yerleşim|Village primitif 3D animé|Animowana osada 3D|Geanimeerde 3D-oernederzetting|움직이는 3D 원시 거점|动态3D远古据点
Auf Signalfeuer zentrieren|Centre on the signal fire|İşaret ateşine ortala|Centrer sur le feu de signal|Wyśrodkuj na ognisku|Centreer op het signaalvuur|봉화로 화면 이동|居中到烽火
Urzeit-Weltkarte|Primal world map|İlkel dünya haritası|Carte du monde primitif|Pradawna mapa świata|Oerwereldkaart|원시 월드맵|远古世界地图
Animierte 3D-Urzeit-Weltkarte (1200×1200)|Animated 3D world map (1200×1200)|Canlandırmalı 3B harita (1200×1200)|Carte 3D animée (1200×1200)|Animowana mapa 3D (1200×1200)|Geanimeerde 3D-kaart (1200×1200)|움직이는 3D 월드맵 (1200×1200)|动态3D世界地图（1200×1200）
Vulkanische Urzeit-Weltkarte (1200×1200)|Volcanic world map (1200×1200)|Volkanik dünya haritası (1200×1200)|Carte volcanique (1200×1200)|Wulkaniczna mapa (1200×1200)|Vulkanische kaart (1200×1200)|화산 월드맵 (1200×1200)|火山世界地图（1200×1200）
Auf meine Siedlung zentrieren|Centre on my settlement|Yerleşimime ortala|Centrer sur mon village|Wyśrodkuj na mojej osadzie|Centreer op mijn dorp|내 거점으로 이동|居中到我的据点
Tippen zum Springen (1200×1200)|Tap to jump (1200×1200)|Atlamak için dokun (1200×1200)|Toucher pour sauter (1200×1200)|Dotknij, aby przejść (1200×1200)|Tik om te springen (1200×1200)|눌러서 이동 (1200×1200)|点击跳转（1200×1200）
Weltkarten-Zoom|World map zoom|Harita yakınlaştırma|Zoom de la carte|Przybliżenie mapy|Kaartzoom|월드맵 확대|地图缩放
Hineinzoomen|Zoom in|Yakınlaştır|Zoomer|Przybliż|Inzoomen|확대|放大
Herauszoomen|Zoom out|Uzaklaştır|Dézoomer|Oddal|Uitzoomen|축소|缩小
Gesamtübersicht (1200×1200)|Full overview (1200×1200)|Genel görünüm (1200×1200)|Vue d’ensemble (1200×1200)|Cała mapa (1200×1200)|Totaaloverzicht (1200×1200)|전체 보기 (1200×1200)|全图总览（1200×1200）
Gesamtübersicht|Full overview|Genel görünüm|Vue d’ensemble|Cała mapa|Totaaloverzicht|전체 보기|全图总览
Wildnis-Sammelstelle Infofenster|Gathering spot info window|Toplama noktası bilgi penceresi|Infos du point de récolte|Okno złoża|Infovenster verzamelplek|채집지 정보 창|采集点信息窗
Stammes-Helden|Tribe heroes|Kabile kahramanları|Héros de la tribu|Bohaterowie plemienia|Stamhelden|부족 영웅|部落英雄
Lager-Inventar|Camp inventory|Kamp envanteri|Inventaire du camp|Ekwipunek obozu|Kampinventaris|거점 가방|营地背包
Wildnis und Expeditionen|Wilderness and expeditions|Vahşi doğa ve keşifler|Contrées et expéditions|Dzicz i wyprawy|Wildernis en expedities|야생과 원정|荒野与远征
Allianz-Dashboard|Alliance dashboard|İttifak paneli|Tableau d’alliance|Panel sojuszu|Alliantie-overzicht|연맹 현황판|联盟面板
Hauptnavigation|Main navigation|Ana menü|Navigation principale|Menu główne|Hoofdnavigatie|주 메뉴|主导航
Jagdkampf-Animation und Kampf-Log|Hunt fight animation and battle log|Av savaşı animasyonu ve savaş kaydı|Animation de chasse et journal|Animacja walki i dziennik|Jachtanimatie en gevechtslog|사냥 전투 화면과 기록|狩猎战斗动画与记录
Persistente Urzeit-Siedlung im Schatten vulkanischer Asche-Nächte|Persistent primal settlement in the shadow of volcanic ash nights|Volkanik kül gecelerinin gölgesinde kalıcı ilkel yerleşim|Village primitif persistant sous les nuits de cendres|Trwała pradawna osada w cieniu nocy popiołu|Blijvende oernederzetting onder vulkanische asnachten|화산재 밤의 그늘 아래 영속하는 원시 거점|火山灰夜阴影下的永续远古据点
Neuer Stamm bereit am Großen Signalfeuer|A new tribe is ready at the great signal fire|Büyük işaret ateşinde yeni kabile hazır|Une nouvelle tribu attend au grand feu|Nowe plemię czeka przy wielkim ognisku|Nieuwe stam staat klaar bij het grote vuur|거대 봉화에 새 부족이 준비되었습니다|大烽火旁的新部落已就绪
Siedlung betreten|Enter settlement|Yerleşime gir|Entrer au village|Wejdź do osady|Nederzetting betreden|거점 입장|进入据点
Gebäude antippen · Arbeiter zuweisen · Feuer-Glut sichern|Tap buildings · assign workers · keep the embers alive|Binalara dokun · işçi ata · koru canlı tut|Touche les bâtiments · affecte des ouvriers · garde les braises|Dotykaj budynków · przydzielaj pracowników · pilnuj żaru|Tik op gebouwen · verdeel arbeiders · houd de gloed brandend|건물 누르기 · 일꾼 배치 · 불씨 지키기|点击建筑 · 分配工人 · 守住余烬
Ashvale Tribes Logo|Ashvale Tribes logo|Ashvale Tribes logosu|Logo Ashvale Tribes|Logo Ashvale Tribes (PL)|Ashvale Tribes-logo|Ashvale Tribes 로고|Ashvale Tribes 标志
Helden ({num}/{num2})|Heroes ({num}/{num2})|Kahramanlar ({num}/{num2})|Héros ({num}/{num2})|Bohaterowie ({num}/{num2})|Helden ({num}/{num2})|영웅 ({num}/{num2})|英雄（{num}/{num2}）
Der zuerst gewählte Held ist der Startheld.|The hero you pick first is the lead hero.|İlk seçtiğin kahraman öncü kahramandır.|Le premier héros choisi est le héros de tête.|Pierwszy wybrany bohater jest bohaterem prowadzącym.|De eerst gekozen held is de voorste held.|처음 고른 영웅이 선두 영웅입니다.|最先选择的英雄为首位英雄。
Keine freien Helden.|No free heroes.|Boşta kahraman yok.|Aucun héros libre.|Brak wolnych bohaterów.|Geen vrije helden.|남는 영웅이 없습니다.|没有空闲英雄。
Der Vulkan-Schild ist aktiv.|The volcano shield is active.|Volkan kalkanı etkin.|Le bouclier du volcan est actif.|Tarcza wulkanu jest aktywna.|Het vulkaanschild is actief.|화산 보호막이 활성화되어 있습니다.|火山护盾已启动。
Diese Rally gehört zu einer anderen Allianz.|This rally belongs to another alliance.|Bu ralli başka bir ittifaka ait.|Ce ralliement appartient à une autre alliance.|Ta zbiórka należy do innego sojuszu.|Deze rally hoort bij een andere alliantie.|이 집결은 다른 연맹의 것입니다.|该集结属于另一个联盟。
🚩 Allianz-Rally auf den Vulkan|🚩 Alliance rally on the volcano|🚩 Volkana ittifak rallisi|🚩 Ralliement d'alliance sur le volcan|🚩 Zbiórka sojuszu na wulkan|🚩 Alliantierally op de vulkaan|🚩 화산 연맹 집결|🚩 对火山发起联盟集结
Rally-Bonus|Rally bonus|Ralli bonusu|Bonus de ralliement|Premia zbiórki|Rallybonus|집결 보너스|集结加成
Vom Starter zählen alle Fähigkeiten, von den 4 Mitstreitern mit den stärksten Startheldern je eine.|All of the starter's skills count, plus one from each of the 4 joiners with the strongest lead heroes.|Başlatanın tüm yetenekleri, en güçlü öncü kahramana sahip 4 katılımcının da birer yeteneği sayılır.|Toutes les compétences du lanceur comptent, plus une de chacun des 4 participants aux héros de tête les plus forts.|Liczą się wszystkie umiejętności inicjatora oraz po jednej od 4 uczestników z najsilniejszymi bohaterami prowadzącymi.|Alle vaardigheden van de starter tellen, plus één van elk van de 4 deelnemers met de sterkste voorste helden.|시작한 사람의 모든 기술과, 선두 영웅이 가장 강한 참가자 4명의 기술 하나씩이 적용됩니다.|发起者的全部技能生效，另加首位英雄最强的4名参与者各一个技能。
Ohne Helden|No heroes|Kahramansız|Sans héros|Bez bohaterów|Zonder helden|영웅 없음|无英雄
Angriff auf das Dinonest abgewehrt|Attack on the dino nest repelled|Dino yuvasına saldırı püskürtüldü|Attaque contre le nid repoussée|Atak na gniazdo odparty|Aanval op het dinonest afgeslagen|공룡 둥지 공격을 막았습니다|恐龙巢穴的进攻已击退
Aus dem Dinonest vertrieben|Driven out of the dino nest|Dino yuvasından sürüldün|Chassé du nid de dinosaures|Wyparty z gniazda dinozaurów|Uit het dinonest verdreven|공룡 둥지에서 쫓겨났습니다|被赶出恐龙巢穴
{num} Soldaten wurden verletzt und liegen im Krankenzelt. Der Rest hält {num2}.|{num} soldiers were wounded and are in the infirmary. The rest hold {num2}.|{num} asker yaralandı ve revirde. Kalanlar {num2} tutuyor.|{num} soldats sont blessés et à l’infirmerie. Les autres tiennent {num2}.|{num} żołnierzy rannych leży w lazarecie. Reszta trzyma {num2}.|{num} soldaten zijn gewond en liggen in de ziekenboeg. De rest houdt {num2}.|병사 {num}명이 부상으로 의무실에 있습니다. 나머지는 {num2} 지킵니다.|{num}名士兵受伤，正在医帐中。其余仍守住{num2}。
das Nest|the nest|yuva|le nid|gniazdo|het nest|둥지|巢穴
Dinonest Nordwest|Northwest dino nest|Kuzeybatı dino yuvası|Nid du nord-ouest|Gniazdo północno-zachodnie|Noordwestelijk dinonest|북서 공룡 둥지|西北恐龙巢穴
Dinonest Nordost|Northeast dino nest|Kuzeydoğu dino yuvası|Nid du nord-est|Gniazdo północno-wschodnie|Noordoostelijk dinonest|북동 공룡 둥지|东北恐龙巢穴
Dinonest Südwest|Southwest dino nest|Güneybatı dino yuvası|Nid du sud-ouest|Gniazdo południowo-zachodnie|Zuidwestelijk dinonest|남서 공룡 둥지|西南恐龙巢穴
Dinonest Südost|Southeast dino nest|Güneydoğu dino yuvası|Nid du sud-est|Gniazdo południowo-wschodnie|Zuidoostelijk dinonest|남동 공룡 둥지|东南恐龙巢穴
🥚 Stamm „{num}“ hat das {num2} eingenommen!|🥚 Tribe “{num}” has taken the {num2}!|🥚 “{num}” kabilesi {num2} ele geçirdi!|🥚 La tribu « {num} » a pris le {num2} !|🥚 Plemię „{num}” zajęło {num2}!|🥚 Stam “{num}” heeft het {num2} ingenomen!|🥚 “{num}” 부족이 {num2}를 점령했습니다!|🥚 部落“{num}”占领了{num2}！
Dieses Dinonest gibt es nicht.|This dino nest does not exist.|Böyle bir dino yuvası yok.|Ce nid n’existe pas.|Takie gniazdo nie istnieje.|Dit dinonest bestaat niet.|존재하지 않는 공룡 둥지입니다.|该恐龙巢穴不存在。
Kampfkraft der Besatzung: {num}|Garrison power: {num}|Garnizon gücü: {num}|Puissance de la garnison : {num}|Siła załogi: {num}|Kracht van de bezetting: {num}|주둔군 전투력: {num}|驻军战力：{num}
Besatzung: {num} von {num2} Soldaten|Garrison: {num} of {num2} soldiers|Garnizon: {num} / {num2} asker|Garnison : {num} sur {num2} soldats|Załoga: {num} z {num2} żołnierzy|Bezetting: {num} van {num2} soldaten|주둔군: 병사 {num} / {num2}|驻军：士兵{num}/{num2}
Neutrale Wächter|Neutral guardians|Tarafsız muhafızlar|Gardiens neutres|Neutralni strażnicy|Neutrale wachters|중립 수호자|中立守卫
Deine Besatzung: {num} Soldaten|Your garrison: {num} soldiers|Senin garnizonun: {num} asker|Ta garnison : {num} soldats|Twoja załoga: {num} żołnierzy|Jouw bezetting: {num} soldaten|내 주둔군: 병사 {num}명|你的驻军：{num}名士兵
Ein Nest in fremder Hand schickt später Dinoschwärme auf den Vulkan.|Later, a nest held by another side will send dino swarms at the volcano.|Başka bir tarafın elindeki yuva ileride yanardağa dino sürüleri gönderecek.|Plus tard, un nid tenu par un autre camp enverra des nuées de dinos sur le volcan.|Później gniazdo w obcych rękach będzie wysyłać roje dinozaurów na wulkan.|Later stuurt een nest van een andere partij dinozwermen op de vulkaan af.|이후 다른 진영이 차지한 둥지는 화산에 공룡 떼를 보냅니다.|今后，敌方占据的巢穴会向火山派出恐龙群。
Die Nester sind nur während der Vulkanschlacht angreifbar.|Nests can only be attacked during the volcano battle.|Yuvalara yalnızca yanardağ savaşı sırasında saldırılabilir.|Les nids ne sont attaquables que pendant la bataille du volcan.|Gniazda można atakować tylko podczas bitwy o wulkan.|Nesten zijn alleen aan te vallen tijdens de vulkaanslag.|둥지는 화산 전투 중에만 공격할 수 있습니다.|只有在火山之战期间才能进攻巢穴。
Der Server ist nicht erreichbar.|The server cannot be reached.|Sunucuya ulaşılamıyor.|Le serveur est injoignable.|Serwer jest nieosiągalny.|De server is niet bereikbaar.|서버에 연결할 수 없습니다.|无法连接服务器。
🛡 Besatzung im Dinonest verstärkt!|🛡 Dino nest garrison reinforced!|🛡 Dino yuvası garnizonu güçlendirildi!|🛡 Garnison du nid renforcée !|🛡 Załoga gniazda wzmocniona!|🛡 Bezetting van het nest versterkt!|🛡 둥지 주둔군을 강화했습니다!|🛡 巢穴驻军已增援！
Der Angriff auf das Dinonest wurde abgewehrt. Die Überlebenden sind heimgekehrt.|The attack on the dino nest was repelled. The survivors have returned home.|Dino yuvasına saldırı püskürtüldü. Hayatta kalanlar eve döndü.|L’attaque du nid a été repoussée. Les survivants sont rentrés.|Atak na gniazdo został odparty. Ocalali wrócili do domu.|De aanval op het nest is afgeslagen. De overlevenden zijn thuis.|둥지 공격이 막혔습니다. 생존자들이 귀환했습니다.|对巢穴的进攻被击退。幸存者已返回。
🥚 Dinonest eingenommen!|🥚 Dino nest captured!|🥚 Dino yuvası ele geçirildi!|🥚 Nid capturé !|🥚 Gniazdo zdobyte!|🥚 Dinonest ingenomen!|🥚 공룡 둥지를 점령했습니다!|🥚 已占领恐龙巢穴！
Dinonest angreifen|Attack dino nest|Dino yuvasına saldır|Attaquer le nid|Atakuj gniazdo|Dinonest aanvallen|공룡 둥지 공격|进攻恐龙巢穴
⚔ Allein angreifen|⚔ Attack alone|⚔ Tek başına saldır|⚔ Attaquer seul|⚔ Atakuj samodzielnie|⚔ Alleen aanvallen|⚔ 단독 공격|⚔ 单独进攻
🛡 Besatzung verstärken|🛡 Reinforce garrison|🛡 Garnizonu güçlendir|🛡 Renforcer la garnison|🛡 Wzmocnij załogę|🛡 Bezetting versterken|🛡 주둔군 강화|🛡 增援驻军
🚩 Allianz-Rally|🚩 Alliance rally|🚩 İttifak rallisi|🚩 Ralliement d’alliance|🚩 Zbiórka sojuszu|🚩 Alliantierally|🚩 연맹 집결|🚩 联盟集结
Alle Marschwarteschlangen sind belegt.|All march queues are busy.|Tüm yürüyüş sıraları dolu.|Toutes les files de marche sont occupées.|Wszystkie kolejki marszu są zajęte.|Alle marswachtrijen zijn bezet.|모든 행군 대기열이 사용 중입니다.|所有行军队列已占用。
Besatzer:|Holder:|Sahibi:|Occupant :|Właściciel:|Bezetter:|점령자:|占领者：
Kampf um die Vulkan-Zitadelle|Battle for the volcano citadel|Volkan hisarı savaşı|Bataille pour la citadelle du volcan|Bitwa o cytadelę wulkanu|Strijd om de vulkaancitadel|화산 성채 전투|火山要塞之战
Ein Nest in fremder Hand schickt alle 30 Sekunden einen Dinoschwarm auf den Vulkan.|A nest held by another side sends a dino swarm at the volcano every 30 seconds.|Başka tarafın elindeki yuva her 30 saniyede yanardağa bir dino sürüsü gönderir.|Un nid tenu par un autre camp envoie une nuée de dinos sur le volcan toutes les 30 secondes.|Gniazdo w obcych rękach co 30 sekund wysyła rój dinozaurów na wulkan.|Een nest van een andere partij stuurt elke 30 seconden een dinozwerm op de vulkaan af.|다른 진영의 둥지는 30초마다 화산에 공룡 떼를 보냅니다.|敌方占据的巢穴每30秒向火山派出一群恐龙。
🦖 Dinoschwärme aus {num} fremden Nestern: {num2} Verwundete alle 30 Sekunden. Erobere die Nester, um sie zu stoppen.|🦖 Dino swarms from {num} enemy nests: {num2} wounded every 30 seconds. Capture the nests to stop them.|🦖 {num} düşman yuvasından dino sürüleri: her 30 saniyede {num2} yaralı. Durdurmak için yuvaları ele geçir.|🦖 Nuées de dinos de {num} nids ennemis : {num2} blessés toutes les 30 secondes. Capturez les nids pour les arrêter.|🦖 Roje dinozaurów z {num} wrogich gniazd: {num2} rannych co 30 sekund. Zdobądź gniazda, aby je zatrzymać.|🦖 Dinozwermen uit {num} vijandige nesten: {num2} gewonden per 30 seconden. Verover de nesten om ze te stoppen.|🦖 적 둥지 {num}곳의 공룡 떼: 30초마다 부상자 {num2}명. 막으려면 둥지를 점령하세요.|🦖 来自{num}个敌方巢穴的恐龙群：每30秒{num2}名伤员。占领巢穴即可阻止。
Dinoschwarm: {num} Verwundete im Krankenzelt, {num2} Gefallene.|Dino swarm: {num} wounded in the infirmary, {num2} fallen.|Dino sürüsü: revirde {num} yaralı, {num2} kayıp.|Nuée de dinos : {num} blessés à l’infirmerie, {num2} morts.|Rój dinozaurów: {num} rannych w lazarecie, {num2} poległych.|Dinozwerm: {num} gewonden in de ziekenboeg, {num2} gesneuveld.|공룡 떼: 의무실 부상자 {num}명, 전사자 {num2}명.|恐龙群：医帐伤员{num}名，阵亡{num2}名。
🦖 Dinoschwärme greifen die Besatzung der Vulkan-Zitadelle an!|🦖 Dino swarms are attacking the garrison of the volcano citadel!|🦖 Dino sürüleri yanardağ hisarının garnizonuna saldırıyor!|🦖 Des nuées de dinos attaquent la garnison de la citadelle du volcan !|🦖 Roje dinozaurów atakują załogę cytadeli wulkanu!|🦖 Dinozwermen vallen de bezetting van de vulkaancitadel aan!|🦖 공룡 떼가 화산 성채 주둔군을 공격합니다!|🦖 恐龙群正在进攻火山要塞的驻军！
Dinoschwarm|Dino swarm|Dino sürüsü|Nuée de dinos|Rój dinozaurów|Dinozwerm|공룡 떼|恐龙群
`;

export const MISC_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
