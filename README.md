# Nafs 404 storefront

This folder contains the Arabic storefront, the NAFS404 v1.4 Android APK, and the order/owner flow.

## Frontend files

- `index.html` contains the RTL landing sections and inline checkout markup.
- `site.css` contains the Nafs design styles, responsive layout, and reduced-motion rules.
- `site.js` handles section navigation, scroll progress, reveals, and the existing community form.
- `checkout.js` handles the three checkout stages, validation, payment selection, and order tracking.
- `store-config.js` contains public payment destinations and support contact settings.

The landing page scrolls naturally from the hero to the purchase, community, and about sections. The initial entry screen is now an optional action in the hero.

## Order flow

- Printed book: 250 EGP; the customer enters shipping details and chooses a transfer method.
- Electronic edition: 99 EGP; the customer downloads the APK, enters the app's device code, and creates an order.
- Checkout follows three steps: customer details, transfer method and payment confirmation, then order tracking.
- The customer sends the order ID and transfer screenshot to the configured WhatsApp number, or to the store support email when no WhatsApp number is set.
- The owner reviews the transfer at `/owner`. For app orders, the owner page signs `book1:<device-code>` locally using the app's ECDSA P-256 private key. Only the signed activation code is sent to the API. The API checks it against the public key embedded in the APK before saving it.
- The customer's open order page checks for approval and shows the activation code after approval.

## Vercel setup

Deploy this directory as a Vercel project with the Other framework preset. Connect an Upstash Redis database and set these environment variables in Vercel:

| Variable | Value |
| --- | --- |
| `UPSTASH_REDIS_REST_URL` | Upstash REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash REST token |
| `OWNER_TOKEN` | Long private password for `/owner` |

Redeploy after adding the variables. The browser needs the owner password to view and update orders. Keep the ECDSA private key out of this project and paste it into `/owner` only when approving an app order.

## Public storefront settings

Add the store's verified payment accounts and optional InstaPay link and WhatsApp number to `store-config.js` before accepting orders. Unconfigured payment methods cannot be submitted. The reference site supplies no payment destinations or visual assets. Prices are displayed in the storefront and enforced by the API as 250 EGP for a book and 99 EGP for the app.

The transfer checkbox is a customer declaration only. Orders start as `pending` and become `approved` only after an authenticated owner reviews the actual transfer in `/owner`. The checkout retrieves this status from the API. Retried submissions use the same request ID to avoid duplicate orders.

The existing Supabase configuration remains for the Community 404 form only. Storefront orders use the Vercel API and Upstash Redis.

## Verification performed

The frontend was exercised in a local Chromium browser at desktop and mobile widths, including navigation, reduced motion, validation, all checkout stages, tracking, and an app activation display. The API was exercised against a mocked Redis service for validation, retry deduplication, owner authorization, and status handling. Live transfers and signing with the original private key require the deployment settings and key described above.
