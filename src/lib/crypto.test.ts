import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson, hashIdentifier } from "@/lib/crypto";

describe("privacy crypto", () => {
  it("encrypts authenticated JSON without exposing plaintext", () => {
    const encrypted = encryptJson({ grantId: "secret-grant", scope: "youtube.watch_history" });
    expect(encrypted).not.toContain("secret-grant");
    expect(decryptJson(encrypted)).toEqual({ grantId: "secret-grant", scope: "youtube.watch_history" });
  });

  it("creates stable pseudonymous identifiers", () => {
    expect(hashIdentifier("0xAbC")).toBe(hashIdentifier("0xabc"));
    expect(hashIdentifier("0xabc")).not.toContain("0xabc");
  });
});
