import { NextResponse } from "next/server";
import { fixtureMode, runtimeConfigurationErrors } from "@/lib/env";
export function GET() { const errors = runtimeConfigurationErrors(!fixtureMode); return NextResponse.json({ status: errors.length ? "misconfigured" : "ok", service: "sovereign-lens", mode: fixtureMode ? "fixture" : "vana", configReady: errors.length === 0 }, { status: errors.length ? 503 : 200 }); }
