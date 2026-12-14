<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function readConfig(): array
{
    $config = [
        'db_host' => getenv('NUMERA_DB_HOST') ?: 'localhost',
        'db_port' => getenv('NUMERA_DB_PORT') ?: '3306',
        'db_name' => getenv('NUMERA_DB_NAME') ?: 'numera',
        'db_user' => getenv('NUMERA_DB_USER') ?: 'root',
        'db_pass' => getenv('NUMERA_DB_PASS') ?: '',
        'admin_key' => getenv('NUMERA_ADMIN_KEY') ?: '',
    ];
    $localPath = __DIR__ . '/config.local.php';
    if (is_file($localPath)) {
        $local = require $localPath;
        if (!is_array($local)) {
            respond(500, ['error' => 'Konfigurasi API tidak valid.']);
        }
        $config = array_merge($config, $local);
    }
    return $config;
}

function adminAuthorized(string $adminKey): bool
{
    $provided = $_SERVER['HTTP_X_ADMIN_KEY'] ?? '';
    return $adminKey !== '' && is_string($provided) && hash_equals($adminKey, $provided);
}

function positiveInteger(mixed $value, string $field, int $max): int
{
    if (!is_int($value) && !(is_string($value) && ctype_digit($value))) {
        throw new InvalidArgumentException("Nilai $field tidak valid.");
    }
    $number = (int) $value;
    if ($number < 0 || $number > $max) {
        throw new InvalidArgumentException("Nilai $field di luar batas.");
    }
    return $number;
}

function requiredText(mixed $value, string $field, int $maxLength): string
{
    if (!is_string($value)) {
        throw new InvalidArgumentException("Nilai $field tidak valid.");
    }
    $text = trim($value);
    if ($text === '' || mb_strlen($text, 'UTF-8') > $maxLength) {
        throw new InvalidArgumentException("Nilai $field tidak valid.");
    }
    return $text;
}

function normalizeResult(mixed $entry): array
{
    if (!is_array($entry)) {
        throw new InvalidArgumentException('Format hasil tidak valid.');
    }
    $clientId = requiredText($entry['id'] ?? null, 'id', 100);
    $userId = requiredText($entry['userId'] ?? 'guest', 'userId', 100);
    $username = requiredText($entry['username'] ?? 'tanpa-akun', 'username', 80);
    $name = requiredText($entry['name'] ?? $username, 'name', 100);
    $type = $entry['type'] ?? null;
    if (is_string($type) && strtolower(trim($type)) === 'ayo berlatih') {
        $type = 'Latihan';
    }
    if (!in_array($type, ['Evaluasi', 'Latihan'], true)) {
        throw new InvalidArgumentException('Jenis hasil tidak valid.');
    }
    $correct = positiveInteger($entry['correct'] ?? null, 'correct', 100);
    $total = positiveInteger($entry['total'] ?? null, 'total', 100);
    $score = positiveInteger($entry['score'] ?? null, 'score', 100);
    $passingScore = positiveInteger($entry['kkm'] ?? 75, 'kkm', 100);
    $completedAt = positiveInteger($entry['t'] ?? null, 't', 9999999999999);
    $status = requiredText($entry['status'] ?? ($score >= $passingScore ? 'Tuntas' : 'Belum Tuntas'), 'status', 20);

    if ($total === 0 || $correct > $total || $score !== (int) round(($correct / $total) * 100)) {
        throw new InvalidArgumentException('Nilai hasil tidak konsisten.');
    }
    if (!in_array($status, ['Tuntas', 'Belum Tuntas'], true)
        || (array_key_exists('kkm', $entry) && $status !== ($score >= $passingScore ? 'Tuntas' : 'Belum Tuntas'))) {
        throw new InvalidArgumentException('Status hasil tidak konsisten.');
    }

    return [
        $clientId,
        $userId,
        $username,
        $name,
        $type,
        $correct,
        $total,
        $score,
        $passingScore,
        $status,
        $completedAt,
    ];
}

