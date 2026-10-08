
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw, Search, Image, Globe, ChevronDown, ChevronUp, Play, Star, Languages, MapPin, Trash2, ToggleLeft, ImageOff, AlertTriangle, Languages as TranslateIcon } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import MainNav from "@/components/MainNav";
import { WarmCachePlansButton } from "@/components/WarmCachePlansButton";
import { LiveGenerationStatus } from "@/components/LiveGenerationStatus";
import { LiveCitySyncStatus } from "@/components/LiveCitySyncStatus";
import { BackfillPlacesCard } from "@/components/BackfillPlacesCard";
import { AuditPlaceImagesCard } from "@/components/AuditPlaceImagesCard";
import { NotifyReleaseCard } from "@/components/NotifyReleaseCard";
import { AppPromoStatsCard } from "@/components/AppPromoStatsCard";
import { SubscriptionCatalogCard } from "@/components/SubscriptionCatalogCard";


interface PlaceRow {
  id: string;
  name: string;
  google_place_id: string | null;
  photos: string[] | null;
  multilingual: Record<string, any> | null;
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
  const [settingCover, setSettingCover] = useState<string | null>(null);
  const [deletingPlan, setDeletingPlan] = useState<string | null>(null);
  const [togglingAccess, setTogglingAccess] = useState<string | null>(null);
  const [fixingImages, setFixingImages] = useState(false);
  const [translatingAll, setTranslatingAll] = useState(false);
  const [translatingPlan, setTranslatingPlan] = useState<string | null>(null);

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
      toast.error("Error loading plans: " + err.message);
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

      // Collect place IDs from the API response
      const placeIds: string[] = [];
      (data.days || []).forEach((day: any) => {
        (day.places || []).forEach((place: any) => {
          if (place.id) placeIds.push(place.id);
        });
      });

      // Fetch raw place data from places table to get multilingual, google_place_id etc.
      let rawPlacesById: Record<string, any> = {};
      if (placeIds.length > 0) {
        const { data: rawPlaces } = await supabase
          .from("places")
          .select("id, name, google_place_id, photos, multilingual, address")
          .in("id", placeIds);
        if (rawPlaces) {
          rawPlacesById = Object.fromEntries(rawPlaces.map(p => [p.id, p]));
        }
      }

