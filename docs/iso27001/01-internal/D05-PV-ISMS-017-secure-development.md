# PV-ISMS-017 — secure development policy
Internal | v0.1 | 2026-12-15 | Draft — not effective until approved
Owner (proposed): Technical Owner; approver: Management; review: annually and after material change unless stricter cadence below.
Scope: Planvia PRO development, operation, support and supplier management only. ERRE JOTA excluded absent evidenced dependency. Sources: D01–D04, PV-ISMS-010; controls A.8.4; A.8.25–8.32; risks R-01,R-04,R-06,R-12,R-13,R-16.
## Proposed mandatory rules
Require documented security acceptance criteria, peer review and tests before release. Separate development and production; use synthetic test data. Keep secrets server-side and out of Git; scan dependencies and secrets, triage findings and block critical unresolved issues. Verify tenant isolation and API authorization on each relevant change. Record release approval, rollback plan and post-release checks. Emergency changes require retrospective review next business day. No production change authorized by this draft.
## Exceptions and enforcement
Record exception, rationale, risk, compensating measure, owner, approver and expiry. Escalate suspected violations to ISMS Owner; investigate and record corrective actions. No exception overrides legal or contractual duties. No technical change is authorized by this draft.
## Evidence and review
PR reviews, scan results, test reports, release and rollback records. Implementation unverified; approval and evidence pending.
