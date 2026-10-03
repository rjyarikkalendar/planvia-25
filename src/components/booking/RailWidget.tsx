import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import EuropeanRailWidget from './EuropeanRailWidget';
import TravelpayoutsWidget from './TravelpayoutsWidget';
import { buildTrainsWidgetSrc, TUTU_CONTAINER_ID } from '@/config/travelpayouts';
import { railPartnerLinks, type RailRegion } from '@/config/tripServices';
import { useLanguage } from '@/i18n';

function PartnerLinks({ region }: { region: RailRegion }) {
  return (
    <div className="flex flex-wrap gap-3">
      {railPartnerLinks[region].map((p) => (
        <Button key={p.name} asChild variant="outline">
          <a href={p.url} target="_blank" rel="noopener noreferrer sponsored">
            {p.name} <ExternalLink className="ml-2 h-4 w-4" />
          </a>
        </Button>
      ))}
    </div>
  );
}

/** Worldwide rail search grouped by region; purchase is completed on the partner site. */
export default function RailWidget({ defaultRegion = 'europe' }: { defaultRegion?: RailRegion }) {
  const { t, language } = useLanguage();
  const [region, setRegion] = useState<RailRegion>(defaultRegion);
  const regions: RailRegion[] = ['europe', 'asia', 'americas', 'cis'];

  return (
    <Tabs value={region} onValueChange={(v) => setRegion(v as RailRegion)}>
      <TabsList className="mb-6 flex h-auto flex-wrap justify-start">
        {regions.map((r) => (
          <TabsTrigger key={r} value={r} className="text-foreground/70 data-[state=active]:text-foreground">{t(`rail.region.${r}`)}</TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="europe" className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('services.europeTrainsHint')}</p>
        <EuropeanRailWidget key={language} language={language} />
        <div>
          <p className="mb-3 text-sm font-medium text-foreground">{t('rail.compare')}</p>
          <PartnerLinks region="europe" />
        </div>
      </TabsContent>
      <TabsContent value="asia" className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('rail.asiaHint')}</p>
        <PartnerLinks region="asia" />
      </TabsContent>
      <TabsContent value="americas" className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('rail.americasHint')}</p>
        <PartnerLinks region="americas" />
      </TabsContent>
      <TabsContent value="cis" className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('booking.trainsHint')}</p>
        <TravelpayoutsWidget src={buildTrainsWidgetSrc()} scriptId="widScrParams" containerId={TUTU_CONTAINER_ID} minHeight={420} />
      </TabsContent>
    </Tabs>
  );
}
