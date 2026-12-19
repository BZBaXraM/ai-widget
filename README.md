# AI Widget — умный AI-консультант для вашего сайта с голосом и звуком

Автономный white-label чат-виджет для любого сайта на **Node.js 20+** без внешних npm-зависимостей и без отдельной базы данных. Виджет сам индексирует страницы вашего сайта (`sitemap.xml` + обход ссылок), отвечает строго по реальному контенту сайта с кликабельными ссылками на источники и поддерживает **голосовой ввод, звуковые уведомления и озвучку ответов (TTS)**.

---

## Возможности

- **Индексация любого сайта (RAG без БД)** — встроенный краулер обходит `sitemap.xml` и внутренние ссылки, очищает вёрстку и строит локальный индекс `data/knowledge.json` (BM25 + intent-буст + точный поиск кодов/артикулов).
- **Голосовой ввод (Speech-to-Text)** — запись с микрофона в браузере с живым 12-полосным эквалайзером и таймером (до 60 сек), распознавание через **Groq Whisper (`whisper-large-v3-turbo`)** с высокой точностью для русского, азербайджанского, английского и турецкого языков, а также автоматический fallback на браузерный Web Speech API.
- **Звуковые уведомления и нейросетевая озвучка ответов (Neural TTS)** — мягкие синтезированные звуки интерфейса (Web Audio API, без внешних аудиофайлов) и реалистичная нейросетевая озвучка для всех 4 языков через встроенный сервис `tts-service/` (с автоматическим fallback на браузерный `speechSynthesis`):
  - **Азербайджанский (`AZ`)**: [HuseynliIlqar/Inflect_Micro_v2_Azerbaijan](https://github.com/HuseynliIlqar/Inflect_Micro_v2_Azerbaijan) (`AzTTS`, 24 кГц, лёгкая CPU-модель ~37 МБ).
  - **Английский (`EN`)**: [Kokoro-82M ONNX](https://github.com/thewh1teagle/kokoro-onnx) (`kokoro-onnx`, голос `af_heart`, 24 кГц, быстрый локальный ONNX).
  - **Турецкий (`TR`)**: [Piper ONNX](https://huggingface.co/rhasspy/piper-voices) (`tr_TR-fahrettin-medium`, также `dfki` / `fettah`, 22.05 кГц, ~63 МБ, сверхбыстрый CPU ONNX).
  - **Русский (`RU`)**: [zxcq544/russian_text_to_speech](https://github.com/zxcq544/russian_text_to_speech) (Silero `v3_1_ru`, `translit` + `num2words`, спикеры `xenia`, `baya`, `aidar`, `kseniya`, `eugene`).
- **4 языка из коробки (`RU`, `AZ`, `EN`, `TR`)** — автоопределение языка страницы и текста вопроса + ручной переключатель языка в окне чата.
- **White-label брендинг** — название, логотип/бейдж, фирменные цвета, расположение (справа/слева), приветствие, быстрые подсказки и системный промпт настраиваются через `.env` и `widget.config.json`.
- **Изоляция стилей (Shadow DOM)** — виджет не конфликтует с CSS-фреймворками сайта (Bootstrap, Tailwind, WordPress/MODX/Bitrix темы) и полностью адаптирован под мобильные экраны.
- **Продуманный UX** — копирование ответа в один клик, кнопка «Повторить» при ошибке, остановка генерации, расширение окна на десктопе, счётчик непрочитанных сообщений, сохранение истории в `sessionStorage`.
- **Готов к продакшену** — встроенный rate-limiting по IP, опциональный `ADMIN_TOKEN` для защиты краулинга, настраиваемый CORS, встроенный планировщик автообновления базы и нулевые зависимости.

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
                                                       ├─► Groq LLM (ответы в чате)
                                                       ├─► Groq Whisper (распознавание голоса)
                                                       └─► Neural TTS Service (:5050, AZ/EN/TR/RU WAV)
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
- **Docker + Docker Compose** *или* **Node.js 20+** (внешние npm-пакеты не требуются).
- API-ключ **Groq** — получить бесплатно можно в [console.groq.com/keys](https://console.groq.com/keys) (один ключ используется и для ответов LLM, и для распознавания голоса Whisper).

### Шаг 1. Клонируйте репозиторий и создайте `.env`

```bash
git clone https://github.com/BZBaXraM/ai-widget.git
cd ai-widget
cp .env.example .env
```

Откройте `.env` и заполните как минимум обязательные поля:

```env
GROQ_API_KEY=gsk_ваш_ключ_groq
TARGET_SITE_URL=https://example.com
PUBLIC_SITE_URL=https://example.com

WIDGET_BRAND_NAME=Example AI
WIDGET_BADGE=E
WIDGET_ACCENT_COLOR=#2563EB
WIDGET_DARK_COLOR=#111827
COMPANY_NAME=Example Corp
COMPANY_DESCRIPTION=короткое описание деятельности компании
```

> **Совет для продакшена:** обязательно задайте случайный `ADMIN_TOKEN`, чтобы посторонние не могли запускать переиндексацию или просматривать список проиндексированных страниц.

---

### Шаг 2. Запустите сервис

#### Вариант 1: Через Docker Compose (рекомендуется)

```bash
docker compose up -d --build
```

Проверьте состояние сервиса:

```bash
curl -s http://127.0.0.1:3030/api/status
```

#### Вариант 2: Напрямую через Node.js 20+ и `systemd`

1. Выполните первичную индексацию сайта:
   ```bash
   npm run crawl
   # или с явным указанием URL:
   node crawler.mjs https://example.com https://example.com
   ```
2. Проверьте запуск вручную:
   ```bash
   npm start
   ```
3. Для постоянной работы на Linux-сервере создайте юнит `/etc/systemd/system/ai-widget.service`:
   ```ini
   [Unit]
   Description=AI Widget Service
   After=network.target

   [Service]
   Type=simple
   WorkingDirectory=/opt/ai-widget
   ExecStart=/usr/bin/node /opt/ai-widget/server.mjs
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

Откройте в браузере `http://127.0.0.1:3030/` — там доступна встроенная тестовая панель: можно задать вопрос, проверить микрофон/озвучку и посмотреть список проиндексированных страниц.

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

Node.js сервис работает локально на `127.0.0.1:3030` (наружу порт открывать не нужно), а PHP-скрипт безопасно проксирует только чат, статус, конфиг, распознавание голоса (STT) и нейросетевую озвучку (TTS).

1. Скопируйте файлы из `integrations/php/` в публичную директорию вашего сайта:
   - `integrations/php/ai-assistant.php` → `/assets/apps/ai-assistant.php`
   - `integrations/php/ai-widget.js` → `/assets/apps/js/ai-widget.js`
2. Если Node.js сервис работает не на `http://127.0.0.1:3030` (например, в Docker или на другом сервере), укажите адрес одним из способов:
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
   # Ожидаемый ответ: {"ok":true,"ready":true,"crawling":false,"voiceReady":true,"ttsReady":true}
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
| `GROQ_API_KEY` | — | **Обязательно.** Ключ API Groq для LLM и Whisper |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Основная LLM-модель |
| `GROQ_FALLBACK_MODEL` | `openai/gpt-oss-20b` | Резервная модель при HTTP 429 |
| `GROQ_STT_MODEL` | `whisper-large-v3-turbo` | Модель распознавания речи (Whisper) |
| `TARGET_SITE_URL` | `http://127.0.0.1:8084` | URL, с которого краулер забирает HTML |
| `PUBLIC_SITE_URL` | `= TARGET_SITE_URL` | Домен, который подставляется в ссылки ответов |
| `AUTO_CRAWL_ON_START` | `true` | Автоматический краулинг при первом запуске |
| `AUTO_CRAWL_INTERVAL_HOURS` | `0` | Периодическое обновление базы в часах (`24` = раз в сутки) |
| `CRAWL_MAX_PAGES` | `200` | Максимум индексируемых страниц |
| `CRAWL_EXCLUDE_PATHS` | — | Исключённые пути через запятую (например, `/cart,/checkout`) |
| `WIDGET_BRAND_NAME` | `AI Assistant` | Заголовок виджета и текст на кнопке |
| `WIDGET_BADGE` | `AI` | Короткий текст на иконке (1–3 символа) |
| `WIDGET_LOGO_URL` | — | URL картинки логотипа (заменяет `WIDGET_BADGE`) |
| `WIDGET_ACCENT_COLOR` | `#2563EB` | Акцентный цвет (рамка, кнопки, ссылки) |
| `WIDGET_DARK_COLOR` | `#111827` | Основной тёмный цвет шапки и кнопки |
| `WIDGET_POSITION` | `right` | Расположение на экране: `right` или `left` |
| `COMPANY_NAME` | `Our Company` | Название компании для системного промпта |
| `COMPANY_DESCRIPTION` | — | Краткое описание сферы компании |
| `SYSTEM_PROMPT_EXTRA` | — | Дополнительные правила поведения AI |
| `SUPPORTED_LANGS` | `ru,az,en,tr` | Поддерживаемые языки |
| `DEFAULT_LANG` | `ru` | Язык по умолчанию |
| `VOICE_ENABLED` | `true` | Включить запись голоса и `/api/transcribe` |
| `TTS_ENABLED` | `true` | Включить озвучку ответов |
| `TTS_SERVICE_URL` | `http://127.0.0.1:5050` | URL единого Python Neural TTS (`http://tts:5050` в Docker; пусто = только браузерный TTS) |
| `TTS_AZ_URL` / `TTS_EN_URL` / `TTS_TR_URL` / `TTS_RU_URL` | — | Опциональные отдельные URL TTS по языкам (для `RU` поддерживается `GET .../get_audio_file` из `zxcq544/russian_text_to_speech`) |
| `TTS_RU_SPEAKER` / `TTS_RU_SAMPLE_RATE` | `xenia` / `24000` | Голос Silero (`aidar`, `baya`, `kseniya`, `xenia`, `eugene`) и частота (`8000`, `24000`, `48000`) |
| `TTS_EN_VOICE` / `TTS_EN_SPEED` | `af_heart` / `1.0` | Голос и скорость Kokoro-82M ONNX для английского (`af_heart`, `af_bella`, `af_sarah`, `am_adam` и др.) |
| `TTS_TR_SPEAKER` / `TTS_TR_SPEED` | `fahrettin` / `1.0` | Голос и скорость Piper ONNX для турецкого (`fahrettin`, `dfki`, `fettah`) |
| `TTS_AZ_SPEED` | `1.0` | Скорость речи Inflect Micro v2 AZ (`0.5–2.0`) |
| `SOUND_ENABLED` | `true` | Включить звуки интерфейса (Web Audio) |
| `VOICE_MAX_SECONDS` | `60` | Максимальная длительность голосовой записи (5–180 сек) |
| `ADMIN_TOKEN` | — | Токен защиты `POST /api/crawl` и `GET /api/pages` |
| `ALLOWED_ORIGINS` | `*` | Список разрешённых доменов через запятую |
| `TRUST_PROXY` | `false` | Включите `true`, если сервис работает за Nginx / PHP-прокси |
| `RATE_LIMIT_CHAT_RPM` | `20` | Лимит чат-запросов с 1 IP в минуту |
| `RATE_LIMIT_STT_RPM` | `10` | Лимит голосовых запросов с 1 IP в минуту |
| `RATE_LIMIT_TTS_RPM` | `20` | Лимит TTS-запросов с 1 IP в минуту |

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
  data-tts="true"
  defer
></script>
```

Или через глобальный объект `window.AI_WIDGET_CONFIG` до подключения скрипта:

```html
<script>
  window.AI_WIDGET_CONFIG = {
    apiUrl: '/assets/apps/ai-assistant.php', // для PHP-версии
    lang: 'ru',
    position: 'right',
    voice: true,
    sound: true,
    tts: true
  };
</script>
```

Чтобы отключить виджет на конкретной странице (например, на странице оплаты):

```html
<script>window.AI_WIDGET_DISABLED = true;</script>
```

---

## Нейросетевая озвучка (Neural TTS: AZ / EN / TR / RU)

Папка `tts-service/` объединяет четыре специализированных локальных нейросетевых движка в одном FastAPI-сервисе (порт `5050`) с предзагрузкой моделей и LRU-кэшированием WAV:

| Язык | Репозиторий / движок | Особенности |
| :--- | :--- | :--- |
| **AZ** | [HuseynliIlqar/Inflect_Micro_v2_Azerbaijan](https://github.com/HuseynliIlqar/Inflect_Micro_v2_Azerbaijan) | `AzTTS` (`model/`), 24 кГц, ~37 МБ, работает быстрее реального времени на CPU |
| **EN** | [Kokoro-82M ONNX](https://github.com/thewh1teagle/kokoro-onnx) | Естественный женский голос `af_heart`, 24 кГц, нормализация телефонов/email/времени/размеров |
| **TR** | [Piper ONNX (`rhasspy/piper-voices`)](https://huggingface.co/rhasspy/piper-voices) | `tr_TR-fahrettin-medium` (также `dfki`, `fettah`), 22.05 кГц, ~63 МБ, синтез ~0.2–0.5 с на CPU |
| **RU** | [zxcq544/russian_text_to_speech](https://github.com/zxcq544/russian_text_to_speech) | Silero `v3_1_ru`, `translit` + `num2words`, спикер `xenia` (также `aidar`, `baya`, `kseniya`, `eugene`) |

### Запуск Neural TTS

- **Через Docker Compose** — контейнер `tts` уже включён в `docker-compose.yml` и запускается автоматически вместе с виджетом:
  ```bash
  docker compose up -d --build
  curl -s http://127.0.0.1:3030/api/status
  ```
- **Локально без Docker (Python 3.11 + Git LFS)**:
  ```bash
  cd tts-service
  chmod +x setup.sh && ./setup.sh
  source .venv/bin/activate
  uvicorn server:app --host 127.0.0.1 --port 5050
  ```
- **Ресурсы и оптимизация:** все 4 языка (`AZ + EN + TR + RU`) предзагружаются при старте (`TTS_PRELOAD_LANGS=az,en,tr,ru`), синтезируют речь на CPU за **~0.2–1.5 сек** (с нормализацией телефонов, email, времени, процентов и размеров) и требуют ~1–1.5 ГБ RAM без GPU. Состояние моделей доступно на `GET http://tts:5050/health`. Если какие-то языки не нужны, ограничьте их через `TTS_ENABLED_LANGS=az,en,tr,ru`. Если `tts-service` выключен или `TTS_SERVICE_URL` пуст, виджет автоматически переключается на браузерный `speechSynthesis`.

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
4. **Защита админских эндпоинтов.** Задайте `ADMIN_TOKEN` в `.env` и закройте `/api/crawl` и `/api/pages` на уровне Nginx.
5. **Точный rate-limiting за прокси.** Если перед Node.js стоит Nginx или PHP-прокси, установите `TRUST_PROXY=true`, чтобы лимиты считались по реальному IP посетителя, а не по `127.0.0.1`.

---

## Справочник HTTP API

| Метод и путь | Доступ | Назначение |
| :--- | :--- | :--- |
| `GET /api/health` | Публичный | Liveness-проверка (`{"ok":true,"status":"ok","uptimeSec":...}`) |
| `GET /api/status` | Публичный | Состояние базы знаний, модели LLM/STT, готовность голоса |
| `GET /api/config` | Публичный | Безопасная white-label конфигурация для фронтенда (без секретов) |
| `POST /api/chat` | Публичный (rate-limited) | Вопрос в чат: `{"message":"...","history":[...],"lang":"auto"}` |
| `POST /api/transcribe` | Публичный (rate-limited) | Распознавание аудио (JSON `{audioBase64,mimeType,lang}` или raw `audio/*`) |
| `POST /api/tts` | Публичный (rate-limited) | Нейросетевой синтез речи (`{"text":"...","lang":"az\|en\|tr\|ru"}`) → `audio/wav` |
| `POST /api/crawl` | Админ (`ADMIN_TOKEN`) | Ручной запуск переиндексации сайта |
| `GET /api/pages?lang=all` | Админ (`ADMIN_TOKEN`) | Просмотр списка проиндексированных страниц |

---

## Тестирование и разработка

Запуск встроенных автотестов (без установки зависимостей):

```bash
npm test
```

---

## Диагностика частых проблем

| Симптом | Причина и решение |
| :--- | :--- |
| При нажатии на микрофон пишет про HTTPS | Сайт открыт по `http://` на внешнем домене. Включите SSL (`https://`) — браузеры блокируют микрофон на небезопасных страницах. |
| В iframe-режиме микрофон не запрашивает разрешение | Проверьте, что используется актуальный `widget.js` (`allow="microphone; autoplay; clipboard-write"`) и в Nginx нет `Permissions-Policy: microphone=()`. |
| Ошибка `413` при отправке длинного голосового сообщения | Увеличьте `client_max_body_size 12m;` в Nginx и `post_max_size = 16M` в `php.ini` (для PHP-прокси). |
| Виджет отвечает «временно недоступен» | Проверьте `curl http://127.0.0.1:3030/api/status`. В Docker проверьте логи `docker compose logs ai-widget` и `ASSISTANT_UPSTREAM_URL`. |
| `{"ok":true,"ready":false}` в статусе | Не указан `GROQ_API_KEY` в `.env` или база пуста — выполните `npm run crawl` или `POST /api/crawl`. |
| Ссылки в ответах ведут на `127.0.0.1` | Укажите реальный домен в `PUBLIC_SITE_URL=https://example.com` и повторно запустите краулинг. |
| PHP-прокси возвращает ошибку cURL | Установите расширение `php-curl` (`php -m \| grep curl`) и перезапустите PHP-FPM / Apache. |
| Нет озвучки (TTS) на выбранном языке | В браузере/ОС не установлен голосовой пакет для этого языка (для `AZ` автоматически используется fallback на `TR`). |
