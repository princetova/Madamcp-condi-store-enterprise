CREATE TABLE IF NOT EXISTS orders (
    request_id CHAR(32) NOT NULL PRIMARY KEY,
    reference CHAR(13) NOT NULL UNIQUE,
    fingerprint CHAR(64) NOT NULL,
    customer_phone VARCHAR(16) NOT NULL,
    special_request TEXT NOT NULL,
    items_json TEXT NOT NULL,
    ip_hash CHAR(64) NOT NULL,
    created_at INT NOT NULL,
    INDEX orders_by_ip_time (ip_hash, created_at),
    INDEX orders_by_phone_time (customer_phone, created_at),
    INDEX orders_by_time (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_alerts (
    request_id CHAR(32) NOT NULL,
    recipient CHAR(13) NOT NULL,
    state VARCHAR(24) NOT NULL,
    message_id VARCHAR(128) NULL,
    PRIMARY KEY (request_id, recipient),
    FOREIGN KEY (request_id) REFERENCES orders (request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
