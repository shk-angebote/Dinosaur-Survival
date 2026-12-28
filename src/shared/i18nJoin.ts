/**
 * Beitrittsanfragen und Voraussetzungen im Allianz-Fenster.
 * Je Zeile: Schlüssel (ohne „ali.join.“)|de|en|tr|fr|pl|nl|ko|zh.
 */
import { type LanguageCode } from './i18n';

const LANGS = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'] as const;

const ROWS = `
request|Anfrage senden|Send request|İstek gönder|Envoyer une demande|Wyślij prośbę|Verzoek sturen|가입 신청|发送申请
asked|Angefragt|Requested|İstek gönderildi|Demande envoyée|Prośba wysłana|Aangevraagd|신청 완료|已申请
withdraw|Zurückziehen|Withdraw|Geri çek|Retirer|Wycofaj|Intrekken|신청 취소|撤回
rejected|Abgelehnt, neue Anfrage in {hours} Std.|Declined, new request in {hours} h|Reddedildi, {hours} sa. sonra yeni istek|Refusée, nouvelle demande dans {hours} h|Odrzucono, nowa prośba za {hours} godz.|Afgewezen, nieuw verzoek over {hours} u|거절됨, {hours}시간 후 재신청 가능|已被拒绝，{hours}小时后可再申请
limit|Schon {count} Anfragen offen|Already {count} open requests|Zaten {count} açık istek|Déjà {count} demandes en attente|Masz już otwarte prośby: {count}|Al {count} verzoeken open|이미 {count}건 신청 중|已有{count}个待处理申请
locked|Voraussetzung fehlt|Requirement not met|Şart karşılanmıyor|Condition non remplie|Brak wymagań|Niet aan eis voldaan|조건 미달|未满足要求
reqBonfire|Ab Signalfeuer {level}|Signal fire {level}+|İşaret ateşi {level}+|Feu de signal {level}+|Ognisko {level}+|Vanaf signaalvuur {level}|봉화대 {level} 이상|烽火台{level}级以上
reqPower|Ab {power} Kampfkraft|{power}+ power|{power}+ savaş gücü|Puissance {power}+|Siła bojowa {power}+|Vanaf {power} gevechtskracht|전투력 {power} 이상|战力{power}以上
title|Beitrittsanfragen ({count})|Join requests ({count})|Katılma istekleri ({count})|Demandes d’adhésion ({count})|Prośby o przyjęcie ({count})|Lidmaatschapsverzoeken ({count})|가입 신청 ({count})|入盟申请（{count}）
statBonfire|Signalfeuer {level}|Signal fire {level}|İşaret ateşi {level}|Feu de signal {level}|Ognisko {level}|Signaalvuur {level}|봉화대 {level}|烽火台{level}级
statPower|Kampfkraft {power}|Power {power}|Savaş gücü {power}|Puissance {power}|Siła bojowa {power}|Gevechtskracht {power}|전투력 {power}|战力 {power}
below|Unter euren Voraussetzungen|Below your requirements|Şartlarınızın altında|Sous vos conditions|Poniżej waszych wymagań|Onder jullie eisen|가입 조건 미달|低于你们的要求
accept|Annehmen|Accept|Kabul et|Accepter|Przyjmij|Accepteren|수락|接受
decline|Ablehnen|Decline|Reddet|Refuser|Odrzuć|Afwijzen|거절|拒绝
full|Eure Allianz ist voll. Annehmen geht wieder, sobald ein Platz frei ist.|Your alliance is full. You can accept again once a place is free.|İttifakınız dolu. Bir yer açılınca yeniden kabul edebilirsiniz.|Votre alliance est complète. Vous pourrez accepter dès qu’une place se libère.|Wasz sojusz jest pełny. Przyjmiecie kogoś, gdy zwolni się miejsce.|Jullie alliantie is vol. Accepteren kan weer zodra er plek is.|연맹이 가득 찼습니다. 자리가 나면 다시 수락할 수 있습니다.|你们的联盟已满，有空位后才能接受申请。
minBonfire|Signalfeuer mindestens Stufe|Minimum Signal fire level|En az işaret ateşi seviyesi|Niveau minimum du feu de signal|Minimalny poziom ogniska|Signaalvuur minimaal niveau|최소 봉화대 레벨|烽火台最低等级
minPower|Kampfkraft mindestens|Minimum power|En az savaş gücü|Puissance minimum|Minimalna siła bojowa|Gevechtskracht minimaal|최소 전투력|最低战力
none|Keine|None|Yok|Aucune|Brak|Geen|없음|无
hint|Leer lassen heißt: keine Voraussetzung. Wer sie nicht erfüllt, kann weder beitreten noch anfragen.|Leave empty for no requirement. Players who do not meet them can neither join nor send a request.|Boş bırakılırsa şart yoktur. Şartı karşılamayan ne katılabilir ne de istek gönderebilir.|Laisser vide : aucune condition. Qui ne les remplit pas ne peut ni rejoindre ni faire de demande.|Puste pole oznacza brak wymagań. Kto ich nie spełnia, nie może dołączyć ani wysłać prośby.|Leeg laten betekent: geen eis. Wie er niet aan voldoet, kan geen lid worden en geen verzoek sturen.|비워 두면 조건이 없습니다. 조건을 충족하지 못하면 가입도 신청도 할 수 없습니다.|留空表示没有要求。未满足要求的玩家既不能加入，也不能申请。
closedHint|Ohne diesen Haken schicken Spieler eine Anfrage. Anführer und Vize entscheiden dann.|Without this tick, players send a request. The leader and co-leader then decide.|Bu işaret yoksa oyuncular istek gönderir. Kararı lider ve yardımcı verir.|Sans cette coche, les joueurs envoient une demande. Le chef et le sous-chef décident.|Bez zaznaczenia gracze wysyłają prośbę. Decyduje przywódca i zastępca.|Zonder dit vinkje sturen spelers een verzoek. De leider en vice-leider beslissen dan.|체크하지 않으면 플레이어가 가입을 신청하고, 리더와 부리더가 결정합니다.|不勾选时，玩家需要发送申请，由首领和副首领决定。
sentOk|Anfrage an {name} gesendet. Die Antwort kommt ins Postfach.|Request sent to {name}. The answer will arrive in your mailbox.|{name} ittifakına istek gönderildi. Yanıt posta kutuna gelecek.|Demande envoyée à {name}. La réponse arrivera dans ta boîte aux lettres.|Wysłano prośbę do: {name}. Odpowiedź przyjdzie do skrzynki.|Verzoek aan {name} gestuurd. Het antwoord komt in je postvak.|{name}에 가입을 신청했습니다. 답변은 우편함으로 옵니다.|已向{name}发送申请，回复会发到你的邮箱。
withdrawnOk|Anfrage zurückgezogen.|Request withdrawn.|İstek geri çekildi.|Demande retirée.|Prośba wycofana.|Verzoek ingetrokken.|신청을 취소했습니다.|申请已撤回。
acceptedOk|{name} ist jetzt Mitglied eurer Allianz.|{name} is now a member of your alliance.|{name} artık ittifakınızın üyesi.|{name} fait maintenant partie de votre alliance.|{name} należy teraz do waszego sojuszu.|{name} is nu lid van jullie alliantie.|{name} 님이 이제 연맹원입니다.|{name}现在是你们联盟的成员。
declinedOk|Anfrage von {name} abgelehnt.|Request from {name} declined.|{name} oyuncusunun isteği reddedildi.|Demande de {name} refusée.|Odrzucono prośbę gracza {name}.|Verzoek van {name} afgewezen.|{name} 님의 신청을 거절했습니다.|已拒绝{name}的申请。
`;

const rows = ROWS.trim().split('\n').map((row) => row.split('|'));

export const JOIN_I18N = Object.fromEntries(
  LANGS.map((lang, i) => [lang, Object.fromEntries(rows.map(([key, ...texts]) => [`ali.join.${key}`, texts[i]]))]),
) as Record<LanguageCode, Record<string, string>>;
