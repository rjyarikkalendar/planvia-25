/** Partner-issued public widget identifiers. The offers and checkout stay with the partner. */
export type TripService = 'flights' | 'trains' | 'cars' | 'esim';
export type ServiceLocale = 'en' | 'es' | 'ru';

export const hotelPartnerUrl = 'https://klook.tpx.lt/QepI11Fd';

export const getServiceLocale = (language: string): ServiceLocale => language === 'es' ? 'es' : language === 'ru' ? 'ru' : 'en';
export const getServiceCurrency = (language: string): string => language === 'ru' ? 'rub' : language === 'es' ? 'eur' : 'usd';

export function flightWidgetUrl(language: string): string {
  const params = new URLSearchParams({
    currency: getServiceCurrency(language), trs: '519719', shmarker: '720088.720088',
    locale: getServiceLocale(language), stops: 'any', show_hotels: 'true',
    powered_by: 'true', border_radius: '0', plain: 'true',
    color_button: '#FD6935ff', color_button_text: '#ffffff',
    promo_id: '3414', campaign_id: '111',
  });
  return `https://tpemd.com/content?${params}`;
}

export function carWidgetUrl(language: string, mobile: boolean): string {
  const locale = getServiceLocale(language);
  // The supplied desktop 222/8813 script contains no locale control; use the
  // locale-aware supplied forms for ES/RU rather than silently showing English.
  if (!mobile && locale === 'en') {
    return 'https://tp.media/content?campaign_id=222&promo_id=8813&shmarker=720088.720088&trs=519719';
  }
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
