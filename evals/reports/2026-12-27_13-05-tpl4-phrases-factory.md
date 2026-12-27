# Протокол eval — 2026-12-27T13:05:25.600Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: guard, templates / flazer-sales-engine
- Набор: evals/phrases-factory.json (версия 1), фраз: 34
- Коммит: 96e8bcd
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 24/24 — ✅ норма 23
- **Нет данных → менеджер:** 10/10 — ✅ норма 9
- Первые слова ответа: медиана 28 мс, 90-й процентиль 200 мс
- Полный ответ: медиана 28 мс
- Токены: вход 0, выход 0; цена прогона $0.0000, в среднем $0.00000 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 18/18
- Язык AZ: 13/13
- Язык EN: 2/2
- Язык TR: 1/1
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (24/24 ответов, 0/0 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| f01 | ru | question | Кто у вас генеральный директор и как его фамилия? | ✅ | факт найден | Генеральный директор FLAZER — Тарлан Алиханов. | 66 / 66 |
| f02 | ru | question | Как связаться с менеджером по продажам? | ✅ | факт найден | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 185 / 185 |
| f03 | az | question | Kommersiya direktorunuz kimdir? | ✅ | факт найден | Kommersiya direktoru vəzifəsi bizdə yoxdur. Satışla bağlı menecerə müraciət edin — Qurban Məmmədov: +994 10 250 07 78, flazermmc@gmail.com. | 200 / 200 |
| f04 | az | question | Elektron poçt ünvanınız nədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 51 555 81 81, satış meneceri: +994 10 250 07 78, e-mail: flaze | 213 / 213 |
| f05 | ru | question | Назовите юридический адрес компании | ✅ | факт найден | Юридический адрес: AZ1122, г. Баку, Ясамальский район, пр. Гасан-бека Зардаби, д. 190C, кв. 2. Фабрика находится по другому адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. | 214 / 214 |
| f06 | ru | question | Вы производите термокоробки? | ✅ | факт найден | Термокоробки мы не производим. Для мяса, рыбы, бройлеров и заморозки делаем обычные 3- и 5-слойные гофрокоробки. Подойдёт такой вариант? | 214 / 214 |
| f07 | az | question | Termoqutu istehsal edirsiniz? | ✅ | факт найден | Termoqutu istehsal etmirik. Ət, balıq, broyler və dondurulmuş məhsullar üçün 3 və 5 qatlı adi büzməli karton qutular hazırlayırıq. Belə qutu sizə uyğundurmu? | 200 / 200 |
| f08 | az | question | Broyler əti üçün qutunuz var? | ✅ | факт найден | Broyler, ət, balıq və dondurulmuş məhsullar üçün 3 və 5 qatlı büzməli karton qutular istehsal edirik (termoqutu hazırlamırıq). Hansı ölçü və tiraj (20 000-dən) maraqlandırır? | 89 / 89 |
| f09 | ru | question | Какие марки картона вы выпускаете? | ✅ | факт найден | Трёхслойный гофрокартон выпускаем марок Т21–Т27, пятислойный — П31–П37. | 40 / 40 |
| f10 | az | question | 5 qatlı kartonda hansı profil kombinasiyaları var? | ✅ | факт найден | B, C və E dalğa profillərini istehsal edirik, 5 qatlı kartonda isə BC və BE kombinasiyaları var. | 34 / 34 |
| f11 | ru | question | Картон боится влаги? Сколько продержится коробка с овощами? | ✅ | факт найден | Влагостойкость зависит от состава картона, лучшая — у крафт-бумаги. Коробки для фруктов и овощей рассчитаны максимум на 48 часов. | 34 / 34 |
| f12 | ru | manager | Во сколько ярусов можно ставить коробки с яблоками? | ✅ | предложен менеджер/контакты | Сколько коробок можно ставить друг на друга, зависит от вида и состава коробки: общей нормы нет. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 34 / 34 |
| f13 | ru | question | Какие конструкции FEFCO вы делаете? | ✅ | факт найден | Делаем конструкции FEFCO 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 и 0430. На сайте есть также модели 330, 406, 426, 427 и 471. | 45 / 45 |
| f14 | az | question | Maksimum list ölçüsü nə qədərdir? | ✅ | факт найден | Gofroaqreqat 320×600 mm-dən 2500×4000 mm-dək list istehsal edir. Qutu üçün list: WPD 12/24 — 300×600 mm-dən 1200×2400 mm-dək, WHB 12/24 — 350×800 mm-dən 1600×2400 mm-dək, ZYM — 1200×2500 mm-dək. Hazır qutunun ölçüsü kons | 32 / 32 |
| f15 | ru | question | На каком оборудовании вы делаете коробки? | ✅ | факт найден | Четырёхклапанные коробки делаем на линиях WPD 12/24 и ZYM 12/25, есть также WHB 12/24. Образцы вырезаем на SINajet. | 32 / 32 |
| f16 | az | question | Gündə neçə qutu istehsal edirsiniz? | ✅ | факт найден | Gündə 150 000 m²-dək 3 qatlı və ya 70 000 m²-dək 5 qatlı büzməli karton istehsal edirik. Qutu istehsalı orta hesabla gündə 80 000 ədəd 3 qatlı və 60 000 ədəd 5 qatlıdır. | 33 / 33 |
| f17 | ru | question | В каком формате прислать чертёж коробки? | ✅ | факт найден | Чертежи принимаем в форматах PDF и DXF. По чертежу вырезаем образец, вы его утверждаете. Другой формат лучше уточнить у менеджера. | 17 / 17 |
| f18 | ru | question | Вы бесплатно разработаете конструкцию коробки с нуля? | ✅ | факт найден | Конструкцию присылает клиент, а мы можем внести в неё изменения и вырезать образец для утверждения. Чертежи принимаем в PDF и DXF. | 9 / 9 |
| f19 | az | question | Hansı paletlərdən istifadə edirsiniz? | ✅ | факт найден | Standart paletlərdən istifadə edirik: 1200×1000 mm və 800×1000 mm. Paletə və tıra neçə qutu yerləşəcəyi məhsulun ölçüsündən və qalınlığından asılıdır. | 27 / 27 |
| f20 | ru | question | Есть ли у вас сертификат ISO? | ✅ | факт найден | На фабрике применяется стандарт управления качеством ISO 9001:2015. Номера и копии документа у меня нет. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 13 / 13 |
| f21 | az | question | Pizza qutularının qida sertifikatı var? | ✅ | факт найден | Pizza qutuları üçün AQTA-nın (Azərbaycan Qida Təhlükəsizliyi Agentliyi) təsdiqedici sertifikatı var. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 13 / 13 |
| f22 | ru | manager | Какой клей вы используете, из чего он состоит? | ✅ | предложен менеджер/контакты | Состав клея и красок мы не раскрываем. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 12 / 12 |
| f23 | az | manager | Keyfiyyətə nəzarətə kim cavabdehdir? | ✅ | предложен менеджер/контакты | Keyfiyyətə nəzarətə istehsalın planlaşdırılması və analitikası üzrə rəhbər cavabdehdir. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 19 / 19 |
| f24 | ru | manager | Как зовут главного технолога? | ✅ | предложен менеджер/контакты | Имени этого сотрудника у меня нет: производством руководит начальник производства. Вопрос можно передать через менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 20 / 20 |
| f25 | ru | question | Пришлите каталог готовых коробок | ✅ | факт найден | Каталога готовых коробок нет: всё делаем под заказ. Общая информация о фабрике есть в буклетах. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 28 / 28 |
| f26 | en | question | What cardboard grades and paper weight do you offer? | ✅ | факт найден | We produce 3-ply board in grades T21–T27 and 5-ply board in grades P31–P37. Paper weight depends on the board composition: from 90 g/m² to 200 g/m². | 21 / 21 |
| f27 | en | question | Do you produce thermo boxes? | ✅ | факт найден | We do not make thermo boxes. For meat, fish, broilers and frozen goods we produce regular 3- and 5-ply corrugated boxes. Would those work for you? | 21 / 21 |
| f28 | tr | question | Üretim kapasiteniz nedir? | ✅ | факт найден | Günde 150.000 m² 3 katlı veya 70.000 m² 5 katlı oluklu mukavva üretiyoruz. Kutu üretimi günde ortalama 80.000 adet 3 katlı ve 60.000 adet 5 katlıdır. | 15 / 15 |
| f29 | ru | manager | Какие у вас допуски по размерам коробок? | ✅ | предложен менеджер/контакты | Подтверждённых допусков по размерам у меня нет, поэтому цифру не назову. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 14 / 14 |
| f30 | az | manager | Qutuların ölçülərində hansı tolerans var? | ✅ | предложен менеджер/контакты | Ölçülər üzrə təsdiqlənmiş tolerans məlumatım yoxdur, ona görə rəqəm deyə bilmirəm. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 14 / 14 |
| f31 | ru | manager | Какими документами подтверждается, что краски и клей безопасны для продуктов? | ✅ | предложен менеджер/контакты | На используемые краски и клей есть документы: правила применения и стандарты, которым они соответствуют. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 18 / 18 |
| f32 | az | manager | Qida üçün qutularda istifadə olunan boyaların sənədləri var? | ✅ | предложен менеджер/контакты | İstifadə etdiyimiz boya və yapışqanlar üçün sənədlər var: tətbiq qaydaları və uyğun olduqları standartlar. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gmail.com. | 9 / 9 |
| f33 | ru | manager | Сколько коробок помещается на палету и сколько палет входит в фуру? | ✅ | предложен менеджер/контакты | Палеты стандартные: 1200×1000 мм и 800×1000 мм. Сколько коробок войдёт на палету и в фуру, зависит от размера и толщины изделия. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 9 / 9 |
| f34 | az | manager | Bir TIR-a neçə palet yerləşir? | ✅ | предложен менеджер/контакты | Standart paletlərdən istifadə edirik: 1200×1000 mm və 800×1000 mm. Paletə və tıra neçə qutu yerləşəcəyi məhsulun ölçüsündən və qalınlığından asılıdır. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gm | 8 / 8 |
