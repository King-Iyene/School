/*
  # Per-school payment gateways (Paystack, Flutterwave, Monnify, Squad, Remita, OPay)

  Each school connects its OWN gateway account so fee payments settle
  straight to the school. Every gateway has a Test and a Live credential
  set and the school picks which mode is active.

  Tables
    - school_payment_gateways         non-secret config (readable by school admins)
    - school_payment_gateway_secrets  encrypted secret keys (NO policies => service role only)
    - gateway_transactions            one row per online fee payment attempt

  Secret keys are encrypted by the API server (AES-256-GCM) before they are
  stored and are never returned to any browser.
*/

CREATE TABLE IF NOT EXISTS school_payment_gateways (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('paystack', 'flutterwave', 'monnify', 'squad', 'remita', 'opay')),
  mode text NOT NULL DEFAULT 'test' CHECK (mode IN ('test', 'live')),
  is_enabled boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  -- non-secret, display-only summary per mode, e.g.
  -- {"test":{"public_key":"pk_test_..","secret_hint":"…a1b2","contract_code":".."},"live":{...}}
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, provider)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_school_payment_gateways_default
  ON school_payment_gateways (school_id) WHERE is_default;

ALTER TABLE school_payment_gateways ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Finance staff can view payment gateways" ON school_payment_gateways;
CREATE POLICY "Finance staff can view payment gateways"
  ON school_payment_gateways FOR SELECT TO authenticated
  USING (
    school_id = get_my_school_id()
    AND get_my_role() IN ('super_admin', 'admin', 'principal', 'accountant')
  );
-- Writes go through the API (service role) so secrets can be encrypted.

CREATE TABLE IF NOT EXISTS school_payment_gateway_secrets (
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('test', 'live')),
  credentials_enc text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, provider, mode)
);

-- RLS on and deliberately NO policies: browsers can never read or write secrets.
ALTER TABLE school_payment_gateway_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON school_payment_gateway_secrets FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS gateway_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  provider text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('test', 'live')),
  reference text NOT NULL UNIQUE,
  student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  fees_master_id uuid REFERENCES fees_master(id) ON DELETE SET NULL,
  academic_year_id uuid,
  term_id uuid,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payer_name text,
  payer_email text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'success', 'failed')),
  failure_reason text,
  provider_reference text,
  fees_collection_id uuid REFERENCES fees_collections(id) ON DELETE SET NULL,
  initiated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_gateway_transactions_school ON gateway_transactions (school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gateway_transactions_student ON gateway_transactions (student_id);

ALTER TABLE gateway_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Finance staff and payer can view gateway transactions" ON gateway_transactions;
CREATE POLICY "Finance staff and payer can view gateway transactions"
  ON gateway_transactions FOR SELECT TO authenticated
  USING (
    school_id = get_my_school_id()
    AND (
      get_my_role() IN ('super_admin', 'admin', 'principal', 'accountant')
      OR initiated_by = auth.uid()
    )
  );

-- Online payments confirmed by a gateway are recorded in fees_collections; keep a link back.
ALTER TABLE fees_collections ADD COLUMN IF NOT EXISTS gateway_reference text;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fees_collections_gateway_reference
  ON fees_collections (gateway_reference) WHERE gateway_reference IS NOT NULL;
