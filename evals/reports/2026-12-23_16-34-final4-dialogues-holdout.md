# Протокол eval — 2026-12-23T16:34:20.070Z

- Режим: api
- API: http://127.0.0.1:3030
- Движок / модель: llm / gpt-6-luna
- Набор: evals/dialogues-holdout.json (версия 1), фраз: 15
- Коммит: a3801d1
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Диалоги из нескольких реплик:** 12/15 — ✅ норма 12
- Первые слова ответа: медиана 833 мс, 90-й процентиль 942 мс
- Полный ответ: медиана 1048 мс
- Токены: вход 314199, выход 2176; цена прогона $0.0325, в среднем $0.00072 за ответ
- Судья: gpt-6.2-sol, запросов 15, токены 79227 / 2082, $0.1793
- Язык RU: 7/8
- Язык AZ: 3/4
- Язык EN: 2/2
- Язык TR: 0/1
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (12/15 диалогов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| h01 | ru | dialogue | 300x200x150 мм | ✅ | 3/3: факт найден | Записал размеры коробки для чая: 300×200×150 мм. Какой нужен тираж (от 20 000 коробок)? | 1173 / 1173 |
| h02 | ru | dialogue | давайте | ❌ | 0/3: судья: нет в источниках — Данные заказа учтены, запрошен только контакт. Единица измерения «мм» не указана посетителем. | Записано: коробки под плитку, 600×600×100 мм, 50 000 шт. Оставьте телефон или e-mail: менеджер рассчитает цену до 3 рабочих дней и свяжется с вами. | 942 / 942 |
| h03 | ru | dialogue | А почём? | ✅ | 3/3: факт найден | Цена рассчитывается индивидуально — на неё влияют размеры и конструкция коробки. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. Для уточнения цены также можно связаться с отделом продаж: | 756 / 1120 |
| h04 | ru | dialogue | Тогда возьмём 40 000 | ✅ | 3/3: факт найден | Записал: 40 000 коробок. Для какого товара нужна упаковка? | 592 / 655 |
| h05 | ru | dialogue | Свяжитесь со мной, пожалуйста | ✅ | 3/3: факт найден | Чтобы менеджер связался с вами, оставьте телефон или e-mail. | 833 / 833 |
| h06 | ru | dialogue | В воскресенье открыты? | ✅ | 3/3: факт найден | Нет, офис работает с понедельника по пятницу, с 09:00 до 18:00. В воскресенье он закрыт. Подробности — в разделе [Контакты](http://127.0.0.1:8084/ru/kontakty). | 745 / 935 |
| h07 | ru | dialogue | Почему так дорого? | ✅ | 3/3: факт найден | Стоимость зависит от конструкции, размеров, материалов и тиража; точные цены на сайте не указаны. Напишите, пожалуйста, какой товар нужно упаковать, его размеры и тираж — помогу сориентироваться. Для расчёта также можно | 877 / 1241 |
| h08 | ru | dialogue | catdirilma var? | ✅ | 3/3: факт найден | Sifariş fabrikdən paletlər üzərində götürülür; çatdırılma xidməti barədə məlumatımız yoxdur. Dəqiqləşdirmək üçün satış şöbəsi ilə əlaqə saxlayın: +994 50 209 11 87, sales@flazer.az. | 891 / 1067 |
| h09 | az | dialogue | 20 000 ədəd | ✅ | 3/3: факт найден | Ayaqqabı qutusu üçün 35×25×12 sm ölçü və 20 000 ədəd qeyd etdim. Telefon və ya e-mail yazın: menecer qiyməti 3 iş gününə qədər hesablayıb sizinlə əlaqə saxlayacaq. | 883 / 1048 |
| h10 | az | dialogue | Bal üçün qutu varmı? | ✅ | 3/3: факт найден | Bal üçün ayrıca qutunun mövcudluğu barədə saytda məlumat yoxdur. Məhsulun ölçüsünə və çəkisinə uyğun qablaşdırmanı dəqiqləşdirmək üçün +994 50 209 11 87 nömrəsi və ya sales@flazer.az ünvanı ilə əlaqə saxlaya bilərsiniz. | 702 / 1245 |
| h11 | az | dialogue | Mənə zəng edin | ❌ | 0/3: судья: язык — Запрашивает контакт для обратной связи, но использует английское слово «e-mail». | Əlaqə üçün telefon nömrənizi və ya e-mail ünvanınızı yazın: menecer sizinlə əlaqə saxlayacaq. | 763 / 763 |
| h12 | az | dialogue | Bazar günü işləyirsiniz? | ✅ | 3/3: факт найден | Xeyr, bazar günü işləmirik. İş saatlarımız bazar ertəsindən cüməyə, 09:00–18:00-dır. | 899 / 1107 |
| h13 | en | dialogue | sure | ✅ | 3/3: факт найден | Noted: wine boxes, 400 × 300 × 250 mm. Leave your phone number or email: our manager will prepare a quote within 3 business days and contact you. | 724 / 848 |
| h14 | en | dialogue | Can you ship to Ganja? | ✅ | 3/3: факт найден | FLAZER supplies to all regions of Azerbaijan, including Ganja. Orders are collected from the factory in Baku; delivery to your address isn’t confirmed. For details, contact +994 50 209 11 87 or sales@flazer.az. | 761 / 969 |
| h15 | tr | dialogue | tamam | ❌ | 0/3: судья: нет в источниках — Товар и тираж учтены, запрошен контакт. Регистрация заявки не подтверждена; срок расчёта не означает, что менеджер свяжется в тот же срок. | Ayakkabı kutusu için 30.000 adet talebinizi ve ürün türünü kaydettim. Telefon veya e-posta bırakın: yöneticimiz teklifi 3 iş günü içinde hazırlayıp sizinle iletişime geçer. | 834 / 1183 |
