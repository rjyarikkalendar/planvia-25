/** Partner-issued public widget identifiers. The offers and checkout stay with the partner. */
export type TripService = 'flights' | 'trains' | 'cars' | 'esim';
export type ServiceLocale = 'en' | 'es' | 'ru';

export const hotelPartnerUrl = 'https://klook.tpx.lt/QepI11Fd';

/** Omio public widget; affiliate attribution needs an approved partner ID. */
export function europeanRailWidgetAssets(language: string) {
  const locale = getServiceLocale(language);
  const base = `https://www.omio.com/gcs-proxy/b2b-nemo-prod/bundle/${locale}`;
  return { stylesheet: `${base}/bundle.css`, script: `${base}/bundle.js` };
}

export const getServiceLocale = (language: string): ServiceLocale => language === 'es' ? 'es' : language === 'ru' ? 'ru' : 'en';
export const getServiceCurrency = (language: string): string => language === 'ru' ? 'rub' : language === 'es' ? 'eur' : 'usd';

export function flightWidgetUrl(language: string, destination?: string | null): string {
  const params = new URLSearchParams({
    currency: getServiceCurrency(language), trs: '519719', shmarker: '720088.720088',
    locale: getServiceLocale(language), stops: 'any', show_hotels: 'true',
    powered_by: 'true', border_radius: '0', plain: 'true',
    color_button: '#FD6935ff', color_button_text: '#ffffff',
    promo_id: '3414', campaign_id: '111',
  });
  if (destination) params.set('destination', destination);
  return `https://tpemd.com/content?${params}`;
}

export function carWidgetUrl(language: string, _mobile: boolean): string {
  const locale = getServiceLocale(language);
  // The supplied 222/8813 desktop embed fails when inserted into the app;
  // use the partner's locale-aware form on all screen sizes instead.
  const params = new URLSearchParams({
    trs: '519719', shmarker: '720088.720088', locale,
    powered_by: 'true', border_radius: '5', plain: 'true',
    show_logo: locale === 'es' ? 'false' : 'true',
    color_background: '#5EABF2ff', color_button: '#E86517ff',
    promo_id: locale === 'es' ? '4480' : '4362',
    campaign_id: locale === 'es' ? '10' : '143',
  });
  if (locale === 'es') {
    params.set('color_text', '#000000');
    params.set('color_input_text', '#000000');
    params.set('color_button_text', '#ffffff');
  }
  return `https://tpemd.com/content?${params}`;
}

export type RailRegion = 'europe' | 'asia' | 'americas' | 'cis';
/** Public partner search pages; add affiliate IDs here once each program approves the account. */
export const railPartnerLinks: Record<Exclude<RailRegion, 'cis'> | 'cis', { name: string; url: string }[]> = {
  europe: [
    { name: 'Trainline', url: 'https://www.thetrainline.com/' },
    { name: 'Rail Europe', url: 'https://www.raileurope.com/' },
  ],
  asia: [
    { name: '12Go', url: 'https://12go.asia/en/travel' },
    { name: 'Klook Rail', url: 'https://www.klook.com/rails/' },
  ],
  americas: [
    { name: 'Wanderu', url: 'https://www.wanderu.com/' },
    { name: 'Amtrak', url: 'https://www.amtrak.com/' },
    { name: 'VIA Rail', url: 'https://www.viarail.ca/' },
  ],
  cis: [],
};
