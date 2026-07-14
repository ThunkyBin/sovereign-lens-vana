import { NextRequest, NextResponse } from "next/server";
import { deleteUserData } from "@/lib/store";
import { clearSession } from "@/lib/session";
import { requireSession, validateOrigin } from "@/lib/security";

export async function DELETE(request: NextRequest) {
  if (!validateOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const auth = await requireSession(request); if ("error" in auth) return auth.error;
  await deleteUserData(auth.session.userId);
  await clearSession();
  return NextResponse.json({ ok: true });
}
