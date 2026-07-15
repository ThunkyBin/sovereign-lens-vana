import { createPublicClient, getAddress, hashMessage, http, recoverMessageAddress, recoverPublicKey } from "viem";

const sourceBaseUrl = (process.argv[2] ?? "https://sovereign-lens-moksha-thunkybin.vercel.app").replace(/\/$/u, "");
const expectedAppUrl = (process.argv[3] ?? "https://sovereign-lens-moksha-thunkybin.vercel.app").replace(/\/$/u, "");
const gateMode = process.argv[4] ?? "pending-preview";
if (gateMode !== "pending-preview") {
  throw new Error("Only the pending-preview gate is implemented. Confirmed Moksha requires separate on-chain and real grant/read/revoke evidence.");
}
const EXPECTED_BUILDER = "0x69009c27C2e3a5B2fc4236120243dD2B1412ca75";
const GATEWAY = "https://dev.data-gateway.vana.org";
const RPC = "https://rpc.moksha.vana.org";
const GRANTEES = "0x8325C0A0948483EdA023A1A2Fd895e62C5131234";

function canonicalize(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  return Object.fromEntries(
    Object.keys(value).sort().filter((key) => key !== "signature").map((key) => [key, canonicalize(value[key])]),
  );
}

async function getJson(url, label) {
  const response = await fetch(url, { headers: { "User-Agent": "Sovereign-Lens-Vana-Identity-Verifier/1.0" } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${label} failed with ${response.status}.`);
  return body.data ?? body;
}

function equalAddress(actual, expected, label) {
  if (getAddress(actual) !== getAddress(expected)) throw new Error(`${label} does not match.`);
}

const manifest = await getJson(`${sourceBaseUrl}/manifest.json?identityVerify=${Date.now()}`, "Manifest request");
if (!manifest.vana?.signature) throw new Error("Manifest Vana signature is missing.");
const manifestMessage = JSON.stringify(canonicalize(manifest.vana));
const manifestSigner = await recoverMessageAddress({ message: manifestMessage, signature: manifest.vana.signature });
const manifestPublicKey = await recoverPublicKey({ hash: hashMessage(manifestMessage), signature: manifest.vana.signature });
equalAddress(manifestSigner, EXPECTED_BUILDER, "Manifest signer");
if (manifest.vana.appUrl !== expectedAppUrl) throw new Error("Manifest canonical app URL does not match.");

const builder = await getJson(`${GATEWAY}/v1/builders/${EXPECTED_BUILDER}`, "Gateway builder lookup");
equalAddress(builder.ownerAddress, EXPECTED_BUILDER, "Pending Gateway owner");
equalAddress(builder.granteeAddress, EXPECTED_BUILDER, "Pending Gateway grantee");
if (new URL(builder.appUrl).origin !== expectedAppUrl) throw new Error("Gateway app URL does not match.");
if (builder.publicKey?.toLowerCase() !== manifestPublicKey.toLowerCase()) throw new Error("Gateway public key does not match the manifest signer.");

const registration = await getJson(`${GATEWAY}/v1/builders/${EXPECTED_BUILDER}/status`, "Gateway status lookup");
if (registration.status !== "pending" || registration.chainBlockHeight != null) {
  throw new Error("Gateway registration is no longer pending; update the public ownership claim before release.");
}

const client = createPublicClient({ transport: http(RPC) });
const chainId = await client.getChainId();
if (chainId !== 14800) throw new Error(`Unexpected Moksha chain ID ${chainId}.`);
const contractBytecode = await client.getBytecode({ address: GRANTEES });
if (!contractBytecode || contractBytecode === "0x") throw new Error("Moksha grantees contract has no bytecode.");
const granteeId = await client.readContract({
  address: GRANTEES,
  abi: [{
    type: "function",
    stateMutability: "view",
    name: "granteeAddressToId",
    inputs: [{ name: "", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  }],
  functionName: "granteeAddressToId",
  args: [EXPECTED_BUILDER],
});
if (granteeId !== 0n) {
  throw new Error("Moksha now has an on-chain builder record; update the ownership status before release.");
}
const grantee = await client.readContract({
  address: GRANTEES,
  abi: [{
    type: "function",
    stateMutability: "view",
    name: "granteeByAddress",
    inputs: [{ name: "granteeAddress", type: "address" }],
    outputs: [{
      name: "",
      type: "tuple",
      components: [
        { name: "owner", type: "address" },
        { name: "granteeAddress", type: "address" },
        { name: "publicKey", type: "string" },
        { name: "appUrl", type: "string" },
        { name: "permissionIds", type: "uint256[]" },
      ],
    }],
  }],
  functionName: "granteeByAddress",
  args: [EXPECTED_BUILDER],
});
const zeroAddress = "0x0000000000000000000000000000000000000000";
if (getAddress(grantee.owner) !== zeroAddress || getAddress(grantee.granteeAddress) !== zeroAddress) {
  throw new Error("Moksha returned a non-zero grantee record while its address ID is zero.");
}

console.log(JSON.stringify({
  gateMode,
  checkedAt: new Date().toISOString(),
  manifestSigner: getAddress(manifestSigner),
  gatewayOwner: getAddress(builder.ownerAddress),
  gatewayGrantee: getAddress(builder.granteeAddress),
  gatewayStatus: registration.status,
  chainBlockHeight: registration.chainBlockHeight ?? null,
  mokshaGranteeId: granteeId.toString(),
  mokshaChainId: chainId,
  contractBytecodePresent: true,
  onchainCreatorOwnerClaimed: false,
}, null, 2));
