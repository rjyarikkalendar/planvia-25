# PV-ISMS-029 — GAP priorities
Internal | v0.1 | 2026-12-18 | Draft | Owner: ISMS owner (proposed)
Sources: D01–D07; D06 static review blob ebd18c44e9bcdadf8f8492ed5a82d5791d221a54; D07 evidence blob e9cc964432be0baabe67a5752d84dde3f7540129.
No deployment or remediation verified. No confirmed breach. Priorities are proposed, not audit nonconformities.
| ID | Priority | Gap / risk | Closure evidence | Proposed owner |
|---|---|---|---|---|
| G01 | P0 | F01–F04 / R01,R06,R09: deployment mapping and authorization | deployed commit mapping; authorized isolated negative tests; reviewed fixes | Technical |
| G02 | P0 | R01,R10: tenant and document isolation | RLS/storage inventory and two-tenant synthetic tests | Technical |
| G03 | P0 | R02,R14: AI data boundary | approved payload inventory and document exclusion tests | Technical |
| G04 | P0 | R03,R04: privileged access and secrets | individual MFA evidence, redacted scan and triage | Technical |
| G05 | P0 | R05: DB and object recovery | backup inventory and isolated restore with measured RTO/RPO | Technical |
| G06 | P1 | R07,R08,R19: suppliers, regions, resilience and climate | contracts, regions, climate relevance decision | Compliance |
| G07 | P1 | R20: governance and scope | signed scope, named roles, policy and SoA approvals | Management |
| G08 | P1 | R11,R21,R22: retention, support and payment boundaries | approved flows, deletion tests, processor roles | Compliance |
| G09 | P1 | R12,R13,R15,R16,R17,R18: development, AI quality, partner and device security | review records, scans, validation, device and log evidence | Technical |
| G10 | P1 | Incident and continuity readiness | approved plans, exercise results and corrective actions | ISMS |
| G11 | P1 | Clauses 9–10 | impartial audit, management review and effectiveness records | Management |
P0 proposed release gate for affected functionality; no production action authorized. Assign owners and dates at management review. Do not close a gap on a policy draft alone. Residual risk requires owner acceptance after verification.
