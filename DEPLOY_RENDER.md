# Развёртывание на Render — https://ai.bahram.site

Разворачивается только помощник (`assistant/`): веб-сервис из `Dockerfile` и база PostgreSQL. Всё описано в `render.yaml` (Render Blueprint). Сайт фабрики не меняется: помощник индексирует https://flazer.az и даёт ссылки на его страницы.

Тестовая страница для заказчика — сама https://ai.bahram.site/: чат и переходы на страницы flazer.az (открываются в новой вкладке).

## Что получится

| Ресурс | Что это | Тариф |
|---|---|---|
| `flazer-ai` | Веб-сервис (Docker), регион Frankfurt, домен `ai.bahram.site` | наименьший платный |
| диск `flazer-ai-data` (1 ГБ) в `/app/data` | заявки `leads.json`, архив заявок, снимок базы знаний, состояние голосового агента | оплачивается отдельно, за ГБ |
| `flazer-ai-db` | PostgreSQL 17: диалоги, журнал запросов к модели, база знаний | наименьший платный |

Цены — на https://render.com/pricing. Бесплатный веб-сервис не подходит: он засыпает после 15 минут простоя (первый ответ — через минуту) и не поддерживает диск, без которого заявки пропадают при каждом деплое. Бесплатная база Render временная.

## 1. Код в GitHub

`render.yaml` лежит в корне репозитория `BZBaXraM/ai-widget`, Render берёт ветку `dev`. Отправьте её на GitHub (`git push origin dev`).

## 2. Создать Blueprint

1. https://dashboard.render.com → **New → Blueprint**.
2. Подключите GitHub и выберите репозиторий `ai-widget`, ветку `dev`.
3. Render прочитает `render.yaml` и попросит значения с `sync: false`:
   - `ELEVENLABS_API_KEY` — ключ ElevenLabs (нужен только для голоса, этап 2);
   - `LLM_API_KEY` — ключ OpenAI; без него и при пустом балансе отвечают шаблоны. Месячный потолок задаётся в кабинете OpenAI;
   - `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` — заявки в Telegram. Создайте бота у @BotFather, напишите ему (или добавьте в группу), впишите токен в локальный `.env` и выполните `npm run telegram`: команда покажет номер чата;
   - `RESEND_API_KEY`, `LEAD_EMAIL_FROM`, `LEAD_EMAIL_TO` — заявки на почту через https://resend.com, нужны все три. В Resend добавьте домен отправителя и подтвердите его DNS-записями, создайте ключ с правом отправки. `LEAD_EMAIL_FROM` — адрес на этом домене, например `FLAZER <chat@example.com>`; `LEAD_EMAIL_TO` — получатели через запятую. `LEAD_EMAIL_PREFIX` — необязательная пометка в теме, например `[ТЕСТ]`. На уже созданном сервисе добавьте переменные вручную в разделе Environment.
   - `LEAD_WEBHOOK_URL` — необязательно: адрес, куда отправлять заявки.
4. **Apply**. Render создаст базу, соберёт образ и запустит сервис. Миграции базы применяются при старте, первая индексация flazer.az идёт в фоне около 15 секунд (в логах: `Initial crawl complete: 92 pages`).

Секреты `ADMIN_TOKEN`, `TTS_TOKEN_SECRET`, `LEAD_TOKEN_SECRET`, `LEAD_WEBHOOK_SECRET`, `CLIENT_HASH_SALT` Render создаёт сам. `ADMIN_TOKEN` понадобится для админ-маршрутов: **flazer-ai → Environment**.

## 3. Домен ai.bahram.site (Namecheap)

1. В Render: **flazer-ai → Settings → Custom Domains**. Домен `ai.bahram.site` уже добавлен из `render.yaml`. Там же указан адрес сервиса вида `flazer-ai.onrender.com`: скопируйте точное имя из Dashboard.
2. В Namecheap: **Domain List → bahram.site → Manage → вкладка Advanced DNS**.
   - Убедитесь, что во вкладке **Domain** в поле **Nameservers** выбрано **Namecheap BasicDNS**. Если там указаны чужие серверы (например, Cloudflare), запись нужно добавлять у того провайдера, а не в Namecheap.
   - Если в **Host Records** уже есть запись с Host `ai` (A, AAAA, CNAME или URL Redirect), удалите её: она будет конфликтовать.
   - **Add New Record → CNAME Record**:

     | Type | Host | Value | TTL |
     |---|---|---|---|
     | CNAME Record | `ai` | `flazer-ai.onrender.com` (из шага 1) | Automatic |

     В поле Host пишется только `ai`, без `bahram.site`.
   - Сохраните запись зелёной галочкой.
3. Через 5–30 минут проверьте, что запись видна:

   ```sh
   dig +short ai.bahram.site CNAME     # должно вернуть flazer-ai.onrender.com.
   ```

