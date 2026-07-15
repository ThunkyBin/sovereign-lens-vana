import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { createCreatorChallenge, creatorAddress } from "@/lib/creator-proof";
import { assertRuntimeConfiguration, isProduction } from "@/lib/env";
import { rateLimit } from "@/lib/security";
import { expectedBuilderAddress } from "@/lib/vana";

const COOKIE = isProduction ? "__Host-sl_creator_challenge" : "sl_creator_challenge";

export async function GET(request: NextRequest) {
  assertRuntimeConfiguration(true);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`creator-challenge:${ip}`, 12, 60_000)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }
  const challenge = await createCreatorChallenge(expectedBuilderAddress());
  (await cookies()).set(COOKIE, challenge.token, {
    httpOnly: true, secure: isProduction, sameSite: "strict", path: "/", maxAge: 600,
  });
  return NextResponse.json({
    creatorAddress,
    builderAddress: challenge.builderAddress,
    message: challenge.message,
    method: "personal_sign",
    expiresInSeconds: 600,
  }, { headers: { "Cache-Control": "no-store" } });
}
