import { neon } from "@neondatabase/serverless";

async function main() {
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || process.env.ALLOW_TEST_DATABASE_MUTATION !== "true") {
  throw new Error("Use a disposable database and set TEST_DATABASE_URL plus ALLOW_TEST_DATABASE_MUTATION=true");
}

process.env.DATABASE_URL = databaseUrl;
process.env.DAILY_READ_LIMIT = "2";
process.env.SESSION_SECRET = "database-test-session-secret-32-characters";
process.env.USER_ID_PEPPER = "database-test-user-pepper";

const sql = neon(databaseUrl);
await sql`CREATE TABLE IF NOT EXISTS access_requests (
  session_hash text PRIMARY KEY NOT NULL,
  user_id text NOT NULL,
  source text NOT NULL,
  scopes jsonb NOT NULL,
  state text DEFAULT 'pending' NOT NULL,
  claim_token text,
  grant_ciphertext text,
  result jsonb,
  created_at timestamptz DEFAULT now() NOT NULL,
  expires_at timestamptz NOT NULL,
  result_expires_at timestamptz,
  updated_at timestamptz DEFAULT now() NOT NULL
)`;
await sql`CREATE TABLE IF NOT EXISTS daily_read_budget (
  day date PRIMARY KEY NOT NULL,
  reserved integer DEFAULT 0 NOT NULL
)`;
await sql`ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS result_expires_at timestamptz`;
await sql`ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS claim_token text`;
await sql`DELETE FROM daily_read_budget WHERE day=current_date`;

const { claimRead, completeRead, createAccessRequest, saveGrant } = await import("../src/lib/store");
const prefix = `db-test-${crypto.randomUUID()}`;
const userId = `${prefix}-user`;
const grant = {
  grantId: `${prefix}-grant`,
  userAddress: "0x000000000000000000000000000000000000dEaD",
  builderAddress: "0x000000000000000000000000000000000000bEEF",
  scopes: ["youtube.watch_history"],
  appUserId: userId,
};

async function approve(sessionId: string) {
  await createAccessRequest({ sessionId, userId, scopes: grant.scopes, expiresAt: new Date(Date.now() + 60_000).toISOString() });
  if (!await saveGrant(sessionId, userId, { ...grant, grantId: `${grant.grantId}-${sessionId}` })) throw new Error("grant approval failed");
}

try {
  const first = `${prefix}-first`;
  await approve(first);
  const claims = await Promise.all(Array.from({ length: 25 }, () => claimRead(first, userId)));
  if (claims.filter(({ status }) => status === "claimed").length !== 1) throw new Error("exactly-once claim failed");
  const claimed = claims.find((claim) => claim.status === "claimed");
  if (!claimed || claimed.status !== "claimed") throw new Error("claim result missing");
  await completeRead(first, userId, claimed.claimToken, { safe: true });
  if ((await saveGrant(first, userId, grant)) !== false) throw new Error("terminal grant replay accepted");
  if ((await claimRead(first, userId)).status !== "cached") throw new Error("result cache failed");

  const second = `${prefix}-second`;
  await approve(second);
  if ((await claimRead(second, userId)).status !== "claimed") throw new Error("second budget reservation failed");

  const third = `${prefix}-third`;
  await approve(third);
  if ((await claimRead(third, userId)).status !== "limit") throw new Error("daily circuit breaker failed");
  console.log("Database concurrency checks passed: one paid claim, terminal replay rejected, budget capped.");
} finally {
  await sql`DELETE FROM access_requests WHERE user_id=${userId}`;
  await sql`DELETE FROM daily_read_budget WHERE day=current_date`;
}
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
