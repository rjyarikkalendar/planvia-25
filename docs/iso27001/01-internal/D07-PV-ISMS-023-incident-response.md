# Incident response plan
PV-ISMS-023 | v0.1 | 2026-12-17 | Internal | Draft — approval pending
Sources: D03, D05, D06 PV-ISMS-020–022; Annex A 5.24–5.28, 6.8, 8.15–8.16. Planvia PRO only; ERRE JOTA excluded.
Owner: incident lead (founder, unassigned); deputy and privacy lead to be appointed. Maintain an offline contact list and independent communication channel. No 24/7 coverage claimed.
## Workflow
1. Reporter records UTC time, symptoms, affected service and safe contact; never include tokens or traveler documents in tickets. Lead assigns incident ID and acknowledges.
2. Triage severity and distinguish suspected vulnerability, confirmed incident and personal data breach. SEV1: credible unauthorized access, destructive activity, critical outage; SEV2: limited impact or credible threat; SEV3: minor event. Proposed acknowledgment after detection: 30 min, 2h, next business day respectively; coverage not verified.
3. Preserve relevant logs, deployment identifiers, access records and timestamps in restricted storage; hash exports, record collector, custody and access. Avoid unnecessary personal data. Do not delete evidence or test live vulnerabilities.
4. Incident lead requests authorized containment: isolate affected service, revoke compromised sessions, restrict access or rotate affected secrets as appropriate. Record approval, impact and rollback. Escalate immediately if active harm suspected. No action authorized by this draft.
5. Technical owner identifies root cause, prepares patch in isolated environment, verifies authorization, integrity and regression tests; management approves release and recovery.
6. Privacy lead runs PV-ISMS-024 in parallel; partner contractual deadlines may be shorter. Communications approved by lead; no speculative claims.
7. Close only after evidence review, service validation, notification decision and owner approval; postmortem within five business days proposed. Update risks, SoA and corrective actions; track effectiveness.
## D06 immediate triage
F01–F04 are static findings, not established incidents. Confirm deployed revision, preserve relevant access logs if available and authorized, assess signs of unauthorized access, prioritize remediation T01–T06. If evidence indicates personal data compromise, activate breach workflow immediately. Do not wait for full root cause.
## Metrics
Time to acknowledge, contain and recover; time to breach decision; repeat incidents; overdue actions. Monthly review proposed. Exercise quarterly and after material change.
