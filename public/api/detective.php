<?php
// Version PHP (production) de l'API du détective. Miroir de api/detective.ts (dev). PHP 7.2+.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const DET_MIN = 5;
const DET_MAX = 8;
const DET_VERDICTS = ['aucun', 'humain', 'ia', 'incertain'];

function det_json(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function det_len(string $t): int
{
    return function_exists('mb_strlen') ? mb_strlen($t, 'UTF-8') : strlen($t);
}

function det_sanitize(string $t): string
{
    $t = str_replace(["\r\n", "\r"], "\n", $t);
    $t = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $t);
    $t = (string) preg_replace('/[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2064}\x{2066}-\x{2069}\x{FEFF}\x{00AD}\x{E0000}-\x{E007F}]/u', '', $t);
    $t = (string) preg_replace('/\n{4,}/', "\n\n\n", $t);
    return trim($t);
}

function det_normalize(string $t): string
{
    $t = function_exists('mb_strtolower') ? mb_strtolower($t, 'UTF-8') : strtolower($t);
    $t = strtr($t, ['à' => 'a', 'â' => 'a', 'ä' => 'a', 'ç' => 'c', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'œ' => 'oe', 'æ' => 'ae']);
    return trim((string) preg_replace('/[^a-z0-9]+/', ' ', $t));
}

function det_int($v, int $min, int $max, int $fallback): int
{
    return (is_int($v) || is_float($v)) ? max($min, min($max, (int) round($v))) : $fallback;
}

function det_signals($meta, string $text): string
{
    $think = (is_array($meta) && isset($meta['thinkMs']) && is_numeric($meta['thinkMs'])) ? number_format($meta['thinkMs'] / 1000, 1, '.', '') . ' s' : 'inconnu';
    $keys = (is_array($meta) && isset($meta['keys']) && is_numeric($meta['keys'])) ? (string) (int) $meta['keys'] : 'inconnu';
    $pasted = (is_array($meta) && !empty($meta['pasted'])) ? 'OUI' : 'non';
    return '<signaux_techniques>temps avant envoi: ' . $think . ' ; longueur: ' . det_len($text) . ' caractères ; frappes clavier: ' . $keys . ' ; texte collé: ' . $pasted . '</signaux_techniques>';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    det_json(405, ['error' => 'Méthode non autorisée.']);
}

$apiKey = getenv('GEMINI_API_KEY');
$config = is_file(__DIR__ . '/config.php') ? require __DIR__ . '/config.php' : [];
if (!is_array($config)) {
    $config = [];
}
if (!$apiKey) {
    $apiKey = $config['GEMINI_API_KEY'] ?? '';
}
if (!$apiKey) {
    det_json(503, ['error' => 'Le détective est en congé : GEMINI_API_KEY manquante.']);
}

$cfg = is_file(__DIR__ . '/detective-prompt.php') ? require __DIR__ . '/detective-prompt.php' : [];
if (!is_array($cfg) || empty($cfg['prompt'])) {
    det_json(500, ['error' => 'Le détective est mal configuré.']);
}

$rawBody = file_get_contents('php://input');
if ($rawBody === false || strlen($rawBody) > 40000) {
    det_json(413, ['error' => 'Requête invalide ou trop volumineuse.']);
}
$request = json_decode($rawBody, true);
$incoming = is_array($request) ? ($request['messages'] ?? null) : null;
if (!is_array($incoming) || count($incoming) < 1 || count($incoming) > DET_MAX * 2 + 2) {
    det_json(400, ['error' => 'Conversation invalide.']);
}

$turns = [];
foreach ($incoming as $m) {
    $role = is_array($m) ? ($m['role'] ?? null) : null;
    $text = is_array($m) ? ($m['text'] ?? null) : null;
    if (($role !== 'user' && $role !== 'model') || !is_string($text)) {
        det_json(400, ['error' => 'Conversation invalide.']);
    }
    $clean = det_sanitize($text);
    if ($clean === '' || det_len($clean) > ($role === 'user' ? 1200 : 3000)) {
        det_json(400, ['error' => 'Message vide ou trop long.']);
    }
    $turns[] = ['role' => $role, 'text' => $clean, 'meta' => $role === 'user' ? ($m['meta'] ?? null) : null];
}
if ($turns[count($turns) - 1]['role'] !== 'user') {
    det_json(400, ['error' => 'Le dernier message doit venir du visiteur.']);
}
$answers = 0;
foreach ($turns as $t) {
    if ($t['role'] === 'user') {
        $answers++;
    }
}
if ($answers > DET_MAX) {
    det_json(400, ['error' => 'Interrogatoire terminé.']);
}

