# Протокол eval — 2026-12-28T14:52:07.275Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: llm / gpt-6-luna
- Набор: evals/dialogues-holdout.json (версия 1), фраз: 15
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Диалоги из нескольких реплик:** 15/15 — ✅ норма 12
- Первые слова ответа: медиана 899 мс, 90-й процентиль 2591 мс
- Полный ответ: медиана 1062 мс
- Токены: вход 251703, выход 1331; цена прогона $0.0258, в среднем $0.00172 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 7/7
- Язык AZ: 5/5
- Язык EN: 2/2
- Язык TR: 1/1
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (15/15 диалогов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| h01 | ru | dialogue | 300x200x150 мм | ✅ | факт найден | Записал размеры коробки для чая: 300×200×150 мм. Какой нужен тираж (от 20 000 коробок)? | 931 / 931 |
| h02 | ru | dialogue | давайте | ✅ | факт найден | Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 877 / 877 |
| h03 | ru | dialogue | А почём? | ✅ | факт найден | Цена рассчитывается индивидуально для заказа. Минимальный тираж — 20 000 коробок; для расчёта напишите внутренние размеры коробки. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 2254 / 2467 |
| h04 | ru | dialogue | Тогда возьмём 40 000 | ✅ | факт найден | Понял: 40 000 шт. Для какого товара нужна упаковка? | 839 / 839 |
| h05 | ru | dialogue | Свяжитесь со мной, пожалуйста | ✅ | факт найден | Напишите ваше имя и телефон или e-mail, и я оформлю заявку. | 2591 / 2591 |
| h06 | ru | dialogue | В воскресенье открыты? | ✅ | факт найден | Нет, фабрика работает с понедельника по пятницу, с 09:00 до 18:00. В праздничные дни график лучше уточнить по телефону офиса: +994 51 555 81 81. | 882 / 973 |
| h07 | ru | dialogue | Почему так дорого? | ✅ | факт найден | Стоимость рассчитывается индивидуально и зависит от требований к упаковке. Чтобы обсудить расчёт вашего заказа, напишите менеджеру: +994 10 250 07 78, flazermmc@gmail.com. | 944 / 1150 |
| h09 | az | dialogue | 20 000 ədəd | ✅ | факт найден | Qeyd etdim: ayaqqabı qutusu, 35×25×12 sm, 20 000 ədəd. Adınızı və telefon nömrənizi (və ya e-mail) yazın, qiymət hesablaması üçün müraciətinizi qeydə alım. | 952 / 1115 |
| h10 | az | dialogue | Bal üçün qutu varmı? | ✅ | факт найден | Bal üçün qutu istehsal edib-etmədiyimiz barədə dəqiq məlumat yoxdur. Dəqiqləşdirmək üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun | 752 / 1128 |
| h11 | az | dialogue | Mənə zəng edin | ✅ | факт найден | Müraciətinizi qeydə almağım üçün adınızı və telefon nömrənizi (və ya e-mail) yazın. | 900 / 900 |
| h12 | az | dialogue | Bazar günü işləyirsiniz? | ✅ | факт найден | Xeyr, iş qrafiki bazar ertəsi–cümə, 09:00–18:00-dır. | 3073 / 3073 |
| h13 | en | dialogue | sure | ✅ | факт найден | Noted: wine boxes, 400×300×250 mm. Leave your name and phone number or email and I will register your quote request. | 816 / 902 |
| h14 | en | dialogue | Can you ship to Ganja? | ✅ | факт найден | FLAZER serves customers across all regions of Azerbaijan, including Ganja, but does not offer delivery. Orders must be collected in full from the factory in Baku. | 830 / 891 |
| h15 | tr | dialogue | tamam | ✅ | факт найден | Ayakkabı kutusu talebiniz: 30 000 adet. Adınızı ve telefon veya e-posta bırakın, fiyat teklifi talebinizi kaydedeyim. | 899 / 1062 |
| h16 | az | dialogue | maşınla gətirib verə bilərsiz? | ✅ | факт найден | Xeyr, çatdırılma yoxdur — sifarişi Bakıdakı fabrikdən özünüz götürməlisiniz. Müştərilərimiz Azərbaycanın bütün bölgələrindən, Gürcüstandan və MDB ölkələrindən sifariş verirlər. | 877 / 1223 |
