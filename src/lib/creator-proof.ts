import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { getAddress, keccak256, recoverMessageAddress, toBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { z } from "zod";
import { env } from "@/lib/env";

export const CREATOR_PROOF_VERSION = "sovereign-lens/creator-proof-v1" as const;
export const BUILDER_ACCEPTANCE_VERSION = "sovereign-lens/builder-acceptance-v1" as const;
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

export type BuilderAcceptance = {
  schemaVersion: typeof BUILDER_ACCEPTANCE_VERSION;
  builderAddress: string;
  creatorProofHash: `0x${string}`;
  message: string;
  signature: `0x${string}`;
};

export type CreatorProofContext = {
  creatorAddress: string;
  builderAddress: string;
  appUrl: string;
  repositoryUrl: string;
  network: string;
};

export function buildCreatorMessage(
  input: { nonce: string; issuedAt: string; builderAddress: string },
  context: CreatorProofContext = {
    creatorAddress,
    builderAddress: input.builderAddress,
    appUrl: env.APP_URL,
    repositoryUrl: CREATOR_REPOSITORY_URL,
    network: env.VANA_NETWORK,
  },
) {
  return [
    "Sovereign Lens Creator Attestation v1",
    "",
    `I control ${getAddress(context.creatorAddress)} and publicly attest that this wallet is the creator and owner identity for Sovereign Lens.`,
    "This signature does not authorize a transaction, token transfer, approval, permit, or asset custody.",
    "",
    "Application: Sovereign Lens",
    `App URL: ${context.appUrl}`,
    `Repository: ${context.repositoryUrl}`,
    `Vana network: ${context.network}`,
    `Builder signer: ${getAddress(context.builderAddress)}`,
    `Creator wallet: ${getAddress(context.creatorAddress)}`,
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

export async function verifyCreatorSignature(message: string, signature: `0x${string}`, expectedAddress: string = creatorAddress) {
  const recovered = await recoverMessageAddress({ message, signature });
  return getAddress(recovered) === getAddress(expectedAddress);
}

export async function verifyCreatorProofRecord(proof: CreatorProofRecord, context: CreatorProofContext) {
  try {
    if (getAddress(proof.creatorAddress) !== getAddress(context.creatorAddress)) return false;
    if (getAddress(proof.builderAddress) !== getAddress(context.builderAddress)) return false;
    if (proof.appUrl !== context.appUrl || proof.repositoryUrl !== context.repositoryUrl || proof.network !== context.network) return false;
    const lines = proof.message.split("\n");
    if (lines.length !== 13 || !lines[11].startsWith("Nonce: ") || !lines[12].startsWith("Issued At: ")) return false;
    const nonce = lines[11].slice("Nonce: ".length);
    const issuedAt = lines[12].slice("Issued At: ".length);
    if (!/^[A-Za-z0-9_-]{24,128}$/u.test(nonce) || Number.isNaN(Date.parse(issuedAt))) return false;
    if (buildCreatorMessage({ nonce, issuedAt, builderAddress: context.builderAddress }, context) !== proof.message) return false;
    const storedIssuedAt = Date.parse(proof.issuedAt);
    const signedIssuedAt = Date.parse(issuedAt);
    const verifiedAt = Date.parse(proof.verifiedAt);
    if (Number.isNaN(storedIssuedAt) || Number.isNaN(verifiedAt)) return false;
    // Postgres stores this column at whole-second precision in the first migration.
    if (Math.abs(storedIssuedAt - signedIssuedAt) >= 1_000 || verifiedAt < storedIssuedAt) return false;
    return verifyCreatorSignature(proof.message, proof.signature as `0x${string}`, context.creatorAddress);
  } catch {
    return false;
  }
}

export function hashCreatorProof(proof: CreatorProofRecord) {
  return keccak256(toBytes(`${proof.message}\nCreator signature: ${proof.signature}`));
}

export function buildBuilderAcceptanceMessage(proof: CreatorProofRecord) {
  return [
    "Sovereign Lens Builder Acceptance v1",
    "",
    `I control operational builder ${getAddress(proof.builderAddress)} and accept the creator delegation identified below.`,
    "This signature does not authorize a transaction, token transfer, approval, permit, or asset custody.",
    "",
    `Creator proof hash: ${hashCreatorProof(proof)}`,
    `Application: Sovereign Lens`,
    `App URL: ${proof.appUrl}`,
    `Repository: ${proof.repositoryUrl}`,
    `Vana network: ${proof.network}`,
    `Creator wallet: ${getAddress(proof.creatorAddress)}`,
    `Operational builder: ${getAddress(proof.builderAddress)}`,
  ].join("\n");
}

const acceptanceCache = new Map<string, BuilderAcceptance>();

export async function signBuilderAcceptance(proof: CreatorProofRecord, privateKey: `0x${string}`): Promise<BuilderAcceptance> {
  const account = privateKeyToAccount(privateKey);
  if (getAddress(account.address) !== getAddress(proof.builderAddress)) {
    throw new Error("Operational builder key does not match the creator proof.");
  }
  const proofHash = hashCreatorProof(proof);
  const cached = acceptanceCache.get(proofHash);
  if (cached && getAddress(cached.builderAddress) === getAddress(account.address)) return cached;
  const message = buildBuilderAcceptanceMessage(proof);
  const acceptance = {
    schemaVersion: BUILDER_ACCEPTANCE_VERSION,
    builderAddress: account.address,
    creatorProofHash: proofHash,
    message,
    signature: await account.signMessage({ message }),
  };
  acceptanceCache.set(proofHash, acceptance);
  return acceptance;
}

export async function verifyBuilderAcceptance(acceptance: BuilderAcceptance, proof: CreatorProofRecord) {
  if (acceptance.schemaVersion !== BUILDER_ACCEPTANCE_VERSION) return false;
  if (acceptance.creatorProofHash !== hashCreatorProof(proof)) return false;
  if (acceptance.message !== buildBuilderAcceptanceMessage(proof)) return false;
  const recovered = await recoverMessageAddress({ message: acceptance.message, signature: acceptance.signature });
  return getAddress(recovered) === getAddress(proof.builderAddress)
    && getAddress(acceptance.builderAddress) === getAddress(proof.builderAddress);
}
