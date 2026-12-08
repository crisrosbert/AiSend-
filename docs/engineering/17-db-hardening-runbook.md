# 17 - Database hardening runbook (not applied)

Nothing here has been run against a database. Do it on a staging copy first. Order matters: step 1 must ship and be live before step 2.

## 1. Stop reading secrets with the user's session (code, first)
About 15 routes read `whatsapp_config.access_token` / `verify_token` / `two_step_pin` through the logged-in user's client (webhook, send, broadcast, templates/*, media, react, profile, username, embedded-signup, lead-sources, ai-agent notifications, appointment-reminders). Change each to the service-role client, with an explicit `.eq('user_id', user.id)` after authenticating the user. Find them with:
`grep -rln "access_token\|verify_token\|two_step_pin" src --include=*.ts --include=*.tsx`
Check on staging that sending, broadcast, template sync and the webhook still work.

## 2. Then revoke the columns (SQL, staging first)
```sql
-- Pre-flight: nobody should depend on reading these as `authenticated`.
REVOKE SELECT (access_token, verify_token, two_step_pin) ON whatsapp_config FROM authenticated, anon;
-- Rollback:
-- GRANT SELECT (access_token, verify_token, two_step_pin) ON whatsapp_config TO authenticated;
```
If a table-level `GRANT SELECT` exists, a column REVOKE has no effect: revoke the table grant and re-grant the safe columns instead.

## 3. Credit / plan writes
Users must not be able to change their own balance or plan. Check what the browser can write:
```sql
SELECT grantee, privilege_type FROM information_schema.column_privileges
WHERE table_name IN ('profiles','organizations','credit_ledger') AND grantee IN ('authenticated','anon');
```
Move credit and plan updates to server routes using the service-role client, then REVOKE UPDATE on those columns from `authenticated`. Also confirm RLS on `profiles` stops a user changing `org_id` or `plan`.

## 4. SECURITY DEFINER functions (counters)
For each function that is SECURITY DEFINER, set `SET search_path = public`, and `REVOKE EXECUTE ... FROM PUBLIC, anon` unless it must be callable from the browser. List them:
```sql
SELECT p.proname, p.prosecdef, pg_get_functiondef(p.oid) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef;
```
Make each function take the owner from `auth.uid()` instead of a parameter.

## 5. Verify
On staging, as a normal logged-in user from the browser console, try to select the token columns, update your own credit/plan and call a counter function with another user's id. All three must fail.
