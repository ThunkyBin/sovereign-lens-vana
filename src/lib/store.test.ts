import { describe, expect, it } from "vitest";
import { claimRead, completeRead, createAccessRequest, saveGrant } from "@/lib/store";

describe("paid-read idempotency", () => {
  it("allows exactly one concurrent claim and caches the result", async () => {
    const sessionId = `fixture_test_${crypto.randomUUID()}`;
    const userId = `user_${crypto.randomUUID()}`;
    await createAccessRequest({ sessionId, userId, scopes: ["youtube.watch_history"], expiresAt: new Date(Date.now() + 60_000).toISOString() });
    const grant = {
      grantId: "fixture-grant-test", userAddress: "0x000000000000000000000000000000000000dEaD",
      builderAddress: "0x000000000000000000000000000000000000bEEF", scopes: ["youtube.watch_history"],
    };
    await expect(saveGrant(sessionId, userId, grant)).resolves.toBe(true);

    const claims = await Promise.all(Array.from({ length: 25 }, () => claimRead(sessionId, userId)));
    expect(claims.filter(({ status }) => status === "claimed")).toHaveLength(1);
    expect(claims.filter(({ status }) => status === "busy")).toHaveLength(24);

    const claimed = claims.find((claim) => claim.status === "claimed");
    if (!claimed || claimed.status !== "claimed") throw new Error("claim missing");
    await completeRead(sessionId, userId, crypto.randomUUID(), { unsafe: true });
    await expect(claimRead(sessionId, userId)).resolves.toMatchObject({ status: "busy", state: "processing" });
    await completeRead(sessionId, userId, claimed.claimToken, { safe: true });
    await expect(saveGrant(sessionId, userId, grant)).resolves.toBe(false);
    await expect(claimRead(sessionId, userId)).resolves.toMatchObject({ status: "cached", result: { safe: true } });
  });

  it("does not reveal whether another user's session exists", async () => {
    await expect(claimRead(`missing_${crypto.randomUUID()}`, "other-user")).resolves.toEqual({ status: "missing" });
  });
});
