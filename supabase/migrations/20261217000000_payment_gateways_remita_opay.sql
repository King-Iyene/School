/*
  Allow Remita and OPay in school_payment_gateways.
  Safe to run whether or not 20261216000000 was applied before this change.
*/
ALTER TABLE school_payment_gateways DROP CONSTRAINT IF EXISTS school_payment_gateways_provider_check;
ALTER TABLE school_payment_gateways
  ADD CONSTRAINT school_payment_gateways_provider_check
  CHECK (provider IN ('paystack', 'flutterwave', 'monnify', 'squad', 'remita', 'opay'));
