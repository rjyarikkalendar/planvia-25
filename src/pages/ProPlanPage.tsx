import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Plane, Train, Hotel, Car, Wifi } from "lucide-react";
import Index from "./Index";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { flightWidgetUrl, carWidgetUrl, hotelPartnerUrl } from "@/config/tripServices";
import { trackedPartnerUrl, trackProView } from "@/config/pro";

type Profile = { handle: string; display_name: string; bio: string | null; logo_url: string | null; accent_color: string | null };

const LABEL = {
  by: { en: "Trip by", ru: "Маршрут от", es: "Viaje de", de: "Reise von" },
  book: { en: "Book this trip", ru: "Забронировать поездку", es: "Reserva este viaje", de: "Diese Reise buchen" },
} as const;

/** Branded Pro page: creator header + tracked partner links, then the regular plan view. */
export default function ProPlanPage() {
  const { handle = "", tripId = "" } = useParams();
  const [params] = useSearchParams();
  const clientId = params.get("c");
  const { language } = useLanguage();
  const lang = (["ru", "es", "de"].includes(language) ? language : "en") as "en" | "ru" | "es" | "de";
  const [profile, setProfile] = useState<Profile | null>(null);
  const [published, setPublished] = useState(false);

  useEffect(() => {
    const db = supabase as any;
    Promise.all([
      db.from("pro_profiles").select("handle, display_name, bio, logo_url, accent_color").eq("handle", handle.toLowerCase()).maybeSingle(),
      db.from("pro_published_plans").select("id").eq("trip_plan_id", tripId).maybeSingle(),
    ]).then(([p, pub]: any[]) => {
      setProfile(p.data ?? null);
      setPublished(!!pub.data);
      if (p.data && pub.data) trackProView(p.data.handle, tripId, clientId);
    });
  }, [handle, tripId, clientId]);

  const partners = profile && published ? [
    { key: "flights", icon: Plane, label: "Flights", url: flightWidgetUrl(language) },
    { key: "hotels", icon: Hotel, label: "Hotels", url: hotelPartnerUrl },
    { key: "trains", icon: Train, label: "Trains", url: "https://www.omio.com/" },
    { key: "cars", icon: Car, label: "Cars", url: carWidgetUrl(language, false) },
    { key: "esim", icon: Wifi, label: "eSIM", url: "https://www.airalo.com/" },
  ] : [];

  return (
    <>
      {profile && published && (
        <div className="border-b border-border bg-card print:border-0" style={profile.accent_color ? { borderTop: `4px solid ${profile.accent_color}` } : undefined}>
          <div className="container mx-auto flex flex-wrap items-center gap-4 px-4 py-4">
            {profile.logo_url && <img src={profile.logo_url} alt={profile.display_name} className="h-12 w-12 rounded-full object-cover" loading="lazy" />}
            <div className="min-w-0 flex-1">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{LABEL.by[lang]}</div>
              <div className="font-heading text-lg font-bold text-foreground">{profile.display_name}</div>
              {profile.bio && <div className="line-clamp-2 text-sm text-muted-foreground">{profile.bio}</div>}
            </div>
            <div className="flex w-full flex-wrap gap-2 md:w-auto print:hidden">
              <span className="w-full text-xs text-muted-foreground md:hidden">{LABEL.book[lang]}</span>
              {partners.map(({ key, icon: Icon, label, url }) => (
                <a key={key} href={trackedPartnerUrl({ handle: profile.handle, to: url, partner: key, planId: tripId, clientId })}
                  target="_blank" rel="noopener noreferrer sponsored"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-muted">
                  <Icon className="h-4 w-4" />{label}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
      <Index />
    </>
  );
}
