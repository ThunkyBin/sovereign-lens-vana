import { neon } from "@neondatabase/serverless";
import { env } from "@/lib/env";
import { creatorAddress, type CreatorProofRecord } from "@/lib/creator-proof";

const sql = env.DATABASE_URL ? neon(env.DATABASE_URL) : null;
const globalProof = globalThis as typeof globalThis & { __sovereignLensCreatorProof?: CreatorProofRecord };

export async function saveCreatorProof(proof: Omit<CreatorProofRecord, "verifiedAt">) {
  const stored = { ...proof, verifiedAt: new Date().toISOString() };
  if (!sql) {
    globalProof.__sovereignLensCreatorProof = stored;
    return stored;
  }
  const rows = await sql`INSERT INTO creator_proofs
    (creator_address, message, signature, app_url, repository_url, builder_address, network, issued_at, verified_at)
    VALUES (${proof.creatorAddress}, ${proof.message}, ${proof.signature}, ${proof.appUrl}, ${proof.repositoryUrl},
      ${proof.builderAddress}, ${proof.network}, ${proof.issuedAt}::timestamptz, now())
    ON CONFLICT (creator_address) DO UPDATE SET
      message=excluded.message, signature=excluded.signature, app_url=excluded.app_url,
      repository_url=excluded.repository_url, builder_address=excluded.builder_address,
      network=excluded.network, issued_at=excluded.issued_at, verified_at=now()
    RETURNING verified_at`;
  return { ...proof, verifiedAt: new Date(String(rows[0].verified_at)).toISOString() };
}

export async function getCreatorProof(): Promise<CreatorProofRecord | null> {
  if (!sql) return globalProof.__sovereignLensCreatorProof ?? null;
  const rows = await sql`SELECT creator_address, message, signature, app_url, repository_url,
    builder_address, network, issued_at, verified_at
    FROM creator_proofs WHERE creator_address=${creatorAddress} LIMIT 1`;
  const row = rows[0];
  if (!row) return null;
  return {
    creatorAddress: String(row.creator_address), message: String(row.message), signature: String(row.signature),
    appUrl: String(row.app_url), repositoryUrl: String(row.repository_url), builderAddress: String(row.builder_address),
    network: String(row.network), issuedAt: new Date(String(row.issued_at)).toISOString(),
    verifiedAt: new Date(String(row.verified_at)).toISOString(),
  };
}
