# Deployment Checklist

This is the current Cloudflare Workers release checklist for PokePilot. It does
not replace Cloudflare, Google, OpenAI, tax, advertising, or legal
provider requirements.

## 1. Automated gate

Pull requests and direct pushes to `main` verify only. For eligible Champions
updates, the promotion workflow performs steps 1-3 automatically. For ordinary
changes or recovery after a failed dispatch, perform them manually:
1. Check the successful QA run, including **Verify deployed Champions data**.
2. Fast-forward main to that exact develop SHA. Do not squash or create a merge
   commit: a new SHA needs its own develop QA run.
3. As repository owner, open Actions > CI > Run workflow on main, enter the
   full 40-character SHA in `approved_sha`, and run. This requests review only.
4. Open the Production issue's Actions link, inspect the diff and QA, then
   Review deployments > Production > Approve and deploy (or Reject).
   Only the owner can approve. CI rechecks the review history, environment,
   latest QA and both tips before migrations. A stale request cannot deploy.
   Do not bypass this with a direct Wrangler deployment.

CI repeats lint, tests, build, dry run, and audit. Deployment then runs the unpaid
production authentication smoke test, schema check, five pages, four catalogs
and both formats' usage checks. A separate job reports to the release issue
and closes it only on success. A failed check does not automatically roll
back a completed deployment. The initial analysis-gate
cutover used a verified 465-second maintenance drain. Those one-time steps and
their detector are retired; ordinary deployments never automatically pause analysis.
See `docs/ANALYSIS_OPERATIONS.md` for the migration record.

Pushing `develop` runs `.github/workflows/qa.yml` and deploys only the separate
`qa-pokepilot` Worker, after verification and QA D1 migrations. Missing QA OAuth,
analysis or session secrets fail the job. No paid AI calls are made.
See [Champions updates](CHAMPIONS_UPDATES.md) for scheduled refreshes.
Version URL aliases are not
supported on the production Durable Object-owning Worker.

### Deployment credentials

Each deployment uses a fresh runner and a commit-pinned set of actions. Only the
public `dist/` output from the same run is transferred by artifact ID. Pull
requests only verify. Production artifacts are retained for 30 days. If a
request expires or is rejected, verify the latest QA and request a new run,
not a rerun of an old deployment. Manual QA runs must target `develop`.

Configure GitHub Settings > Environments before relying on deployment isolation:

- `Production`: selected deployment branch `main` only, no tags. Require
  MaeNaut as the sole reviewer, allow self-review for owner requests and
  disallow administrator bypass. Keep this rule enabled before promotion.
- `Preview`: selected deployment branch `develop` only, no tags.

Create two distinct tokens. Store each as an **environment secret** only:

| Environment | Secret | Worker (Editor) |
| --- | --- | --- |
| Production | `CLOUDFLARE_PRODUCTION_DEPLOY_TOKEN` | `pokepilot` |
| Preview | `CLOUDFLARE_QA_DEPLOY_TOKEN` | `qa-pokepilot` |

