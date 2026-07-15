import { neon } from "@neondatabase/serverless";
import type { GrantPayload } from "@opendatalabs/connect/core";
import { env } from "@/lib/env";
import { decryptJson, encryptJson, hashIdentifier } from "@/lib/crypto";

type State = "pending" | "approved" | "processing" | "complete" | "failed" | "denied" | "expired";
type StoredRequest = {
  sessionHash: string;
  userId: string;
  scopes: string[];
  state: State;
  claimToken?: string;
  grantCiphertext?: string;
  result?: unknown;
  expiresAt: string;
  resultExpiresAt?: string;
};

const globalStore = globalThis as typeof globalThis & { __sovereignLensMemory?: Map<string, StoredRequest> };
const memory = globalStore.__sovereignLensMemory ??= new Map<string, StoredRequest>();
const sql = env.DATABASE_URL ? neon(env.DATABASE_URL) : null;
const keyOf = (sessionId: string) => hashIdentifier(`session:${sessionId}`);

function isTransientDatabaseError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (current instanceof Error && /fetch failed|connect timeout|econnreset|etimedout|socket/i.test(`${current.name} ${current.message}`)) return true;
    current = typeof current === "object" && current !== null && "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

async function retryDatabase<T>(operation: () => PromiseLike<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isTransientDatabaseError(error) || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function createAccessRequest(input: {
  sessionId: string;
  userId: string;
  scopes: string[];
  expiresAt: string;
}) {
  const sessionHash = keyOf(input.sessionId);
  await purgeExpiredData();
  if (!sql) {
    memory.set(sessionHash, { ...input, sessionHash, state: "pending" });
    return;
  }
  await sql`INSERT INTO access_requests
    (session_hash, user_id, source, scopes, state, expires_at)
    VALUES (${sessionHash}, ${input.userId}, 'youtube', ${JSON.stringify(input.scopes)}::jsonb, 'pending', ${input.expiresAt}::timestamptz)
    ON CONFLICT (session_hash) DO NOTHING`;
}

export async function getAccessRequest(sessionId: string, userId: string): Promise<StoredRequest | null> {
  const sessionHash = keyOf(sessionId);
  if (!sql) {
    const found = memory.get(sessionHash);
    return found?.userId === userId ? found : null;
  }
  const rows = await retryDatabase(() => sql`SELECT session_hash, user_id, scopes, state, grant_ciphertext, result, expires_at, result_expires_at
    FROM access_requests WHERE session_hash=${sessionHash} AND user_id=${userId} LIMIT 1`);
  const row = rows[0];
  if (!row) return null;
  return {
    sessionHash: String(row.session_hash), userId: String(row.user_id), scopes: row.scopes as string[],
    state: row.state as State, grantCiphertext: row.grant_ciphertext ? String(row.grant_ciphertext) : undefined,
    result: row.result, expiresAt: new Date(String(row.expires_at)).toISOString(),
    resultExpiresAt: row.result_expires_at ? new Date(String(row.result_expires_at)).toISOString() : undefined,
  };
}

export async function saveGrant(sessionId: string, userId: string, grant: GrantPayload) {
  const sessionHash = keyOf(sessionId);
  const ciphertext = encryptJson(grant);
  if (!sql) {
    const found = memory.get(sessionHash);
    if (found?.userId === userId && found.state === "pending" && new Date(found.expiresAt) > new Date()) {
      memory.set(sessionHash, { ...found, state: "approved", grantCiphertext: ciphertext });
      return true;
    }
    return false;
  }
  const saved = await sql`UPDATE access_requests SET state='approved', grant_ciphertext=${ciphertext}, updated_at=now()
    WHERE session_hash=${sessionHash} AND user_id=${userId} AND state='pending' AND expires_at > now()
    RETURNING session_hash`;
  return Boolean(saved[0]);
}

export async function updateRequestState(sessionId: string, userId: string, state: State) {
  const sessionHash = keyOf(sessionId);
  const allowedFrom: Partial<Record<State, State[]>> = {
    denied: ["pending"],
    expired: ["pending", "approved"],
    failed: ["processing"],
  };
  const from = allowedFrom[state];
  if (!from) return false;
  if (!sql) {
    const found = memory.get(sessionHash);
    if (found?.userId === userId && from.includes(found.state)) {
      memory.set(sessionHash, {
        ...found,
        state,
        ...(state === "expired" || state === "failed" ? { grantCiphertext: undefined, result: undefined, resultExpiresAt: undefined } : {}),
      });
      return true;
    }
    return false;
  }
  if (state === "expired" || state === "failed") {
    await sql`UPDATE access_requests SET state=${state}, grant_ciphertext=NULL, result=NULL, result_expires_at=NULL, updated_at=now()
      WHERE session_hash=${sessionHash} AND user_id=${userId} AND state = ANY(${from}::text[])`;
  } else {
    await sql`UPDATE access_requests SET state=${state}, updated_at=now()
      WHERE session_hash=${sessionHash} AND user_id=${userId} AND state = ANY(${from}::text[])`;
  }
  return true;
}

export async function claimRead(sessionId: string, userId: string) {
  const sessionHash = keyOf(sessionId);
  const claimToken = crypto.randomUUID();
  if (!sql) {
    const found = memory.get(sessionHash);
    if (!found || found.userId !== userId) return { status: "missing" as const };
    if (new Date(found.expiresAt) <= new Date() && found.state !== "complete") {
      memory.delete(sessionHash);
      return { status: "expired" as const };
    }
    if (found.state === "complete") {
      if (found.resultExpiresAt && new Date(found.resultExpiresAt) <= new Date()) {
        memory.delete(sessionHash);
        return { status: "expired" as const };
      }
      return { status: "cached" as const, result: found.result };
    }
    if (found.state !== "approved") return { status: "busy" as const, state: found.state };
    memory.set(sessionHash, { ...found, state: "processing", claimToken });
    return { status: "claimed" as const, claimToken, grant: decryptJson<GrantPayload>(found.grantCiphertext!) };
  }
  const cached = await retryDatabase(() => sql`SELECT result, state, expires_at, result_expires_at FROM access_requests
    WHERE session_hash=${sessionHash} AND user_id=${userId} LIMIT 1`);
  if (!cached[0]) return { status: "missing" as const };
  if (cached[0].state === "complete" && cached[0].result_expires_at && new Date(String(cached[0].result_expires_at)) > new Date()) return { status: "cached" as const, result: cached[0].result };
  if ((cached[0].state === "complete" && cached[0].result_expires_at && new Date(String(cached[0].result_expires_at)) <= new Date())
    || (new Date(String(cached[0].expires_at)) <= new Date() && cached[0].state !== "complete")) {
    await retryDatabase(() => sql`DELETE FROM access_requests WHERE session_hash=${sessionHash} AND user_id=${userId}`);
    return { status: "expired" as const };
  }
  const claimed = await retryDatabase(() => sql`WITH eligible AS (
      SELECT session_hash, grant_ciphertext FROM access_requests
      WHERE session_hash=${sessionHash} AND user_id=${userId} AND state='approved' AND expires_at > now()
      FOR UPDATE
    ), budget AS (
      INSERT INTO daily_read_budget (day, reserved)
      SELECT current_date, 1 FROM eligible
      ON CONFLICT (day) DO UPDATE SET reserved=daily_read_budget.reserved + 1
      WHERE daily_read_budget.reserved < ${env.DAILY_READ_LIMIT}
      RETURNING 1
    )
    UPDATE access_requests AS request SET state='processing', claim_token=${claimToken}, updated_at=now()
    FROM eligible, budget
    WHERE request.session_hash=eligible.session_hash
    RETURNING eligible.grant_ciphertext`);
  if (claimed[0]) return { status: "claimed" as const, claimToken, grant: decryptJson<GrantPayload>(String(claimed[0].grant_ciphertext)) };

  // A timed-out mutation may still have committed. Reconcile with our unique
  // token so only the request that acquired the claim can perform the read.
  const current = await retryDatabase(() => sql`SELECT state, claim_token, grant_ciphertext, result, result_expires_at
    FROM access_requests WHERE session_hash=${sessionHash} AND user_id=${userId} LIMIT 1`);
  if (!current[0]) return { status: "missing" as const };
  if (current[0].state === "processing" && current[0].claim_token === claimToken) {
    return { status: "claimed" as const, claimToken, grant: decryptJson<GrantPayload>(String(current[0].grant_ciphertext)) };
  }
  if (current[0].state === "complete" && current[0].result_expires_at && new Date(String(current[0].result_expires_at)) > new Date()) {
    return { status: "cached" as const, result: current[0].result };
  }
  if (current[0].state === "approved") return { status: "limit" as const };
  return { status: "busy" as const, state: String(current[0].state) };
}

export async function completeRead(sessionId: string, userId: string, claimToken: string, result: unknown) {
  const sessionHash = keyOf(sessionId);
  if (!sql) {
    const found = memory.get(sessionHash);
    if (found?.userId === userId && found.state === "processing" && found.claimToken === claimToken) memory.set(sessionHash, {
      ...found,
      state: "complete",
      claimToken: undefined,
      result,
      resultExpiresAt: new Date(Date.now() + env.RESULT_TTL_HOURS * 60 * 60_000).toISOString(),
      grantCiphertext: undefined,
    });
    return;
  }
  await retryDatabase(() => sql`UPDATE access_requests SET state='complete', result=${JSON.stringify(result)}::jsonb,
    result_expires_at=now() + (${env.RESULT_TTL_HOURS} * interval '1 hour'), grant_ciphertext=NULL, claim_token=NULL, updated_at=now()
    WHERE session_hash=${sessionHash} AND user_id=${userId} AND state='processing' AND claim_token=${claimToken}`);
}

export async function failRead(sessionId: string, userId: string, claimToken: string) {
  const sessionHash = keyOf(sessionId);
  if (!sql) {
    const found = memory.get(sessionHash);
    if (found?.userId === userId && found.state === "processing" && found.claimToken === claimToken) {
      memory.set(sessionHash, { ...found, state: "failed", claimToken: undefined, grantCiphertext: undefined, result: undefined, resultExpiresAt: undefined });
    }
    return;
  }
  await retryDatabase(() => sql`UPDATE access_requests SET state='failed', claim_token=NULL, grant_ciphertext=NULL,
    result=NULL, result_expires_at=NULL, updated_at=now()
    WHERE session_hash=${sessionHash} AND user_id=${userId} AND state='processing' AND claim_token=${claimToken}`);
}

export async function deleteUserData(userId: string) {
  if (!sql) {
    for (const [key, value] of memory) if (value.userId === userId) memory.delete(key);
    return;
  }
  await sql`DELETE FROM access_requests WHERE user_id=${userId}`;
}

export async function purgeExpiredData() {
  const now = new Date();
  if (!sql) {
    for (const [key, value] of memory) {
      const grantExpired = (value.state === "pending" || value.state === "approved") && new Date(value.expiresAt) <= now;
      const resultExpired = value.state === "complete" && value.resultExpiresAt && new Date(value.resultExpiresAt) <= now;
      if (grantExpired || resultExpired) memory.delete(key);
    }
    return 0;
  }
  const deleted = await sql`DELETE FROM access_requests
    WHERE (state IN ('pending', 'approved') AND expires_at <= now())
       OR (state='complete' AND result_expires_at IS NOT NULL AND result_expires_at <= now())
    RETURNING session_hash`;
  return deleted.length;
}
