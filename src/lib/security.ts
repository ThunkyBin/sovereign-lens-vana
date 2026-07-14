import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { readSession } from "@/lib/session";

const buckets = new Map<string, { count: number; resetAt: number }>();

export function validateOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(env.APP_URL).origin;
  } catch {
    return false;
  }
}

export function enforceBodyLimit(request: NextRequest, maxBytes = 16_384) {
  const length = Number(request.headers.get("content-length") ?? "0");
  return Number.isFinite(length) && length <= maxBytes;
}

export function rateLimit(key: string, limit = 30, windowMs = 60_000) {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export async function requireSession(request: NextRequest) {
  const session = await readSession();
  if (!session) return { error: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`${session.userId}:${ip}`)) {
    return { error: NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 }) };
  }
  return { session };
}
