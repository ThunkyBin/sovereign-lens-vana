import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  buildCreatorMessage,
  createCreatorChallenge,
  creatorAddress,
  readCreatorChallenge,
  verifyCreatorSignature,
} from "@/lib/creator-proof";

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
});
