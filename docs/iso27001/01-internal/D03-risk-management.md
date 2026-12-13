# PV-ISMS-006–009 — Risk management
Internal | v0.1 | 2026-12-13 | Draft | Source: D03 Risk Management workbook
Likelihood 1 rare, 2 unlikely, 3 plausible, 4 likely, 5 expected/recurrent. Impact 1 negligible, 2 limited, 3 material, 4 severe, 5 major disclosure/outage/legal or business harm. Use maximum CIA impact. Score L×I: 1–4 low, 5–9 medium, 10–16 high, 17–25 critical. Initial scores assume no verified mitigation; residual scores only after evidence. Review quarterly and after material change/incident. Reduce, avoid, share or retain; risk owner approves treatment and residual risk. Legal/contractual noncompliance cannot be accepted by score alone. Critical risks escalate immediately, no routine acceptance.
22 candidate risks; 5 critical, 15 high, 2 medium; none accepted or residual-assessed.
| Risk | Proposed action / evidence |
|---|---|
| R-01 tenant isolation | RLS and storage cross-tenant synthetic tests |
| R-02 document disclosure to AI | Inspect outbound payloads; synthetic document exclusion test |
| R-03 founder account compromise | MFA and access inventory |
| R-04 secret exposure | Repository scan and server secret storage check |
| R-05 unrecoverable loss | Restore test |
| R-06 broken API authorization | Negative authorization tests |
| R-07 unknown processing region | Confirm provider regions and transfers |
| R-08 cloud outage | Continuity plan and supplier SLA |
| R-09 sensitive logs | Redaction tests |
| R-10 public document links | Private bucket and signed-link tests |
| R-11 excessive retention | Retention and deletion test |
| R-12 unsafe deployment | Review and release controls |
| R-13 vulnerable dependencies | Dependency scan |
| R-14 AI re-identification | Minimize payload and test identifiers |
| R-15 unreliable AI output | Validation and user review |
| R-16 partner interface abuse | Authentication, validation, limits |
| R-17 lost founder device | Endpoint and session protection |
| R-18 undetected privileged misuse | Audit log review |
| R-19 climate disruption | Supplier resilience assessment |
| R-20 unclear accountability | Approved role assignments |
| R-21 support/email disclosure | Handling procedure and redaction |
| R-22 unexpected payment data | Avoid direct card handling; reassess actual flows |
Actions are proposed, not implemented. See original workbook for exact scores, treatment owners, dates and control references. No raw traveler data or secrets in evidence.
