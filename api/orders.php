<?php
declare(strict_types=1);

require __DIR__ . '/../server/order-service.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

try {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        throw new OrderProblem(405, 'Open the cart to submit an order.');
    }
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')
        || ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
        throw new OrderProblem(415, 'Open the cart to submit an order.');
    }
    $raw = file_get_contents('php://input', false, null, 0, 8193);
    if ($raw === false || strlen($raw) > 8192) {
        throw new OrderProblem(413, 'The order request is too large.');
    }
    $payload = json_decode($raw, true);
    if (!is_array($payload) || !empty($payload['website'])) {
        throw new OrderProblem(422, 'Check your details and try again.');
    }
    $products = json_decode(file_get_contents(__DIR__ . '/../data/products.json'), true, 512, JSON_THROW_ON_ERROR);
    $order = normaliseOrder($payload, $products);
    $settings = orderSettings();
    $db = orderDatabase($settings);
    $ipHash = hash_hmac('sha256', $_SERVER['REMOTE_ADDR'] ?? '', $settings['rate_secret']);
    $reference = saveOrder($db, $order, $ipHash);
    echo json_encode([
        'reference' => $reference,
        'message' => 'Order request received. Continue to WhatsApp to send it to the shop.',
        'whatsappUrl' => orderWhatsappUrl($reference, $order),
    ]);
} catch (OrderProblem $problem) {
    http_response_code($problem->status);
    echo json_encode(['error' => $problem->getMessage()]);
} catch (Throwable) {
    http_response_code(503);
    error_log('Madamcp order submission encountered a server error.');
    echo json_encode(['error' => 'We couldn’t confirm your request. Please try again or contact the shop.']);
}
