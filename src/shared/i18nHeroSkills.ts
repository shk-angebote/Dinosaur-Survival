/**
 * Namen und Beschreibungen der Helden-Fähigkeiten in 8 Sprachen. Wirkung und Zahlen kommen aus heroSkills.ts, damit
 * der Text immer das verspricht, was der Server rechnet. Je Zeile: Schlüssel|de|en|tr|fr|pl|nl|ko|zh.
 */
import type { LanguageCode } from './i18n.ts';
import { TROOPS_I18N } from './i18nBuildingsAndUnits.ts';
import { ALL_RESOURCES, skillById, skillValue, type SkillBranch, type SkillEffect } from './heroSkills.ts';

const LANGS: readonly LanguageCode[] = ['de', 'en', 'tr', 'fr', 'pl', 'nl', 'ko', 'zh'];

function rows(text: string): Record<string, Record<LanguageCode, string>> {
  return Object.fromEntries(
    text.trim().split('\n').map((line) => {
      const [key, ...texts] = line.split('|');
      return [key, Object.fromEntries(LANGS.map((lang, i) => [lang, texts[i]])) as Record<LanguageCode, string>];
    })
  );
}

const NAMES = rows(`
rx_pvp1|Horn-Ansturm|Horn Charge|Boynuz Hücumu|Charge de Corne|Szarża Rogu|Hoornstormloop|뿔 돌격|角突冲锋
rx_pvp2|Glutreiter-Panzer|Ember Rider Armor|Kor Binicisi Zırhı|Armure du Cavalier de Braise|Pancerz Jeźdźca Żaru|Gloedruiter-Pantser|잉걸불 기수 갑옷|余烬骑士护甲
rx_pvp3|Konterklaue|Counter Claw|Karşı Pençe|Griffe de Riposte|Kontratak Szponem|Counterklauw|반격의 발톱|反击利爪
rx_pve1|Rudel-Hohn|Pack Taunt|Sürü Alayı|Provocation de Meute|Drwina Watahy|Roedelspot|무리 도발|兽群嘲讽
rx_pve2|Caldera-Bollwerk|Caldera Bulwark|Kaldera Siperi|Rempart de la Caldeira|Bastion Kaldery|Caldera-Bolwerk|칼데라 보루|火山口壁垒
rx_pve3|Last-Packtier|Pack Beast|Yük Dinozoru|Bête de Somme|Juczny Bestiarz|Lastdier|짐꾼 공룡|负重巨兽
au_pvp1|Vulkan-Salve|Volcano Volley|Volkan Yaylım Ateşi|Salve Volcanique|Wulkaniczna Salwa|Vulkaansalvo|화산 일제 사격|火山齐射
au_pvp2|Präzisionsgesang|Chant of Precision|İsabet İlahisi|Chant de Précision|Pieśń Precyzji|Precisiegezang|정밀의 주술가|精准咏唱
au_pvp3|Rauchvorhang|Smoke Curtain|Duman Perdesi|Rideau de Fumée|Zasłona Dymna|Rookgordijn|연막 장막|烟幕屏障
au_pve1|Schwachstellen-Rune|Weakpoint Rune|Zayıf Nokta Rünü|Rune de Point Faible|Runa Słabego Punktu|Zwakke-Plek-Rune|약점 간파 룬|弱点符文
au_pve2|Flammen-Weisheit|Flame Wisdom|Alev Bilgeliği|Sagesse des Flammes|Mądrość Płomieni|Vlammenwijsheid|불꽃의 지혜|烈焰智慧
au_pve3|Rohstoff-Gabe|Bounty of Ash|Kaynak Lütfu|Don des Ressources|Dar Surowców|Grondstoffengave|자원의 축복|资源恩赐
ky_pvp1|Rudelführerin|Pack Leader|Sürü Lideri|Meneuse de Meute|Przywódczyni Sfory|Roedelleidster|무리의 지휘자|族群领袖
ky_pvp2|Reißzahn-Sprung|Fang Pounce|Diş Atılışı|Bond des Crocs|Skok Kła|Hoektandsprong|송곳니 도약|獠牙飞扑
ky_pvp3|Peitschenknall|Whip Crack|Kırbaç Şakırtısı|Claquement de Fouet|Trzask Bata|Zweepslag|채찍 소리|鞭响
ky_pve1|Jagdinstinkt|Hunting Instinct|Av İçgüdüsü|Instinct de Chasse|Instynkt Łowiecki|Jachtinstinct|사냥 본능|狩猎本能
ky_pve2|Fährtenleserin|Tracker|İz Sürücü|Pisteuse|Tropicielka|Sporenzoekster|추적자|追踪者
ky_pve3|Säbelzahn-Gefährte|Sabertooth Companion|Kılıçdiş Yoldaşı|Compagnon Dents-de-Sabre|Towarzysz Szablozębny|Sabeltandmaat|검치호 동료|剑齿虎伙伴
vk_pvp1|Hornwall|Horn Wall|Boynuz Duvarı|Mur de Cornes|Ściana Rogów|Hoornwal|뿔 성벽|角盾之墙
vk_pvp2|Bollwerk-Front|Bulwark Frontline|Siper Cephesi|Front de Rempart|Front Bastionu|Bolwerkfront|철벽 전선|壁垒前线
vk_pvp3|Basalt-Erschütterung|Basalt Tremor|Bazalt Sarsıntısı|Secousse de Basalte|Bazaltowy Wstrząs|Basaltschok|현무암 지진|玄武震颤
vk_pve1|Stampfer-Schutz|Stomp Guard|Ezilme Koruması|Garde Piétinement|Osłona przed Stratowaniem|Stampbescherming|짓밟기 방어|践踏防护
vk_pve2|Großwild-Spur|Big Game Trail|Büyük Av İzi|Piste du Gros Gibier|Trop Wielkiego Zwierza|Grootwildspoor|거대 사냥감 추적|巨兽猎迹
vk_pve3|Schwere Fracht|Heavy Freight|Ağır Yük|Lourde Cargaison|Ciężki Ładunek|Zware Vracht|중량 화물|重型石载
zr_pvp1|Fokus-Schuss|Focus Shot|Odaklanmış Atış|Tir Concentré|Skupiony Strzał|Focusschot|집중 사격|聚焦狙击
zr_pvp2|Schnellschuss|Rapid Volleys|Seri Atış|Tir Rapide|Szybki Strzał|Snelschot|속사|急速连射
zr_pvp3|Ausweichrolle|Evasive Roll|Kaçınma Taklası|Roulade d’Esquive|Unik w Ruchu|Ontwijkrol|회피 구르기|闪避翻滚
zr_pve1|Sturzflug-Kiesel|Swooping Pebble|Pike Çakılı|Galet Plongeant|Pikujący Otoczak|Duikvluchtkei|급강하 조약돌|俯冲飞石
zr_pve2|Nest-Plünderung|Nest Raid|Yuva Yağması|Pillage de Nid|Plądrowanie Gniazd|Nestplundering|둥지 약탈|巢穴掠夺
zr_pve3|Rückzugs-Eile|Swift Return|Hızlı Dönüş|Retraite Rapide|Szybki Powrót|Snelle Terugkeer|신속 귀환|疾速归营
bk_pvp1|Erdbeben-Schwung|Earthquake Swing|Deprem Savuruşu|Frappe Sismique|Wstrząsające Cięcie|Aardbevingszwaai|지진 강타|裂地重挥
bk_pvp2|Arena-Zorn|Arena Wrath|Arena Öfkesi|Fureur d’Arène|Gniew Areny|Arena-Toorn|투기장의 분노|竞技狂怒
bk_pvp3|Stammes-Bollwerk|Tribal Bastion|Kabile Siperi|Bastion Tribal|Plemienny Bastion|Stambolwerk|부족의 보루|部落壁垒
bk_pve1|Alpha-Brecher|Alpha Breaker|Alfa Kıran|Briseur d’Alpha|Łamacz Alfa|Alfabreker|알파 분쇄자|首领粉碎
bk_pve2|Beute-Schlächter|Prey Harvester|Ganimet Kasabı|Abatteur de Proies|Rzeźnik Zdobycz|Buitverwerker|전리품 도살자|猎物屠宰
bk_pve3|Aschepfad-Marsch|Ash Trail March|Kül Yolu Yürüyüşü|Marche des Cendres|Marsz Popielnym Szlakiem|Aspadmars|잿빛 길 행군|灰烬行军
kg_pvp1|Felsbrecher-Hieb|Rockbreaker Smash|Kayakıran Darbesi|Frappe Brise-Roche|Uderzenie Kruszące Skały|Rotsbrekerslag|바위 파쇄 강타|碎岩重击
kg_pvp2|Eisenfaust|Iron Fist|Demir Yumruk|Poing de Fer|Żelazna Pięść|IJzeren Vuist|강철 주먹|铁拳战意
kg_pvp3|Basalthaut|Basalt Skin|Bazalt Derisi|Peau de Basalte|Bazaltowa Skóra|Basalthuid|현무암 피부|玄武石肤
kg_pve1|Knochen-Spalter|Bone Splitter|Kemik Yaran|Fendeur d’Os|Łupacz Kości|Bottensplijter|뼈 절단격|裂骨重击
kg_pve2|Steinbruch-Ernte|Quarry Harvest|Taş Ocağı Hasadı|Récolte de Carrière|Urobek Kamieniołomu|Steengroeve-Oogst|채석장 수확|矿坑采掘
kg_pve3|Geröll-Träger|Boulder Hauler|Moloz Taşıyıcı|Porteur de Gravats|Tragarz Głazów|Puindrager|암석 운반꾼|巨石搬运
mr_pvp1|Ablenkungsstein|Distracting Stone|Şaşırtma Taşı|Pierre de Diversion|Kamień Dywersyjny|Afleidingssteen|교란의 돌팔매|扰敌飞石
mr_pvp2|Flinke Finger|Nimble Fingers|Çevik Parmaklar|Doigts Agiles|Zwinne Palce|Vlugge Vingers|기민한 손놀림|灵巧之手
mr_pvp3|Schluchten-Deckung|Canyon Cover|Kanyon Siperi|Couvert du Canyon|Osłona Wąwozu|Kloofdekking|협곡 엄폐|峡谷掩护
mr_pve1|Kiesel-Hagel|Pebble Barrage|Çakıl Yağmuru|Grêle de Galets|Grad Kamyków|Kiezelhagel|조약돌 세례|碎石疾雨
mr_pve2|Kundschafter-Spur|Scout’s Shortcut|İzci Kestirmesi|Piste d’Éclaireur|Ścieżka Zwiadowcy|Verkennersspoor|정찰병의 지름길|斥候捷径
mr_pve3|Asche-Spurt|Ash Sprint|Kül Deparı|Sprint des Cendres|Popielny Zryw|Assprint|잿빛 질주|灰烬疾奔
tv_pvp1|Stumpfer Hieb|Blunt Strike|Künt Darbe|Coup Contondant|Tępy Cios|Stompe Slag|둔중한 일격|钝击重劈
tv_pvp2|Wächter-Mut|Guardian Courage|Muhafız Cesareti|Courage du Gardien|Odwaga Strażnika|Wachtersmoed|수호자의 용기|守卫勇气
tv_pvp3|Dickes Fell|Thick Hide|Kalın Post|Fourrure Épaisse|Gruba Skóra|Dikke Vacht|두꺼운 모피|厚实毛皮
tv_pve1|Stamm-Spalter|Trunk Cleaver|Gövde Yaran|Fendeur de Tronc|Rozłupywacz Pni|Stamsplijter|거목 절단|裂干巨斧
tv_pve2|Rodungs-Eifer|Clearing Zeal|Kesim Şevki|Ardeur de Défrichage|Zapał Karczowania|Kapijver|벌목 열정|伐木热忱
tv_pve3|Lastenbündel|Timber Bundle|Kereste Yükü|Fagot de Charge|Wiązka Ciężarów|Lastbundel|목재 꾸러미|重木捆扎
sr_pvp1|Kollision|Shield Clash|Çarpışma|Collision|Zderzenie|Botsing|방패 충돌|盾牌冲撞
sr_pvp2|Zähigkeit|Tenacity|Dayanıklılık|Ténacité|Nieustępliwość|Taaiheid|강인함|坚韧不屈
sr_pvp3|Rudel-Geist|Pack Spirit|Sürü Ruhu|Esprit de Meute|Duch Watahy|Roedelgeest|무리의 정신|群猎之魂
sr_pve1|Echsen-Zähmung|Reptile Taming|Sürüngen Evcilleştirme|Domptage de Sauriens|Poskromienie Gadów|Sauriërtemming|공룡 길들이기|巨蜥驯化
sr_pve2|Packtier-Gespann|Pack Team|Yük Hayvanı Takımı|Attelage de Bêtes|Zapręg Juczny|Pakdierspan|짐꾼 공룡 대열|驮兽车队
sr_pve3|Fell-Meisterin|Master Furrier|Kürk Ustası|Maîtresse Fourreuse|Mistrzyni Futrzarstwa|Bontmeesteres|모피 장인|毛皮大师
`);