4. В Render рядом с доменом нажмите **Verify**. После проверки Render сам выпустит HTTPS-сертификат (обычно несколько минут). HTTPS обязателен: без него браузер не даёт доступ к микрофону.

## 4. Проверка

```sh
curl https://ai.bahram.site/api/health                 # {"ok":true,...}
```

**При обновлении работающего сервиса** значения из `render.yaml` применяются, только если сервис связан с Blueprint. Проверьте в Environment: `LLM_PROVIDER=openai`, `LLM_MODEL_FAST` и `LLM_MODEL_STRONG` = `gpt-6-luna`, `LLM_PRICE_INPUT_PER_M=0.10`, `LLM_PRICE_OUTPUT_PER_M=0.50`, `DAILY_BUDGET_USD=2`, `VOICE_ENABLED=false`, `ALLOWED_ORIGINS`, `ADMIN_TOKEN`, `TTS_TOKEN_SECRET`. После выкладки `/api/config` должен показать `"llm":true` и `"voice":false`.

Откройте https://ai.bahram.site/ и проверьте: вопрос по-азербайджански и по-русски, «откройте контакты», отказ на посторонний вопрос, заявку с телефоном.

## 5. Админ-маршруты

**В браузере:** откройте https://ai.bahram.site/?admin=1. Появятся кнопки «База», «Заявки», «Краулинг», «Админ» и выбор голоса. При первом нажатии страница попросит `ADMIN_TOKEN`. Токен хранится только в этой вкладке и отправляется лишь на этот сервер. Кнопка «Админ» → «Выйти» удаляет его. Посетители без `?admin=1` этих кнопок не видят.

**Из терминала:**

```sh
export TOKEN=...   # ADMIN_TOKEN из Dashboard → Environment
curl -H "Authorization: Bearer $TOKEN" https://ai.bahram.site/api/admin/usage   # токены и расходы за день
curl -H "Authorization: Bearer $TOKEN" https://ai.bahram.site/api/leads         # заявки
curl -X POST -H "Authorization: Bearer $TOKEN" https://ai.bahram.site/api/crawl # переиндексировать flazer.az сейчас
```

Сайт переиндексируется сам раз в сутки (`AUTO_CRAWL_INTERVAL_HOURS=24`).

## 6. IP посетителя (обязательно после первого деплоя)

Лимиты (сообщения в минуту, заявки в день) считаются по IP. Render стоит за Cloudflare, и заголовок `X-Forwarded-For` там дописывается, а не перезаписывается, поэтому IP берётся из заголовка `True-Client-IP` (`CLIENT_IP_HEADER`). Проверьте, что он правильный:

```sh
curl -s https://ifconfig.me; echo                                   # ваш внешний IP
curl -s -H "Authorization: Bearer $TOKEN" https://ai.bahram.site/api/admin/client-ip
curl -s -H "Authorization: Bearer $TOKEN" -H "True-Client-IP: 1.2.3.4" https://ai.bahram.site/api/admin/client-ip
```

- В первом ответе `resolvedIp` должен совпасть с вашим IP.
- Во втором `resolvedIp` **не** должен стать `1.2.3.4` — иначе заголовок подделывается.

Если виджет стоит на flazer.az через PHP-прокси, задайте один секрет (`openssl rand -hex 32`) в двух местах: `VISITOR_IP_SECRET` в **Environment** и `ASSISTANT_VISITOR_SECRET` (или `'visitor_secret'` в `assistant.local.php`) на сайте. Иначе Render видит у всех посетителей IP сервера сайта, и дневной лимит у них общий.

Прокси берёт адрес посетителя из `REMOTE_ADDR`. Если сам сайт стоит за CDN или балансировщиком, там будет адрес CDN, и все посетители получат один лимит. Проверьте после установки: в журнале диалогов у двух людей из разных сетей должны быть разные `client_hash`. Если они совпадают, настройте на веб-сервере сайта восстановление адреса (`mod_remoteip` или `real_ip` со списком адресов CDN); заголовкам от посетителя прокси намеренно не доверяет.

Если что-то не так, посмотрите поле `headers` в ответе: замените в **Environment** `CLIENT_IP_HEADER` на `cf-connecting-ip` (или очистите его — тогда берётся крайнее правое значение `X-Forwarded-For`) и повторите проверку.

## 7. Голосовой агент

`ELEVENLABS_AGENT_ID` в `render.yaml` — тот же агент, что и локально. Настройки агента (промпт, ограничения, база знаний) обновляются с вашего компьютера и меняются сразу для всех сред, поэтому база знаний агента строится по боевому сайту:

```sh
npm run sync-agent -- --site https://flazer.az
```

Скрипт индексирует flazer.az в `data/knowledge-flazer.az.json` (локальная `data/knowledge.json` не меняется) и обновляет агента. Без `--site` он берёт `data/knowledge.json` и откажется работать, если там ссылки на `127.0.0.1` или `localhost`.

