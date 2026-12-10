-- Backup (secondary) payment card. Renewals charge paystack_authorization_code
-- first and fall back to this one if the primary card is declined. Like the
-- primary code it is server-side only and never returned to the browser.
alter table tenants add column if not exists paystack_secondary_authorization_code text;

comment on column tenants.paystack_secondary_authorization_code is
  'Optional backup Paystack card authorization, charged if the primary card fails.';
