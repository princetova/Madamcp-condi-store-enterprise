<?php
declare(strict_types=1);

const SHOP_SMS_RECIPIENTS = ['2347039395495', '2347085308053'];

final class OrderProblem extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function orderSettings(): array
{
    $path = __DIR__ . '/config.php';
    if (!is_file($path)) {
        throw new OrderProblem(503, 'Online orders are temporarily unavailable. Please contact the shop directly.');
    }
    $settings = require $path;
    if (!is_array($settings) || strlen((string) ($settings['rate_secret'] ?? '')) < 32) {
        throw new RuntimeException('Order configuration is incomplete.');
    }
    return $settings;
}

function orderDatabase(array $settings): PDO
{
    return new PDO($settings['dsn'], $settings['database_user'], $settings['database_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function normaliseOrder(array $payload, array $products): array
{
    $id = $payload['requestId'] ?? '';
    if (!is_string($id) || !preg_match('/\A[a-f0-9]{32}\z/', $id)) {
        throw new OrderProblem(422, 'Reload the cart and try again.');
    }
    $phone = $payload['phone'] ?? '';
    if (!is_string($phone) || strlen($phone) > 40 || !preg_match('/\A[+0-9 ().-]+\z/', $phone)) {
        throw new OrderProblem(422, 'Enter a valid phone number.');
    }
    $phone = preg_replace('/[ ().-]/', '', $phone);
    if (preg_match('/\A0[789][01][0-9]{8}\z/', $phone)) {
        $phone = '+234' . substr($phone, 1);
    } elseif (preg_match('/\A234[789][01][0-9]{8}\z/', $phone)) {
        $phone = '+' . $phone;
    }
    if (!preg_match('/\A\+[1-9][0-9]{7,14}\z/', $phone)
        || (str_starts_with($phone, '+234') && !preg_match('/\A\+234[789][01][0-9]{8}\z/', $phone))) {
        throw new OrderProblem(422, 'Enter a Nigerian mobile number or a number with its international country code.');
    }

    $request = $payload['specialRequest'] ?? '';
    if (!is_string($request) || strlen($request) > 2000 || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f]/', $request)) {
        throw new OrderProblem(422, 'Keep your special request within 500 characters.');
    }
    $request = trim($request);
    if (preg_match_all('/./us', $request) > 500) {
        throw new OrderProblem(422, 'Keep your special request within 500 characters.');
    }

    $submitted = $payload['items'] ?? null;
    if (!is_array($submitted) || !array_is_list($submitted) || count($submitted) > count($products)) {
        throw new OrderProblem(422, 'Reload the cart and check your items.');
    }
    $names = array_column($products, 'name', 'id');
    $items = [];
    foreach ($submitted as $item) {
        $productId = is_array($item) ? ($item['id'] ?? null) : null;
        $quantity = is_array($item) ? ($item['quantity'] ?? null) : null;
        if (!is_string($productId) || !isset($names[$productId]) || isset($items[$productId])
            || !is_int($quantity) || $quantity < 1 || $quantity > 99) {
            throw new OrderProblem(422, 'One of the cart items is invalid. Reload the cart and check your items.');
        }
        $items[$productId] = ['id' => $productId, 'name' => $names[$productId], 'quantity' => $quantity];
    }
    if (!$items && $request === '') {
        throw new OrderProblem(422, 'Add an item or tell us what you are looking for.');
    }
    ksort($items);
    return ['id' => $id, 'phone' => $phone, 'note' => $request, 'items' => array_values($items)];
}

function existingOrder(PDO $db, string $id, string $fingerprint): ?string
{
    $query = $db->prepare('SELECT reference, fingerprint FROM orders WHERE request_id = ?');
    $query->execute([$id]);
    $row = $query->fetch();
    if (!$row) {
        return null;
    }
    if (!hash_equals($row['fingerprint'], $fingerprint)) {
        throw new OrderProblem(409, 'This request ID has already been used. Reload the cart and try again.');
    }
    return $row['reference'];
}

function saveOrder(PDO $db, array $order, string $ipHash, callable $notify): string
{
    $itemsJson = json_encode($order['items'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    $fingerprint = hash('sha256', json_encode([$order['phone'], $order['note'], $order['items']], JSON_THROW_ON_ERROR));
    if ($reference = existingOrder($db, $order['id'], $fingerprint)) {
        return $reference;
    }

    $now = time();
    foreach ([['ip_hash', $ipHash, 8], ['customer_phone', $order['phone'], 5]] as [$column, $value, $limit]) {
        $query = $db->prepare("SELECT COUNT(*) FROM orders WHERE $column = ? AND created_at >= ?");
        $query->execute([$value, $now - 600]);
        if ((int) $query->fetchColumn() >= $limit) {
            throw new OrderProblem(429, 'Too many recent requests. Please wait a few minutes or contact the shop directly.');
        }
    }

    $reference = 'MC-' . strtoupper(bin2hex(random_bytes(5)));
    $db->beginTransaction();
    try {
        $insert = $db->prepare('INSERT INTO orders
            (request_id, reference, fingerprint, customer_phone, special_request, items_json, ip_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $insert->execute([$order['id'], $reference, $fingerprint, $order['phone'], $order['note'], $itemsJson, $ipHash, $now]);
        $alert = $db->prepare('INSERT INTO order_alerts (request_id, recipient, state) VALUES (?, ?, ?)');
        foreach (SHOP_SMS_RECIPIENTS as $recipient) {
            $alert->execute([$order['id'], $recipient, 'pending']);
        }
        $db->commit();
    } catch (Throwable $failure) {
        $db->rollBack();
        if ($reference = existingOrder($db, $order['id'], $fingerprint)) {
            return $reference;
        }
        throw $failure;
    }

    $update = $db->prepare('UPDATE order_alerts SET state = ?, message_id = ? WHERE request_id = ? AND recipient = ?');
    foreach (SHOP_SMS_RECIPIENTS as $recipient) {
        try {
            [$state, $messageId] = $notify($recipient, orderAlertText($reference, $order));
            $update->execute([$state, $messageId, $order['id'], $recipient]);
        } catch (Throwable) {
            error_log('Madamcp alert state could not be recorded for ' . $reference);
        }
    }
    return $reference;
}

function orderAlertText(string $reference, array $order): string
{
    $items = array_map(static fn(array $item): string => $item['quantity'] . 'x ' . $item['name'], $order['items']);
    $body = 'Madamcp ' . $reference . '. Call ' . $order['phone'] . '. '
        . ($items ? 'Items: ' . implode(', ', $items) . '. ' : 'Special request. ');
    if ($order['note'] !== '') {
        $body .= 'Note: ' . preg_replace('/\s+/u', ' ', $order['note']);
    }
    if (strlen($body) > 270) {
        preg_match('/\A.{0,230}/us', $body, $excerpt);
        $body = $excerpt[0] . '... Full request in order inbox.';
    }
    return $body;
}

function termiiNotifier(array $settings): callable
{
    $base = rtrim((string) ($settings['termii_base_url'] ?? ''), '/');
    $host = parse_url($base, PHP_URL_HOST);
    if (!function_exists('curl_init') || !is_string($host) || !str_starts_with($base, 'https://')
        || !preg_match('/\A[a-z0-9.-]+\z/i', $host) || $base !== 'https://' . $host
        || empty($settings['termii_api_key']) || empty($settings['termii_sender'])) {
        throw new OrderProblem(503, 'Online orders are temporarily unavailable. Please contact the shop directly.');
    }

    return static function (string $recipient, string $text) use ($settings, $base): array {
        $curl = curl_init($base . '/api/sms/send');
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode([
                'to' => $recipient, 'from' => $settings['termii_sender'], 'sms' => $text,
                'type' => 'plain', 'channel' => 'dnd', 'api_key' => $settings['termii_api_key'],
            ], JSON_THROW_ON_ERROR),
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 4,
        ]);
        $response = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        if ($response === false || $status >= 500) {
            return ['unknown', null];
        }
        $data = json_decode($response, true);
        if ($status >= 200 && $status < 300 && ($data['code'] ?? '') === 'ok') {
            $id = (string) ($data['message_id_str'] ?? $data['message_id'] ?? '');
            return ['accepted', $id === '' ? null : substr($id, 0, 128)];
        }
        return ['rejected', null];
    };
}
