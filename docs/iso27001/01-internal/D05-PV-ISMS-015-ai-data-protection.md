# PV-ISMS-015 — ai data protection policy
Internal | v0.1 | 2026-12-15 | Draft — not effective until approved
Owner (proposed): Technical Owner; approver: Management; review: annually and after material change unless stricter cadence below.
Scope: Planvia PRO development, operation, support and supplier management only. ERRE JOTA excluded absent evidenced dependency. Sources: D01–D04, PV-ISMS-010; controls A.5.34; A.8.11–8.12; A.8.26; risks R-02,R-14,R-15.
## Proposed mandatory rules
Allow only approved AI providers and purposes. Minimize recommendation payloads; exclude stored tickets, passports and travel documents from prompts, retrieval, embeddings and logs. Pseudonymized data remains personal data where linkable; do not claim anonymity without assessment. Validate provider retention, training use, region and contract before use. Treat model output as untrusted; validate structured output, isolate tools and require human confirmation for consequential actions. Test with synthetic data before release; block release on document leakage.
## Exceptions and enforcement
Record exception, rationale, risk, compensating measure, owner, approver and expiry. Escalate suspected violations to ISMS Owner; investigate and record corrective actions. No exception overrides legal or contractual duties. No technical change is authorized by this draft.
## Evidence and review
Provider assessment, payload inventory, synthetic exclusion tests, output validation records. Implementation unverified; approval and evidence pending.