## 8. Обновления и CI/CD

Каждый `git push origin dev` запускает проверки GitHub Actions (`.github/workflows/ci.yml`, вкладка **Actions** в репозитории):

- тесты `npm test` на Node 20 и 22 (с PostgreSQL 17) и проверка синтаксиса скриптов виджета;
- сборка Docker-образа и запуск: сервис должен ответить на `/api/health`.

Render деплоит коммит **только когда все проверки прошли** (`autoDeployTrigger: checksPass`). Упал тест — деплоя нет, на сервере остаётся прежняя версия. 28.12.2026 версия вышла при красной проверке: сверьте в Render **flazer-ai → Settings → Auto-Deploy**, там должно стоять «After CI Checks Pass». Ключи ElevenLabs и модели в CI не нужны: в тестах они подменены.

Деплой вручную, например после смены переменных: **flazer-ai → Manual Deploy → Deploy latest commit**. Из-за диска деплой идёт без режима «без простоя»: сервис недоступен несколько секунд, пока перезапускается.

Проверочный набор на развёрнутом сервисе:

```sh
npm run eval -- --base-url https://ai.bahram.site --admin-token "$TOKEN" --max-cost 1 --label render
```

### Смена ключа OpenAI

1. Создайте новый ключ на https://platform.openai.com/api-keys.
2. Впишите его в `LLM_API_KEY` в локальном `.env` и в Render (**flazer-ai → Environment**), дождитесь перезапуска.
3. Проверьте, что чат отвечает, и только потом отзовите старый ключ. Затем задайте чату ещё один вопрос: ответ модели подтвердит, что в Render стоит новый.

Ответ модели стоит около $0.0007; деньги расходуются, только когда в чат пишут. Дорого стоит `npm run eval` с моделью-судьёй: 23.12.2026 проверки обошлись примерно в $15. Полный прогон шести наборов — около $3,5; `--max-cost` останавливает его на заданной сумме.


## 9. Лимиты: поднять на время теста и вернуть обычные

**С 28.12.2026 в Render стоят повышенные лимиты: идёт проверка тестировщиком. Когда она закончится, верните обычные.** Они защищают баланс OpenAI от ботов.

| Переменная | Обычно (вернуть) | Тест, около 250 вопросов | Показ заказчику |
|---|---|---|---|
| `CHAT_MESSAGES_PER_DAY` | **60** | 600 | 500 |
| `CONVERSATIONS_PER_DAY` | **15** | 400 | 100 |
| `CONVERSATIONS_PER_DAY_SUBNET` | **150** | 500 | 150 |
| `CHAT_TOKENS_PER_DAY` | **400000** | 6000000 | 4000000 |
| `RATE_LIMIT_CHAT_RPM` | **8** | 40 | 40 |
| `CHAT_MAX_CONCURRENT` | **4** | 4 | 8 |
| `LEADS_PER_CLIENT_DAY` | **5** | 5 | 20 |
| `DAILY_BUDGET_USD` | **2** | 2 | 5 |
| `DAILY_TOKEN_LIMIT` | **0** | 0 | 0 |

**Как вернуть:**

1. https://dashboard.render.com → **flazer-ai** → **Environment** → **Edit**.
2. Впишите значения из столбца «Обычно». Если переменной нет в списке, добавлять её не нужно: действует то же значение по умолчанию. Исключения — `DAILY_BUDGET_USD=2`, `DAILY_TOKEN_LIMIT=0` и `RATE_LIMIT_CHAT_RPM=8`: они заданы в `render.yaml` и должны быть в списке.
3. **Save**. Сервис перезапустится за несколько секунд.
4. Проверьте: быстро отправьте в чат 9 сообщений «Привет». Девятое должно получить просьбу подождать.

Сообщения, диалоги и токены считаются за сутки по Баку и по IP: все в одном Wi-Fi делят один лимит. `DAILY_TOKEN_LIMIT` должен быть `0`, иначе он сработает раньше `DAILY_BUDGET_USD`.

## 10. Если что-то пошло не так

- **После push деплой не начался** — проверки не прошли: откройте вкладку **Actions** в GitHub и посмотрите, какой шаг красный.
- **Деплой упал** — логи: **flazer-ai → Logs**. `Refusing to start` и список под ним называют переменные, которые нужно исправить: пустые, с заглушкой `change-me`, короче 32 символов или без цен модели.
- **Нет базы знаний** — в логах `Initial crawl failed`: запустите `POST /api/crawl` (шаг 5).
- **Голос не включается** — проверьте `ELEVENLABS_API_KEY` и что страница открыта по https.
- **Заявки** хранятся на диске `/app/data`; выгрузить их можно через `GET /api/leads` (шаг 5).
