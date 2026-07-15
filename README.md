# Sovereign Lens

Sovereign Lens turns user-approved Vana data into a private, portable interest passport. The first source is `youtube.watch_history`: raw history is processed transiently, while only aggregate topic scores, trends, and learning steps may be cached.

> Sovereign Lens does not prove personhood, Sybil resistance, investment suitability, or airdrop eligibility. Building or using it does not guarantee any token, grant, or reward.

## What works

- SIWE wallet authentication with nonce and replay protection
- Vana Data Connect session, polling, scoped read, and signed manifest using `@opendatalabs/connect`
- Secret-free fixture mode for local review
- Deterministic YouTube normalization and aggregate-only insights
- Optional OpenAI summary using aggregate signals only
- Session-bound, exactly-once paid-read claim with Postgres transaction protection
- Privacy, terms, support, delete, export, health, and webhook surfaces
- English/Turkish product UI and accessible responsive design
- Public EIP-191 creator proof that binds the declared owner wallet to the app, repository, network, and current builder signer

## Creator and signer separation

The declared creator/owner wallet is `0x078C759c7ca71F9b402f6A8344a03100341fA188`. Its private key is never a server secret. The public `/creator-proof` flow asks that wallet to sign a human-readable, app-scoped EIP-191 statement; the verified proof is published at `/creator-proof.json`.

The Vana builder signer remains a separate, dedicated operational key. It countersigns the hash of the creator delegation, so `/creator-proof.json` proves both sides of the relationship without exposing either private key. A creator proof establishes a public ownership claim and wallet control; it does not grant token permissions, prove sole historical authorship, or guarantee an airdrop or reward. Forks must replace `CREATOR_WALLET_ADDRESS` and create their own proof.

- Live creator/builder proof: https://sovereign-lens-moksha-thunkybin.vercel.app/creator-proof.json
- Archived creator proof: [`docs/evidence/creator-proof.json`](docs/evidence/creator-proof.json)
- Ownership model and current protocol status: [`docs/ownership-model.md`](docs/ownership-model.md)

Verify both EIP-191 signatures independently:

```bash
npm run verify:creator-proof
```

The current Moksha Gateway registration is still pending and has not reached `DataPortabilityGrantees` onchain. Until a nonzero chain record confirms `owner=creator` and `grantee=operational signer`, this project makes no on-chain creator-owner claim.
This is explicitly a `pending-preview` release, not a confirmed Vana registration. Moksha confirmation and a real grant/read/revoke evidence set remain separate release gates.

## Safe local start

Requirements: Node.js 22 LTS and npm. Do not use a valuable wallet as the builder identity.

```bash
npm install
copy .env.example .env.local
npm run dev
```

Fixture mode is active when `VANA_APP_PRIVATE_KEY` is absent. Open `http://localhost:3000`, choose **Explore demo**, and the same session/status/data API shape runs without a paid Vana read.

Before production, generate unique `SESSION_SECRET`, `USER_ID_PEPPER`, and `CRON_SECRET` values; configure Neon Postgres; apply the SQL files in `drizzle/` in order; and set `ALLOW_DEMO_MODE=false`. Production rejects `FIXTURE_MODE=true` and fails health checks when real Vana or retention dependencies are absent.

## Vana setup

1. Choose a stable preview origin and register a dedicated Moksha builder identity for that exact URL. The legacy helper below follows the current pending registration shape, saves the generated private key only to the ignored `.env.local`, and prints only the public address. It registers the operational signer as its own protocol owner; it must not be used to claim that the creator wallet is the on-chain owner:

```bash
npm run vana:register:moksha -- --self-owned-builder --app-url https://your-preview-origin.example
```

Use `--dry-run` first to generate and validate the separate key without submitting registration. Never run this helper with a valuable wallet key.

2. Add the builder private key directly to the host's sensitive environment settings as `VANA_APP_PRIVATE_KEY`. Never paste it into chat, issues, commits, screenshots, or client variables.
3. Set `APP_URL`, `NEXT_PUBLIC_APP_URL`, `VANA_ENV=dev`, and `VANA_NETWORK=moksha`.
4. Confirm `/manifest.json`, `/privacy`, `/terms`, `/support`, and `/api/webhook` are public on the same origin.
5. Complete approve, read, export, delete, and revoke testing with Vana Data Connect/Desktop.

Mainnet needs a different production builder key, registration, environment, and low escrow balance. Do not reuse the airdrop/user wallet key.

Vana's public registry separates `owner` and `granteeAddress`, but this repository does not yet implement a reviewed separate-owner flow. Use [`docs/vana-owner-migration-request.md`](docs/vana-owner-migration-request.md) to confirm a safe Gateway or Vana Account migration; do not submit a guessed payload or put the creator key in an environment variable.

Mainnet remains closed unless `MAINNET_CANARY=true` and the signed-in pseudonymous user exactly matches `CANARY_USER_ID`. This is intentionally a single-user canary gate, not a public-launch switch.

## Optional AI

The deterministic result is always available. If `OPENAI_API_KEY` is configured and the user explicitly opts in, only aggregate topic labels, counts, and trends are sent through the Responses API with `store: false`. Raw titles, channel names, grant identifiers, and wallet addresses are excluded.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm audit --omit=dev --audit-level=high
```

The paid-read concurrency test must use a disposable Postgres/Neon database:

```bash
TEST_DATABASE_URL=... ALLOW_TEST_DATABASE_MUTATION=true npm run test:db
```

The repository includes a manually triggered, protected `Database integration` workflow for that release gate. Never point it at a production database.

See [architecture](docs/architecture.md), [security policy](SECURITY.md), and the [Vana grant evidence checklist](docs/grant-application.md).

## License

MIT
