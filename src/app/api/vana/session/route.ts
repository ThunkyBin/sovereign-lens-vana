import { NextRequest, NextResponse } from "next/server";
import { createAccessRequest } from "@/lib/store";
import { requireSession, validateOrigin } from "@/lib/security";
import { createVanaSession, requestedScopes } from "@/lib/vana";

export async function POST(request: NextRequest) {
  if (!validateOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const auth = await requireSession(request); if ("error" in auth) return auth.error;
  try {
    const created = await createVanaSession(auth.session.userId);
    await createAccessRequest({ sessionId: created.sessionId, userId: auth.session.userId, scopes: requestedScopes(), expiresAt: created.expiresAt });
    return NextResponse.json({ ...created, scopes: requestedScopes() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Vana session could not be created" }, { status: 503 });
  }
}
