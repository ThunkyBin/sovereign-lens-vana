import { NextResponse } from "next/server";
import { creatorAddress } from "@/lib/creator-proof";
import { env } from "@/lib/env";
import { createSignedManifest, expectedBuilderAddress } from "@/lib/vana";
export const dynamic = "force-dynamic";

export async function GET() {
  const vana = await createSignedManifest();
  const ownershipProofUrl = `${vana.appUrl}/creator-proof.json`;
  return NextResponse.json({
    name: "Sovereign Lens", short_name: "Sovereign Lens", description: "A private, user-controlled interest passport built on Vana.",
    start_url: "/", scope: "/", display: "standalone", background_color: "#090a0e", theme_color: "#090a0e",
    creator_proof_url: ownershipProofUrl,
    ownership: {
      creatorAddress,
      operationalBuilderAddress: expectedBuilderAddress(),
      network: env.VANA_NETWORK,
      proofUrl: ownershipProofUrl,
      model: "creator-delegation-with-dedicated-operational-signer",
      onchainRegistration: "pending",
      onchainOwnerClaimed: false,
      statusNature: "release-verified-snapshot",
      statusSource: "Vana dev Gateway and Moksha DataPortabilityGrantees",
    },
    vana,
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