/** {v} ist die Zahl der Stufe, {res}, {troop} und {prey} stehen darunter. */
const EFFECTS = rows(`
aura|Stärkt die Heldenkraft aller Helden im Marsch oder in der Rallye im PvP um +{v}%.|Boosts the hero power of all heroes in the march or rally in PvP by +{v}%.|PvP'de yürüyüşteki veya ralli'deki tüm kahramanların kahraman gücünü +%{v} artırır.|Augmente de +{v} % la puissance de tous les héros de la marche ou du ralliement en JcJ.|Zwiększa moc wszystkich bohaterów w marszu lub rajdzie w PvP o +{v}%.|Verhoogt de heldenkracht van alle helden in de mars of rally in PvP met +{v}%.|PvP에서 행군 또는 집결 중인 모든 영웅의 영웅 전투력을 +{v}% 높입니다.|在PvP中，行军或集结内所有英雄的英雄战力提升 +{v}%。
strike.pvp|Im Kampf gegen Spieler schlägt dieser Held mit {v}% seiner Kampfkraft zu.|In battles against players, this hero's own power counts at {v}%.|Oyunculara karşı savaşta bu kahramanın gücü %{v} olarak sayılır.|En combat contre des joueurs, la puissance de ce héros compte à {v} %.|W walce z graczami moc tego bohatera liczy się w {v}%.|In gevechten tegen spelers telt de kracht van deze held voor {v}%.|플레이어와의 전투에서 이 영웅의 전투력이 {v}%로 적용됩니다.|与玩家战斗时，该英雄自身战力按 {v}% 计算。
strike.pve|Im Kampf gegen {prey} schlägt dieser Held mit {v}% seiner Kampfkraft zu.|Against {prey}, this hero's own power counts at {v}%.|{prey} karşı bu kahramanın gücü %{v} olarak sayılır.|Contre {prey}, la puissance de ce héros compte à {v} %.|W walce z {prey} moc tego bohatera liczy się w {v}%.|Tegen {prey} telt de kracht van deze held voor {v}%.|{prey} 상대로 이 영웅의 전투력이 {v}%로 적용됩니다.|对抗{prey}时，该英雄自身战力按 {v}% 计算。
troops|Im Kampf gegen Spieler sind die {troop} des Trupps {v}% stärker.|In battles against players, the squad's {troop} are {v}% stronger.|Oyunculara karşı savaşta ekipteki {troop} %{v} daha güçlüdür.|En combat contre des joueurs, les {troop} de la troupe sont {v} % plus forts.|W walce z graczami {troop} w oddziale są silniejsi o {v}%.|In gevechten tegen spelers zijn de {troop} in de groep {v}% sterker.|플레이어와의 전투에서 부대의 {troop} 전투력이 {v}% 높아집니다.|与玩家战斗时，部队中的{troop}战力提升 {v}%。
losses.pvp|Im Kampf gegen Spieler verliert der Trupp {v}% weniger Soldaten.|In battles against players, the squad loses {v}% fewer soldiers.|Oyunculara karşı savaşta ekip %{v} daha az asker kaybeder.|En combat contre des joueurs, la troupe perd {v} % de soldats en moins.|W walce z graczami oddział traci o {v}% mniej żołnierzy.|In gevechten tegen spelers verliest de groep {v}% minder soldaten.|플레이어와의 전투에서 부대의 병사 손실이 {v}% 줄어듭니다.|与玩家战斗时，部队的士兵损失减少 {v}%。
losses.pve|Im Kampf gegen Dinos verliert der Trupp {v}% weniger Soldaten.|In battles against dinos, the squad loses {v}% fewer soldiers.|Dinozorlara karşı savaşta ekip %{v} daha az asker kaybeder.|En combat contre des dinos, la troupe perd {v} % de soldats en moins.|W walce z dinozaurami oddział traci o {v}% mniej żołnierzy.|In gevechten tegen dino's verliest de groep {v}% minder soldaten.|공룡과의 전투에서 부대의 병사 손실이 {v}% 줄어듭니다.|与恐龙战斗时，部队的士兵损失减少 {v}%。
attack|Beim Angriff auf Siedlungen und Allianz-Bauwerke ist der Trupp {v}% stärker.|When attacking settlements and alliance buildings, the squad is {v}% stronger.|Yerleşimlere ve ittifak binalarına saldırırken ekip %{v} daha güçlüdür.|En attaquant des villages et des bâtiments d’alliance, la troupe est {v} % plus forte.|Atakując osady i budowle sojuszu, oddział jest silniejszy o {v}%.|Bij aanvallen op dorpen en alliantiegebouwen is de groep {v}% sterker.|거점과 연맹 건물을 공격할 때 부대가 {v}% 더 강해집니다.|进攻据点和联盟建筑时，部队战力提升 {v}%。
defense|Bei der Verteidigung von Siedlung und Allianz-Bauwerken ist der Trupp {v}% stärker.|When defending your settlement or an alliance building, the squad is {v}% stronger.|Yerleşimini veya bir ittifak binasını savunurken ekip %{v} daha güçlüdür.|En défendant ton village ou un bâtiment d’alliance, la troupe est {v} % plus forte.|Broniąc osady lub budowli sojuszu, oddział jest silniejszy o {v}%.|Bij het verdedigen van je dorp of een alliantiegebouw is de groep {v}% sterker.|내 거점이나 연맹 건물을 방어할 때 부대가 {v}% 더 강해집니다.|防守自己的据点或联盟建筑时，部队战力提升 {v}%。
loot|Von der Dinojagd bringt der Trupp {v}% mehr {res} heim.|The squad brings home {v}% more {res} from dino hunts.|Ekip dinozor avından %{v} daha fazla {res} getirir.|À la chasse aux dinos, la troupe rapporte {v} % {res} en plus.|Z polowania na dinozaury oddział przynosi o {v}% więcej {res}.|De groep brengt {v}% meer {res} mee van de dinojacht.|공룡 사냥에서 얻는 {res} 양이 {v}% 늘어납니다.|猎龙时带回的{res}增加 {v}%。
gather|Von Sammelstellen bringt der Trupp {v}% mehr {res} heim.|The squad brings home {v}% more {res} from gathering spots.|Ekip toplama noktalarından %{v} daha fazla {res} getirir.|Aux points de récolte, la troupe rapporte {v} % {res} en plus.|Ze złóż oddział przynosi o {v}% więcej {res}.|De groep brengt {v}% meer {res} mee van verzamelplekken.|채집지에서 가져오는 {res} 양이 {v}% 늘어납니다.|从采集点带回的{res}增加 {v}%。
gatherSpeed|Der Trupp sammelt {res} an Sammelstellen {v}% schneller.|The squad gathers {res} {v}% faster at gathering spots.|Ekip toplama noktalarında {res} toplarken %{v} daha hızlıdır.|La récolte {res} est {v} % plus rapide.|Zbieranie {res} w złożach jest o {v}% szybsze.|De groep verzamelt {res} {v}% sneller op verzamelplekken.|채집지에서 {res} 채집 속도가 {v}% 빨라집니다.|在采集点采集{res}的速度提升 {v}%。
march.hunt|Verkürzt den Marsch zu Dinos um {v}%.|Shortens the march to dinos by {v}%.|Dinozorlara yürüyüşü %{v} kısaltır.|Raccourcit de {v} % la marche vers les dinos.|Skraca marsz do dinozaurów o {v}%.|Verkort de mars naar dino's met {v}%.|공룡까지의 행군 시간을 {v}% 단축합니다.|前往恐龙的行军时间缩短 {v}%。
march.gather|Verkürzt den Marsch zu Sammelstellen und Dino-Höhlen um {v}%.|Shortens the march to gathering spots and dino caves by {v}%.|Toplama noktalarına ve dino mağaralarına yürüyüşü %{v} kısaltır.|Raccourcit de {v} % la marche vers les points de récolte et les grottes.|Skraca marsz do złóż i jaskiń o {v}%.|Verkort de mars naar verzamelplekken en dinogrotten met {v}%.|채집지와 공룡 동굴까지의 행군 시간을 {v}% 단축합니다.|前往采集点和恐龙洞穴的行军时间缩短 {v}%。
march.home|Verkürzt den Rückweg von Dinos und Sammelstellen um {v}%.|Shortens the way home from dinos and gathering spots by {v}%.|Dinozorlardan ve toplama noktalarından dönüşü %{v} kısaltır.|Raccourcit de {v} % le retour des chasses et des points de récolte.|Skraca powrót od dinozaurów i złóż o {v}%.|Verkort de terugweg van dino's en verzamelplekken met {v}%.|공룡과 채집지에서 돌아오는 시간을 {v}% 단축합니다.|从恐龙和采集点返回的时间缩短 {v}%。
march.all|Verkürzt den Marsch zu Dinos, Sammelstellen und Dino-Höhlen um {v}%.|Shortens the march to dinos, gathering spots and dino caves by {v}%.|Dinozorlara, toplama noktalarına ve dino mağaralarına yürüyüşü %{v} kısaltır.|Raccourcit de {v} % la marche vers les dinos, les points de récolte et les grottes.|Skraca marsz do dinozaurów, złóż i jaskiń o {v}%.|Verkort de mars naar dino's, verzamelplekken en dinogrotten met {v}%.|공룡, 채집지, 공룡 동굴까지의 행군 시간을 {v}% 단축합니다.|前往恐龙、采集点和恐龙洞穴的行军时间缩短 {v}%。
`);

