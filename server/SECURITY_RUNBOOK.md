# MyMeMo Security and Release Runbook

This document consolidates the operational security notes and release guidance
for the security work in Stages 1–6. The existing project README is retained.
This runbook describes the current implementation and the checks still needed
when releasing it; it does not authorize a production change.

## Current verification status

Completed locally:

- The Node test suite passed: 46 tests, 0 failures.
- The suite uses synthetic data and local test doubles. HTTP tests bind only to
  `127.0.0.1` on ephemeral ports; proxy-header tests simulate the expected
  proxy and do not verify the live Cloudflare/Render chain.
- The production frontend build passed.
- PostgreSQL verification passed against the isolated `mymemo_stage6_test`
  database, including all eight migrations and the Stage 6 integration checks
  for transactions, concurrency, cooldowns, reset-token consumption, session
  activity and database timeouts.
- Frontend and backend npm audits reported zero vulnerabilities in production
  and development dependencies.
- Manual local browser smoke testing passed for guest and authenticated CRUD,
  flashcard interaction, session persistence, second-tab visibility, logout
  and subsequent login. The frontend and API used local services and the
  disposable test database.
- A production PostgreSQL recovery/restore check was completed previously, as
  reported by the project owner. Take a fresh backup before this release.

Not covered by the local Stage 6 checks and still requiring controlled
verification before calling the release complete:

- Email delivery, image upload through R2, and Pages delivery of CSP
  Report-Only headers.
- The live Cloudflare-to-Render proxy chain and whether the origin can be
  reached around the proxy.
- Production TLS and cookie delivery, exact CORS/origin behavior, and Cloudflare
  cache behavior for API responses.
- Current Render and Cloudflare Pages deployment branch/automatic-deploy
  settings. Confirm these in the dashboards before pushing a release.

The local review found no apparent code-level release blocker. The global
request limiter remains disabled by default; CSP remains Report-Only. Neither
should be enabled/enforced as part of this release.

## Security controls in the current implementation

### Proxy and request limits

- Express trusts one proxy hop (`app.set("trust proxy", 1)`). This is intended
  for the current hosting topology; it is not proof that `req.ip` represents
  the visitor on every production route.
- Route-specific protections cover authentication, verification and reset
  requests, email changes, and image uploads.
- An opt-in global limiter is available. It defaults off and, if enabled,
  defaults to 300 requests per IP per 60 seconds. It uses process-local memory,
  resets on restart, and is not shared across multiple instances. It is not
  DDoS protection or an account quota. Keep it off until the proxy chain and
  origin reachability have been verified with controlled clients.
- Guest imports authenticate before reading the larger request body. Ordinary
  JSON bodies are limited to 10 KiB; guest imports to 10 MiB. Imports are
  bounded to 200 topics, 500 quizzes, 2,500 cards, and 3,000 combined records.
  They are validated and applied atomically; rejected data is not truncated.
  The browser retains guest data until import and image uploads succeed.

### Accounts, sessions, and email abuse controls

- Password reset checks token validity before Argon2id work, then locks the
  account and conditionally consumes the token in a transaction. A successful
  reset revokes that account's sessions. The conditional consume is the
  single-use guarantee.
- Verification and reset email requests share a 10-minute per-recipient
  cooldown. Recipient keys are HMACs based on `SESSION_SECRET`, not stored
  addresses. PostgreSQL uniqueness/upsert coordinates reservations across
  instances. Failed delivery releases the reservation; ambiguous provider
  outcomes can leave the cooldown until its lease expires.
- Existing generic responses for reset and verification-resend requests are
  retained. Registration still returns `EMAIL_ALREADY_REGISTERED`; this is a
  known account-enumeration disclosure. Unknown login accounts also skip
  Argon2id verification, so timing differences are possible and unmeasured.
- Sessions remain revocable and expire after seven days. Activity refresh is
  throttled to at most once every five minutes per session. Cookies are
  HttpOnly, host-only, path `/`, and SameSite=Lax; production cookies are
  Secure. The client expires a session only for the explicit
  `NOT_SIGNED_IN` response, rejects stale responses after account transitions,
  and uses a credential-free storage notification for cross-tab changes.
  Cross-tab notification is unavailable if browser storage is blocked.

