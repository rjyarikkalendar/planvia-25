import { useState } from "react";
import { motion } from "framer-motion";
import { Plane, Train, Hotel } from "lucide-react";
import MainNav from "@/components/MainNav";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useLanguage } from "@/i18n";
import TravelpayoutsWidget from "@/components/booking/TravelpayoutsWidget";
import EuropeanRailWidget from "@/components/booking/EuropeanRailWidget";
import {
  buildFlightsWidgetSrc,
  buildHotelsWidgetSrc,
  buildTrainsWidgetSrc,
  TUTU_CONTAINER_ID,
  type WidgetLocale,
} from "@/config/travelpayouts";

const Booking = () => {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState("flights");

  // Widget language follows the site language; Tutu widget is RU-only by design.
  const widgetLocale: WidgetLocale = language === "ru" ? "ru" : language === "es" ? "es" : "en";
  const currency = language === "ru" ? "rub" : language === "es" ? "eur" : "usd";

  const flightsSrc = buildFlightsWidgetSrc(widgetLocale, currency);
  const hotelsSrc = buildHotelsWidgetSrc(widgetLocale, currency);
  const trainsSrc = buildTrainsWidgetSrc();

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      {/* Hero */}
      <section className="relative h-44 sm:h-52 flex items-center justify-center overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1436491865332-7a61a109cc05?q=80&w=2000&auto=format&fit=crop"
          alt={t("booking.title")}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black/50" />
        <div className="relative z-10 text-center px-4">
          <h1 className="text-2xl sm:text-3xl font-bold text-white mb-2">{t("booking.title")}</h1>
          <p className="text-white/80 text-sm sm:text-base">{t("booking.subtitle")}</p>
        </div>
      </section>

      <div className="container mx-auto px-3 sm:px-4 -mt-6 pb-16 max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card rounded-2xl shadow-lg border border-border p-3 sm:p-6"
        >
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid grid-cols-3 mb-4 sm:mb-6 bg-secondary rounded-xl h-auto">
              <TabsTrigger
                value="flights"
                className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg py-2.5 text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                <Plane className="h-4 w-4" />
                <span className="truncate">{t("booking.tabFlights")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="trains"
                className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg py-2.5 text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                <Train className="h-4 w-4" />
                <span className="truncate">{t("booking.tabTrains")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="hotels"
                className="flex items-center justify-center gap-1.5 sm:gap-2 rounded-lg py-2.5 text-xs sm:text-sm data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                <Hotel className="h-4 w-4" />
                <span className="truncate">{t("booking.tabHotels")}</span>
              </TabsTrigger>
            </TabsList>

            {/* Widgets render their own search form AND results inside the iframe,
                so results stay on this page without any backend work. */}
            <TabsContent value="flights" className="mt-0">
              <TravelpayoutsWidget
                key={`flights-${widgetLocale}-${currency}`}
                src={flightsSrc}
                minHeight={520}
              />
            </TabsContent>

            <TabsContent value="trains" className="mt-0">
              <h2 className="mb-2 text-xl font-semibold text-foreground">{t('services.europeTrains')}</h2>
              <p className="mb-5 text-sm text-muted-foreground">{t('services.europeTrainsHint')}</p>
              <EuropeanRailWidget key={language} language={language} />
              <h2 className="mt-12 mb-2 text-xl font-semibold text-foreground">{t('services.cisTrains')}</h2>
              <p className="mb-5 text-sm text-muted-foreground">{t('booking.trainsHint')}</p>
              <TravelpayoutsWidget
                key="trains"
                src={trainsSrc}
                scriptId="widScrParams"
                containerId={TUTU_CONTAINER_ID}
                minHeight={420}
              />
            </TabsContent>

            <TabsContent value="hotels" className="mt-0">
              <TravelpayoutsWidget
                key={`hotels-${widgetLocale}-${currency}`}
                src={hotelsSrc}
                minHeight={520}
              />
            </TabsContent>
          </Tabs>

          <p className="mt-6 text-xs text-center text-muted-foreground border-t border-border pt-4">
            {t("booking.disclaimer")}
          </p>
        </motion.div>
      </div>
    </div>
  );
};

export default Booking;
