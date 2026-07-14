CREATE TABLE IF NOT EXISTS "access_requests" (
  "session_hash" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL,
  "source" text NOT NULL,
  "scopes" jsonb NOT NULL,
  "state" text DEFAULT 'pending' NOT NULL,
  "grant_ciphertext" text,
  "result" jsonb,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "result_expires_at" timestamptz,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "access_requests_user_idx" ON "access_requests" ("user_id");
CREATE TABLE IF NOT EXISTS "daily_read_budget" (
  "day" date PRIMARY KEY NOT NULL,
  "reserved" integer DEFAULT 0 NOT NULL
);