Use [individual Worker scopes](https://developers.cloudflare.com/workers/authorization/workers/),
not account-wide Workers Scripts Edit. Production manages a custom domain; scope
route writes to `pokepilot.app` only. QA does not manage routes. Both jobs run
direct D1 migrations and need D1 write access. Worker-only scope does **not**
limit account-wide D1 grants. Never reuse a local OAuth session token.
The repository secret `CLOUDFLARE_ACCOUNT_ID` can stay shared while both
Workers are in the same account.

Before pushing the new workflows, set branch restrictions and new environment
credentials. These jobs do not fall back to the old repository secret
`CLOUDFLARE_API_TOKEN`. Verify QA and production on the new commits, then
remove that repository secret and revoke the old token. Until removal, other
workflows can still reference the shared token. Set expiry dates with a
renewal owner and check rotation before expiry. Do not use the developer's home
IP as an allowlist for GitHub-hosted runners.

Protect both branches against deletion and force pushes. Require the verification
check on pull requests; avoid self-approval requirements on a solo repository.
Review connected GitHub Apps, collaborators, deploy keys, private reporting,
secret protection, and Dependabot alerts. Keep MFA and offline recovery codes for
the GitHub and Cloudflare owners.

Production application secrets (Google and session signing) remain on the
Worker and must not be copied into GitHub. Checked-in
D1 migrations are applied before Worker deployment. Runs are serialized by ref without interrupting an active
deployment; superseded commits skip deployment. Keep Workers Builds disconnected
to avoid a second independent deployment pipeline. Re-run a failed Actions run
after correcting missing secrets; only the current main commit will deploy.

Run from the repository root:

```bash
npm ci
npm run check:cloudflare
npm run audit:all
```

`check:cloudflare` runs lint, the complete Vitest suite, the Cloudflare asset
build, and a Worker dry run. Do not deploy when any command or CI job fails.

## 2. Cloudflare configuration

- Confirm `wrangler.jsonc` names the `pokepilot` Worker, the `ASSETS` binding,
  the D1 `DB` binding, the `POKEPILOT_ANALYSIS_GATE` Durable Object binding,
  and the `pokepilot.app` route.
- Production CI uploads the Worker using a transient copy without `routes`,
  then applies triggers from the full `wrangler.jsonc`. After a dashboard
  secret edit this avoids account-wide domain discovery during upload.
  Keep both steps. If trigger deployment fails, the new code may already
  be live; check the domain and cron before retrying.
- Confirm all checked-in D1 migrations have been applied in order, including
  `service_usage_metrics`.
  Apply pending migrations before deploying Worker code that reads the new tables.
- Keep `POKEPILOT_AUTH_REQUIRED=true` and
  `POKEPILOT_ANALYSIS_GATE_SCOPE=production` for production (`qa` in the QA config).
  The Worker rejects analysis if the gate binding or scope is missing.
- Confirm `GOOGLE_OAUTH_REDIRECT_URI` in `wrangler.jsonc` is the production
  callback, not the QA version URL callback.
- Preserve the Durable Object class migration tag and named gate identities.
  For the first Redis-to-Cloudflare cutover, drain old analyses and follow
  [analysis operations](ANALYSIS_OPERATIONS.md) before retiring Upstash.

### One-time retirement after rollout

Do not remove data before deploying. Keep the original numbered schema migrations
immutable. The destructive cleanup is outside that directory and is never run by
CI. Perform it separately for QA and then production, only after explicit approval:

1. Check the deployed Worker secret names, guest boundary, quota endpoint, retired
   endpoint (404), and one approved signed-in analysis. Verify the rollout has
   propagated and no active version needs the obsolete table.
2. Confirm the target database. Apply `scripts/post-deploy/retire-credentials.sql`
   only to that environment (also after provisioning a fresh database). It is
   idempotent and does not touch accounts, sessions, team storage or history.
3. Verify absence in the schema without reading credential data. Use a compatible
   forward fix after cleanup. Do not restore an old client or server that depends
   on the removed table. Platform recovery snapshots have separate retention.

## 3. Server-only secrets

Set these in Cloudflare Worker secrets, never with a `VITE_` prefix or in Git:

| Secret | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Required for hosted analysis. Use a different restricted Responses Write credential per Worker. Never copy production credentials to QA. |
| `POKEPILOT_OWNER_ACCOUNT_ID` | Optional. Exact PokePilot account ID for the separate USD 1 daily owner pool in this environment. |
| `POKEPILOT_CLIENT_SECRET` | Anonymous client and abuse-control signing |
| `POKEPILOT_SESSION_SECRET` | Session HMACs and account usage identifiers. Rotating it invalidates sessions and changes rate-limit identities. |
| `GOOGLE_OAUTH_CLIENT_ID` | Google sign-in client |
| `GOOGLE_OAUTH_CLIENT_SECRET` | Google sign-in authorization-code exchange |

Keep the OpenAI project budget and alerting policy configured independently of
this repository.

Check Workers Logs, invocation logs, traces, Logpush, tail consumers, and
external log destinations on the deployed version. Do not infer their effective
state from an omitted Wrangler setting. Never collect authorization headers,
OAuth callback query strings, request bodies, raw provider errors, or key values.
Use the existing daily aggregates and account audit events for routine monitoring.
Check deployments and access changes after rotating credentials.

### Optional owner access

1. Sign in as the intended owner on the target site. Open
   `/api/pokepilot/account` on that same origin and copy only `user.id`,
   without quotes. Never share the response or use an email address.
2. In Workers & Pages, select `pokepilot` for production. Under Settings >
   Variables and Secrets, add `POKEPILOT_OWNER_ACCOUNT_ID` as a Secret
   and deploy the setting. No key rotation or D1 change is needed. Leave
   QA unset unless testing with its own account ID on `qa-pokepilot`.
3. Once both code and setting are deployed, open analysis confirmation
   without submitting. Verify the owner sees dispatches and estimated spend
   against USD 1, while a second account sees only its five-call allowance.
   Remove the secret to restore ordinary limits for future requests.

## 4. Google OAuth verification

- Confirm the production Google OAuth client permits
  `https://pokepilot.app/api/auth/google/callback` exactly.
- Test consent, cancellation, success, browser restart, logout, and account
  deletion.
- Confirm the session cookie is Secure, HttpOnly, and SameSite=Lax on HTTPS.
- Test a second browser or device: saved teams, analysis history, language,
  theme, default battle format, and tutorial completion should load after sign-in.
- Confirm an account switch does not expose the prior account's local team,
  history, or preferences.
- With an approved QA account, check the free daily allowance and Luna low,
  then confirm the updated count. Verify account isolation and rejection of
  unsupported models and efforts. Obtain approval before any paid provider call.

## 5. Production smoke test

- Verify production host normalization with
  `node scripts/verify-public-site.mjs https://pokepilot.app --check-canonical-hosts`.
  HTTP apex and HTTP/HTTPS www must permanently redirect to HTTPS apex while
  preserving paths and query strings. This opt-in check requires the zone's
  HTTPS/www settings and must not be run against local or QA hosts. Enable
  Cloudflare SSL/TLS > Edge Certificates > Always Use HTTPS for apex HTTP;
  retain the existing www redirect. Do not change encryption mode, DNS or HSTS
  merely to clear a Search Console notification. On October 15 the owner enabled
  Always Use HTTPS after an initial HTTP 200 finding; all 49 production routing
  and hostname checks then passed.
- Load Team Builder and Calculator without console errors on desktop and mobile.
- Select a Pokemon, apply a sample where usage data exists, edit moves/EVs, and
  validate Showdown import and export.
- Confirm M-D legal forms appear where intended and in-battle-only forms remain
  post-selection controls.
- Verify saved-team save, rename, duplicate, bench transfer, reload, and image export.
- Confirm guest gating, remaining attempts after login, exhaustion, expired
  sessions and the provider-unavailable message. Check history and aggregates.
- Confirm the analysis confirmation explains automatic team saving. New/edited
  inputs and recommendation candidates are prepared before showing the estimate.
  The browser estimates time locally and reads the account's daily allowance
  without calling OpenAI or saving the team. Only final confirmation saves
  the team; saving must finish before the paid AI request begins. Submit
  the same prepared snapshot used for the estimate, not a different recomputation.
  Save failures, pending remote updates, and workspace/account changes must block
  the request. An unchanged saved team must not cause a duplicate write.
- Check all four public scopes, Luna low, Singles/Doubles, and minimum/full
  rosters. Missing timing data must show an unavailable estimate rather than
  a fabricated duration, while allowing explicit confirmation. Cancelling before
  confirmation must not save a team or send a paid request. Check the popover
  on mobile and desktop, including the exhausted and unavailable quota states.
- Reload analysis history in a second tab: the submitted saved-team ID, result,
  timing/tokens/cost, and original battle-data season/date must remain intact.
  Do not infer a saved-team destination from a matching draft roster.
- Check battle-data rollover: preparation must stop if its source changes before
  submission. Historical results keep their original source; legacy entries with
  no provenance show "not recorded" rather than today's source.
- QA and production use separate D1 databases, gate namespaces and secrets.
- Test first sign-in with an owner-provided Google account not previously used
  on the QA site. Do not simulate an OAuth success by inserting production users,
  minting sessions or weakening authentication. Record missing real-account/device
  coverage separately from automated mock-provider tests. Never expose a key in
  screenshots or logs, or reuse the production-funded site key for evaluation.
- Verify the privacy notice, help pages, `ads.txt`, `robots.txt`, and sitemap at
  the production domain.
- Verify all four localized entries: `/ko/team-builder.html`,
  `/en/team-builder.html`, `/ko/damage-calculator.html` and
  `/en/damage-calculator.html`. The URL selects the tool, even if the saved
  mode differs. A saved language selects the translated URL without a new
  history entry; visitors without a preference keep the linked language.
  Verify the same rule for public guides using the locally saved language.
  A visit must not rewrite existing preferences.
  Switch tools, change language, and navigate Back with an edited team.
  The home page retains its first-visit tutorial and remembered preferences.
- Run `node scripts/verify-public-site.mjs http://127.0.0.1:8793` against a
  local Worker (substitute its port), then repeat with the QA URL. It checks
  sitemap membership, titles, descriptions, canonical URLs, language return
  links, article anchors and permanent aliases. Canonicals use the production
  origin on every host. Tool metadata comes from `src/appMode/toolPages.ts`;
  keep the localized HTML fallback, public help links and sitemap in sync.
- After production release, inspect the four URLs in the PokePilot Search
  Console property and check the last read of `/sitemap.xml`. Compare equal
  periods before and after indexing, separating branded terms (PokePilot,
  Poke Pilot) from team builder, damage calculator and team recommendation
  queries in both languages. Record impressions and clicks per page and
  query group. A successful routing check does not establish indexing.
- Verify both public M-D example pages in both languages, their downloads and guest
  links. Recheck published calculations after mechanics changes. Follow the
  [AdSense readiness checklist](./ADSENSE_READINESS.md) before requesting review;
  a successful deployment is not advertising approval.
- Review Cloudflare Worker/Durable Object errors and OpenAI dashboards without exposing
  team contents, identifiers, or secrets in logs.

## 6. Rollback and follow-up

- Record the deployed Worker version ID from Wrangler output.
- Roll back the Worker version in Cloudflare if an application regression is
  confirmed; preserve the D1 schema unless a migration-specific recovery plan exists.
- Keep the published privacy notice aligned with account storage, browser storage,
  Google sign-in, OpenAI processing, Cloudflare request/capacity controls, and any advertising change.
- Repeat representative real-device Safari and Android Chrome checks after major
  layout, authentication, or browser-storage changes.

## 2026-10-01 pre-release checkpoint

- Lint and the complete suite passed: 153 files, 1,166 tests. Cloudflare build,
  Worker dry run, dependency audit, and whitespace checks passed. The existing
  Vite large-chunk warning remains.
- QA usage-adapter audit passed for 524 ranked sets and 10 detail samples, with no
  catalog issues (M6, source date 2026-10-01). The unsigned deployment smoke test
  passed without a paid AI call.
- Chrome QA created `QA Auto Save 2026-10-01` and ran one sample analysis after
  automatic saving. A second tab restored the same saved team and history,
  including 7.6 seconds, 10,466 tokens, estimated $0.0014, and its original source.
  This is a workflow check, not a new model-accuracy benchmark or load test.
- Per-endpoint cold/warm CPU measurement is **not completed**. The current aliased
  Worker version URL cannot emit Workers Logs; turning on QA observability did
  not produce events. HTTP probe durations must not be reported as CPU time.
  Separate deployed staging infrastructure is needed for invocation-log-based
  measurement without changing production. See [Version URL limitations](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/).
- The earlier aggregate QA CPU P90/P99 of 21/86 ms remains a risk signal, not a
  measurement of this final version or any specific endpoint. Workers Free has
  a 10 ms CPU allowance; intermittent bursting is not a release guarantee. Review
  the CPU plan before public launch. See [Worker limits](https://developers.cloudflare.com/workers/platform/limits/).
- If Workers Paid is confirmed active, detailed endpoint CPU profiling can be
  deferred until after release; retain routine error and usage monitoring. Paid
  has a default 30-second HTTP CPU limit and a $5 monthly minimum, not unlimited
  fixed-price usage. See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).
- Temporary logging was disabled again in the final QA upload. Production stayed
  on version `6a19cef4-f569-4601-907c-77901f30cd29`; no production deployment,
  commit, or push was performed for this checkpoint.

## 2026-10-01 release plan confirmation

- Workers Paid was verified as the account's current plan in the Cloudflare
  dashboard after the owner completed the upgrade. Detailed endpoint CPU
  profiling is deferred; it is no longer a pre-release gate. Normal CI,
  production smoke tests, and post-release error/usage monitoring still apply.
- This is the account-level Workers plan, not the domain's Pro plan. Application
  secrets and the production D1 binding remain unchanged by the upgrade.

## 2026-10-05 analysis-quality release

- At the owner's request, deployed the verified current `develop` working tree
  directly with `wrangler deploy --keep-vars`. This was not a GitHub Actions/main
  release: HEAD was `046c47483eb334a2fd75776c61fbe0f5b1d0c94f` plus the local
  analysis-quality, validation and recommendation-data changes. No commit, push
  or merge was performed. Commit these changes before relying on main CI to
  preserve this release; deploying the older main tree would replace them.
- Production Worker version: `403a4730-22bf-4518-98c0-81e49f4c0f92`.
  Previous production version for rollback:
  `f849e626-607f-45ae-99d7-3a89d8573049`.
- Included prompt v103/recommendation v15, compact input, selected recommendation
  usage alternatives, candidate Mega states and the prior validation/sample fixes.
  Known explanation limitations remain documented in
  [the Mega-state review](AI_RECOMMENDATION_MEGA_REVIEW_2026_10_05.md); this release
  does not claim that structural validation proves factual accuracy.
- `npm run check:cloudflare` passed: lint, 1,283 tests in 158 files, Cloudflare
  build and Worker dry run. Dependency audit reported zero vulnerabilities.
  The existing Vite large-chunk warning remains.
- Deployment preserved remote variables and secrets. No database migrations,
  credential rotations, DNS changes or account-data edits were performed.
- Production checks passed: current index references and SHA-256 matches for
  `/assets/index-C60_SzlT.js` and `/assets/index-C17-Qs0b.css`; Korean/English help
  and public example pages; privacy page; guest analysis rejection, no-store and
  security headers, and no unexpected session cookie.
- Both usage endpoints returned 262 sets, season M6, source date 2026-10-02,
  without the stale-fallback flag. Garchomp Singles and Rillaboom Doubles detail
  endpoints returned moves and item alternatives normally.
- No signed-in browser workflow or paid production AI call was run during this
  deployment smoke test. The 24 evaluation-key calls belong to the preceding
  quality evaluation, not to these production checks.
- Local release logs: `.tmp/release-2026-10-05-{check,audit,deploy,boundary,smoke}.log`.
