import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { readSession } from "@/lib/session";

const buckets = new Map<string, { count: number; resetAt: number }>();

export function validateOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const requestHost = forwardedHost || request.headers.get("host");
  if (!origin || !requestHost) return false;
  try {
    const expected = new URL(env.APP_URL);
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    return new URL(origin).origin === expected.origin
      && requestHost.toLowerCase() === expected.host.toLowerCase()
      && (!forwardedProto || `${forwardedProto}:` === expected.protocol);
  } catch {
    return false;
  }
}

export function enforceBodyLimit(request: NextRequest, maxBytes = 16_384) {
  const header = request.headers.get("content-length");
  if (header === null) return false;
  const length = Number(header);
  return Number.isSafeInteger(length) && length >= 0 && length <= maxBytes;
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
