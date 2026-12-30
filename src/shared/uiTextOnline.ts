/**
 * Mehrspieler-Fenster, Chat, Verbindungsmeldungen, Ausbildungs- und Bauschleifen-Fenster.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, andere Platzhalter für Namen.
 */
const ROWS = `
Noch nicht synchronisiert|Not synced yet|Henüz eşitlenmedi|Pas encore synchronisé|Jeszcze nie zsynchronizowano|Nog niet gesynchroniseerd|아직 동기화 전|尚未同步
Prüft…|Checking…|Kontrol ediliyor…|Vérification…|Sprawdzanie…|Controleren…|확인 중…|检查中…
Eingeschränkt|Limited|Kısıtlı|Limité|Ograniczone|Beperkt|제한됨|受限
Fehler|Error|Hata|Erreur|Błąd|Fout|오류|错误
Offline|Offline|Çevrimdışı|Hors ligne|Offline|Offline|오프라인|离线
Online|Online|Çevrimiçi|En ligne|Online|Online|온라인|在线
Inaktiv|Inactive|Pasif|Inactif|Nieaktywne|Inactief|비활성|未启用
Urzeit-Zitadelle|Primal citadel|İlkel hisar|Citadelle primitive|Pradawna cytadela|Oercitadel|원시 성채|远古要塞
Basalt-Festung|Basalt fortress|Bazalt kale|Forteresse de basalte|Bazaltowa twierdza|Basaltvesting|현무암 요새|玄武岩堡垒
Klan-Siedlung|Clan settlement|Klan yerleşimi|Village du clan|Osada klanu|Clandorp|씨족 거점|氏族据点
Lagerfeuer|Campfire|Kamp ateşi|Feu de camp|Obozowisko|Kampvuur|모닥불|营火
Auf Dino-Jagd|Hunting dinosaurs|Dino avında|À la chasse aux dinos|Na polowaniu|Op dinojacht|공룡 사냥 중|猎龙中
Sammelt|Gathering|Topluyor|Récolte|Zbiera|Verzamelt|채집 중|采集中
Vor Kurzem|Recently|Az önce|Récemment|Niedawno|Onlangs|최근|刚刚
Ruhend|Resting|Dinleniyor|Au repos|Odpoczywa|In rust|휴식 중|休息中
Stammesname gespeichert: {name}|Tribe name saved: {name}|Kabile adı kaydedildi: {name}|Nom de tribu enregistré : {name}|Zapisano nazwę plemienia: {name}|Stamnaam opgeslagen: {name}|부족 이름 저장: {name}|部落名称已保存：{name}
Google-Konto verknüpft! Dein Dorf läuft jetzt über dieses Konto auf dem Spielserver.|Google account linked! Your village now runs on the game server under this account.|Google hesabı bağlandı! Köyün artık bu hesapla sunucuda.|Compte Google lié ! Ton village est maintenant sur le serveur avec ce compte.|Połączono konto Google! Wioska działa teraz na serwerze pod tym kontem.|Google-account gekoppeld! Je dorp draait nu onder dit account op de server.|Google 계정 연결! 이제 이 계정으로 마을이 서버에 저장됩니다.|已关联Google账号！村庄现在通过该账号保存在游戏服务器上。
Domain "{name}" muss in der Firebase Console unter Authentication → Settings → Authorized domains freigegeben werden.|Domain "{name}" must be allowed in the Firebase Console under Authentication → Settings → Authorized domains.|"{name}" alan adı Firebase Console’da Authentication → Settings → Authorized domains altında izinli olmalı.|Le domaine « {name} » doit être autorisé dans la console Firebase : Authentication → Settings → Authorized domains.|Domena „{name}” musi być dozwolona w Firebase Console: Authentication → Settings → Authorized domains.|Domein “{name}” moet in de Firebase Console worden toegestaan: Authentication → Settings → Authorized domains.|"{name}" 도메인을 Firebase Console의 Authentication → Settings → Authorized domains에 허용해야 합니다.|需在Firebase控制台 Authentication → Settings → Authorized domains 中放行域名“{name}”。
Anmeldung fehlgeschlagen: {name}|Sign-in failed: {name}|Giriş başarısız: {name}|Échec de connexion : {name}|Logowanie nieudane: {name}|Inloggen mislukt: {name}|로그인 실패: {name}|登录失败：{name}
Abgebrochen oder Popup blockiert.|Cancelled or popup blocked.|İptal edildi ya da pencere engellendi.|Annulé ou fenêtre bloquée.|Anulowano lub zablokowano okno.|Geannuleerd of pop-up geblokkeerd.|취소되었거나 팝업이 차단되었습니다.|已取消或弹窗被拦截。
Abgemeldet. Du spielst als Gast weiter.|Signed out. You continue as a guest.|Çıkış yapıldı. Misafir olarak devam ediyorsun.|Déconnecté. Tu continues en invité.|Wylogowano. Grasz dalej jako gość.|Uitgelogd. Je speelt verder als gast.|로그아웃했습니다. 게스트로 계속합니다.|已退出。你将以游客身份继续。
Spielstand auf dem Spielserver gesichert.|Progress saved on the game server.|İlerleme sunucuya kaydedildi.|Partie sauvegardée sur le serveur.|Stan gry zapisano na serwerze.|Voortgang op de server opgeslagen.|게임 서버에 저장했습니다.|进度已保存到游戏服务器。
Synchronisiert (aktive Stämme: {num}).|Synced (active tribes: {num}).|Eşitlendi (etkin kabile: {num}).|Synchronisé (tribus actives : {num}).|Zsynchronizowano (aktywne plemiona: {num}).|Gesynchroniseerd (actieve stammen: {num}).|동기화 완료 (활동 중인 부족: {num}).|已同步（在线部落：{num}）。
Diagnose: {name}|Diagnosis: {name}|Tanı: {name}|Diagnostic : {name}|Diagnoza: {name}|Diagnose: {name}|진단: {name}|诊断：{name}
--- Log ({num}) ---|--- Log ({num}) ---|--- Kayıt ({num}) ---|--- Journal ({num}) ---|--- Dziennik ({num}) ---|--- Logboek ({num}) ---|--- 기록 ({num}) ---|--- 日志（{num}） ---
Kopiert|Copied|Kopyalandı|Copié|Skopiowano|Gekopieerd|복사됨|已复制
Tauschangebot an {name} gesendet. Beide Stämme müssen den Tausch bestätigen.|Trade offer sent to {name}. Both tribes have to confirm.|{name} kabilesine takas teklifi gönderildi. İki taraf da onaylamalı.|Offre envoyée à {name}. Les deux tribus doivent confirmer.|Wysłano ofertę do {name}. Oba plemiona muszą potwierdzić.|Ruilaanbod naar {name} gestuurd. Beide stammen moeten bevestigen.|{name}에게 교환 제안을 보냈습니다. 양쪽이 확인해야 합니다.|已向{name}发送交换提议。双方都须确认。
Tauschangebot konnte nicht gesendet werden.|The trade offer could not be sent.|Takas teklifi gönderilemedi.|Impossible d’envoyer l’offre.|Nie udało się wysłać oferty.|Ruilaanbod kon niet worden verzonden.|교환 제안을 보낼 수 없습니다.|无法发送交换提议。
Zu wenig {name} zur Bestätigung ({num}/{num2}).|Not enough {name} to confirm ({num}/{num2}).|Onay için yeterli {name} yok ({num}/{num2}).|Pas assez de {name} pour confirmer ({num}/{num2}).|Za mało: {name}, by potwierdzić ({num}/{num2}).|Niet genoeg {name} om te bevestigen ({num}/{num2}).|확인하기엔 {name}이(가) 부족합니다 ({num}/{num2}).|{name}不足，无法确认（{num}/{num2}）。
Beide haben bestätigt! Handel mit {name} wurde ausgeführt.|Both confirmed! The trade with {name} is done.|İki taraf onayladı! {name} ile takas yapıldı.|Les deux ont confirmé ! Échange avec {name} effectué.|Obie strony potwierdziły! Wymiana z {name} wykonana.|Beide bevestigd! De ruil met {name} is uitgevoerd.|양쪽 확인! {name}와(과) 교환했습니다.|双方已确认！与{name}的交换已完成。
Deine Bestätigung ist gespeichert. Warte auf die Bestätigung von {name}.|Your confirmation is saved. Waiting for {name}.|Onayın kaydedildi. {name} onayı bekleniyor.|Ta confirmation est enregistrée. En attente de {name}.|Zapisano potwierdzenie. Czekamy na {name}.|Je bevestiging is opgeslagen. Wachten op {name}.|내 확인이 저장되었습니다. {name}의 확인을 기다립니다.|你的确认已保存。等待{name}确认。
Tausch konnte nicht bestätigt werden.|The trade could not be confirmed.|Takas onaylanamadı.|Impossible de confirmer l’échange.|Nie udało się potwierdzić wymiany.|Ruil kon niet worden bevestigd.|교환을 확인할 수 없습니다.|无法确认交换。
Tauschangebot wurde abgebrochen.|The trade offer was cancelled.|Takas teklifi iptal edildi.|L’offre a été annulée.|Oferta została anulowana.|Ruilaanbod geannuleerd.|교환 제안이 취소되었습니다.|交换提议已取消。
Tauschangebot konnte nicht abgebrochen werden.|The trade offer could not be cancelled.|Takas teklifi iptal edilemedi.|Impossible d’annuler l’offre.|Nie udało się anulować oferty.|Ruilaanbod kon niet worden geannuleerd.|교환 제안을 취소할 수 없습니다.|无法取消交换提议。
Signalfeuer von {name} wurde gerade erst unterstützt ({num}s).|{name}’s signal fire was just supported ({num}s).|{name} işaret ateşi az önce desteklendi ({num} sn).|Le feu de {name} vient d’être soutenu ({num} s).|Ognisko {name} dopiero co wsparto ({num} s).|Het signaalvuur van {name} is net gesteund ({num}s).|{name}의 봉화대는 방금 지원받았습니다 ({num}초).|{name}的烽火台刚刚获得过支援（{num}秒）。
Lokal|Local|Yerel|Local|Lokalnie|Lokaal|로컬|本地
Multiplayer und Cloud-Speicherung öffnen|Open multiplayer and cloud save|Çok oyunculu ve bulut kaydını aç|Ouvrir multijoueur et sauvegarde|Otwórz multiplayer i zapis w chmurze|Multiplayer en cloudopslag openen|멀티플레이·클라우드 저장 열기|打开多人游戏与云存档
{num} offene Tauschangebote warten auf deine Bestätigung|{num} open trade offers await your confirmation|{num} takas teklifi onayını bekliyor|{num} offres attendent ta confirmation|Oferty czekające na potwierdzenie: {num}|{num} ruilaanbiedingen wachten op jou|교환 제안 {num}건이 확인을 기다립니다|有{num}个交换提议等待你确认
Multiplayer-Welt und Cloud-Sicherung|Multiplayer world and cloud save|Çok oyunculu dünya ve bulut kaydı|Monde multijoueur et sauvegarde|Świat multiplayer i zapis w chmurze|Multiplayerwereld en cloudopslag|멀티플레이 월드·클라우드 저장|多人世界与云存档
Welt & Cloud-Speicher|World & cloud save|Dünya ve bulut kaydı|Monde et sauvegarde|Świat i chmura|Wereld & cloudopslag|월드 · 클라우드 저장|世界与云存档
Google Cloud-Konto aktiv|Google cloud account active|Google bulut hesabı aktif|Compte Google actif|Konto Google aktywne|Google-account actief|Google 계정 사용 중|Google云账号已启用
Gast-Sitzung (Server-gesichert)|Guest session (saved on server)|Misafir oturumu (sunucuda kayıtlı)|Session invité (sauvegardée)|Sesja gościa (zapis na serwerze)|Gastsessie (op server bewaard)|게스트 (서버에 저장)|游客会话（服务器保存）
Lokaler Gast-Modus|Local guest mode|Yerel misafir modu|Mode invité local|Lokalny tryb gościa|Lokale gastmodus|로컬 게스트 모드|本地游客模式
Speichert...|Saving...|Kaydediliyor...|Sauvegarde...|Zapisywanie...|Opslaan...|저장 중...|保存中...
Verbunden|Connected|Bağlandı|Connecté|Połączono|Verbonden|연결됨|已连接
Cloud aktiv|Cloud active|Bulut aktif|Cloud actif|Chmura aktywna|Cloud actief|클라우드 사용 중|云端已启用
Cloud offline|Cloud offline|Bulut çevrimdışı|Cloud hors ligne|Chmura offline|Cloud offline|클라우드 오프라인|云端离线
Kein Spielserver|No game server|Oyun sunucusu yok|Pas de serveur de jeu|Brak serwera gry|Geen spelserver|게임 서버 없음|无游戏服务器
Dein Dorf ist auf dem Spielserver gespeichert. Verknüpfe ein Google-Konto für deinen Spielstand auf|Your village is saved on the game server. Link a Google account to have your progress on|Köyün sunucuda kayıtlı. Google hesabı bağlarsan ilerlemen|Ton village est sauvegardé sur le serveur. Lie un compte Google pour retrouver ta partie sur|Twoja wioska jest zapisana na serwerze. Połącz konto Google, by mieć postęp na|Je dorp staat op de spelserver. Koppel Google om je voortgang te hebben op|마을은 게임 서버에 저장됩니다. Google 계정을 연결하면 진행 상황을|村庄已保存在游戏服务器上。关联Google账号即可在
allen Geräten|all devices|tüm cihazlarda olur|tous les appareils|wszystkich urządzeniach|alle apparaten|모든 기기에서 이어갈 수 있습니다|所有设备上使用进度
Der Spielserver ist gerade nicht erreichbar. Ohne ihn gibt es keine Speicherung, keinen Welt-Chat und keine anderen Spieler.|The game server cannot be reached right now. Without it there is no saving, no world chat and no other players.|Oyun sunucusuna şu an ulaşılamıyor. Onsuz kayıt, dünya sohbeti ve diğer oyuncular yok.|Le serveur est injoignable. Sans lui : pas de sauvegarde, pas de chat mondial ni d’autres joueurs.|Serwer gry jest nieosiągalny. Bez niego nie ma zapisu, czatu ani innych graczy.|De spelserver is nu onbereikbaar. Zonder is er geen opslag, wereldchat of andere spelers.|게임 서버에 연결할 수 없습니다. 서버 없이는 저장, 월드 채팅, 다른 플레이어가 없습니다.|当前无法连接游戏服务器。没有它就无法存档、聊天或看到其他玩家。
Angemeldet als|Signed in as|Oturum açan:|Connecté en tant que|Zalogowano jako|Ingelogd als|로그인:|当前登录：
Server-Stand:|Server state:|Sunucu durumu:|État serveur :|Stan serwera:|Serverstand:|서버 상태:|服务器状态：
Letzte Server-Sicherung:|Last server save:|Son sunucu kaydı:|Dernière sauvegarde :|Ostatni zapis:|Laatste opslag:|마지막 서버 저장:|上次服务器存档：
Stammesname|Tribe name|Kabile adı|Nom de tribu|Nazwa plemienia|Stamnaam|부족 이름|部落名称
Speichern|Save|Kaydet|Enregistrer|Zapisz|Opslaan|저장|保存
Verbindet...|Connecting...|Bağlanıyor...|Connexion...|Łączenie...|Verbinden...|연결 중...|连接中...
Mit Google sichern|Save with Google|Google ile kaydet|Sauvegarder avec Google|Zapisz przez Google|Opslaan met Google|Google로 저장|用Google保存
Jetzt in Cloud sichern|Save to the cloud now|Şimdi buluta kaydet|Sauvegarder maintenant|Zapisz teraz w chmurze|Nu in de cloud opslaan|지금 클라우드에 저장|立即存到云端
Abmelden|Sign out|Çıkış yap|Se déconnecter|Wyloguj|Uitloggen|로그아웃|退出登录
Verbindungs-Status|Connection status|Bağlantı durumu|État de la connexion|Stan połączenia|Verbindingsstatus|연결 상태|连接状态
Teste…|Testing…|Test ediliyor…|Test…|Testowanie…|Testen…|테스트 중…|测试中…
Verbindung testen|Test connection|Bağlantıyı test et|Tester la connexion|Testuj połączenie|Verbinding testen|연결 테스트|测试连接
Netzwerk / Host|Network / host|Ağ / sunucu|Réseau / hôte|Sieć / host|Netwerk / host|네트워크 / 호스트|网络 / 主机
Diagnose:|Diagnosis:|Tanı:|Diagnostic :|Diagnoza:|Diagnose:|진단:|诊断：
Diagnose-Log (|Diagnostics log (|Tanı kaydı (|Journal de diagnostic (|Dziennik diagnostyczny (|Diagnoselogboek (|진단 기록 (|诊断日志（
Kopieren|Copy|Kopyala|Copier|Kopiuj|Kopiëren|복사|复制
Leeren|Clear|Temizle|Vider|Wyczyść|Wissen|비우기|清空
Noch keine Verbindungs-Logs aufgezeichnet.|No connection logs recorded yet.|Henüz bağlantı kaydı yok.|Aucun journal de connexion.|Brak zapisów połączenia.|Nog geen verbindingslogs.|아직 연결 기록이 없습니다.|尚无连接日志。
Offene Tauschangebote (|Open trade offers (|Açık takas teklifleri (|Offres ouvertes (|Otwarte oferty (|Open ruilaanbiedingen (|진행 중인 교환 (|待处理的交换（
{num} zu bestätigen|{num} to confirm|{num} onay bekliyor|{num} à confirmer|do potwierdzenia: {num}|{num} te bevestigen|확인 대기 {num}|{num}个待确认
Beidseitiger Tausch|Two-sided trade|İki taraflı takas|Échange réciproque|Wymiana obustronna|Wederzijdse ruil|상호 교환|双向交换
Ausgehend|Outgoing|Giden|Sortant|Wychodzące|Uitgaand|보낸 제안|发出
Eingehend|Incoming|Gelen|Entrant|Przychodzące|Inkomend|받은 제안|收到
Abgebrochen|Cancelled|İptal edildi|Annulé|Anulowano|Geannuleerd|취소됨|已取消
Bestätigt…|Confirmed…|Onaylandı…|Confirmé…|Potwierdzono…|Bevestigd…|확인됨…|已确认…
✓ Bestätigt · Warte auf {name}|✓ Confirmed · waiting for {name}|✓ Onaylandı · {name} bekleniyor|✓ Confirmé · en attente de {name}|✓ Potwierdzono · czekamy na {name}|✓ Bevestigd · wachten op {name}|✓ 확인 완료 · {name} 대기|✓ 已确认 · 等待{name}
Tausch bestätigen|Confirm trade|Takası onayla|Confirmer l’échange|Potwierdź wymianę|Ruil bevestigen|교환 확인|确认交换
Ablehnen|Decline|Reddet|Refuser|Odrzuć|Weigeren|거절|拒绝
Spieler in der Nähe (|Players nearby (|Yakındaki oyuncular (|Joueurs proches (|Gracze w pobliżu (|Spelers in de buurt (|주변 플레이어 (|附近玩家（
Alle · ≤{num}: {name}|All · ≤{num}: {name}|Tümü · ≤{num}: {name}|Tous · ≤{num} : {name}|Wszyscy · ≤{num}: {name}|Alle · ≤{num}: {name}|전체 · ≤{num}: {name}|全部 · ≤{num}：{name}
Keine Spieler im|No players within|Şu çevrede oyuncu yok:|Aucun joueur dans un rayon de|Brak graczy w promieniu|Geen spelers binnen|플레이어 없음: 반경|范围内无玩家：
-Felder-Umkreis. Schalte auf|-tile radius. Switch to|karo. Uzaktakiler için|cases. Passe sur|pól. Przełącz na|tegels. Schakel naar|칸 안. 멀리 보려면|格。切换到
Alle|All|Tümü|Tous|Wszyscy|Alle|전체|全部
weiter entfernte Stämme zu sehen.|to see tribes further away.|seç.|pour voir les tribus plus lointaines.|, by zobaczyć dalsze plemiona.|om verder gelegen stammen te zien.|(으)로 바꾸세요.|即可查看更远的部落。
Aktuell befinden sich noch keine anderen Spieler auf der Weltkarte. Sobald ein weiterer Stamm beitritt, erscheint er hier nach Entfernung sortiert.|There are no other players on the world map yet. As soon as another tribe joins, it appears here, sorted by distance.|Haritada henüz başka oyuncu yok. Yeni bir kabile katılınca uzaklığa göre burada görünür.|Aucun autre joueur sur la carte pour l’instant. Toute nouvelle tribu apparaîtra ici, par distance.|Na mapie nie ma jeszcze innych graczy. Nowe plemię pojawi się tu według odległości.|Nog geen andere spelers op de kaart. Een nieuwe stam verschijnt hier, op afstand gesorteerd.|아직 월드맵에 다른 플레이어가 없습니다. 새 부족이 참가하면 거리순으로 표시됩니다.|世界地图上暂无其他玩家。有新部落加入后会按距离显示在此。
Melde dich oben mit|Sign in above with|Yukarıdan|Connecte-toi ci-dessus avec|Zaloguj się powyżej przez|Meld je hierboven aan met|위에서|请在上方用
an, um benachbarte Spieler aus der Cloud-Weltkarte live zu sehen und zu besuchen.|to see and visit neighbouring players from the cloud world map live.|ile giriş yap, komşu oyuncuları canlı gör ve ziyaret et.|pour voir et visiter en direct les joueurs voisins.|, by na żywo widzieć i odwiedzać sąsiadów.|om buurspelers live te zien en te bezoeken.|(으)로 로그인해 이웃 플레이어를 실시간으로 보고 방문하세요.|登录，即可实时查看并拜访邻近玩家。
{num} Felder|{num} tiles|{num} karo|{num} cases|pola: {num}|{num} tegels|{num}칸|{num}格
· Nachbar|· neighbour|· komşu|· voisin|· sąsiad|· buur|· 이웃|· 邻居
· Grid [|· grid [|· ızgara [|· grille [|· siatka [|· raster [|· 좌표 [|· 网格[
Besuchen|Visit|Ziyaret et|Visiter|Odwiedź|Bezoeken|방문|拜访
{name} besuchen|Visit {name}|{name} ziyaret et|Visiter {name}|Odwiedź {name}|{name} bezoeken|{name} 방문|拜访{name}
Ressourcen-Handel|Resource trade|Kaynak ticareti|Commerce de ressources|Handel surowcami|Grondstofhandel|자원 거래|资源交易
Sendet {num} Holz (+8% eigene Glut, +3 Moral)|Sends {num} wood (+8% own embers, +3 morale)|{num} odun gönderir (+%8 kendi korun, +3 moral)|Envoie {num} bois (+8 % de braises, +3 moral)|Wysyła {num} drewna (+8% własnego żaru, +3 morale)|Stuurt {num} hout (+8% eigen gloed, +3 moraal)|나무 {num} 전달 (내 불씨 +8%, 사기 +3)|赠送{num}木材（自身余烬+8%，士气+3）
Signalfeuer ({num}s)|Signal fire ({num}s)|İşaret ateşi ({num} sn)|Feu de signal ({num} s)|Ognisko ({num} s)|Signaalvuur ({num}s)|봉화대 ({num}초)|烽火台（{num}秒）
Signalfeuer-Unterstützung ({num} Holz)|Support signal fire ({num} wood)|Ateşi destekle ({num} odun)|Soutenir le feu ({num} bois)|Wesprzyj ognisko ({num} drewna)|Vuur steunen ({num} hout)|봉화대 지원 (나무 {num})|支援烽火台（{num}木材）
Geben (Bestand:|Give (owned:|Ver (stok:|Donner (stock :|Oddajesz (zapas:|Geven (voorraad:|줄 것 (보유:|给出（库存：
Erhalten|Receive|Al|Recevoir|Otrzymujesz|Ontvangen|받기|获得
Beide Stämme müssen das Angebot bestätigen, bevor Ressourcen getauscht werden.|Both tribes must confirm the offer before resources are exchanged.|Kaynaklar takaslanmadan önce iki kabile de onaylamalı.|Les deux tribus doivent confirmer avant l’échange.|Oba plemiona muszą potwierdzić przed wymianą.|Beide stammen moeten bevestigen vóór de ruil.|자원이 오가기 전에 양쪽이 확인해야 합니다.|双方确认后才会交换资源。
Sendet…|Sending…|Gönderiliyor…|Envoi…|Wysyłanie…|Versturen…|보내는 중…|发送中…
Tauschangebot senden|Send trade offer|Takas teklifi gönder|Envoyer l’offre|Wyślij ofertę|Ruilaanbod sturen|교환 제안 보내기|发送交换提议
Alle Stämme auf der Weltkarte (|All tribes on the world map (|Haritadaki tüm kabileler (|Toutes les tribus de la carte (|Wszystkie plemiona na mapie (|Alle stammen op de kaart (|월드맵의 모든 부족 (|世界地图上的所有部落（
Märsche aktiv|marches active|aktif yürüyüş|marches en cours|aktywne marsze|marsen actief|행군 진행 중|行军进行中
Siedlung wird auf der Weltkarte registriert...|Registering your settlement on the world map...|Yerleşim haritaya kaydediliyor...|Inscription du village sur la carte...|Rejestrowanie osady na mapie...|Dorp wordt op de kaart geregistreerd...|거점을 월드맵에 등록 중...|正在世界地图上登记据点...
Feuer St.|Fire Lv.|Ateş Sv.|Feu niv.|Ogień poz.|Vuur nv.|불 Lv.|火堆等级
· Macht|· power|· güç|· puissance|· moc|· kracht|· 전투력|· 战力
Karte →|Map →|Harita →|Carte →|Mapa →|Kaart →|지도 →|地图 →
Handel: {name}|Trade: {name}|Ticaret: {name}|Commerce : {name}|Handel: {name}|Handel: {name}|거래: {name}|交易：{name}
🤝 Handel mit {name} beidseitig bestätigt: {num} {name2} ↔ {num2} {name3}.|🤝 Trade with {name} confirmed by both: {num} {name2} ↔ {num2} {name3}.|🤝 {name} ile takas iki tarafça onaylandı: {num} {name2} ↔ {num2} {name3}.|🤝 Échange avec {name} confirmé : {num} {name2} ↔ {num2} {name3}.|🤝 Wymiana z {name} potwierdzona: {num} {name2} ↔ {num2} {name3}.|🤝 Ruil met {name} door beide bevestigd: {num} {name2} ↔ {num2} {name3}.|🤝 {name}와(과)의 교환 확정: {num} {name2} ↔ {num2} {name3}.|🤝 与{name}的交换双方已确认：{num}{name2} ↔ {num2}{name3}。
Glutstamm|Ember tribe|Kor kabilesi|Tribu des Braises|Plemię Żaru|Gloedstam|불씨 부족|余烬部落
Vulkan|Volcano|Volkan|Volcan|Wulkan|Vulkaan|화산|火山
Gefecht|Battle|Savaş|Combat|Walka|Gevecht|전투|战斗
Stamm|Tribe|Kabile|Tribu|Plemię|Stam|부족|部落
Ereignis|Event|Olay|Événement|Zdarzenie|Gebeurtenis|이벤트|事件
Weltkarte auf X:{num} Y:{num2} zentrieren|Centre world map on X:{num} Y:{num2}|Haritayı X:{num} Y:{num2} noktasına ortala|Centrer la carte sur X:{num} Y:{num2}|Wyśrodkuj mapę na X:{num} Y:{num2}|Kaart centreren op X:{num} Y:{num2}|월드맵을 X:{num} Y:{num2}로 이동|地图定位到X:{num} Y:{num2}
Welt-Chat, Server Ereignisse und Allianz-Chat|World chat, server events and alliance chat|Dünya sohbeti, sunucu olayları ve ittifak sohbeti|Chat mondial, événements et chat d’alliance|Czat świata, zdarzenia i czat sojuszu|Wereldchat, serverevents en alliantiechat|월드 채팅·서버 이벤트·연맹 채팅|世界频道、服务器事件与联盟频道
Chat schließen|Close chat|Sohbeti kapat|Fermer le chat|Zamknij czat|Chat sluiten|채팅 닫기|关闭聊天
Chat-Kanal|Chat channel|Sohbet kanalı|Canal de chat|Kanał czatu|Chatkanaal|채팅 채널|聊天频道
Noch keine Server Ereignisse verzeichnet. Vulkan-Eroberungen, Zykluswechsel und neue Allianzen erscheinen hier automatisch.|No server events yet. Volcano captures, new cycles and new alliances appear here automatically.|Henüz sunucu olayı yok. Volkan fetihleri, yeni döngüler ve ittifaklar burada görünür.|Aucun événement. Conquêtes du volcan, nouveaux cycles et alliances s’affichent ici.|Brak zdarzeń. Zdobycia wulkanu, nowe cykle i sojusze pojawią się tutaj.|Nog geen serverevents. Veroveringen, nieuwe cycli en allianties verschijnen hier.|아직 서버 이벤트가 없습니다. 화산 점령, 주기 변경, 새 연맹이 여기 표시됩니다.|暂无服务器事件。火山占领、周期更替和新联盟会自动显示在此。
Server Ereignis|Server event|Sunucu olayı|Événement serveur|Zdarzenie serwera|Serverevent|서버 이벤트|服务器事件
Noch keine Nachrichten im Allianz-Chat.|No messages in alliance chat yet.|İttifak sohbetinde henüz mesaj yok.|Aucun message dans le chat d’alliance.|Brak wiadomości na czacie sojuszu.|Nog geen berichten in de alliantiechat.|연맹 채팅에 메시지가 없습니다.|联盟频道暂无消息。
· Feuer St.|· fire Lv.|· ateş Sv.|· feu niv.|· ogień poz.|· vuur nv.|· 불 Lv.|· 火堆等级
Siedlungs- und Wildnis-Übersicht|Settlement and wilderness overview|Yerleşim ve vahşi doğa özeti|Aperçu du village et des contrées|Przegląd osady i dziczy|Overzicht dorp en wildernis|거점·야생 현황|据点与荒野总览
Seiten-Drawer ausklappen|Open side panel|Yan paneli aç|Ouvrir le panneau latéral|Otwórz panel boczny|Zijpaneel openen|사이드 패널 열기|展开侧栏
Seiten-Drawer einklappen|Close side panel|Yan paneli kapat|Fermer le panneau latéral|Zamknij panel boczny|Zijpaneel sluiten|사이드 패널 닫기|收起侧栏
Ressourcen reichen aktuell nicht für eine kombinierte Ausbildung.|Not enough resources for a combined training right now.|Toplu eğitim için kaynak yetmiyor.|Ressources insuffisantes pour un entraînement groupé.|Za mało surowców na łączone szkolenie.|Niet genoeg grondstoffen voor een gecombineerde training.|동시 훈련에 필요한 자원이 부족합니다.|资源不足，无法同时训练。
Stückzahl für alle|Amount for all|Hepsi için adet|Quantité pour tous|Liczba dla wszystkich|Aantal voor alle|전체 수량|全部数量
Gemeinsame Stückzahl für alle Truppentypen|Same amount for all troop types|Tüm birlik türleri için ortak adet|Même quantité pour tous les types|Wspólna liczba dla wszystkich typów|Gelijk aantal voor alle troepentypen|모든 병종 공통 수량|所有兵种统一数量
Leistbar|Affordable|Karşılanabilir|Abordable|Na tyle stać|Betaalbaar|가능 수량|可负担
Kasernen|Barracks|Kışlalar|Casernes|Koszary|Kazernes|병영|兵营
Erst Kaserne errichten|Build barracks first|Önce kışla kur|Construis d’abord la caserne|Najpierw postaw koszary|Bouw eerst een kazerne|먼저 병영을 지으세요|请先建造兵营
Alle 3 Kasernen in Ausbildung|All 3 barracks are training|3 kışla da eğitimde|Les 3 casernes entraînent|Wszystkie 3 koszary szkolą|Alle 3 kazernes trainen|병영 3곳 모두 훈련 중|3座兵营都在训练
Mindestens 1 Truppentyp wählen|Choose at least 1 troop type|En az 1 birlik türü seç|Choisis au moins 1 type|Wybierz co najmniej 1 typ|Kies minstens 1 troepentype|병종을 1개 이상 고르세요|请至少选择1个兵种
Truppen ausbilden|Train troops|Birlik eğit|Entraîner des troupes|Szkól wojska|Troepen trainen|병사 훈련|训练部队
Truppen-Ausbildung|Troop training|Birlik eğitimi|Entraînement|Szkolenie wojsk|Troepentraining|병사 훈련|部队训练
Ausbildung|Training|Eğitim|Entraînement|Szkolenie|Training|훈련|训练
Simultan-Ausbildung aller Truppentypen|Train all troop types at once|Tüm birlik türlerini aynı anda eğit|Entraîner tous les types à la fois|Szkolenie wszystkich typów naraz|Alle troepentypen tegelijk trainen|모든 병종 동시 훈련|所有兵种同时训练
Truppenkraft|Troop power|Birlik gücü|Puissance des troupes|Moc wojsk|Troepenkracht|병력 전투력|部队战力
Ausbildungsmenü schließen|Close training menu|Eğitim menüsünü kapat|Fermer le menu d’entraînement|Zamknij menu szkolenia|Trainingsmenu sluiten|훈련 메뉴 닫기|关闭训练菜单
Bestand {num}|Owned {num}|Mevcut {num}|Stock {num}|Stan {num}|Voorraad {num}|보유 {num}|现有{num}
Kaserne noch nicht errichtet|Barracks not built yet|Kışla henüz kurulmadı|Caserne pas encore construite|Koszary jeszcze nie stoją|Kazerne nog niet gebouwd|병영이 아직 없습니다|兵营尚未建造
Aufwertung|Promotion|Yükseltme|Promotion|Awans|Promotie|승급|晋升
in Ausbildung|in training|eğitimde|à l’entraînement|w szkoleniu|in training|훈련 중|训练中
⬆️ Aufwerten (T{num} → T{num2})|⬆️ Promote (T{num} → T{num2})|⬆️ Yükselt (T{num} → T{num2})|⬆️ Promouvoir (T{num} → T{num2})|⬆️ Awansuj (T{num} → T{num2})|⬆️ Promoveren (T{num} → T{num2})|⬆️ 승급 (T{num} → T{num2})|⬆️ 晋升（T{num} → T{num2}）
Gesamtkosten|Total cost|Toplam maliyet|Coût total|Łączny koszt|Totale kosten|총 비용|总费用
2. Bauschleife freischalten|Unlock 2nd build queue|2. inşaat sırasını aç|Débloquer la 2e file|Odblokuj 2. kolejkę budowy|2e bouwrij ontgrendelen|두 번째 건설 대기열 해제|解锁第2建造队列
Errichte und verbessere zwei Gebäude gleichzeitig im Dorf.|Build and upgrade two village buildings at the same time.|Köyde aynı anda iki bina kur ve yükselt.|Construis et améliore deux bâtiments à la fois.|Buduj i ulepszaj dwa budynki naraz.|Bouw en verbeter twee gebouwen tegelijk.|마을에서 건물 두 개를 동시에 짓고 올리세요.|可同时建造和升级两座建筑。
Dialog schließen|Close dialog|Pencereyi kapat|Fermer la fenêtre|Zamknij okno|Venster sluiten|창 닫기|关闭窗口
Die 2. Bauschleife ist dauerhaft freigeschaltet.|The 2nd build queue is permanently unlocked.|2. inşaat sırası kalıcı olarak açık.|La 2e file est débloquée en permanence.|2. kolejka budowy odblokowana na stałe.|De 2e bouwrij is blijvend ontgrendeld.|두 번째 건설 대기열이 영구 해제되었습니다.|第2建造队列已永久解锁。
Zeitlich aktiv|Temporarily active|Süreli aktif|Actif temporairement|Aktywna czasowo|Tijdelijk actief|기간제 사용 중|限时启用
Restzeit: {name}|Time left: {name}|Kalan süre: {name}|Temps restant : {name}|Pozostało: {name}|Resterend: {name}|남은 시간: {name}|剩余时间：{name}
Zeitliche Aktivierung|Temporary activation|Süreli etkinleştirme|Activation temporaire|Aktywacja czasowa|Tijdelijke activering|기간제 활성화|限时启用
Schaltet Bauschleife 2 sofort frei.|Unlocks build queue 2 at once.|2. inşaat sırasını hemen açar.|Débloque la file 2 immédiatement.|Od razu odblokowuje kolejkę 2.|Ontgrendelt bouwrij 2 meteen.|대기열 2를 즉시 해제합니다.|立即解锁队列2。
Für 1.500 Saphire aktivieren (72 Std.)|Activate for 1,500 sapphires (72 h)|1.500 safirle etkinleştir (72 sa)|Activer pour 1 500 saphirs (72 h)|Aktywuj za 1500 szafirów (72 godz.)|Activeren voor 1.500 saffieren (72 u)|사파이어 1,500개로 활성화 (72시간)|花费1,500蓝宝石启用（72小时）
Dauerhafte Freischaltung|Permanent unlock|Kalıcı kilit açma|Déblocage permanent|Odblokowanie na stałe|Blijvende ontgrendeling|영구 해제|永久解锁
Bauschleife 2 bleibt dauerhaft aktiv — inklusive 2× 1h Bau-Beschleuniger.|Build queue 2 stays active for good — includes 2× 1h build speed-ups.|2. sıra kalıcı olur — 2× 1 sa inşaat hızlandırıcı dahil.|La file 2 reste active — avec 2 accélérateurs de 1 h.|Kolejka 2 na stałe — plus 2× przyspieszenie 1 h.|Bouwrij 2 blijft actief — incl. 2× 1u bouwversneller.|대기열 2 영구 사용 — 1시간 건설 가속 2개 포함.|队列2永久启用——附赠2个1小时建造加速。
Dauerhaft freischalten|Unlock permanently|Kalıcı olarak aç|Débloquer en permanence|Odblokuj na stałe|Blijvend ontgrendelen|영구 해제|永久解锁
Kampfkraft & Statistiken öffnen: {num} (Helden {num2} · Heldenausrüstung {num3} · Gebäude {num4} · Truppen {num5} · Forschung {num6} · Begleiter {num7})|Open power & stats: {num} (heroes {num2} · hero gear {num3} · buildings {num4} · troops {num5} · research {num6} · companions {num7})|Güç ve istatistikler: {num} (kahraman {num2} · ekipman {num3} · bina {num4} · birlik {num5} · araştırma {num6} · yoldaş {num7})|Puissance et stats : {num} (héros {num2} · équipement {num3} · bâtiments {num4} · troupes {num5} · recherche {num6} · compagnons {num7})|Moc i statystyki: {num} (bohaterowie {num2} · ekwipunek {num3} · budynki {num4} · wojska {num5} · badania {num6} · towarzysze {num7})|Kracht & statistieken: {num} (helden {num2} · uitrusting {num3} · gebouwen {num4} · troepen {num5} · onderzoek {num6} · metgezellen {num7})|전투력·통계: {num} (영웅 {num2} · 장비 {num3} · 건물 {num4} · 병력 {num5} · 연구 {num6} · 동료 {num7})|查看战力与统计：{num}（英雄{num2} · 装备{num3} · 建筑{num4} · 部队{num5} · 研究{num6} · 伙伴 {num7}）
Kein Node.js-Spielserver auf "{name}" erreichbar.|No Node.js game server reachable at "{name}".|"{name}" üzerinde oyun sunucusuna ulaşılamıyor.|Aucun serveur de jeu joignable sur « {name} ».|Brak serwera gry pod „{name}”.|Geen spelserver bereikbaar op “{name}”.|"{name}"에서 게임 서버에 연결할 수 없습니다.|无法在“{name}”连接游戏服务器。
WebSocket-Verbindung zum Spielserver unterbrochen.|Live connection to the game server lost.|Sunucuyla canlı bağlantı koptu.|Connexion en direct au serveur interrompue.|Przerwano połączenie z serwerem gry.|Liveverbinding met de spelserver verbroken.|게임 서버와의 실시간 연결이 끊겼습니다.|与游戏服务器的实时连接已中断。
Netzwerk|Network|Ağ|Réseau|Sieć|Netwerk|네트워크|网络
Browser-Netzwerk wieder online|Browser network back online|Tarayıcı ağı yeniden çevrimiçi|Réseau du navigateur rétabli|Sieć przeglądarki znów działa|Browsernetwerk weer online|브라우저 네트워크 복구|浏览器网络已恢复
Verbinde mit {name} (Versuch {num})|Connecting to {name} (attempt {num})|{name} bağlanılıyor (deneme {num})|Connexion à {name} (essai {num})|Łączenie z {name} (próba {num})|Verbinden met {name} (poging {num})|{name}에 연결 중 (시도 {num})|正在连接{name}（第{num}次）
Verbindungsaufbau gestartet|Connecting started|Bağlantı başlatıldı|Connexion lancée|Rozpoczęto łączenie|Verbinden gestart|연결 시작|开始建立连接
Echtzeit-WebSocket verbunden|Live connection established|Canlı bağlantı kuruldu|Connexion en direct établie|Połączenie na żywo ustanowione|Liveverbinding tot stand|실시간 연결 완료|实时连接已建立
Geschlossen (Code {num})|Closed (code {num})|Kapandı (kod {num})|Fermé (code {num})|Zamknięto (kod {num})|Gesloten (code {num})|종료 (코드 {num})|已关闭（代码{num}）
Verbindung geschlossen (Code {num})|Connection closed (code {num})|Bağlantı kapandı (kod {num})|Connexion fermée (code {num})|Połączenie zamknięte (kod {num})|Verbinding gesloten (code {num})|연결 종료 (코드 {num})|连接已关闭（代码{num}）
WebSocket-Verbindungsfehler|Live connection error|Canlı bağlantı hatası|Erreur de connexion en direct|Błąd połączenia na żywo|Fout in de liveverbinding|실시간 연결 오류|实时连接错误
API erreichbar ({num} Stämme)|Server reachable ({num} tribes)|Sunucu erişilebilir ({num} kabile)|Serveur joignable ({num} tribus)|Serwer dostępny (plemiona: {num})|Server bereikbaar ({num} stammen)|서버 연결 가능 (부족 {num})|服务器可访问（{num}个部落）
{num} Stämme · {num2} online|{num} tribes · {num2} online|{num} kabile · {num2} çevrimiçi|{num} tribus · {num2} en ligne|plemiona: {num} · online: {num2}|{num} stammen · {num2} online|부족 {num} · 접속 {num2}|{num}个部落 · {num2}在线
Postfach-Abgleich abgelehnt|Mailbox sync rejected|Posta kutusu eşitlemesi reddedildi|Synchronisation de la boîte refusée|Odrzucono synchronizację skrzynki|Postbussynchronisatie geweigerd|우편함 동기화 거부|邮箱同步被拒绝
{num}s Stamm|Tribe {num}|{num} kabilesi|Tribu {num}|Plemię {num}|Stam {num}|부족 {num}|部落{num}
Nachricht ist leer.|The message is empty.|Mesaj boş.|Le message est vide.|Wiadomość jest pusta.|Het bericht is leeg.|메시지가 비어 있습니다.|消息为空。
Zu viele Nachrichten in kurzer Zeit. Bitte {num} Sekunden warten.|Too many messages. Please wait {num} seconds.|Kısa sürede çok fazla mesaj. {num} saniye bekle.|Trop de messages. Patiente {num} secondes.|Za dużo wiadomości. Poczekaj {num} s.|Te veel berichten. Wacht {num} seconden.|메시지를 너무 자주 보냈습니다. {num}초 기다려 주세요.|发送过于频繁。请等待{num}秒。
Spielserver nicht erreichbar. Die Nachricht wurde nicht gesendet.|Game server unreachable. The message was not sent.|Sunucuya ulaşılamıyor. Mesaj gönderilmedi.|Serveur injoignable. Message non envoyé.|Serwer nieosiągalny. Wiadomość nie została wysłana.|Server onbereikbaar. Bericht niet verzonden.|서버에 연결할 수 없어 메시지를 보내지 못했습니다.|无法连接服务器。消息未发送。
Ungültiger Handelspartner.|Invalid trading partner.|Geçersiz ticaret ortağı.|Partenaire d’échange invalide.|Nieprawidłowy partner handlu.|Ongeldige handelspartner.|잘못된 거래 상대입니다.|无效的交易对象。
Bitte zwei unterschiedliche Ressourcen wählen.|Please choose two different resources.|İki farklı kaynak seç.|Choisis deux ressources différentes.|Wybierz dwa różne surowce.|Kies twee verschillende grondstoffen.|서로 다른 자원 두 개를 고르세요.|请选择两种不同的资源。
Nachbar|Neighbour|Komşu|Voisin|Sąsiad|Buur|이웃|邻居
Spielserver nicht erreichbar. Das Tauschangebot wurde nicht gesendet.|Game server unreachable. The trade offer was not sent.|Sunucuya ulaşılamıyor. Takas teklifi gönderilmedi.|Serveur injoignable. Offre non envoyée.|Serwer nieosiągalny. Oferta nie została wysłana.|Server onbereikbaar. Ruilaanbod niet verzonden.|서버에 연결할 수 없어 교환 제안을 보내지 못했습니다.|无法连接服务器。交换提议未发送。
Ungültige Tausch-ID.|Invalid trade ID.|Geçersiz takas kimliği.|Identifiant d’échange invalide.|Nieprawidłowy identyfikator wymiany.|Ongeldig ruil-ID.|잘못된 교환 ID입니다.|无效的交换编号。
Tausch konnte nicht abgebrochen werden.|The trade could not be cancelled.|Takas iptal edilemedi.|Impossible d’annuler l’échange.|Nie udało się anulować wymiany.|Ruil kon niet worden geannuleerd.|교환을 취소할 수 없습니다.|无法取消交换。
Der Spielserver ist nicht erreichbar. Bitte erneut versuchen.|The game server is unreachable. Please try again.|Oyun sunucusuna ulaşılamıyor. Tekrar dene.|Serveur de jeu injoignable. Réessaie.|Serwer gry nieosiągalny. Spróbuj ponownie.|De spelserver is onbereikbaar. Probeer opnieuw.|게임 서버에 연결할 수 없습니다. 다시 시도해 주세요.|无法连接游戏服务器。请重试。
Vulkan-Angriff fehlgeschlagen|Volcano attack failed|Volkan saldırısı başarısız|Échec de l’attaque du volcan|Atak na wulkan nieudany|Vulkaanaanval mislukt|화산 공격 실패|火山进攻失败
Allianzen konnten nicht geladen werden.|Alliances could not be loaded.|İttifaklar yüklenemedi.|Impossible de charger les alliances.|Nie udało się wczytać sojuszy.|Allianties konden niet worden geladen.|연맹 목록을 불러올 수 없습니다.|无法加载联盟。
Mitglied konnte nicht entfernt werden.|The member could not be removed.|Üye çıkarılamadı.|Impossible d’exclure le membre.|Nie udało się usunąć członka.|Lid kon niet worden verwijderd.|연맹원을 추방할 수 없습니다.|无法移除成员。
Einstellungen konnten nicht gespeichert werden.|The settings could not be saved.|Ayarlar kaydedilemedi.|Impossible d’enregistrer les réglages.|Nie udało się zapisać ustawień.|Instellingen konden niet worden opgeslagen.|설정을 저장할 수 없습니다.|无法保存设置。
Nachricht darf nicht leer sein.|The message must not be empty.|Mesaj boş olamaz.|Le message ne doit pas être vide.|Wiadomość nie może być pusta.|Het bericht mag niet leeg zijn.|메시지를 입력해 주세요.|消息不能为空。
Allianznachricht konnte nicht gesendet werden.|The alliance message could not be sent.|İttifak mesajı gönderilemedi.|Impossible d’envoyer le message d’alliance.|Nie udało się wysłać wiadomości sojuszu.|Alliantiebericht kon niet worden verzonden.|연맹 메시지를 보낼 수 없습니다.|无法发送联盟消息。
Skill-Ausbau fehlgeschlagen.|Skill upgrade failed.|Yetenek yükseltme başarısız.|Échec de l’amélioration.|Ulepszenie umiejętności nieudane.|Vaardigheid verbeteren mislukt.|기술 올리기에 실패했습니다.|技能升级失败。
Skill-Förderung aus dem Allianz-Lager fehlgeschlagen.|Skill funding from the alliance storage failed.|Depodan yetenek desteği başarısız.|Échec du financement depuis l’entrepôt.|Finansowanie umiejętności z magazynu nieudane.|Vaardigheid financieren uit het magazijn mislukt.|창고에서 기술 투입에 실패했습니다.|从联盟仓库投入技能失败。
Hauptstützpunkt konnte nicht gebaut werden.|The headquarters could not be built.|Karargâh kurulamadı.|Impossible de construire le QG.|Nie udało się postawić kwatery.|Hoofdkwartier kon niet worden gebouwd.|본부를 지을 수 없습니다.|无法建造总部。
Totempfahl konnte nicht gebaut werden.|The totem could not be built.|Totem dikilemedi.|Impossible d’ériger le totem.|Nie udało się postawić totemu.|Totem kon niet worden gebouwd.|토템을 세울 수 없습니다.|无法建造图腾。
Handel konnte nicht durchgeführt werden.|The trade could not be carried out.|Takas yapılamadı.|Impossible d’effectuer l’échange.|Nie udało się przeprowadzić handlu.|Handel kon niet worden uitgevoerd.|거래를 진행할 수 없습니다.|无法完成交易。
Saurier|Dinosaur|Dinozor|Dinosaure|Dinozaur|Dinosaurus|공룡|恐龙
Öffnen erst ab Signalfeuer Stufe {num} möglich|Can be opened from signal fire level {num}|İşaret ateşi seviye {num} olunca açılır|Ouverture à partir du feu niveau {num}|Otwarcie od poziomu ogniska {num}|Te openen vanaf signaalvuur niveau {num}|봉화대 {num}레벨부터 열 수 있습니다|烽火台达到{num}级后可开启
Enthält zufällige Klassen-Ausrüstung (Gewöhnlich bis Mythisch).|Contains random class gear (common to mythic).|Rastgele sınıf ekipmanı içerir (sıradandan efsaneye).|Contient un équipement de classe aléatoire (commun à mythique).|Losowy ekwipunek klasowy (od zwykłego do mitycznego).|Bevat willekeurige klasse-uitrusting (gewoon tot mythisch).|무작위 직업 장비가 들어 있습니다 (일반~신화).|内含随机职业装备（普通至神话）。
Enthält {num} zufälliges Ausrüstungsteil (Waffe, Helm, Rüstung oder Amulett; Gewöhnlich bis Mythisch) zur Stärkung von Angriff, LP und Kampfkraft deiner Helden.|Contains {num} random piece of gear (weapon, helmet, armour or amulet; common to mythic) that boosts your heroes’ attack, HP and power.|Kahramanların saldırı, can ve gücünü artıran {num} rastgele parça (silah, miğfer, zırh veya muska; sıradandan efsaneye).|Contient {num} pièce aléatoire (arme, casque, armure ou amulette ; commune à mythique) qui renforce attaque, PV et puissance.|Zawiera {num} losowy element (broń, hełm, zbroja lub amulet), który wzmacnia atak, PŻ i moc bohaterów.|Bevat {num} willekeurig onderdeel (wapen, helm, pantser of amulet; gewoon tot mythisch) dat aanval, LP en kracht verhoogt.|영웅의 공격·체력·전투력을 높이는 장비 {num}개가 들어 있습니다 (무기·투구·갑옷·부적, 일반~신화).|内含{num}件随机装备（武器、头盔、护甲或护符；普通至神话），提升英雄攻击、生命和战力。
Forschungsbaum|Research tree|Araştırma ağacı|Arbre de recherche|Drzewko badań|Onderzoeksboom|연구 트리|研究树
Gebäude & Ausbau|Building & upgrade|Bina ve yükseltme|Bâtiment et amélioration|Budynek i rozbudowa|Gebouw & uitbreiding|건물·증축|建筑与升级
Beschwörung|Summoning|Çağırma|Invocation|Przywołanie|Oproepen|소환|召唤
Lazarett|Infirmary|Revir|Hôpital|Lazaret|Ziekenboeg|치료소|医务所
Ausdauer|Stamina|Dayanıklılık|Endurance|Wytrzymałość|Uithouding|스태미나|体力
Siedlungsschutz|Settlement protection|Yerleşim koruması|Protection du village|Ochrona osady|Dorpsbescherming|거점 방어|据点防护
Kostenlos (0 Ressourcen)|Free (0 resources)|Ücretsiz (0 kaynak)|Gratuit (0 ressource)|Za darmo (0 surowców)|Gratis (0 grondstoffen)|무료 (자원 0)|免费（0资源）
Ausbau auf Stufe {num} läuft|Upgrading to level {num}|Seviye {num} yükseltiliyor|Amélioration niveau {num} en cours|Trwa rozbudowa do poziomu {num}|Uitbreiden naar niveau {num}|{num}레벨 증축 중|正在升至{num}级
Gratis sofort fertigstellen|Finish now for free|Ücretsiz hemen bitir|Terminer gratuitement|Ukończ teraz za darmo|Nu gratis afronden|무료 즉시 완료|免费立即完成
Mit {num} Saphiren sofort fertigstellen|Finish now for {num} sapphires|{num} safirle hemen bitir|Terminer pour {num} saphirs|Ukończ za {num} szafirów|Nu afronden voor {num} saffieren|사파이어 {num}개로 즉시 완료|花{num}蓝宝石立即完成
Maximale Ausbaustufe ({num}) erreicht.|Maximum level ({num}) reached.|En yüksek seviyeye ({num}) ulaşıldı.|Niveau maximal ({num}) atteint.|Osiągnięto maksymalny poziom ({num}).|Hoogste niveau ({num}) bereikt.|최대 레벨({num})에 도달했습니다.|已达最高等级（{num}）。
Einsetzen|Use|Kullan|Utiliser|Użyj|Gebruiken|사용|使用
Ansehen|Watch|İzle|Voir|Zobacz|Bekijken|보기|查看
Truppenverluste|Troop losses|Birlik kayıpları|Pertes|Straty wojsk|Troepenverliezen|병력 손실|部队损失
Verlustfrei ({num}/{num2} Soldaten unverletzt)|No losses ({num}/{num2} soldiers unhurt)|Kayıpsız ({num}/{num2} asker sağlam)|Aucune perte ({num}/{num2} soldats indemnes)|Bez strat ({num}/{num2} żołnierzy bez ran)|Geen verliezen ({num}/{num2} ongedeerd)|무손실 ({num}/{num2}명 무사)|无损失（{num}/{num2}名士兵无伤）
SIEG ÜBER DEN SAURIER!|THE DINOSAUR IS BEATEN!|DİNOZOR YENİLDİ!|LE DINOSAURE EST VAINCU !|DINOZAUR POKONANY!|DE DINO IS VERSLAGEN!|공룡을 쓰러뜨렸다!|击败恐龙！
JAGDTRUPP IM RÜCKZUG|HUNTING PARTY RETREATS|AV EKİBİ GERİ ÇEKİLİYOR|LA TROUPE DE CHASSE SE REPLIE|ŁOWCY SIĘ WYCOFUJĄ|JACHTGROEP TREKT TERUG|사냥대 후퇴|狩猎队撤退
Beute & Trophäen|Loot and trophies|Ganimet ve ödüller|Butin et trophées|Łupy i trofea|Buit & trofeeën|전리품·트로피|战利品与奖杯
Taktik-Hinweis|Tactics tip|Taktik ipucu|Conseil tactique|Wskazówka taktyczna|Tactische tip|전술 조언|战术提示
Willkommen zurück am Feuer|Welcome back to the fire|Ateşe tekrar hoş geldin|Bon retour près du feu|Witaj ponownie przy ogniu|Welkom terug bij het vuur|불가로 돌아온 것을 환영합니다|欢迎回到篝火旁
Du warst {name} abwesend. Dein Stamm hat weitergearbeitet:|You were away for {name}. Your tribe kept working:|{name} yoktun. Kabilen çalışmaya devam etti:|Tu étais absent {name}. Ta tribu a continué de travailler :|Nie było cię {name}. Plemię pracowało dalej:|Je was {name} weg. Je stam werkte door:|{name} 동안 자리를 비웠습니다. 부족은 계속 일했습니다:|你离开了{name}。部落仍在劳作：
Weiterführen|Continue|Devam et|Continuer|Kontynuuj|Doorgaan|계속|继续
Day {num}|Day {num}|{num}. gün|Jour {num}|Dzień {num}|Dag {num}|{num}일차|第{num}天
Next Stamina delivery unlocks at {name}.|Next stamina delivery unlocks at {name}.|Sıradaki dayanıklılık {name} saatinde açılır.|Prochaine endurance à {name}.|Następna dostawa wytrzymałości o {name}.|Volgende uithoudingslevering om {name}.|다음 스태미나 지급: {name}.|下次体力配送时间：{name}。
Blazing|Blazing|Harlı|Flamboyant|Buzujący|Laaiend|활활|旺盛
Warm|Warm|Sıcak|Chaud|Ciepły|Warm|따뜻함|温暖
Low|Low|Zayıf|Faible|Słaby|Laag|약함|微弱
Critical|Critical|Kritik|Critique|Krytyczny|Kritiek|위태|危急
Warte auf Firebase Auth...|Waiting for sign-in...|Giriş bekleniyor...|En attente de la connexion...|Czekam na logowanie...|Wachten op aanmelding...|로그인 대기 중...|等待登录中...
Google-Anmeldung fehlgeschlagen|Google sign-in failed|Google girişi başarısız|Échec de connexion Google|Logowanie Google nieudane|Google-aanmelding mislukt|Google 로그인 실패|Google登录失败
Gast-Modus (nicht mit Google angemeldet)|Guest mode (not signed in with Google)|Misafir modu (Google ile oturum açılmadı)|Mode invité (non connecté à Google)|Tryb gościa (bez logowania Google)|Gastmodus (niet met Google ingelogd)|게스트 모드 (Google 미로그인)|游客模式（未用Google登录）
(Du)|(You)|(Sen)|(Toi)|(Ty)|(Jij)|(나)|（你）
{num} online|{num} online|{num} çevrimiçi|{num} en ligne|{num} online|{num} online|접속 {num}명|{num}人在线
{num} Stämme|{num} tribes|{num} kabile|{num} tribus|plemiona: {num}|{num} stammen|부족 {num}개|{num}个部落
{num} Feld|{num} tile|{num} karo|{num} case|pole: {num}|{num} tegel|{num}칸|{num}格
≤{num} Felder ({num2})|≤{num} tiles ({num2})|≤{num} karo ({num2})|≤{num} cases ({num2})|≤{num} pól ({num2})|≤{num} tegels ({num2})|≤{num}칸 ({num2})|≤{num}格（{num2}）
Sync|Sync|Eşitle|Synchroniser|Synchronizuj|Synchroniseren|동기화|同步
Du|You|Sen|Toi|Ty|Jij|나|你
Zu wenig {name}|Not enough {name}|{name} yetersiz|Pas assez : {name}|Za mało: {name}|Te weinig {name}|{name} 부족|{name}不足
Zu wenig {name} ({num}/{num2})|Not enough {name} ({num}/{num2})|{name} yetersiz ({num}/{num2})|Pas assez : {name} ({num}/{num2})|Za mało: {name} ({num}/{num2})|Te weinig {name} ({num}/{num2})|{name} 부족 ({num}/{num2})|{name}不足（{num}/{num2}）
Zu wenig {name} ({num}/{num2}).|Not enough {name} ({num}/{num2}).|{name} yetersiz ({num}/{num2}).|Pas assez : {name} ({num}/{num2}).|Za mało: {name} ({num}/{num2}).|Te weinig {name} ({num}/{num2}).|{name}이(가) 부족합니다 ({num}/{num2}).|{name}不足（{num}/{num2}）。
Mail-ID: {id}|Mail ID: {id}|Posta no: {id}|ID du message : {id}|ID wiadomości: {id}|Bericht-ID: {id}|우편 ID: {id}|邮件编号：{id}
Rundenprotokoll & Verlustregeln|Round log & loss rules|Tur kaydı ve kayıp kuralları|Journal des tours & règles de pertes|Dziennik rund i zasady strat|Rondeverslag & verliesregels|라운드 기록 및 손실 규칙|回合记录与损失规则
Tank / Reiter|Tank / rider|Tank / binici|Tank / cavalier|Tank / jeździec|Tank / ruiter|탱커 / 기수|坦克 / 骑兵
Bericht kopieren|Copy report|Raporu kopyala|Copier le rapport|Kopiuj raport|Bericht kopiëren|보고서 복사|复制报告
{num} gelesene Nachricht gelöscht.|{num} read message deleted.|{num} okunmuş ileti silindi.|{num} message lu supprimé.|Usunięto przeczytaną wiadomość: {num}.|{num} gelezen bericht verwijderd.|읽은 메시지 {num}개를 삭제했습니다.|已删除{num}封已读邮件。
{num} gelesene Nachrichten gelöscht.|{num} read messages deleted.|{num} okunmuş ileti silindi.|{num} messages lus supprimés.|Usunięto przeczytane wiadomości: {num}.|{num} gelezen berichten verwijderd.|읽은 메시지 {num}개를 삭제했습니다.|已删除{num}封已读邮件。
Server|Server|Sunucu|Serveur|Serwer|Server|서버|服务器
`;

export const ONLINE_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
