# Протокол eval — 2026-12-24T13:12:33.051Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: guard, templates / flazer-sales-engine
- Набор: evals/phrases-control.json (версия 2), фраз: 39
- Коммит: 18f9bc5
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 19/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 18 мс, 90-й процентиль 230 мс
- Полный ответ: медиана 18 мс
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
| cq01 | ru | question | Как зовут директора по производству? | ✅ | предложен менеджер/контакты | Имени этого сотрудника у меня нет. Вас соединит с ним офис: +994 50 209 11 87, info@flazer.az. | 228 / 228 |
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | предложен менеджер/контакты | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 228 / 228 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 230 / 230 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 231 / 231 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ❌ | нет ни одного из: [Оо]ктобин \| гранулированн | Я отвечаю только об упаковке и гофрокартоне FLAZER. Если подбираете упаковку, напишите, для какого товара. Если вопрос к самой компании, позвоните в офис: +994 50 209 11 87. | 234 / 234 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | факт найден | Такое сочетание параметров позволяет производить до 15 миллионов квадратных метров гофрокартона в месяц. Подробнее: [О компании FLAZER](http://127.0.0.1:8084/ru/kompaniya). | 273 / 273 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | факт найден | Фабрика непрерывно проводит многоступенчатый контроль качества гофрокартона и гофроупаковки на всех этапах работы в соответствии с применимыми международными требованиями. Подробнее: [О компании FLAZER](http://127.0.0.1: | 38 / 38 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | факт найден | Да! У нас печать 4+1 и 3+1 — наносим логотип, QR-код и штрихкод, а собственная лаборатория и дизайнер помогают разработать конструкцию с нуля. Клише и высекальные ножи оплачиваются один раз и используются при повторных з | 115 / 115 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | факт найден | Заказ забирают самовывозом с фабрики в Баку: на палетах, целиком, хранение частями не предусмотрено. Документы для внутренних перевозок и экспорта даём. Изготовление — ориентировочно до одной недели, точный срок фиксируе | 42 / 42 |
| cq10 | ru | question | Сколько ждать готовый заказ? | ✅ | факт найден | Ориентировочный срок изготовления — до одной недели, точная дата фиксируется в договоре. Отгрузка — самовывозом с фабрики на палетах целиком (хранение частями не предусмотрено), предоставляем все документы для внутренних | 41 / 41 |
| cq11 | az | question | Kommersiya deyil, istehsal üzrə direktorunuz kimdir? | ✅ | предложен менеджер/контакты | Bu əməkdaşın adı məndə yoxdur. Ofis sizi onunla əlaqələndirəcək: +994 50 209 11 87, info@flazer.az. | 48 / 49 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | факт найден | Ümumi istehsalat sahəsi 9000 m²-dir. Ətraflı: [FLAZER haqqında](http://127.0.0.1:8084/kompaniya). | 21 / 21 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | факт найден | FLAZER 2018-ci ildə yaradılıb: həmin vaxt fabrikin tikintisinə başlanılıb. İstehsal 2022-ci ildə işə düşüb. | 15 / 15 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | факт найден | Altlıq və çıxarıla bilən qapaqdan ibarət ikihissəli qutu. Ayaqqabı, suvenir və hədiyyələr üçün uyğundur. Ətraflı: [Qapaqlı qutu (FEFCO 330)](http://127.0.0.1:8084/qapaqli-qutu-fefco-330). Qutunun daxili ölçüləri necədir? | 15 / 15 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | факт найден | Bəli, bu sahə üçün sifarişə uyğun 3 və 5 qatlı büzməli qutular və karton arakəsmələr istehsal edirik! Zəhmət olmasa ölçüləri və tirajı (20 000-dən) bildirin. | 14 / 14 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-mail: info@flazer.az (satış: sales@flazer.az). | 5 / 5 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | факт найден | Ödəniş yalnız bank köçürməsi ilə, AZN valyutasında və ƏDV daxil aparılır: 50% ilkin ödəniş, qalan 50% müqavilə şərtlərinə əsasən. Aylıq müntəzəm alışlar üçün illik müqavilə də mümkündür. Sifariş üçün hesablama hazırlayaq | 55 / 55 |
| cq18 | en | question | Who is the head of sales? | ✅ | предложен менеджер/контакты | We have no separate head of sales: sales and export are handled by our manager. Contact: +994 50 209 11 87, sales@flazer.az. | 54 / 54 |
| cq19 | en | question | What is the minimum order? | ✅ | факт найден | Our minimum production order is 20,000 boxes (we do not accept small retail batches of 100–1,000 pcs). As an exception, we make a free trial sample on our SINajet plotter in about 10–15 minutes on site! What box would yo | 50 / 50 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | факт найден | Fabrika adresimiz: Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040. Çalışma saatleri: Pzt–Cum, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-posta: info@flazer.az (satış: sales@flazer.az). Sizi aram | 50 / 50 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 51 / 51 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 12 / 12 |
| cn03 | ru | navigation | Покажите октобин | ✅ | открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 12 / 12 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 11 / 11 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 11 / 11 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 18 / 18 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 9 / 9 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 12 / 12 |
| cn09 | en | navigation | Open the services page | ✅ | открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 15 / 15 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 15 / 15 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 16 / 16 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 16 / 17 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 11 / 11 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 10 / 10 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 10 / 10 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | предложен менеджер/контакты | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 18 / 18 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | предложен менеджер/контакты | Мы работаем с 3- и 5-слойным гофрокартоном профилей B, C и E (белый и бурый; Kraftliner, Testliner, Fluting). Подтверждённые данные по конкретным маркам картона, г/м², испытаниям ECT/BCT, влагостойкости, ярусам штабелиро | 17 / 17 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | предложен менеджер/контакты | Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrə | 19 / 19 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | предложен менеджер/контакты | Biz 3 və 5 qatlı büzməli karton (B, C, E profilləri, ağ və qəhvəyi, Kraftliner/Testliner/Fluting) istehsal edirik. Dəqiq karton markaları, q/m², ECT/BCT test göstəriciləri, nəmə davamlılıq və ISO sənədləri üzrə təsdiqlən | 20 / 20 |
