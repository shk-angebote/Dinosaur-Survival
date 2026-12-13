/**
 * Texte für Oberflächen, die ihre Textschlüssel schon abfragen, aber noch keine Einträge hatten
 * (Vulkan, Postfach, Chat, Profil, Kampfkraft, Bauleiste, VIP-Meldungen, Marktplatz).
 * Reihenfolge je Zeile: de, en, tr, fr, pl, nl, ko, zh.
 */
import type { LanguageCode } from './i18n';

const ORDER: readonly LanguageCode[] = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];
type Row = [string, string, string, string, string, string, string, string];

const ROWS: Record<string, Row> = {
  // Kopfzeile, Allianz, Bauleiste
  'alliance.subtitleNoAlliance': ['Noch in keiner Allianz', 'Not in an alliance yet', 'Henüz bir ittifakta değilsin', 'Pas encore d’alliance', 'Nie należysz jeszcze do sojuszu', 'Nog geen alliantie', '아직 동맹이 없습니다', '尚未加入联盟'],
  'hud.levelShort': ['St.', 'Lv.', 'Sv.', 'Niv.', 'Poz.', 'Nv.', 'Lv.', 'Lv.'],
  'drawer.permanentActive': ['Dauerhaft aktiv', 'Permanently active', 'Kalıcı olarak etkin', 'Actif en permanence', 'Aktywne na stałe', 'Permanent actief', '영구 활성', '永久启用'],
  'drawer.expiredCompleting': ['Abgelaufen – laufender Bau wird noch fertig', 'Expired – current build will still finish', 'Süresi doldu – süren inşaat tamamlanacak', 'Expiré – la construction en cours se termine', 'Wygasło – trwająca budowa zostanie ukończona', 'Verlopen – huidige bouw wordt nog afgemaakt', '만료됨 – 진행 중인 건설은 완료됩니다', '已到期 – 当前建造仍会完成'],
  'drawer.permanentUnlocked': ['Dauerhaft freigeschaltet', 'Permanently unlocked', 'Kalıcı olarak açıldı', 'Débloqué définitivement', 'Odblokowane na stałe', 'Permanent ontgrendeld', '영구 해금', '永久解锁'],
  'drawer.active': ['Aktiv', 'Active', 'Etkin', 'Actif', 'Aktywne', 'Actief', '활성', '启用中'],

  // Postfach
  'mail.title': ['Postfach', 'Mailbox', 'Posta kutusu', 'Messagerie', 'Skrzynka', 'Postvak', '우편함', '邮箱'],
  'mail.tab.wars': ['Kämpfe', 'Battles', 'Savaşlar', 'Combats', 'Bitwy', 'Gevechten', '전투', '战斗'],
  'mail.tab.alliance': ['Allianz', 'Alliance', 'İttifak', 'Alliance', 'Sojusz', 'Alliantie', '동맹', '联盟'],
  'mail.tab.system': ['System', 'System', 'Sistem', 'Système', 'System', 'Systeem', '시스템', '系统'],
  'mail.tab.reports': ['Berichte', 'Reports', 'Raporlar', 'Rapports', 'Raporty', 'Rapporten', '보고서', '报告'],
  'mail.tab.starred': ['Markiert', 'Starred', 'Yıldızlı', 'Favoris', 'Oznaczone', 'Gemarkeerd', '중요', '已标星'],
  'mail.sharedChatReport': ['Aus dem Chat geteilt', 'Shared from chat', 'Sohbetten paylaşıldı', 'Partagé depuis le chat', 'Udostępnione z czatu', 'Gedeeld vanuit de chat', '채팅에서 공유됨', '来自聊天分享'],
  'mail.emptyTitle': ['Keine Nachrichten unter „{tab}“', 'No messages in “{tab}”', '“{tab}” içinde mesaj yok', 'Aucun message dans « {tab} »', 'Brak wiadomości w „{tab}”', 'Geen berichten in “{tab}”', '“{tab}”에 메시지가 없습니다', '“{tab}”中没有消息'],
  'mail.emptySub': ['Neue Berichte und Meldungen erscheinen hier.', 'New reports and notices will appear here.', 'Yeni raporlar ve bildirimler burada görünür.', 'Les nouveaux rapports et avis apparaîtront ici.', 'Nowe raporty i komunikaty pojawią się tutaj.', 'Nieuwe rapporten en meldingen verschijnen hier.', '새 보고서와 알림이 여기에 표시됩니다.', '新的报告和通知会显示在这里。'],
  'mail.deleteRead': ['Gelesene löschen', 'Delete read', 'Okunanları sil', 'Supprimer les lus', 'Usuń przeczytane', 'Gelezen verwijderen', '읽은 항목 삭제', '删除已读'],
  'mail.readAndClaimAll': ['Alle lesen und abholen', 'Read and claim all', 'Tümünü oku ve al', 'Tout lire et récupérer', 'Przeczytaj i odbierz wszystko', 'Alles lezen en ophalen', '모두 읽고 받기', '全部阅读并领取'],
  'mail.delete': ['Löschen', 'Delete', 'Sil', 'Supprimer', 'Usuń', 'Verwijderen', '삭제', '删除'],
  'mail.star': ['Markieren', 'Star', 'Yıldızla', 'Favori', 'Oznacz', 'Markeren', '표시', '标星'],
  'mail.share': ['Teilen', 'Share', 'Paylaş', 'Partager', 'Udostępnij', 'Delen', '공유', '分享'],

  // Kampfkraft-Fenster
  'power.stat.defense': ['Verteidigung', 'Defense', 'Savunma', 'Défense', 'Obrona', 'Verdediging', '방어력', '防御'],
  'power.stat.slingerAbbr': ['Schleud.', 'Sling.', 'Sapan', 'Frond.', 'Proc.', 'Sling.', '투석', '投石'],
  'power.stat.clubmanAbbr': ['Keulen', 'Clubs', 'Topuz', 'Massue', 'Pałk.', 'Knots', '곤봉', '棍棒'],
  'power.stat.riderAbbr': ['Reiter', 'Riders', 'Süvari', 'Caval.', 'Jeźdź.', 'Ruiters', '기수', '骑兵'],
  'power.stat.fallen': ['gefallen', 'fallen', 'şehit', 'morts', 'poległych', 'gesneuveld', '전사', '阵亡'],
  'power.stat.injured': ['verletzt', 'injured', 'yaralı', 'blessés', 'rannych', 'gewond', '부상', '受伤'],
  'power.stat.infirmaryInfo': ['Lazarett Stufe {lvl} · Platz {cap}', 'Infirmary level {lvl} · capacity {cap}', 'Revir seviye {lvl} · kapasite {cap}', 'Infirmerie niveau {lvl} · capacité {cap}', 'Lazaret poziom {lvl} · miejsca {cap}', 'Ziekenboeg niveau {lvl} · plaats {cap}', '치료소 레벨 {lvl} · 수용 {cap}', '医疗所等级 {lvl} · 容量 {cap}'],

  // Profil
  'profile.err.invalidImage': ['Bitte wähle eine Bilddatei.', 'Please choose an image file.', 'Lütfen bir resim dosyası seç.', 'Choisis un fichier image.', 'Wybierz plik graficzny.', 'Kies een afbeeldingsbestand.', '이미지 파일을 선택하세요.', '请选择图片文件。'],
  'profile.err.imageSize': ['Das Bild ist größer als 10 MB.', 'The image is larger than 10 MB.', 'Resim 10 MB’tan büyük.', 'L’image dépasse 10 Mo.', 'Obraz jest większy niż 10 MB.', 'De afbeelding is groter dan 10 MB.', '이미지가 10MB보다 큽니다.', '图片超过 10 MB。'],
  'profile.err.imageProcess': ['Das Bild konnte nicht verarbeitet werden.', 'The image could not be processed.', 'Resim işlenemedi.', 'Impossible de traiter l’image.', 'Nie udało się przetworzyć obrazu.', 'De afbeelding kon niet worden verwerkt.', '이미지를 처리할 수 없습니다.', '无法处理该图片。'],
  'profile.err.imageLoad': ['Das Bild konnte nicht geladen werden.', 'The image could not be loaded.', 'Resim yüklenemedi.', 'Impossible de charger l’image.', 'Nie udało się wczytać obrazu.', 'De afbeelding kon niet worden geladen.', '이미지를 불러올 수 없습니다.', '无法加载该图片。'],
  'profile.skins.activeLabel': ['Aktiv', 'Active', 'Etkin', 'Actif', 'Aktywny', 'Actief', '사용 중', '使用中'],
  'profile.skins.settlementHint': ['Ändert das Aussehen deiner Siedlung auf der Weltkarte.', 'Changes how your settlement looks on the world map.', 'Yerleşkenin dünya haritasındaki görünümünü değiştirir.', 'Change l’apparence de ton village sur la carte du monde.', 'Zmienia wygląd osady na mapie świata.', 'Verandert het uiterlijk van je nederzetting op de wereldkaart.', '월드 맵에 보이는 정착지의 모습을 바꿉니다.', '改变你的聚落在世界地图上的外观。'],
  'profile.skins.classicBonfire': ['Klassisches Signalfeuer', 'Classic signal fire', 'Klasik işaret ateşi', 'Feu de signal classique', 'Klasyczne ognisko sygnałowe', 'Klassiek signaalvuur', '기본 봉화', '经典烽火'],
  'profile.skins.switchToDefault': ['Zurück zum Standard', 'Switch to default', 'Varsayılana dön', 'Revenir au modèle de base', 'Wróć do domyślnego', 'Terug naar standaard', '기본으로 전환', '切换回默认'],
  'profile.skins.activateSkin': ['Aktivieren', 'Activate', 'Etkinleştir', 'Activer', 'Aktywuj', 'Activeren', '적용', '启用'],
  'profile.skins.marchHint': ['Ändert das Aussehen deiner Märsche auf der Weltkarte.', 'Changes how your marches look on the world map.', 'Yürüyüşlerinin dünya haritasındaki görünümünü değiştirir.', 'Change l’apparence de tes marches sur la carte du monde.', 'Zmienia wygląd twoich marszów na mapie świata.', 'Verandert het uiterlijk van je marsen op de wereldkaart.', '월드 맵에 보이는 행군의 모습을 바꿉니다.', '改变你的行军在世界地图上的外观。'],
  'profile.skins.free': ['Kostenlos', 'Free', 'Ücretsiz', 'Gratuit', 'Darmowy', 'Gratis', '무료', '免费'],
  'profile.skins.activateMarchSkin': ['Marsch-Skin aktivieren', 'Activate march skin', 'Yürüyüş görünümünü etkinleştir', 'Activer l’apparence de marche', 'Aktywuj skórkę marszu', 'Mars-skin activeren', '행군 스킨 적용', '启用行军皮肤'],

  // Chat
  'chat.allianceChat': ['Allianz-Chat', 'Alliance chat', 'İttifak sohbeti', 'Chat d’alliance', 'Czat sojuszu', 'Alliantiechat', '동맹 채팅', '联盟聊天'],
  'chat.worldChat': ['Welt-Chat', 'World chat', 'Dünya sohbeti', 'Chat mondial', 'Czat świata', 'Wereldchat', '월드 채팅', '世界聊天'],
  'chat.tribesActive': ['{count} Stämme aktiv', '{count} tribes active', '{count} kabile etkin', '{count} tribus actives', 'Aktywne plemiona: {count}', '{count} stammen actief', '활동 중인 부족 {count}', '{count} 个部落在线'],
  'chat.tapToWrite': ['Tippen zum Schreiben …', 'Tap to write …', 'Yazmak için dokun …', 'Touche pour écrire …', 'Dotknij, aby pisać …', 'Tik om te schrijven …', '눌러서 작성 …', '点击输入 …'],
  'chat.readonlyFeed': ['Hier kann nur gelesen werden.', 'This feed is read-only.', 'Bu akış yalnızca okunabilir.', 'Ce fil est en lecture seule.', 'Ten kanał jest tylko do odczytu.', 'Deze feed is alleen-lezen.', '읽기 전용입니다.', '此频道仅供阅读。'],
  'chat.placeholderAlliance': ['Nachricht an die Allianz', 'Message to the alliance', 'İttifaka mesaj', 'Message à l’alliance', 'Wiadomość do sojuszu', 'Bericht aan de alliantie', '동맹에게 메시지', '发送给联盟'],
  'chat.placeholderWorld': ['Nachricht an alle Stämme …', 'Message to all tribes …', 'Tüm kabilelere mesaj …', 'Message à toutes les tribus …', 'Wiadomość do wszystkich plemion …', 'Bericht aan alle stammen …', '모든 부족에게 메시지 …', '发送给所有部落 …'],

  // VIP-Meldungen und Marktplatz
  'vip.toast.levelReached': ['VIP-Stufe {level} erreicht: {title} (+{pts} Punkte)', 'VIP level {level} reached: {title} (+{pts} points)', 'VIP seviye {level}: {title} (+{pts} puan)', 'Niveau VIP {level} atteint : {title} (+{pts} points)', 'Osiągnięto VIP {level}: {title} (+{pts} pkt)', 'VIP-niveau {level} bereikt: {title} (+{pts} punten)', 'VIP {level}레벨 달성: {title} (+{pts}점)', 'VIP 达到 {level} 级：{title}（+{pts} 点）'],
  'vip.toast.alreadyClaimed': ['Heute schon abgeholt.', 'Already claimed today.', 'Bugün zaten alındı.', 'Déjà récupéré aujourd’hui.', 'Już dziś odebrano.', 'Vandaag al opgehaald.', '오늘은 이미 받았습니다.', '今天已领取。'],
  'vip.toast.dailyClaimed': ['Tagesbonus abgeholt: +{pts} VIP-Punkte', 'Daily bonus claimed: +{pts} VIP points', 'Günlük bonus alındı: +{pts} VIP puanı', 'Bonus du jour récupéré : +{pts} points VIP', 'Odebrano dzienny bonus: +{pts} pkt VIP', 'Dagbonus opgehaald: +{pts} VIP-punten', '일일 보너스 수령: VIP +{pts}점', '已领取每日奖励：+{pts} VIP 点'],
  'vip.toast.noTokenInBag': ['Kein {name} im Rucksack.', 'No {name} in your bag.', 'Çantanda {name} yok.', 'Aucun {name} dans le sac.', 'Brak przedmiotu {name} w plecaku.', 'Geen {name} in je rugzak.', '가방에 {name} 없음.', '背包里没有{name}。'],
  'vip.toast.tokenUsed': ['{count}× {name} benutzt: +{pts} VIP-Punkte', 'Used {count}× {name}: +{pts} VIP points', '{count}× {name} kullanıldı: +{pts} VIP puanı', '{count}× {name} utilisé : +{pts} points VIP', 'Użyto {count}× {name}: +{pts} pkt VIP', '{count}× {name} gebruikt: +{pts} VIP-punten', '{name} {count}개 사용: VIP +{pts}점', '使用 {count}× {name}：+{pts} VIP 点'],
  'vip.toast.notEnoughSapphires': ['Zu wenig Saphire ({have}/{need}).', 'Not enough sapphires ({have}/{need}).', 'Yeterli safir yok ({have}/{need}).', 'Pas assez de saphirs ({have}/{need}).', 'Za mało szafirów ({have}/{need}).', 'Niet genoeg saffieren ({have}/{need}).', '사파이어가 부족합니다 ({have}/{need}).', '蓝宝石不足（{have}/{need}）。'],
  'vip.toast.sapphiresBought': ['+{pts} VIP-Punkte für {cost} Saphire', '+{pts} VIP points for {cost} sapphires', '{cost} safir karşılığında +{pts} VIP puanı', '+{pts} points VIP pour {cost} saphirs', '+{pts} pkt VIP za {cost} szafirów', '+{pts} VIP-punten voor {cost} saffieren', '사파이어 {cost}개로 VIP +{pts}점', '花费 {cost} 蓝宝石获得 +{pts} VIP 点'],
  'market.buildFirst': ['Baue zuerst den Marktplatz!', 'Build the Marketplace first!', 'Önce pazar yerini inşa et!', 'Construis d’abord le marché !', 'Najpierw zbuduj targowisko!', 'Bouw eerst de marktplaats!', '먼저 시장을 건설하세요!', '请先建造市场！'],
  'market.staminaDeliveryReceived': ['Marktlieferung erhalten: +{gain} Ausdauer! Nächste Lieferung: {time}', 'Market delivery received: +{gain} stamina! Next delivery: {time}', 'Pazar teslimatı alındı: +{gain} dayanıklılık! Sonraki: {time}', 'Livraison du marché reçue : +{gain} endurance ! Prochaine : {time}', 'Odebrano dostawę z targu: +{gain} wytrzymałości! Następna: {time}', 'Marktlevering ontvangen: +{gain} uithouding! Volgende: {time}', '시장 배달 수령: 스태미나 +{gain}! 다음 배달: {time}', '已收到市场补给：耐力 +{gain}！下次：{time}'],

  // Vulkan: Marsch, Herrschaft, Ereignis-Knopf
  'ev.march.marchingOut': ['Auf dem Hinweg', 'Marching out', 'Gidiş yolunda', 'En route', 'W drodze', 'Op de heenweg', '진군 중', '行军中'],
  'ev.march.marchingBack': ['Auf dem Rückweg', 'Marching back', 'Dönüş yolunda', 'Sur le retour', 'W drodze powrotnej', 'Op de terugweg', '귀환 중', '返程中'],
  'ev.march.default': ['Unterwegs', 'On the move', 'Hareket halinde', 'En mouvement', 'W ruchu', 'Onderweg', '이동 중', '移动中'],
  'ev.compactDaysHours': ['{d} T {h} Std', '{d}d {h}h', '{d}g {h}sa', '{d} j {h} h', '{d} d {h} godz', '{d} d {h} u', '{d}일 {h}시간', '{d}天{h}时'],
  'ev.control.ownTribeRules': ['Dein Stamm herrscht', 'Your tribe rules', 'Kabilen hüküm sürüyor', 'Ta tribu règne', 'Twoje plemię włada', 'Jouw stam heerst', '내 부족이 지배 중', '你的部落正在统治'],
  'ev.control.ownAllianceRules': ['Deine Allianz [{tag}] herrscht', 'Your alliance [{tag}] rules', 'İttifakın [{tag}] hüküm sürüyor', 'Ton alliance [{tag}] règne', 'Twój sojusz [{tag}] włada', 'Jouw alliantie [{tag}] heerst', '내 동맹 [{tag}] 지배 중', '你的联盟 [{tag}] 正在统治'],
  'ev.control.allianceRules': ['Allianz [{tag}] herrscht', 'Alliance [{tag}] rules', '[{tag}] ittifakı hüküm sürüyor', 'L’alliance [{tag}] règne', 'Włada sojusz [{tag}]', 'Alliantie [{tag}] heerst', '동맹 [{tag}] 지배 중', '联盟 [{tag}] 正在统治'],
  'ev.control.foreignTribeRules': ['Ein fremder Stamm herrscht', 'A rival tribe rules', 'Yabancı bir kabile hüküm sürüyor', 'Une tribu rivale règne', 'Włada obce plemię', 'Een vreemde stam heerst', '다른 부족이 지배 중', '其他部落正在统治'],
  'ev.control.unoccupiedNeutral': ['Unbesetzt', 'Unoccupied', 'Boşta', 'Inoccupé', 'Niezajęty', 'Onbezet', '점령되지 않음', '无人占领'],
  'ev.volcanoGuardians': ['Vulkan-Wächter', 'Volcano guardians', 'Volkan muhafızları', 'Gardiens du volcan', 'Strażnicy wulkanu', 'Vulkaanwachters', '화산 수호자', '火山守卫'],
  'ev.ownTribe': ['Dein Stamm', 'Your tribe', 'Kabilen', 'Ta tribu', 'Twoje plemię', 'Jouw stam', '내 부족', '你的部落'],
  'ev.openAriaBattle': ['Ereignisse öffnen (Vulkanschlacht läuft)', 'Open events (volcano battle running)', 'Etkinlikleri aç (volkan savaşı sürüyor)', 'Ouvrir les événements (bataille du volcan en cours)', 'Otwórz wydarzenia (trwa bitwa o wulkan)', 'Gebeurtenissen openen (vulkaanslag bezig)', '이벤트 열기 (화산 전투 진행 중)', '打开活动（火山战役进行中）'],
  'ev.openAriaShield': ['Ereignisse öffnen (Friedenszeit)', 'Open events (peace time)', 'Etkinlikleri aç (barış zamanı)', 'Ouvrir les événements (temps de paix)', 'Otwórz wydarzenia (czas pokoju)', 'Gebeurtenissen openen (vredestijd)', '이벤트 열기 (평화 시간)', '打开活动（和平时期）'],
  'ev.activeEventsAria': ['Laufende Ereignisse', 'Active events', 'Etkin etkinlikler', 'Événements en cours', 'Aktywne wydarzenia', 'Actieve gebeurtenissen', '진행 중인 이벤트', '进行中的活动'],
  'ev.meta.buffsActiveFor': ['Boni aktiv für {target} ({tier})', 'Bonuses active for {target} ({tier})', '{target} için bonuslar etkin ({tier})', 'Bonus actifs pour {target} ({tier})', 'Premie aktywne dla {target} ({tier})', 'Bonussen actief voor {target} ({tier})', '{target} 보너스 적용 중 ({tier})', '{target} 的加成生效中（{tier}）'],
  'ev.meta.yourTribe': ['deinen Stamm', 'your tribe', 'kabilen', 'ta tribu', 'twojego plemienia', 'jouw stam', '내 부족', '你的部落'],
  'ev.meta.territory': ['{claimed} von {total} Gebieten beansprucht', '{claimed} of {total} areas claimed', '{total} bölgenin {claimed} tanesi alındı', '{claimed} zones sur {total} revendiquées', 'Zajęte obszary: {claimed} z {total}', '{claimed} van {total} gebieden geclaimd', '{total}곳 중 {claimed}곳 점령', '已占领 {claimed}/{total} 个区域'],

  // Vulkan: Boni
  'ev.buff.inactive': ['Inaktiv', 'Inactive', 'Etkin değil', 'Inactif', 'Nieaktywne', 'Niet actief', '비활성', '未生效'],
  'ev.buff.citadelCommand': ['Zitadellen-Kommando', 'Citadel command', 'Hisar komutası', 'Commandement de la citadelle', 'Dowództwo cytadeli', 'Citadelcommando', '요새 지휘', '要塞指挥'],
  'ev.buff.unitsStationed': ['{count} Einheiten stationiert', '{count} units stationed', '{count} birlik konuşlu', '{count} unités en garnison', 'Stacjonujące jednostki: {count}', '{count} eenheden gestationeerd', '주둔 병력 {count}', '驻扎 {count} 个单位'],
  'ev.buff.troopComposition': ['Truppen-Mischung', 'Troop mix', 'Birlik karışımı', 'Composition des troupes', 'Skład wojsk', 'Troepenmix', '부대 구성', '部队组合'],
  'ev.buff.unoccupied': ['Unbesetzt – keine Boni', 'Unoccupied – no bonuses', 'Boşta – bonus yok', 'Inoccupé – aucun bonus', 'Niezajęty – brak premii', 'Onbezet – geen bonussen', '비어 있음 – 보너스 없음', '无人占领 – 无加成'],
  'ev.buff.heroCardTitle': ['Vulkan-Boni', 'Volcano bonuses', 'Volkan bonusları', 'Bonus du volcan', 'Premie wulkanu', 'Vulkaanbonussen', '화산 보너스', '火山加成'],
  'ev.buff.heldByAlliance': ['Gehalten von [{tag}] {name} · {time}', 'Held by [{tag}] {name} · {time}', '[{tag}] {name} elinde · {time}', 'Tenu par [{tag}] {name} · {time}', 'W rękach [{tag}] {name} · {time}', 'In handen van [{tag}] {name} · {time}', '[{tag}] {name} 점령 중 · {time}', '由 [{tag}] {name} 占领 · {time}'],
  'ev.buff.heldByTribe': ['Gehalten von {name} · {time}', 'Held by {name} · {time}', '{name} elinde · {time}', 'Tenu par {name} · {time}', 'W rękach {name} · {time}', 'In handen van {name} · {time}', '{name} 점령 중 · {time}', '由 {name} 占领 · {time}'],
  'ev.buff.conquerHint': ['Erobere den Vulkan, um die Boni zu erhalten.', 'Conquer the volcano to gain its bonuses.', 'Bonuslar için volkanı fethet.', 'Conquiers le volcan pour obtenir ses bonus.', 'Zdobądź wulkan, aby otrzymać premie.', 'Verover de vulkaan om de bonussen te krijgen.', '화산을 점령하면 보너스를 얻습니다.', '占领火山即可获得加成。'],
  'ev.buff.activeForYou': ['Für dich aktiv', 'Active for you', 'Senin için etkin', 'Actif pour toi', 'Aktywne dla ciebie', 'Actief voor jou', '나에게 적용 중', '对你生效'],
  'ev.buff.foreignAlliance': ['Bei anderen aktiv', 'Active for others', 'Başkalarında etkin', 'Actif pour d’autres', 'Aktywne u innych', 'Actief voor anderen', '다른 세력에 적용 중', '对他人生效'],
  'ev.buff.resourceProd': ['Rohstoff-Ertrag', 'Resource output', 'Kaynak üretimi', 'Production de ressources', 'Produkcja surowców', 'Grondstofopbrengst', '자원 생산', '资源产量'],
  'ev.buff.heroesTroopsSplit': ['Helden {h} % · Truppen {t} %', 'Heroes {h}% · troops {t}%', 'Kahramanlar %{h} · birlikler %{t}', 'Héros {h} % · troupes {t} %', 'Bohaterowie {h}% · wojska {t}%', 'Helden {h}% · troepen {t}%', '영웅 {h}% · 부대 {t}%', '英雄 {h}% · 部队 {t}%'],
  'ev.buff.troopSpeed': ['Marschtempo', 'March speed', 'Yürüyüş hızı', 'Vitesse de marche', 'Tempo marszu', 'Marssnelheid', '행군 속도', '行军速度'],
  'ev.buff.unitsSuffix': ['Einheiten', 'units', 'birlik', 'unités', 'jednostek', 'eenheden', '병력', '单位'],
  'ev.buff.unitsMaxSuffix': [' Einheiten (höchste Stufe)', ' units (top tier)', ' birlik (en üst kademe)', ' unités (palier maximal)', ' jednostek (najwyższy próg)', ' eenheden (hoogste niveau)', ' 병력 (최고 단계)', ' 单位（最高档）'],
  'ev.buff.garrisonTiersTitle': ['Besatzungs-Stufen', 'Garrison tiers', 'Garnizon kademeleri', 'Paliers de garnison', 'Progi garnizonu', 'Garnizoensniveaus', '주둔 단계', '驻军档位'],
  'ev.buff.fromUnits': ['Ab {count} Einheiten', 'From {count} units', '{count} birlikten itibaren', 'À partir de {count} unités', 'Od {count} jednostek', 'Vanaf {count} eenheden', '병력 {count}부터', '{count} 个单位起'],
  'ev.buff.prodShort': ['Ertrag', 'output', 'üretim', 'production', 'produkcji', 'opbrengst', '생산', '产量'],
  'ev.buff.speedShort': ['Tempo', 'speed', 'hız', 'vitesse', 'tempa', 'snelheid', '속도', '速度'],
  'ev.buff.unitTypesNote': ['Jede Truppenart gibt zusätzlich eigene kleine Boni.', 'Each troop type adds its own small bonuses.', 'Her birlik türü ayrıca küçük bonuslar verir.', 'Chaque type de troupe ajoute ses propres petits bonus.', 'Każdy rodzaj wojsk daje dodatkowo własne drobne premie.', 'Elk troepentype geeft extra eigen kleine bonussen.', '병종마다 작은 추가 보너스가 있습니다.', '每种兵种还会提供各自的小加成。'],
  'ev.buff.heroBuffsTitle': ['Helden-Boni', 'Hero bonuses', 'Kahraman bonusları', 'Bonus des héros', 'Premie bohaterów', 'Heldenbonussen', '영웅 보너스', '英雄加成'],
  'ev.buff.inVolcanoTag': ['Im Vulkan', 'In volcano', 'Volkanda', 'Au volcan', 'W wulkanie', 'In vulkaan', '화산 주둔', '驻守火山'],

  // Vulkan: Gebiete, Phasen, Reiter
  'ev.terr.rankingTitle': ['Gebiets-Rangliste', 'Territory ranking', 'Bölge sıralaması', 'Classement des territoires', 'Ranking terytoriów', 'Gebiedsranglijst', '영토 순위', '领地排名'],
  'ev.terr.emptyNote': ['Noch keine Allianz besitzt Gebiete.', 'No alliance holds territory yet.', 'Henüz hiçbir ittifakın bölgesi yok.', 'Aucune alliance ne possède encore de territoire.', 'Żaden sojusz nie ma jeszcze terytorium.', 'Nog geen alliantie heeft gebied.', '아직 영토를 가진 동맹이 없습니다.', '还没有联盟拥有领地。'],
  'ev.powerAbbr': ['KK', 'CP', 'SG', 'PC', 'SB', 'GK', '전투력', '战力'],
  'ev.phase.countdownAria': ['Zeit bis zur nächsten Phase', 'Time until the next phase', 'Sonraki aşamaya kalan süre', 'Temps avant la prochaine phase', 'Czas do następnej fazy', 'Tijd tot de volgende fase', '다음 단계까지 남은 시간', '距下一阶段的时间'],
  'ev.phase.battleNote': ['Jetzt wird um den Vulkan gekämpft.', 'The battle for the volcano is on.', 'Volkan için savaş sürüyor.', 'La bataille pour le volcan est en cours.', 'Trwa walka o wulkan.', 'De strijd om de vulkaan is bezig.', '지금 화산 쟁탈전이 진행 중입니다.', '火山争夺战正在进行。'],
  'ev.phase.peaceNote': ['Friedenszeit: Der Vulkan kann erst zur nächsten Schlacht angegriffen werden.', 'Peace time: the volcano can only be attacked in the next battle.', 'Barış zamanı: volkana ancak sonraki savaşta saldırılabilir.', 'Temps de paix : le volcan ne pourra être attaqué qu’à la prochaine bataille.', 'Czas pokoju: wulkan można zaatakować dopiero w następnej bitwie.', 'Vredestijd: de vulkaan kan pas bij de volgende slag worden aangevallen.', '평화 시간: 다음 전투에서만 화산을 공격할 수 있습니다.', '和平时期：下一场战役才能进攻火山。'],
  'ev.tabs.detailsAria': ['Vulkan-Einzelheiten', 'Volcano details', 'Volkan ayrıntıları', 'Détails du volcan', 'Szczegóły wulkanu', 'Vulkaandetails', '화산 상세', '火山详情'],
  'ev.tabs.control': ['Herrschaft', 'Control', 'Hâkimiyet', 'Contrôle', 'Władza', 'Heerschappij', '지배', '统治'],
  'ev.tabs.rewards': ['Belohnungen', 'Rewards', 'Ödüller', 'Récompenses', 'Nagrody', 'Beloningen', '보상', '奖励'],

  // Vulkan: Herrschaft
  'ev.control.title': ['Aktuelle Herrschaft', 'Current control', 'Güncel hâkimiyet', 'Contrôle actuel', 'Obecna władza', 'Huidige heerschappij', '현재 지배', '当前统治'],
  'ev.control.since': ['Seit {date}', 'Since {date}', '{date} tarihinden beri', 'Depuis le {date}', 'Od {date}', 'Sinds {date}', '{date}부터', '自 {date} 起'],
  'ev.control.garrison': ['Besatzung', 'Garrison', 'Garnizon', 'Garnison', 'Garnizon', 'Garnizoen', '주둔군', '驻军'],
  'ev.control.defendingHeroes': ['Verteidigende Helden', 'Defending heroes', 'Savunan kahramanlar', 'Héros défenseurs', 'Broniący bohaterowie', 'Verdedigende helden', '방어 영웅', '防守英雄'],
  'ev.control.garrisonTroops': ['Stationierte Truppen', 'Stationed troops', 'Konuşlu birlikler', 'Troupes en garnison', 'Stacjonujące wojska', 'Gestationeerde troepen', '주둔 부대', '驻扎部队'],
  'ev.control.totalTroopsBreakdown': ['{total} (Schleuderer {s} · Keulen {k} · Reiter {r})', '{total} (slingers {s} · clubmen {k} · riders {r})', '{total} (sapancı {s} · topuzlu {k} · süvari {r})', '{total} (frondeurs {s} · massues {k} · cavaliers {r})', '{total} (procarze {s} · pałkarze {k} · jeźdźcy {r})', '{total} (slingeraars {s} · knotsen {k} · ruiters {r})', '{total} (투석병 {s} · 곤봉병 {k} · 기수 {r})', '{total}（投石兵 {s} · 棍棒兵 {k} · 骑兵 {r}）'],

  // Vulkan: Bonus-Übersicht
  'ev.bonus.ariaLabel': ['Übersicht der Vulkan-Boni', 'Volcano bonus overview', 'Volkan bonus özeti', 'Aperçu des bonus du volcan', 'Przegląd premii wulkanu', 'Overzicht vulkaanbonussen', '화산 보너스 요약', '火山加成总览'],
  'ev.bonus.title': ['Bonus-Übersicht', 'Bonus overview', 'Bonus özeti', 'Aperçu des bonus', 'Przegląd premii', 'Bonusoverzicht', '보너스 요약', '加成总览'],
  'ev.bonus.activeForTag': ['Aktiv für [{tag}]', 'Active for [{tag}]', '[{tag}] için etkin', 'Actif pour [{tag}]', 'Aktywne dla [{tag}]', 'Actief voor [{tag}]', '[{tag}] 적용 중', '对 [{tag}] 生效'],
  'ev.bonus.activeForTribe': ['Für deinen Stamm aktiv', 'Active for your tribe', 'Kabilen için etkin', 'Actif pour ta tribu', 'Aktywne dla twojego plemienia', 'Actief voor jouw stam', '내 부족 적용 중', '对你的部落生效'],
  'ev.bonus.foreignRuler': ['Bei anderen Herrschern', 'Held by others', 'Başka hükümdarda', 'Chez d’autres', 'U innych władców', 'Bij andere heersers', '다른 지배자 보유', '归其他统治者'],
  'ev.bonus.activeOnConquest': ['Aktiv nach der Eroberung', 'Active after conquest', 'Fetihten sonra etkin', 'Actif après la conquête', 'Aktywne po zdobyciu', 'Actief na verovering', '점령 후 활성', '占领后生效'],
  'ev.bonus.unlockedByLead': ['Freigeschaltet durch {heroes} Helden und {units} Einheiten.', 'Unlocked by {heroes} heroes and {units} units.', '{heroes} kahraman ve {units} birlik ile açıldı.', 'Débloqué par {heroes} héros et {units} unités.', 'Odblokowane przez bohaterów: {heroes} i jednostki: {units}.', 'Vrijgespeeld door {heroes} helden en {units} eenheden.', '영웅 {heroes}명과 병력 {units}(으)로 해금.', '由 {heroes} 名英雄和 {units} 个单位解锁。'],
  'ev.bonus.unoccupiedLead': ['Vorschau mit deiner Auswahl: {units} Einheiten.', 'Preview with your selection: {units} units.', 'Seçiminle önizleme: {units} birlik.', 'Aperçu avec ta sélection : {units} unités.', 'Podgląd dla wybranych: {units} jednostek.', 'Voorbeeld met jouw selectie: {units} eenheden.', '선택 기준 미리보기: 병력 {units}.', '按你的选择预览：{units} 个单位。'],
  'ev.bonus.garrisonTierPrefix': ['Besatzungs-Stufe: {tier}', 'Garrison tier: {tier}', 'Garnizon kademesi: {tier}', 'Palier de garnison : {tier}', 'Próg garnizonu: {tier}', 'Garnizoensniveau: {tier}', '주둔 단계: {tier}', '驻军档位：{tier}'],
  'ev.bonus.stationedHeroesHead': ['Stationierte Helden', 'Stationed heroes', 'Konuşlu kahramanlar', 'Héros en garnison', 'Stacjonujący bohaterowie', 'Gestationeerde helden', '주둔 영웅', '驻扎英雄'],
  'ev.bonus.heroPrefix': ['Held: {name}', 'Hero: {name}', 'Kahraman: {name}', 'Héros : {name}', 'Bohater: {name}', 'Held: {name}', '영웅: {name}', '英雄：{name}'],
  'ev.bonus.noHeroesEmpty': ['Kein Held stationiert.', 'No hero stationed.', 'Konuşlu kahraman yok.', 'Aucun héros en garnison.', 'Brak stacjonującego bohatera.', 'Geen held gestationeerd.', '주둔 영웅이 없습니다.', '没有驻扎的英雄。'],
  'ev.bonus.stationedTroopsHead': ['Stationierte Truppen ({count})', 'Stationed troops ({count})', 'Konuşlu birlikler ({count})', 'Troupes en garnison ({count})', 'Stacjonujące wojska ({count})', 'Gestationeerde troepen ({count})', '주둔 부대 ({count})', '驻扎部队（{count}）'],
  'ev.bonus.clubmanSpec': ['Keulenkämpfer: mehr Ertrag', 'Clubmen: more output', 'Topuzlular: daha fazla üretim', 'Massues : plus de production', 'Pałkarze: większa produkcja', 'Knotsvechters: meer opbrengst', '곤봉병: 생산 증가', '棍棒兵：产量提升'],
  'ev.bonus.slingerSpec': ['Schleuderer: Ertrag und Tempo', 'Slingers: output and speed', 'Sapancılar: üretim ve hız', 'Frondeurs : production et vitesse', 'Procarze: produkcja i tempo', 'Slingeraars: opbrengst en snelheid', '투석병: 생산과 속도', '投石兵：产量与速度'],
  'ev.bonus.riderSpec': ['Dino-Reiter: mehr Tempo', 'Dino riders: more speed', 'Dino süvarileri: daha fazla hız', 'Cavaliers dino : plus de vitesse', 'Jeźdźcy dinozaurów: większe tempo', 'Dinoruiters: meer snelheid', '공룡 기수: 속도 증가', '恐龙骑兵：速度提升'],
  'ev.bonus.viewAllDetailsBtn': ['Alle Einzelheiten ansehen', 'View all details', 'Tüm ayrıntıları gör', 'Voir tous les détails', 'Zobacz wszystkie szczegóły', 'Alle details bekijken', '모든 상세 보기', '查看全部详情'],

  // Vulkan: Mobilmachung
  'ev.mob.title': ['Mobilmachung', 'Mobilization', 'Seferberlik', 'Mobilisation', 'Mobilizacja', 'Mobilisatie', '동원', '动员'],
  'ev.mob.notAssigned': ['Keine Truppen zugeteilt', 'No troops assigned', 'Birlik atanmadı', 'Aucune troupe assignée', 'Nie przydzielono wojsk', 'Geen troepen toegewezen', '배정된 부대 없음', '未分配部队'],
  'ev.mob.soldiersAndHeroes': ['{troops} Soldaten · {heroes} Helden', '{troops} soldiers · {heroes} heroes', '{troops} asker · {heroes} kahraman', '{troops} soldats · {heroes} héros', 'Żołnierze: {troops} · bohaterowie: {heroes}', '{troops} soldaten · {heroes} helden', '병사 {troops} · 영웅 {heroes}', '{troops} 士兵 · {heroes} 英雄'],
  'ev.mob.stationedNoteWithInjured': ['Besatzung steht. {injured} Verletzte sind nicht einsetzbar.', 'Garrison in place. {injured} injured cannot fight.', 'Garnizon hazır. {injured} yaralı savaşamaz.', 'Garnison en place. {injured} blessés ne peuvent pas combattre.', 'Garnizon gotowy. Ranni niezdolni do walki: {injured}.', 'Garnizoen staat. {injured} gewonden kunnen niet vechten.', '주둔 완료. 부상자 {injured}명은 출전할 수 없습니다.', '驻军就位。{injured} 名伤员无法出战。'],
  'ev.mob.reinforcementReady': ['{assigned} von {avail} für die Verstärkung gewählt', '{assigned} of {avail} chosen as reinforcements', 'Takviye için {avail} birlikten {assigned} seçildi', '{assigned} sur {avail} choisis en renfort', 'Wybrano na wsparcie: {assigned} z {avail}', '{assigned} van {avail} gekozen als versterking', '증원: {avail} 중 {assigned} 선택', '增援已选 {assigned}/{avail}'],
  'ev.mob.reinforcementLabel': ['Verstärkung', 'Reinforcement', 'Takviye', 'Renfort', 'Wsparcie', 'Versterking', '증원', '增援'],
  'ev.mob.squadStrengthLabel': ['Trupp-Stärke', 'Squad strength', 'Müfreze gücü', 'Force de l’escouade', 'Siła oddziału', 'Sterkte van de groep', '부대 전력', '队伍战力'],
  'ev.mob.decreaseUnitAria': ['{unit} weniger', 'Fewer {unit}', '{unit} azalt', 'Moins de {unit}', 'Mniej: {unit}', 'Minder {unit}', '{unit} 줄이기', '减少{unit}'],
  'ev.mob.increaseUnitAria': ['{unit} mehr', 'More {unit}', '{unit} artır', 'Plus de {unit}', 'Więcej: {unit}', 'Meer {unit}', '{unit} 늘리기', '增加{unit}'],

  // Vulkan: Belohnungen und Verlauf
  'ev.rew.conquestRewardsTitle': ['Belohnung für die Eroberung', 'Conquest rewards', 'Fetih ödülleri', 'Récompenses de conquête', 'Nagrody za zdobycie', 'Beloning voor verovering', '점령 보상', '占领奖励'],
  'ev.rew.goldenBonesName': ['Goldene Knochen', 'Golden bones', 'Altın kemikler', 'Os dorés', 'Złote kości', 'Gouden botten', '황금 뼈', '黄金骨头'],
  'ev.rew.goldenBonesDesc': ['Für die Heldenhöhle', 'For the hero cave', 'Kahraman mağarası için', 'Pour la grotte des héros', 'Do jaskini bohaterów', 'Voor de heldengrot', '영웅 동굴용', '用于英雄洞窟'],
  'ev.rew.heroXpName': ['Helden-Erfahrung', 'Hero experience', 'Kahraman deneyimi', 'Expérience des héros', 'Doświadczenie bohaterów', 'Heldenervaring', '영웅 경험치', '英雄经验'],
  'ev.rew.heroXpDesc': ['Zum Aufwerten deiner Helden', 'To level up your heroes', 'Kahramanlarını geliştirmek için', 'Pour améliorer tes héros', 'Do rozwoju bohaterów', 'Om je helden te verbeteren', '영웅 성장용', '用于提升英雄'],
  'ev.rew.warLootName': ['Kriegsbeute', 'War loot', 'Savaş ganimeti', 'Butin de guerre', 'Łup wojenny', 'Oorlogsbuit', '전리품', '战利品'],
  'ev.rew.warLootDesc': ['Fleisch, Holz und Stein, je 350', '350 each of meat, wood and stone', '350’şer et, odun ve taş', '350 de viande, de bois et de pierre chacun', 'Po 350 mięsa, drewna i kamienia', '350 vlees, hout en steen per stuk', '고기, 나무, 돌 각 350', '肉、木材、石头各 350'],
  'ev.rew.recentBattlesTitle': ['Letzte Gefechte', 'Recent battles', 'Son savaşlar', 'Combats récents', 'Ostatnie bitwy', 'Recente gevechten', '최근 전투', '近期战斗'],
  'ev.rew.noBattlesEmpty': ['In Runde {cycle} gab es noch keine Gefechte.', 'No battles yet in round {cycle}.', '{cycle}. turda henüz savaş olmadı.', 'Aucun combat au cycle {cycle} pour l’instant.', 'W rundzie {cycle} nie było jeszcze bitew.', 'Nog geen gevechten in ronde {cycle}.', '{cycle}회차에는 아직 전투가 없습니다.', '第 {cycle} 轮尚无战斗。'],
  'ev.rew.outcomeReinforced': ['Verstärkt', 'Reinforced', 'Takviye edildi', 'Renforcé', 'Wzmocniono', 'Versterkt', '증원됨', '已增援'],
  'ev.rew.outcomeConquered': ['Erobert', 'Conquered', 'Fethedildi', 'Conquis', 'Zdobyto', 'Veroverd', '점령', '已占领'],
  'ev.rew.outcomeRepelled': ['Abgewehrt', 'Repelled', 'Püskürtüldü', 'Repoussé', 'Odparto', 'Afgeslagen', '격퇴', '已击退'],
  'ev.rew.battlePowerLine': ['Angriff {atk} gegen Verteidigung {def}', 'Attack {atk} vs defense {def}', 'Saldırı {atk} – savunma {def}', 'Attaque {atk} contre défense {def}', 'Atak {atk} przeciw obronie {def}', 'Aanval {atk} tegen verdediging {def}', '공격 {atk} 대 방어 {def}', '进攻 {atk} 对防守 {def}'],
  'ev.rew.woundedLine': [' · {count} Verletzte', ' · {count} wounded', ' · {count} yaralı', ' · {count} blessés', ' · ranni: {count}', ' · {count} gewonden', ' · 부상 {count}', ' · 伤员 {count}'],
  'ev.footer.openBattleMenu': ['Zum Angriff', 'Open battle menu', 'Savaş menüsü', 'Menu de bataille', 'Menu bitwy', 'Gevechtsmenu', '전투 메뉴', '战斗菜单'],
  'ev.footer.openCitadel': ['Zitadelle öffnen', 'Open citadel', 'Hisarı aç', 'Ouvrir la citadelle', 'Otwórz cytadelę', 'Citadel openen', '요새 열기', '打开要塞'],
  'ev.footer.showOnMap': ['Auf der Karte zeigen', 'Show on map', 'Haritada göster', 'Voir sur la carte', 'Pokaż na mapie', 'Op de kaart tonen', '지도에서 보기', '在地图上查看'],

  // Vulkan: Diagramm
  'ev.chart.garrisonReinforceReady': ['Verstärkung bereit: +{power}', 'Reinforcement ready: +{power}', 'Takviye hazır: +{power}', 'Renfort prêt : +{power}', 'Wsparcie gotowe: +{power}', 'Versterking klaar: +{power}', '증원 준비: +{power}', '增援就绪：+{power}'],
  'ev.chart.defenseAboveBenchmark': ['Verteidigung liegt über dem Richtwert', 'Defense is above the benchmark', 'Savunma hedefin üzerinde', 'La défense dépasse le repère', 'Obrona powyżej progu', 'Verdediging ligt boven de richtwaarde', '방어력이 기준 이상입니다', '防御高于基准'],
  'ev.chart.neededForBenchmark': ['Noch {power} bis zum Richtwert', '{power} short of the benchmark', 'Hedefe {power} kaldı', 'Encore {power} pour le repère', 'Do progu brakuje {power}', 'Nog {power} tot de richtwaarde', '기준까지 {power} 부족', '距基准还差 {power}'],
  'ev.chart.noTroopsAssigned': ['Noch keine Truppen zugeteilt', 'No troops assigned yet', 'Henüz birlik atanmadı', 'Aucune troupe assignée', 'Nie przydzielono jeszcze wojsk', 'Nog geen troepen toegewezen', '아직 배정된 부대가 없습니다', '尚未分配部队'],
  'ev.chart.neededForTarget': ['Noch {power} bis zum Ziel ({pct} %)', '{power} short of the target ({pct}%)', 'Hedefe {power} kaldı (%{pct})', 'Encore {power} pour l’objectif ({pct} %)', 'Do celu brakuje {power} ({pct}%)', 'Nog {power} tot het doel ({pct}%)', '목표까지 {power} 부족 ({pct}%)', '距目标还差 {power}（{pct}%）'],
  'ev.chart.detailGarrisonAndReinforce': ['Besatzung {garrison} + Verstärkung {reinforce}', 'Garrison {garrison} + reinforcement {reinforce}', 'Garnizon {garrison} + takviye {reinforce}', 'Garnison {garrison} + renfort {reinforce}', 'Garnizon {garrison} + wsparcie {reinforce}', 'Garnizoen {garrison} + versterking {reinforce}', '주둔군 {garrison} + 증원 {reinforce}', '驻军 {garrison} + 增援 {reinforce}'],
  'ev.chart.detailStationedGarrison': ['Stationierte Besatzung: {garrison}', 'Stationed garrison: {garrison}', 'Konuşlu garnizon: {garrison}', 'Garnison en place : {garrison}', 'Stacjonujący garnizon: {garrison}', 'Gestationeerd garnizoen: {garrison}', '주둔군: {garrison}', '驻扎兵力：{garrison}'],
  'ev.chart.detailMobilizedStrength': ['Aufgestellte Stärke {power} ({pct} % vom Ziel)', 'Mobilized strength {power} ({pct}% of target)', 'Toplanan güç {power} (hedefin %{pct}’i)', 'Force mobilisée {power} ({pct} % de l’objectif)', 'Zebrana siła {power} ({pct}% celu)', 'Gemobiliseerde sterkte {power} ({pct}% van het doel)', '동원 전력 {power} (목표의 {pct}%)', '动员战力 {power}（目标的 {pct}%）'],
  'ev.chart.targetValue': ['Zielwert', 'Target', 'Hedef', 'Objectif', 'Cel', 'Doel', '목표', '目标'],
  'ev.chart.detailRecommendedDefense': ['Empfohlene Verteidigung: {target}', 'Recommended defense: {target}', 'Önerilen savunma: {target}', 'Défense conseillée : {target}', 'Zalecana obrona: {target}', 'Aanbevolen verdediging: {target}', '권장 방어력: {target}', '建议防御：{target}'],
  'ev.chart.detailRequiredStrength': ['Nötige Stärke: {target}', 'Required strength: {target}', 'Gerekli güç: {target}', 'Force requise : {target}', 'Wymagana siła: {target}', 'Benodigde sterkte: {target}', '필요 전력: {target}', '所需战力：{target}'],
  'ev.chart.ariaLabel': ['Stärkevergleich: eigene {own}, Ziel {target}', 'Strength comparison: yours {own}, target {target}', 'Güç karşılaştırması: senin {own}, hedef {target}', 'Comparaison : toi {own}, objectif {target}', 'Porównanie siły: twoja {own}, cel {target}', 'Sterktevergelijking: jij {own}, doel {target}', '전력 비교: 내 전력 {own}, 목표 {target}', '战力对比：己方 {own}，目标 {target}'],
  'ev.chart.reinforce': ['Verstärkung', 'Reinforcement', 'Takviye', 'Renfort', 'Wsparcie', 'Versterking', '증원', '增援'],
};

export const UI_GAPS_I18N = Object.fromEntries(
  ORDER.map((lang, i) => [lang, Object.fromEntries(Object.entries(ROWS).map(([key, row]) => [key, row[i]]))])
) as Record<LanguageCode, Record<string, string>>;
