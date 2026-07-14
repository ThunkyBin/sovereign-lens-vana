import { NextRequest, NextResponse } from "next/server";
import { clearSession } from "@/lib/session";
import { validateOrigin } from "@/lib/security";
export async function POST(request: NextRequest) {
  if (!validateOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  await clearSession();
  return NextResponse.json({ ok: true });
}