      // Transform days[].places[] into flat TripPlanPlaceRow[] with raw data
      const mapped: TripPlanPlaceRow[] = [];
      (data.days || []).forEach((day: any) => {
        (day.places || []).forEach((place: any, idx: number) => {
          const raw = rawPlacesById[place.id];
          mapped.push({
            id: `${planId}-${day.day}-${idx}`,
            day_number: day.day,
            order_number: idx + 1,
            place_id: place.id,
            place: {
              id: place.id,
              name: raw?.name || place.name || "Unknown",
              google_place_id: raw?.google_place_id || null,
              photos: raw?.photos || place.photos || [],
              multilingual: raw?.multilingual || null,
              address: raw?.address || place.address || null,
            },
          });
        });
      });
      setPlanPlaces(prev => ({ ...prev, [planId]: mapped }));
    } catch (err: any) {
      toast.error("Error loading places: " + err.message);
    }
    setLoadingPlaces(null);
  };

  const enrichAllPlaces = async (planId: string) => {
    const places = planPlaces[planId];
    if (!places || places.length === 0) {
      toast.error("Load the plan’s places first");
      return;
    }

    const placeIds = places.map(p => p.place.id);
    setEnrichingPlan(planId);

    try {
      const { data, error } = await supabase.functions.invoke("enrich-places", {
        body: { placeIds, tripPlanId: planId },
      });

      if (error) throw error;

      const results = data?.results || [];
      const enriched = results.filter((r: any) => r.status === "enriched").length;
      const skipped = results.filter((r: any) => r.status === "skipped").length;
      const merged = results.filter((r: any) => r.status === "merged").length;
      const failed = results.filter((r: any) => ["not_found", "details_failed", "update_failed", "error"].includes(r.status)).length;

      const parts: string[] = [];
      if (enriched) parts.push(`✅ ${enriched} enriched`);
      if (skipped) parts.push(`⏭ ${skipped} skipped`);
      if (merged) parts.push(`🔗 ${merged} merged`);
      if (failed) parts.push(`❌ ${failed} errors`);

      toast.success(parts.join(" • ") || "Processing complete");

      // Refresh places
      setPlanPlaces(prev => {
        const copy = { ...prev };
        delete copy[planId];
        return copy;
      });
      await fetchPlanPlaces(planId);
    } catch (err: any) {
      toast.error("Enrichment error: " + err.message);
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

      const result = data?.results?.[0];
      const statusText = {
        enriched: "✅ Enriched",
        skipped: "⏭ Skipped (already complete)",
        merged: "🔗 Merged with duplicate",
        not_found: "❌ Not found on Google Maps",
        details_failed: "❌ Details failed",
        update_failed: "❌ Update failed",
        error: "❌ Error",
      }[result?.status] || result?.status || "done";

      if (result?.status === "enriched" || result?.status === "skipped" || result?.status === "merged") {
        toast.success(statusText);
      } else {
        toast.error(statusText);
      }

      // Refresh
      setPlanPlaces(prev => {
        const copy = { ...prev };
        delete copy[planId];
        return copy;
      });
      await fetchPlanPlaces(planId);
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setEnrichingPlace(null);
    }
  };

  const adminAction = async (body: Record<string, any>) => {
    const supabaseUrl = "https://nuhiqahpbaqblcraazwn.supabase.co";
    const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";
    const res = await fetch(`${supabaseUrl}/functions/v1/admin-plans`, {
      method: "POST",
      headers: {
        'apikey': anonKey,
        'Authorization': `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || "Unknown error");
    return data;
  };

  const setCoverFromPlace = async (planId: string, placePhotos: string[]) => {
    if (!placePhotos || placePhotos.length === 0) {
      toast.error("This place has no photos");
      return;
    }
    setSettingCover(planId);
    try {
      await adminAction({ action: "set_cover", planId, photos: placePhotos });
      toast.success("Plan cover updated");
      setPlans(prev => prev.map(p =>
        p.id === planId ? { ...p, photos: placePhotos } : p
      ));
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setSettingCover(null);
    }
  };

  const deletePlan = async (planId: string) => {
    setDeletingPlan(planId);
    try {
      await adminAction({ action: "delete", planId });
      toast.success("Plan deleted");
      setPlans(prev => prev.filter(p => p.id !== planId));
      if (expandedPlan === planId) setExpandedPlan(null);
    } catch (err: any) {
      toast.error("Deletion error: " + err.message);
    } finally {
      setDeletingPlan(null);
    }
  };

  const toggleAccess = async (planId: string, currentAccess: string | null) => {
    const newAccess = currentAccess === "TEMPORARY" ? "ALL" : "TEMPORARY";
    setTogglingAccess(planId);
    try {
      const expires_at = newAccess === "TEMPORARY"
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null;
      await adminAction({ action: "toggle_access", planId, access: newAccess, expires_at });
      toast.success(`Access changed to ${newAccess}`);
      setPlans(prev => prev.map(p =>
        p.id === planId ? { ...p, access: newAccess } : p
      ));
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setTogglingAccess(null);
    }
  };

  const fixAllBrokenImages = async () => {
    setFixingImages(true);
    try {
      const res = await adminAction({ action: "fix_all_images", limit: 20 });
      const { totalWithExternalPhotos, fixed, processed } = res;
      toast.success(`Fixed ${fixed}/${processed} places. Total with external photos: ${totalWithExternalPhotos}`);
      await fetchPlans();
      setPlanPlaces({});
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setFixingImages(false);
    }
  };

  const translatePlan = async (planId: string) => {
    setTranslatingPlan(planId);
    try {
      const supabaseUrl = "https://nuhiqahpbaqblcraazwn.supabase.co";
      const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";
      const res = await fetch(`${supabaseUrl}/functions/v1/translate-plan`, {
        method: "POST",
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const result = data.results?.[0];
      if (result?.status === "translated") {
        toast.success(`✅ Translated into: ${result.langs.join(", ")}`);
      } else if (result?.status === "skipped") {
        toast.info("All translations already exist");
      } else {
        toast.error(`Error: ${result?.error || "unknown"}`);
      }
    } catch (err: any) {
      toast.error("Translation error: " + err.message);
    } finally {
      setTranslatingPlan(null);
    }
  };

  const translateAllPlans = async () => {
    setTranslatingAll(true);
    try {
      // Get all plan IDs that might need translation
      const planIds = plans.map(p => p.id);
      const supabaseUrl = "https://nuhiqahpbaqblcraazwn.supabase.co";
      const anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";
      const res = await fetch(`${supabaseUrl}/functions/v1/translate-plan`, {
        method: "POST",
        headers: {
          'apikey': anonKey,
          'Authorization': `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ planIds }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      toast.success(`Translated: ${data.translated}, skipped: ${data.skipped} of ${data.total}`);
    } catch (err: any) {
      toast.error("Error: " + err.message);
    } finally {
      setTranslatingAll(false);
    }
  };

  const filteredPlans = plans.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.includes(searchQuery)
  );

  const STORAGE_HOST = "nuhiqahpbaqblcraazwn.supabase.co/storage";

  const isStorageUrl = (url: string) =>
    url.includes(STORAGE_HOST) || url.includes("supabase.co/storage");

  const getPlaceStatus = (place: PlaceRow) => {
    const hasGoogleId = !!place.google_place_id;
    const hasPhotos = place.photos && place.photos.length > 0;
    const allPhotosInStorage = hasPhotos && place.photos!.every(isStorageUrl);
    const hasExternalPhotos = hasPhotos && !allPhotosInStorage;
    const langs = place.multilingual ? Object.keys(place.multilingual) : [];
    const hasMultilingual = langs.length >= 2;

    if (hasGoogleId && allPhotosInStorage && hasMultilingual) return "complete";
    if (hasExternalPhotos) return "broken_images";
    if (hasGoogleId) return "partial";
    return "missing";
  };

  const getStatusDetails = (place: PlaceRow) => {
    const details: string[] = [];
    if (!place.google_place_id) details.push("no Google ID");

    if (!place.photos || place.photos.length === 0) {
      details.push("no photos");
    } else {
      const externalCount = place.photos.filter(u => !isStorageUrl(u)).length;
      if (externalCount > 0) {
        details.push(`⚠️ ${externalCount} external photos`);
      } else {
        details.push(`${place.photos.length} photos`);
      }
    }

    const langs = place.multilingual ? Object.keys(place.multilingual) : [];
    if (langs.length === 0) details.push("no translations");
    else details.push(`🌐 ${langs.join(", ")}`);

    return details.join(" • ");
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "complete": return <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400">✓ Complete</Badge>;
      case "broken_images": return <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400"><AlertTriangle className="h-3 w-3 mr-1" />External photos</Badge>;
      case "partial": return <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">⚠ Partial</Badge>;
      default: return <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">✗ Not enriched</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <div className="container mx-auto py-8 px-4 max-w-5xl space-y-4">
        <LiveGenerationStatus />
        <LiveCitySyncStatus />
        <BackfillPlacesCard />
        <AuditPlaceImagesCard />
        <NotifyReleaseCard />
        <AppPromoStatsCard />
        <SubscriptionCatalogCard />
        <Card>

          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5" />
              Manage plans and places
            </CardTitle>
            <CardDescription>
              Browse plans, enrich place data, and manage cover photos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <WarmCachePlansButton />

            <div className="flex gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name or ID..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button variant="outline" onClick={fetchPlans}>
                <RefreshCw className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                onClick={fixAllBrokenImages}
                disabled={fixingImages}
                title="Batch-fix external photo links (20 places at a time)"
              >
                {fixingImages ? (
                  <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <ImageOff className="h-4 w-4 mr-1" />
                )}
                Fix photos
              </Button>
              <Button
                variant="outline"
                onClick={translateAllPlans}
                disabled={translatingAll}
                title="Translate all plans into en/es/ru"
              >
                {translatingAll ? (
                  <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Languages className="h-4 w-4 mr-1" />
                )}
                Translate all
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
                    <div className="flex items-center justify-between p-4">
                      <button
                        className="flex-1 flex items-center gap-2 hover:bg-muted/50 transition-colors text-left min-w-0"
                        onClick={() => fetchPlanPlaces(plan.id)}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium truncate">{plan.name}</span>
                            <Badge variant="outline" className="text-xs shrink-0">
                              {plan.access || "ALL"}
                            </Badge>
                            {plan.photos && plan.photos.length > 0 ? (
                              <Badge variant="secondary" className="text-xs shrink-0">
                                <Image className="h-3 w-3 mr-1" />
                                {plan.photos.length}
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-xs shrink-0">
                                no cover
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

                      <div className="flex items-center gap-1 ml-2 shrink-0">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2"
                          title="Translate plan"
                          disabled={translatingPlan === plan.id}
                          onClick={(e) => { e.stopPropagation(); translatePlan(plan.id); }}
                        >
                          {translatingPlan === plan.id ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                          ) : (
                            <Languages className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2"
                          title={plan.access === "TEMPORARY" ? "Set to ALL" : "Set to TEMPORARY"}
                          disabled={togglingAccess === plan.id}
                          onClick={(e) => { e.stopPropagation(); toggleAccess(plan.id, plan.access); }}
                        >
                          {togglingAccess === plan.id ? (
                            <RefreshCw className="h-4 w-4 animate-spin" />
                          ) : (
                            <ToggleLeft className="h-4 w-4" />
                          )}
                        </Button>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-destructive hover:text-destructive"
                              title="Delete plan"
                              disabled={deletingPlan === plan.id}
                            >
                              {deletingPlan === plan.id ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete plan?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Plan “{plan.name}” and its place links will be deleted. The places remain in the database.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deletePlan(plan.id)}>
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    {expandedPlan === plan.id && (
                      <div className="border-t px-4 pb-4 pt-3 bg-muted/20">
                        {loadingPlaces === plan.id ? (
                          <div className="space-y-2">
                            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                          </div>
                        ) : (
                          <>
                            {/* Plan cover preview */}
                            {plan.photos && plan.photos.length > 0 && (
                              <div className="mb-3 flex gap-2 overflow-x-auto">
                                {plan.photos.map((photo, i) => (
                                  <img
                                    key={i}
                                    src={photo}
                                    alt={`Cover ${i + 1}`}
                                    className="h-16 w-24 object-cover rounded border"
                                  />
                                ))}
                              </div>
                            )}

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
                                Enrich all places
                              </Button>
                            </div>

                            <div className="space-y-1">
                              {(planPlaces[plan.id] || []).map(pp => {
                                const status = getPlaceStatus(pp.place);
                                const details = getStatusDetails(pp.place);
                                const hasPhotos = pp.place.photos && pp.place.photos.length > 0;
                                return (
                                  <div
                                    key={pp.id}
                                    className="flex items-center gap-2 p-2 rounded bg-background text-sm"
                                  >
                                    <span className="text-muted-foreground w-12 shrink-0">
                                      D{pp.day_number}.{pp.order_number}
                                    </span>

                                    {/* Place photo thumbnail */}
                                    {hasPhotos ? (
                                      <img
                                        src={pp.place.photos![0]}
                                        alt=""
                                        className="h-8 w-8 rounded object-cover shrink-0"
                                      />
                                    ) : (
                                      <div className="h-8 w-8 rounded bg-muted flex items-center justify-center shrink-0">
                                        <MapPin className="h-4 w-4 text-muted-foreground" />
                                      </div>
                                    )}

                                    <div className="flex-1 min-w-0">
                                      <span className="font-medium truncate block">{pp.place.name}</span>
                                      <span className="text-xs text-muted-foreground truncate block">{details}</span>
                                    </div>

                                    {statusBadge(status)}

                                    {/* Set as cover button */}
                                    {hasPhotos && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2"
                                        title="Set photo as plan cover"
                                        disabled={settingCover === plan.id}
                                        onClick={() => setCoverFromPlace(plan.id, pp.place.photos!)}
                                      >
                                        <Star className="h-3 w-3" />
                                      </Button>
                                    )}

                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2"
                                      title="Enrich place"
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
                                <p className="text-sm text-muted-foreground py-2">No places in plan</p>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {filteredPlans.length === 0 && (
                  <p className="text-center text-muted-foreground py-8">No plans found</p>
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
