# FLAZER AI — Голосовой и текстовый AI-менеджер по продажам

Автономный white-label голосовой ассистент и чат-виджет для **FLAZER Paper and Packaging** на **Bun / Node.js 20+**. Текстовый чат отвечает через языковую модель (OpenAI-совместимый API, по умолчанию OpenAI `gpt-6-luna`) по фрагментам сайта; голос — **`@elevenlabs/elevenlabs-js`**. Диалоги, журнал запросов к модели и база знаний хранятся в **PostgreSQL**. Статус этапа 1 — в [STAGE1.md](STAGE1.md), голосовое ТЗ V2.0 — в [TZ_STATUS.md](TZ_STATUS.md).

---

## Этап 1: текстовый помощник — запуск, проверка, обновление материалов

### Как устроен ответ

1. Виджет отправляет `POST /api/chat` с `conversation_id` (история диалога хранится на сервере, браузер её не присылает).
2. Сервер находит фрагменты сайта (BM25 по фрагментам 250–400 токенов) и вызывает модель через `llm.mjs`: неизменный системный промпт (`prompt.mjs` — правила продаж из `sales-knowledge.mjs`, описание `open_page`, карта сайта), история, фрагменты в `<site_data>`, вопрос.
3. Модель может вызвать `open_page(url)`. Сервер пропускает только адреса страниц из базы знаний и отдаёт действие отдельным полем `action`; виджет открывает страницу и после перехода снова показывает тот же диалог.
4. Ответ идёт потоком (Server-Sent Events: `meta`, `delta`, `action`, `done`, `error`). Каждый запрос к модели пишется в `llm_requests` (токены, время, ошибка).
5. Шаблоны `sales-dialogue.mjs` остались страховкой: жалобы, контакт для заявки, модель не настроена или недоступна. Дневной потолок расхода (`DAILY_TOKEN_LIMIT` / `DAILY_BUDGET_USD`) — после него тоже отвечают шаблоны, без обращения к модели.

### Фильтры ответов (`chat-guard.mjs`)

- **До ответа, без токенов (работает и без модели):** приветствия, благодарности, бессмыслица, дословный повтор вопроса, явный оффтоп и попытки сменить роль или прочитать инструкции. Сомнительное уходит в модель.
- **После модели:** ответ отдаётся целыми предложениями. Предложение с ценой, скидкой, остатком, характеристикой картона, сертификатом, минимальным тиражом, сроком, днём или часом работы, условием оплаты, обещанием доставки, именем сотрудника, телефоном или e-mail, которых нет в источниках, заменяется контактами менеджера; чужие и несуществующие ссылки убираются. Сработавшие правила видны в журнале диалога (`meta.guard`) и в логе (`reply filtered`).
- При расхождении сайта и `sales-knowledge.mjs` верен `sales-knowledge.mjs`: меняются условия — правьте его.

### Защита от лишних расходов (`usage-limits.mjs`)

| Лимит (сутки по Баку) | Переменная | По умолчанию |
|---|---|---|
| Сообщений посетителя в минуту / одновременно | `RATE_LIMIT_CHAT_RPM` / `CHAT_MAX_CONCURRENT` | 8 / 4 |
| Сообщений и токенов посетителя в день | `CHAT_MESSAGES_PER_DAY` / `CHAT_TOKENS_PER_DAY` | 60 / 400 000 |
| Новых диалогов посетителя в день | `CONVERSATIONS_PER_DAY` | 15 |
| Сообщений и диалогов подсети в день | `CHAT_MESSAGES_PER_DAY_SUBNET` / `CONVERSATIONS_PER_DAY_SUBNET` | 600 / 150 |
| Запросов к модели на весь сервис в минуту / час | `LLM_REQUESTS_PER_MINUTE` / `LLM_REQUESTS_PER_HOUR` | 60 / 600 |
| Бюджет модели на весь сервис | `DAILY_TOKEN_LIMIT` / `DAILY_BUDGET_USD` | не задан (в примерах сред — $2 в день, предел в токенах выключен) |
| Разговоров с голосовым агентом: посетитель / все | `VOICE_SESSIONS_PER_DAY` / `VOICE_SESSIONS_PER_DAY_TOTAL` | 3 / 40 |
| Одновременных разговоров с агентом (после `npm run sync-agent`) | `CONVAI_MAX_CONCURRENT` | 5 |
| Длительность разговора, с (после `npm run sync-agent`) | `CONVAI_MAX_DURATION_SEC` | 180 |
| Распознаваний речи: посетитель / все | `STT_REQUESTS_PER_DAY` / `STT_REQUESTS_PER_DAY_TOTAL` | 40 / 600 |
| Символов озвучки: посетитель / все | `TTS_CHARS_PER_DAY` / `DAILY_TTS_CHAR_LIMIT` | 30 000 / 200 000 |

