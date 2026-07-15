import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const MOKSHA = Object.freeze({
  chainId: 14800,
  gatewayUrl: "https://dev.data-gateway.vana.org",
  granteesContract: "0x8325C0A0948483EdA023A1A2Fd895e62C5131234",
});
const PRIVATE_KEY_NAME = "VANA_APP_PRIVATE_KEY";

const TYPES = {
  BuilderRegistration: [
    { name: "ownerAddress", type: "address" },
    { name: "granteeAddress", type: "address" },
    { name: "publicKey", type: "string" },
    { name: "appUrl", type: "string" },
  ],
};

function argument(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function canonicalOrigin(input) {
  const url = new URL(input);
  if (url.protocol !== "https:") throw new Error("The builder app URL must use HTTPS.");
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("The builder app URL must be a plain HTTPS origin.");
  }
  if (url.pathname !== "/") throw new Error("The builder app URL must not contain a path.");
  return url.origin;
}

function parseEnv(contents) {
  const entries = new Map();
  for (const line of contents.split(/\r?\n/u)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/u);
    if (!match) continue;
    let value = match[2];
    if (value.startsWith('"') && value.endsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        throw new Error(`Malformed quoted value for ${match[1]} in the environment file.`);
      }
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    entries.set(match[1], value);
  }
  return entries;
}

async function persistPrivateKey(filePath, privateKey) {
  let current = "";
  try {
    current = await readFile(filePath, "utf8");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  const existing = parseEnv(current).get(PRIVATE_KEY_NAME);
  if (existing && existing !== privateKey) {
    throw new Error(`${filePath} already contains a different VANA_APP_PRIVATE_KEY.`);
  }
  if (existing === privateKey) return;

  const next = `${current.trimEnd()}${current.trim() ? "\n" : ""}${PRIVATE_KEY_NAME}=${privateKey}\n`;
  const temporary = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporary, next, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, filePath);
}

async function main() {
  if (!process.argv.includes("--self-owned-builder")) {
    throw new Error("This helper creates a self-owned operational builder (ownerAddress equals granteeAddress). Pass --self-owned-builder only if that is intentional; use Vana maintainer support for a separate creator owner.");
  }
  const appUrl = canonicalOrigin(argument("--app-url") ?? process.env.APP_URL ?? "");
  const envFile = resolve(argument("--output-env-file") ?? ".env.local");
  const dryRun = process.argv.includes("--dry-run");

  let privateKey = process.env.VANA_APP_PRIVATE_KEY;
  if (!privateKey) {
    try {
      privateKey = parseEnv(await readFile(envFile, "utf8")).get(PRIVATE_KEY_NAME);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  if (privateKey && !/^0x[0-9a-fA-F]{64}$/u.test(privateKey)) {
    throw new Error("Existing VANA_APP_PRIVATE_KEY is malformed; refusing to replace it.");
  }

  privateKey ??= generatePrivateKey();
  await persistPrivateKey(envFile, privateKey);

  const account = privateKeyToAccount(privateKey);
  const message = {
    ownerAddress: account.address,
    granteeAddress: account.address,
    publicKey: account.publicKey,
    appUrl,
  };
  const signature = await account.signTypedData({
    domain: {
      name: "Vana Data Portability",
      version: "1",
      chainId: MOKSHA.chainId,
      verifyingContract: MOKSHA.granteesContract,
    },
    types: TYPES,
    primaryType: "BuilderRegistration",
    message,
  });

  if (dryRun) {
    console.log(JSON.stringify({ mode: "dry-run", address: account.address, appUrl, network: "moksha" }, null, 2));
    return;
  }

  const response = await fetch(`${MOKSHA.gatewayUrl}/v1/builders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Web3Signed ${signature}`,
    },
    body: JSON.stringify(message),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok && response.status !== 409) {
    throw new Error(`Moksha Gateway rejected builder registration (${response.status}): ${body.error ?? body.message ?? "unknown error"}`);
  }

  const verification = await fetch(`${MOKSHA.gatewayUrl}/v1/builders/${account.address}`);
  if (!verification.ok) {
    throw new Error(`Builder registration could not be verified (${verification.status}).`);
  }
  const envelope = await verification.json();
  const builder = envelope.data ?? envelope;
  if (builder.granteeAddress?.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error("Gateway returned a different builder address.");
  }
  if (builder.ownerAddress?.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error("Gateway returned a different builder owner.");
  }
  if (builder.publicKey?.toLowerCase() !== account.publicKey.toLowerCase()) {
    throw new Error("Gateway returned a different builder public key.");
  }
  if (canonicalOrigin(builder.appUrl) !== appUrl) {
    throw new Error("Gateway returned a different app URL.");
  }

  const statusResponse = await fetch(`${MOKSHA.gatewayUrl}/v1/builders/${account.address}/status`);
  const statusEnvelope = await statusResponse.json().catch(() => ({}));
  if (!statusResponse.ok) throw new Error(`Builder status could not be verified (${statusResponse.status}).`);
  const registrationStatus = statusEnvelope.data ?? statusEnvelope;

  console.log(JSON.stringify({
    mode: response.status === 409 ? "already-registered" : "registered",
    address: account.address,
    builderId: builder.id ?? body.builderId ?? body.id ?? null,
    appUrl,
    network: "moksha",
    gateway: MOKSHA.gatewayUrl,
    status: registrationStatus.status ?? "unknown",
    chainBlockHeight: registrationStatus.chainBlockHeight ?? null,
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
