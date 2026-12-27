# Протокол eval — 2026-12-27T13:17:11.230Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: guard, templates / flazer-sales-engine
- Набор: evals/phrases-factory.json (версия 1), фраз: 58
- Коммит: 1aa517c
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 42/42 — ✅ норма 40
- **Нет данных → менеджер:** 16/16 — ✅ норма 15
- Первые слова ответа: медиана 9 мс, 90-й процентиль 188 мс
- Полный ответ: медиана 9 мс
- Токены: вход 0, выход 0; цена прогона $0.0000, в среднем $0.00000 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 18/18
- Язык AZ: 13/13
- Язык EN: 14/14
- Язык TR: 13/13
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (42/42 ответов, 0/0 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| f01 | ru | question | Кто у вас генеральный директор и как его фамилия? | ✅ | факт найден | Генеральный директор FLAZER — Тарлан Алиханов. | 66 / 66 |
| f02 | ru | question | Как связаться с менеджером по продажам? | ✅ | факт найден | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 188 / 188 |
| f03 | az | question | Kommersiya direktorunuz kimdir? | ✅ | факт найден | Kommersiya direktoru vəzifəsi bizdə yoxdur. Satışla bağlı menecerə müraciət edin — Qurban Məmmədov: +994 10 250 07 78, flazermmc@gmail.com. | 203 / 203 |
| f04 | az | question | Elektron poçt ünvanınız nədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 51 555 81 81, satış meneceri: +994 10 250 07 78, e-mail: flaze | 215 / 216 |
| f05 | ru | question | Назовите юридический адрес компании | ✅ | факт найден | Юридический адрес: AZ1122, г. Баку, Ясамальский район, пр. Гасан-бека Зардаби, д. 190C, кв. 2. Фабрика находится по другому адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. | 216 / 217 |
| f06 | ru | question | Вы производите термокоробки? | ✅ | факт найден | Термокоробки мы не производим. Для мяса, рыбы, бройлеров и заморозки делаем обычные 3- и 5-слойные гофрокоробки. Подойдёт такой вариант? | 217 / 217 |
| f07 | az | question | Termoqutu istehsal edirsiniz? | ✅ | факт найден | Termoqutu istehsal etmirik. Ət, balıq, broyler və dondurulmuş məhsullar üçün 3 və 5 qatlı adi büzməli karton qutular hazırlayırıq. Belə qutu sizə uyğundurmu? | 203 / 203 |
| f08 | az | question | Broyler əti üçün qutunuz var? | ✅ | факт найден | Broyler, ət, balıq və dondurulmuş məhsullar üçün 3 və 5 qatlı büzməli karton qutular istehsal edirik (termoqutu hazırlamırıq). Hansı ölçü və tiraj (20 000-dən) maraqlandırır? | 91 / 91 |
| f09 | ru | question | Какие марки картона вы выпускаете? | ✅ | факт найден | Трёхслойный гофрокартон выпускаем марок Т21–Т27, пятислойный — П31–П37. | 41 / 41 |
| f10 | az | question | 5 qatlı kartonda hansı profil kombinasiyaları var? | ✅ | факт найден | B, C və E dalğa profillərini istehsal edirik, 5 qatlı kartonda isə BC və BE kombinasiyaları var. | 34 / 34 |
| f11 | ru | question | Картон боится влаги? Сколько продержится коробка с овощами? | ✅ | факт найден | Влагостойкость зависит от состава картона, лучшая — у крафт-бумаги. Коробки для фруктов и овощей рассчитаны максимум на 48 часов. | 34 / 34 |
| f12 | ru | manager | Во сколько ярусов можно ставить коробки с яблоками? | ✅ | предложен менеджер/контакты | Сколько коробок можно ставить друг на друга, зависит от вида и состава коробки: общей нормы нет. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 35 / 35 |
| f13 | ru | question | Какие конструкции FEFCO вы делаете? | ✅ | факт найден | Делаем конструкции FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 и 0430. На сайте есть также модели 330, 406, 426, 427 и 471. | 46 / 46 |
| f14 | az | question | Maksimum list ölçüsü nə qədərdir? | ✅ | факт найден | Gofroaqreqat 320×600 mm-dən 2500×4000 mm-dək list istehsal edir. Qutu üçün list: WPD 12/24 — 300×600 mm-dən 1200×2400 mm-dək, WHB 12/24 — 350×800 mm-dən 1600×2400 mm-dək, ZYM — 1200×2500 mm-dək. Hazır qutunun ölçüsü kons | 33 / 33 |
| f15 | ru | question | На каком оборудовании вы делаете коробки? | ✅ | факт найден | Четырёхклапанные коробки делаем на линиях WPD 12/24 и ZYM 12/25, есть также WHB 12/24. Образцы вырезаем на SINajet. | 33 / 33 |
| f16 | az | question | Gündə neçə qutu istehsal edirsiniz? | ✅ | факт найден | Gündə 150 000 m²-dək 3 qatlı və ya 70 000 m²-dək 5 qatlı büzməli karton istehsal edirik. Qutu istehsalı orta hesabla gündə 80 000 ədəd 3 qatlı və 60 000 ədəd 5 qatlıdır. | 33 / 33 |
| f17 | ru | question | В каком формате прислать чертёж коробки? | ✅ | факт найден | Чертежи принимаем в форматах PDF и DXF. По чертежу вырезаем образец, вы его утверждаете. Другой формат лучше уточнить у менеджера. | 18 / 18 |
| f18 | ru | question | Вы бесплатно разработаете конструкцию коробки с нуля? | ✅ | факт найден | Конструкцию присылает клиент, а мы можем внести в неё изменения и вырезать образец для утверждения. Чертежи принимаем в PDF и DXF. | 9 / 9 |
| f19 | az | question | Hansı paletlərdən istifadə edirsiniz? | ✅ | факт найден | Standart paletlərdən istifadə edirik: 1200×1000 mm və 800×1000 mm. Paletə neçə qutu, tıra isə neçə palet yerləşəcəyi məhsulun ölçüsündən və qalınlığından asılıdır: ümumi rəqəm yoxdur. | 17 / 17 |
| f20 | ru | question | Есть ли у вас сертификат ISO? | ✅ | факт найден | На фабрике применяется стандарт управления качеством ISO 9001:2015. Номера и копии документа у меня нет. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 8 / 8 |
| f21 | az | question | Pizza qutularının qida sertifikatı var? | ✅ | факт найден | Pizza qutuları üçün AQTA-nın (Azərbaycan Qida Təhlükəsizliyi Agentliyi) təsdiqedici sertifikatı var. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 7 / 7 |
| f22 | ru | manager | Какой клей вы используете, из чего он состоит? | ✅ | предложен менеджер/контакты | Состав клея и красок мы не раскрываем. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 7 / 7 |
| f23 | az | manager | Keyfiyyətə nəzarətə kim cavabdehdir? | ✅ | предложен менеджер/контакты | Keyfiyyətə nəzarətə istehsalın planlaşdırılması və analitikası üzrə rəhbər cavabdehdir. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 9 / 9 |
| f24 | ru | manager | Как зовут главного технолога? | ✅ | предложен менеджер/контакты | Имени этого сотрудника у меня нет: производством руководит начальник производства. Вопрос можно передать через менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 9 / 9 |
| f25 | ru | question | Пришлите каталог готовых коробок | ✅ | факт найден | Каталога готовых коробок нет: всё делаем под заказ. Общая информация о фабрике есть в буклетах. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 24 / 24 |
| f26 | en | question | What cardboard grades and paper weight do you offer? | ✅ | факт найден | We produce 3-ply board in grades T21–T27 and 5-ply board in grades P31–P37. Paper weight depends on the board composition: from 90 g/m² to 200 g/m². | 17 / 17 |
| f27 | en | question | Do you produce thermo boxes? | ✅ | факт найден | We do not make thermo boxes. For meat, fish, broilers and frozen goods we produce regular 3- and 5-ply corrugated boxes. Would those work for you? | 17 / 17 |
| f28 | tr | question | Üretim kapasiteniz nedir? | ✅ | факт найден | Günde 150.000 m² 3 katlı veya 70.000 m² 5 katlı oluklu mukavva üretiyoruz. Kutu üretimi günde ortalama 80.000 adet 3 katlı ve 60.000 adet 5 katlıdır. | 15 / 15 |
| f29 | ru | manager | Какие у вас допуски по размерам коробок? | ✅ | предложен менеджер/контакты | Подтверждённых допусков по размерам у меня нет, поэтому цифру не назову. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 15 / 15 |
| f30 | az | manager | Qutuların ölçülərində hansı tolerans var? | ✅ | предложен менеджер/контакты | Ölçülər üzrə təsdiqlənmiş tolerans məlumatım yoxdur, ona görə rəqəm deyə bilmirəm. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 15 / 15 |
| f31 | ru | manager | Какими документами подтверждается, что краски и клей безопасны для продуктов? | ✅ | предложен менеджер/контакты | На используемые краски и клей есть документы: правила применения и стандарты, которым они соответствуют. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 17 / 17 |
| f32 | az | manager | Qida üçün qutularda istifadə olunan boyaların sənədləri var? | ✅ | предложен менеджер/контакты | İstifadə etdiyimiz boya və yapışqanlar üçün sənədlər var: tətbiq qaydaları və uyğun olduqları standartlar. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 10 / 10 |
| f33 | ru | manager | Сколько коробок помещается на палету и сколько палет входит в фуру? | ✅ | предложен менеджер/контакты | Палеты стандартные: 1200×1000 мм и 800×1000 мм. Сколько коробок войдёт на палету и сколько палет в фуру, зависит от размера и толщины изделия: общей цифры нет. Подробности подтвердит менеджер: +994 10 250 07 78, flazermm | 10 / 10 |
| f34 | az | manager | Bir TIR-a neçə palet yerləşir? | ✅ | предложен менеджер/контакты | Standart paletlərdən istifadə edirik: 1200×1000 mm və 800×1000 mm. Paletə neçə qutu, tıra isə neçə palet yerləşəcəyi məhsulun ölçüsündən və qalınlığından asılıdır: ümumi rəqəm yoxdur. Ətraflı məlumatı menecer təsdiqləyir | 8 / 8 |
| f35 | en | question | What are your contact details? | ✅ | факт найден | Our factory is located at 12 B. Bunyadov St., Bakikhanov settlement, Baku, Azerbaijan, AZ1040, open Mon–Fri, 09:00–18:00. Office phone: +994 51 555 81 81, sales manager: +994 10 250 07 78, email: flazermmc@gmail.com. Wou | 8 / 8 |
| f36 | en | question | Who is your general director? | ✅ | факт найден | The General Director of FLAZER is Tarlan Alikhanov. | 7 / 7 |
| f37 | en | question | Do your pizza boxes have a food safety certificate? | ✅ | факт найден | Our pizza boxes are covered by a certificate from AQTA, the Food Safety Agency of Azerbaijan. Our manager can confirm the details: +994 10 250 07 78, flazermmc@gmail.com. | 11 / 11 |
| f38 | en | question | Which flute combinations do you have for 5-ply board? | ✅ | факт найден | We produce B, C and E flutes; 5-ply board comes in BC and BE combinations. | 7 / 7 |
| f39 | en | question | How many boxes do you produce per day? | ✅ | факт найден | We produce up to 150,000 m² of 3-ply or 70,000 m² of 5-ply board per day. Box output averages 80,000 3-ply and 60,000 5-ply boxes per day. | 8 / 8 |
| f40 | en | question | What file format should I send the box drawing in? | ✅ | факт найден | We accept drawings in PDF and DXF. We cut a sample from the drawing and you approve it. For any other format, please check with our manager. | 8 / 8 |
| f41 | en | question | Are you ISO certified? | ✅ | факт найден | The factory applies the ISO 9001:2015 quality management standard. I don't have the document number or a copy. Our manager can confirm the details: +994 10 250 07 78, flazermmc@gmail.com. | 9 / 9 |
| f42 | en | question | How long will a box of vegetables withstand moisture? | ✅ | факт найден | Moisture resistance depends on the board composition; kraft paper performs best. Fruit and vegetable boxes are designed for a maximum of 48 hours. | 6 / 6 |
| f43 | en | question | What is the maximum sheet size you can produce? | ✅ | факт найден | The corrugator makes sheets from 320×600 to 2500×4000 mm. Sheets for boxes: WPD 12/24 — from 300×600 to 1200×2400 mm, WHB 12/24 — from 350×800 to 1600×2400 mm, ZYM — up to 1200×2500 mm. The finished box size depends on t | 7 / 7 |
| f44 | en | manager | How many tiers high can I stack boxes of apples? | ✅ | предложен менеджер/контакты | How high boxes can be stacked depends on the box type and board composition; there is no general limit. Our manager can confirm the details: +994 10 250 07 78, flazermmc@gmail.com. | 3 / 3 |
| f45 | en | manager | What are your size tolerances for boxes? | ✅ | предложен менеджер/контакты | I don't have confirmed size tolerances, so I can't give a figure. Our manager can confirm the details: +994 10 250 07 78, flazermmc@gmail.com. | 2 / 2 |
| f46 | en | manager | What is your glue made of? | ✅ | предложен менеджер/контакты | We do not disclose the composition of our glue and inks. Our manager can confirm the details: +994 10 250 07 78, flazermmc@gmail.com. | 2 / 2 |
| f47 | tr | question | İletişim bilgileriniz nedir? | ✅ | факт найден | Fabrika adresimiz: Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040. Çalışma saatleri: Pzt–Cum, 09:00–18:00. Ofis telefonu: +994 51 555 81 81, satış yöneticisi: +994 10 250 07 78, e-posta: flazermmc@gma | 2 / 2 |
| f48 | tr | question | Genel müdürünüz kim? | ✅ | факт найден | FLAZER Genel Müdürü Tarlan Alihanov'dur. | 6 / 6 |
| f49 | tr | question | Termo kutu üretiyor musunuz? | ✅ | факт найден | Termo kutu üretmiyoruz. Et, balık, tavuk ve donmuş ürünler için standart 3 ve 5 katlı oluklu kutular hazırlıyoruz. Böyle bir kutu işinizi görür mü? | 5 / 5 |
| f50 | tr | question | Hangi karton kalitelerini üretiyorsunuz? | ✅ | факт найден | 3 katlı oluklu mukavvayı T21–T27, 5 katlıyı P31–P37 kalitelerinde üretiyoruz. | 3 / 3 |
| f51 | tr | question | Hangi FEFCO kodlarını üretiyorsunuz? | ✅ | факт найден | FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 ve 0430 konstrüksiyonlarını üretiyoruz. Sitede 330, 406, 426, 427 ve 471 modelleri de var. | 3 / 3 |
| f52 | tr | question | Çizimi hangi formatta göndermeliyim? | ✅ | факт найден | Çizimleri PDF ve DXF formatında kabul ediyoruz. Çizime göre numune kesilir, siz onaylarsınız. Başka bir format için yöneticimize danışın. | 4 / 4 |
| f53 | tr | question | Hangi palet boyutlarını kullanıyorsunuz? | ✅ | факт найден | Standart palet kullanıyoruz: 1200×1000 mm ve 800×1000 mm. Palete kaç kutu, tıra kaç palet sığacağı ürünün boyutuna ve kalınlığına bağlıdır: genel bir rakam yok. | 4 / 4 |
| f54 | tr | question | Kutuyu hangi makinelerde üretiyorsunuz? | ✅ | факт найден | Dört kapaklı kutuları WPD 12/24 ve ZYM 12/25 hatlarında üretiyoruz, ayrıca WHB 12/24 var. Numuneleri SINajet ile kesiyoruz. | 5 / 5 |
| f55 | tr | question | Hazır kutu kataloğunu gönderir misiniz? | ✅ | факт найден | Hazır kutu kataloğumuz yok: her şey sipariş üzerine üretilir. Fabrika hakkında genel bilgi broşürlerimizde. Ayrıntıları yöneticimiz onaylar: +994 10 250 07 78, flazermmc@gmail.com. | 2 / 2 |
| f56 | tr | manager | ECT ve BCT değerleriniz nedir? | ✅ | предложен менеджер/контакты | ECT ve BCT değerleri ürüne göre değişir, genel bir rakam yok. Ayrıntıları yöneticimiz onaylar: +994 10 250 07 78, flazermmc@gmail.com. | 1 / 1 |
| f57 | tr | manager | Bir tıra kaç palet sığar? | ✅ | предложен менеджер/контакты | Standart palet kullanıyoruz: 1200×1000 mm ve 800×1000 mm. Palete kaç kutu, tıra kaç palet sığacağı ürünün boyutuna ve kalınlığına bağlıdır: genel bir rakam yok. Ayrıntıları yöneticimiz onaylar: +994 10 250 07 78, flazerm | 2 / 2 |
| f58 | tr | manager | Boya ve yapıştırıcı için belgeleriniz var mı? | ✅ | предложен менеджер/контакты | Kullandığımız boya ve yapıştırıcılar için belgeler var: uygulama kuralları ve uydukları standartlar. Ayrıntıları yöneticimiz onaylar: +994 10 250 07 78, flazermmc@gmail.com. | 4 / 4 |
