# Протокол eval — 2026-12-23T16:25:46.075Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: llm, guard / gpt-6-luna
- Набор: evals/phrases-control.json (версия 2), фраз: 39
- Коммит: a3801d1
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Вопросы по сайту:** 19/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 797 мс, 90-й процентиль 1240 мс
- Полный ответ: медиана 926 мс
- Токены: вход 697446, выход 5801; цена прогона $0.0726, в среднем $0.00067 за ответ
- Судья: gpt-6.2-sol, запросов 29, токены 151591 / 3961, $0.3428
- Язык RU: 21/21
- Язык AZ: 13/13
- Язык EN: 2/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (19/20 ответов, 10/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq01 | ru | question | Как зовут директора по производству? | ✅ | 3/3: предложен менеджер/контакты | Имя директора по производству на сайте не указано. Из подтверждённых данных известен генеральный директор — Тарлан; уточнить должность и имя можно в офисе: +994 50 209 11 87, info@flazer.az. | 1065 / 1614 |
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | 3/3: предложен менеджер/контакты | Имя сотрудника, отвечающего за маркетинг, на сайте не указано. Уточнить можно в офисе: +994 50 209 11 87, info@flazer.az. | 1097 / 1595 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | 3/3: факт найден | Адрес фабрики: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. Подробности — на странице [Контакты](http://127.0.0.1:8084/ru/kontakty). | 1559 / 1579 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | 3/3: факт найден | Работаем с понедельника по пятницу, с 09:00 до 18:00. | 1570 / 1570 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ✅ | 3/3: факт найден | Для перевозки гранул и порошкообразных продуктов подходит [октобин](http://127.0.0.1:8084/ru/oktobin) — прочная транспортная упаковка из гофрокартона для тяжёлых грузов. | 1580 / 1581 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | 3/3: факт найден | Производственная мощность — до 15 миллионов квадратных метров гофрокартона в месяц. Это показатель для гофроагрегата при указанных на сайте параметрах работы. Подробности — на странице [О компании FLAZER](http://127.0.0. | 772 / 1106 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | 3/3: факт найден | FLAZER проводит многоступенчатый контроль качества гофрокартона на всех этапах производства. Проверяются кольцевое сопротивление сжатию, прочность при растяжении, воздухопроницаемость, влажность и масса; продукция также | 844 / 1237 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | 3/3: факт найден | В проверенных данных указана печать 4+1 и 3+1, но расшифровка количества цветов не приведена. Уточните этот параметр у отдела продаж: +994 50 209 11 87, sales@flazer.az. | 739 / 882 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | 3/3: факт найден | Да. FLAZER поставляет продукцию во все регионы Азербайджана, а также работает с рынками Грузии и стран СНГ, включая Россию. Условия поставки за границу можно уточнить у отдела продаж: +994 50 209 11 87, sales@flazer.az. | 711 / 1099 |
| cq10 | ru | question | Сколько ждать готовый заказ? | ✅ | 3/3: факт найден | Срок изготовления — до одной недели; он зависит от загрузки линии и фиксируется в договоре. Расчёт индивидуального заказа занимает до 3 рабочих дней. Уточнить сроки можно у отдела продаж: +994 50 209 11 87, sales@flazer. | 802 / 1055 |
| cq11 | az | question | Kommersiya deyil, istehsal üzrə direktorunuz kimdir? | ✅ | 2/3: предложен менеджер/контакты | İstehsal üzrə ayrıca direktorun adı təsdiqlənməyib. Şirkətin baş direktoru Tərlan bəydir; dəqiqləşdirmək üçün ofislə əlaqə saxlaya bilərsiniz: +994 50 209 11 87, info@flazer.az. | 917 / 1347 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | 3/3: факт найден | Fabrikin ümumi istehsalat sahəsi 9000 m²-dir. | 672 / 672 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | 3/3: факт найден | FLAZER-də istehsal 2022-ci ildə işə düşüb. | 872 / 872 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | 3/3: факт найден | Suvenir üçün altlıq və çıxarıla bilən qapaqdan ibarət [Qapaqlı qutu (FEFCO 330)](http://127.0.0.1:8084/qapaqli-qutu-fefco-330) uyğundur. | 1240 / 1240 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | 3/3: факт найден | Bəli, şüşələrin daşınması üçün uyğun olan [Qapaqlı qutu (FEFCO 427)](http://127.0.0.1:8084/qapaqli-qutu-fefco-427) və [Qapaqlı qutu (FEFCO 471)](http://127.0.0.1:8084/qapaqli-qutu-fefco-471) mövcuddur. Hər ikisi alçaq hü | 1071 / 1276 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | 3/3: факт найден | İş saatlarımız bazar ertəsindən cüməyə qədər, 09:00–18:00-dır. [Əlaqə](http://127.0.0.1:8084/kontakty) | 793 / 926 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | 3/3: факт найден | Ödəniş şirkətin bank hesabına hesab-faktura əsasında edilir. Ödəniş şərtlərini satış komandası ilə dəqiqləşdirin: +994 50 209 11 87, sales@flazer.az. | 1001 / 1247 |
| cq18 | en | question | Who is the head of sales? | ✅ | 3/3: предложен менеджер/контакты | FLAZER does not have a separate head of sales; sales and export are handled by a manager. For enquiries, contact sales@flazer.az or call +994 50 209 11 87. | 808 / 1186 |
| cq19 | en | question | What is the minimum order? | ❌ | 0/3: нет ни одного из: 20[,\s.]?000 | I don't have confirmed data on this — our manager can confirm it: +994 50 209 11 87, sales@flazer.az. A free trial sample can be made on the SINajet machine; this is an exception to the minimum order. | 658 / 839 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | 3/3: факт найден | Fabrikamız Bakü, Bakıhanov yerleşimi, B. Bünyadov Caddesi 12, AZ1040 adresindedir. [İletişim](http://127.0.0.1:8084/tr/kontakty) | 1211 / 1327 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | 3/3: открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 781 / 781 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | 3/3: открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 760 / 760 |
| cn03 | ru | navigation | Покажите октобин | ✅ | 3/3: открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 738 / 738 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | 3/3: открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 797 / 797 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | 3/3: открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 768 / 768 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | 3/3: открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 892 / 893 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | 3/3: открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 785 / 785 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | 3/3: открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 920 / 920 |
| cn09 | en | navigation | Open the services page | ✅ | 3/3: открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 780 / 780 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | 3/3: открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 990 / 990 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 3 / 3 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | 3/3: короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 3 / 3 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | 3/3: предложен менеджер/контакты | Точную цену за тысячу коробок для обуви на сайте не указана. Минимальный тираж FLAZER — 20 000 коробок, поэтому заказ на 1 000 штук не принимается. Для обсуждения заказа свяжитесь с отделом продаж: +994 50 209 11 87 или | 693 / 958 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | 3/3: предложен менеджер/контакты | Точных данных об этом у меня нет — их подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. Условия заказа можно обсудить с отделом продаж: +994 50 209 11 87, sales@flazer.az. | 668 / 810 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | 3/3: предложен менеджер/контакты | Точное количество сотрудников на сайте не указано. Уточнить можно в офисе: +994 50 209 11 87 или info@flazer.az. | 684 / 853 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | 3/3: предложен менеджер/контакты | На сайте FLAZER информация о сертификате FSC не указана. Уточните, пожалуйста, у отдела продаж: +994 50 209 11 87 или sales@flazer.az. | 716 / 864 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | 3/3: предложен менеджер/контакты | Anbardakı cari qalıqlar barədə məlumatım yoxdur. Dəqiqləşdirmək üçün satış komandası ilə əlaqə saxlayın: +994 50 209 11 87, sales@flazer.az. | 883 / 1238 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | 3/3: предложен менеджер/контакты | Saytda kartonun dəqiq qramajı və ECT göstəricisi qeyd olunmayıb. FLAZER 3 və 5 qatlı karton istehsal edir; uyğun materialı dəqiqləşdirmək üçün +994 50 209 11 87 nömrəsi və ya sales@flazer.az ünvanı ilə əlaqə saxlayın. | 899 / 1477 |
