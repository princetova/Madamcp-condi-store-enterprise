# Madamcp Condi-Store Enterprise

A Nigerian pantry storefront for Madamcp at Relief Market, Owerri. Customers can browse seasonings, sauces and groceries, explore product stories, build a cart, and submit an order request directly on the site.

## What’s included

- Searchable catalogue with 21 product pages, ingredient notes, image credits and related products.
- A browser cart, meal bundles and a checkout form with a required phone number and an optional special request.
- A PHP order endpoint, private shop inbox, and a pre-filled WhatsApp handoff to the primary shop contact after the order is saved.
- Local product photography and responsive WebP assets. The larger product masters are in `assets/images/products/8k/`.

## Run locally

Open `index.html` through a local web server. For example, run `php -S 127.0.0.1:8080` from the repository root and open `http://127.0.0.1:8080`. A static server can preview the catalogue and cart. Submitting orders requires PHP 8.1 or later, PDO MySQL and a configured server. Use Live Server only for a static preview with no live configuration file present. A 404 or 405 from `api/orders.php` usually means the site is being served as static files or the endpoint is missing.

Product data lives in `data/products.json`. Categories are in `data/categories.json` and research, related items and image credits are in `data/product-stories.json`. Commons images retain the licences listed on their product pages. Confirm availability, pack details and asset permissions before publishing.

## Activate checkout on InfinityFree

1. Create a MySQL database and import `server/orders.sql` through phpMyAdmin. Use the database host shown in the hosting control panel.
2. Copy `server/config.example.php` to `server/config.php` privately on the server. Fill in the database credentials. Generate a rate-limiting secret with `php -r 'echo bin2hex(random_bytes(32));'`. Generate the inbox password hash with PHP’s `password_hash` and use a long, unique password.
3. Upload the site files to `htdocs`, including `server/.htaccess`. Verify that the browser cannot open files in `server/` and that the site uses HTTPS. Keep the filled configuration outside Git and release archives.
4. Sign in to `order-inbox.php`. Submit a test request and verify the customer reference, the saved request and the pre-filled WhatsApp message. The customer must press Send in WhatsApp to notify the shop.

The customer receives a reference after the request is saved, then continues to WhatsApp with the order details pre-filled for the primary shop number. The shop confirms prices and stock separately. The private inbox retains the full request independently of whether the customer sends the WhatsApp message.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html`, `shop.html`, `product.html`, `cart.html` | Storefront pages |
| `assets/` | Stylesheets, scripts and imagery |
| `data/` | Catalogue, categories and product stories |
| `api/orders.php` | Order submission endpoint |
| `order-inbox.php` | Private shop inbox |
| `server/` | PHP services, database schema and configuration template |
