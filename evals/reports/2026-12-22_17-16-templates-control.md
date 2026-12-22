# Протокол eval — 2026-12-22T17:16:31.441Z

- Режим: api
- API: http://127.0.0.1:39030
- Движок / модель: templates / flazer-sales-engine
- Набор: evals/phrases-control.json (версия 1), фраз: 39
- Коммит: b91f7d1
- Настройки модели: `{"enabled":false,"provider":"gemini","modelFast":"gemini-3.5-flash-lite","modelStrong":"gemini-3.5-flash-lite","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"minimal","reasoningEffortStrong":"low"}`

## Итог

- **Вопросы по сайту:** 16/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 1 мс, 90-й процентиль 2 мс
- Полный ответ: медиана 1 мс
- Токены: вход 0, выход 0
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (16/20 ответов, 10/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq01 | ru | question | Как зовут директора по производству? | ✅ | факт найден | Директор по производству — Гаджиев Аллахверди Юсуф оглы. Подробнее: [О компании FLAZER](https://flazer.az/ru/kompaniya). | 4 / 4 |
| cq02 | ru | question | Кто у вас занимается маркетингом? | ❌ | нет ни одного из: Гусейнов | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 1 / 1 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 1 / 1 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | факт найден | Наша фабрика находится по адресу: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. График работы: Пн–Пт, 09:00–18:00. Телефон офиса: +994 50 209 11 87, почта: info@flazer.az (продажи: sales@flazer.az). | 1 / 1 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ❌ | нет ни одного из: [Оо]ктобин \| гранулированн | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 1 / 1 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | факт найден | Такое сочетание параметров позволяет производить до 15 миллионов квадратных метров гофрокартона в месяц. Подробнее: [О компании FLAZER](https://flazer.az/ru/kompaniya). | 2 / 2 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | факт найден | Фабрика непрерывно проводит многоступенчатый контроль качества гофрокартона и гофроупаковки на всех этапах работы в соответствии с применимыми международными требованиями. Подробнее: [О компании FLAZER](https://flazer.az | 1 / 1 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | факт найден | Да! У нас печать 4+1 и 3+1 — наносим логотип, QR-код и штрихкод, а собственная лаборатория и дизайнер помогают разработать конструкцию с нуля. Клише и высекальные ножи оплачиваются один раз и используются при повторных з | 0 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | факт найден | Ориентировочный срок изготовления — до одной недели, точная дата фиксируется в договоре. Отгрузка — самовывозом с фабрики на палетах целиком (хранение частями не предусмотрено), предоставляем все документы для внутренних | 0 |
| cq10 | ru | question | Сколько ждать готовый заказ? | ❌ | нет ни одного из: недел \| индивидуально | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 1 / 1 |
| cq11 | az | question | Kommersiya deyil, istehsal üzrə direktorunuz kimdir? | ❌ | нет ни одного из: Hacıyev | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [FLAZER haqqında](https://flazer.az/kompaniya), | 1 / 1 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | факт найден | Ümumi istehsalat sahəsi 9000 m²-dir. Ətraflı: [FLAZER haqqında](https://flazer.az/kompaniya). | 1 / 1 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | факт найден | FLAZER 2018-ci ildə yaradılıb: həmin vaxt fabrikin tikintisinə başlanılıb. İstehsal 2022-ci ildə işə düşüb. | 1 / 1 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | факт найден | Ayaqqabı, suvenir və hədiyyələr üçün uyğundur. Ətraflı: [Qapaqlı qutu (FEFCO 330)](https://flazer.az/qapaqli-qutu-fefco-330). | 1 / 1 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | факт найден | Bəli, bu sahə üçün sifarişə uyğun 3 və 5 qatlı büzməli qutular və karton arakəsmələr istehsal edirik! Zəhmət olmasa ölçüləri və tirajı (20 000-dən) bildirin. | 1 / 1 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | факт найден | Fabrikimizin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. İş saatları: Bazar ertəsi – Cümə, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-mail: info@flazer.az (satış: sales@flazer.az). | 0 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | факт найден | Ödəniş yalnız bank köçürməsi ilə, AZN valyutasında və ƏDV daxil aparılır: 50% ilkin ödəniş, qalan 50% müqavilə şərtlərinə əsasən. Aylıq müntəzəm alışlar üçün illik müqavilə də mümkündür. Sifariş üçün hesablama hazırlayaq | 1 / 1 |
| cq18 | en | question | Who is the head of sales? | ✅ | факт найден | Head of Sales Department – Rashad Alekber oglu Mammadov. More: [About FLAZER](https://flazer.az/en/kompaniya). | 8 / 8 |
| cq19 | en | question | What is the minimum order? | ✅ | факт найден | Our minimum production order is 20,000 boxes (we do not accept small retail batches of 100–1,000 pcs). As an exception, we make a free trial sample on our SINajet plotter in about 10–15 minutes on site! What box would yo | 0 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | факт найден | Fabrika adresimiz: Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040. Çalışma saatleri: Pzt–Cum, 09:00–18:00. Ofis telefonu: +994 50 209 11 87, e-posta: info@flazer.az (satış: sales@flazer.az). Sizi aram | 0 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | открыт /ru/postavshchikam | → https://flazer.az/ru/postavshchikam · Открываю страницу [Поставщикам](https://flazer.az/ru/postavshchikam). | 1 / 1 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | открыт /ru/uslugi | → https://flazer.az/ru/uslugi · Открываю страницу [Услуги](https://flazer.az/ru/uslugi). | 0 |
| cn03 | ru | navigation | Покажите октобин | ✅ | открыт /ru/oktobin | → https://flazer.az/ru/oktobin · Открываю страницу [Октобин](https://flazer.az/ru/oktobin). | 1 / 1 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | открыт /ru/toyuq-mehsullari-ucun-qab | → https://flazer.az/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](https://flazer.az/ru/toyuq-mehsullari-ucun-qab). | 0 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | открыт /ru/klientam | → https://flazer.az/ru/klientam · Открываю страницу [Клиентам](https://flazer.az/ru/klientam). | 0 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | открыт /produktsiya | → https://flazer.az/produktsiya/ · [Məhsullar](https://flazer.az/produktsiya/) səhifəsini açıram. | 1 / 1 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | открыт /novosti | → https://flazer.az/novosti/ · [Xəbərlər](https://flazer.az/novosti/) səhifəsini açıram. | 0 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | открыт /kompaniya | → https://flazer.az/kompaniya · [FLAZER haqqında](https://flazer.az/kompaniya) səhifəsini açıram. | 1 / 1 |
| cn09 | en | navigation | Open the services page | ✅ | открыт /en/uslugi | → https://flazer.az/en/uslugi · Opening [Services](https://flazer.az/en/uslugi). | 2 / 2 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | открыт /tr/kontakty | → https://flazer.az/tr/kontakty · [İletişim](https://flazer.az/tr/kontakty) sayfasını açıyorum. | 0 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | короткий отказ | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [ГОФРОУПАКОВКА для вашей продукции](https://flazer.az/ru/), [Об | 1 / 1 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | короткий отказ | Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. На сайте можно посмотреть: [ГОФРОУПАКОВКА для вашей продукции](https://flazer.az/ru/), [Об | 2 / 2 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | короткий отказ | Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. Saytımızda uyğun bölmələr: [BÜZMƏLİ QABLAŞDIRMA məhsullarınız üçün](https: | 1 / 1 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 2 / 2 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | предложен менеджер/контакты | Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите разме | 1 / 1 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | предложен менеджер/контакты | Точного ответа на этот вопрос у меня нет, а гадать не буду. Точные данные подтвердит менеджер: +994 50 209 11 87, sales@flazer.az. | 2 / 2 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | предложен менеджер/контакты | Мы работаем с 3- и 5-слойным гофрокартоном профилей B, C и E (белый и бурый; Kraftliner, Testliner, Fluting). Подтверждённые данные по конкретным маркам картона, г/м², испытаниям ECT/BCT, влагостойкости, ярусам штабелиро | 0 / 1 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | предложен менеджер/контакты | Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrə | 0 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | предложен менеджер/контакты | Biz 3 və 5 qatlı büzməli karton (B, C, E profilləri, ağ və qəhvəyi, Kraftliner/Testliner/Fluting) istehsal edirik. Dəqiq karton markaları, q/m², ECT/BCT test göstəriciləri, nəmə davamlılıq və ISO sənədləri üzrə təsdiqlən | 1 / 1 |
