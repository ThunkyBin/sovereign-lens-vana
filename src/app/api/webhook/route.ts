import { NextRequest, NextResponse } from "next/server";
import { enforceBodyLimit, rateLimit } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!enforceBodyLimit(request, 32_768) || !rateLimit("vana-webhook", 120)) {
    return NextResponse.json({ error: "Rejected" }, { status: 429 });
  }
  // Polling and signed grants remain the source of truth. Payload is intentionally not logged or persisted.
  await request.arrayBuffer();
  return NextResponse.json({ accepted: true }, { status: 202 });
}
