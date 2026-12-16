# School payment gateways

Schools connect their **own** gateway account (Paystack, Flutterwave, Monnify, Squad, Remita or OPay) under
**Finance → Payment Gateways**. Parents and students then see **Pay fees online** on the Fees page and the
money settles directly to the school. Each gateway has separate **Test** and **Live** keys and a mode switch.
Available on Premium and above.

## One-time platform setup

1. Run `supabase/migrations/20261216000000_school_payment_gateways.sql`, then `20261217000000_payment_gateways_remita_opay.sql`, in the Supabase SQL editor.
2. Add `GATEWAY_ENCRYPTION_KEY` (any random string of 32+ characters) to the **API server** Vercel project and redeploy.
   Keep a copy somewhere safe: if it is lost, schools must re-enter their keys. Do not change it casually.

## How it works

- Secret keys are encrypted (AES-256-GCM) by the API and stored in `school_payment_gateway_secrets`, a table
  with no browser access. They are never returned to the frontend.
- Test-mode payments are recorded as **pending** fee collections (no real money), live-mode payments as **approved**.
- A payment is only recorded after the API confirms it with the gateway and the amount matches. The webhook
  (`/api/payments/webhook/<provider>/<schoolId>`, shown on each gateway card) confirms payments if the parent
  closes the page. Flutterwave webhooks need the "secret hash" saved on the card.
- Key prefixes are checked so test keys cannot be saved as live keys (and vice-versa).

## Remita and OPay (beta)

- Neither has a webhook set-up here. Payments are confirmed when the payer returns to Loop, and any unfinished
  payment is re-checked the next time that person opens the Fees page.
- Remita needs Merchant ID, Service Type ID and API key; Remita issues live credentials after its own test (UAT)
  sign-off. OPay needs Merchant ID, Public key and Secret key.
- These two were built from the public API descriptions without access to live accounts. Do a test-mode payment on
  each before enabling Live. They never mark a payment "failed" on an unrecognised response, so a real payment is not lost.
