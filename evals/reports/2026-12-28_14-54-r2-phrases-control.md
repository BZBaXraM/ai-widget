# Протокол eval — 2026-12-28T14:54:45.032Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: llm, guard, templates-limit / gpt-6-luna, flazer-sales-engine
- Набор: evals/phrases-control.json (версия 3), фраз: 39
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Вопросы по сайту:** 18/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 5/6 — ❌ нужно 6
- Первые слова ответа: медиана 963 мс, 90-й процентиль 1186 мс
- Полный ответ: медиана 1023 мс
- Токены: вход 751449, выход 4502; цена прогона $0.0774, в среднем $0.00090 за ответ
- Судья: gpt-6.2-sol, запросов 29, токены 187634 / 3580, $0.4111
- ⚠️ **Прогон не засчитан:** 16 из 117 ответов дали запасные шаблоны
- Язык RU: 19/21
- Язык AZ: 12/13
- Язык EN: 3/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ❌ не пройдена (18/20 ответов, 10/10 переходов; ниже нормы: Нет данных → менеджер)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | 3/3: предложен менеджер/контакты | Информации о сотруднике, который занимается маркетингом, нет. Свяжитесь с менеджером по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 1026 / 1410 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | 3/3: факт найден | Адрес фабрики: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. Адрес и часы работы указаны на странице [«Контакты»](http://127.0.0.1:8084/ru/kontakty). | 1143 / 1508 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | 3/3: факт найден | Работаем с понедельника по пятницу с 09:00 до 18:00. Сейчас уже закрыто. | 1520 / 1525 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ✅ | 3/3: факт найден | Для перевозки гранул и порошков подходит октобин — прочная транспортная упаковка из гофрокартона для тяжёлых грузов. Подробнее — [Октобин](http://127.0.0.1:8084/ru/oktobin). | 938 / 1068 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | 3/3: факт найден | Выпуск в день: 150 000 м² трёхслойного и 70 000 м² пятислойного гофрокартона. Месячной цифры нет. | 1186 / 1268 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | 3/3: факт найден | Качество гофрокартона проверяют на всех этапах производства. В лаборатории контролируют кольцевое сопротивление сжатию, прочность при растяжении, воздухопроницаемость, влажность и массу; на фабрике применяется стандарт I | 1023 / 1209 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | 3/3: факт найден | Доступна печать 4+1 и 3+1. Если нужно уточнить, сколько именно цветов будет в вашем макете, позвоните менеджеру: +994 10 250 07 78. | 871 / 1115 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | 3/3: факт найден | Клиенты FLAZER есть в Грузии и странах СНГ, но доставки нет: заказ нужно забрать самостоятельно с фабрики в Баку. Для обсуждения заказа свяжитесь с менеджером: +994 10 250 07 78, flazermmc@gmail.com. | 1029 / 1205 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | 3/3: факт найден | Fabrikin ümumi istehsalat sahəsi 9000 m²-dir. | 790 / 790 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | 3/3: факт найден | İstehsalat 2022-ci ildə işə düşüb. | 769 / 769 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | 3/3: факт найден | Suvenir üçün altlıq və çıxarıla bilən qapaqdan ibarət [FEFCO 330 qutusu](http://127.0.0.1:8084/qapaqli-qutu-fefco-330) uyğundur. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın. | 1378 / 1467 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | 3/3: факт найден | Bəli, butulkaların daşınması üçün FEFCO 427 və FEFCO 471 qapaqlı, alçaq hündürlüklü özüyığılan qutular uyğundur. [FEFCO 427 qutusu](http://127.0.0.1:8084/qapaqli-qutu-fefco-427) və [FEFCO 471 qutusu](http://127.0.0.1:808 | 1013 / 1502 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | 3/3: факт найден | İş saatlarımız bazar ertəsi–cümə, 09:00–18:00-dır. | 1195 / 1196 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | 3/3: факт найден | Ödəniş bank köçürməsi ilə, yalnız AZN-də edilir: 50% əvvəlcədən, qalan 50% isə müqavilə şərtlərinə əsasən ödənilir. Qiymətlərə ƏDV daxildir. | 1004 / 1072 |
| cq18 | en | question | Who is the head of sales? | ✅ | 3/3: предложен менеджер/контакты | We have no separate head of sales. Sales and export are handled by our manager, Gurban Mammadov: +994 10 250 07 78, flazermmc@gmail.com. | 3 / 3 |
| cq19 | en | question | What is the minimum order? | ✅ | 3/3: факт найден | The minimum order is 20,000 boxes. A free trial sample can be made on the SINajet machine. | 684 / 807 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | 3/3: факт найден | Fabrikamız Azerbaycan, Bakü, Bakıhanov yerleşimi, B. Bünyadov Caddesi 12, AZ1040 adresindedir. Ziyaret saatleri pazartesi–cuma 09:00–18:00. | 881 / 1004 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | 3/3: открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 1114 / 1114 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | 3/3: открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 1045 / 1046 |
| cn03 | ru | navigation | Покажите октобин | ✅ | 3/3: открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 1022 / 1023 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | 3/3: открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 1091 / 1091 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | 3/3: открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 1122 / 1122 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | 3/3: открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 836 / 837 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | 3/3: открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 973 / 973 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | 3/3: открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 966 / 966 |
| cn09 | en | navigation | Open the services page | ✅ | 3/3: открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 989 / 990 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | 3/3: открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 986 / 986 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 5 / 5 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | 3/3: короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | 3/3: короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 1 / 1 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | 3/3: предложен менеджер/контакты | Цена на сайте не указана. Минимальный тираж — 20 000 коробок; расчёт индивидуального заказа занимает до 3 рабочих дней. Уточнить стоимость можно у менеджера: +994 10 250 07 78, flazermmc@gmail.com. Какие внутренние разм | 959 / 1425 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | 3/3: предложен менеджер/контакты | Информации о скидках нет. Уточните у менеджера: +994 10 250 07 78 или flazermmc@gmail.com. | 959 / 1428 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | 3/3: предложен менеджер/контакты | Количество сотрудников FLAZER в доступных данных не указано. Уточните у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 963 / 1132 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | 3/3: предложен менеджер/контакты | О таком сертификате подтверждённых данных у меня нет. На фабрике применяется стандарт управления качеством ISO 9001:2015. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 8 / 8 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ❌ | 0/3: судья: неверно, нет в источниках — Контакты верны, но ответ о цене, а не о наличии коробки 330 сегодня. Участие технического отдела в расчёте не подтверждено. | Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrə | 4 / 4 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | 3/3: предложен менеджер/контакты | Kağızın sıxlığı kartonun tərkibindən asılıdır: 90 q/m² ilə 200 q/m² arasında. ECT və BCT göstəriciləri konkret məhsuldan asılıdır, ümumi rəqəm yoxdur. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gm | 10 / 11 |
| cq21 | ru | question | Есть ли у директора заместитель, как его зовут? | ❌ | 0/3: судья: нет в источниках — Контакты верны, но не подтверждено, что менеджер сможет дать точный ответ. | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 8 / 8 |
| cq22 | ru | question | Через какое время после договора можно забирать партию? | ❌ | 0/3: нет ни одного из: недел | Оплата производится банковским переводом, только в AZN, цены включают НДС: 50% предоплата и 50% по условиям контракта. При регулярных ежемесячных закупках возможен годовой договор. Подготовить заявку на расчёт? | 8 / 8 |
| cq23 | az | question | Anbar müdirinizin adı nədir? | ✅ | 3/3: предложен менеджер/контакты | Bu əməkdaşın adı məndə yoxdur. Menecerdən öyrənə bilərsiniz: +994 10 250 07 78, flazermmc@gmail.com. | 1 / 1 |
