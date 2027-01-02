# Nafs 404 storefront

This folder contains the Arabic storefront, the NAFS404 v1.4 Android APK, and the order/owner flow.

## Order flow

- Printed book: 250 EGP; the customer enters shipping details and chooses a transfer method.
- Electronic edition: 99 EGP; the customer downloads the APK, enters the app's device code, and creates an order.
- Checkout follows three steps: customer details, transfer method and payment confirmation, then order tracking.
- The customer sends the order ID and transfer screenshot to the WhatsApp number in `store-config.js`.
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

Update `store-config.js` before accepting orders. Its payment destinations, WhatsApp contact, and InstaPay link are carried over as initial values from the supplied reference site and need confirmation. Prices are set in `index.html` and enforced by the API as 250 EGP for a book and 99 EGP for the app.

The existing Supabase configuration remains for the Community 404 form only. Storefront orders use the Vercel API and Upstash Redis.
