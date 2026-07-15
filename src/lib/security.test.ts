import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { enforceBodyLimit, validateOrigin } from "@/lib/security";

function request(headers: Record<string, string>) {
  return new NextRequest("http://localhost:3000/api/test", { headers });
}

describe("request boundary checks", () => {
  it("accepts only the configured origin on the configured host", () => {
    expect(validateOrigin(request({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
    expect(validateOrigin(request({ origin: "http://localhost:3000", host: "preview.example" }))).toBe(false);
    expect(validateOrigin(request({ origin: "https://evil.example", host: "localhost:3000" }))).toBe(false);
  });

  it("checks forwarded protocol and host when supplied by the platform", () => {
    expect(validateOrigin(request({
      origin: "http://localhost:3000",
      host: "internal.example",
      "x-forwarded-host": "localhost:3000",
      "x-forwarded-proto": "http",
    }))).toBe(true);
    expect(validateOrigin(request({
      origin: "http://localhost:3000",
      host: "localhost:3000",
      "x-forwarded-proto": "https",
    }))).toBe(false);
  });

  it("rejects missing, invalid, negative, fractional, and oversized body lengths", () => {
    expect(enforceBodyLimit(request({}), 100)).toBe(false);
    expect(enforceBodyLimit(request({ "content-length": "abc" }), 100)).toBe(false);
    expect(enforceBodyLimit(request({ "content-length": "-1" }), 100)).toBe(false);
    expect(enforceBodyLimit(request({ "content-length": "1.5" }), 100)).toBe(false);
    expect(enforceBodyLimit(request({ "content-length": "101" }), 100)).toBe(false);
    expect(enforceBodyLimit(request({ "content-length": "100" }), 100)).toBe(true);
  });
});
