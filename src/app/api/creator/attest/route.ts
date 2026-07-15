import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildCreatorMessage,
  CREATOR_REPOSITORY_URL,
  creatorAddress,
  readCreatorChallenge,
  verifyCreatorSignature,
} from "@/lib/creator-proof";
import { saveCreatorProof } from "@/lib/creator-store";
import { assertRuntimeConfiguration, env, isProduction } from "@/lib/env";
import { enforceBodyLimit, validateOrigin } from "@/lib/security";

const COOKIE = isProduction ? "__Host-sl_creator_challenge" : "sl_creator_challenge";
const bodySchema = z.object({
  message: z.string().min(100).max(4096),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
});

export async function POST(request: NextRequest) {
  assertRuntimeConfiguration(true);
  if (!validateOrigin(request) || !enforceBodyLimit(request, 8_192)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid proof payload" }, { status: 400 });
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "Creator challenge expired" }, { status: 401 });
  try {
    const challenge = await readCreatorChallenge(token);
    const expectedMessage = buildCreatorMessage(challenge);
    if (parsed.data.message !== expectedMessage) throw new Error("Message mismatch");
    const valid = await verifyCreatorSignature(expectedMessage, parsed.data.signature as `0x${string}`);
    if (!valid) throw new Error("Signer mismatch");
    const proof = await saveCreatorProof({
      creatorAddress,
      message: expectedMessage,
      signature: parsed.data.signature,
      appUrl: env.APP_URL,
      repositoryUrl: CREATOR_REPOSITORY_URL,
      builderAddress: challenge.builderAddress,
      network: env.VANA_NETWORK,
      issuedAt: challenge.issuedAt,
    });
    (await cookies()).delete(COOKIE);
    return NextResponse.json({ ok: true, proof }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Creator signature verification failed" }, { status: 401 });
  }
}
