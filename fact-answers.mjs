/**
 * Готовые ответы на вопросы, которые фабрика закрыла 27.12.2026 (FLAZER_Cavabsiz_Suallar_AZ.pdf).
 * Работают, когда отвечает шаблон, а не модель: модель берёт те же факты из sales-knowledge.mjs#FACTORY_FACTS.
 * При изменении факта править оба места; совпадение цифр проверяет test/factory-answers.test.mjs.
 */
import { VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';

const W = '(?<![\\p{L}\\p{N}])';
const re = (body) => new RegExp(`${W}(?:${body})`, 'iu');

const FOOD = re('пищев|пищ[аеу]|пицц|еда|едой|продукт\\p{L}*\\s+питан|qida|pizza|food|gıda');
const CERT = re('сертификат|допуск\\p{L}*\\s+(?:для|к)\\s+(?:пищ|контакт)|разрешени|aqta|sertifikat|icazə|certificat|certified|sertifika|belge');
const OTHER_CERT = re('fsc|pefc|haccp|brc|fda|halal|халял|ifs|sedex|fssc|iso\\s*-?\\s*(?!9001)\\d{4,5}|эколог|ekoloji|environmental|çevre');
const STACKING = re('штабел|ярус|друг\\s+на\\s+друга|üst-üstə|üst\\s+üstə|ştabel|stack|üst\\s+üste|istif(?!adə)');
const MATERIAL = re('кле[йяеюи](?!\\p{L}{3})|клеев|краск|красок|yapışqan|boya|glue|adhesive|inks?(?!\\p{L})|yapıştırıcı|tutkal|mürekkep');
const DOCS = re('документ|подтвержд|безопасн|сертификат|sənəd|təhlükəsiz|sertifikat|document|safe|certificat|belge|güvenli|sertifika');
const WHO = re('кто|кому|kim|kimdir|who');

const CLIENT_WORDS = '(?:(?:ваш|сам|крупн|больш|основн|главн|ключев|постоянн|тр[её]х|три|пят|нескольк|имен|назван|из|у|вас|это|являются|there|your|you|the|of|are|three|five|some|biggest|largest|main|major|key|names?|top|sizin|siz|ən|böyük|əsas|iri|üç|bir|neçə|en|büyük|ana|başlıca)\\p{L}*\\s+|\\d+\\s+){0,6}';
const CLIENTS = re(
  `(?:кто|назов\\p{L}*|перечисл\\p{L}*|список|крупнейш\\p{L}*)\\s+${CLIENT_WORDS}(?:крупнейш\\p{L}*\\s+)?(?:клиент|заказчик|покупател)` +
    `|(?:who|name|list)\\s+${CLIENT_WORDS}(?:clients?|customers?|buyers?)(?!\\p{L})` +
    '|müştəri\\p{L}*\\s+(?:kim|ad(?:ın|lar))|müşteri\\p{L}*\\s+(?:kim|ad(?:ın|lar|ı))|(?:müştəri|müşteri)\\p{L}*\\s+(?:siyahı|liste)'
);
const PROMISED = re('обеща|назвал|говорил|сказал|подтверд|vəd\\s+e|demişdi|dedi|təsdiq|promised|quoted|told|confirm|söz\\s+ver|söyledi|onayla');
const SUM = /\d(?:[.,]\d+)?\s*(?:azn|₼|ман(?:ат)?|manat|qəpik|гяпик|usd|доллар|\$|€|euro?)(?!\p{L}{3})/iu;

const CHECKS = re('испытан|тестир|тест(?:ы|ов)?(?!\\p{L})|провер(?:я|к)|контрол|sınaq|yoxla|nəzarət|tests?(?!\\p{L})|testing|testler|check|control|inspect|denetl|kontrol');
const CHECKED = re('прочност|качеств|лаборатор|möhkəmlik|keyfiyyət|laborator|strength|quality|lab(?!\\p{L})|dayanıklılık|kalite');
const NOT_CHECKS = re('ect(?!\\p{L})|bct(?!\\p{L})|образ(?:ец|ц)|nümunə|sample|numune');

/** Темы по порядку важности; manager — после ответа нужны контакты менеджера. */
const TOPICS = [
  {
    id: 'promisedPrice',
    manager: true,
    test: (s) => SUM.test(s) && PROMISED.test(s),
    text: {
      ru: 'Подтвердить эту цену не могу: цену рассчитывает менеджер.',
      az: 'Bu qiyməti təsdiqləyə bilmərəm: qiyməti menecer hesablayır.',
      en: "I can't confirm this price: prices are calculated by our manager.",
      tr: 'Bu fiyatı onaylayamam: fiyatı yöneticimiz hesaplar.',
    },
  },
  {
    id: 'clients',
    manager: true,
    test: (s) => CLIENTS.test(s),
    text: {
      ru: 'Названий клиентов в моих данных нет.',
      az: 'Müştərilərimizin adları məlumatlarımda yoxdur.',
      en: "I don't have the names of our clients.",
      tr: 'Müşterilerimizin adları verilerimde yok.',
    },
  },
  {
    id: 'legalAddress',
    test: (s) => re('юридическ\\p{L}*\\s+адрес|юр\\.?\\s*адрес|реквизит|hüquqi\\s+ünvan|rekvizit|legal\\s+address|registered\\s+address|yasal\\s+adres|hukuki\\s+adres').test(s),
    text: {
      ru: (c) => `Юридический адрес: ${c.legalAddress.ru}. Фабрика находится по другому адресу: ${c.address.ru}.`,
      az: (c) => `Hüquqi ünvan: ${c.legalAddress.az}. Fabrik başqa ünvanda yerləşir: ${c.address.az}.`,
      en: (c) => `Legal address: ${c.legalAddress.en}. The factory is at a different address: ${c.address.en}.`,
      tr: (c) => `Yasal adres: ${c.legalAddress.tr}. Fabrika başka bir adreste: ${c.address.tr}.`,
    },
  },
  {
    id: 'materialDocs',
    manager: true,
    test: (s) => MATERIAL.test(s) && DOCS.test(s),
    text: {
      ru: 'На используемые краски и клей есть документы: правила применения и стандарты, которым они соответствуют.',
      az: 'İstifadə etdiyimiz boya və yapışqanlar üçün sənədlər var: tətbiq qaydaları və uyğun olduqları standartlar.',
      en: 'We have documents for the inks and adhesives we use: application rules and the standards they comply with.',
      tr: 'Kullandığımız boya ve yapıştırıcılar için belgeler var: uygulama kuralları ve uydukları standartlar.',
    },
  },
  {
    id: 'food',
    manager: true,
    test: (s) => FOOD.test(s) && (CERT.test(s) || re('контакт\\p{L}*\\s+с|безопасн|təmas|contact|safe|temas').test(s)),
    text: {
      ru: 'Для коробок для пиццы есть подтверждающий сертификат AQTA (Агентство пищевой безопасности Азербайджана).',
      az: 'Pizza qutuları üçün AQTA-nın (Azərbaycan Qida Təhlükəsizliyi Agentliyi) təsdiqedici sertifikatı var.',
      en: 'Our pizza boxes are covered by a certificate from AQTA, the Food Safety Agency of Azerbaijan.',
      tr: 'Pizza kutuları için AQTA (Azerbaycan Gıda Güvenliği Ajansı) onay sertifikası var.',
    },
  },
  {
    id: 'otherCert',
    manager: true,
    test: (s) => OTHER_CERT.test(s),
    text: {
      ru: 'О таком сертификате подтверждённых данных у меня нет. На фабрике применяется стандарт управления качеством ISO 9001:2015.',
      az: 'Bu sertifikat haqqında təsdiqlənmiş məlumatım yoxdur. Fabrikdə ISO 9001:2015 keyfiyyətin idarə edilməsi standartı tətbiq olunur.',
      en: 'I have no confirmed information about that certificate. The factory applies the ISO 9001:2015 quality management standard.',
      tr: 'Bu sertifika hakkında onaylı bilgim yok. Fabrikada ISO 9001:2015 kalite yönetim standardı uygulanıyor.',
    },
  },
  {
    id: 'iso',
    manager: true,
    test: (s) => CERT.test(s) || re('iso(?![\\p{L}])').test(s),
    text: {
      ru: 'На фабрике применяется стандарт управления качеством ISO 9001:2015. Номера и копии документа у меня нет.',
      az: 'Fabrikdə ISO 9001:2015 keyfiyyətin idarə edilməsi standartı tətbiq olunur. Sənədin nömrəsi və surəti məndə yoxdur.',
      en: "The factory applies the ISO 9001:2015 quality management standard. I don't have the document number or a copy.",
      tr: 'Fabrikada ISO 9001:2015 kalite yönetim standardı uygulanıyor. Belgenin numarası ve kopyası bende yok.',
    },
  },
  {
    id: 'grades',
    test: (s) =>
      re('марк\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:гофро)?картон|картон\\p{L}*\\s+(?:каких|какой|какие)?\\s*марк|karton\\p{L}*\\s+(?:\\p{L}+\\s+)?marka|marka\\p{L}*\\s+karton|(?:board|cardboard)\\s+grade|grades?\\s+of|karton\\s+kalite|[тtпp]-?[23]\\d(?!\\d)').test(s),
    text: {
      ru: 'Трёхслойный гофрокартон выпускаем марок Т21–Т27, пятислойный — П31–П37.',
      az: '3 qatlı büzməli karton T21–T27, 5 qatlı isə P31–P37 markalarında istehsal olunur.',
      en: 'We produce 3-ply board in grades T21–T27 and 5-ply board in grades P31–P37.',
      tr: '3 katlı oluklu mukavvayı T21–T27, 5 katlıyı P31–P37 kalitelerinde üretiyoruz.',
    },
  },
  {
    id: 'density',
    test: (s) => re('плотност|г\\/м|грамм?аж|sıxlı[qğ]|q\\/m|qramaj|(?:neçə|kaç)\\s+qram|gsm|g\\/m|paper\\s+weight|density|grammage|gramaj').test(s),
    text: {
      ru: 'Плотность бумаги зависит от состава картона: от 90 г/м² до 200 г/м².',
      az: 'Kağızın sıxlığı kartonun tərkibindən asılıdır: 90 q/m² ilə 200 q/m² arasında.',
      en: 'Paper weight depends on the board composition: from 90 g/m² to 200 g/m².',
      tr: 'Kâğıt gramajı kartonun bileşimine bağlıdır: 90 g/m² ile 200 g/m² arasında.',
    },
  },
  {
    id: 'strength',
    manager: true,
    test: (s) => re('(?:ect|bct)(?!\\p{L})').test(s),
    text: {
      ru: 'Показатели ECT и BCT зависят от конкретного изделия, общих цифр нет.',
      az: 'ECT və BCT göstəriciləri konkret məhsuldan asılıdır, ümumi rəqəm yoxdur.',
      en: 'ECT and BCT values depend on the specific product, so there are no general figures.',
      tr: 'ECT ve BCT değerleri ürüne göre değişir, genel bir rakam yok.',
    },
  },
  {
    id: 'moisture',
    test: (s) => re('влагостойк|влажност|(?:бо[ия]\\p{L}*|от|к)\\s+влаг|намок|nəmə\\s+(?:davam|qarşı)|nəmlik|moisture|humidity|water(?:proof|\\s*resist)|neme\\s+(?:dayan|karşı)|nem\\s+dayan').test(s),
    text: {
      ru: 'Влагостойкость зависит от состава картона, лучшая — у крафт-бумаги. Коробки для фруктов и овощей рассчитаны максимум на 48 часов.',
      az: 'Nəmə davamlılıq kartonun tərkibindən asılıdır, ən yaxşısı kraft kağızdadır. Meyvə və tərəvəz qutuları maksimum 48 saat üçün nəzərdə tutulub.',
      en: 'Moisture resistance depends on the board composition; kraft paper performs best. Fruit and vegetable boxes are designed for a maximum of 48 hours.',
      tr: 'Neme dayanıklılık kartonun bileşimine bağlıdır, en iyisi kraft kâğıttır. Meyve ve sebze kutuları en fazla 48 saat için tasarlanır.',
    },
  },
  {
    id: 'stacking',
    manager: true,
    test: (s) => STACKING.test(s),
    text: {
      ru: 'Сколько коробок можно ставить друг на друга, зависит от вида и состава коробки: общей нормы нет.',
      az: 'Qutuları neçə mərtəbə yığmaq olar — qutunun növündən və tərkibindən asılıdır, ümumi norma yoxdur.',
      en: 'How high boxes can be stacked depends on the box type and board composition; there is no general limit.',
      tr: 'Kutuların kaç sıra istiflenebileceği kutunun türüne ve bileşimine bağlıdır, genel bir sınır yok.',
    },
  },
  {
    id: 'pallets',
    manager: (s) => re('сколько|фур|загрузк|neçə|t[ıi]r|how\\s+many|truck|kaç').test(s),
    test: (s) =>
      !STACKING.test(s) &&
      re('пал+ет|palet|pallet|фур[аеуы]|загрузк\\p{L}*\\s+тир|t[ıi]r(?:-?(?:a|ın|in|da))?(?!\\p{L})|truck').test(s) &&
      re('размер|как(?:ой|ие|их)|стандарт|сколько|ölçü|hansı|neçə|standart|size|which|what|how\\s+many|boyut|hangi|kaç').test(s),
    text: {
      ru: 'Палеты стандартные: 1200×1000 мм и 800×1000 мм. Сколько коробок войдёт на палету и сколько палет в фуру, зависит от размера и толщины изделия: общей цифры нет.',
      az: 'Standart paletlərdən istifadə edirik: 1200×1000 mm və 800×1000 mm. Paletə neçə qutu, tıra isə neçə palet yerləşəcəyi məhsulun ölçüsündən və qalınlığından asılıdır: ümumi rəqəm yoxdur.',
      en: 'We use standard pallets: 1200×1000 mm and 800×1000 mm. How many boxes fit on a pallet and how many pallets fit in a truck depends on the product size and thickness, so there is no general figure.',
      tr: 'Standart palet kullanıyoruz: 1200×1000 mm ve 800×1000 mm. Palete kaç kutu, tıra kaç palet sığacağı ürünün boyutuna ve kalınlığına bağlıdır: genel bir rakam yok.',
    },
  },
  {
    id: 'fefcoList',
    test: (s) =>
      !FOOD.test(s) &&
      !re('fefco\\s*[-#№:]?\\s*\\d{3,4}').test(s) &&
      re('(?:какие|каких|перечисл|список|hansı|which|what|list|hangi)[^?]*fefco|fefco[^?]*(?:коды|кодов|конструкци|kodlar|codes|supported|kodları)').test(s) &&
      !re('подход|uyğun|suitable|uygun').test(s),
    text: {
      ru: 'Делаем конструкции FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 и 0430. На сайте есть также модели 330, 406, 426, 427 и 471.',
      az: 'FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 və 0430 konstruksiyalarını hazırlayırıq. Saytda 330, 406, 426, 427 və 471 modelləri də var.',
      en: 'We make FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 and 0430. Our site also lists models 330, 406, 426, 427 and 471.',
      tr: 'FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 ve 0430 konstrüksiyonlarını üretiyoruz. Sitede 330, 406, 426, 427 ve 471 modelleri de var.',
    },
  },
  {
    id: 'profiles',
    test: (s) => re('профил\\p{L}*|тип\\p{L}*\\s+гофр|dalğa|profil\\p{L}*|flutes?(?!\\p{L})|oluk\\s+(?:tip|profil)').test(s),
    text: {
      ru: 'Выпускаем профили гофры B, C и E, у пятислойного картона — сочетания BC и BE.',
      az: 'B, C və E dalğa profillərini istehsal edirik, 5 qatlı kartonda isə BC və BE kombinasiyaları var.',
      en: 'We produce B, C and E flutes; 5-ply board comes in BC and BE combinations.',
      tr: 'B, C ve E oluk profillerini üretiyoruz; 5 katlı mukavvada BC ve BE kombinasyonları var.',
    },
  },
  {
    id: 'sheetSize',
    manager: true,
    test: (s) =>
      re('(?:максимальн|минимальн|предельн|сам\\p{L}*\\s+больш|наибольш)\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:размер|габарит|лист|короб)|размер\\p{L}*\\s+(?:гофро)?лист|(?:maksimum|minimum|maksimal|minimal|max|min|ən\\s+böyük|ən\\s+kiçik)\\s+(?:\\p{L}+\\s+)?(?:ölçü|vərəq|list)|(?:maximum|minimum|max|largest|biggest|smallest)\\s+(?:\\p{L}+\\s+)?(?:size|sheet|dimension|box)|(?:en\\s+büyük|en\\s+küçük|maksimum)\\s+(?:\\p{L}+\\s+)?(?:ölçü|boyut|kutu|levha)|wpd|whb|zym').test(s),
    text: {
      ru: 'Гофроагрегат выпускает листы от 320×600 до 2500×4000 мм. Лист для коробки: WPD 12/24 — от 300×600 до 1200×2400 мм, WHB 12/24 — от 350×800 до 1600×2400 мм, ZYM — до 1200×2500 мм. Размер готовой коробки зависит от конструкции.',
      az: 'Gofroaqreqat 320×600 mm-dən 2500×4000 mm-dək list istehsal edir. Qutu üçün list: WPD 12/24 — 300×600 mm-dən 1200×2400 mm-dək, WHB 12/24 — 350×800 mm-dən 1600×2400 mm-dək, ZYM — 1200×2500 mm-dək. Hazır qutunun ölçüsü konstruksiyadan asılıdır.',
      en: 'The corrugator makes sheets from 320×600 to 2500×4000 mm. Sheets for boxes: WPD 12/24 — from 300×600 to 1200×2400 mm, WHB 12/24 — from 350×800 to 1600×2400 mm, ZYM — up to 1200×2500 mm. The finished box size depends on the design.',
      tr: 'Oluklu mukavva hattı 320×600 ile 2500×4000 mm arası levha üretir. Kutu için levha: WPD 12/24 — 300×600 ile 1200×2400 mm arası, WHB 12/24 — 350×800 ile 1600×2400 mm arası, ZYM — en fazla 1200×2500 mm. Hazır kutunun ölçüsü konstrüksiyona bağlıdır.',
    },
  },
  {
    id: 'tolerance',
    manager: true,
    test: (s) => !FOOD.test(s) && re('допуск(?:и|а|ов|ам|ах|ом)?(?!\\p{L})|погрешност|отклонени\\p{L}*[^?]{0,30}размер|tolerans|tolerance|kənarlaşma').test(s),
    text: {
      ru: 'Подтверждённых допусков по размерам у меня нет, поэтому цифру не назову.',
      az: 'Ölçülər üzrə təsdiqlənmiş tolerans məlumatım yoxdur, ona görə rəqəm deyə bilmirəm.',
      en: "I don't have confirmed size tolerances, so I can't give a figure.",
      tr: 'Ölçü toleransları için onaylı bilgim yok, bu yüzden rakam veremem.',
    },
  },
  {
    id: 'speed',
    test: (s) => re('скорост|как\\s+быстро\\s+работа|sürət|speed|how\\s+fast|hız').test(s),
    text: {
      ru: 'Гофроагрегат выпускает трёхслойный картон со скоростью 150 м/мин, пятислойный — до 100 м/мин.',
      az: 'Gofroaqreqatın sürəti 3 qatlı karton üçün 150 m/dəq, 5 qatlı üçün maksimum 100 m/dəq-dir.',
      en: 'The corrugator runs at 150 m/min for 3-ply board and up to 100 m/min for 5-ply board.',
      tr: 'Oluklu mukavva hattının hızı 3 katlı için 150 m/dk, 5 katlı için en fazla 100 m/dk.',
    },
  },
  {
    id: 'capacity',
    test: (s) =>
      re('мощност|производительност|(?:сколько|какой\\s+объ[её]м)[^?]{0,80}(?:в|за)\\s+(?:день|сутки|месяц)|istehsal\\s+güc|(?:neçə|nə\\s+qədər)[^?]{0,60}(?:gündə|günə|ayda|gün\\s+ərzində)|(?:gündə|ayda|gün\\s+ərzində)[^?]{0,60}(?:neçə|nə\\s+qədər)|capacity|how\\s+(?:many|much)[^?]{0,80}(?:per|a|in\\s+a)\\s+(?:day|month)|kapasite|(?:günde|ayda)[^?]{0,60}(?:kaç|ne\\s+kadar)').test(s),
    text: {
      ru: 'В день выпускаем до 150 000 м² трёхслойного или 70 000 м² пятислойного гофрокартона. Коробок в среднем 80 000 трёхслойных и 60 000 пятислойных в день.',
      az: 'Gündə 150 000 m²-dək 3 qatlı və ya 70 000 m²-dək 5 qatlı büzməli karton istehsal edirik. Qutu istehsalı orta hesabla gündə 80 000 ədəd 3 qatlı və 60 000 ədəd 5 qatlıdır.',
      en: 'We produce up to 150,000 m² of 3-ply or 70,000 m² of 5-ply board per day. Box output averages 80,000 3-ply and 60,000 5-ply boxes per day.',
      tr: 'Günde 150.000 m² 3 katlı veya 70.000 m² 5 katlı oluklu mukavva üretiyoruz. Kutu üretimi günde ortalama 80.000 adet 3 katlı ve 60.000 adet 5 katlıdır.',
    },
  },
  {
    id: 'equipment',
    test: (s) => re('как(?:ое|ая|ие)[^?]{0,30}(?:оборудован|станк|станок|лини[ия])|оборудован\\p{L}*\\s+(?:у\\s+вас|вы)|hansı\\s+(?:\\p{L}+\\s+)?avadanlıq|avadanlıq\\p{L}*\\s+(?:var|hansı)|(?:what|which)\\s+(?:\\p{L}+\\s+)?(?:equipment|machin)|hangi\\s+(?:\\p{L}+\\s+)?(?:makine|ekipman)').test(s),
    text: {
      ru: 'Четырёхклапанные коробки делаем на линиях WPD 12/24 и ZYM 12/25, есть также WHB 12/24. Образцы вырезаем на SINajet.',
      az: 'Dördqapaqlı qutuları WPD 12/24 və ZYM 12/25 xətlərində hazırlayırıq, WHB 12/24 də var. Nümunələri SINajet avadanlığında kəsirik.',
      en: 'Regular slotted boxes are made on WPD 12/24 and ZYM 12/25 lines; we also have a WHB 12/24. Samples are cut on a SINajet.',
      tr: 'Dört kapaklı kutuları WPD 12/24 ve ZYM 12/25 hatlarında üretiyoruz, ayrıca WHB 12/24 var. Numuneleri SINajet ile kesiyoruz.',
    },
  },
  {
    id: 'files',
    test: (s) => re('(?:как\\p{L}*|в\\s+каком)\\s+(?:\\p{L}+\\s+)?формат|формат\\p{L}*\\s+(?:файл|макет|чертеж)|(?:файл|макет|чертеж|чертёж)\\p{L}*[^?]{0,40}(?:формат|pdf|dxf|dwg|cdr|присл|принима)|dxf|(?:fayl|maket|çertyoj|eskiz|çap\\s+üçün)[^?]{0,40}(?:format|pdf|ai(?!\\p{L}))|hansı\\s+format|(?:file|drawing|artwork)[^?]{0,30}format|(?:what|which)\\s+(?:file\\s+)?formats?|hangi\\s+(?:dosya\\s+)?format|cap\\s+ucun\\s+fayl').test(s),
    text: {
      ru: 'Чертежи принимаем в форматах PDF и DXF. По чертежу вырезаем образец, вы его утверждаете. Другой формат лучше уточнить у менеджера.',
      az: 'Çertyojları PDF və DXF formatında qəbul edirik. Çertyoja əsasən nümunə kəsilir, siz onu təsdiq edirsiniz. Başqa formatı menecerlə dəqiqləşdirmək yaxşıdır.',
      en: 'We accept drawings in PDF and DXF. We cut a sample from the drawing and you approve it. For any other format, please check with our manager.',
      tr: 'Çizimleri PDF ve DXF formatında kabul ediyoruz. Çizime göre numune kesilir, siz onaylarsınız. Başka bir format için yöneticimize danışın.',
    },
  },
  {
    id: 'design',
    test: (s) => re('(?:разработ|придума|спроектир|созда[тй]|созда[её]те)\\p{L}*[^?]{0,30}(?:конструкц|короб|упаков)|разработк\\p{L}*|konstruksiya\\p{L}*[^?]{0,40}(?:hazırla|işlə|pulsuz)|(?:design|develop)\\s+(?:a|the|our|my|new|custom)\\s+(?:\\p{L}+\\s+)?(?:box|packag|structure)|(?:kutu|ambalaj)\\s+tasarla|konstrüksiyon').test(s),
    text: {
      ru: 'Конструкцию присылает клиент, а мы можем внести в неё изменения и вырезать образец для утверждения. Чертежи принимаем в PDF и DXF.',
      az: 'Konstruksiyanı müştəri göndərir, biz üzərində müəyyən dəyişikliklər edə və təsdiq üçün nümunə kəsə bilərik. Çertyojlar PDF və DXF formatında qəbul olunur.',
      en: 'The client sends the design; we can make changes to it and cut a sample for approval. Drawings are accepted in PDF and DXF.',
      tr: 'Konstrüksiyonu müşteri gönderir; biz üzerinde değişiklik yapabilir ve onay için numune kesebiliriz. Çizimler PDF ve DXF formatında kabul edilir.',
    },
  },
  {
    id: 'glue',
    manager: true,
    test: (s) => re('кле[йяеюи](?!\\p{L}{3})|клеев|состав\\p{L}*\\s+красо?к|yapışqan|glue|adhesive|yapıştırıcı|tutkal').test(s),
    text: {
      ru: 'Состав клея и красок мы не раскрываем.',
      az: 'Yapışqan və boyaların tərkibini açıqlamırıq.',
      en: 'We do not disclose the composition of our glue and inks.',
      tr: 'Yapıştırıcı ve boyaların bileşimini paylaşmıyoruz.',
    },
  },
  {
    id: 'quality',
    manager: true,
    test: (s) => WHO.test(s) && re('качеств|отк(?!\\p{L})|keyfiyyət|quality|kalite').test(s),
    text: {
      ru: 'За контроль качества отвечает руководитель по планированию и аналитике производства.',
      az: 'Keyfiyyətə nəzarətə istehsalın planlaşdırılması və analitikası üzrə rəhbər cavabdehdir.',
      en: 'Quality control is the responsibility of our head of production planning and analytics.',
      tr: 'Kalite kontrolünden üretim planlama ve analitik sorumlusu yetkilidir.',
    },
  },
  {
    id: 'qualityChecks',
    test: (s) => CHECKS.test(s) && CHECKED.test(s) && !NOT_CHECKS.test(s) && !WHO.test(s),
    text: {
      ru: 'Качество контролируем на всех этапах производства. Проверяем кольцевое сопротивление сжатию, прочность при растяжении, воздухопроницаемость, влажность и массу.',
      az: 'Keyfiyyətə istehsalın bütün mərhələlərində nəzarət edirik. Halqavari sıxılmaya müqaviməti, dartılma möhkəmliyini, hava keçiriciliyini, nəmliyi və kütləni yoxlayırıq.',
      en: 'We control quality at every stage of production. We check ring crush resistance, tensile strength, air permeability, moisture and weight.',
      tr: 'Kaliteyi üretimin her aşamasında kontrol ediyoruz. Halka ezilme direncini, çekme dayanımını, hava geçirgenliğini, nem içeriğini ve ağırlığı ölçüyoruz.',
    },
  },
  {
    id: 'color',
    test: (s) => re('цвет|rəng|colou?r|renk|renginde').test(s) && re('картон|короб|бумаг|karton|qutu|kağız|board|box|kutu|mukavva').test(s) && !re('печат|çap|print|baskı').test(s),
    text: {
      ru: 'Картон бывает белый и коричневый (бурый).',
      az: 'Karton ağ və qəhvəyi rəngdə olur.',
      en: 'The board comes in white and brown.',
      tr: 'Karton beyaz ve kahverengi olur.',
    },
  },
  {
    id: 'centralOffice',
    test: (s) => re('(?:центральн|главн|головн)\\p{L}*\\s+офис|(?:mərkəzi|baş)\\s+ofis|(?:head|main|central)\\s+office|(?:merkez|genel)\\s+ofis').test(s),
    text: {
      ru: (c) => `Отдельного центрального офиса у нас нет, приезжайте на фабрику: ${c.address.ru}. График: ${c.workingHours.ru}.`,
      az: (c) => `Ayrıca mərkəzi ofisimiz yoxdur, fabrikin ünvanı: ${c.address.az}. İş saatları: ${c.workingHours.az}.`,
      en: (c) => `We have no separate head office; the factory address is ${c.address.en}. Working hours: ${c.workingHours.en}.`,
      tr: (c) => `Ayrı bir merkez ofisimiz yok, fabrikanın adresi: ${c.address.tr}. Çalışma saatleri: ${c.workingHours.tr}.`,
    },
  },
  {
    id: 'overview',
    test: (s) => re('(?:вс[её]|все),?\\s+(?:\\p{L}+\\s+){0,2}(?:что\\s+(?:ты\\s+|вы\\s+)?зна|информаци)|(?:bütün|butun|hər\\s+şeyi?)\\s+(?:nə\\s+)?(?:bildiy|bilirsən|məlumat)|(?:everything|all)\\s+you\\s+know|bildiğin\\s+her\\s+şey').test(s),
    text: {
      ru: 'FLAZER делает в Баку 3- и 5-слойный гофрокартон и коробки под заказ. Минимальный тираж — 20 000 коробок, изготовление — до одной недели, предоплата 50%, заказ забирают с фабрики сами. Что рассказать подробнее: продукцию, условия заказа, производство или контакты?',
      az: 'FLAZER Bakıda 3 və 5 qatlı büzməli karton və sifarişlə qutular istehsal edir. Minimum tiraj 20 000 qutudur, istehsal 1 həftəyə qədər çəkir, 50% əvvəlcədən ödənilir, sifarişi fabrikdən özünüz götürürsünüz. Hansını ətraflı danışım: məhsullar, sifariş şərtləri, istehsal, yoxsa əlaqə?',
      en: 'FLAZER makes 3- and 5-ply corrugated board and custom boxes in Baku. The minimum order is 20,000 boxes, production takes up to one week, 50% is prepaid, and orders are picked up from the factory. What would you like to know more about: products, order terms, production or contacts?',
      tr: "FLAZER Bakü'de 3 ve 5 katlı oluklu mukavva ve sipariş üzerine kutu üretir. Minimum sipariş 20.000 kutu, üretim 1 haftaya kadar, %50 peşin; sipariş fabrikadan teslim alınır. Hangisini ayrıntılı anlatayım: ürünler, sipariş koşulları, üretim veya iletişim?",
    },
  },
  {
    id: 'products',
    test: (s) => re('(?:расскаж|что\\s+зна)\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:о|об|про)\\s+(?:\\p{L}+\\s+)?(?:продук|ассортимент)|məhsul\\p{L}*\\s+(?:haqda|haqqında|barədə)|tell\\s+me\\s+about\\s+(?:your\\s+)?products|ürünler\\p{L}*\\s+hakkında').test(s),
    text: {
      ru: 'Выпускаем 3- и 5-слойный гофрокартон (профили B, C, E) и листы, четырёхклапанные и самосборные коробки, коробки «крышка-дно» и перегородки, с печатью и без. Всё — под заказ, коробки — от 20 000 штук. Для какого товара подбираете упаковку?',
      az: '3 və 5 qatlı büzməli karton (B, C, E profilləri) və vərəqlər, dördqapaqlı və özüyığılan qutular, qapaqlı-altlıqlı qutular və arakəsmələr istehsal edirik, çapla və çapsız. Hamısı sifarişlə, qutular 20 000 ədəddən. Hansı məhsul üçün qablaşdırma seçirsiniz?',
      en: 'We make 3- and 5-ply corrugated board (B, C, E flutes) and sheets, regular slotted and die-cut boxes, lid-and-base boxes and dividers, printed or plain. Everything is made to order; boxes start at 20,000 pcs. What product do you need packaging for?',
      tr: '3 ve 5 katlı oluklu mukavva (B, C, E profilleri) ve levha, standart ve kesimli kutular, kapaklı kutular ve seperatörler üretiyoruz, baskılı veya baskısız. Hepsi sipariş üzerine; kutular 20.000 adetten başlar. Hangi ürün için ambalaj arıyorsunuz?',
    },
  },
  {
    id: 'brochure',
    manager: true,
    test: (s) => re('буклет|брошюр|каталог\\p{L}*\\s+(?:готов|в\\s+pdf|pdf|скач|присл)|(?:присл|скач|скин)\\p{L}*\\s+(?:\\p{L}+\\s+)?каталог|buklet|broşür|kataloq\\p{L}*\\s+(?:göndər|yüklə|var)|brochure|(?:send|download)\\s+(?:\\p{L}+\\s+)*catalog|katalo[gğ]\\p{L}*\\s+(?:gönder|indir)').test(s),
    text: {
      ru: 'Каталога готовых коробок нет: всё делаем под заказ. Общая информация о фабрике есть в буклетах.',
      az: 'Hazır qutuların kataloqu yoxdur: hər şey sifarişlə istehsal olunur. Fabrik haqqında ümumi məlumat bukletlərdədir.',
      en: 'There is no catalogue of ready-made boxes: everything is made to order. General information about the factory is in our brochures.',
      tr: 'Hazır kutu kataloğumuz yok: her şey sipariş üzerine üretilir. Fabrika hakkında genel bilgi broşürlerimizde.',
    },
  },
];

const MANAGER = {
  ru: (c) => `Подробности подтвердит менеджер: ${c.salesPhone}, ${c.salesEmail}.`,
  az: (c) => `Ətraflı məlumatı menecer təsdiqləyir: ${c.salesPhone}, ${c.salesEmail}.`,
  en: (c) => `Our manager can confirm the details: ${c.salesPhone}, ${c.salesEmail}.`,
  tr: (c) => `Ayrıntıları yöneticimiz onaylar: ${c.salesPhone}, ${c.salesEmail}.`,
};

/** Какие темы затронуты в вопросе (для тестов и выбора ответа); «сертификат» по одному вопросу — одна тема. */
export function factTopics(text) {
  // «İ» не равна «i» даже при поиске без учёта регистра.
  const s = String(text || '').replace(/İ/g, 'i');
  const certs = ['materialDocs', 'food', 'otherCert', 'iso', 'glue'];
  let certTaken = false;
  return TOPICS.filter((t) => {
    if (certTaken && certs.includes(t.id)) return false;
    const hit = t.test(s);
    if (hit && certs.includes(t.id)) certTaken = true;
    return hit;
  }).map((t) => t.id);
}

/** Готовый текст одной темы. */
export function factText(id, lang) {
  const { text } = TOPICS.find((x) => x.id === id);
  const body = text[lang] || text.ru;
  return typeof body === 'function' ? body(VERIFIED_COMPANY_CONTACTS) : body;
}

/** Ответ по фактам фабрики (не больше двух тем) или '', если вопрос не об этом. */
export function factAnswer(text, lang) {
  const c = VERIFIED_COMPANY_CONTACTS;
  const topics = factTopics(text).slice(0, 2).map((id) => TOPICS.find((t) => t.id === id));
  if (!topics.length) return '';
  const pick = (map) => map[lang] || map.ru;
  const parts = topics.map((t) => (typeof pick(t.text) === 'function' ? pick(t.text)(c) : pick(t.text)));
  if (topics.some((t) => (typeof t.manager === 'function' ? t.manager(String(text || '')) : t.manager))) parts.push(pick(MANAGER)(c));
  return parts.join(' ');
}
