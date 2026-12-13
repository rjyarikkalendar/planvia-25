# PV-OPS-001 — Production security verification backlog
Internal | v0.1 | 2026-12-13 | Draft; no execution authorized
Sources: D01–D03, particularly PV-ISMS-007 and PV-ISMS-008.
| Priority | Risk | Verification task | Acceptance evidence |
|---|---|---|---|
| P0 | R-01 | Inspect RLS, storage policies and corporate access checks | Synthetic two-tenant tests deny unauthorized reads and writes |
| P0 | R-02 | Inspect AI payload construction | Synthetic document never transmitted to AI |
| P0 | R-03 | Review founder accounts and privileged roles | Individual accounts and MFA evidence; documented access approval |
| P0 | R-04 | Review secrets and source history | Redacted secret scan; findings triaged, exposed keys rotated only with authorization |
| P0 | R-06 | Inspect server-side authorization | Negative tests deny cross-tenant access and role escalation |
| P1 | R-05,R-08 | Review backups and continuity | Isolated restoration test and documented recovery objectives |
| P1 | R-07 | Confirm data residency and transfers | Provider configuration and contractual evidence |
| P1 | R-09,R-10,R-11 | Review logs, storage links, retention | Redaction, access and deletion tests |
| P1 | R-12,R-13 | Review deployments and dependencies | Change review and scan reports |
| P1 | R-14–R-22 | Review AI, supplier, endpoint, privilege, continuity, accountability and conditional payment risks | Evidence per source treatment register |
All owners and dates pending approval. Start with read-only code review; no production tests or configuration changes without explicit approval. Use synthetic data in isolated environments. Track findings in the restricted evidence register, not public documents.
