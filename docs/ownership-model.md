# Sovereign Lens ownership model

## Public identities

| Role | Address | Key handling |
| --- | --- | --- |
| Creator and project-owner identity | `0x078C759c7ca71F9b402f6A8344a03100341fA188` | Signs only explicit human-readable or typed payloads in Rabby. Never stored by the app. |
| Moksha operational builder | `0x69009c27C2e3a5B2fc4236120243dD2B1412ca75` | Dedicated low-balance server signer used for Vana requests and the required manifest signature. |

The creator's EIP-191 message binds the application, canonical origin, public repository, Vana network, and operational builder. The operational builder countersigns the exact hash of that creator proof. `/creator-proof.json` recomputes and verifies the creator signature on every response, then publishes the builder countersignature. `scripts/verify-creator-proof.mjs` independently recovers both addresses.

This proves a public creator delegation and builder acceptance. It is not a transaction approval, token permit, custody grant, airdrop claim, or proof of sole historical authorship.

## Current Moksha protocol status

Checked against the official Vana dev Gateway and Moksha RPC on 2026-07-15:

- Gateway builder ID: `0x526bd1d26083a78603558aee185dea248caeb34787aa542fbba10c736820e277`
- Gateway state: `pending`; `chainBlockHeight` is `null`
- Gateway owner: operational builder `0x6900…ca75`
- Gateway grantee: operational builder `0x6900…ca75`
- `DataPortabilityGrantees.granteeAddressToId(0x6900…ca75)`: `0`
- On-chain creator-owner claim: **none**

The UI and manifest therefore say `onchainRegistration: pending` and `onchainOwnerClaimed: false`. They must not say that the creator is the on-chain owner until the registry itself confirms it.

The current release check is intentionally a `pending-preview` gate. It proves that the public preview is honest about the absent on-chain record; it does not certify a fully registered Vana app. A future `confirmed-moksha` gate must verify the non-zero on-chain record and preserve real grant/read/revoke evidence.

## Safe migration target

The desired registry record is:

- `owner = 0x078C759c7ca71F9b402f6A8344a03100341fA188`
- `granteeAddress = a new low-balance operational signer`
- `appUrl = https://sovereign-lens-moksha-thunkybin.vercel.app`

The creator will approve only the exact Vana-provided EIP-712 payload in Rabby. No seed phrase or private key is exported. The new operational key is installed only after the Gateway and chain confirm the mapping, and escrow remains deliberately small.

The public Vana registry separates `owner` and `granteeAddress`, but this repository does not yet implement a reviewed separate-owner registration flow. Confirm the exact supported Gateway or Vana Account flow with Vana before migration. Do not create a second blind registration.

Official references: [Vana app identity](https://docs.vana.org/build-a-vana-app/app-identity), [identity and manifests](https://docs.vana.org/protocol-reference/identity), [escrow and fees](https://docs.vana.org/build-a-vana-app/escrow-and-fees), and [core contracts](https://docs.vana.org/network/smart-contracts-addresses).

## Acceptance gates

1. Vana confirms cancellation or migration of the pending registration.
2. A new operational signer is generated separately from the creator wallet.
3. Rabby displays the exact owner/grantee/app URL typed payload before the creator signs.
4. Gateway status is `confirmed` with a non-null block height.
5. On-chain lookup returns the creator as owner and the new signer as grantee.
6. The Vana manifest signature recovers to the new registered grantee.
7. A fresh creator delegation and builder countersignature are archived with transaction hash, block, registry ID, release commit, and previous-proof hash.
8. Only a low escrow balance is funded. Mainnet uses a different signer and a new proof.
