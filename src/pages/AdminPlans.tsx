
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw, Search, Image, Globe, Merge, ChevronDown, ChevronUp, Play } from "lucide-react";
import MainNav from "@/components/MainNav";

interface PlaceRow {
  id: string;
  name: string;
  google_place_id: string | null;
  photos: string[] | null;
  multilingual: any;
  address: string | null;
}

interface TripPlanRow {
  id: string;
  name: string;
  created_at: string;
  access: string | null;
  photos: string[] | null;
}

interface TripPlanPlaceRow {
  id: string;
  day_number: number;
  order_number: number;
  place_id: string;
  place: PlaceRow;
}

const AdminPlans = () => {
  const [plans, setPlans] = useState<TripPlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);
  const [planPlaces, setPlanPlaces] = useState<Record<string, TripPlanPlaceRow[]>>({});
  const [loadingPlaces, setLoadingPlaces] = useState<string | null>(null);
  const [enrichingPlan, setEnrichingPlan] = useState<string | null>(null);
  const [enrichingPlace, setEnrichingPlace] = useState<string | null>(null);

  useEffect(() => {
    fetchPlans();
  }, []);

  const fetchPlans = async () => {
    setLoading(true);
    try {
      const supabaseUrl = "https://nuhiqahpbaqblcraazwn.supabase.co";
      const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";
      const res = await fetch(`${supabaseUrl}/functions/v1/get-trip-plans?limit=50&orderBy=created_at&orderDirection=desc`, {
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
        },
      });
      const data = await res.json();
      if (data?.success) {
        setPlans(data.data || []);
      } else {
        throw new Error(data?.error || "Unknown error");
      }
    } catch (err: any) {
      toast.error("Ошибка загрузки планов: " + err.message);
    }
    setLoading(false);
  };

  const fetchPlanPlaces = async (planId: string) => {
    if (planPlaces[planId]) {
      setExpandedPlan(expandedPlan === planId ? null : planId);
      return;
    }
    setLoadingPlaces(planId);
    setExpandedPlan(planId);

    try {
      const supabaseUrl = "https://nuhiqahpbaqblcraazwn.supabase.co";
      const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";
      const res = await fetch(`${supabaseUrl}/functions/v1/api-web-plans/${planId}`, {
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
        },
      });
      const data = await res.json();
      if (data?.error) throw new Error(data.error);

      // Transform days[].places[] into flat TripPlanPlaceRow[]
      const mapped: TripPlanPlaceRow[] = [];
      (data.days || []).forEach((day: any) => {
        (day.places || []).forEach((place: any, idx: number) => {
          mapped.push({
            id: `${planId}-${day.day}-${idx}`,
            day_number: day.day,
            order_number: idx + 1,
            place_id: place.id,
            place: {
              id: place.id,
              name: place.name || "Unknown",
              google_place_id: place.google_place_id || null,
              photos: place.photos || [],
              multilingual: null,
              address: place.address || null,
            },
          });
        });
      });
      setPlanPlaces(prev => ({ ...prev, [planId]: mapped }));
    } catch (err: any) {
      toast.error("Ошибка загрузки мест: " + err.message);
    }
    setLoadingPlaces(null);
  };

  const enrichAllPlaces = async (planId: string) => {
    const places = planPlaces[planId];
    if (!places || places.length === 0) {
      toast.error("Сначала загрузите места плана");
      return;
    }

    const placeIds = places.map(p => p.place.id);
    setEnrichingPlan(planId);

    try {
      const { data, error } = await supabase.functions.invoke("enrich-places", {
        body: { placeIds, tripPlanId: planId },
      });

      if (error) throw error;

      toast.success(`Обогащение завершено: ${data?.enrichedCount || 0} мест обработано`);
      // Refresh places
      setPlanPlaces(prev => ({ ...prev, [planId]: undefined as any }));
      await fetchPlanPlaces(planId);
    } catch (err: any) {
      toast.error("Ошибка обогащения: " + err.message);
    } finally {
      setEnrichingPlan(null);
    }
  };

  const enrichSinglePlace = async (placeId: string, planId: string) => {
    setEnrichingPlace(placeId);
    try {
      const { data, error } = await supabase.functions.invoke("enrich-places", {
        body: { placeIds: [placeId], tripPlanId: planId },
      });

      if (error) throw error;
      toast.success(`Место обогащено: ${data?.results?.[0]?.status || "done"}`);
      // Refresh
      setPlanPlaces(prev => ({ ...prev, [planId]: undefined as any }));
      await fetchPlanPlaces(planId);
    } catch (err: any) {
      toast.error("Ошибка: " + err.message);
    } finally {
      setEnrichingPlace(null);
    }
  };

  const filteredPlans = plans.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.includes(searchQuery)
  );

  const getPlaceStatus = (place: PlaceRow) => {
    const hasGoogleId = !!place.google_place_id;
    const hasPhotos = place.photos && place.photos.length > 0;
    const hasMultilingual = place.multilingual && Object.keys(place.multilingual).length >= 2;

    if (hasGoogleId && hasPhotos && hasMultilingual) return "complete";
    if (hasGoogleId) return "partial";
    return "missing";
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "complete": return <Badge className="bg-green-100 text-green-800">✓ Полный</Badge>;
      case "partial": return <Badge className="bg-yellow-100 text-yellow-800">⚠ Частичный</Badge>;
      default: return <Badge className="bg-red-100 text-red-800">✗ Не обогащён</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <div className="container mx-auto py-8 px-4 max-w-5xl">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              Управление планами и местами
            </CardTitle>
            <CardDescription>
              Просмотр планов, запуск обогащения данных из Google Maps, управление дубликатами
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Поиск по названию или ID..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button variant="outline" onClick={fetchPlans}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredPlans.map(plan => (
                  <div key={plan.id} className="border rounded-lg overflow-hidden">
                    <button
                      className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors text-left"
                      onClick={() => fetchPlanPlaces(plan.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium truncate">{plan.name}</span>
                          <Badge variant="outline" className="text-xs shrink-0">
                            {plan.access || "ALL"}
                          </Badge>
                          {plan.photos && plan.photos.length > 0 && (
                            <Badge variant="secondary" className="text-xs shrink-0">
                              <Image className="h-3 w-3 mr-1" />
                              {plan.photos.length}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {plan.id} • {new Date(plan.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      {expandedPlan === plan.id ? (
                        <ChevronUp className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      )}
                    </button>

                    {expandedPlan === plan.id && (
                      <div className="border-t px-4 pb-4 pt-3 bg-muted/20">
                        {loadingPlaces === plan.id ? (
                          <div className="space-y-2">
                            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                          </div>
                        ) : (
                          <>
                            <div className="flex gap-2 mb-3">
                              <Button
                                size="sm"
                                onClick={() => enrichAllPlaces(plan.id)}
                                disabled={enrichingPlan === plan.id}
                              >
                                {enrichingPlan === plan.id ? (
                                  <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                                ) : (
                                  <Play className="h-4 w-4 mr-1" />
                                )}
                                Обогатить все места
                              </Button>
                            </div>

                            <div className="space-y-1">
                              {(planPlaces[plan.id] || []).map(pp => {
                                const status = getPlaceStatus(pp.place);
                                return (
                                  <div
                                    key={pp.id}
                                    className="flex items-center gap-2 p-2 rounded bg-background text-sm"
                                  >
                                    <span className="text-muted-foreground w-12 shrink-0">
                                      Д{pp.day_number}.{pp.order_number}
                                    </span>
                                    <span className="flex-1 truncate font-medium">{pp.place.name}</span>
                                    {pp.place.photos && pp.place.photos.length > 0 && (
                                      <span className="text-xs text-muted-foreground">
                                        <Image className="h-3 w-3 inline mr-0.5" />
                                        {pp.place.photos.length}
                                      </span>
                                    )}
                                    {statusBadge(status)}
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2"
                                      disabled={enrichingPlace === pp.place.id}
                                      onClick={() => enrichSinglePlace(pp.place.id, plan.id)}
                                    >
                                      {enrichingPlace === pp.place.id ? (
                                        <RefreshCw className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <RefreshCw className="h-3 w-3" />
                                      )}
                                    </Button>
                                  </div>
                                );
                              })}
                              {(!planPlaces[plan.id] || planPlaces[plan.id].length === 0) && (
                                <p className="text-sm text-muted-foreground py-2">Нет мест в плане</p>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {filteredPlans.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">Планы не найдены</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminPlans;
