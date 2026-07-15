# GitHub-independent Moksha Preview release

Sovereign Lens can be deployed directly from the local, tested source tree. GitHub remains useful for public source and evidence, but it is not in the deployment path.

## Safety boundary

- This procedure deploys only a Vercel **Preview** and assigns the stable Moksha alias.
- It never uses `--prod`, changes Production variables, or enables Vana mainnet.
- The creator wallet is public identity only. Its seed or private key is never used by the release script.
- Builder, database, and optional AI secrets remain in Vercel Sensitive Environment Variables and are never pulled into the repository.

## One-time local runtime

The release script requires the official Windows x64 Node `v22.23.1` archive at:

`./.tools/node-v22.23.1-win-x64/node.exe`

Download it from the official Node.js `latest-v22.x` release directory and verify the archive against the accompanying `SHASUMS256.txt` before extraction. `.tools/` is ignored by both Git and Vercel.

Install the locked application dependencies with that runtime on `PATH`. Vercel CLI `56.2.0` lives separately at `./.tools/vercel-cli` so deployment tooling is not shipped with, or audited as part of, the application runtime. Install it with an exact version; do not rely on a global or floating `npx` installation:

`npm install --prefix .tools/vercel-cli --save-exact vercel@56.2.0`

## Release

1. Sign in with `.tools/vercel-cli/node_modules/.bin/vercel login` if `vercel whoami` does not return `thunkybin`.
2. Keep `.vercel/project.json` linked to the checked Moksha project.
3. Commit the intended local release so the worktree is clean.
4. Run `npm run release:preview`.

The script verifies exact tool and project identities, runs lint/typecheck/unit/build/browser/a11y gates, scans the browser bundle for server-only secret names, captures the current alias target, creates an explicit Preview deployment, and tests it before moving the stable alias. It repeats the tests on the stable URL and restores the previous deployment automatically if post-alias verification fails.

## Independent verification

Run `npm run verify:preview` to verify the stable deployment without publishing. It checks health, Vana mode, signed manifest, verified creator proof, creator and builder addresses, Moksha network, public/legal pages, CSP/HSTS/no-store headers, anonymous paid-read rejection, and disabled production demo mode.

## Manual rollback

The release command prints the previous deployment URL. If a later issue is found, restore it without creating a new deployment:

`.tools/vercel-cli/node_modules/.bin/vercel alias set PREVIOUS_DEPLOYMENT_URL sovereign-lens-moksha-thunkybin.vercel.app`

## Remaining pilot boundary

Paid Vana reads are protected by Postgres exactly-once claims and a daily database budget. The general request rate limiter is currently per serverless instance; before unrestricted high-volume public access, move it to a durable shared store or enforce an equivalent Vercel Firewall rule. Keep the beta spend limit low until that change is complete.
