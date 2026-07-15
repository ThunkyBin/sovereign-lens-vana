import { NextResponse } from "next/server";
import { createSignedManifest } from "@/lib/vana";
export const dynamic = "force-dynamic";

export async function GET() {
  const vana = await createSignedManifest();
  return NextResponse.json({
    name: "Sovereign Lens", short_name: "Sovereign Lens", description: "A private, user-controlled interest passport built on Vana.",
    start_url: "/", scope: "/", display: "standalone", background_color: "#090a0e", theme_color: "#090a0e",
    creator_proof_url: `${vana.appUrl}/creator-proof.json`, vana,
  }, { headers: { "Cache-Control": "public, max-age=300" } });
}
