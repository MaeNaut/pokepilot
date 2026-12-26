# Analysis operations on Cloudflare

## Status and scope

2026-11-16: production cutover deployed from `6b2fc00` after a verified maintenance
window and 465-second drain. Resumed Worker version:
`3736fd91-0961-49f8-a12f-bef06dc41df5`. Public site and guest authentication
boundaries passed direct checks after propagation. The first CI smoke ran too
early and saw the old maintenance response; the follow-up release waits for
admission to resume before running the full verification.

The owner confirmed one successful production Luna low analysis after cutover.
Deployment automation itself did not make a paid OpenAI call or extract a session.
Redis credentials were retained during cutover and removed
after production/QA acceptance. The owner subsequently confirmed deletion of the
empty Upstash instance. See the retirement verification below.

The old aliased QA URL returned 404 after the Worker began exporting a Durable
Object. Cloudflare does not generate Version URLs for Workers implementing a
Durable Object. QA alias upload was removed from CI rather than treating that
404 as a production authentication failure. `wrangler.qa.jsonc` now describes
a separately deployed `qa-pokepilot` Worker, with the distinct `analysis-v1:qa`
object and existing QA D1. The `QA` workflow
now bootstraps/deploys it on `develop` pushes, without changing production.
The owner registered its Google credentials and authorized a new, independent
QA session secret on 2026-11-16. The value was generated from 48 random bytes and
piped directly into Cloudflare, without plaintext output or backup. The one-time
job did not replace any existing secret or change production. Login initiation
and guest safeguards passed. The owner confirmed QA login and a successful
analysis on 2026-11-16, not an automated paid call.
The ordinary QA workflow checks secret names
only and labels a missing-secret deployment as bootstrap only, not login-ready.
The first QA bootstrap deployed successfully, but its immediate smoke saw a
transient 404 before the new workers.dev route propagated. An independent retry
passed guest safeguards; the workflow now waits up to 60 seconds on that specific
404 before running the full boundary verification. Other errors still fail.

Account data, teams, preferences, analysis history, and
daily usage aggregates remain in D1. They are not migrated or rewritten here.
OpenAI and the public game-data providers remain external services.

## Operator-funded analysis

`OPENAI_API_KEY` is a server-only Worker secret. Use separate credentials
for QA and production. The Worker has one analysis path, always
subject to service protections. Missing credentials prevent dispatch.
Set `POKEPILOT_ANALYSIS_PAUSED=true` for emergency maintenance. See the
[deployment checklist](DEPLOYMENT_CHECKLIST.md) for the one-time data cleanup.

- Signed-in, same-origin Luna low only, no SDK retries, 8,000 maximum output.
  Cache hits and local followers share only within an account and do not
  reserve a second dispatch.
- One running analysis per account, 64 total. Both pools share request
  admission, concurrency, rolling minute limits, the emergency pause and
  the same Worker key. There is no monthly budget or rollover.
- Members: 10 seconds between dispatches, five per account per UTC day and
  a shared USD 3 daily budget per environment. Their quota response includes
  remaining calls, the daily count limit and the reset time, not spend.
- Optional owner: only a verified session matching `POKEPILOT_OWNER_ACCOUNT_ID`
  gets a separate USD 1 per UTC day, no daily count cap and a 3-second
  interval. The confirmation dialog shows this pool's dispatch count and
  estimated spend, including outstanding reservations. A new reservation
  must fit the remaining funds. Neither pool can borrow from the other.
- The dispatch fixes the pool and UTC day, even if settlement is delayed.
  Existing rows stay in the member pool. Changing the owner mid-day does
  not reset the owner pool. Production and QA together can reserve USD 6
  per day plus USD 1 for each environment with an owner. Evaluation scripts
  are separate.
- The PokePilot project's Luna limits were 5,000 RPM and 2,000,000 TPM at
  review. These are rolling 60-second app checks, not a promise of upstream
  capacity. Other API clients may consume organization capacity independently.
- Before dispatch, an atomic SQLite reservation uses UTF-8 bytes of the
  prepared prompt and schema plus framing allowance, maximum cache-write
  pricing and full output. This deliberately overestimates most inputs and
  may reject a burst before the provider would. The gate retains only an
  opaque account ID, random token, pool flag, timestamp, counts and integer micro-USD.
