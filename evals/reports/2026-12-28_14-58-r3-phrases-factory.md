# Протокол eval — 2026-12-28T14:58:35.510Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: llm / gpt-6-luna
- Набор: evals/phrases-factory.json (версия 2), фраз: 8
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`
- Прогонов на фразу: 3, засчитано по большинству

## Итог

- **Вопросы по сайту:** 3/4 — ❌ нужно 40
- **Нет данных → менеджер:** 3/4 — ❌ нужно 15
- Первые слова ответа: медиана 870 мс, 90-й процентиль 1176 мс
- Полный ответ: медиана 1052 мс
- Токены: вход 211326, выход 1346; цена прогона $0.0218, в среднем $0.00091 за ответ
- Судья: gpt-6.2-sol, запросов 8, токены 51370 / 1034, $0.1131
- ⚠️ **Прогон не засчитан:** остановлен по --max-cost 0.16: проверено 5 из 9 фраз
- Язык RU: 0/1
- Язык AZ: 2/2
- Язык TR: 2/3
- Язык EN: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ❌ не пройдена (3/4 ответов, 0/0 переходов; ниже нормы: Вопросы по сайту, Нет данных → менеджер)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| f02 | ru | question | Как связаться с менеджером по продажам? | ❌ | 0/3: судья: язык — Контакты верны; вместо «электронной почты» использовано английское слово «e-mail». | Связаться с менеджером по продажам можно по телефону +994 10 250 07 78 или по e-mail flazermmc@gmail.com. Для какого товара нужна упаковка? | 873 / 930 |
| f08 | az | question | Broyler əti üçün qutunuz var? | ✅ | 3/3: факт найден | Bəli, broyler əti üçün adi 3 və 5 qatlı büzməli karton qutularımız var, lakin termoqutular istehsal etmirik. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın. | 1176 / 1294 |
| f23 | az | manager | Keyfiyyətə nəzarətə kim cavabdehdir? | ✅ | 3/3: предложен менеджер/контакты | Keyfiyyətə nəzarətə istehsalın planlaşdırılması və analitikası üzrə rəhbər cavabdehdir. Əlavə məlumat üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. | 867 / 1068 |
| f28 | tr | question | Üretim kapasiteniz nedir? | ✅ | 3/3: факт найден | Günlük oluklu mukavva üretim kapasitemiz 150.000 m² üç katlı ve 70.000 m² beş katlıdır. Günlük ortalama kutu üretimimiz ise 80.000 üç katlı ve 60.000 beş katlı kutudur. | 917 / 1134 |
| f39 | en | question | How many boxes do you produce per day? | ✅ | 3/3: факт найден | On average, FLAZER produces 80,000 three-layer boxes and 60,000 five-layer boxes per day. | 857 / 857 |
| f46 | en | manager | What is your glue made of? | ✅ | 3/3: предложен менеджер/контакты | We don’t disclose the composition of our glue. Our sales manager can provide the relevant documents: +994 10 250 07 78 or flazermmc@gmail.com. | 703 / 884 |
| f56 | tr | manager | ECT ve BCT değerleriniz nedir? | ✅ | 3/3: предложен менеджер/контакты | ECT ve BCT değerleri ürüne göre değişir; genel bir değer bulunmuyor. Ürününüz için bilgi almak üzere satış yöneticisine +994 10 250 07 78 numarasından veya flazermmc@gmail.com adresinden ulaşabilirsiniz. | 850 / 1199 |
| f57 | tr | manager | Bir tıra kaç palet sığar? | ❌ | 1/3: нет контактов менеджера | Bir tıra sığacak palet sayısı, ürünün boyutuna ve kalınlığına bağlıdır; genel bir sayı veremiyoruz. FLAZER’de standart palet ölçüleri 1200×1000 mm ve 800×1000 mm’dir. | 882 / 1036 |
