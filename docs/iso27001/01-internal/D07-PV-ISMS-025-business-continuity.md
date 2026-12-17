# Business continuity and impact assessment
PV-ISMS-025 | v0.1 | 2026-12-17 | Internal | Draft — approval pending
Sources: D02 assets; D03 R05,R08,R19; D06 T12; Annex A 5.29–5.30. Planvia PRO only; ERRE JOTA excluded.
Owner: continuity lead (proposed). RTO = elapsed time to restore agreed minimum service; RPO = maximum acceptable data loss measured in time. Targets below are proposals, not tested or contractual SLAs. MTPD = maximum tolerable disruption; validate with customers and founders.
| Service | RTO | RPO | MTPD | Fallback |
|---|---|---|---|---|
| Identity and corporate access | 4h | 24h | 8h | Verified support channel; no bypass of authorization |
| Trips and document access | 4h | 24h | 8h | Customer-held original tickets; provider direct channels |
| Core database and storage | 4h | 24h | 8h | Isolated recovery; read-only only if safe |
| AI recommendations | 24h | 24h | 48h | Manual planning and external provider links |
| Reporting and partner referrals | 24h | 24h | 72h | Deferred processing and reconciliation |
Dependencies: Lovable/Lovable Cloud, Supabase, GitHub, DNS, identity, AI and booking suppliers (actual boundaries pending). Map recovery order: secure admin access and DNS, database/auth, storage, server functions, frontend, integrations, reporting. Preserve tenant isolation and privacy throughout disruption.
Activate for outage forecast exceeding RTO, loss of integrity or supplier failure; lead records decision and alternate communications. Notify affected customers with verified status and next update, no SLA promise. Climate scenarios: power/network disruption, transport disruption, regional supplier outage; maintain alternate connectivity and remote working arrangements, validate provider region and dependencies. No assumption of multi-region failover.
Return to normal only after integrity, access and reconciliation checks; owner approves. Quarterly tabletop and annual recovery exercise proposed; record actual RTO/RPO and revise targets if infeasible.
