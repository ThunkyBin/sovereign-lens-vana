import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAiInsight } from "@/lib/ai";
import { buildInterestPassport } from "@/lib/insights";
import { claimRead, completeRead, failRead } from "@/lib/store";
import { enforceBodyLimit, requireSession, validateOrigin } from "@/lib/security";
import { fetchVanaData } from "@/lib/vana";

const bodySchema = z.object({ sessionId: z.string().min(8).max(256), aiOptIn: z.boolean().default(false) });

export async function POST(request: NextRequest) {
  if (!validateOrigin(request) || !enforceBodyLimit(request)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const auth = await requireSession(request); if ("error" in auth) return auth.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid data request" }, { status: 400 });
  const claim = await claimRead(parsed.data.sessionId, auth.session.userId);
  if (claim.status === "missing") return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (claim.status === "expired") return NextResponse.json({ error: "Session expired" }, { status: 411 });
  if (claim.status === "limit") return NextResponse.json({ error: "Daily paid-read budget is paused" }, { status: 503 });
  if (claim.status === "busy") return NextResponse.json({ error: "Read is already processing or requires review", state: claim.state }, { status: 409 });
  if (claim.status === "cached") return NextResponse.json({ ...claim.result as object, cached: true }, { headers: { "Cache-Control": "no-store" } });
  try {
    const raw = await fetchVanaData(claim.grant);
    const passport = buildInterestPassport(raw);
    const aiInsight = parsed.data.aiOptIn ? await createAiInsight(passport, auth.session.userId).catch(() => null) : null;
    const result = { passport, aiInsight, aiAvailable: Boolean(aiInsight), generatedInFixtureMode: claim.grant.grantId.startsWith("fixture-grant-") };
    await completeRead(parsed.data.sessionId, auth.session.userId, claim.claimToken, result);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // An ambiguous paid-read failure is not retried automatically; this protects escrow.
    await failRead(parsed.data.sessionId, auth.session.userId, claim.claimToken);
    return NextResponse.json({ error: "Read outcome is ambiguous and was stopped for escrow safety" }, { status: 503 });
  }
}