### Uploads, database, and external services

- Image uploads are limited to 2 MiB and ten per account per hour. The API
  checks authentication, identifier, upload limit, resource ownership, file
  signature and storage in that order. Replacement cleanup is best effort;
  ambiguous storage outcomes can leave an orphan object for manual review.
- Database connection, idle, statement and lock timeouts default to 5s, 30s,
  120s and 5s. The statement timeout applies to a statement, not a whole
  multi-statement transaction. R2 and email requests default to 30s and 15s;
  automatic retries are not added because an aborted request may already have
  been accepted by the provider.
- The PostgreSQL pool uses the `pg` default maximum of ten connections. Lists
  return complete collections; pagination and account-wide storage/content
  quotas were not implemented. Image upload frequency protection is in place,
  but no account-wide quota was added.

### Logging, caching, and browser headers

- Request logs are bounded JSON records with a generated request ID, route
  template, status, duration, fixed event category and aborted flag. They omit
  bodies, headers, IPs, query strings, cookies, tokens, emails, database errors
  and resource IDs. Sampling is bounded to 256 buckets, with a 10-second
  interval. Render controls log retention and access.
- API responses receive `Cache-Control: private, no-store`, including errors.
  Cloudflare rules can override this behavior, so verify the API hostname is
  bypassed from edge caching and inspect response/cache-status headers.
- `public/_headers` configures CSP in Report-Only mode plus other security
  headers. There is no CSP report endpoint. Review browser violations after
  Pages deploy; do not switch to enforcing `Content-Security-Policy` without a
  separate compatibility review and approval. Arbitrary HTTPS topic icon URLs
  can cause Report-Only image-source violations.

## Production configuration

Set or confirm these values in the hosting dashboards. Never expose secret
values in logs, a terminal transcript, source control, or chat.

| Variable | Production setting | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Enables Secure cookies and production secret validation. |
| `PORT` | Render-provided | Do not hard-code a different public port. |
| `DATABASE_URL` | Render private PostgreSQL URL | Required; use same-region private networking. |
| `SESSION_SECRET` | Existing strong secret, at least 32 characters | Required; preserve it rather than rotating during release. Changing it changes cooldown keys. |
| `WEB_ORIGIN` | `https://mymemo.party` | Exact origin, no trailing slash. |
| `EMAIL_PROVIDER` | `resend` | Required for account email. |
| `EMAIL_FROM` | Verified sender address | Must match the verified sending domain. |
| `EMAIL_API_KEY` | Resend API key | Secret; use the intended sending key. |
| `SUPPORT_EMAIL` | Support mailbox or unset | Optional reply-to/support address. |
| `IMAGE_STORAGE` | `r2` | Local disk is not appropriate for persistent deployed uploads. |
| `R2_ACCOUNT_ID` | Correct Cloudflare account ID | Required for R2. |
| `R2_BUCKET_NAME` | Intended private bucket | Required for R2. |
| `R2_ACCESS_KEY_ID` | Scoped R2 key ID | Required for R2. |
| `R2_SECRET_ACCESS_KEY` | Scoped R2 secret | Required for R2. |
| `VITE_API_URL` | `https://api.mymemo.party` | Cloudflare Pages build variable; baked into the frontend. Never put secrets in `VITE_` variables. |
| `GLOBAL_RATE_LIMIT_ENABLED` | Unset or `false` | Leave off until proxy verification and separate approval. |

Optional timeout overrides, in milliseconds: `DB_CONNECT_TIMEOUT_MS` 5000,
`DB_IDLE_TIMEOUT_MS` 30000, `DB_STATEMENT_TIMEOUT_MS` 120000,
`DB_LOCK_TIMEOUT_MS` 5000, `R2_TIMEOUT_MS` 30000, and `EMAIL_TIMEOUT_MS`
15000. The defaults are already defined in code. Global limiter values, if
later approved, default to `GLOBAL_RATE_LIMIT_WINDOW_MS=60000` and
`GLOBAL_RATE_LIMIT_MAX=300`.

## Production release checklist

This is the order for a future authorized release. Do not run a production
migration from a local shell or point a local app at production.

