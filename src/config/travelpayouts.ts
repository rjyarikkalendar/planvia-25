/**
 * Travelpayouts partner widgets configuration.
 *
 * Marker (Partner ID) is a PUBLIC affiliate identifier — it is visible in
 * widget URLs on the client by design, so keeping it in code is safe.
 *
 * IMPORTANT: promo_id below are placeholders. Each widget in Travelpayouts is
 * generated per-account: open Travelpayouts dashboard -> program (Aviasales /
 * Hotellook / Tutu.ru) -> Tools -> Widgets -> customize -> copy the script src
 * URL, then paste its promo_id (and any extra params) here. Widgets with a
 * foreign promo_id are usually domain-locked and will not render on our site.
 */

// TODO: replace with your real Travelpayouts marker (Partner ID)
export const TRAVELPAYOUTS_MARKER = "YOUR_MARKER";

// TODO: replace with promo_ids from YOUR generated widgets (dashboard -> Tools -> Widgets)
const FLIGHTS_PROMO_ID = "4044"; // Aviasales widget
const HOTELS_PROMO_ID = "4132"; // Hotellook widget

// Brand primary color (hsl(14 100% 60%)) for widget buttons
const BRAND_COLOR = "%23FF5733"; // URL-encoded #FF5733

export type WidgetLocale = "ru" | "en" | "es";

/** Aviasales flights search form (campaign_id=100) */
export const buildFlightsWidgetSrc = (locale: WidgetLocale, currency: string): string => {
  const params = new URLSearchParams({
    promo_id: FLIGHTS_PROMO_ID,
    campaign_id: "100",
    shmarker: TRAVELPAYOUTS_MARKER,
    locale,
    currency,
    target_blank: "true",
    plain: "true",
    border_radius: "12",
    powered_by: "true",
    color_button: BRAND_COLOR,
    color_button_text: "%23ffffff",
  });
  return `https://tp.media/content?${params.toString()}`;
};

/** Hotellook hotels search form (campaign_id=101) */
export const buildHotelsWidgetSrc = (locale: WidgetLocale, currency: string): string => {
  const params = new URLSearchParams({
    promo_id: HOTELS_PROMO_ID,
    campaign_id: "101",
    shmarker: TRAVELPAYOUTS_MARKER,
    locale,
    currency,
    target_blank: "true",
    plain: "true",
    border_radius: "12",
    powered_by: "true",
    color_button: BRAND_COLOR,
    color_button_text: "%23ffffff",
  });
  return `https://tp.media/content?${params.toString()}`;
};

/**
 * Tutu.ru trains search form (Travelpayouts Tutu program).
 * The widget merges utm_* params from its own script URL into booking links —
 * that is how partner attribution is carried over.
 * Tabs: 0=avia, 1=train, 2=bus, 3=tour. We show trains only.
 * The widget renders into a container whose id is passed via the `id` param.
 * The widget itself is Russian-only (RU/CIS rail), locale is fixed to "ru".
 */
export const TUTU_CONTAINER_ID = "tutu-trains-widget";

export const buildTrainsWidgetSrc = (): string => {
  return (
    "https://partner.tutu.ru/js/tutuWidget.js" +
    `?id=${TUTU_CONTAINER_ID}&openNewTab=true&width=0&showLogo=false&showLogoTab=false` +
    "&formTabs=[1]&tabDef=1&colorTheme=basic_white&locale=ru" +
    `&utm_source=planvia&utm_medium=widget&utm_campaign=${TRAVELPAYOUTS_MARKER}`
  );
};
