import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  buildCreatorMessage,
  buildBuilderAcceptanceMessage,
  createCreatorChallenge,
  creatorAddress,
  hashCreatorProof,
  readCreatorChallenge,
  signBuilderAcceptance,
  verifyBuilderAcceptance,
  verifyCreatorProofRecord,
  verifyCreatorSignature,
} from "@/lib/creator-proof";
import type { CreatorProofRecord } from "@/lib/creator-proof";

describe("creator proof", () => {
  it("binds challenges to the declared creator, app and builder", async () => {
    const builder = privateKeyToAccount(generatePrivateKey()).address;
    const challenge = await createCreatorChallenge(builder);
    const claims = await readCreatorChallenge(challenge.token);
    expect(buildCreatorMessage(claims)).toBe(challenge.message);
    expect(challenge.message).toContain(creatorAddress);
    expect(challenge.message).toContain(builder);
    expect(challenge.message).toContain("does not authorize a transaction");
  });

  it("accepts only the address that produced the EIP-191 signature", async () => {
    const signer = privateKeyToAccount(generatePrivateKey());
    const stranger = privateKeyToAccount(generatePrivateKey());
    const message = "creator-proof-test";
    const signature = await signer.signMessage({ message });
    await expect(verifyCreatorSignature(message, signature, signer.address)).resolves.toBe(true);
    await expect(verifyCreatorSignature(message, signature, stranger.address)).resolves.toBe(false);
  });

  it("requires the operational builder to countersign the exact creator proof", async () => {
    const builderKey = generatePrivateKey();
    const builder = privateKeyToAccount(builderKey);
    const creator = privateKeyToAccount(generatePrivateKey());
    const message = "creator delegates Sovereign Lens operations";
    const proof: CreatorProofRecord = {
      creatorAddress: creator.address,
      message,
      signature: await creator.signMessage({ message }),
      appUrl: "https://sovereign-lens.example",
      repositoryUrl: "https://github.com/example/sovereign-lens",
      builderAddress: builder.address,
      network: "moksha",
      issuedAt: "2026-07-15T00:00:00.000Z",
      verifiedAt: "2026-07-15T00:00:01.000Z",
    };
    const acceptance = await signBuilderAcceptance(proof, builderKey);
    expect(acceptance.creatorProofHash).toBe(hashCreatorProof(proof));
    expect(acceptance.message).toBe(buildBuilderAcceptanceMessage(proof));
    await expect(verifyBuilderAcceptance(acceptance, proof)).resolves.toBe(true);
    await expect(verifyBuilderAcceptance({ ...acceptance, creatorProofHash: `0x${"00".repeat(32)}` }, proof)).resolves.toBe(false);
  });

  it("rejects valid creator signatures when stored ownership metadata is tampered", async () => {
    const creator = privateKeyToAccount(generatePrivateKey());
    const builder = privateKeyToAccount(generatePrivateKey());
    const context = {
      creatorAddress: creator.address,
      builderAddress: builder.address,
      appUrl: "https://sovereign-lens.example",
      repositoryUrl: "https://github.com/example/sovereign-lens",
      network: "moksha",
    };
    const issuedAt = "2026-07-15T00:00:00.721Z";
    const message = buildCreatorMessage({ nonce: "abcdefghijklmnopqrstuvwxyz_123456", issuedAt, builderAddress: builder.address }, context);
    const proof: CreatorProofRecord = {
      creatorAddress: creator.address,
      message,
      signature: await creator.signMessage({ message }),
      appUrl: context.appUrl,
      repositoryUrl: context.repositoryUrl,
      builderAddress: builder.address,
      network: context.network,
      issuedAt: "2026-07-15T00:00:00.000Z",
      verifiedAt: "2026-07-15T00:00:01.000Z",
    };
    await expect(verifyCreatorProofRecord(proof, context)).resolves.toBe(true);
    await expect(verifyCreatorProofRecord({ ...proof, appUrl: "https://evil.example" }, context)).resolves.toBe(false);
    await expect(verifyCreatorProofRecord({ ...proof, network: "mainnet" }, context)).resolves.toBe(false);
    await expect(verifyCreatorProofRecord({ ...proof, builderAddress: privateKeyToAccount(generatePrivateKey()).address }, context)).resolves.toBe(false);
    await expect(verifyCreatorProofRecord({ ...proof, message: `${message} changed` }, context)).resolves.toBe(false);
  });
});
