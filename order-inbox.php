<?php
declare(strict_types=1);

require __DIR__ . '/server/order-service.php';
header('Cache-Control: no-store, private');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');

function escape(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

$error = '';
$orders = [];
$loggedIn = false;
try {
    $settings = orderSettings();
    if (empty($settings['inbox_password_hash'])) {
        throw new RuntimeException('Inbox unavailable.');
    }
    session_start([
        'use_strict_mode' => true,
        'cookie_httponly' => true,
        'cookie_samesite' => 'Strict',
        'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    ]);
    $_SESSION['csrf'] ??= bin2hex(random_bytes(24));
    $loggedIn = ($_SESSION['inbox_until'] ?? 0) > time();
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        if (!is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['csrf'], $_POST['csrf'])) {
            http_response_code(403);
            $error = 'Reload this page and try again.';
        } elseif ($loggedIn && isset($_POST['logout'])) {
            unset($_SESSION['inbox_until']);
            session_regenerate_id(true);
            $loggedIn = false;
        } elseif (!$loggedIn) {
            $password = $_POST['password'] ?? '';
            if (is_string($password) && strlen($password) <= 256 && password_verify($password, $settings['inbox_password_hash'])) {
                session_regenerate_id(true);
                $_SESSION['inbox_until'] = time() + 1800;
                $loggedIn = true;
            } else {
                $error = 'Password incorrect.';
            }
        }
    }
    if ($loggedIn) {
        $db = orderDatabase($settings);
        $requestedPage = filter_input(INPUT_GET, 'page', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100000]]);
        $page = $requestedPage ?: 1;
        $offset = ($page - 1) * 30;
        $orders = $db->query("SELECT request_id, reference, customer_phone, special_request, items_json, created_at
            FROM orders ORDER BY created_at DESC, request_id DESC LIMIT 31 OFFSET $offset")->fetchAll();
        $hasNext = count($orders) > 30;
        $orders = array_slice($orders, 0, 30);
        $alerts = $db->prepare('SELECT recipient, state FROM order_alerts WHERE request_id = ? ORDER BY recipient');
    }
} catch (Throwable) {
    http_response_code(503);
    $error = 'The order inbox is temporarily unavailable.';
    $loggedIn = false;
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Shop order inbox | Madamcp</title>
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
<main class="container section shop">
  <h1>Shop order inbox</h1>
  <?php if ($error): ?><p role="alert"><?= escape($error) ?></p><?php endif; ?>
  <?php if (!$loggedIn && isset($_SESSION['csrf'])): ?>
    <form method="post" class="order-form">
      <input type="hidden" name="csrf" value="<?= escape($_SESSION['csrf']) ?>">
      <label for="password">Shop password</label>
      <input type="password" id="password" name="password" required autocomplete="current-password" maxlength="256">
      <button class="button button-primary" type="submit">Sign in</button>
    </form>
  <?php elseif ($loggedIn): ?>
    <form method="post">
      <input type="hidden" name="csrf" value="<?= escape($_SESSION['csrf']) ?>">
      <button class="button" type="submit" name="logout">Sign out</button>
    </form>
    <p>Accepted means the SMS provider accepted the alert for sending. Check the provider dashboard for handset delivery.</p>
    <?php if (!$orders): ?><p>No orders on this page.</p><?php endif; ?>
    <?php foreach ($orders as $order): ?>
      <article class="inbox-order">
        <h2><?= escape($order['reference']) ?></h2>
        <p><?= escape(gmdate('j M Y, H:i', (int) $order['created_at'] + 3600)) ?> WAT</p>
        <p>Call <a href="tel:<?= escape($order['customer_phone']) ?>"><?= escape($order['customer_phone']) ?></a></p>
        <?php $items = json_decode($order['items_json'], true); if ($items): ?>
          <ul><?php foreach ($items as $item): ?><li><?= escape($item['quantity']) ?> × <?= escape($item['name']) ?></li><?php endforeach; ?></ul>
        <?php endif; ?>
        <?php if ($order['special_request'] !== ''): ?>
          <h3>Special request</h3><p class="inbox-request"><?= escape($order['special_request']) ?></p>
        <?php endif; ?>
        <h3>SMS alerts</h3>
        <ul><?php $alerts->execute([$order['request_id']]); foreach ($alerts->fetchAll() as $alert): ?>
          <li>+<?= escape($alert['recipient']) ?> · <?= escape($alert['state']) ?></li>
        <?php endforeach; ?></ul>
      </article>
    <?php endforeach; ?>
    <p><?php if ($page > 1): ?><a href="?page=<?= $page - 1 ?>">← Newer orders</a> · <?php endif; ?>
    <?php if ($hasNext): ?><a href="?page=<?= $page + 1 ?>">Older orders →</a><?php endif; ?></p>
  <?php endif; ?>
</main>
</body>
</html>