const WORDS = rows(`
meat|Fleisch|meat|et|de viande|mięsa|vlees|고기|肉类
wood|Holz|wood|odun|de bois|drewna|hout|목재|木材
stone|Stein|stone|taş|de pierre|kamienia|steen|석재|石材
fur|Fell|fur|kürk|de fourrure|futra|bont|모피|毛皮
allRes|Rohstoffe|resources|kaynak|de ressources|surowców|grondstoffen|자원|资源
and| und | and | ve | et | i | en |와 |和
swift|flinke Dinos (Compsognathus, Velociraptor, Dilophosaurus)|swift dinos (Compsognathus, Velociraptor, Dilophosaurus)|Çevik dinozorlara (Compsognathus, Velociraptor, Dilophosaurus)|les dinos agiles (Compsognathus, Vélociraptor, Dilophosaure)|szybkimi dinozaurami (Kompsognat, Welociraptor, Dilofozaur)|snelle dino's (Compsognathus, Velociraptor, Dilophosaurus)|날렵한 공룡(콤프소그나투스, 벨로시랩터, 딜로포사우루스)|敏捷恐龙（美颌龙、迅猛龙、双脊龙）
armored|gepanzerte Dinos (Stegosaurus, Triceratops, Ankylosaurus)|armored dinos (Stegosaurus, Triceratops, Ankylosaurus)|Zırhlı dinozorlara (Stegosaurus, Triceratops, Ankylosaurus)|les dinos cuirassés (Stégosaure, Tricératops, Ankylosaure)|opancerzonymi dinozaurami (Stegozaur, Triceratops, Ankylozaur)|gepantserde dino's (Stegosaurus, Triceratops, Ankylosaurus)|갑옷 공룡(스테고사우루스, 트리케라톱스, 안킬로사우루스)|重甲恐龙（剑龙、三角龙、甲龙）
giant|Riesen (Spinosaurus, T-Rex)|giants (Spinosaurus, T-Rex)|Devlere (Spinosaurus, T-Rex)|les géants (Spinosaure, T-Rex)|olbrzymami (Spinozaur, T-Rex)|reuzen (Spinosaurus, T-Rex)|거대 공룡(스피노사우루스, 티라노사우루스)|巨型恐龙（棘龙、霸王龙）
predators|Raubsaurier (Compsognathus, Velociraptor, Dilophosaurus, Spinosaurus, T-Rex)|predators (Compsognathus, Velociraptor, Dilophosaurus, Spinosaurus, T-Rex)|Yırtıcılara (Compsognathus, Velociraptor, Dilophosaurus, Spinosaurus, T-Rex)|les prédateurs (Compsognathus, Vélociraptor, Dilophosaure, Spinosaure, T-Rex)|drapieżnikami (Kompsognat, Welociraptor, Dilofozaur, Spinozaur, T-Rex)|roofdino's (Compsognathus, Velociraptor, Dilophosaurus, Spinosaurus, T-Rex)|육식 공룡(콤프소그나투스, 벨로시랩터, 딜로포사우루스, 스피노사우루스, 티라노사우루스)|掠食恐龙（美颌龙、迅猛龙、双脊龙、棘龙、霸王龙）
allPrey|alle Dinos|all dinos|Tüm dinozorlara|tous les dinos|każdym dinozaurem|alle dino's|모든 공룡|所有恐龙
`);

