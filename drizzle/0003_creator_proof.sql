CREATE TABLE IF NOT EXISTS creator_proofs (
  creator_address text PRIMARY KEY,
  message text NOT NULL,
  signature text NOT NULL,
  app_url text NOT NULL,
  repository_url text NOT NULL,
  builder_address text NOT NULL,
  network text NOT NULL,
  issued_at timestamptz NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now()
);
