ALTER TABLE "access_requests" ADD COLUMN IF NOT EXISTS "result_expires_at" timestamptz;
CREATE INDEX IF NOT EXISTS "access_requests_grant_expiry_idx" ON "access_requests" ("expires_at") WHERE "state" IN ('pending', 'approved');
CREATE INDEX IF NOT EXISTS "access_requests_result_expiry_idx" ON "access_requests" ("result_expires_at") WHERE "state" = 'complete';
