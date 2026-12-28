/**
 * Berichte zur Rückkehr aus einer Rallye und die Namen der Bosse.
 * Je Zeile: de|en|tr|fr|pl|nl|ko|zh. {num} steht für Zahlen, {name} für das Ziel.
 */
const ROWS = `
Rallye gegen „{name}“ gewonnen|Rally against “{name}” won|“{name}” akını kazanıldı|Ralliement contre « {name} » gagné|Rajd na „{name}” wygrany|Rally tegen ‘{name}’ gewonnen|‘{name}’ 집결 승리|对“{name}”的集结获胜
Rallye gegen „{name}“ verloren|Rally against “{name}” lost|“{name}” akını kaybedildi|Ralliement contre « {name} » perdu|Rajd na „{name}” przegrany|Rally tegen ‘{name}’ verloren|‘{name}’ 집결 패배|对“{name}”的集结失败
Rallye gegen „{name}“: kein Kampf|Rally against “{name}”: no battle|“{name}” akını: savaş olmadı|Ralliement contre « {name} » : pas de combat|Rajd na „{name}”: bez walki|Rally tegen ‘{name}’: geen gevecht|‘{name}’ 집결: 전투 없음|对“{name}”的集结：没有交战
Verstärkung für „{name}“ ist da|Reinforcements for “{name}” have arrived|“{name}” için takviye ulaştı|Renforts arrivés : « {name} »|Wsparcie dotarło: „{name}”|Versterking voor ‘{name}’ is er|‘{name}’ 지원군 도착|“{name}”的增援已抵达
Dodo-Rallye beendet|Dodo rally finished|Dodo akını bitti|Ralliement de dodo terminé|Rajd na dodo zakończony|Dodorally afgelopen|도도 집결 종료|渡渡鸟集结已结束
Deine Truppen sind wieder zu Hause.|Your troops are back home.|Birliklerin eve döndü.|Tes troupes sont rentrées.|Twoje wojska wróciły do domu.|Je troepen zijn weer thuis.|부대가 귀환했습니다.|你的部队已经回家。
Deine Truppen sind mit der Beute wieder zu Hause.|Your troops are back home with the loot.|Birliklerin ganimetle eve döndü.|Tes troupes sont rentrées avec le butin.|Twoje wojska wróciły do domu z łupem.|Je troepen zijn weer thuis met de buit.|부대가 전리품을 가지고 귀환했습니다.|你的部队带着战利品回家了。
Dein Trupp bleibt als Besatzung dort.|Your squad stays there as the garrison.|Ekibin orada garnizon olarak kalıyor.|Ta troupe y reste en garnison.|Twój oddział zostaje tam jako załoga.|Je groep blijft daar als bezetting.|부대가 그곳에 주둔합니다.|你的部队留在那里驻守。
Eure Rallye hat „{name}“ verstärkt. Wer in der Besatzung keinen Platz mehr hatte, ist wieder zu Hause.|Your rally has reinforced “{name}”. Anyone who no longer fit into the garrison is back home.|Akınınız “{name}” garnizonunu güçlendirdi. Garnizona sığmayanlar eve döndü.|Votre ralliement a renforcé « {name} ». Ceux qui n’avaient plus de place dans la garnison sont rentrés.|Wasz rajd wzmocnił „{name}”. Kto nie zmieścił się w załodze, wrócił do domu.|Jullie rally heeft ‘{name}’ versterkt. Wie niet meer in de bezetting paste, is weer thuis.|집결 부대가 ‘{name}’ 주둔군을 보강했습니다. 자리가 없던 병력은 귀환했습니다.|你们的集结增援了“{name}”。驻军容纳不下的部队已经回家。
Dein Trupp kam erst nach der Sammelzeit beim Starter an und ist wieder zu Hause.|Your squad only reached the rally leader after the gathering time and is back home.|Ekibin akını başlatana toplanma süresinden sonra ulaştı ve eve döndü.|Ta troupe est arrivée chez le chef du ralliement après le temps de rassemblement et est rentrée.|Twój oddział dotarł do przywódcy po czasie zbiórki i wrócił do domu.|Je groep kwam pas na de verzameltijd bij de starter aan en is weer thuis.|부대가 집결 시간이 지난 뒤 집결 시작자에게 도착하여 귀환했습니다.|你的部队在集结时间结束后才到达发起者处，现已回家。
Außer dem Starter war niemand rechtzeitig da, deshalb ist die Rallye abgesagt.|Nobody except the leader was there in time, so the rally was cancelled.|Başlatan dışında kimse zamanında gelmedi, bu yüzden akın iptal edildi.|Personne d’autre que le chef n’était là à temps, le ralliement a donc été annulé.|Poza przywódcą nikt nie dotarł na czas, dlatego rajd odwołano.|Behalve de starter was er niemand op tijd, daarom is de rally afgelast.|시작자 외에는 제시간에 도착한 사람이 없어 집결가 취소되었습니다.|除发起者外无人及时到达，因此集结已取消。
Der Boss war bei eurer Ankunft schon besiegt.|The boss had already been defeated when you arrived.|Siz vardığınızda boss çoktan yenilmişti.|Le boss était déjà vaincu à votre arrivée.|Boss był już pokonany, gdy dotarliście.|De boss was al verslagen toen jullie aankwamen.|도착했을 때 보스는 이미 처치된 상태였습니다.|你们到达时首领已被击败。
Der Kampf war schon vorbei, als eure Rallye ankam.|The battle was already over when your rally arrived.|Akınınız vardığında savaş çoktan bitmişti.|Le combat était déjà terminé à l’arrivée de votre ralliement.|Walka już się skończyła, gdy dotarł wasz rajd.|Het gevecht was al voorbij toen jullie rally aankwam.|집결 부대가 도착했을 때 전투는 이미 끝났습니다.|你们的集结到达时战斗已经结束。
Dein Trupp hat {num} Schaden gemacht. Die Belohnung kommt, sobald die Dodo-Jagd vorbei ist.|Your squad dealt {num} damage. The reward comes once the dodo hunt is over.|Ekibin {num} hasar verdi. Ödül, dodo avı bitince gelir.|Ta troupe a infligé {num} dégâts. La récompense arrivera dès la fin de la chasse aux dodos.|Twój oddział zadał {num} obrażeń. Nagroda przyjdzie po zakończeniu polowania na dodo.|Je groep deed {num} schade. De beloning komt zodra de dodojacht voorbij is.|부대가 {num}의 피해를 입혔습니다. 보상은 도도 사냥이 끝나면 지급됩니다.|你的部队造成了{num}点伤害。渡渡鸟狩猎结束后发放奖励。
Dein Anteil an der Kampfkraft|Your share of the power|Güçteki payın|Ta part de la puissance|Twój udział w mocy|Jouw aandeel in de kracht|내 전투력 비중|你的战力占比
Entsandte Soldaten|Soldiers sent|Gönderilen askerler|Soldats envoyés|Wysłani żołnierze|Gestuurde soldaten|파견한 병사|派出的士兵
Verletzt im Krankenzelt|Wounded in the infirmary|Revirdeki yaralılar|Blessés à l’infirmerie|Ranni w lazarecie|Gewond in de ziekentent|치료소의 부상자|医疗帐篷中的伤员
Gefallen|Fallen|Ölenler|Tombés|Polegli|Gesneuveld|전사|阵亡
Verluste:|Losses:|Kayıp:|Pertes :|Straty:|Verliezen:|손실:|损失：
Einheit|Unit|Birlik|Unité|Jednostka|Eenheid|부대|部队
Besatzung verstärkt|Garrison reinforced|Garnizon güçlendirildi|Garnison renforcée|Załoga wzmocniona|Bezetting versterkt|주둔군 보강|驻军已增援
Helden-Erfahrung|Hero experience|Kahraman deneyimi|Expérience des héros|Doświadczenie bohaterów|Heldenervaring|영웅 경험치|英雄经验
Alpha-Raptor-Rudel|Alpha raptor pack|Alfa raptor sürüsü|Meute de raptors alpha|Wataha alfa raptorów|Alfaraptorroedel|알파 랩터 무리|阿尔法迅猛龙群
Obsidian-Stegosaurus|Obsidian stegosaurus|Obsidyen stegosaurus|Stégosaure d’obsidienne|Obsydianowy stegozaur|Obsidiaan-stegosaurus|흑요석 스테고사우루스|黑曜石剑龙
Magma-Ankylosaurus|Magma ankylosaurus|Magma ankylosaurusu|Ankylosaure de magma|Magmowy ankylozaur|Magma-ankylosaurus|마그마 안킬로사우루스|熔岩甲龙
Caldera-Spinosaurus|Caldera spinosaurus|Kaldera spinosaurusu|Spinosaure de la caldeira|Spinozaur z kaldery|Caldera-spinosaurus|칼데라 스피노사우루스|火山口棘龙
Urzeit-Titan Tyrannosaurus|Primeval titan tyrannosaurus|İlkel titan tyrannosaurus|Titan primitif tyrannosaure|Pradawny tytan tyranozaur|Oertitaan tyrannosaurus|태고의 타이탄 티라노사우루스|远古泰坦霸王龙
`;

export const RALLY_TEXT_ROWS: string[][] = ROWS.trim().split('\n').map((line) => line.split('|'));
