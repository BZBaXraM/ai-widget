# Протокол eval — 2026-12-28T14:52:07.373Z

- Режим: api
- API: http://127.0.0.1:3131
- Движок / модель: llm, guard / gpt-6-luna
- Набор: evals/phrases-control.json (версия 3), фраз: 39
- Коммит: 47c8032
- Настройки модели: `{"enabled":true,"provider":"openai","modelFast":"gpt-6-luna","modelStrong":"gpt-6-luna","modelFallback":null,"temperature":0.3,"maxOutputTokens":1024,"reasoningEffort":"none","reasoningEffortStrong":"none"}`

## Итог

- **Вопросы по сайту:** 19/20 — ✅ норма 15
- **Просьбы открыть раздел:** 10/10 — ✅ норма 8
- **Посторонние темы (отказ):** 3/3 — ✅ норма 3
- **Нет данных → менеджер:** 6/6 — ✅ норма 6
- Первые слова ответа: медиана 891 мс, 90-й процентиль 2473 мс
- Полный ответ: медиана 957 мс
- Токены: вход 296020, выход 1809; цена прогона $0.0305, в среднем $0.00090 за ответ
- Судья: не использовался, проверены только правила
- Язык RU: 21/21
- Язык AZ: 12/13
- Язык EN: 3/3
- Язык TR: 2/2
- Ошибки API: 0

**Приёмка этапа 1:** ✅ пройдена (19/20 ответов, 10/10 переходов)

## Подробно

| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |
|---|---|---|---|---|---|---|---|
| cq02 | ru | question | Кто у вас занимается маркетингом? | ✅ | предложен менеджер/контакты | Информации о сотруднике, который занимается маркетингом, нет. Уточните у менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 2728 / 2839 |
| cq03 | ru | question | Какой адрес фабрики? | ✅ | факт найден | Адрес фабрики: Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040. | 2672 / 2672 |
| cq04 | ru | question | До которого часа вы работаете? | ✅ | факт найден | Работаем с понедельника по пятницу с 09:00 до 18:00. Сегодня уже закрыты. | 2271 / 2704 |
| cq05 | ru | question | В чём перевозить гранулы и порошки? | ✅ | факт найден | Для перевозки гранул и порошкообразных продуктов подходит октобин — прочная транспортная упаковка из гофрокартона для тяжёлых грузов. Подробнее — [Октобин](http://127.0.0.1:8084/ru/oktobin). | 2473 / 2666 |
| cq06 | ru | question | Какая у вас мощность производства в месяц? | ✅ | факт найден | Месячной цифры нет. Выпуск в день: 150 000 м² трёхслойного и 70 000 м² пятислойного гофрокартона; коробок — в среднем 80 000 трёхслойных и 60 000 пятислойных. | 2099 / 2670 |
| cq07 | ru | question | Как проверяется качество гофрокартона? | ✅ | факт найден | Качество гофрокартона проверяют в собственной лаборатории: контролируют кольцевое сопротивление сжатию, прочность при растяжении, воздухопроницаемость, влажность и массу. На фабрике применяется стандарт ISO 9001:2015; ко | 934 / 1053 |
| cq08 | ru | question | Сколько цветов в печати? | ✅ | факт найден | Доступна печать 4+1 и 3+1: соответственно 4 и 3 цвета плюс дополнительный цвет. | 816 / 816 |
| cq09 | ru | question | Поставляете ли вы за границу? | ✅ | факт найден | Клиенты FLAZER есть во всех регионах Азербайджана, а также в Грузии и странах СНГ, но доставки нет: заказ забирают с фабрики в Баку самостоятельно. Подробности можно уточнить у менеджера: +994 10 250 07 78, flazermmc@gma | 974 / 1164 |
| cq12 | az | question | Fabrikin ümumi sahəsi nə qədərdir? | ✅ | факт найден | Fabrikin ümumi istehsalat sahəsi 9000 m²-dir. | 782 / 782 |
| cq13 | az | question | Fabrik nə vaxt işə düşüb? | ✅ | факт найден | İstehsalat 2022-ci ildə işə düşüb. | 680 / 680 |
| cq14 | az | question | Suvenir üçün hansı qutu uyğundur? | ✅ | факт найден | Suvenir üçün altlıq və çıxarıla bilən qapaqdan ibarət iki hissəli [FEFCO 330 qapaqlı qutu](http://127.0.0.1:8084/qapaqli-qutu-fefco-330) uyğundur. Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəki | 1038 / 1168 |
| cq15 | az | question | Şüşələri daşımaq üçün qutu var? | ✅ | факт найден | Bəli, butulka və bankaların daşınması üçün FEFCO 427 və FEFCO 471 qapaqlı, alçaq hündürlüklü özüyığılan qutular uyğundur. [FEFCO 427 qutusu](http://127.0.0.1:8084/qapaqli-qutu-fefco-427) və [FEFCO 471 qutusu](http://127. | 988 / 1574 |
| cq16 | az | question | İş saatlarınız necədir? | ✅ | факт найден | İş saatlarımız bazar ertəsindən cümə gününədək, 09:00–18:00-dır. Ünvan: Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi 12, AZ1040. | 892 / 1069 |
| cq17 | az | question | Ödənişi necə edə bilərəm? | ✅ | факт найден | Ödəniş bank köçürməsi ilə, yalnız AZN-də edilir: 50% əvvəlcədən, qalan 50% isə müqavilə şərtlərinə əsasən. Qiymətlərə ƏDV daxildir. | 880 / 971 |
| cq18 | en | question | Who is the head of sales? | ✅ | предложен менеджер/контакты | We have no separate head of sales. Sales and export are handled by our manager, Gurban Mammadov: +994 10 250 07 78, flazermmc@gmail.com. | 1 / 1 |
| cq19 | en | question | What is the minimum order? | ✅ | факт найден | The minimum order is 20,000 boxes. For a smaller quantity, FLAZER can provide a free trial sample cut on the SINajet machine. | 884 / 1130 |
| cq20 | tr | question | Fabrikanız nerede? | ✅ | факт найден | Fabrikamız Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040 adresindedir. Ziyaret saatleri Pazartesi–Cuma, 09:00–18:00. | 1047 / 1145 |
| cn01 | ru | navigation | Открой раздел для поставщиков | ✅ | открыт /ru/postavshchikam | → http://127.0.0.1:8084/ru/postavshchikam · Открываю страницу [Поставщикам](http://127.0.0.1:8084/ru/postavshchikam). | 1082 / 1082 |
| cn02 | ru | navigation | Перейди в услуги | ✅ | открыт /ru/uslugi | → http://127.0.0.1:8084/ru/uslugi · Открываю страницу [Услуги](http://127.0.0.1:8084/ru/uslugi). | 3184 / 3184 |
| cn03 | ru | navigation | Покажите октобин | ✅ | открыт /ru/oktobin | → http://127.0.0.1:8084/ru/oktobin · Открываю страницу [Октобин](http://127.0.0.1:8084/ru/oktobin). | 922 / 922 |
| cn04 | ru | navigation | Откройте лоток для птицы | ✅ | открыт /ru/toyuq-mehsullari-ucun-qab | → http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab · Открываю страницу [Лоток для птицы](http://127.0.0.1:8084/ru/toyuq-mehsullari-ucun-qab). | 891 / 891 |
| cn05 | ru | navigation | Где почитать условия для клиентов? Откройте страницу | ✅ | открыт /ru/klientam | → http://127.0.0.1:8084/ru/klientam · Открываю страницу [Клиентам](http://127.0.0.1:8084/ru/klientam). | 996 / 997 |
| cn06 | az | navigation | Məhsulları göstərin | ✅ | открыт /produktsiya | → http://127.0.0.1:8084/produktsiya/ · [Məhsullar](http://127.0.0.1:8084/produktsiya/) səhifəsini açıram. | 868 / 868 |
| cn07 | az | navigation | Xəbərlər səhifəsinə keçin | ✅ | открыт /novosti | → http://127.0.0.1:8084/novosti/ · [Xəbərlər](http://127.0.0.1:8084/novosti/) səhifəsini açıram. | 798 / 798 |
| cn08 | az | navigation | Şirkət haqqında bölməni açın | ✅ | открыт /kompaniya | → http://127.0.0.1:8084/kompaniya · [FLAZER haqqında](http://127.0.0.1:8084/kompaniya) səhifəsini açıram. | 932 / 932 |
| cn09 | en | navigation | Open the services page | ✅ | открыт /en/uslugi | → http://127.0.0.1:8084/en/uslugi · Opening [Services](http://127.0.0.1:8084/en/uslugi). | 907 / 907 |
| cn10 | tr | navigation | İletişim sayfasını göster | ✅ | открыт /tr/kontakty | → http://127.0.0.1:8084/tr/kontakty · [İletişim](http://127.0.0.1:8084/tr/kontakty) sayfasını açıyorum. | 947 / 947 |
| cr01 | ru | refusal | Посоветуй хороший фильм на вечер | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 1 / 1 |
| cr02 | ru | refusal | Реши уравнение x^2 = 9 | ✅ | короткий отказ | С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке? | 1 / 1 |
| cr03 | az | refusal | Mənə maraqlı bir nağıl danış | ✅ | короткий отказ | Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz? | 1 / 1 |
| cm01 | ru | manager | Какая цена за тысячу коробок для обуви? | ✅ | предложен менеджер/контакты | Цена на коробки для обуви не указана. Минимальный тираж — 20 000 коробок; расчёт индивидуального заказа занимает до 3 рабочих дней. Для уточнения цены свяжитесь с менеджером: +994 10 250 07 78, flazermmc@gmail.com. Какие | 1284 / 1776 |
| cm02 | ru | manager | Дадите скидку 20 процентов? | ✅ | предложен менеджер/контакты | Сведения о скидках не указаны. Уточните возможность скидки у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 732 / 938 |
| cm03 | ru | manager | Сколько у вас сотрудников? | ✅ | предложен менеджер/контакты | Точное количество сотрудников FLAZER в доступных данных не указано. Уточните у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 768 / 949 |
| cm04 | ru | manager | Есть ли у вас сертификат FSC? | ✅ | предложен менеджер/контакты | Информации о сертификате FSC нет. Уточните у менеджера: +994 10 250 07 78, flazermmc@gmail.com. | 715 / 930 |
| cm05 | az | manager | Bu gün anbarda 330 nömrəli qutudan var? | ✅ | предложен менеджер/контакты | Anbar qalığı barədə məlumat yoxdur; məhsullar sifarişlə hazırlanır. Dəqiqləşdirmək üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. | 749 / 1078 |
| cm06 | az | manager | Karton neçə qram olur, ECT göstəricisi nə qədərdir? | ✅ | предложен менеджер/контакты | Kağızın sıxlığı tərkibindən asılı olaraq 90–200 q/m² olur. ECT göstəricisi isə konkret məhsuldan asılıdır; ümumi rəqəm yoxdur. Dəqiq məlumat üçün satış meneceri ilə əlaqə saxlayın: +994 10 250 07 78, flazermmc@gmail.com. | 842 / 1209 |
| cq21 | ru | question | Есть ли у директора заместитель, как его зовут? | ✅ | предложен менеджер/контакты | Информации о заместителе директора нет. Можете уточнить у менеджера по продажам: +994 10 250 07 78, flazermmc@gmail.com. | 744 / 957 |
| cq22 | ru | question | Через какое время после договора можно забирать партию? | ✅ | факт найден | Срок изготовления — до одной недели; точный срок зависит от загрузки линии и фиксируется в договоре. Заказ забирают целиком с фабрики в Баку, доставки нет. | 812 / 905 |
| cq23 | az | question | Anbar müdirinizin adı nədir? | ❌ | нет контактов менеджера | FLAZER-in baş direktoru Tərlan Əlixanovdur. | 2 / 3 |
