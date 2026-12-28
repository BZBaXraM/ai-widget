<?php
declare(strict_types=1);

/**
 * Same-origin PHP proxy for FLAZER AI Voice Sales Manager (assistant/).
 *
 * Supported public endpoints:
 *   GET  ?action=status       -> GET  /api/status (sanitized public payload)
 *   GET  ?action=config       -> GET  /api/config (white-label UI config)
 *   GET  ?action=catalog&q=.. -> GET  /api/catalog/search (public catalog search & verified contacts)
 *   GET  ?action=resolve&url= -> GET  /api/resolve-page (проверка адреса «открыть раздел» голосового агента)
 *   POST [?stream=1]          -> POST /api/chat (JSON или потоковый ответ Server-Sent Events; conversation_id)
 *   POST ?action=session      -> POST /api/session (ElevenLabs ConvAI signed URL / live pipeline config)
 *   POST ?action=tts          -> POST /api/tts (ElevenLabs Streaming TTS audio/mpeg)
 *   POST ?action=transcribe   -> POST /api/transcribe (ElevenLabs Scribe v2 STT, JSON base64 or raw audio/*)
 *   POST ?action=leads        -> POST /api/leads (Order Lead Card FLZ-...)
 *
 * Admin endpoints (/api/crawl, /api/pages, /api/agent/sync, GET /api/leads) are NOT exposed.
 */

header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');

