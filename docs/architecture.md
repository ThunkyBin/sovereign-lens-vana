# Architecture and data flow

1. The browser obtains a short-lived nonce and signs a SIWE message. The server verifies domain, nonce, and signature, then issues an HTTP-only session cookie.
2. An authenticated user starts a Vana Connect session requesting only `youtube.watch_history`. The server stores an HMAC of the session ID associated with the pseudonymous user ID.
3. Status polling verifies session ownership. An approved grant is encrypted at rest until the first read.
4. A transactional state change from `approved` to `processing` is the paid-read lock. Concurrent requests cannot issue additional reads.
5. The server receives plaintext from the user's Personal Server, normalizes it in memory, and emits only aggregate passport fields. Raw records leave scope after the request.
6. The aggregate result is cached. Grant ciphertext is deleted on completion. Optional AI receives only the aggregate subset after explicit consent.
7. Delete removes all request/result rows for the pseudonymous user and clears the application session. Vana permission revocation remains user-controlled in Vana.

Local fixture mode uses the same endpoints with a static, non-personal dataset. Production durability requires Postgres; in-memory mode is not suitable for horizontally scaled paid reads.
