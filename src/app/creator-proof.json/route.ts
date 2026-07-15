import { NextResponse } from "next/server";
import {
  CREATOR_PROOF_VERSION,
  CREATOR_REPOSITORY_URL,
  creatorAddress,
} from "@/lib/creator-proof";
import { getCreatorProof } from "@/lib/creator-store";
import { assertRuntimeConfiguration, env } from "@/lib/env";
import { expectedBuilderAddress } from "@/lib/vana";

export const dynamic = "force-dynamic";

export async function GET() {
  assertRuntimeConfiguration(true);
  const builderAddress = expectedBuilderAddress();
  const proof = await getCreatorProof();
  const current = Boolean(
    proof
    && proof.builderAddress.toLowerCase() === builderAddress.toLowerCase()
    && proof.appUrl === env.APP_URL
    && proof.repositoryUrl === CREATOR_REPOSITORY_URL,
  );
  return NextResponse.json({
    schemaVersion: CREATOR_PROOF_VERSION,
    status: current ? "verified" : proof ? "stale" : "pending",
    creatorAddress,
    application: "Sovereign Lens",
    appUrl: env.APP_URL,
    repositoryUrl: CREATOR_REPOSITORY_URL,
    vanaNetwork: env.VANA_NETWORK,
    builderAddress,
    proof: current ? proof : null,
    verification: {
      standard: "EIP-191 personal_sign",
      instruction: "Recover the address from proof.message and proof.signature; it must equal creatorAddress.",
      meaning: "Public creator/owner claim only. It grants no asset, token, contract, or data permission.",
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
