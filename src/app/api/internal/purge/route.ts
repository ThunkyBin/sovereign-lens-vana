import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env, isProduction } from "@/lib/env";
import { purgeExpiredData } from "@/lib/store";

export const dynamic = "force-dynamic";

function authorized(request: NextRequest) {
  if (!isProduction || !env.CRON_SECRET) return false;
  const supplied = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.CRON_SECRET}`;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const deleted = await purgeExpiredData();
  return NextResponse.json({ ok: true, deleted }, { headers: { "Cache-Control": "no-store" } });
}
