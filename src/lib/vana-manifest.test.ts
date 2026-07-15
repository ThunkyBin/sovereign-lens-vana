import { describe, expect, it } from "vitest";
import { signVanaManifest } from "@opendatalabs/connect/server";
import { recoverMessageAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  return Object.fromEntries(
    Object.keys(value as Record<string, unknown>)
      .sort()
      .filter((key) => key !== "signature")
      .map((key) => [key, canonicalize((value as Record<string, unknown>)[key])]),
  );
}

describe("Vana manifest signature", () => {
  it("recovers the operational builder from the exact canonical Vana block", async () => {
    const privateKey = `0x${"11".repeat(32)}` as `0x${string}`;
    const account = privateKeyToAccount(privateKey);
    const manifest = await signVanaManifest({
      privateKey,
      appUrl: "https://example.test",
      privacyPolicyUrl: "https://example.test/privacy",
      termsUrl: "https://example.test/terms",
      supportUrl: "https://example.test/support",
      webhookUrl: "https://example.test/api/webhook",
    });
    const recovered = await recoverMessageAddress({
      message: JSON.stringify(canonicalize(manifest)),
      signature: manifest.signature as `0x${string}`,
    });
    expect(recovered).toBe(account.address);

    const tampered = { ...manifest, appUrl: "https://attacker.test" };
    const tamperedRecovery = await recoverMessageAddress({
      message: JSON.stringify(canonicalize(tampered)),
      signature: manifest.signature as `0x${string}`,
    });
    expect(tamperedRecovery).not.toBe(account.address);
  });
});
