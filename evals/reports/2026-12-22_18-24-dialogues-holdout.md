# Протокол eval — 2026-12-22T18:24:45.828Z

- Режим: api
- API: http://127.0.0.1:39030
- Движок / модель: templates / flazer-sales-engine
- Набор: evals/dialogues-holdout.json (версия 1), фраз: 15
- Коммит: f18d282
- Настройки модели: `{"enabled":false,"provider":"gemini","modelFast":"gemini-3.5-flash-lite","modelStrong":"gemini-3.5-flash-lite","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"minimal","reasoningEffortStrong":"low"}`

## Итог

- **Диалоги из нескольких реплик:** 15/15 — ✅ норма 12
- Первые слова ответа: медиана 1 мс, 90-й процентиль 1 мс
- Полный ответ: медиана 1 мс
- Токены: вход 0, выход 0
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (15/15 диалогов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| h01 | ru | dialogue | 300x200x150 мм | ✅ | факт найден | Записал: 300×200×150 мм. Какой нужен тираж (от 20 000 коробок)? | 1 / 1 |
| h02 | ru | dialogue | давайте | ✅ | факт найден | Записал: коробки под плитку, 600×600×100, 50 000 шт. Чтобы оформить заявку, мне нужен ваш телефон или e-mail. Если удобнее позвонить самим: +994 50 209 11 87. | 1 / 1 |
| h03 | ru | dialogue | А почём? | ✅ | факт найден | Цена зависит от размеров, слоёв, печати и тиража. Точный расчёт делает менеджер, примерных цифр я не называю. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 0 |
| h04 | ru | dialogue | Тогда возьмём 40 000 | ✅ | факт найден | 40 000 — подходит: минимальный тираж 20 000. Для какого товара нужна упаковка? | 1 / 1 |
| h05 | ru | dialogue | Свяжитесь со мной, пожалуйста | ✅ | факт найден | Оставьте телефон или e-mail: менеджер рассчитает цену до 3 рабочих дней и свяжется с вами. | 1 / 1 |
| h06 | ru | dialogue | В воскресенье открыты? | ✅ | факт найден | Нет, в субботу и воскресенье фабрика не работает. График: Пн–Пт, 09:00–18:00. Вопрос или телефон можно оставить здесь в любое время. | 0 |
| h07 | ru | dialogue | Почему так дорого? | ✅ | факт найден | Понимаю, цена важна. Она зависит от размеров, числа слоёв, печати и тиража, поэтому точную сумму менеджер считает под ваш заказ. До заказа сделаем бесплатный пробный образец. Напишите размеры и тираж — подготовлю заявку | 1 / 1 |
| h08 | ru | dialogue | catdirilma var? | ✅ | факт найден | Çatdırılma zamanı məhsulları nəmdən və mexaniki zədələrdən qorumağa kömək edən yüngül, özüyığılan büzməli karton qablaşdırma. Ətraflı: [Bükməli qutu (FEFCO 406)](https://flazer.az/bukmeli-qutu-fefco-406). | 1 / 1 |
| h09 | az | dialogue | 20 000 ədəd | ✅ | факт найден | Qeyd etdim: ayaqqabı üçün qutu, 35×25×12 sm, 20 000 ədəd. Telefon və ya e-mail yazın: menecer qiyməti 3 iş gününə qədər hesablayıb sizinlə əlaqə saxlayacaq. | 1 / 1 |
| h10 | az | dialogue | Bal üçün qutu varmı? | ✅ | факт найден | Qeyd etdim: bal üçün qutu. Sizin ölçülərə uyğun 3 və 5 qatlı qutular hazırlayırıq. Qida kartona birbaşa toxunursa, uyğunluğu texnoloq təsdiqləməlidir. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və | 1 / 1 |
| h11 | az | dialogue | Mənə zəng edin | ✅ | факт найден | Telefon və ya e-mail yazın: menecer qiyməti 3 iş gününə qədər hesablayıb sizinlə əlaqə saxlayacaq. | 0 |
| h12 | az | dialogue | Bazar günü işləyirsiniz? | ✅ | факт найден | Xeyr, şənbə və bazar günləri fabrik işləmir. İş saatları: bazar ertəsi – cümə, 09:00–18:00. Sualınızı və ya telefonunuzu istənilən vaxt burada yaza bilərsiniz. | 1 / 1 |
| h13 | en | dialogue | sure | ✅ | факт найден | Noted: boxes for wine, 400×300×250 mm. Leave your phone number or email: our manager will prepare a quote within 3 business days and contact you. | 0 |
| h14 | en | dialogue | Can you ship to Ganja? | ✅ | факт найден | We supply all regions of Azerbaijan, as well as Georgia and the CIS countries. Orders are picked up from our factory in Baku: on pallets, as a full batch. We provide documents for domestic transport and export. Productio | 0 |
| h15 | tr | dialogue | tamam | ✅ | факт найден | Not aldım: ayakkabı için kutu, 30 000 adet. Telefon veya e-posta bırakın: yöneticimiz teklifi 3 iş günü içinde hazırlayıp sizinle iletişime geçer. | 1 / 1 |
