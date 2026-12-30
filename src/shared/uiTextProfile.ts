/** Texte des Spielerprofils: de|en|tr|fr|pl|nl|ko|zh */
const ROWS = `
Noch kein Held freigeschaltet|No hero unlocked yet|Henüz kahraman açılmadı|Aucun héros débloqué pour l’instant|Nie odblokowano jeszcze bohatera|Nog geen held ontgrendeld|아직 해제한 영웅이 없습니다|尚未解锁英雄
Held wechseln|Change hero|Kahramanı değiştir|Changer de héros|Zmień bohatera|Held wisselen|영웅 변경|更换英雄
Profilbild ändern|Change picture|Resmi değiştir|Changer l’image|Zmień obraz|Afbeelding wijzigen|사진 변경|更换头像
Name ändern|Change name|Adı değiştir|Changer de nom|Zmień nazwę|Naam wijzigen|이름 변경|更改名称
Kampfkraft ansehen|View power|Gücü görüntüle|Voir la puissance|Zobacz siłę|Kracht bekijken|전투력 보기|查看战力
Profil ansehen|View profile|Profili görüntüle|Voir le profil|Zobacz profil|Profiel bekijken|프로필 보기|查看资料
Das Profil ist gerade nicht erreichbar.|The profile is not available right now.|Profile şu anda ulaşılamıyor.|Le profil est momentanément indisponible.|Profil jest teraz niedostępny.|Het profiel is nu niet bereikbaar.|지금은 프로필을 불러올 수 없습니다.|暂时无法读取资料。
Diesen Spieler gibt es hier nicht.|This player does not exist here.|Bu oyuncu burada yok.|Ce joueur n’existe pas ici.|Tego gracza tu nie ma.|Deze speler bestaat hier niet.|여기에는 없는 플레이어입니다.|这里没有这位玩家。
Rangliste|Rankings|Sıralama|Classement|Ranking|Ranglijst|순위표|排行榜
Einstellungen|Settings|Ayarlar|Réglages|Ustawienia|Instellingen|설정|设置
Lädt …|Loading …|Yükleniyor …|Chargement …|Ładowanie …|Laden …|불러오는 중…|加载中…
`;

export const PROFILE_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
