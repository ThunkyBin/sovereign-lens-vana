import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SiweMessage } from "siwe";
import { z } from "zod";
import { hashIdentifier } from "@/lib/crypto";
import { assertRuntimeConfiguration, env } from "@/lib/env";
import { issueSession } from "@/lib/session";
import { enforceBodyLimit, validateOrigin } from "@/lib/security";

const payloadSchema = z.object({ message: z.string().max(4096), signature: z.string().regex(/^0x[0-9a-fA-F]+$/) });

export async function POST(request: NextRequest) {
  assertRuntimeConfiguration();
  if (!validateOrigin(request) || !enforceBodyLimit(request)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const parsed = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid SIWE payload" }, { status: 400 });
  const nonce = (await cookies()).get("sl_nonce")?.value;
  if (!nonce) return NextResponse.json({ error: "Nonce expired" }, { status: 401 });
  try {
    const message = new SiweMessage(parsed.data.message);
    const canonical = new URL(env.APP_URL);
    const result = await message.verify({ signature: parsed.data.signature, nonce, domain: canonical.host });
    if (!result.success) throw new Error("Signature verification failed");
    if (result.data.uri !== canonical.origin || result.data.expirationTime && new Date(result.data.expirationTime) <= new Date()) throw new Error("Invalid SIWE bounds");
    await issueSession({ userId: hashIdentifier(result.data.address) });
    (await cookies()).delete("sl_nonce");
    return NextResponse.json({ ok: true, address: result.data.address });
  } catch {
    return NextResponse.json({ error: "Signature verification failed" }, { status: 401 });
  }
}
