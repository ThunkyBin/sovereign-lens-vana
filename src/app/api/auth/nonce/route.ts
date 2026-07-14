import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { assertRuntimeConfiguration, isProduction } from "@/lib/env";

export async function GET() {
  assertRuntimeConfiguration();
  const nonce = randomBytes(16).toString("base64url");
  (await cookies()).set("sl_nonce", nonce, {
    httpOnly: true, secure: isProduction, sameSite: "lax", path: "/", maxAge: 300,
  });
  return NextResponse.json({ nonce }, { headers: { "Cache-Control": "no-store" } });
}
