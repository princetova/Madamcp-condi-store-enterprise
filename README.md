# Madamcp Condi-Store Enterprise

A Nigerian pantry storefront for Madamcp at Relief Market, Owerri. Customers can browse seasonings, sauces and groceries, explore product stories, build a cart, and submit an order request directly on the site.

## What’s included

- Searchable catalogue with 21 product pages, ingredient notes, image credits and related products.
- A browser cart, meal bundles and a checkout form with a required phone number and an optional special request.
- A PHP order endpoint, private shop inbox, and server-side Termii SMS alerts to the two shop contacts.
- Local product photography and responsive WebP assets. The larger product masters are in `assets/images/products/8k/`.

## Run locally

Open `index.html` through a local web server. For example, run `php -S 127.0.0.1:8080` from the repository root and open `http://127.0.0.1:8080`. A static server can preview the catalogue and cart. Submitting orders requires PHP 8.1 or later, PDO MySQL, cURL and a configured server. Use Live Server only for a static preview with no live configuration file present. A 404 or 405 from `api/orders.php` usually means the site is being served as static files or the endpoint is missing.

Product data lives in `data/products.json`. Categories are in `data/categories.json` and research, related items and image credits are in `data/product-stories.json`. Commons images retain the licences listed on their product pages. Confirm availability, pack details and asset permissions before publishing.

## Activate checkout on InfinityFree

1. Create a MySQL database and import `server/orders.sql` through phpMyAdmin. Use the database host shown in the hosting control panel.
2. Set up a [Termii](https://developers.termii.com/messaging) account with SMS credit and a sender ID approved for the transactional DND route.
3. Copy `server/config.example.php` to `server/config.php` privately on the server. Fill in the database credentials and Termii settings. Generate a rate-limiting secret with `php -r 'echo bin2hex(random_bytes(32));'`. Generate the inbox password hash with PHP’s `password_hash` and use a long, unique password.
4. Upload the site files to `htdocs`, including `server/.htaccess`. Verify that the browser cannot open files in `server/` and that the site uses HTTPS. Keep the filled configuration outside Git and release archives.
5. Sign in to `order-inbox.php`. Submit a test request and verify the customer reference, the saved request and SMS receipt on both shop handsets.

The customer receives confirmation after the request is saved. The shop confirms prices and stock separately. The inbox retains the full request and each SMS attempt’s status. Provider acceptance and handset delivery have separate statuses.

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html`, `shop.html`, `product.html`, `cart.html` | Storefront pages |
| `assets/` | Stylesheets, scripts and imagery |
| `data/` | Catalogue, categories and product stories |
| `api/orders.php` | Order submission endpoint |
| `order-inbox.php` | Private shop inbox |
| `server/` | PHP services, database schema and configuration template |
