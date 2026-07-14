import { connect, createSessionRelay, getData, signVanaManifest } from "@opendatalabs/connect/server";
import type { GrantPayload, SessionPollResult } from "@opendatalabs/connect/core";
import { privateKeyToAccount } from "viem/accounts";
import { assertRuntimeConfiguration, env, fixtureMode } from "@/lib/env";

const SCOPES = ["youtube.watch_history"];
const privateKey = env.VANA_APP_PRIVATE_KEY as `0x${string}` | undefined;

export function requestedScopes() { return SCOPES; }

export function expectedBuilderAddress() {
  if (fixtureMode) return "0x000000000000000000000000000000000000bEEF";
  return privateKeyToAccount(privateKey!).address;
}

export function validateGrant(grant: GrantPayload, userId: string) {
  const approvedScopes = [...new Set(grant.scopes)].sort();
  const expectedScopes = [...SCOPES].sort();
  return approvedScopes.length === expectedScopes.length
    && approvedScopes.every((scope, index) => scope === expectedScopes[index])
    && grant.builderAddress.toLowerCase() === expectedBuilderAddress().toLowerCase()
    && grant.appUserId === userId;
}

export async function createVanaSession(userId: string) {
  assertRuntimeConfiguration(true);
  if (env.VANA_NETWORK === "mainnet" && env.CANARY_USER_ID !== userId) throw new Error("Mainnet canary allowlist rejected");
  if (fixtureMode) {
    const sessionId = `fixture_${crypto.randomUUID()}`;
    return { sessionId, connectUrl: `${env.APP_URL}/?fixture=approved`, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
  }
  return connect({
    privateKey: privateKey!, scopes: SCOPES, appUserId: userId,
    appUrl: env.APP_URL, dataSource: "YouTube history", environment: env.VANA_ENV,
    ...(env.APP_URL.startsWith("https://") ? { webhookUrl: `${env.APP_URL}/api/webhook` } : {}),
  });
}

export async function pollVanaSession(sessionId: string, userId: string): Promise<SessionPollResult> {
  assertRuntimeConfiguration(true);
  if (sessionId.startsWith("fixture_") && fixtureMode) {
    const grant: GrantPayload = {
      grantId: `fixture-grant-${sessionId.slice(-8)}`,
      userAddress: "0x000000000000000000000000000000000000dEaD",
      builderAddress: "0x000000000000000000000000000000000000bEEF",
      scopes: SCOPES,
      appUserId: userId,
    };
    return { status: "approved", grant };
  }
  const account = privateKeyToAccount(privateKey!);
  const relay = createSessionRelay({
    privateKey: privateKey!, granteeAddress: account.address,
    sessionRelayUrl: env.VANA_ENV === "dev" ? "https://dev.session-relay.vana.org" : "https://session-relay.vana.org",
  });
  return relay.pollSession(sessionId);
}

export async function fetchVanaData(grant: GrantPayload) {
  assertRuntimeConfiguration(true);
  if (grant.grantId.startsWith("fixture-grant-") && fixtureMode) {
    return (await import("@/fixtures/youtube-history.json")).default;
  }
  return getData({ privateKey: privateKey!, grant, environment: env.VANA_ENV });
}

export async function createSignedManifest() {
  assertRuntimeConfiguration(true);
  const base = {
    appUrl: env.APP_URL,
    privacyPolicyUrl: `${env.APP_URL}/privacy`,
    termsUrl: `${env.APP_URL}/terms`,
    supportUrl: `${env.APP_URL}/support`,
    webhookUrl: `${env.APP_URL}/api/webhook`,
  };
  if (fixtureMode) return { ...base, signature: "fixture-mode-not-for-production" };
  return signVanaManifest({ privateKey: privateKey!, ...base });
}
