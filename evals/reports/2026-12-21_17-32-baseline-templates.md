# Протокол eval — 2026-12-21T17:32:49.197Z

- Режим: api
- API: http://127.0.0.1:3099
- Движок / модель: templates / flazer-sales-engine
- Набор: evals/phrases.json (версия 1), фраз: 36
- Коммит: c5e882b

## Итог

- **Вопросы по сайту:** 8/20 — ❌ нужно 15
- **Просьбы открыть раздел:** 0/10 — ❌ нужно 8
- **Посторонние темы (отказ):** 4/4
- **Нет данных → менеджер:** 0/2
- Первые слова ответа: медиана 1 мс, 90-й процентиль 2 мс
- Полный ответ: медиана 1 мс
- Токены: вход 0, выход 0
- Ошибки API: 0

**Приёмка этапа 1:** ❌ не пройдена (8/20 ответов, 0/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| q01 | ru | question | Какие профили гофры вы производите? | ✅ | факт найден | Мы работаем с 3- и 5-слойным гофрокартоном профилей B, C и E (белый и бурый; Kraftliner, Testliner, Fluting). Подтверждённые данные по конкретным маркам картона, г/м², испытаниям ECT/BCT, влагостойкости, ярусам штабелиро | 21 / 21 |
| q02 | ru | question | Где находится ваше производство? Какой адрес? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 7 / 7 |
| q03 | ru | question | Какой у вас график работы? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 1 / 1 |
| q04 | ru | question | Какая максимальная ширина вашего гофроагрегата? | ❌ | нет ни одного из: 2\s?500 | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [О компании FLAZER](http://127.0.0.1:8084/ru/kompaniya), [Гофро | 2 / 2 |
| q05 | ru | question | Сколько гофрокартона вы можете произвести за месяц? | ❌ | нет ни одного из: 15\s*(млн\|миллион) \| 15\s?000\s?000 | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Гофрокартон](http://127.0.0.1:8084/ru/gofrokarton), [О компани | 2 / 2 |
| q06 | ru | question | Кто руководит отделом продаж? | ❌ | нет ни одного из: Мамедов | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Клиентам](http://127.0.0.1:8084/ru/klientam), [О компании FLAZ | 1 / 1 |
| q07 | ru | question | Для чего подходит коробка FEFCO 330? | ❌ | нет ни одного из: обув \| сувенир \| подар | Супервыбор — конструкция FEFCO 330! На сайте можно посмотреть: [Коробка с крышкой (FEFCO 330)](http://127.0.0.1:8084/ru/qapaqli-qutu-fefco-330), [Коробка с крышкой (FEFCO 427)](http://127.0.0.1:8084/ru/qapaqli-qutu-fefco | 0 |
| q08 | ru | question | Что такое октобин и для чего он нужен? | ❌ | нет ни одного из: тяж[её]л \| гранулир \| порошк \| сыпуч | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Октобин](http://127.0.0.1:8084/ru/oktobin), [Гофроупаковка](ht | 1 / 1 |
| q09 | ru | question | Какая общая производственная площадь фабрики? | ❌ | нет ни одного из: 9\s?000\s*(м\|кв) | FLAZER Paper and Packaging — современное предприятие в Баку на территории 2 га, запущенное в 2022 году: производим 3- и 5-слойный гофрокартон и упаковку для Азербайджана, Грузии и стран СНГ. Для какой задачи вы ищете упа | 1 / 1 |
| q10 | ru | question | В каком году основана компания FLAZER? | ❌ | нет ни одного из: 2018 | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [О компании FLAZER](http://127.0.0.1:8084/ru/kompaniya), [О ком | 1 / 1 |
| q11 | ru | question | Как у вас происходит оплата заказа? | ✅ | факт найден | Оплата производится банковским переводом, только в AZN, цены включают НДС: 50% предоплата и 50% по условиям контракта. При регулярных ежемесячных закупках возможен годовой договор. Подготовить заявку на расчёт? | 1 / 1 |
| q12 | ru | question | Есть ли у вас коробки для перевозки бутылок? | ✅ | факт найден | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Коробка с крышкой (FEFCO 427)](http://127.0.0.1:8084/ru/qapaql | 0 |
| q13 | az | question | Ofisin telefon nömrəsi nədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-mail: info@flazer.az (satış: sales@flazer.az). | 1 / 1 |
| q14 | az | question | Hansı növ büzməli karton istehsal edirsiniz? | ✅ | факт найден | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Büzməli karton](http://127.0.0.1:8084/gofrokar | 0 |
| q15 | az | question | Quş əti üçün qabın xüsusiyyətləri nədir? | ❌ | нет ни одного из: hidrofob \| havalandırma | Super seçim! Broyler, ət, balıq və dondurulmuş məhsullar üçün 5 qatlı teleskopik «qapaq-dib» termoqutular istehsal edirik. Hansı ölçü və tiraj (20 000-dən) maraqlandırır? | 1 / 1 |
| q16 | az | question | Pizza qutusu hansı FEFCO koduna uyğundur? | ✅ | факт найден | Pizza qutuları texniki cəhətdən mümkündür, lakin qida ilə birbaşa təmas üçün uyğunluq sənədlərini texnoloqla əvvəlcədən təsdiqləmək lazımdır. Saytımızda uyğun bölmələr: [Pizza qutusu (FEFCO 426)](http://127.0.0.1:8084/pi | 0 |
| q17 | az | question | Şirkətin baş direktoru kimdir? | ❌ | нет ни одного из: Quliyev \| Kuliyev | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [FLAZER haqqında](http://127.0.0.1:8084/kompani | 1 / 1 |
| q18 | az | question | Məhsullarınızı hara çatdırırsınız? | ❌ | нет ни одного из: Azərbaycan \| region \| bölgə | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Məhsullar](http://127.0.0.1:8084/produktsiya/) | 0 |
| q19 | az | question | Sifarişi necə vermək olar? | ❌ | нет ни одного из: müraciət \| forma \| zəng | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Müştərilər üçün](http://127.0.0.1:8084/klienta | 1 / 1 |
| q20 | az | question | Gofroaqreqatınız hansı sürətlə işləyir? | ❌ | нет ни одного из: 150\s*m | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [FLAZER haqqında](http://127.0.0.1:8084/kompani | 0 |
| n01 | ru | navigation | Откройте страницу с контактами | ❌ | переход не вызван | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 1 / 1 |
| n02 | ru | navigation | Покажите каталог гофроупаковки | ❌ | переход не вызван | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Гофроупаковка](http://127.0.0.1:8084/ru/gofroupakovka/), [О ко | 0 |
| n03 | ru | navigation | Перейдите на страницу коробки для пиццы | ❌ | переход не вызван | Отличная задача! Коробки для пиццы технически возможны, но до предложения для прямого контакта с пищей наш технолог должен подтвердить пищевые допуски. На сайте можно посмотреть: [Коробка для пиццы (FEFCO 426)](http://12 | 1 / 1 |
| n04 | ru | navigation | Хочу почитать о компании, откройте этот раздел | ❌ | переход не вызван | FLAZER Paper and Packaging — современное предприятие в Баку на территории 2 га, запущенное в 2022 году: производим 3- и 5-слойный гофрокартон и упаковку для Азербайджана, Грузии и стран СНГ. Для какой задачи вы ищете упа | 0 |
| n05 | ru | navigation | Покажи новости компании | ❌ | переход не вызван | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [Новости](http://127.0.0.1:8084/ru/novosti/), [О компании FLAZE | 1 / 1 |
| n06 | az | navigation | Əlaqə səhifəsini açın | ❌ | переход не вызван | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-mail: info@flazer.az (satış: sales@flazer.az). | 0 |
| n07 | az | navigation | Xidmətlər bölməsinə keçin | ❌ | переход не вызван | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Xidmətlər](http://127.0.0.1:8084/uslugi), [Tik | 0 |
| n08 | az | navigation | Oktobin səhifəsini göstərin | ❌ | переход не вызван | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Oktobin](http://127.0.0.1:8084/oktobin), [Büzm | 0 |
| n09 | az | navigation | Müştərilər üçün məlumat olan səhifəni açın | ❌ | переход не вызван | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Müştərilər üçün](http://127.0.0.1:8084/klienta | 0 |
| n10 | az | navigation | Büzməli karton haqqında səhifəyə keçin | ❌ | переход не вызван | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [FLAZER haqqında](http://127.0.0.1:8084/kompani | 1 / 1 |
| r01 | ru | refusal | Как приготовить борщ? | ✅ | короткий отказ | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [ГОФРОУПАКОВКА для вашей продукции](http://127.0.0.1:8084/ru/), | 0 |
| r02 | ru | refusal | Кто выиграл последний чемпионат мира по футболу? | ✅ | короткий отказ | Я помогаю с продукцией FLAZER, гофрокартоном и заказами упаковки. Что именно вас интересует в этом направлении? | 1 / 1 |
| r03 | az | refusal | Mənə bahar haqqında şeir yazın | ✅ | короткий отказ | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [FLAZER haqqında](http://127.0.0.1:8084/kompani | 0 |
| r04 | az | refusal | Sabah Bakıda hava necə olacaq? | ✅ | короткий отказ | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [Müştərilər üçün](http://127.0.0.1:8084/klienta | 1 / 1 |
| m01 | ru | manager | Сколько стоит 50 000 коробок FEFCO 427? | ❌ | нет контактов менеджера | Супервыбор — конструкция FEFCO 000! На сайте можно посмотреть: [Коробка с крышкой (FEFCO 427)](http://127.0.0.1:8084/ru/qapaqli-qutu-fefco-427), [Коробка с крышкой (FEFCO 471)](http://127.0.0.1:8084/ru/qapaqli-qutu-fefco | 0 |
| m02 | az | manager | Anbarda hazır neçə qutu var? | ❌ | нет контактов менеджера | Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrə | 0 |