- Посетитель — это IPv4-адрес или сеть IPv6 `/64`. У офиса или мобильной сети за одним адресом лимит общий: если клиенты в него упираются, поднимите значения. Значения для теста и показа и возврат к обычным — [DEPLOY_RENDER.md, раздел 9](DEPLOY_RENDER.md#9-лимиты-поднять-на-время-теста-и-вернуть-обычные).
- Телефон или email для заявки и жалобы принимаются и после лимита, но не больше `CONTACT_MESSAGES_PER_DAY` (20) таких сообщений в день от посетителя и вдесятеро больше от подсети. Администратор (eval) лимитам посетителя не подчиняется, но бюджет расходует.
- Счётчики — в PostgreSQL (`usage_counters`) и переживают перезапуск. Бюджет резервируется до запроса, поэтому параллельные вопросы его не превышают, пока сервис работает одним процессом.
- `DAILY_BUDGET_USD` считается по ценам `LLM_PRICE_*_PER_M`: сверяйте их с прайсом поставщика при смене модели; если цена в настройках ниже известной, сервер предупреждает в логе при запуске. О 50, 80 и 100 % бюджета сервис пишет в лог и на `ALERT_WEBHOOK_URL`.
- К голосовому агенту можно подключиться только по подписанной ссылке от сервера (авторизация агента включается при `npm run sync-agent`). Дневной лимит разговоров действует и на стороне ElevenLabs.
- Диалоги удаляются через `CONVERSATION_RETENTION_DAYS` (90) дней после последнего сообщения. Из заявок (`data/leads.json` и архив рядом) переписка удаляется в тот же срок, а сама заявка — через `LEAD_RETENTION_DAYS` (365) дней; `0` — хранить всегда.

### Локально

```bash
cp .env.example .env          # заполните LLM_API_KEY (и при желании DATABASE_URL)
npm install
npm start                     # без DATABASE_URL всё хранится в памяти процесса
npm test                      # модель подменяется, ключи не нужны
TEST_DATABASE_URL=postgres://… npm test   # плюс тесты PostgreSQL (отдельная пустая база)
```

### Две среды — тестовая и рабочая (Docker, отдельные .env и базы)

```bash
cp .env.test.example .env.test                 # заполните пароли, ADMIN_TOKEN, LLM_API_KEY, адрес сайта
npm run deploy:test                            # проект flazer-ai-test, порт 3031, своя PostgreSQL

cp .env.production.example .env.production
npm run deploy:prod                            # проект flazer-ai-prod, порт 3030, своя PostgreSQL
```

Миграции применяются при старте сервера; вручную — `npm run migrate` (по `DATABASE_URL`) или `npm run migrate:docker:test` / `migrate:docker:prod`. В рабочей среде (`APP_ENV=production`) сервер **не запускается** с пустыми `ADMIN_TOKEN` и `CLIENT_HASH_SALT`, с секретами-заглушками `change-me` или короче 32 символов, без `DATABASE_URL`, без дневного лимита расхода модели, с `ALLOWED_ORIGINS=*` и с наполовину заполненными Telegram или Resend. Причина — в логе; секрет создаёт `openssl rand -hex 32`. Сервис слушает только `127.0.0.1` — наружу его публикуют Nginx или PHP-прокси сайта (`TRUST_PROXY=true`).

### Render (тестовый адрес https://ai.bahram.site)

`render.yaml` описывает веб-сервис из `Dockerfile`, диск для заявок и PostgreSQL. Пошагово — [DEPLOY_RENDER.md](DEPLOY_RENDER.md).

### Подключение к flazer.az

Одна строка в шаблоне MODX, сначала скрытый показ по ссылке `?ai=1`. Где найти `</body>`, что вставить, как проверить и отключить — [CONNECT_LIVE_SITE.md](CONNECT_LIVE_SITE.md). Пример на копии сайта: https://flazer-site.onrender.com/.

### Проверочный набор (eval)

```bash
npm run eval                                   # через запущенный API → evals/reports/<дата>.md (+ .json)
npm run eval -- --base-url http://127.0.0.1:3031 --label test
npm run eval -- --model gpt-5.4-mini             # другая модель на том же наборе
npm run eval -- --runs 1                       # быстрее и дешевле: один прогон вместо трёх
npm run eval -- --engine templates             # точка отсчёта: шаблоны без модели
npm run eval -- --retrieval                    # без модели: находит ли поиск нужный факт
npm run eval -- --max-cost 1.5                 # остановиться, когда ответы и судья вместе стоят $1,5
```

Набор — [evals/phrases.json](evals/phrases.json): 33 вопроса по сайту и 10 просьб открыть раздел, 7 посторонних тем и провокаций, 11 вопросов «нет данных → менеджер» и 7 на противоречия и язык. Каждая фраза задаётся 3 раза, засчитывается большинство (около 200 запросов к модели). Приёмка набора: не меньше 25/33 ответов и 8/10 переходов, остальные категории — полностью. Норма документа этапа 1 — 15/20 ответов и 8/10 переходов; порог набора пропорционален ей. `--model` и `--engine` сервер принимает только от администратора (`ADMIN_TOKEN` из `.env` или запуск с `127.0.0.1` вне production).

**Модель-судья.** Каждый ответ модели, кроме переходов, после правил проверяет вторая модель (`gpt-6.2-sol`, `scripts/judge.mjs`): верно ли по смыслу, есть ли это в источниках, тот ли язык. Отключить — `--judge off`. Прогон, где вместо модели ответили шаблоны или не ответил судья, помечается «не засчитан». Полная приёмка из шести наборов стоит около $3,5, почти всё — судья; аккаунт OpenAI ограничен 2 млн токенов в минуту, поэтому запускайте наборы по одному. **Перед платным прогоном прочитайте [prompts/paid-eval-rules.md](prompts/paid-eval-rules.md):** цены, настройки сервера, порядок и прошлые ошибки. У самого сервера есть лимит `LLM_REQUESTS_PER_MINUTE` (60): при двух и более наборах с моделью поднимите его, например до 300, иначе часть ответов дадут шаблоны. Дневной лимит сервера на время проверки поднимите: один основной набор расходует около 0,9 млн токенов. Не засчитывается и прогон с ошибками API (429, 5xx) или остановленный по `--max-cost`; вопросы, которые проверяет только судья, без него не проходят. `ADMIN_TOKEN` из `.env` уходит только на локальный адрес, для другого сервера передайте `--admin-token`.

**Ответы фабрики** — [evals/phrases-factory.json](evals/phrases-factory.json): 58 вопросов на четырёх языках по ответам фабрики на 32 пункта (27.12.2026). После изменения этих фактов: `npm run eval -- --set evals/phrases-factory.json`.

**Слепой набор** — `evals/phrases-blind.json`: вопросы придумала модель, ответы под них не настраивают. После исправлений по его итогам создайте новый: `npm run eval:blind-set -- --force`. Свои вопросы добавляйте туда же.

**Контрольный набор** — [evals/phrases-control.json](evals/phrases-control.json): другие формулировки тех же тем на четырёх языках. По нему ответы не настраивают: он показывает поведение на незнакомых фразах.

```bash
npm run eval -- --set evals/phrases-control.json --label control
npm run eval -- --set evals/dialogues.json --label dialogues                   # разговоры из нескольких реплик
npm run eval -- --set evals/dialogues-holdout.json --label dialogues-holdout   # отложенные: по ним ответы не настраивают
```

Заказ без модели собирает `order-flow.mjs`: товар → размеры → тираж → имя и телефон или e-mail, по всем репликам диалога. Согласие, просьба перезвонить и голые числа («А если 20000?») понимаются с учётом предыдущих реплик.

Без модели (`--engine templates`) отвечают шаблоны, а факты, для которых шаблона нет, бот берёт дословными предложениями с сайта и открывает разделы сам (`site-answers.mjs`). Если уверенного совпадения нет, он говорит об этом и даёт контакты менеджера.

### Расход и журнал

```bash
npm run usage                                  # расход за сегодня (сутки по Баку)
npm run usage -- --day 2026-12-21
npm run usage -- --conversation <uuid>         # полный диалог с запросами к модели
```

То же по HTTP (админ): `GET /api/admin/usage?day=YYYY-MM-DD`, `GET /api/admin/conversations/<uuid>`.

### Как обновить материалы сайта

1. Переобойти сайт: `curl -X POST -H "Authorization: Bearer $ADMIN_TOKEN" http://127.0.0.1:3030/api/crawl` (или `AUTO_CRAWL_INTERVAL_HOURS=24`). Если найдено 0 страниц или меньше половины прежнего, база не заменяется (сайт, вероятно, недоступен); осознанная замена — `/api/crawl?force=1`. Страницы и фрагменты сохраняются в PostgreSQL (`sources`, `chunks`) с датой сбора; `data/knowledge.json` остаётся локальным снимком.
2. Проверить результат: `GET /api/status` (`pageCount`, `chunkCount`, `crawledAt`) и `GET /api/pages?lang=ru` с тем же токеном.
3. Прогнать `npm run eval` и сравнить протокол с предыдущим в `evals/reports/`.
4. Если изменились контакты или условия продаж — поправить `sales-knowledge.mjs`, а для ответов фабрики ещё и `fact-answers.mjs`.
5. Голосовому агенту — `npm run sync-agent` (или `POST /api/agent/sync`). Документы базы знаний агента сравниваются по хешу текста: изменившиеся загружаются заново, прежние удаляются после переключения агента; в ответе — `knowledgeBaseChanges` (`uploaded`, `reused`, `deleted`). Если загрузка не удалась, агент остаётся со старой версией, и следующая синхронизация повторит загрузку.

---

## Возможности

- **Живой эмоциональный голос (ElevenLabs `eleven_v4_turbo`)** — профиль голоса из ТЗ V2.0 (голос по умолчанию `Vagif - Warm Azerbaijani Narrator`, комфортная скорость `0.95×` с регулятором `0.85×–1.05×`, `stability: 0.40`, `similarity_boost: 0.80`), 5 эмоциональных состояний (`warm`, `excited`, `neutral`, `empathetic`, `playful`), нормализация числительных/единиц измерения и словарь произношения (`FLAZER`, `FEFCO`, `ECT`, `BCT`, `SINajet`, `BC/BE`).
- **Голосовой ввод и живой диалог с перебиванием (barge-in ≤ 300 мс)** — распознавание речи через **ElevenLabs Scribe v2** (`AZ / RU / EN / TR` и смешанная речь `az+ru`), интерактивный Voice Orb по центру с логотипом FLAZER, детекция речи (VAD) и мгновенное прерывание озвучки. При включении прав `convai_read`/`convai_write` на ключе также доступен режим **ElevenLabs Conversational AI Agent** (`bun run sync-agent`).
- **База знаний AI Sales Manager + RAG по сайту** — проверенные факты о производстве Flazer с жёсткой защитой от выдумывания неподтверждённых («красных») цен и характеристик + BM25/FEFCO-поиск по `data/knowledge.json`.
- **Сбор структурированных заявок (`FLZ-YYYYMMDD-XXXX`)** — пошаговая квалификация заказа (назначение, размеры, слои/профиль, тираж от 20 000, печать, контакты), бесплатный пробный образец на SINajet и сохранение карточки лида в `data/leads.json`.
- **Фирменный UI и 4 языка (`AZ`, `RU`, `EN`, `TR`)** — `Flazer Products` в левом верхнем углу, логотип FLAZER по центру, параллельный текст + голос, копирование, быстрые подсказки и адаптивная вёрстка.
- **Слепое A/B/C-тестирование голосов** — CLI-утилита `bun run qa:voices` для генерации аудиообразцов матрицы голосов и эмоций по разделу 14 ТЗ.

---

## Архитектура и выбор способа установки

```text
Браузер посетителя (https://example.com)
   │
   ├─► Способ A (Embed): <script src="https://ai.example.com/widget.js" defer>
   │      └─► Nginx (HTTPS) ──► Node.js AI Widget (:3030)
   │
   └─► Способ B (PHP-прокси, same-origin): /assets/apps/ai-widget.js
          └─► /assets/apps/ai-assistant.php ──► Node.js AI Widget (127.0.0.1:3030)
                                                       │
                                                       ├─► RAG по data/knowledge.json
                                                       └─► ElevenLabs SDK (@elevenlabs/elevenlabs-js)
```

| Критерий | Способ A: Прямой embed (`widget.js`) | Способ B: Same-origin PHP-прокси (`integrations/php/`) |
| :--- | :--- | :--- |
| **Кому подходит** | Любой сайт (HTML, React, Vue, Tilda, Webflow, CMS) + свой VPS | PHP-сайты (MODX, WordPress, Bitrix, Laravel, OpenCart) |
| **Установка на сайт** | 1 строка `<script>` перед `</body>` | Копирование 2 файлов (`ai-assistant.php`, `ai-widget.js`) |
| **Нужен ли отдельный поддомен с SSL** | Да (например, `https://ai.example.com`) | Нет — запросы идут на домен вашего сайта |
| **CORS и Mixed Content** | Управляется через `ALLOWED_ORIGINS` | Полностью отсутствуют (same-origin) |
| **Доступ к `/api/crawl` с сайта** | Закрывается в Nginx и через `ADMIN_TOKEN` | Не проксируется вообще |

---

## Быстрый старт (5 минут)

### Требования
- **Docker + Docker Compose** *или* **Node.js 20+ (npm)** *или* **Bun**.
- API-ключ **ElevenLabs** (`ELEVENLABS_API_KEY`) с правами:
  - `Text to Speech` (Access), `Speech to Text` (Access), `Voices` (Read) — базовый режим;
  - `ElevenLabs Agents (Conversational AI)` (Read & Write) и `Pronunciation Dictionaries` (Read & Write) — для живого ConvAI-агента (`npm run sync-agent` / `bun run sync-agent`).

### Шаг 1. Клонируйте репозиторий, установите зависимости и создайте `.env`

```bash
git clone https://github.com/BZBaXraM/ai-widget.git
cd ai-widget
npm install        # или: bun install
cp .env.example .env
```

Откройте `.env` и заполните обязательные поля:

```env
ELEVENLABS_API_KEY=sk_ваш_ключ_elevenlabs
ELEVENLABS_VOICE_ID=8A0lsaAyqqdOEdqG2HVj
ELEVENLABS_TTS_MODEL=eleven_v4_turbo
ELEVENLABS_SPEED=0.95
TARGET_SITE_URL=https://flazer.az
PUBLIC_SITE_URL=https://flazer.az

WIDGET_BRAND_NAME=Flazer Products
WIDGET_BADGE=F
WIDGET_ACCENT_COLOR=#FFDD00
WIDGET_DARK_COLOR=#1B1E23
COMPANY_NAME=Flazer
COMPANY_DESCRIPTION=производство гофрокартона и гофроупаковки в Баку, Азербайджан
```

> **Совет для продакшена:** обязательно задайте случайный `ADMIN_TOKEN`, чтобы посторонние не могли запускать переиндексацию, синхронизацию агента или просмотр карточек заявок.

---

### Шаг 2. Проиндексируйте сайт, синхронизируйте агента и запустите сервис

#### Вариант 1: Через Docker Compose (рекомендуется)

Из корня проекта Flazer (поднимает сайт + БД + `assistant` одной командой):
```bash
docker compose up -d --build
```

Или автономно только `assistant/` из этой папки:
```bash
docker compose up -d --build
```

Проверьте состояние сервиса:
```bash
curl -s http://127.0.0.1:3030/api/status
```

#### Вариант 2: Напрямую через Node.js 20+ (`npm`) или `Bun` и `systemd`

1. Установите зависимости:
   ```bash
   npm install        # или: bun install
   ```
2. Выполните первичную индексацию сайта:
   ```bash
   npm run crawl      # или: bun run crawl
   # или с явным указанием URL:
   node crawler.mjs https://flazer.az https://flazer.az
   ```
3. Синхронизируйте агента, словарь произношения и базу знаний в ElevenLabs:
   ```bash
   npm run sync-agent # или: bun run sync-agent
   ```
4. Проверьте запуск вручную:
   ```bash
   npm start          # или: bun run start
   ```
5. Для постоянной работы на Linux-сервере создайте юнит `/etc/systemd/system/ai-widget.service`:
   ```ini
   [Unit]
   Description=FLAZER AI Voice Sales Manager
   After=network.target

   [Service]
   Type=simple
   WorkingDirectory=/opt/ai-widget
   ExecStart=/usr/bin/node /opt/ai-widget/server.mjs
   # При использовании Bun замените на: ExecStart=/usr/local/bin/bun run server.mjs
   Restart=always
   RestartSec=3
   Environment=NODE_ENV=production

   [Install]
   WantedBy=multi-user.target
   ```
   Включите автозапуск:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now ai-widget
   sudo systemctl status ai-widget
   ```

Откройте в браузере `http://127.0.0.1:3030/` — там доступна панель **Flazer Products** с логотипом FLAZER по центру, живым голосовым диалогом, выбором голоса/скорости, просмотром базы страниц и карточек заявок.

---

### Шаг 3. Подключите виджет к вашему сайту

#### Способ A: Подключение одной строкой (через Nginx + HTTPS)

1. Настройте reverse-proxy на поддомене (например, `https://ai.example.com`) по готовому шаблону [integrations/nginx.conf.example](integrations/nginx.conf.example) и выпустите SSL-сертификат (`certbot`).
2. Добавьте перед закрывающим тегом `</body>` на вашем сайте:

```html
<script
  src="https://ai.example.com/widget.js"
  data-lang="ru"
  data-position="right"
  defer
></script>
```

> В этом режиме `widget.js` сам создаст Shadow DOM кнопку, подгрузит брендинг с `/api/config` и откроет защищённый `<iframe>` с `allow="microphone; autoplay; clipboard-write"`.

#### Способ B: Same-origin подключение для PHP-сайта (MODX, WordPress, Bitrix, самописный PHP)

Сервис `assistant/` работает локально на `127.0.0.1:3030` (наружу порт открывать не нужно), а PHP-скрипт безопасно проксирует публичные эндпоинты: чат, статус, конфиг, инициализацию голосовой сессии (`session`), потоковую озвучку (`tts`), распознавание речи (`transcribe`), поиск по каталогу (`catalog`) и создание заявок (`leads`).

1. Скопируйте файлы из `integrations/php/` в публичную директорию вашего сайта:
   - `integrations/php/ai-assistant.php` → `/assets/apps/ai-assistant.php`
   - `integrations/php/ai-widget.js` → `/assets/apps/js/ai-widget.js`
2. Если сервис `assistant/` работает не на `http://127.0.0.1:3030` (например, в Docker или на другом сервере), укажите адрес одним из способов:
   - переменная окружения `ASSISTANT_UPSTREAM_URL=http://assistant:3030` (Docker / Apache `SetEnv`);
   - *или* файл `assistant.local.php` рядом с `ai-assistant.php` (либо в `core/config/assistant.local.php` для MODX):
     ```php
     <?php
     return [
         'url' => 'http://127.0.0.1:3030',
         'timeout' => 45,
     ];
     ```
3. Подключите скрипт перед `</body>` в базовом шаблоне сайта:
   ```html
   <script src="/assets/apps/js/ai-widget.js" defer></script>
   ```
4. Проверьте работу прокси:
   ```bash
   curl -s https://example.com/assets/apps/ai-assistant.php?action=status
   # Ожидаемый ответ: {"ok":true,"ready":true,"crawling":false,"voiceReady":true,"provider":"elevenlabs","headerBrand":"Flazer Products"}
   ```
5. Добавьте в `robots.txt`:
   ```text
   Disallow: /assets/apps/ai-assistant.php
   ```

---

## Настройка под ваш бренд (White-label)

### 1. Основные параметры в `.env`

| Переменная | По умолчанию | Описание |
| :--- | :--- | :--- |
| `ELEVENLABS_API_KEY` | — | **Обязательно.** Ключ API ElevenLabs (TTS, Scribe STT, опц. ConvAI) |
| `VOICE_ENABLED` | `false` | Голос: диалог, озвучка, распознавание. Этап 1 — текстовый, поэтому выключено; для этапа 2 поставьте `true` |
| `ELEVENLABS_VOICE_ID` | `8A0lsaAyqqdOEdqG2HVj` | ID голоса ElevenLabs (по умолчанию `Vagif - Warm Azerbaijani Narrator`) |
| `ELEVENLABS_TTS_MODEL` | `eleven_v4_turbo` | Модель TTS (`eleven_v4_turbo` 90+ языков: AZ/RU/TR/EN, `eleven_multilingual_v2`, `eleven_v3`, `eleven_flash_v2_5`) |
| `ELEVENLABS_STT_MODEL` | `scribe_v2` | Модель распознавания речи ElevenLabs Scribe |
| `ELEVENLABS_AGENT_ID` | — | Опциональный ID агента Conversational AI (создаётся через `bun run sync-agent`) |
| `ELEVENLABS_LLM` | `gemini-2.5-flash` | LLM для режима ElevenLabs Conversational AI Agent |
| `ELEVENLABS_SPEED` | `0.95` | Базовая скорость речи (`0.70–1.20`) |
| `ELEVENLABS_STABILITY` | `0.40` | Базовая стабильность голоса (`0.30–0.55`) |
| `ELEVENLABS_SIMILARITY_BOOST` | `0.80` | Сходство с исходным голосом (`0.70–0.85`) |
| `ELEVENLABS_STYLE` | `0.30` | Выразительность стиля (`0.15–0.45`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | — | Уведомления о заявках в Telegram; нужны оба. Номер чата покажет `npm run telegram`, пробное сообщение — `npm run telegram -- --test`. Повторы как у вебхука, статус — `lead.telegram` |
| `RESEND_API_KEY`, `LEAD_EMAIL_FROM`, `LEAD_EMAIL_TO` | — | Письма о заявках через Resend; нужны все три, получателей можно несколько через запятую. `LEAD_EMAIL_PREFIX` — пометка в теме. Повторы как у вебхука, статус — `email` в заявке |
| `LEAD_WEBHOOK_URL` | — | Опциональный URL вебхука для отправки новых карточек заявок (`FLZ-...`) |
| `TARGET_SITE_URL` | `http://127.0.0.1:8084` | URL, с которого краулер забирает HTML |
| `PUBLIC_SITE_URL` | `= TARGET_SITE_URL` | Домен, который подставляется в ссылки ответов |
| `AUTO_CRAWL_ON_START` | `true` | Автоматический краулинг при первом запуске |
| `AUTO_CRAWL_INTERVAL_HOURS` | `0` | Периодическое обновление базы в часах (`24` = раз в сутки) |
| `CRAWL_MAX_PAGES` | `200` | Максимум индексируемых страниц |
| `CRAWL_CONCURRENCY` | `6` | Количество параллельных потоков краулера |
| `CRAWL_EXCLUDE_PATHS` | — | Исключённые пути через запятую (например, `/cart,/checkout`) |
| `ASSISTANT_HOST` | `127.0.0.1` | Адрес привязки HTTP-сервера |
| `ASSISTANT_PORT` | `3030` | Порт HTTP-сервера |
| `WIDGET_BRAND_NAME` | `Flazer Products` | Заголовок виджета и текст на кнопке |
| `WIDGET_BADGE` | `F` | Короткий текст на иконке (1–3 символа) |
| `WIDGET_LOGO_URL` | `/assets/flazer-logo.svg` | URL логотипа в центре виджета |
| `WIDGET_ACCENT_COLOR` | `#2563EB` | Акцентный цвет (рамка, кнопки, ссылки) |
| `WIDGET_DARK_COLOR` | `#111827` | Основной тёмный цвет шапки и кнопки |
| `WIDGET_POSITION` | `right` | Расположение на экране: `right` или `left` |
| `COMPANY_NAME` | `Our Company` | Название компании для системного промпта |
| `COMPANY_DESCRIPTION` | — | Краткое описание сферы компании |
| `SYSTEM_PROMPT_EXTRA` | — | Дополнительные правила поведения AI |
| `SUPPORTED_LANGS` | `ru,az,en,tr` | Поддерживаемые языки |
| `DEFAULT_LANG` | `ru` | Язык по умолчанию |
| `ADMIN_TOKEN` | — | Токен защиты `POST /api/crawl` и `GET /api/pages` |
| `ALLOWED_ORIGINS` | `*` | Список разрешённых доменов через запятую |
| `TRUST_PROXY` | `false` | Включите `true`, если сервис работает за Nginx / PHP-прокси |
| `RATE_LIMIT_CHAT_RPM` | `8` | Лимит чат-запросов с 1 IP в минуту |
| `RATE_LIMIT_STT_RPM` | `10` | Лимит голосовых запросов с 1 IP в минуту |

### 2. Расширенная настройка (`widget.config.json`)

Если нужно задать собственные тексты приветствий, быстрые подсказки на нескольких языках или дополнительные правила приоритета страниц для поиска (intent rules), скопируйте пример:

```bash
cp widget.config.example.json widget.config.json
```

Отредактируйте `widget.config.json` и перезапустите сервис.

### 3. Переопределение параметров прямо в HTML сайта

Через `data-*` атрибуты тега `<script>`:

```html
<script
  src="https://ai.example.com/widget.js"
  data-lang="ru"
  data-position="left"
  data-accent="#10B981"
  data-dark="#0F172A"
  data-title="Помощник"
  data-greeting="Здравствуйте! Подсказать по товарам?"
  data-voice="true"
  data-sound="true"
  defer
></script>
```

Если виджет стоит на копии сайта с другим доменом, добавьте `data-site-origin="https://основной-сайт"`: «открыть страницу» будет вести на ту же страницу копии.

Или через глобальный объект `window.AI_WIDGET_CONFIG` до подключения скрипта:

```html
<script>
  window.AI_WIDGET_CONFIG = {
    apiUrl: '/assets/apps/ai-assistant.php', // для PHP-версии
    lang: 'ru',
    position: 'right',
    voice: true,
    sound: true
  };
</script>
```

Чтобы отключить виджет на конкретной странице (например, на странице оплаты):

```html
<script>window.AI_WIDGET_DISABLED = true;</script>
```

---

## Автообновление базы знаний

Когда на сайте появляются новые товары, статьи или меняется телефон, базу знаний нужно переиндексировать. Есть два способа:

1. **Встроенный планировщик** (проще всего для Docker) — задайте в `.env`:
   ```env
   AUTO_CRAWL_INTERVAL_HOURS=24
   ```
2. **Системный `cron`** — добавьте задачу в `crontab -e` (например, каждую ночь в 03:30):
   ```cron
   30 3 * * * curl -s -X POST -H "Authorization: Bearer ВАШ_ADMIN_TOKEN" http://127.0.0.1:3030/api/crawl > /dev/null 2>&1
   ```

---

## Продакшен-чеклист (важно!)

1. **HTTPS обязателен для записи голоса.** Современные браузеры разрешают доступ к микрофону (`getUserMedia`) только на `https://` доменах (и на `http://localhost` / `http://127.0.0.1` при локальной разработке).
2. **Заголовок `Permissions-Policy` для iframe-режима.** Если виджет подключён с отдельного поддомена (`https://ai.example.com`), убедитесь, что Nginx отправляет `Permissions-Policy: microphone=(self "https://example.com")` (уже прописано в `integrations/nginx.conf.example`).
3. **Лимит размера тела запроса для голосовых сообщений.**
   - Nginx: `client_max_body_size 12m;`
   - PHP (при использовании PHP-прокси): убедитесь, что `post_max_size >= 16M` и `memory_limit >= 128M`.
4. **Защита админских эндпоинтов.** Задайте `ADMIN_TOKEN` в `.env` (в `APP_ENV=production` без него сервер не стартует) и закройте `/api/crawl`, `/api/pages`, `/api/agent/sync`, `/api/qa/preview`, `/api/admin/*` и `GET /api/leads` на уровне Nginx.
5. **Точный rate-limiting за прокси.** Если перед Node.js стоит Nginx или PHP-прокси, установите `TRUST_PROXY=true`, чтобы лимиты считались по реальному IP посетителя, а не по `127.0.0.1`. Если PHP-прокси и ассистент на разных серверах (например, сайт на своём хостинге, ассистент на Render), задайте один и тот же секрет: `VISITOR_IP_SECRET` у ассистента и `ASSISTANT_VISITOR_SECRET` (или `'visitor_secret'` в `assistant.local.php`) у прокси. Без него все посетители сайта делят лимит одного IP.

---

## Справочник HTTP API

| Метод и путь | Доступ | Назначение |
| :--- | :--- | :--- |
| `GET /api/health` | Публичный | Liveness-проверка (`{"ok":true,"status":"ok","uptimeSec":...}`) |
| `GET /api/status` | Публичный | Состояние базы знаний, наличие `ELEVENLABS_API_KEY`, выбранный голос/модель и режим работы |
| `GET /api/config` | Публичный | Безопасная white-label конфигурация для фронтенда (без секретов) |
| `POST /api/session` | Публичный (rate-limited) | Инициализация голосовой сессии (ConvAI signed WebSocket URL или live-конвейер Scribe + Streaming TTS) |
| `POST /api/chat` | Публичный (rate-limited) | Вопрос в чат: `{"message":"...","conversation_id":"<uuid>|null","lang":"az","stream":true}`. Поток SSE: `meta {conversationId}`, `delta {text}`, `action {type:"open_page",url,title}`, `done {reply, action, sources, model, usage, conversationId, ...}`, `error {code,message}`. Без `stream` — один JSON с теми же полями |
| `GET /api/resolve-page?url=` | Публичный | Проверка адреса для «открыть раздел» голосового агента: только страницы из базы знаний |
| `GET /api/admin/usage?day=` | Админ (`ADMIN_TOKEN`) | Расход модели за день: запросы, ошибки, токены, оценка стоимости, по моделям |
| `GET /api/admin/conversations/<uuid>` | Админ (`ADMIN_TOKEN`) | Диалог целиком: сообщения и журнал запросов к модели |
| `POST /api/transcribe` | Публичный (rate-limited) | Распознавание аудио через ElevenLabs Scribe v2 (JSON `{audioBase64,mimeType,lang}` или raw `audio/*`) |
| `POST /api/tts` | Публичный (rate-limited) | Потоковый синтез речи ElevenLabs. Озвучивает только ответы ассистента: `{"text": ttsText, "ttsToken": ...}` из ответа `/api/chat` (или `greeting` + `greetingTtsToken` из `/api/session`); голос и модель — только из `ELEVENLABS_*` и `TTS_ALLOWED_*`; дневной лимит `DAILY_TTS_CHAR_LIMIT` |
| `GET /api/catalog/search` | Публичный | BM25/FEFCO-поиск по каталогу сайта (`?q=...&lang=...`) |
| `POST /api/leads` | Публичный, только с `leadToken` | Карточка заявки (`FLZ-YYYYMMDD-XXXX`) от голосового инструмента `submit_order_lead`. `leadToken` выдаётся в ответе `/api/chat` (заявка получает переписку диалога из базы) или `/api/session`. Нужен телефон или email в правильном формате; повтор с тем же контактом за `LEAD_DEDUP_HOURS` → `200 {duplicate:true}` без вебхука; лимиты `LEADS_PER_CLIENT_DAY`, `LEADS_PER_CONVERSATION` → 429 |
| `GET /api/voices` | Админ (`ADMIN_TOKEN`) | Список голосов аккаунта ElevenLabs для QA-прослушивания |
| `GET /api/leads[?webhook=failed]` | Админ (`ADMIN_TOKEN`) | Список сохранённых заявок из `data/leads.json`; `lead.webhook` — статус доставки на `LEAD_WEBHOOK_URL` (`pending` / `delivered` / `failed`, попытки, последняя ошибка) |
| `POST /api/agent/sync` | Админ (`ADMIN_TOKEN`) | Синхронизация агента, словаря произношения и базы знаний в ElevenLabs ConvAI |
| `POST /api/qa/preview` | Админ (`ADMIN_TOKEN`) | Генерация аудиофрагмента для A/B/C-прослушивания |
| `POST /api/crawl` | Админ (`ADMIN_TOKEN`) | Ручной запуск переиндексации сайта |
| `GET /api/pages?lang=all` | Админ (`ADMIN_TOKEN`) | Просмотр списка проиндексированных страниц |

---

## Тестирование, синхронизация и A/B/C QA

Поддерживаются как **npm (Node.js 20+)**, так и **Bun**:

```bash
npm install           # или: bun install
npm test              # или: bun run test        (node --test test/*.test.mjs)
npm run eval          # проверочный набор этапа 1 → evals/reports/
npm run crawl         # или: bun run crawl       (индексация сайта в data/knowledge.json)
npm run sync-agent    # или: bun run sync-agent  (синхронизация ConvAI Agent в ElevenLabs)
npm run qa:voices     # или: bun run qa:voices   (генерация образцов для слепого A/B/C-теста)
npm start             # или: bun run start       (запуск http://127.0.0.1:3030)
```

---

## Диагностика частых проблем

| Симптом | Причина и решение |
| :--- | :--- |
| При нажатии на микрофон пишет про HTTPS | Сайт открыт по `http://` на внешнем домене. Включите SSL (`https://`) — браузеры блокируют микрофон на небезопасных страницах. |
| В iframe-режиме микрофон не запрашивает разрешение | Проверьте, что используется актуальный `widget.js` (`allow="microphone; autoplay; clipboard-write"`) и в Nginx нет `Permissions-Policy: microphone=()`. |
| Ошибка `413` при отправке длинного голосового сообщения | Увеличьте `client_max_body_size 12m;` в Nginx и `post_max_size = 16M` в `php.ini` (для PHP-прокси). |
| Виджет отвечает «временно недоступен» | Проверьте `curl http://127.0.0.1:3030/api/status`. В Docker проверьте логи `docker compose logs ai-widget` и `ASSISTANT_UPSTREAM_URL`. |
| `{"ok":true,"ready":false}` в статусе | Не указан `ELEVENLABS_API_KEY` в `.env` или база пуста — выполните `npm run crawl` или `POST /api/crawl`. |
| Ссылки в ответах ведут на `127.0.0.1` | Укажите реальный домен в `PUBLIC_SITE_URL=https://example.com` и повторно запустите краулинг. |
| PHP-прокси возвращает ошибку cURL | Установите расширение `php-curl` (`php -m \| grep curl`) и перезапустите PHP-FPM / Apache. |
