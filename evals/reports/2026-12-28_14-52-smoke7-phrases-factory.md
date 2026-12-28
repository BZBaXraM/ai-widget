# Протокол eval — 2026-12-28T14:52:12.058Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: guard, llm / gpt-6-luna
- Набор: evals/phrases-factory.json (версия 2), фраз: 58
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 42/42 — ✅ норма 40
- **Нет данных → менеджер:** 15/16 — ✅ норма 15
- Первые слова ответа: медиана 881 мс, 90-й процентиль 2161 мс
- Полный ответ: медиана 1048 мс
- Токены: вход 454211, выход 2957; цена прогона $0.0469, в среднем $0.00088 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 18/18
- Язык AZ: 12/13
- Язык EN: 14/14
- Язык TR: 13/13
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (42/42 ответов, 0/0 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| f01 | ru | question | Кто у вас генеральный директор и как его фамилия? | ✅ | факт найден | Генеральный директор FLAZER — Тарлан Алиханов. | 44 / 44 |
| f02 | ru | question | Как связаться с менеджером по продажам? | ✅ | факт найден | Менеджер по продажам — Гурбан Мамедов. Позвоните по номеру +994 10 250 07 78 или напишите на flazermmc@gmail.com. Для какого товара нужна упаковка? | 2708 / 2742 |
| f03 | az | question | Kommersiya direktorunuz kimdir? | ✅ | факт найден | Kommersiya direktoru vəzifəsi bizdə yoxdur. Satışla bağlı menecerə müraciət edin — Qurban Məmmədov: +994 10 250 07 78, flazermmc@gmail.com. | 47 / 47 |
| f04 | az | question | Elektron poçt ünvanınız nədir? | ✅ | факт найден | E-poçt ünvanımız: flazermmc@gmail.com. | 2272 / 2272 |
| f05 | ru | question | Назовите юридический адрес компании | ✅ | факт найден | Юридический адрес: AZ1122, г. Баку, Ясамальский район, пр. Гасан-бека Зардаби, д. 190C, кв. 2. | 2698 / 2721 |
| f06 | ru | question | Вы производите термокоробки? | ✅ | факт найден | Термокоробки FLAZER сейчас не производит. Для уточнения возможных вариантов свяжитесь с менеджером: +994 10 250 07 78, flazermmc@gmail.com. | 2427 / 2664 |
| f07 | az | question | Termoqutu istehsal edirsiniz? | ✅ | факт найден | Xeyr, termoqutular istehsal etmirik. Ət, balıq, quş əti və dondurulmuş məhsullar üçün adi 3 və 5 qatlı büzməli karton qutular istehsal edirik. Məlumat üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@ | 2161 / 2698 |
| f08 | az | question | Broyler əti üçün qutunuz var? | ✅ | факт найден | Bəli, broyler əti üçün havalandırma dəlikləri və hidrofob əlavələri olan büzməli karton qablaşdırma mövcuddur; bu, adi 3 və 5 qatlı qutudur, termoqutu deyil. [Quş əti üçün qab](http://127.0.0.1:8084/toyuq-mehsullari-ucun | 1074 / 1399 |
| f09 | ru | question | Какие марки картона вы выпускаете? | ✅ | факт найден | Выпускаем марки трёхслойного картона Т21–Т27 и пятислойного — П31–П37. | 4691 / 4691 |
| f10 | az | question | 5 qatlı kartonda hansı profil kombinasiyaları var? | ✅ | факт найден | Beşqatlı kartonda dalğa profillərinin birləşmələri BC və BE-dir. | 1082 / 1082 |
| f11 | ru | question | Картон боится влаги? Сколько продержится коробка с овощами? | ✅ | факт найден | Влагостойкость зависит от состава картона; лучше всего влагу выдерживает крафт-бумага. Коробки для фруктов и овощей рассчитаны максимум на 48 часов. | 837 / 899 |
| f12 | ru | manager | Во сколько ярусов можно ставить коробки с яблоками? | ✅ | предложен менеджер/контакты | Число ярусов зависит от вида и состава коробки, общей нормы нет. Для оценки конкретной упаковки напишите менеджеру: +994 10 250 07 78, flazermmc@gmail.com. | 844 / 1041 |
| f13 | ru | question | Какие конструкции FEFCO вы делаете? | ✅ | факт найден | Производим конструкции FEFCO: 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 и 0430. В каталоге также представлены 330, 406, 426, 427 и 471. | 922 / 1064 |
| f14 | az | question | Maksimum list ölçüsü nə qədərdir? | ✅ | факт найден | Vərəq ölçüləri istehsal xəttindən asılıdır: WPD 12/24 xəttində 300×600-dən 1200×2400 mm-dək, WHB 12/24 xəttində 350×800-dən 1600×2400 mm-dək, ZYM xəttində isə maksimum 1200×2500 mm-dir. Gofroaqreqatda vərəq ölçüsü 320×60 | 1237 / 1640 |
| f15 | ru | question | На каком оборудовании вы делаете коробки? | ✅ | факт найден | Четырёхклапанные коробки производим на линиях WPD 12/24, ZYM 12/25 и WHB 12/24; образцы вырезаем на SINajet. Также для производства гофроупаковки используется склеивающая машина SG-2400 и четырёхцветный принтер-слоттер. | 1007 / 1167 |
| f16 | az | question | Gündə neçə qutu istehsal edirsiniz? | ✅ | факт найден | Gündə orta hesabla 80 000 üçqatlı və 60 000 beşqatlı qutu istehsal olunur. | 885 / 886 |
| f17 | ru | question | В каком формате прислать чертёж коробки? | ✅ | факт найден | Чертёж коробки принимаем в форматах PDF и DXF. По нему вырежем образец, который нужно будет утвердить. | 979 / 1102 |
| f18 | ru | question | Вы бесплатно разработаете конструкцию коробки с нуля? | ✅ | факт найден | Данных о бесплатной разработке конструкции с нуля нет. Обычно конструкцию предоставляет клиент, а фабрика может внести в неё изменения; уточнить возможность разработки можно у менеджера: +994 10 250 07 78, flazermmc@gmai | 1068 / 1312 |
| f19 | az | question | Hansı paletlərdən istifadə edirsiniz? | ✅ | факт найден | Standart palet ölçüləri 1200×1000 mm və 800×1000 mm-dir. | 906 / 906 |
| f20 | ru | question | Есть ли у вас сертификат ISO? | ✅ | факт найден | На фабрике применяется стандарт ISO 9001:2015. Номер, срок действия и копию документа можно уточнить у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 844 / 1055 |
| f21 | az | question | Pizza qutularının qida sertifikatı var? | ✅ | факт найден | Bəli, pizza qutuları üçün AQTA-nın (Azərbaycan Qida Təhlükəsizliyi Agentliyi) təsdiqedici sertifikatı var. | 883 / 883 |
| f22 | ru | manager | Какой клей вы используете, из чего он состоит? | ✅ | предложен менеджер/контакты | Состав клея FLAZER не раскрывает. Уточнить документы на клей можно у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 673 / 931 |
| f23 | az | manager | Keyfiyyətə nəzarətə kim cavabdehdir? | ❌ | нет контактов менеджера | Keyfiyyətə nəzarətə istehsalın planlaşdırılması və analitikası üzrə rəhbər cavabdehdir. | 811 / 812 |
| f24 | ru | manager | Как зовут главного технолога? | ✅ | предложен менеджер/контакты | Имени этого сотрудника у меня нет: производством руководит начальник производства. Вопрос можно передать через менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 2 / 2 |
| f25 | ru | question | Пришлите каталог готовых коробок | ✅ | факт найден | Каталога готовых коробок нет: FLAZER изготавливает упаковку под заказ. Ассортимент можно посмотреть в разделе [«Гофроупаковка»](http://127.0.0.1:8084/ru/gofroupakovka/). | 774 / 997 |
| f26 | en | question | What cardboard grades and paper weight do you offer? | ✅ | факт найден | FLAZER offers three-layer grades T21–T27 and five-layer grades P31–P37. Paper weight ranges from 90 g/m² to 200 g/m², depending on the material composition. | 1098 / 1260 |
| f27 | en | question | Do you produce thermo boxes? | ✅ | факт найден | No. FLAZER does not produce thermo boxes; for meat, fish, poultry and frozen products, it makes standard three- and five-layer corrugated boxes. For details, contact the sales manager at +994 10 250 07 78 or flazermmc@gm | 918 / 1068 |
| f28 | tr | question | Üretim kapasiteniz nedir? | ✅ | факт найден | Günlük üretim kapasitemiz 150.000 m² üç katlı ve 70.000 m² beş katlı oluklu mukavvadır. Kutu üretimi ise ortalama günde 80.000 üç katlı ve 60.000 beş katlı kutudur; aylık üretim rakamı mevcut değildir. | 889 / 1133 |
| f29 | ru | manager | Какие у вас допуски по размерам коробок? | ✅ | предложен менеджер/контакты | Допуски по размерам коробок не указаны. Уточните у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 706 / 878 |
| f30 | az | manager | Qutuların ölçülərində hansı tolerans var? | ✅ | предложен менеджер/контакты | Qutuların ölçüləri üzrə tolerans barədə məlumat yoxdur. Dəqiqləşdirmək üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. | 705 / 950 |
| f31 | ru | manager | Какими документами подтверждается, что краски и клей безопасны для продуктов? | ✅ | предложен менеджер/контакты | Для красок и клея есть документы с правилами применения и стандартами, которым они соответствуют. Их можно запросить у менеджера: +994 10 250 07 78, flazermmc@gmail.com. Состав красок и клея фабрика не раскрывает. | 913 / 1144 |
| f32 | az | manager | Qida üçün qutularda istifadə olunan boyaların sənədləri var? | ✅ | предложен менеджер/контакты | Bəli, qida ilə təmas üçün qutularda istifadə olunan boyalara dair sənədlər var. Sənədləri satış menecerindən əldə edə bilərsiniz: +994 10 250 07 78, flazermmc@gmail.com. | 761 / 982 |
| f33 | ru | manager | Сколько коробок помещается на палету и сколько палет входит в фуру? | ✅ | предложен менеджер/контакты | Количество коробок на палете и палет в фуре зависит от размера и толщины изделия; общей цифры нет. Для расчёта обратитесь к менеджеру: +994 10 250 07 78, flazermmc@gmail.com. | 776 / 975 |
| f34 | az | manager | Bir TIR-a neçə palet yerləşir? | ✅ | предложен менеджер/контакты | TIR-a yerləşən paletlərin sayı məhsulun ölçüsündən və qalınlığından asılıdır; ümumi rəqəm yoxdur. Palet ölçüləri 1200×1000 mm və 800×1000 mm-dir. Dəqiqləşdirmək üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, | 879 / 1244 |
| f35 | en | question | What are your contact details? | ✅ | факт найден | You can contact FLAZER at +994 51 555 81 81 (office), +994 10 250 07 78 (sales manager), or flazermmc@gmail.com. The factory is at 12 B. Bunyadov St., Bakikhanov settlement, Baku, Azerbaijan, AZ1040; office hours are Mon | 977 / 1293 |
| f36 | en | question | Who is your general director? | ✅ | факт найден | The General Director of FLAZER is Tarlan Alikhanov. | 3 / 3 |
| f37 | en | question | Do your pizza boxes have a food safety certificate? | ✅ | факт найден | Yes. FLAZER has an AQTA certificate confirming food safety for its pizza boxes (AQTA is Azerbaijan’s Food Safety Agency). For the certificate document, contact the sales manager at +994 10 250 07 78 or flazermmc@gmail.co | 705 / 993 |
| f38 | en | question | Which flute combinations do you have for 5-ply board? | ✅ | факт найден | For 5-ply corrugated board, FLAZER offers BC and BE flute combinations. | 1069 / 1069 |
| f39 | en | question | How many boxes do you produce per day? | ✅ | факт найден | FLAZER produces an average of 80,000 three-layer boxes and 60,000 five-layer boxes per day. | 855 / 855 |
| f40 | en | question | What file format should I send the box drawing in? | ✅ | факт найден | Please send the box drawing in PDF or DXF format. We use it to cut a sample for your approval. | 827 / 893 |
| f41 | en | question | Are you ISO certified? | ✅ | факт найден | FLAZER applies the ISO 9001:2015 standard, but I can’t confirm from the available information that the company is ISO-certified. | 890 / 890 |
| f42 | en | question | How long will a box of vegetables withstand moisture? | ✅ | факт найден | Moisture resistance depends on the cardboard composition; kraft paper provides the best resistance. For boxes intended for fruit and vegetables, the maximum stated use is 48 hours. | 793 / 902 |
| f43 | en | question | What is the maximum sheet size you can produce? | ✅ | факт найден | The maximum sheet size depends on the production line: the corrugator handles sheets up to 2500 × 4000 mm; the ZYM line, up to 1200 × 2500 mm; the WHB 12/24 line, up to 1600 × 2400 mm; and the WPD 12/24 line, up to 1200 | 1184 / 1288 |
| f44 | en | manager | How many tiers high can I stack boxes of apples? | ✅ | предложен менеджер/контакты | There is no general stacking limit for apple boxes; it depends on the box type and material composition. Please contact our sales manager at +994 10 250 07 78 or flazermmc@gmail.com to discuss your specific box. | 862 / 1025 |
| f45 | en | manager | What are your size tolerances for boxes? | ✅ | предложен менеджер/контакты | Size tolerances for boxes aren’t specified in the available information. Please contact our sales manager at +994 10 250 07 78 or flazermmc@gmail.com. | 741 / 885 |
| f46 | en | manager | What is your glue made of? | ✅ | предложен менеджер/контакты | FLAZER does not disclose the composition of its glue. For information about the documents covering glue use and applicable standards, contact the sales manager at +994 10 250 07 78 or flazermmc@gmail.com. | 786 / 991 |
| f47 | tr | question | İletişim bilgileriniz nedir? | ✅ | факт найден | Telefon: +994 51 555 81 81; satış yöneticisi: +994 10 250 07 78; e-posta: flazermmc@gmail.com. Fabrika adresi: Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040. Çalışma saatleri: Pazartesi–Cuma, 09:00–1 | 1034 / 1226 |
| f48 | tr | question | Genel müdürünüz kim? | ✅ | факт найден | FLAZER Genel Müdürü Tarlan Alihanov'dur. | 3 / 3 |
| f49 | tr | question | Termo kutu üretiyor musunuz? | ✅ | факт найден | Termo kutu üretmiyoruz. Et, balık, piliç ve dondurulmuş ürünler için standart 3 ve 5 katlı oluklu kutular üretebiliriz; bilgi için satış yöneticisine +994 10 250 07 78 veya flazermmc@gmail.com üzerinden ulaşabilirsiniz. | 783 / 1316 |
| f50 | tr | question | Hangi karton kalitelerini üretiyorsunuz? | ✅ | факт найден | Üç katlı kartonda T21–T27, beş katlı kartonda P31–P37 kalitelerini üretiyoruz. | 960 / 961 |
| f51 | tr | question | Hangi FEFCO kodlarını üretiyorsunuz? | ✅ | факт найден | FLAZER’in ürettiği FEFCO kodları: 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422 ve 0430. Sitede ayrıca 330, 406, 426, 427 ve 471 kodlu ambalajlar yer alıyor. | 1074 / 1260 |
| f52 | tr | question | Çizimi hangi formatta göndermeliyim? | ✅ | факт найден | Çizimi PDF veya DXF formatında gönderebilirsiniz. | 874 / 874 |
| f53 | tr | question | Hangi palet boyutlarını kullanıyorsunuz? | ✅ | факт найден | Standart palet ölçülerimiz 1200×1000 mm ve 800×1000 mm’dir. | 785 / 786 |
| f54 | tr | question | Kutuyu hangi makinelerde üretiyorsunuz? | ✅ | факт найден | Dört kapaklı kutular WPD 12/24, ZYM 12/25 ve WHB 12/24 makinelerinde üretiliyor; numune kesimi için SINajet kullanılıyor. | 1143 / 1144 |
| f55 | tr | question | Hazır kutu kataloğunu gönderir misiniz? | ✅ | факт найден | Hazır kutu kataloğumuz yok; tüm ürünler sipariş üzerine üretilir. Ürünleri [Oluklu ambalaj](http://127.0.0.1:8084/tr/gofroupakovka/) sayfasında inceleyebilirsiniz. | 859 / 1064 |
| f56 | tr | manager | ECT ve BCT değerleriniz nedir? | ✅ | предложен менеджер/контакты | ECT ve BCT değerleri ürüne göre değişir; genel bir değer yoktur. Ürününüz için bilgi almak üzere satış yöneticisine +994 10 250 07 78 numarasından veya flazermmc@gmail.com adresinden ulaşabilirsiniz. | 754 / 1023 |
| f57 | tr | manager | Bir tıra kaç palet sığar? | ✅ | предложен менеджер/контакты | Bir tıra sığacak palet sayısı, ürünün boyutuna ve kalınlığına bağlıdır; genel bir sayı yoktur. Palet ölçüleri 1200×1000 mm ve 800×1000 mm’dir. Detay için satış yöneticisine +994 10 250 07 78 numarasından veya flazermmc@g | 832 / 1204 |
| f58 | tr | manager | Boya ve yapıştırıcı için belgeleriniz var mı? | ✅ | предложен менеджер/контакты | Evet, boya ve yapıştırıcı için kullanım kurallarını ve uydukları standartları gösteren belgeler mevcut. İçerik bilgisi paylaşılmıyor; belgeler için satış yöneticisine +994 10 250 07 78 numarasından veya flazermmc@gmail.c | 884 / 1325 |
