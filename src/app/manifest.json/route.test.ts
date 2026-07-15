import { describe, expect, it } from "vitest";
import { GET } from "@/app/manifest.json/route";

describe("public manifest ownership metadata", () => {
  it("publishes the creator and dedicated builder roles outside the signed Vana block", async () => {
    const response = await GET();
    const manifest = await response.json();
    expect(manifest.ownership).toMatchObject({
      creatorAddress: "0x078C759c7ca71F9b402f6A8344a03100341fA188",
      network: "moksha",
      model: "creator-delegation-with-dedicated-operational-signer",
      onchainRegistration: "pending",
      onchainOwnerClaimed: false,
      statusNature: "release-verified-snapshot",
    });
    expect(manifest.ownership.operationalBuilderAddress).not.toBe(manifest.ownership.creatorAddress);
    expect(manifest.ownership.proofUrl).toBe(manifest.creator_proof_url);
    expect(manifest.vana).toHaveProperty("signature");
    expect(manifest.vana).not.toHaveProperty("creatorAddress");
    expect(response.headers.get("Cache-Control")).toBe("no-store, max-age=0");
  });
});