function effectKey(effect: SkillEffect, branch: SkillBranch): string {
  if (effect.kind === 'strike' || effect.kind === 'losses') return `${effect.kind}.${branch}`;
  return effect.kind === 'march' ? `march.${effect.way}` : effect.kind;
}

function wordsOf(effect: SkillEffect, lang: LanguageCode): { res?: string; troop?: string; prey?: string } {
  if ('res' in effect) return { res: effect.res === ALL_RESOURCES ? WORDS.allRes[lang] : effect.res.map((r) => WORDS[r][lang]).join(WORDS.and[lang]) };
  if (effect.kind === 'troops') return { troop: TROOPS_I18N[lang][effect.troop].name };
  if (effect.kind === 'strike' && effect.prey) return { prey: WORDS[effect.prey.length === 3 ? 'allPrey' : effect.prey.length === 2 ? 'predators' : effect.prey[0]][lang] };
  return {};
}

/** Name und Beschreibung einer Fähigkeit wie „rx_pvp1“ auf dieser Stufe. */
export function heroSkillText(id: string, level: number, lang: LanguageCode): { name: string; desc: string } | null {
  const skill = skillById(id);
  if (!skill) return null;
  const words: Record<string, string | undefined> = { v: String(skillValue(skill.effect, level)), ...wordsOf(skill.effect, lang) };
  const desc = EFFECTS[effectKey(skill.effect, skill.branch)][lang].replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '');
  return { name: NAMES[id][lang], desc };
}
