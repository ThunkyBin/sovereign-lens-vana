# Security policy

## Report privately

Do not publish wallet keys, session IDs, grants, raw personal data, database URLs, or reproducible active exploits in a public issue. Until a dedicated security mailbox is configured, report only a redacted summary and request a private contact channel.

## Key boundaries

- The user's wallet signs SIWE and Vana permissions only. It is never imported into the server.
- Preview and production use separate dedicated builder identities.
- Builder and API secrets are server-only sensitive environment variables.
- Raw Vana payloads are not logged or persisted.
- Paid reads are session-owned and claimed exactly once; ambiguous payment outcomes stop without blind retry.
- Escrow uses a small operational balance, a daily cap, and no unlimited auto top-up.

## Mainnet gate

Mainnet must remain closed until Moksha soak testing, secret/client-bundle scanning, real revoke/delete verification, same-origin signed manifest validation, a canary paid read, and rollback rehearsal all pass.