1. **Review and deployment gate.** Review all tracked changes and every new
   file, including the migration. Confirm no `.env` or credentials are staged.
   In Render and Cloudflare Pages, confirm the production branch. Pause Pages
   auto-deploy or use controlled promotion so a push cannot publish the new
   frontend before the API. Confirm Render can use a pre-deploy command; if it
   cannot, stop and arrange an approved controlled migration runner.
2. **Fresh database backup.** In the Render PostgreSQL service, open
   **Recovery → Create export** and wait for the export to be ready. Securely
   retain it according to the project’s backup policy. If export is unavailable
   on the database plan, stop until a supported pre-release backup is available.
   The earlier restore exercise does not replace this fresh release backup.
3. **Configuration and infrastructure.** Confirm every required variable in
   the table above. Confirm the API domain's certificate is valid and inspect
   Cloudflare Cache Rules for any rule that caches `api.mymemo.party`; bypass
   edge caching for that API hostname. Keep global limiting off and CSP
   Report-Only. Do not rotate credentials as part of this release.
4. **Commit and release revision.** After approval, commit the reviewed
   cumulative changes. Push only after the branch/deployment gate is ready.
   Record the release commit and the currently successful Render and Pages
   deployments for rollback.
5. **Migration before backend.** Configure Render’s API service **Pre-Deploy
   Command** with working directory `server` and command:

   ```sh
   npm run migrate -- up
   ```

   The production `DATABASE_URL` must be securely available to that command.
   This applies the additive migration
   `1796424000000_add-email-recipient-cooldowns.js` before the new API starts.
   Wait for successful completion and confirm the migration is recorded in
   `pgmigrations` and the cooldown table exists. If it fails, stop; Render
   should not proceed with the new deploy.
6. **Backend deployment.** Deploy the approved API revision. Confirm Render
   reports the new deploy healthy and `/api/health` responds successfully over
   the API domain. Do not proceed to the frontend if the API is unhealthy.
7. **Frontend deployment.** Build and deploy Cloudflare Pages with
   `VITE_API_URL=https://api.mymemo.party`. Confirm the production deployment
   uses the approved revision and loads the new API successfully.
8. **Post-deployment verification.** Using only designated test accounts and
   a mailbox/image you control, verify HTTPS health, sign-in/out and session
   persistence, guest import, topic/quiz/card CRUD, account isolation,
   verification/reset emails, an R2 image upload and reload, and the production
   cookie flags. Inspect API `Cache-Control` and Cloudflare cache status to
   confirm private API responses are not cached. Check that Pages delivers the
   CSP Report-Only header and review its browser-console reports. Do not enable
   CSP enforcement or global request limiting during this release.
9. **Monitor.** Review sanitized Render logs and service health for elevated
   errors, database connection pressure, timeouts, email failures or storage
   failures. Avoid recording raw credentials or user data when investigating.

## Rollback and recovery

- **Frontend regression:** In Cloudflare Pages → project → **Deployments**,
  select the prior successful production deployment and choose **Rollback**.
- **Backend regression:** In Render → API service → **Deploys**, roll back to
  the prior successful deploy. Confirm auto-deploy remains paused until the
  issue is understood.
- The cooldown migration is additive. Leave its table in place during an
  application rollback; the previous code can continue operating with it
  present. Do not run the migration's `down` operation for a normal code
  rollback.
- Use PostgreSQL point-in-time recovery only for actual data loss, not to undo
  an application deployment. A restore can discard writes after the selected
  recovery point. Restore to a separate database first and validate it before
  changing any service connection.

## Deferred items and operational limits

- Global per-IP limiting: proxy identification/origin reachability must be
  verified first; it is off by default and is process-local, not fleet-wide.
- CSP enforcement: requires separate browser compatibility review; current
  policy is Report-Only.
- Account-wide quotas and pagination: not implemented. Lists and counts grow
  with each account's content. Existing account content remains editable and
  deletable.
- Expired session/token cleanup and R2 orphan reconciliation are not automated.
  Cooldown rows are pruned opportunistically after 24 hours; guest-import
  receipts are retained for idempotency. Do not add deletion jobs without a
  separately reviewed retention policy.
- Registration account enumeration and possible login timing differences
  remain known product/security trade-offs; no dummy hashing or artificial
  delay was added.
