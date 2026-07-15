import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { getAddress, recoverMessageAddress } from "viem";
import { z } from "zod";
import { env } from "@/lib/env";

export const CREATOR_PROOF_VERSION = "sovereign-lens/creator-proof-v1" as const;
export const CREATOR_REPOSITORY_URL = "https://github.com/ThunkyBin/sovereign-lens-vana";
export const creatorAddress = getAddress(env.CREATOR_WALLET_ADDRESS);

const challengeKey = new TextEncoder().encode(env.SESSION_SECRET);
const challengeClaimsSchema = z.object({
  nonce: z.string().min(24).max(128),
  issuedAt: z.string().datetime(),
  builderAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
});

export type CreatorProofRecord = {
  creatorAddress: string;
  message: string;
  signature: string;
  appUrl: string;
  repositoryUrl: string;
  builderAddress: string;
  network: string;
  issuedAt: string;
  verifiedAt: string;
};

export function buildCreatorMessage(input: { nonce: string; issuedAt: string; builderAddress: string }) {
  return [
    "Sovereign Lens Creator Attestation v1",
    "",
    `I control ${creatorAddress} and publicly attest that this wallet is the creator and owner identity for Sovereign Lens.`,
    "This signature does not authorize a transaction, token transfer, approval, permit, or asset custody.",
    "",
    "Application: Sovereign Lens",
    `App URL: ${env.APP_URL}`,
    `Repository: ${CREATOR_REPOSITORY_URL}`,
    `Vana network: ${env.VANA_NETWORK}`,
    `Builder signer: ${getAddress(input.builderAddress)}`,
    `Creator wallet: ${creatorAddress}`,
    `Nonce: ${input.nonce}`,
    `Issued At: ${input.issuedAt}`,
  ].join("\n");
}

export async function createCreatorChallenge(builderAddress: string) {
  const claims = {
    nonce: randomBytes(24).toString("base64url"),
    issuedAt: new Date().toISOString(),
    builderAddress: getAddress(builderAddress),
  };
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(creatorAddress)
    .setIssuer("sovereign-lens")
    .setAudience("sovereign-lens-creator-proof")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(challengeKey);
  return { token, message: buildCreatorMessage(claims), ...claims };
}

export async function readCreatorChallenge(token: string) {
  const verified = await jwtVerify(token, challengeKey, {
    algorithms: ["HS256"],
    issuer: "sovereign-lens",
    audience: "sovereign-lens-creator-proof",
    subject: creatorAddress,
  });
  return challengeClaimsSchema.parse(verified.payload);
}

export async function verifyCreatorSignature(message: string, signature: `0x${string}`, expectedAddress = creatorAddress) {
  const recovered = await recoverMessageAddress({ message, signature });
  return getAddress(recovered) === getAddress(expectedAddress);
}
