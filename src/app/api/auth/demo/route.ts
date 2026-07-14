import { NextRequest, NextResponse } from "next/server";
import { assertRuntimeConfiguration, env, fixtureMode, isProduction } from "@/lib/env";
import { issueSession } from "@/lib/session";
import { validateOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  assertRuntimeConfiguration();
  if (!validateOrigin(request) || !fixtureMode || (isProduction && env.ALLOW_DEMO_MODE !== "true")) {
    return NextResponse.json({ error: "Demo mode disabled" }, { status: 403 });
  }
  await issueSession({ userId: "demo-user", demo: true });
  return NextResponse.json({ ok: true, mode: "fixture" });
}