- On measured usage (including invalid responses), settle once at standard
  rates rounded up to micro-USD. Keep actual input plus maximum output for
  the rolling window. Unknown charges, missing usage and failed settlement
  keep the reservation; never assume a timeout is free. Cleanup waits for
  both UTC rollover and the minute window. Review model prices and limits
  before enabling: this ledger is not an OpenAI invoice or a provider cap.

### Local verification before rollout

The full local suite, Cloudflare build and both Worker dry runs passed.
Coverage includes account changes during a quota request, pre-dispatch refusal,
cache isolation, settlement failures and UTC rollover. A disposable SQLite
database verifies that retiring credentials twice preserves accounts, sessions,
teams, preferences and history. No live analysis or credential removal was part
of this check. Verify QA before production, then follow the separate approval
and cleanup steps in the [deployment checklist](DEPLOYMENT_CHECKLIST.md).

## Runtime

- `worker/entry.ts` exports the existing router and `PokePilotAnalysisGate`.
- Wrangler uses the supported imperative `migrations` entry for the new class
  rather than declarative `exports`. The class is still SQLite-backed; Miniflare tests use its current
  declarative configuration API. Version URLs are unavailable for the owning Worker.
- `POKEPILOT_ANALYSIS_GATE` binds a SQLite-backed Durable Object. Its fixed name
  is `analysis-v1:production` or `analysis-v1:qa`, selected only by Worker config.
  QA owns a separate class and storage namespace for independent rollouts.
  Never let a browser select a gate name or override the configured limits.
- The gate atomically enforces the existing sliding 60-second request window:
  20 accepted requests/account and 80/IP hash. Denied requests do not add entries.
- A second RPC acquires an expiring analysis permit: one/account and 64 globally
  per environment. The permit expires after 450 seconds and is explicitly released
  after success or failure. Luna low has a 140-second provider timeout.
- The Worker generates unique tokens before RPC; repeated admission/acquisition
  with the same token is idempotent. A token cannot be reassigned to another owner.
  Release is token-specific and repeatable. Lost acquisition responses may hold a
  permit until expiry; failures never start a paid provider call without permission.
- Only opaque identifiers, timestamps, random tokens, usage bounds and cost
  counters cross the gate. Credentials, teams, prompts, results and raw IPs do not.
- Expired rows are pruned on use and by idle cleanup alarms. Logical expiration
  applies immediately; physical live-row cleanup can lag by about 60 seconds,
  excluding platform outages. Cloudflare storage backups follow its platform policy.
- OpenAI execution stays in the regular Worker. The gate never holds an RPC open
  while waiting for a model. Cleanup failures log a generic warning without
  changing a paid result or its original provider-error classification.
- No public gate-management endpoint is added. Missing bindings, invalid scope,
  RPC or storage failures fail closed. There is no public memory fallback.

Identical requests from the same account may share an in-flight call or a
cached result for up to 24 hours in the same Worker instance. No result is
written to the gate. Different instances can miss the cache; daily reservations
and concurrency checks still apply. Local Vite test modes are separate.

The Upstash adapter, Lua scripts, Redis SDK and `dev:shared` credentials template
are removed. The initial migration preserved ignored local secrets; the later
retirement removed `.env.shared.local`, which contained only obsolete Redis
settings. Other local environment files were not changed. Historical
QA/evaluation records mentioning Redis describe those earlier runs, not the
current dependency. The retired `distributed` and `shouldShare` run-once options
are also removed; local sharing still follows the existing in-flight lifecycle.

## Verification

Local and initial CI verification on 2026-11-16 passed 1,529 tests across 174 files, lint,
TypeScript, the Cloudflare asset build, and production/QA Wrangler dry runs.
The dependency audit passed the existing high-severity gate; nine pre-existing
moderate development-tool advisories remain. No paid provider calls were made.

```bash
npx vitest run worker/analysisGate.test.ts server/durablePokePilotOperations.test.ts worker/analysisRouting.test.ts
npm run check:cloudflare
npm run audit:all
npx wrangler deploy --dry-run --config wrangler.qa.jsonc
```

Gate tests use Miniflare's real workerd and SQLite without external data, an
OpenAI key, or paid provider calls. They cover simultaneous admission and
capacity, multiple Worker callers sharing one gate, idempotency, owner mismatch,
expiry, idle cleanup, environment isolation and object eviction/recreation.
Adapter/router tests cover local followers, pre-call failures, provider failures,
cleanup failures, missing bindings and invalid scopes. They do not establish
production deployment permissions, live RPC latency, or authenticated model QA.

