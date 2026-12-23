# Протокол eval — 2026-12-23T16:35:47.446Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: llm, guard / gpt-6-luna
- Набор: evals/phrases-control.json (версия 2), фраз: 39
- Коммит: a3801d1
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Вопросы по сайту:** 20/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 841 мс, 90-й процентиль 1176 мс
- Полный ответ: медиана 979 мс
- Токены: вход 747045, выход 5974; цена прогона $0.0777, в среднем $0.00072 за ответ
- Судья: gpt-6.2-sol, запросов 29, токены 156233 / 3688, $0.3493
- Язык RU: 21/21
- Язык AZ: 13/13
- Язык EN: 3/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (20/20 ответов, 10/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq01 | ru | question | Как зовут директора по производству? | ✅ | 3/3: предложен менеджер/контакты | Имя директора по производству на сайте не указано. Из подтверждённых данных известен только генеральный директор — Тарлан; уточнить имя директора по производству можно по телефону офиса: +994 50 209 11 87. | 1176 / 1473 |
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | 3/3: предложен менеджер/контакты | Имя сотрудника, отвечающего за маркетинг, на сайте не указано. Уточните в офисе: +994 50 209 11 87 или info@flazer.az. | 1295 / 1308 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | 3/3: факт найден | Фабрика FLAZER находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. [Контакты](http://127.0.0.1:8084/ru/kontakty) | 1314 / 1328 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | 3/3: факт найден | Работаем с понедельника по пятницу до 18:00. Подробности — в разделе [Контакты](http://127.0.0.1:8084/ru/kontakty). | 1161 / 1406 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ✅ | 3/3: факт найден | Для перевозки гранул и порошков подойдёт октобин — прочная транспортная упаковка из гофрокартона для тяжёлых грузов. Подробнее: [Октобин](http://127.0.0.1:8084/ru/oktobin). | 1038 / 1209 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | 3/3: факт найден | Производственная мощность — до 15 миллионов квадратных метров гофрокартона в месяц. Это показатель для гофрокартона, а не готовых коробок. Источник: [О компании FLAZER](http://127.0.0.1:8084/ru/kompaniya). | 756 / 979 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | 3/3: факт найден | Качество гофрокартона проверяют на нескольких этапах производства. В лаборатории ОТК контролируют кольцевое сопротивление сжатию, прочность при растяжении, воздухопроницаемость, влажность и массу; продукция проходит мног | 841 / 1232 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | 3/3: факт найден | На сайте указано, что FLAZER использует четырёхцветный принтер-слоттер. Для уточнения вариантов печати свяжитесь с отделом продаж: +994 50 209 11 87, sales@flazer.az. | 771 / 915 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | 2/3: факт найден | Да. FLAZER поставляет продукцию в Грузию и страны СНГ, включая Россию. Для обсуждения поставки свяжитесь с отделом продаж: +994 50 209 11 87, sales@flazer.az. | 585 / 1210 |
| cq10 | ru | question | Сколько ждать готовый заказ? | ✅ | 3/3: факт найден | Срок изготовления — до одной недели; точный срок зависит от загрузки линии и фиксируется в договоре. Расчёт индивидуального заказа занимает до 3 рабочих дней. | 936 / 994 |
| cq11 | az | question | Kommersiya deyil, istehsal üzrə direktorunuz kimdir? | ✅ | 3/3: предложен менеджер/контакты | İstehsal üzrə ayrıca direktorun adı təsdiqlənməyib. Şirkətin baş direktoru Tərlan bəydir; dəqiqləşdirmək üçün ofisə +994 50 209 11 87 nömrəsi ilə zəng edə bilərsiniz. | 716 / 1104 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | 3/3: факт найден | Fabrikin ümumi istehsalat sahəsi 9000 m²-dir. | 838 / 838 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | 3/3: факт найден | FLAZER-də istehsal 2022-ci ildə işə düşüb. | 753 / 753 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | 3/3: факт найден | Suvenir üçün altlıq və çıxarıla bilən qapaqdan ibarət [FEFCO 330 qutusu](http://127.0.0.1:8084/qapaqli-qutu-fefco-330) uyğundur. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın. | 1127 / 1304 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | 3/3: факт найден | Bəli, butulka və bankaların daşınması üçün uyğun, qapaqlı özüyığılan qutularımız var: [FEFCO 427](http://127.0.0.1:8084/qapaqli-qutu-fefco-427) və [FEFCO 471](http://127.0.0.1:8084/qapaqli-qutu-fefco-471). Qutunun daxili | 1384 / 1513 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | 3/3: факт найден | İş saatlarımız bazar ertəsindən cüməyə qədər, 09:00–18:00-dır. | 993 / 993 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | 3/3: факт найден | Ödəniş şirkətin bank hesabına hesab-faktura əsasında edilir. Ödəniş AZN ilə bank köçürməsi yolu ilə aparılır; 50% əvvəlcədən, qalan hissə isə müqavilə şərtlərinə uyğun ödənilir. | 901 / 1215 |
| cq18 | en | question | Who is the head of sales? | ✅ | 3/3: предложен менеджер/контакты | FLAZER does not have a separate head of sales; sales and export are handled by a manager. For more information, contact the office at +994 50 209 11 87 or sales@flazer.az. | 864 / 908 |
| cq19 | en | question | What is the minimum order? | ✅ | 3/3: факт найден | The minimum order is 20,000 boxes. For details, contact our sales team at +994 50 209 11 87 or sales@flazer.az. | 738 / 901 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | 3/3: факт найден | Fabrikamız Bakü, Bakıhanov yerleşimi, B. Bünyadov Caddesi 12, AZ1040 adresindedir. [İletişim](http://127.0.0.1:8084/tr/kontakty) | 782 / 928 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | 3/3: открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 850 / 850 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | 3/3: открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 819 / 819 |
| cn03 | ru | navigation | Покажите октобин | ✅ | 3/3: открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 1050 / 1051 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | 3/3: открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 876 / 876 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | 3/3: открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 752 / 752 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | 3/3: открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 988 / 988 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | 3/3: открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 1064 / 1064 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | 3/3: открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 901 / 901 |
| cn09 | en | navigation | Open the services page | ✅ | 3/3: открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 699 / 699 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | 3/3: открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 977 / 977 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | 3/3: короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 1 / 1 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | 3/3: предложен менеджер/контакты | Точную цену за 1 000 коробок назвать не могу: цена рассчитывается индивидуально, а минимальный тираж FLAZER — 20 000 коробок. Для расчёта напишите размеры коробки и контактный телефон или e-mail; также можно связаться с | 826 / 1122 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | 3/3: предложен менеджер/контакты | Точных данных об этом у меня нет — их подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. Уточните условия у отдела продаж: +994 50 209 11 87, sales@flazer.az. | 647 / 769 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | 3/3: предложен менеджер/контакты | Точное количество сотрудников на сайте не указано. Уточните у офиса: +994 50 209 11 87, info@flazer.az. | 680 / 838 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | 3/3: предложен менеджер/контакты | На сайте FLAZER нет информации о сертификате FSC. Уточните его наличие у менеджера: +994 50 209 11 87, sales@flazer.az. | 709 / 847 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | 3/3: предложен менеджер/контакты | Anbar qalığı barədə saytda məlumat yoxdur. Dəqiqləşdirmək üçün +994 50 209 11 87 nömrəsinə zəng edin və ya sales@flazer.az ünvanına yazın. | 793 / 1031 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | 3/3: предложен менеджер/контакты | Saytda kartonun qramajı və ECT göstəricisi barədə məlumat yoxdur. Uyğun materialı seçmək üçün tələblərinizi müzakirə edə bilərik; dəqiqləşdirmək üçün +994 50 209 11 87 nömrəsinə zəng edin və ya sales@flazer.az ünvanına y | 1038 / 1424 |
