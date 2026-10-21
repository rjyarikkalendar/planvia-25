# Google Analytics 4

The connected measurement ID is read from the public connector environment variable. Collection begins only after the new analytics-specific consent is accepted; legacy cookie consent does not enable it. Withdraw consent at Legal → Cookies → Cookie settings. Admin routes are excluded.

## Events

- `page_view`: redacted route and interface language, emitted on navigation.
- `area_view` / `control_view`: at least 50% visible, deduplicated by event + element ID per page visit.
- `ui_click` / `control_change`: delegated site-owned controls; no input values collected.
- `sign_up`: new email account confirmed by `register-user` success (even if subsequent sign-in fails). Google/Apple signup is counted on return from an explicitly initiated signup flow only when the account creation timestamp is within that flow and the provider matches; existing logins and cancelled redirects do not count. This client-side OAuth timestamp check is conservative, not a server-authoritative creation notification.
- `trip_creation_started`: a valid Generate Plan submission, before the request; attempts rejected by limits or errors still count as starts, not completions.
- `trip_created`: a plan initiated in this tab reaches server-reported `generation_status=done`. Not emitted for pending/streaming/failed, copies, opening old plans, or an unsaved preview. Local pending markers expire after 24 hours and are cleared after completion or consent withdrawal. Reloading the same tab retains the marker; closing the tab can miss a completion. Raw plan IDs stay in local tab storage, never in GA4.

Explicit `data-analytics-id` / `data-analytics-area` identifiers are preferred for key controls. Structural fallback IDs cover other buttons, links, tabs, switches and selectors without reading text. Fallback indexes can change with layout updates; repeated links to the same route are grouped. Third-party iframe interiors cannot be measured here: only iframe visibility and site-owned links/tabs are covered, not partner bookings.

## GA4 setup

In GA4 Admin → Data streams → Web stream, **turn Enhanced measurement off** to avoid duplicating SPA page views or collecting full trip URLs, search terms or form fields automatically. Site events replace these automatic measurements. Do not enable Google Signals or advertising collection.

Admin → Custom definitions: create event-scoped dimensions `element_id`, `page_path`, `language`. Then use Explore → Path exploration (`page_view`, `ui_click`) or Funnel exploration, and compare `control_view` vs `ui_click` by `element_id`. DebugView can inspect debug traffic; normal reports can take 24–48 hours. Browser visitors are not guaranteed unique humans across devices.

For the creation funnel, use Explore → Funnel exploration: `sign_up` → `trip_creation_started` → `trip_created`, with an open funnel to include visitors who create a trip without registering. Use Users (not Event count) to see people reaching each step. For conversion reporting, mark `trip_created` and optionally `sign_up` as key events in GA4 Admin. Event collection needs no custom dimensions for these event names; `method` distinguishes email/google/apple signup and `ai_planner` creation. Only consented activity after deployment is included.

The connection supports browser collection, not reading private GA reports from chat. No past traffic is backfilled. The site does not send names, emails, passwords, form values, chat text or raw trip identifiers in its custom events.