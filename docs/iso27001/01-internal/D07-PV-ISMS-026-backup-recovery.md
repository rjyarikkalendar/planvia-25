# Backup and disaster recovery policy and runbook
PV-ISMS-026 | v0.1 | 2026-12-17 | Internal | Draft — approval pending
Sources: PV-ISMS-025; D06 T12; Annex A 8.13, 8.14, 5.30; Supabase database backups documentation updated 2026-11-12. Planvia PRO only; ERRE JOTA excluded.
Owner: technical owner, unassigned. Inventory each actual backend (Supabase and Lovable Cloud boundaries unverified), plan, region, retention, backup coverage, encryption, access and restore method. No paid upgrade authorized.
Proposed baseline: daily database and separate object backups, 7 daily recovery points subject to privacy retention approval; encrypted independent storage with least privilege, access logging and integrity manifests. Record backup start/end, scope, status, checksum, recovery point and reviewer. Alert on failed/missed backup and escalate if RPO threatened. Source code alone is not a data backup. Preserve deployment/configuration inventory and secure secret recovery references, never secret values in GitHub. Verify auth, roles, migrations, functions and DNS recovery separately.
Supabase database backups omit Storage object contents. Copy objects independently with metadata, checksums and consistent snapshot reference; verify deletion/retention obligations. Free plan requires separately arranged exports; paid-plan availability and PITR are plan-dependent. Do not assume Lovable Cloud uses identical settings. Source: https://supabase.com/docs/guides/platform/backups .
## Restore procedure (isolated environment only, authorization required)
1. Record incident, selected recovery point, expected data loss and approved scope; preserve current state if safe.
2. Prepare isolated target, disable outbound notifications and paid AI calls; use synthetic data for initial exercise.
3. Restore schema/data using provider-supported method; recreate required configuration and credentials securely. Restore object files and reconcile manifest with database references.
4. Verify row counts, checksums, referential integrity, sample object reads, authentication and negative cross-tenant access tests. Verify no real notifications or AI transfers.
5. Measure actual RTO from disruption declaration to validated minimum service and RPO from latest recoverable consistent point to disruption; record deviations and corrective actions.
6. Production cutover requires separate approval, rollback plan and communication. Never restore over production during exercise. Clean up isolated copies according to retention rules.
Test monthly backup completeness and quarterly isolated restore proposed. No backup or restore executed today; no current plan, capacity or recovery capability verified.
