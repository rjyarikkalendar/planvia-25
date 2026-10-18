# Google Analytics 4

The connected measurement ID is read from the public connector environment variable. Collection begins only after the new analytics-specific consent is accepted; legacy cookie consent does not enable it. Withdraw consent at Legal → Cookies → Cookie settings. Admin routes are excluded.

## Events

- `page_view`: redacted route and interface language, emitted on navigation.
- `area_view` / `control_view`: at least 50% visible, deduplicated by event + element ID per page visit.
- `ui_click` / `control_change`: delegated site-owned controls; no input values collected.

Explicit `data-analytics-id` / `data-analytics-area` identifiers are preferred for key controls. Structural fallback IDs cover other buttons, links, tabs, switches and selectors without reading text. Fallback indexes can change with layout updates; repeated links to the same route are grouped. Third-party iframe interiors cannot be measured here: only iframe visibility and site-owned links/tabs are covered, not partner bookings.

## GA4 setup

In GA4 Admin → Data streams → Web stream, **turn Enhanced measurement off** to avoid duplicating SPA page views or collecting full trip URLs, search terms or form fields automatically. Site events replace these automatic measurements. Do not enable Google Signals or advertising collection.

Admin → Custom definitions: create event-scoped dimensions `element_id`, `page_path`, `language`. Then use Explore → Path exploration (`page_view`, `ui_click`) or Funnel exploration, and compare `control_view` vs `ui_click` by `element_id`. DebugView can inspect debug traffic; normal reports can take 24–48 hours. Browser visitors are not guaranteed unique humans across devices.

The connection supports browser collection, not reading private GA reports from chat. No past traffic is backfilled. The site does not send names, emails, passwords, form values, chat text or raw trip identifiers in its custom events.