$contents = [];
if ($turns[0]['role'] === 'model') {
    $contents[] = ['role' => 'user', 'parts' => [['text' => "(L'interrogatoire commence.)"]]];
}
foreach ($turns as $t) {
    if ($t['role'] === 'model') {
        $contents[] = ['role' => 'model', 'parts' => [['text' => $t['text']]]];
    } else {
        $safe = str_replace(['<', '>'], ['‹', '›'], $t['text']);
        $contents[] = ['role' => 'user', 'parts' => [['text' => det_signals($t['meta'], $t['text']) . "\n<message_visiteur>\n" . $safe . "\n</message_visiteur>"]]];
    }
}

$state = $answers < DET_MIN ? 'Tu ne peux pas conclure.' : ($answers >= DET_MAX ? 'Tu DOIS conclure maintenant (done=true).' : 'Tu peux conclure si ton avis est solide.');
$system = $cfg['prompt'] . "\n\nÉTAT DE LA PARTIE (canal de confiance) : REPONSE " . $answers . '/' . DET_MAX . '. ' . $state;

$model = getenv('GEMINI_MODEL') ?: ($config['GEMINI_MODEL'] ?? 'gemini-3.5-flash-lite');
$url = 'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode($model) . ':generateContent';
$jsonBody = json_encode([
    'systemInstruction' => ['parts' => [['text' => $system]]],
    'contents' => $contents,
    'generationConfig' => [
        'temperature' => 0.9,
        'maxOutputTokens' => 1024,
        'responseMimeType' => 'application/json',
        'responseSchema' => [
            'type' => 'OBJECT',
            'properties' => [
                'reply' => ['type' => 'STRING'],
                'suspicion' => ['type' => 'INTEGER'],
                'done' => ['type' => 'BOOLEAN'],
                'verdict' => ['type' => 'STRING', 'enum' => DET_VERDICTS],
                'confidence' => ['type' => 'INTEGER'],
                'reasons' => ['type' => 'ARRAY', 'items' => ['type' => 'STRING']],
            ],
            'required' => ['reply', 'suspicion', 'done', 'verdict', 'confidence', 'reasons'],
        ],
    ],
], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);

$curl = curl_init($url);
curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $jsonBody,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $apiKey],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_TIMEOUT => 30,
]);
$responseText = curl_exec($curl);
$status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
curl_close($curl);

$result = is_string($responseText) ? json_decode($responseText, true) : null;
if (!is_array($result) || $status < 200 || $status >= 300) {
    error_log('Detective Gemini error, HTTP ' . $status);
    det_json(502, ['error' => 'Le détective a perdu sa ligne. Réessayez.']);
}

$raw = '';
foreach ($result['candidates'][0]['content']['parts'] ?? [] as $part) {
    if (isset($part['text']) && is_string($part['text'])) {
        $raw .= $part['text'];
    }
}
$raw = trim((string) preg_replace('/\s*```$/', '', (string) preg_replace('/^```(?:json)?\s*/i', '', trim($raw))));
$out = json_decode($raw, true);
if (!is_array($out)) {
    $out = ['reply' => $raw];
}
$reply = isset($out['reply']) && is_string($out['reply']) ? trim($out['reply']) : '';
if ($reply === '') {
    det_json(502, ['error' => 'Le détective est resté muet. Réessayez.']);
}

$leaked = false;
$nreply = det_normalize($reply);
foreach ($cfg['leak'] ?? [] as $needle) {
    $needle = det_normalize((string) $needle);
    if ($needle !== '' && strpos($nreply, $needle) !== false) {
        $leaked = true;
    }
}
if ($leaked) {
    $blocked = $cfg['blocked'] ?? ['Nice try. 🕵️'];
    $reply = (string) $blocked[array_rand($blocked)];
}

$suspicion = det_int($out['suspicion'] ?? null, 0, 100, 50);
$done = $answers >= DET_MAX || ($answers >= DET_MIN && ($out['done'] ?? false) === true && !$leaked);
$verdict = 'aucun';
$confidence = 0;
$reasons = [];
if ($done) {
    $v = $out['verdict'] ?? '';
    $verdict = (is_string($v) && in_array($v, DET_VERDICTS, true) && $v !== 'aucun') ? $v : 'incertain';
    $confidence = det_int($out['confidence'] ?? null, 0, 100, 50);
    foreach (is_array($out['reasons'] ?? null) ? $out['reasons'] : [] as $r) {
        if (is_string($r) && count($reasons) < 4) {
            $reasons[] = $r;
        }
    }
}

det_json(200, ['reply' => $reply, 'suspicion' => $suspicion, 'done' => $done, 'verdict' => $verdict, 'confidence' => $confidence, 'reasons' => $reasons, 'answers' => $answers]);
