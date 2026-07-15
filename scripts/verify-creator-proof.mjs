import { readFile } from "node:fs/promises";
import { getAddress, keccak256, recoverMessageAddress, toBytes } from "viem";

const source = process.argv[2] ?? "https://sovereign-lens-moksha-thunkybin.vercel.app/creator-proof.json";
const EXPECTED = Object.freeze({
  creatorAddress: "0x078C759c7ca71F9b402f6A8344a03100341fA188",
  builderAddress: "0x69009c27C2e3a5B2fc4236120243dD2B1412ca75",
  appUrl: "https://sovereign-lens-moksha-thunkybin.vercel.app",
  repositoryUrl: "https://github.com/ThunkyBin/sovereign-lens-vana",
  network: "moksha",
});

async function loadProof() {
  if (/^https:\/\//u.test(source)) {
    const response = await fetch(source, { headers: { "User-Agent": "Sovereign-Lens-Proof-Verifier/1.0" } });
    if (!response.ok) throw new Error(`Creator proof request failed with ${response.status}.`);
    return response.json();
  }
  return JSON.parse(await readFile(source, "utf8"));
}

function creatorProofHash(proof) {
  return keccak256(toBytes(`${proof.message}\nCreator signature: ${proof.signature}`));
}

function creatorMessage({ nonce, issuedAt }) {
  return [
    "Sovereign Lens Creator Attestation v1",
    "",
    `I control ${getAddress(EXPECTED.creatorAddress)} and publicly attest that this wallet is the creator and owner identity for Sovereign Lens.`,
    "This signature does not authorize a transaction, token transfer, approval, permit, or asset custody.",
    "",
    "Application: Sovereign Lens",
    `App URL: ${EXPECTED.appUrl}`,
    `Repository: ${EXPECTED.repositoryUrl}`,
    `Vana network: ${EXPECTED.network}`,
    `Builder signer: ${getAddress(EXPECTED.builderAddress)}`,
    `Creator wallet: ${getAddress(EXPECTED.creatorAddress)}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
  ].join("\n");
}

function builderMessage(proof) {
  return [
    "Sovereign Lens Builder Acceptance v1",
    "",
    `I control operational builder ${getAddress(proof.builderAddress)} and accept the creator delegation identified below.`,
    "This signature does not authorize a transaction, token transfer, approval, permit, or asset custody.",
    "",
    `Creator proof hash: ${creatorProofHash(proof)}`,
    "Application: Sovereign Lens",
    `App URL: ${proof.appUrl}`,
    `Repository: ${proof.repositoryUrl}`,
    `Vana network: ${proof.network}`,
    `Creator wallet: ${getAddress(proof.creatorAddress)}`,
    `Operational builder: ${getAddress(proof.builderAddress)}`,
  ].join("\n");
}

const document = await loadProof();
if (document.status !== "verified" || !document.proof || !document.builderAcceptance) {
  throw new Error("Creator delegation and builder acceptance must both be verified.");
}
if (document.schemaVersion !== "sovereign-lens/creator-proof-v1"
  || document.builderAcceptance.schemaVersion !== "sovereign-lens/builder-acceptance-v1") {
  throw new Error("Unsupported creator-proof or builder-acceptance schema version.");
}
if (getAddress(document.creatorAddress) !== getAddress(EXPECTED.creatorAddress)
  || getAddress(document.builderAddress) !== getAddress(EXPECTED.builderAddress)
  || document.appUrl !== EXPECTED.appUrl
  || document.repositoryUrl !== EXPECTED.repositoryUrl
  || document.vanaNetwork !== EXPECTED.network
  || document.proof.appUrl !== EXPECTED.appUrl
  || document.proof.repositoryUrl !== EXPECTED.repositoryUrl
  || document.proof.network !== EXPECTED.network
  || getAddress(document.proof.builderAddress) !== getAddress(EXPECTED.builderAddress)
  || getAddress(document.proof.creatorAddress) !== getAddress(EXPECTED.creatorAddress)) {
  throw new Error("Creator proof metadata does not match the public document.");
}

const lines = document.proof.message.split("\n");
if (lines.length !== 13 || !lines[11].startsWith("Nonce: ") || !lines[12].startsWith("Issued At: ")) {
  throw new Error("Creator message is not in the canonical 13-line format.");
}
const nonce = lines[11].slice("Nonce: ".length);
const signedIssuedAt = lines[12].slice("Issued At: ".length);
if (!/^[A-Za-z0-9_-]{24,128}$/u.test(nonce)
  || Number.isNaN(Date.parse(signedIssuedAt))
  || creatorMessage({ nonce, issuedAt: signedIssuedAt }) !== document.proof.message) {
  throw new Error("Creator message does not bind the expected app, repository, network, and builder.");
}
const storedIssuedAt = Date.parse(document.proof.issuedAt);
const verifiedAt = Date.parse(document.proof.verifiedAt);
if (Number.isNaN(storedIssuedAt)
  || Number.isNaN(verifiedAt)
  || Math.abs(storedIssuedAt - Date.parse(signedIssuedAt)) >= 1_000
  || verifiedAt < storedIssuedAt) {
  throw new Error("Creator proof timestamps are inconsistent.");
}

const creator = await recoverMessageAddress({ message: document.proof.message, signature: document.proof.signature });
if (getAddress(creator) !== getAddress(EXPECTED.creatorAddress)) {
  throw new Error("Creator signature recovery failed.");
}

const expectedHash = creatorProofHash(document.proof);
const expectedBuilderMessage = builderMessage(document.proof);
const builder = await recoverMessageAddress({
  message: document.builderAcceptance.message,
  signature: document.builderAcceptance.signature,
});
if (document.builderAcceptance.creatorProofHash !== expectedHash
  || document.builderAcceptance.message !== expectedBuilderMessage
  || getAddress(builder) !== getAddress(document.builderAddress)
  || getAddress(document.builderAcceptance.builderAddress) !== getAddress(document.builderAddress)) {
  throw new Error("Builder countersignature verification failed.");
}

console.log(JSON.stringify({
  status: "verified",
  creatorAddress: getAddress(creator),
  builderAddress: getAddress(builder),
  creatorProofHash: expectedHash,
  relationship: "bilaterally-signed",
}, null, 2));