$config = readConfig();
$method = $_SERVER['REQUEST_METHOD'] ?? '';

try {
    $pdo = new PDO(
        sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']),
        $config['db_user'],
        $config['db_pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
    );

    if ($method === 'GET' || $method === 'DELETE') {
        if ($config['admin_key'] === '') {
            respond(503, ['error' => 'Kunci admin server belum dikonfigurasi.']);
        }
        if (!adminAuthorized((string) $config['admin_key'])) {
            respond(401, ['error' => 'Kunci admin server tidak valid.']);
        }
        if ($method === 'DELETE') {
            $clientId = requiredText($_GET['id'] ?? null, 'id', 100);
            $delete = $pdo->prepare('DELETE FROM quiz_results WHERE client_id = ?');
            $delete->execute([$clientId]);
            respond(200, ['deleted' => $delete->rowCount() > 0]);
        }
        $statement = $pdo->query(
            'SELECT client_id, user_id, username, student_name, result_type, correct_count,
                    total_count, score, passing_score, result_status, completed_at
             FROM quiz_results ORDER BY completed_at DESC LIMIT 10000'
        );
        $results = array_map(static function (array $row): array {
            return [
                'id' => $row['client_id'],
                'userId' => $row['user_id'],
                'username' => $row['username'],
                'name' => $row['student_name'],
                'type' => $row['result_type'],
                'correct' => (int) $row['correct_count'],
                'total' => (int) $row['total_count'],
                'score' => (int) $row['score'],
                'kkm' => (int) $row['passing_score'],
                'status' => $row['result_status'],
                't' => (int) $row['completed_at'],
                '_shared' => true,
            ];
        }, $statement->fetchAll(PDO::FETCH_ASSOC));
        respond(200, ['results' => $results]);
    }

    if ($method !== 'POST') {
        header('Allow: GET, POST, DELETE');
        respond(405, ['error' => 'Metode tidak diizinkan.']);
    }

    $contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($contentType !== 'application/json') {
        respond(415, ['error' => 'Kirim data dengan format JSON.']);
    }
    $contentLength = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($contentLength > 1048576) {
        respond(413, ['error' => 'Ukuran data terlalu besar.']);
    }
    $body = file_get_contents('php://input', false, null, 0, 1048577);
    if ($body === false || strlen($body) > 1048576) {
        respond(413, ['error' => 'Ukuran data terlalu besar.']);
    }
    $payload = json_decode($body, true);
    $entries = is_array($payload) && array_is_list($payload)
        ? $payload
        : (is_array($payload) ? ($payload['results'] ?? null) : null);
    if (!is_array($entries) || !array_is_list($entries) || count($entries) < 1 || count($entries) > 1000) {
        respond(400, ['error' => 'Daftar hasil tidak valid.']);
    }

    $insert = $pdo->prepare(
        'INSERT INTO quiz_results
            (client_id, user_id, username, student_name, result_type, correct_count,
             total_count, score, passing_score, result_status, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            user_id = VALUES(user_id), username = VALUES(username),
            student_name = VALUES(student_name), result_type = VALUES(result_type),
            correct_count = VALUES(correct_count), total_count = VALUES(total_count),
            score = VALUES(score), passing_score = VALUES(passing_score),
            result_status = VALUES(result_status),
            completed_at = VALUES(completed_at)'
    );
    $pdo->beginTransaction();
    foreach ($entries as $entry) {
        $insert->execute(normalizeResult($entry));
    }
    $pdo->commit();
    respond(200, ['saved' => count($entries)]);
} catch (InvalidArgumentException $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    respond(400, ['error' => $error->getMessage()]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('NUMERA results API: ' . $error->getMessage());
    respond(503, ['error' => 'Server nilai belum siap. Periksa konfigurasi database dan tabel.']);
}
