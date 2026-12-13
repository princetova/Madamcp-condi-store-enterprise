<?php
// Copy to config.php on the server and fill in the values privately.
return [
    'dsn' => 'mysql:host=YOUR_MYSQL_HOST;dbname=YOUR_DATABASE;charset=utf8mb4',
    'database_user' => '',
    'database_password' => '',
    'rate_secret' => '',    // Generate a random 32-byte secret as 64 hexadecimal characters.
    'inbox_password_hash' => '', // Generate with password_hash($password, PASSWORD_DEFAULT).
];
