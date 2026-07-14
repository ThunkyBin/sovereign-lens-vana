import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAccessRequest, saveGrant, updateRequestState } from "@/lib/store";
import { requireSession } from "@/lib/security";
import { pollVanaSession, validateGrant } from "@/lib/vana";

const terminalStates = new Set(["approved", "processing", "complete", "failed", "denied", "expired"]);

export async function GET(request: NextRequest) {
  const auth = await requireSession(request); if ("error" in auth) return auth.error;
  const parsed = z.string().min(8).max(256).safeParse(request.nextUrl.searchParams.get("sessionId"));
  if (!parsed.success) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const stored = await getAccessRequest(parsed.data, auth.session.userId);
  if (!stored) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if ((stored.state === "pending" || stored.state === "approved") && new Date(stored.expiresAt) <= new Date()) {
    await updateRequestState(parsed.data, auth.session.userId, "expired");
    return NextResponse.json({ status: "expired" }, { status: 411, headers: { "Cache-Control": "no-store" } });
  }
  if (terminalStates.has(stored.state)) {
    return NextResponse.json({ status: stored.state }, { headers: { "Cache-Control": "no-store" } });
  }
  try {
    const result = await pollVanaSession(parsed.data, auth.session.userId);
    if (result.status === "approved") {
      if (!result.grant || !validateGrant(result.grant, auth.session.userId)) {
        return NextResponse.json({ error: "Grant does not match this request" }, { status: 412 });
      }
      const saved = await saveGrant(parsed.data, auth.session.userId, result.grant);
      if (!saved) return NextResponse.json({ error: "Grant state changed" }, { status: 409 });
    }
    if (result.status === "denied" || result.status === "expired") await updateRequestState(parsed.data, auth.session.userId, result.status);
    return NextResponse.json({ status: result.status === "claimed" ? "pending" : result.status, approvedScopes: result.grant?.scopes ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Personal Server or relay is unavailable" }, { status: 503 });
  }
}
