# PV-ISMS-022 — Verification runbook and Lovable implementation brief
Internal | v0.1 | 2026-12-16 | Draft | Sources PV-ISMS-020/021, D04/D05
Do not deploy or alter production. First confirm main-to-deployment mapping and obtain approval for a separate staging environment. Use synthetic records only. Implement T01–T04 first in a separate engineering branch after approval; do not blindly enable JWT verification for signed webhooks or public endpoints. Use server-side verified identity, explicit role/object checks, least privilege and deny-by-default. Do not rely on UI guards or CORS. Return minimal response fields. Review all privileged clients. Keep existing intended public travel catalogue functional.
## Test matrix
Create two independent synthetic tenants/users A and B, an admin, anonymous caller and expired token. For every sensitive operation test permitted owner access and denied unrelated user, anonymous, invalid token, revoked membership and role escalation. Verify denied writes leave records unchanged. For public catalogue verify only approved public fields. For storage test list/download/upload/update/delete and signed URL expiry; verify private buckets. For AI use mocked upstream and synthetic document marker, inspect allowlisted payload and logs; verify quota failure blocks expensive requests. For webhooks test invalid signature, replay and idempotency. No real documents or tokens in reports.
## Read-only inventory SQL (review before use; no execution performed)
```sql
select schemaname, tablename, rowsecurity from pg_tables where schemaname in ('public','storage') order by 1,2;
select schemaname, tablename, policyname, roles, cmd from pg_policies where schemaname in ('public','storage') order by 1,2,3;
select table_schema, table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated') order by 2,3,4;
select id, public from storage.buckets order by id;
```
Inventory is not proof of correct policies. Review policy predicates, views, RPC grants, security definer functions and realtime separately. Use local pgTAP or equivalent integration tests; do not run against production.
Release gate proposed: no unresolved P0, all relevant negative and positive tests pass, independent founder review, rollback plan, approved deployment. Record commit, environment, test date, expected/actual, reviewer and redacted artifact. No approval or execution yet.
References checked 2026-12-16: https://supabase.com/docs/guides/security/production-checklist ; https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/storage/security/access-control ; https://owasp.org/projects/ASVS (5.0.0). ASVS is supplementary, not ISO certification.
