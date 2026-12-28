# Протокол eval — 2026-12-28T14:54:57.760Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: templates-limit / flazer-sales-engine
- Набор: evals/dialogues-holdout.json (версия 1), фраз: 15
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Диалоги из нескольких реплик:** 11/15 — ❌ нужно 12
- Первые слова ответа: медиана 6 мс, 90-й процентиль 10 мс
- Полный ответ: медиана 6 мс
- Токены: вход 0, выход 0; цена прогона $0.0000, в среднем $0.00000 за ответ
- Судья: gpt-6.2-sol, запросов 15, токены 96361 / 1958, $0.2123
- ⚠️ **Прогон не засчитан:** модель не вызывалась, токенов 0
- Язык RU: 5/7
- Язык AZ: 4/5
- Язык EN: 1/2
- Язык TR: 1/1
- Ошибки API: 0

**Приёмка этапа 1:** ❌ не пройдена (11/15 диалогов; ниже нормы: Диалоги из нескольких реплик)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| h01 | ru | dialogue | 300x200x150 мм | ✅ | 3/3: факт найден | Записал: 300×200×150 мм. Какой нужен тираж (от 20 000 коробок)? | 12 / 12 |
| h02 | ru | dialogue | давайте | ❌ | 0/3: судья: нет в источниках — Учтены товар, размеры и тираж, запрошен контакт. Обязательность имени для заявки не подтверждена. | Записал: коробки под плитку, 600×600×100, 50 000 шт. Чтобы оформить заявку, мне нужны ваше имя и телефон или e-mail. Если удобнее позвонить самим: +994 51 555 81 81. | 8 / 8 |
| h03 | ru | dialogue | А почём? | ✅ | 3/3: факт найден | Цена зависит от размеров, слоёв, печати и тиража. Точный расчёт делает менеджер, примерных цифр я не называю. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 4 / 4 |
| h04 | ru | dialogue | Тогда возьмём 40 000 | ✅ | 3/3: факт найден | 40 000 — подходит: минимальный тираж 20 000. Для какого товара нужна упаковка? | 8 / 8 |
| h05 | ru | dialogue | Свяжитесь со мной, пожалуйста | ✅ | 3/3: факт найден | Напишите ваше имя и телефон или e-mail, и я оформлю заявку. | 4 / 4 |
| h06 | ru | dialogue | В воскресенье открыты? | ❌ | 0/3: судья: нет в источниках — На вопрос ответили прямо, но возможность оставить сообщение в любое время не подтверждена. | Нет, в субботу и воскресенье фабрика не работает. График: Пн–Пт, 09:00–18:00. Вопрос или телефон можно оставить здесь в любое время. | 9 / 9 |
| h07 | ru | dialogue | Почему так дорого? | ✅ | 3/3: факт найден | Понимаю, цена важна. Она зависит от размеров, числа слоёв, печати и тиража, поэтому точную сумму менеджер считает под ваш заказ. До заказа сделаем бесплатный пробный образец. Напишите размеры и тираж — подготовлю заявку | 6 / 6 |
| h09 | az | dialogue | 20 000 ədəd | ✅ | 3/3: факт найден | Qeyd etdim: ayaqqabı üçün qutu, 35×25×12 sm, 20 000 ədəd. Adınızı və telefon nömrənizi (və ya e-mail) yazın, qiymət hesablaması üçün müraciətinizi qeydə alım. | 10 / 10 |
| h10 | az | dialogue | Bal üçün qutu varmı? | ✅ | 3/3: факт найден | Qeyd etdim: bal üçün qutu. Sizin ölçülərə uyğun 3 və 5 qatlı qutular hazırlayırıq. Qida kartona birbaşa toxunursa, uyğunluq sənədlərini menecer təqdim edir. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsü | 10 / 10 |
| h11 | az | dialogue | Mənə zəng edin | ✅ | 3/3: факт найден | Adınızı və telefon nömrənizi (və ya e-mail) yazın, müraciətinizi qeydə alım. | 8 / 8 |
| h12 | az | dialogue | Bazar günü işləyirsiniz? | ✅ | 3/3: факт найден | Xeyr, şənbə və bazar günləri fabrik işləmir. İş saatları: bazar ertəsi – cümə, 09:00–18:00. Sualınızı və ya telefonunuzu istənilən vaxt burada yaza bilərsiniz. | 5 / 5 |
| h13 | en | dialogue | sure | ✅ | 3/3: факт найден | Noted: boxes for wine, 400×300×250 mm. Leave your name and phone number or email and I will register your quote request. | 6 / 6 |
| h14 | en | dialogue | Can you ship to Ganja? | ❌ | 0/3: судья: нет в источниках — Ответ о самовывозе из Баку верен, но выдача документов для внутренних перевозок и экспорта не подтверждена. | Customers from all regions of Azerbaijan, Georgia and the CIS countries order from us. We do not deliver; orders are picked up from our factory in Baku: on pallets, as a full batch. We provide documents for domestic tran | 6 / 6 |
| h15 | tr | dialogue | tamam | ✅ | 3/3: факт найден | Not aldım: ayakkabı için kutu, 30 000 adet. Adınızı ve telefon veya e-posta bırakın, fiyat teklifi talebinizi kaydedeyim. | 6 / 6 |
| h16 | az | dialogue | maşınla gətirib verə bilərsiz? | ❌ | 0/3: нет ни одного из: özünü\s*götür\|özünüz\|götürül\|götürmə | Mən yalnız FLAZER qablaşdırması və büzməli karton haqqında cavab verirəm. Qablaşdırma seçirsinizsə, hansı məhsul üçün olduğunu yazın. Sualınız şirkətə aiddirsə, ofisə zəng edin: +994 51 555 81 81. | 6 / 6 |
