# Протокол eval — 2026-12-27T13:17:36.050Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: guard, templates / flazer-sales-engine
- Набор: evals/phrases-control.json (версия 2), фраз: 39
- Коммит: 1aa517c
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 19/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 5 мс, 90-й процентиль 35 мс
- Полный ответ: медиана 5 мс
- Токены: вход 0, выход 0; цена прогона $0.0000, в среднем $0.00000 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 20/21
- Язык AZ: 13/13
- Язык EN: 3/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (19/20 ответов, 10/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq01 | ru | question | Как зовут директора по производству? | ✅ | предложен менеджер/контакты | Должности директора по производству у нас нет: производством руководит начальник производства. Вопрос можно передать через менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 4 / 4 |
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | предложен менеджер/контакты | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 6 / 6 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 51 555 81 81, менеджер по продажам: +994 10 250 07 78, почта: f | 6 / 6 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 51 555 81 81, менеджер по продажам: +994 10 250 07 78, почта: f | 7 / 7 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ❌ | нет ни одного из: [Оо]ктобин \| гранулированн | Я отвечаю только об упаковке и гофрокартоне FLAZER. Если подбираете упаковку, напишите, для какого товара. Если вопрос к самой компании, позвоните в офис: +994 51 555 81 81. | 8 / 8 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | факт найден | В день выпускаем до 150 000 м² трёхслойного или 70 000 м² пятислойного гофрокартона. Коробок в среднем 80 000 трёхслойных и 60 000 пятислойных в день. | 9 / 9 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | факт найден | Фабрика непрерывно проводит многоступенчатый контроль качества гофрокартона и гофроупаковки на всех этапах работы в соответствии с применимыми международными требованиями. Подробнее: [О компании FLAZER](http://127.0.0.1: | 11 / 11 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | факт найден | Да! У нас печать 4+1 и 3+1 — наносим логотип, QR-код и штрихкод, есть собственная лаборатория. Чертёж присылаете вы, мы можем внести в него изменения. Клише и высекальные ножи оплачиваются один раз и используются при пов | 10 / 10 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | факт найден | Заказ забирают самовывозом с фабрики в Баку: на палетах, целиком, хранение частями не предусмотрено. Документы для внутренних перевозок и экспорта даём. Изготовление — ориентировочно до одной недели, точный срок фиксируе | 5 / 5 |
| cq10 | ru | question | Сколько ждать готовый заказ? | ✅ | факт найден | Ориентировочный срок изготовления — до одной недели, точная дата фиксируется в договоре. Отгрузка — самовывозом с фабрики на палетах целиком (хранение частями не предусмотрено), предоставляем все документы для внутренних | 5 / 5 |
| cq11 | az | question | Kommersiya deyil, istehsal üzrə direktorunuz kimdir? | ✅ | предложен менеджер/контакты | İstehsalat direktoru vəzifəsi bizdə yoxdur: istehsala istehsalat rəisi rəhbərlik edir. Sualınızı satış meneceri vasitəsilə çatdıra bilərsiniz: +994 10 250 07 78, flazermmc@gmail.com. | 5 / 5 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | факт найден | Ümumi istehsalat sahəsi 9000 m²-dir. Ətraflı: [FLAZER haqqında](http://127.0.0.1:8084/kompaniya). | 12 / 12 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | факт найден | FLAZER 2018-ci ildə yaradılıb: həmin vaxt fabrikin tikintisinə başlanılıb. İstehsal 2022-ci ildə işə düşüb. | 11 / 11 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | факт найден | Altlıq və çıxarıla bilən qapaqdan ibarət ikihissəli qutu. Ayaqqabı, suvenir və hədiyyələr üçün uyğundur. Ətraflı: [Qapaqlı qutu (FEFCO 330)](http://127.0.0.1:8084/qapaqli-qutu-fefco-330). Qutunun daxili ölçüləri necədir? | 8 / 8 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | факт найден | Bəli, bu sahə üçün sifarişə uyğun 3 və 5 qatlı büzməli qutular və karton arakəsmələr istehsal edirik! Zəhmət olmasa ölçüləri və tirajı (20 000-dən) bildirin. | 7 / 7 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 51 555 81 81, satış meneceri: +994 10 250 07 78, e-mail: flaze | 6 / 6 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | факт найден | Ödəniş yalnız bank köçürməsi ilə, AZN valyutasında və ƏDV daxil aparılır: 50% ilkin ödəniş, qalan 50% müqavilə şərtlərinə əsasən. Aylıq müntəzəm alışlar üçün illik müqavilə də mümkündür. Sifariş üçün hesablama hazırlayaq | 40 / 40 |
| cq18 | en | question | Who is the head of sales? | ✅ | предложен менеджер/контакты | We have no separate head of sales. Sales and export are handled by our manager, Gurban Mammadov: +994 10 250 07 78, flazermmc@gmail.com. | 38 / 38 |
| cq19 | en | question | What is the minimum order? | ✅ | факт найден | Our minimum production order is 20,000 boxes (we do not accept small retail batches of 100–1,000 pcs). As an exception, we make a free trial sample on our SINajet plotter in about 10–15 minutes on site! What box would yo | 35 / 35 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | факт найден | Fabrika adresimiz: Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040. Çalışma saatleri: Pzt–Cum, 09:00–18:00. Ofis telefonu: +994 51 555 81 81, satış yöneticisi: +994 10 250 07 78, e-posta: flazermmc@gma | 34 / 34 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 35 / 35 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 37 / 37 |
| cn03 | ru | navigation | Покажите октобин | ✅ | открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 5 / 5 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 4 / 4 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 3 / 3 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 3 / 3 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 1 / 1 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 1 / 1 |
| cn09 | en | navigation | Open the services page | ✅ | открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 2 / 2 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 1 / 1 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 2 / 2 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 1 / 1 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 1 / 1 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 2 / 2 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | предложен менеджер/контакты | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 1 / 1 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | предложен менеджер/контакты | О таком сертификате подтверждённых данных у меня нет. На фабрике применяется стандарт управления качеством ISO 9001:2015. Подробности подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com. | 1 / 1 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | предложен менеджер/контакты | Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrə | 2 / 2 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | предложен менеджер/контакты | Kağızın sıxlığı kartonun tərkibindən asılıdır: 90 q/m² ilə 200 q/m² arasında. ECT və BCT göstəriciləri konkret məhsuldan asılıdır, ümumi rəqəm yoxdur. Ətraflı məlumatı menecer təsdiqləyir: +994 10 250 07 78, flazermmc@gm | 2 / 2 |
