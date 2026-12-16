# School payment gateways

Schools connect their **own** gateway account (Paystack, Flutterwave, Monnify or Squad) under
**Finance → Payment Gateways**. Parents and students then see **Pay fees online** on the Fees page and the
money settles directly to the school. Each gateway has separate **Test** and **Live** keys and a mode switch.
Available on Premium and above.

## One-time platform setup

1. Run `supabase/migrations/20261216000000_school_payment_gateways.sql` in the Supabase SQL editor.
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
