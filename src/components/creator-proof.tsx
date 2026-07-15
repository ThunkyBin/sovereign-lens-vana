"use client";

import { CheckCircle2, Copy, Fingerprint, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type EthereumProvider = { request: (request: { method: string; params?: unknown[] }) => Promise<unknown> };
declare global { interface Window { ethereum?: EthereumProvider } }

type PublicProof = {
  status: "pending" | "verified" | "stale";
  creatorAddress: string;
  builderAddress: string;
  appUrl: string;
  repositoryUrl: string;
  proof: { signature: string; issuedAt: string; verifiedAt: string } | null;
  builderAcceptance: { signature: string; creatorProofHash: string } | null;
  ownership: { relationship: "bilaterally-signed" | "unverified"; onchainRegistration: "pending"; onchainOwnerClaimed: boolean; statusNature: string };
};

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export function CreatorProof() {
  const [proof, setProof] = useState<PublicProof | null>(null);
  const [state, setState] = useState<"idle" | "signing" | "done" | "error">("idle");
  const [notice, setNotice] = useState("");

  async function refresh() {
    const next = await readJson(await fetch("/creator-proof.json", { cache: "no-store" }));
    setProof(next as PublicProof);
  }

  useEffect(() => {
    let active = true;
    void fetch("/creator-proof.json", { cache: "no-store" })
      .then(readJson)
      .then((next) => { if (active) setProof(next as PublicProof); })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);

  async function attest() {
    setState("signing"); setNotice("");
    try {
      if (!window.ethereum) throw new Error("Install or open an EVM wallet first.");
      const challenge = await readJson(await fetch("/api/creator/challenge", { cache: "no-store" }));
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" }) as string[];
      const account = accounts[0];
      if (!account || account.toLowerCase() !== challenge.creatorAddress.toLowerCase()) {
        throw new Error(`Select creator wallet ${challenge.creatorAddress}.`);
      }
      const signature = await window.ethereum.request({
        method: "personal_sign",
        params: [challenge.message, account],
      }) as string;
      await readJson(await fetch("/api/creator/attest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: challenge.message, signature }),
      }));
      await refresh();
      setState("done"); setNotice("Creator ownership verified and published.");
    } catch (error) {
      setState("error"); setNotice(error instanceof Error ? error.message : "Verification failed.");
    }
  }

  const verified = proof?.status === "verified"
    && proof.ownership.relationship === "bilaterally-signed"
    && Boolean(proof.builderAcceptance?.signature);
  return <main className="creator-page">
    <Link className="brand" href="/"><span className="brand-mark"><Fingerprint size={19}/></span><span>Sovereign <strong>Lens</strong></span></Link>
    <section className="creator-hero">
      <p className="eyebrow"><span/>CREATOR PROOF</p>
      <h1>A creator declaration you can verify.</h1>
      <p>This public EIP-191 attestation verifies which wallet signed the creator/owner declaration and binds it to this application, repository, network and dedicated Vana builder signer.</p>
    </section>
    <section className="creator-card">
      <div className={`proof-status ${verified ? "verified" : "pending"}`}>
        {verified ? <CheckCircle2/> : <ShieldCheck/>}
        <div><small>STATUS</small><strong>{proof?.status ?? "loading"}</strong></div>
      </div>
      <ProofRow label="Creator / owner wallet" value={proof?.creatorAddress ?? "Loading…"}/>
      <ProofRow label="Dedicated builder signer" value={proof?.builderAddress ?? "Loading…"}/>
      <ProofRow label="Application" value={proof?.appUrl ?? "Loading…"}/>
      <ProofRow label="Repository" value={proof?.repositoryUrl ?? "Loading…"}/>
      {verified && proof?.proof ? <ProofRow label="EIP-191 signature" value={proof.proof.signature}/> : null}
      {verified && proof?.builderAcceptance ? <ProofRow label="Builder countersignature" value={proof.builderAcceptance.signature}/> : null}
      {verified && proof?.builderAcceptance ? <ProofRow label="Creator proof hash" value={proof.builderAcceptance.creatorProofHash}/> : null}
      <ProofRow label="Relationship" value={proof?.ownership.relationship ?? "Loading…"}/>
      <ProofRow label="Vana on-chain release snapshot" value={proof?.ownership.onchainRegistration ?? "Loading…"}/>
      {!verified ? <button className="button button-primary creator-action" onClick={attest} disabled={state === "signing" || !proof}>
        <Wallet size={17}/>{state === "signing" ? "Waiting for signature…" : "Sign creator attestation"}
      </button> : null}
      <p className="creator-safety"><ShieldCheck size={16}/>Message signature only: no gas, transaction, token approval, permit or custody. Anahtar veya seed phrase girilmez.</p>
      {notice ? <p className={state === "error" ? "creator-error" : "notice"} role="status">{notice}</p> : null}
    </section>
    <p className="creator-footnote" style={{ color: "#85838d" }}>{verified && proof?.builderAcceptance ? "Creator delegation and operational-builder acceptance are both signed." : "No verified bilateral ownership relationship is currently claimed."} Vana on-chain registration is still pending, so no on-chain creator-owner claim is made. This does not promise rewards.</p>
  </main>;
}

function ProofRow({ label, value }: { label: string; value: string }) {
  async function copy() { await navigator.clipboard.writeText(value); }
  return <div className="proof-row"><div><small>{label}</small><code>{value}</code></div><button onClick={copy} aria-label={`Copy ${label}`}><Copy size={15}/></button></div>;
}
