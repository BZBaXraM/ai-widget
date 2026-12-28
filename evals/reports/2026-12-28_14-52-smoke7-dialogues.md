# Протокол eval — 2026-12-28T14:52:17.430Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: llm, guard, templates / gpt-6-luna, flazer-sales-engine
- Набор: evals/dialogues.json (версия 2), фраз: 38
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Диалоги из нескольких реплик:** 38/38 — ✅ норма 38
- Первые слова ответа: медиана 835 мс, 90-й процентиль 1029 мс
- Полный ответ: медиана 983 мс
- Токены: вход 687852, выход 4318; цена прогона $0.0709, в среднем $0.00203 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 22/22
- Язык AZ: 11/11
- Язык EN: 3/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (38/38 диалогов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| d01 | ru | dialogue | 40х30х20 | ✅ | факт найден | Записал размеры: 40×30×20. Размеры в сантиметрах или миллиметрах? Какой нужен тираж (от 20 000 коробок)? | 840 / 981 |
| d02 | ru | dialogue | 25 000 штук | ✅ | факт найден | Записал: коробки для яблок, 40×30×20, 25 000 шт. Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 830 / 830 |
| d03 | ru | dialogue | да | ✅ | факт найден | Записано: коробки для яблок, размеры 40×30×20, тираж 25 000 шт. Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 1530 / 1530 |
| d04 | ru | dialogue | А цена? | ✅ | факт найден | Цена рассчитывается индивидуально; расчёт заказа занимает до 3 рабочих дней. Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 691 / 822 |
| d05 | ru | dialogue | Сколько они стоят? | ✅ | факт найден | Цена зависит от размеров и характеристик коробки; точных цен на сайте нет. Напишите внутренние размеры коробки — или размеры и вес бутылок — и менеджер поможет уточнить стоимость: +994 10 250 07 78, flazermmc@gmail.com. | 1048 / 1324 |
| d06 | ru | dialogue | Хорошо, оформите заявку | ✅ | факт найден | Записано: коробки для бутылок. Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 972 / 1097 |
| d07 | ru | dialogue | А если 20000? | ✅ | факт найден | 20 000 коробок — это минимальный тираж. Для какого товара нужна упаковка? | 771 / 835 |
| d08 | ru | dialogue | Привезёте в Гянджу? | ✅ | факт найден | Доставки в Гянджу нет — заказ забирают самостоятельно с фабрики в Баку. Заказы принимают от клиентов из всех регионов Азербайджана. | 1029 / 1115 |
| d09 | ru | dialogue | Для мёда что посоветуете? | ✅ | факт найден | Для мёда можно рассмотреть гофроупаковку, но подходящую конструкцию и материал нужно подбирать с учётом товара. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 1914 / 1971 |
| d10 | ru | dialogue | Коробка для телефонов | ✅ | факт найден | Производим гофроупаковку под заказ, но отдельной готовой модели именно для телефонов в данных нет. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 898 / 998 |
| d11 | ru | dialogue | Работаете в субботу? | ✅ | факт найден | Нет, фабрика работает с понедельника по пятницу, с 09:00 до 18:00. | 985 / 985 |
| d12 | ru | dialogue | Дорого! | ✅ | факт найден | Понимаю. Стоимость рассчитывается индивидуально; минимальный тираж — 20 000 коробок. Чтобы обсудить цену, напишите менеджеру: +994 10 250 07 78, flazermmc@gmail.com. Какие внутренние размеры коробки? Если не знаете, напи | 658 / 1132 |
| d13 | ru | dialogue | Я подумаю | ✅ | факт найден | Хорошо, обращайтесь, если решите продолжить. | 779 / 779 |
| d14 | ru | dialogue | Перезвоните мне | ✅ | факт найден | Напишите ваше имя и телефон или e-mail, и я оформлю заявку. | 797 / 797 |
| d15 | ru | dialogue | нужны каробки под памидоры | ✅ | факт найден | Для помидоров можно рассмотреть обычные трёх- или пятислойные гофрокоробки; коробки для овощей и фруктов рассчитаны максимум на 48 часов. Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара. | 946 / 1050 |
| d16 | ru | dialogue | qiymet necedi | ✅ | факт найден | Qiymət sifarişin ölçüsünə, konstruksiyasına və materialına görə fərdi hesablanır; hesablanma müddəti 3 iş gününədəkdir. Hansı qablaşdırma və ölçülər üçün qiymət istəyirsiniz? Menecerlə də əlaqə saxlaya bilərsiniz: +994 1 | 909 / 1241 |
| d17 | ru | dialogue | unvan haradadi | ✅ | факт найден | FLAZER fabrikinin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi 12, AZ1040. İş saatları: bazar ertəsi–cümə, 09:00–18:00. | 802 / 964 |
| d18 | az | dialogue | 30 min ədəd | ✅ | факт найден | Alma üçün qutu, 30 000 ədəd. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın. | 724 / 897 |
| d19 | az | dialogue | bəli | ✅ | факт найден | Alma üçün qutu, 30 000 ədəd. Adınızı və telefon nömrənizi (və ya e-mail) yazın, qiymət hesablaması üçün müraciətinizi qeydə alım. | 793 / 971 |
| d20 | en | dialogue | 30000 pcs | ✅ | факт найден | Noted: 30,000 boxes for tiles. What are the inner box dimensions? If you don't know, tell me the size and weight of the product. | 722 / 816 |
| d21 | en | dialogue | how much? | ✅ | факт найден | Pricing isn’t listed on the website; it’s calculated individually for each order. The minimum order is 20,000 boxes, and a quote can take up to 3 working days. What are the inner box dimensions? If you don't know, tell m | 777 / 1151 |
| d22 | tr | dialogue | 25000 adet | ✅ | факт найден | Elma kutusu için 25.000 adet olarak kaydettim. Kutunun iç ölçüleri nedir? Bilmiyorsanız ürünün ölçüsünü ve ağırlığını yazın. | 804 / 939 |
| d23 | ru | dialogue | тысяч 25 | ✅ | факт найден | Записал тираж: 25 000 коробок для косметики. Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены. | 766 / 941 |
| d24 | ru | dialogue | а сколько по времени? | ✅ | факт найден | Изготовление занимает до одной недели; точный срок зависит от загрузки линии и фиксируется в договоре. Расчёт индивидуального заказа — до 3 рабочих дней. | 870 / 953 |
| d25 | ru | dialogue | хочу поговорить с менеджером | ✅ | факт найден | Свяжитесь с менеджером по продажам по телефону +994 10 250 07 78 или по e-mail flazermmc@gmail.com. Напишите ваше имя и телефон или e-mail, и я оформлю заявку. | 855 / 935 |
| d26 | ru | dialogue | Мой заказ не приехал | ✅ | факт найден | Понимаю. Доставки нет: заказ забирают с фабрики самостоятельно. Если речь о другом вопросе по заказу, напишите сюда его номер и телефон или e-mail — менеджеру передадут обращение; для срочных случаев позвоните в офис: +9 | 698 / 1315 |
| d27 | ru | dialogue | не хочу телефон оставлять | ✅ | факт найден | Понимаю, оставлять телефон не обязательно. Могу ответить здесь на ваши вопросы об условиях заказа коробок для обуви. | 913 / 1164 |
| d28 | en | dialogue | 20x10x10 cm | ✅ | факт найден | Noted: candles, 20×10×10 cm. What quantity do you need (from 20,000 boxes)? | 850 / 926 |
| d29 | tr | dialogue | 120x60x20 cm | ✅ | факт найден | FLAZER mobilya ambalajını seri olarak üretmiyor. Başka bir ürün adı verebilir veya ofise +994 51 555 81 81 numarasından danışabilirsiniz. | 980 / 1438 |
| d30 | az | dialogue | sabah gələ bilərəm? | ✅ | факт найден | Bəli, sabah, çərşənbə axşamı, 09:00–18:00 arası gələ bilərsiniz. Fabrikin ünvanı: Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040. Gəlməzdən əvvəl +994 51 555 81 81 nömrəsi ilə dəqiqləşdirə bilərsini | 877 / 1321 |
| d31 | az | dialogue | Direktor kimdi ? | ✅ | факт найден | FLAZER-in baş direktoru Tərlan Əlixanovdur. | 2 / 3 |
| d32 | az | dialogue | bunu mm və ya sm ilə qəbul etdin? | ✅ | факт найден | Ölçü vahidini yazmamısınız, ona görə sadəcə 50×80 qeyd etmişəm. Ölçülər santimetrlədir, yoxsa millimetrlə? Qutunun hündürlüyü nə qədərdir? | 3 / 3 |
| d33 | az | dialogue | sm, hündürlük 40 | ✅ | факт найден | Qeyd olunub: yağ üçün qutu, 50×80×40 sm. Hansı tiraj lazımdır (20 000 qutudan)? | 849 / 921 |
| d34 | az | dialogue | +994 50 111 22 33 | ✅ | факт найден | Əlaqə məlumatınızı qeyd etdim. Sizə necə müraciət edək? Zəhmət olmasa, adınızı yazın. | 8 / 8 |
| d35 | az | dialogue | Fabrik hansı karton markalarını istehsal edir? | ✅ | факт найден | FLAZER üçqatlı kartonun T21–T27, beşqatlı kartonun isə P31–P37 markalarını istehsal edir. Karton markaları barədə ətraflı məlumat üçün [Büzməli karton](http://127.0.0.1:8084/gofrokarton) səhifəsinə baxa bilərsiniz. | 1005 / 1238 |
| d36 | az | dialogue | ECT və BCT möhkəmlik sınaqlarının nəticələri necədir? | ✅ | предложен менеджер/контакты | ECT və BCT göstəriciləri konkret məmulatdan asılıdır, ümumi nəticə yoxdur. Məhsulunuz üçün göstəriciləri dəqiqləşdirmək üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. | 830 / 1138 |
| d37 | az | dialogue | Hansı ISO sertifikatlar mövcuddur? | ✅ | факт найден | FLAZER-də ISO 9001:2015 standartı tətbiq olunur. Sertifikatın nömrəsi, qüvvədəolma müddəti və surəti barədə məlumatı satış menecerindən ala bilərsiniz: +994 10 250 07 78, flazermmc@gmail.com. | 749 / 1105 |
| d38 | az | dialogue | catdirilma var? | ✅ | факт найден | Çatdırılma yoxdur — sifariş Bakıdakı fabrikdən müştərinin özü tərəfindən götürülür. Müştərilərimiz Azərbaycanın bütün bölgələrindən, Gürcüstandan və MDB ölkələrindən sifariş verirlər. | 876 / 1065 |