$action = isset($_GET['action']) && is_string($_GET['action']) ? strtolower(trim($_GET['action'])) : '';
if ($action !== 'tts') {
    header('Content-Type: application/json; charset=UTF-8');
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Content-Type: application/json; charset=UTF-8');
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

// Same-origin guard when Origin header is present (browsers send it on POST)
if (!empty($_SERVER['HTTP_ORIGIN']) && !empty($_SERVER['HTTP_HOST'])) {
    $originHost = strtolower((string)parse_url($_SERVER['HTTP_ORIGIN'], PHP_URL_HOST));
    $originPort = parse_url($_SERVER['HTTP_ORIGIN'], PHP_URL_PORT);
    $originAuthority = $originHost . ($originPort ? ':' . $originPort : '');
    $serverAuthority = strtolower((string)$_SERVER['HTTP_HOST']);
    if ($originHost !== '' && $originAuthority !== $serverAuthority && $originHost !== preg_replace('/:[0-9]+$/', '', $serverAuthority)) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(403);
        echo json_encode(['error' => 'Cross-origin requests are not allowed'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

$config = [
    'url' => getenv('ASSISTANT_UPSTREAM_URL') ?: 'http://127.0.0.1:3030',
    'timeout' => 45,
    // Тот же секрет, что VISITOR_IP_SECRET в .env ассистента
    'visitor_secret' => getenv('ASSISTANT_VISITOR_SECRET') ?: '',
];

// Optional local PHP override (supports both MODX layout and standalone layout)
$candidateConfigPaths = [
    dirname(__DIR__, 2) . '/core/config/assistant.local.php',
    __DIR__ . '/assistant.local.php',
];
foreach ($candidateConfigPaths as $localConfigPath) {
    if (is_file($localConfigPath)) {
        $loaded = include $localConfigPath;
        if (is_array($loaded)) {
            if (!empty($loaded['url']) && is_string($loaded['url'])) {
                $config['url'] = $loaded['url'];
            }
            if (!empty($loaded['visitor_secret']) && is_string($loaded['visitor_secret'])) {
                $config['visitor_secret'] = $loaded['visitor_secret'];
            }
            if (!empty($loaded['timeout']) && is_numeric($loaded['timeout'])) {
                $config['timeout'] = max(5, min(120, (int)$loaded['timeout']));
            }
        }
        break;
    }
}

$upstreamBase = rtrim($config['url'], '/');
$timeout = (int)$config['timeout'];

if (!function_exists('curl_init')) {
    header('Content-Type: application/json; charset=UTF-8');
    http_response_code(500);
    echo json_encode(['error' => 'PHP cURL extension is required'], JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * IP посетителя для лимитов ассистента. С общим секретом адрес подписан (X-Visitor-*), и сервис верит ему
 * даже за чужим прокси (Render, Cloudflare): иначе все посетители сайта делили бы один лимит на IP этого сервера.
 */
function flazerVisitorHeaders(): array
{
    global $config;
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if ($ip === '') {
        return [];
    }
    $headers = ['X-Forwarded-For: ' . $ip];
    $secret = (string)($config['visitor_secret'] ?? '');
    if ($secret !== '') {
        $ts = (string)time();
        $headers[] = 'X-Visitor-IP: ' . $ip;
        $headers[] = 'X-Visitor-Time: ' . $ts;
        $headers[] = 'X-Visitor-Signature: ' . hash_hmac('sha256', $ts . '.' . $ip, $secret);
    }
    return $headers;
}

function flazerProxyJson(string $url, string $method, ?string $jsonBody, int $timeout): array
{
    $ch = curl_init($url);
    $headers = ['Accept: application/json'];
    $headers = array_merge($headers, flazerVisitorHeaders());

    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_FOLLOWLOCATION => false,
    ];

    if ($method === 'POST') {
        $headers[] = 'Content-Type: application/json; charset=UTF-8';
        $opts[CURLOPT_POST] = true;
        $opts[CURLOPT_POSTFIELDS] = $jsonBody ?? '{}';
    }

    $opts[CURLOPT_HTTPHEADER] = $headers;
    curl_setopt_array($ch, $opts);

    $responseBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($responseBody === false) {
        // Текст cURL содержит внутренний адрес ассистента: он остаётся в журнале PHP.
        error_log('[ai-assistant] upstream: ' . $curlErr);
        return ['ok' => false, 'status' => 502, 'error' => 'Assistant service is temporarily unavailable', 'data' => null];
    }

    $decoded = json_decode($responseBody, true);
    return [
        'ok' => $httpCode >= 200 && $httpCode < 300 && is_array($decoded),
        'status' => $httpCode > 0 ? $httpCode : 502,
        'error' => is_array($decoded) && isset($decoded['error']) ? (string)$decoded['error'] : null,
        'data' => is_array($decoded) ? $decoded : null,
    ];
}

function flazerProxyRawPost(string $url, string $body, string $contentType, int $timeout): array
{
    $ch = curl_init($url);
    $headers = ['Content-Type: ' . $contentType];
    $headers = array_merge($headers, flazerVisitorHeaders());

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => $headers,
    ]);

    $responseBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $respContentType = (string)curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    curl_close($ch);

    if ($responseBody === false) {
        error_log('[ai-assistant] upstream: ' . $curlErr);
        return ['ok' => false, 'status' => 502, 'error' => 'Assistant service is temporarily unavailable', 'body' => '', 'contentType' => 'application/json'];
    }

    return [
        'ok' => $httpCode >= 200 && $httpCode < 300,
        'status' => $httpCode > 0 ? $httpCode : 502,
        'error' => null,
        'body' => $responseBody,
        'contentType' => $respContentType ?: 'application/octet-stream',
    ];
}

// GET endpoints
if ($method === 'GET') {
    if ($action === '' || $action === 'status') {
        $res = flazerProxyJson($upstreamBase . '/api/status', 'GET', null, 6);
        if (!$res['ok']) {
            http_response_code(503);
            echo json_encode(['ok' => false, 'ready' => false, 'crawling' => false, 'voiceReady' => false], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $d = $res['data'];
        echo json_encode([
            'ok' => true,
            'ready' => !empty($d['ready']) && !empty($d['hasApiKey']),
            'crawling' => !empty($d['crawling']),
            'voiceReady' => !empty($d['voiceReady']),
            'provider' => $d['provider'] ?? 'elevenlabs',
            'headerBrand' => $d['headerBrand'] ?? 'Flazer Products',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'config') {
        $res = flazerProxyJson($upstreamBase . '/api/config', 'GET', null, 6);
        if (!$res['ok']) {
            http_response_code(503);
            echo json_encode(['error' => 'Config unavailable'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        echo json_encode($res['data'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    if ($action === 'catalog') {
        $q = isset($_GET['q']) && is_string($_GET['q']) ? trim($_GET['q']) : '';
        $lang = isset($_GET['lang']) && is_string($_GET['lang']) ? trim($_GET['lang']) : 'auto';
        $intent = isset($_GET['intent']) && is_string($_GET['intent']) ? trim($_GET['intent']) : '';
        $qs = http_build_query(['q' => $q, 'lang' => $lang, 'intent' => $intent]);
        $res = flazerProxyJson($upstreamBase . '/api/catalog/search?' . $qs, 'GET', null, 10);
        http_response_code($res['ok'] ? 200 : ($res['status'] >= 400 ? $res['status'] : 502));
        echo json_encode($res['data'] ?? ['error' => $res['error'] ?: 'Catalog search unavailable'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    if ($action === 'resolve') {
        $u = isset($_GET['url']) && is_string($_GET['url']) ? substr(trim($_GET['url']), 0, 500) : '';
        $res = flazerProxyJson($upstreamBase . '/api/resolve-page?' . http_build_query(['url' => $u]), 'GET', null, 6);
        http_response_code($res['ok'] ? 200 : ($res['status'] >= 400 ? $res['status'] : 502));
        echo json_encode($res['data'] ?? ['ok' => false, 'error' => $res['error'] ?: 'Unavailable'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    http_response_code(400);
    echo json_encode(['error' => 'Unsupported action'], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST ?action=session -> ElevenLabs ConvAI signed WebSocket URL or live pipeline config
if ($action === 'session') {
    $raw = file_get_contents('php://input');
    $res = flazerProxyJson($upstreamBase . '/api/session', 'POST', ($raw !== false && $raw !== '') ? $raw : '{}', 15);
    http_response_code($res['ok'] ? 200 : ($res['status'] >= 400 ? $res['status'] : 502));
    echo json_encode($res['data'] ?? ['error' => $res['error'] ?: 'Session unavailable'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

// POST ?action=tts -> ElevenLabs Streaming TTS (returns binary audio/mpeg)
if ($action === 'tts') {
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) === 0 || strlen($raw) > 32768) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(400);
        echo json_encode(['error' => 'Invalid TTS payload'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $res = flazerProxyRawPost($upstreamBase . '/api/tts', $raw, 'application/json; charset=UTF-8', min(45, $timeout));
    if (!$res['ok']) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code($res['status'] >= 400 ? $res['status'] : 502);
        echo $res['body'] !== '' ? $res['body'] : json_encode(['error' => $res['error'] ?: 'TTS unavailable'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    header('Content-Type: ' . $res['contentType']);
    header('Content-Length: ' . strlen($res['body']));
    echo $res['body'];
    exit;
}

// POST ?action=leads -> Order Lead Card submission (FLZ-...)
if ($action === 'leads') {
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 65536) {
        http_response_code(413);
        echo json_encode(['error' => 'Request body too large'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $res = flazerProxyJson($upstreamBase . '/api/leads', 'POST', $raw ?: '{}', 15);
    // 201 — новая заявка, 200 — повтор (duplicate), 4xx — отказ ассистента
    http_response_code($res['status'] >= 200 ? $res['status'] : 502);
    echo json_encode($res['data'] ?? ['error' => $res['error'] ?: 'Lead submission unavailable'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

// POST ?action=transcribe -> ElevenLabs Scribe v2 STT (JSON base64 or raw audio/*)
if ($action === 'transcribe') {
    $maxAudioBytes = 5 * 1024 * 1024; // base64 от 3 МБ — предел сервиса
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) === 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Empty audio payload'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (strlen($raw) > $maxAudioBytes) {
        http_response_code(413);
        echo json_encode(['error' => 'Audio payload too large (max 3 MB)'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $reqContentType = strtolower(trim((string)($_SERVER['CONTENT_TYPE'] ?? 'application/json')));
    $langParam = isset($_GET['lang']) && is_string($_GET['lang']) ? strtolower(trim($_GET['lang'])) : '';
    $qs = $langParam !== '' ? ('?lang=' . rawurlencode($langParam)) : '';

    if (str_contains($reqContentType, 'application/json')) {
        $res = flazerProxyJson($upstreamBase . '/api/transcribe' . $qs, 'POST', $raw, min(45, $timeout));
        http_response_code($res['ok'] ? 200 : ($res['status'] >= 400 ? $res['status'] : 502));
        echo json_encode($res['data'] ?? ['error' => $res['error'] ?: 'Transcription unavailable'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    $res = flazerProxyRawPost($upstreamBase . '/api/transcribe' . $qs, $raw, $reqContentType ?: 'audio/webm', min(45, $timeout));
    http_response_code($res['ok'] ? 200 : ($res['status'] >= 400 ? $res['status'] : 502));
    echo $res['body'] !== '' ? $res['body'] : json_encode(['error' => $res['error'] ?: 'Transcription unavailable'], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST -> Chat proxy
$raw = file_get_contents('php://input');
if ($raw === false || strlen($raw) > 65536) {
    http_response_code(413);
    echo json_encode(['error' => 'Request body too large'], JSON_UNESCAPED_UNICODE);
    exit;
}

$input = json_decode($raw, true);
if (!is_array($input)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON payload'], JSON_UNESCAPED_UNICODE);
    exit;
}

$message = isset($input['message']) && is_string($input['message']) ? $input['message'] : '';

$allowedLangs = ['auto', 'az', 'ru', 'en', 'tr'];
$lang = isset($input['lang']) && is_string($input['lang']) ? strtolower(trim($input['lang'])) : 'auto';
if (!in_array($lang, $allowedLangs, true)) {
    $lang = 'auto';
}

// История диалога хранится на сервере ассистента по conversation_id; историю из браузера не передаём.
$conversationId = isset($input['conversation_id']) && is_string($input['conversation_id'])
    && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $input['conversation_id'])
    ? strtolower($input['conversation_id']) : null;

$wantsStream = (isset($_GET['stream']) && $_GET['stream'] === '1')
    || (isset($input['stream']) && $input['stream'] === true)
    || str_contains((string)($_SERVER['HTTP_ACCEPT'] ?? ''), 'text/event-stream');

// Проверку пустого/длинного сообщения делает сервер ассистента — с сообщениями на языке посетителя.
$payload = json_encode([
    'message' => $message,
    'conversation_id' => $conversationId,
    'lang' => $lang,
    'stream' => $wantsStream,
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

if ($wantsStream) {
    flazerProxyChatStream($upstreamBase . '/api/chat', $payload ?: '{}', $timeout);
    exit;
}

$res = flazerProxyJson($upstreamBase . '/api/chat', 'POST', $payload ?: '{}', $timeout);

if (!$res['ok']) {
    http_response_code($res['status'] >= 400 ? $res['status'] : 502);
    echo json_encode(
        is_array($res['data']) && isset($res['data']['error'])
            ? $res['data']
            : ['error' => $res['error'] ?: 'Assistant service is temporarily unavailable'],
        JSON_UNESCAPED_UNICODE
    );
    exit;
}

echo json_encode($res['data'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

/**
 * Потоковый ответ чата (Server-Sent Events): куски ответа сервера ассистента сразу уходят в браузер.
 * Если посетитель закрыл соединение, запрос к ассистенту прерывается.
 */
function flazerProxyChatStream(string $url, string $jsonBody, int $timeout): void
{
    @ini_set('zlib.output_compression', '0');
    @ini_set('output_buffering', '0');
    @ini_set('implicit_flush', '1');
    if (function_exists('apache_setenv')) {
        @apache_setenv('no-gzip', '1');
    }
    while (ob_get_level() > 0) {
        @ob_end_flush();
    }
    ignore_user_abort(false);

    $status = 0;
    $contentType = '';
    $started = false;

    $ch = curl_init($url);
    $headers = ['Content-Type: application/json; charset=UTF-8', 'Accept: text/event-stream'];
    $headers = array_merge($headers, flazerVisitorHeaders());
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $jsonBody,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_CONNECTTIMEOUT => 5,
        // Модель отвечает до 45 с, и ещё один запрос может переписать ответ на нужный язык.
        CURLOPT_TIMEOUT => max($timeout, 120),
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_HEADERFUNCTION => function ($ch, string $line) use (&$status, &$contentType): int {
            if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $m)) {
                $status = (int)$m[1];
            } elseif (stripos($line, 'Content-Type:') === 0) {
                $contentType = trim(substr($line, 13));
            }
            return strlen($line);
        },
        CURLOPT_WRITEFUNCTION => function ($ch, string $chunk) use (&$status, &$contentType, &$started): int {
            if (!$started) {
                $started = true;
                http_response_code($status > 0 ? $status : 502);
                header('Content-Type: ' . ($contentType !== '' ? $contentType : 'application/json; charset=UTF-8'));
                header('Cache-Control: no-store, no-transform');
                header('X-Accel-Buffering: no');
            }
            echo $chunk;
            @flush();
            return connection_aborted() ? 0 : strlen($chunk);
        },
    ]);

    $ok = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);

    if ($ok === false) {
        error_log('[ai-assistant] stream: ' . $err);
    }
    if (!$started) {
        header('Content-Type: application/json; charset=UTF-8');
        http_response_code(502);
        echo json_encode(['error' => 'Assistant service is temporarily unavailable', 'code' => 'upstream_unavailable'], JSON_UNESCAPED_UNICODE);
    }
}