## First release and retirement

1. Keep the old Upstash database active and retain the previous release commit.
   No Redis contents need copying: only short-lived control state is active.
2. Verify all local/CI checks. The deployment token must support Worker uploads,
   the SQLite Durable Object class migration, existing routes, and D1 migrations.
   Do not weaken the migration gate or print tokens to diagnose permission errors.
3. A `versions upload` is not a substitute for deploying the class migration,
   and Version URLs are unavailable on the class-owning Worker. Deploy production
   with `wrangler.jsonc`; QA must be a separate Worker with its own secrets/D1.
4. The first cutover used a verified `POKEPILOT_ANALYSIS_PAUSED=true` deployment
   and a 465-second drain before restoring the default `false`. Authentication,
   team storage and public tools remained available. Old Redis and new Durable
   Object budgets are independent, so the old 450-second leases were drained.
   The one-time cutover script and CI pause/wait steps are now retired: ordinary
   deployments must never automatically repeat that maintenance window.
   The server-only pause flag remains available for explicit operator maintenance.
   When inspecting releases, use `/deployments` and the active version's resources,
   not `/settings`, which may describe a later undeployed QA upload. The temporary
   settings-based check caused an unnecessary second drain during this release;
   it and the replacement detector were removed after completing the migration.
5. Deploy `wrangler.jsonc`, including `v1-analysis-gate` and production scope;
   then restore admission. Verify authentication boundaries, one authenticated
   analysis, permit release/failure recovery and history restoration. Use the
   QA scope for saturation probes, never consume the production global budget.
6. Check Cloudflare errors and actual gate invocation/storage metrics. There is
   no new public debug endpoint and no keepalive job. Paid Workers includes
   Durable Objects allowances, but requests, duration, storage and alarms are
   metered; do not claim the migration is unconditionally free.
7. After acceptance, remove `UPSTASH_REDIS_REST_URL`,
   `UPSTASH_REDIS_REST_TOKEN`, and obsolete Redis/shared-store variables from
   Cloudflare. Retire the old database only after deciding rollback will be a
   tested forward fix. An old Worker version may still require those secrets;
   deleting the database makes an old-code rollback unsafe. Cloudflare may also
   reject rollbacks that cross a class-lifecycle change: prepare a forward fix
   retaining the class export/binding, not an assumed one-click rollback.

## Retirement verification (2026-11-16)

- The owner confirmed production analysis and, on the independent QA Worker,
  Google login and a successful analysis.
- Read-only Redis metadata checks returned `DBSIZE = 0` and a complete empty
  key scan. No Redis values were read, copied or exported; no data backup is
  needed for an empty store.
- A one-time job inspected every active production/QA deployment's Durable
  Object binding and scope before any credential deletion. It removed only
  `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from `pokepilot`.
  QA had no retired Redis secrets; both Workers have no obsolete Redis/shared
  variables. Every unrelated secret name was checked and retained.
- After cleanup, both sites passed Google login initiation and guest
  authentication/header safeguards. No paid model call was made by automation.
- The ignored `.env.shared.local` file and obsolete tracked ignore exception
  for `.env.shared.example` were removed. Session, Google and OpenAI secrets
  were not rotated, deleted or printed.
- The owner confirmed deleting Upstash database `pokepilot-dev` through Upstash
  Console on 2026-11-16. This is owner-confirmed, not an agent-observed management
  API result: the browser host was unavailable and no management connector was
  connected. No Upstash account, Cloudflare D1 database or user storage was
  deleted. Do not add a Redis keepalive job or reintroduce retired credentials.

Redis-dependent releases are no longer safe rollback targets. Future fixes must
retain the Cloudflare gate class/bindings; do not restore the old Redis adapter
or credentials as an automatic fallback.

## References

- [Durable Object RPC](https://developers.cloudflare.com/durable-objects/best-practices/create-durable-object-stubs-and-send-requests/)
- [SQLite storage and transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Rate Limiting API locality and accuracy](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [Version upload and class lifecycle restrictions](https://developers.cloudflare.com/workers/versions-and-deployments/deployment-management/)
- [Version URL limitations](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
