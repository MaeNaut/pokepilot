# Sign in with ChatGPT: integration boundary

**Preparation only.** No OpenAI client registration, login button, callback, token
storage, or live plan transport is enabled. The app does not supply a connection
to `CopilotPanel`. A query string, a saved preference or a history entry cannot
turn this on. Do not deploy this branch as a working sign-in integration.

## What is ready

- The existing [Google session](account-auth.md), account ownership, v121 prompt,
  and site-funded Luna low path are unchanged. This is still the default for every
  account. Only that path reads PokePilot's quota and calls the hosted analysis
  endpoint, with its existing member and owner limits.
- An integration can supply an in-memory `ChatGPTConnection` to `CopilotPanel`
  for the signed-in PokePilot account. **Identity is not plan permission.** Only
  a ready grant with a usable model/effort pair enables the alternative. The app
  does not infer the model catalog from OpenAI API access or subscription names.
  The model IDs in tests are fictitious.
- The user selects the source, model and reasoning effort and confirms a single
  analysis. A change of account, selection or grant invalidates confirmation.
  A lost grant, limit or invalid result never triggers an operator-funded retry.
  Switching to free analysis requires a new confirmation and the normal quota check.
- The adapter takes a prepared PokePilot request plus the selected pair and returns
  a reviewed product result or a bounded failure. It must own cancellation and any
  provider-specific handling. Use a fresh signal for each grant; abort the previous
  signal before replacement, logout, workspace changes, revocation or expiry.
  Never put a credential, provider error or unreviewed payload in the result.
- Automatic history matching includes source, model and effort. Viewing an old
  result does not change the next call. Existing history sync still saves product
  results, team context and permitted metadata. A plan result can include elapsed
  time and tokens, not a site cost, credit balance or estimated subscription
  percentage. Usage management opens [ChatGPT](https://chatgpt.com/settings/usage).

## Before introducing credentials

1. Confirm both the identity scope and **ChatGPT plan** eligibility, including an
   approved execution path for this browser app. Under [SIWC terms, sections 1
   and 3.1](https://openai.com/policies/sign-in-with-chatgpt-terms/), do not use
   a shared Cloudflare Worker as a proxy for end users' plan requests, or persist
   their authentication tokens remotely. Keep credentials out of D1, browser
   storage, app history, logs, metrics and exports. Do not reuse a CLI client,
   session cookie or private endpoint. If no supported user-controlled transport
   is available, leave the plan feature disabled.
2. [Register clients](https://developers.openai.com/siwc/request-client-id)
   separately. Proposed callback URLs below are **not routes yet**. Confirm exact
   URLs, the flow and approved scopes before adding them. Do not mix QA and
   production clients or reuse Google secrets.
   - QA: `https://qa-pokepilot.pokepilot-ai.workers.dev/api/auth/openai/callback`
   - Production: `https://pokepilot.app/api/auth/openai/callback`
3. For the [website flow](https://developers.openai.com/siwc/website), bind a
   short-lived single-use state, nonce and PKCE verifier to the initiating session
   and fixed return destination. Validate signature, issuer, audience, expiry and
   nonce using the approved issuer metadata. Rotate the PokePilot session on link.
   Require explicit linking from a recently authenticated PokePilot account;
   never merge identities by email, change the owner ID or transfer data based on
   an external claim. Enforce a unique issuer/client/subject mapping, reject
   conflicting links and keep Google sign-in available.
4. Design disconnect, account deletion and [signed security notifications](https://developers.openai.com/siwc/account-security-notification)
   before storing any identity mapping. Verify events, handle replays, revoke
   only matching grants/sessions and clear pending work. Preserve the ability to
   sign in via Google, and make retention/deletion of prior results explicit.

## Release gates after approval

- Implement the approved runtime with the same v121 input, candidate constraints,
  evidence, validation and safety checks as the existing product. The current
  client shape check is **not** a replacement for full analysis review. Verify
  browser compatibility, request cancellation/timeouts and permitted model IDs.
  Never expose the site key, forward arbitrary prompts or run background inference.
- Follow the [UI guidelines](https://developers.openai.com/siwc/ui-ux-guidelines)
  for sign-in branding, settings, link/disconnect, first-use welcome, and usage
  management. Do not present sign-in alone as allowing plan usage. Confirm which
  usage and error fields are available before displaying any balances or resets.
- Review the privacy notice in both languages against the actual data flow.
  Draft only: "When you choose ChatGPT, your team and battle context are sent to
  OpenAI for this analysis. Your ChatGPT allowance or enabled credits may be
  used. The result is saved in your PokePilot history. You can choose free
  analysis instead." Explain account identifiers, retention and disconnect
  separately when finalized.
- Use eligible organization testers in QA first. Exercise denial, replay,
  conflicting links, revocation, expiry, account switches, exhausted allowances,
  malformed responses and deletion. Verify history sync across mixed app
  versions before enabling it. Confirm a plan run changes neither the site usage
  counters nor its API spend. Rollback must disable new grants and plan dispatch,
  without automatically retrying on the site key. Publish only after review.

## Offline verification

Run `npm run test:run -- src/utils/copilotPlanAnalysis.test.ts src/components/CopilotPlanFlow.test.tsx src/components/CopilotValidationFlow.test.tsx src/utils/copilotHistory.test.ts worker/analysisRouting.test.ts`.
The mock grant is defined in the tests only. No API credentials or live calls
are needed. Also run `npm run lint`, `npm run test:run` and
`npm run build:cloudflare` (local build only).

Branch verification (2026-12-27): lint and local build passed, as did 1,611
tests in 177 files. Eight existing Korean/English results across four analysis
scopes were replayed through both paths, including history reload and candidate
actions. These are offline contract checks, not evidence of partner approval,
model availability, end-to-end OAuth or actual ChatGPT usage accounting.
