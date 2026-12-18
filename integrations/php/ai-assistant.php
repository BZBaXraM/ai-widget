<?php
declare(strict_types=1);

/**
 * Same-origin PHP proxy for AI Widget Node.js service.
 *
 * Supported endpoints:
 *   GET  ?action=status       -> GET  /api/status (sanitized public payload)
 *   GET  ?action=config       -> GET  /api/config (white-label UI config)
 *   POST                      -> POST /api/chat
 *   POST ?action=transcribe   -> POST /api/transcribe (Whisper STT audio JSON)
 *
 * Admin endpoints (/api/crawl, /api/pages) are intentionally NOT exposed.
 */

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET', 'POST'], true)) {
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
        http_response_code(403);
        echo json_encode(['error' => 'Cross-origin requests are not allowed'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

$config = [
    'url' => getenv('ASSISTANT_UPSTREAM_URL') ?: 'http://127.0.0.1:3030',
    'timeout' => 45,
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
    http_response_code(500);
    echo json_encode(['error' => 'PHP cURL extension is required'], JSON_UNESCAPED_UNICODE);
    exit;
}

function aiWidgetRequest(string $url, string $method, ?string $jsonBody, int $timeout): array
{
    $ch = curl_init($url);
    $headers = ['Accept: application/json'];
    if (!empty($_SERVER['REMOTE_ADDR'])) {
        $headers[] = 'X-Forwarded-For: ' . $_SERVER['REMOTE_ADDR'];
    }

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
        return ['ok' => false, 'status' => 502, 'error' => $curlErr ?: 'Upstream unavailable', 'data' => null];
    }

    $decoded = json_decode($responseBody, true);
    return [
        'ok' => $httpCode >= 200 && $httpCode < 300 && is_array($decoded),
        'status' => $httpCode > 0 ? $httpCode : 502,
        'error' => is_array($decoded) && isset($decoded['error']) ? (string)$decoded['error'] : null,
        'data' => is_array($decoded) ? $decoded : null,
    ];
}

$action = isset($_GET['action']) && is_string($_GET['action']) ? strtolower(trim($_GET['action'])) : '';

if ($method === 'GET') {
    if ($action === '' || $action === 'status') {
        $res = aiWidgetRequest($upstreamBase . '/api/status', 'GET', null, 6);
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
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($action === 'config') {
        $res = aiWidgetRequest($upstreamBase . '/api/config', 'GET', null, 6);
        if (!$res['ok']) {
            http_response_code(503);
            echo json_encode(['error' => 'Config unavailable'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        echo json_encode($res['data'], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    http_response_code(400);
    echo json_encode(['error' => 'Unsupported action'], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST ?action=transcribe -> Groq Whisper STT via Node.js backend
if ($action === 'transcribe') {
    $maxAudioJsonBytes = 14 * 1024 * 1024; // ~10 MB raw audio encoded in base64
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) === 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Empty audio payload'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (strlen($raw) > $maxAudioJsonBytes) {
        http_response_code(413);
        echo json_encode(['error' => 'Audio payload too large (max 10 MB)'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $input = json_decode($raw, true);
    if (!is_array($input) || empty($input['audioBase64']) || !is_string($input['audioBase64'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid audio JSON payload'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $allowedLangs = ['', 'auto', 'az', 'ru', 'en', 'tr'];
    $lang = isset($input['lang']) && is_string($input['lang']) ? strtolower(trim($input['lang'])) : '';
    if (!in_array($lang, $allowedLangs, true)) {
        $lang = '';
    }

    $mimeType = isset($input['mimeType']) && is_string($input['mimeType']) ? substr(trim($input['mimeType']), 0, 64) : 'audio/webm';

    $payload = json_encode([
        'audioBase64' => $input['audioBase64'],
        'mimeType' => $mimeType,
        'lang' => $lang,
    ], JSON_UNESCAPED_UNICODE);

    $res = aiWidgetRequest($upstreamBase . '/api/transcribe', 'POST', $payload ?: '{}', min(45, $timeout));
    if (!$res['ok']) {
        http_response_code($res['status'] >= 400 ? $res['status'] : 502);
        echo json_encode([
            'error' => $res['error'] ?: 'Voice transcription is temporarily unavailable',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $data = $res['data'];
    echo json_encode([
        'text' => (string)($data['text'] ?? ''),
        'language' => $data['language'] ?? null,
        'duration' => $data['duration'] ?? null,
    ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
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

$message = isset($input['message']) && is_string($input['message']) ? trim($input['message']) : '';
if ($message === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Message is required'], JSON_UNESCAPED_UNICODE);
    exit;
}
if (mb_strlen($message, 'UTF-8') > 2000) {
    http_response_code(400);
    echo json_encode(['error' => 'Message is too long (max 2000 chars)'], JSON_UNESCAPED_UNICODE);
    exit;
}

$allowedLangs = ['auto', 'az', 'ru', 'en', 'tr'];
$lang = isset($input['lang']) && is_string($input['lang']) ? strtolower(trim($input['lang'])) : 'auto';
if (!in_array($lang, $allowedLangs, true)) {
    $lang = 'auto';
}

$history = [];
if (isset($input['history']) && is_array($input['history'])) {
    foreach (array_slice($input['history'], -12) as $turn) {
        if (!is_array($turn)) {
            continue;
        }
        $role = $turn['role'] ?? '';
        $content = $turn['content'] ?? '';
        if (in_array($role, ['user', 'assistant'], true) && is_string($content)) {
            $trimmed = trim($content);
            if ($trimmed !== '') {
                $history[] = [
                    'role' => $role,
                    'content' => mb_substr($trimmed, 0, 2000, 'UTF-8'),
                ];
            }
        }
    }
}

$payload = json_encode([
    'message' => $message,
    'history' => $history,
    'lang' => $lang,
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

$res = aiWidgetRequest($upstreamBase . '/api/chat', 'POST', $payload ?: '{}', $timeout);

if (!$res['ok']) {
    http_response_code($res['status'] >= 400 ? $res['status'] : 502);
    echo json_encode([
        'error' => $res['error'] ?: 'Assistant service is temporarily unavailable',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$data = $res['data'];
echo json_encode([
    'reply' => (string)($data['reply'] ?? ''),
    'sources' => is_array($data['sources'] ?? null) ? $data['sources'] : [],
    'detectedLang' => (string)($data['detectedLang'] ?? $lang),
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
