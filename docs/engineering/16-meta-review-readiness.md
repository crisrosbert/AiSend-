# 16 - Meta Tech Provider review: readiness (8 Dec 2026)

## Fixed in code (this change set)
| Item | Change |
|---|---|
| Patched framework | Next.js 16.2.6 -> 16.5.1 (and eslint-config-next). The 3 critical Next.js advisories are gone from `npm audit`. |
| SSRF | `safeFetch` now guards the automation webhook step, the journey webhook, the knowledge-base URL source and the Shopify sync. POST requests are https-only and never follow redirects. |
| Widget cross-tenant write | `api/widget/message` only uses a widget config that belongs to the tenant named in the request; mismatches are treated as "not configured". Test added (fails without the fix). |
| Graph API version | Fallback raised from v24.0 to v26.0 (current release, announced 29 Jul 2026). `NEXT_PUBLIC_META_GRAPH_VERSION` still overrides it. |
| Token in the browser | New `GET /api/whatsapp/connection` returns only yes/no. Status pill, both inbox pages and the settings form no longer read `access_token`, `verify_token` or `two_step_pin` into the browser. |
| Billing wording | Terms and Privacy no longer promise wallet credits unless wallet mode is on. Default mode (`meta_direct`) says Meta bills the customer directly. |

## Still needs you (cannot be done from code)
1. **Business Verification** in Meta Business Manager (Security Center). Check status; start it if not complete.
2. **Screen-recording videos for App Review** (one per permission, no test login is submitted): for `whatsapp_business_management` record the Embedded Signup flow (login, choose/create WABA, phone number, webhook subscription); for `whatsapp_business_messaging` record sending a template from the app and the reply arriving in the inbox. Record with your own admin/developer account in development mode. Never put a personal password or any credential into the review form or the video.
3. Vercel env: confirm `NEXT_PUBLIC_META_GRAPH_VERSION` (if set, it overrides the new v26.0 fallback; set it to `v26.0` or delete it) and that `BILLING_MODEL`/`NEXT_PUBLIC_BILLING_MODEL` are NOT set to `wallet`.
4. Verify current Tech Provider / App Review requirements on Meta's official pages before submitting. They change; this repo cannot verify them.

## Not done on purpose (needs live DB access)
- Database-level hardening of `whatsapp_config`: a plain `REVOKE SELECT (access_token, verify_token, two_step_pin)` would break the ~15 server routes that still read the token with the user's own session. Reviewed SQL and the safe order of steps are in `docs/engineering/17-db-hardening-runbook.md`; run it on a staging database first.
- Other critical items from doc 06 that need the live database (credit/plan writes, `profiles.org_id`, SECURITY DEFINER counter functions) are in the same runbook. Nothing there has been applied.

## Scheduled jobs (important for broadcasts)
`vercel.json` runs `/api/cron/broadcast-sweep` once a day (04:00 UTC). That sweep also fires due **scheduled** broadcasts and resumes stalled campaigns, so on the daily schedule a scheduled broadcast can start up to a day late. Vercel's Hobby plan only allows daily crons, so do one of these:
- Pro plan: change the schedule in `vercel.json` to `*/10 * * * *`.
- Any plan: use a free external pinger (for example cron-job.org) to call `GET https://app.performancemktg.net/api/cron/broadcast-sweep` every 10-15 minutes with header `Authorization: Bearer <CRON_SECRET>`.
`/api/cron/fire-scheduled-broadcasts` is deprecated; do not schedule it.

## Remaining dev-tooling advisories
`npm audit` still lists 2 critical (`cross-spawn`, `proxy-addr`) reached only through the `shadcn` CLI package; nothing in `src/` imports it, so they are not on the request path. Moving `shadcn` to devDependencies or updating it is a follow-up.

## Test and build evidence
- `tsc --noEmit`: clean.
- `vitest`: 1600 passed, 0 failed (100 files). The 27 earlier failures were stale tests, a missing widget feature and one real SSRF-test gap; see the change notes. CI now runs Typecheck and Test as blocking steps (lint is still report-only).
- Test files are still excluded from the Next/tsc type check in `tsconfig.json`; `manager.test.ts` now matches the real `manager.ts`, so the exclusion can be removed in a follow-up.
