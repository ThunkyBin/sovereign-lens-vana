import { NextResponse } from "next/server";
import {
  CREATOR_PROOF_VERSION,
  CREATOR_REPOSITORY_URL,
  creatorAddress,
  signBuilderAcceptance,
  verifyCreatorProofRecord,
} from "@/lib/creator-proof";
import { getCreatorProof } from "@/lib/creator-store";
import { assertRuntimeConfiguration, env } from "@/lib/env";
import { expectedBuilderAddress } from "@/lib/vana";

export const dynamic = "force-dynamic";

export async function GET() {
  assertRuntimeConfiguration(true);
  const builderAddress = expectedBuilderAddress();
  const proof = await getCreatorProof();
  const current = Boolean(proof && await verifyCreatorProofRecord(proof, {
    creatorAddress,
    builderAddress,
    appUrl: env.APP_URL,
    repositoryUrl: CREATOR_REPOSITORY_URL,
    network: env.VANA_NETWORK,
  }));
  const builderAcceptance = current && env.VANA_APP_PRIVATE_KEY
    ? await signBuilderAcceptance(proof!, env.VANA_APP_PRIVATE_KEY as `0x${string}`)
    : null;
  const bilateral = current && Boolean(builderAcceptance);
  return NextResponse.json({
    schemaVersion: CREATOR_PROOF_VERSION,
    status: bilateral ? "verified" : proof && !current ? "stale" : "pending",
    creatorAddress,
    application: "Sovereign Lens",
    appUrl: env.APP_URL,
    repositoryUrl: CREATOR_REPOSITORY_URL,
    vanaNetwork: env.VANA_NETWORK,
    builderAddress,
    proof: current ? proof : null,
    builderAcceptance,
    ownership: {
      creatorRole: "Public creator and project-owner identity",
      builderRole: "Dedicated low-balance operational signer",
      relationship: bilateral ? "bilaterally-signed" : "unverified",
      onchainRegistration: "pending",
      onchainOwnerClaimed: false,
      statusNature: "release-verified-snapshot",
      statusSource: "Vana dev Gateway and Moksha DataPortabilityGrantees",
    },
    verification: {
      standard: "Two EIP-191 personal_sign attestations",
      instruction: "Recover creatorAddress from proof, then verify builderAcceptance signs the exact creator-proof hash.",
      meaning: "Public creator delegation plus operational-builder acceptance. It grants no asset, token, contract, or data permission.",
    },
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
