import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import MainNav from '@/components/MainNav';
import PageHead from '@/components/PageHead';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import TravelpayoutsWidget from '@/components/booking/TravelpayoutsWidget';
import EuropeanRailWidget from '@/components/booking/EuropeanRailWidget';
import { buildTrainsWidgetSrc, TUTU_CONTAINER_ID } from '@/config/travelpayouts';
import { carWidgetUrl, flightWidgetUrl, hotelPartnerUrl, type TripService } from '@/config/tripServices';
import { useIsMobile } from '@/hooks/use-mobile';
import { useLanguage } from '@/i18n';
import { supabase } from '@/integrations/supabase/client';

const SERVICES: TripService[] = ['flights', 'trains', 'cars', 'esim'];
type Country = { code: string; name: string; multilingual: Record<string, string> | null };

export default function TripServicePage() {
  const { service } = useParams();
  const { t, language } = useLanguage();
  const mobile = useIsMobile();
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState('');
  const isService = service && SERVICES.includes(service as TripService);
  useEffect(() => {
    if (service !== 'esim') return;
    let active = true;
    supabase.from('geo_countries').select('code,name,multilingual').order('name').then(({ data }) => {
      if (active) setCountries((data ?? []) as Country[]);
    });
    return () => { active = false; };
  }, [service]);

  if (!isService) return null;
  const title = t(`services.${service}`);
  const src = service === 'flights' ? flightWidgetUrl(language) : service === 'cars' ? carWidgetUrl(language, mobile) : '';

  return (
    <div className="min-h-screen bg-background">
      <PageHead title={`${title} — Planvia`} description={t('services.subtitle')} path={`/services/${service}`} />
      <MainNav />
      <main className="container mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8"><ArrowLeft size={16} />{t('services.back')}</Link>
        <h1 className="text-3xl sm:text-4xl font-bold text-foreground">{title}</h1>
        <p className="text-muted-foreground mt-2 mb-8">{service === 'esim' ? t('services.esimIntro') : t('services.subtitle')}</p>
        {service === 'esim' ? (
          <div className="max-w-md space-y-4">
            <label className="block text-sm font-medium" htmlFor="esim-country">{t('services.country')}</label>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger id="esim-country"><SelectValue placeholder={t('services.chooseCountry')} /></SelectTrigger>
              <SelectContent className="max-h-72">
                {countries.map(c => <SelectItem key={c.code} value={c.code}>{c.multilingual?.[language] || c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {country && <p role="status" className="text-sm text-muted-foreground">{t('services.esimPending')}</p>}
          </div>
        ) : service === 'trains' ? (
          <div className="space-y-12">
            <section>
              <h2 className="mb-2 text-xl font-semibold text-foreground">{t('services.europeTrains')}</h2>
              <p className="mb-5 text-sm text-muted-foreground">{t('services.europeTrainsHint')}</p>
              <EuropeanRailWidget key={language} language={language} />
            </section>
            <section>
              <h2 className="mb-2 text-xl font-semibold text-foreground">{t('services.cisTrains')}</h2>
              <p className="mb-5 text-sm text-muted-foreground">{t('booking.trainsHint')}</p>
              <TravelpayoutsWidget src={buildTrainsWidgetSrc()} scriptId="widScrParams" containerId={TUTU_CONTAINER_ID} minHeight={420} />
            </section>
          </div>
        ) : (
          <TravelpayoutsWidget key={src} src={src} minHeight={500} />
        )}
        {service !== 'esim' && <p className="mt-8 text-xs text-muted-foreground border-t pt-4">{t('services.disclaimer')}</p>}
        {service === 'flights' && <Button variant="outline" asChild className="mt-4 gap-2"><a href={hotelPartnerUrl} target="_blank" rel="noopener noreferrer">{t('services.hotels')}<ExternalLink size={16} /></a></Button>}
      </main>
    </div>
  );
}
