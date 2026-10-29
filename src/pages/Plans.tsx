import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Filter, Search, SlidersHorizontal, X } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { api } from "@/api";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";
import OptimizedImage from '@/components/OptimizedImage';

const PAGE_SIZE = 12;

const TYPE_OPTIONS = [
  { id: "restaurant", labelKey: "plans.type.restaurant" },
  { id: "museum", labelKey: "plans.type.museum" },
  { id: "park", labelKey: "plans.type.park" },
  { id: "tourist_attraction", labelKey: "plans.type.tourist_attraction" },
  { id: "art_gallery", labelKey: "plans.type.art_gallery" },
  { id: "shopping_mall", labelKey: "plans.type.shopping_mall" },
  { id: "night_club", labelKey: "plans.type.night_club" },
  { id: "place_of_worship", labelKey: "plans.type.place_of_worship" },
];

const SORT_KEYS: Array<{ key: string; tk: string }> = [
  { key: "newest", tk: "plans.sort.newest" },
  { key: "popular", tk: "plans.sort.popular" },
  { key: "duration_asc", tk: "plans.sort.duration_asc" },
  { key: "duration_desc", tk: "plans.sort.duration_desc" },
  { key: "alpha", tk: "plans.sort.alpha" },
];

interface PlanCard {
  id: string;
  name: string;
  description: string | null;
  cover_photo: string | null;
  photos: string[];
  total_days_planned: number | null;
  location_region: string | null;
  views_count: number;
  place_types: string[];
}

type SortKey = "newest" | "popular" | "duration_asc" | "duration_desc" | "alpha";

const isSortKey = (v: string): v is SortKey =>
  v === "newest" || v === "popular" || v === "duration_asc" || v === "duration_desc" || v === "alpha";

const useUrlState = () => {
  const [params, setParams] = useSearchParams();
  const sortRaw = params.get("sort") || "newest";
  return {
    q: params.get("q") || "",
    region: params.get("region") || "",
    minDays: params.get("min_days") ? parseInt(params.get("min_days")!) : 1,
    maxDays: params.get("max_days") ? parseInt(params.get("max_days")!) : 14,
    sort: (isSortKey(sortRaw) ? sortRaw : "newest") as SortKey,
    types: (params.get("types") || "").split(",").filter(Boolean),
    page: params.get("page") ? parseInt(params.get("page")!) : 1,
    setParams,
  };
};

const FilterControls = ({
  region,
  setRegion,
  daysRange,
  setDaysRange,
  selectedTypes,
  toggleType,
  onReset,
  t,
}: {
  region: string;
  setRegion: (v: string) => void;
  daysRange: [number, number];
  setDaysRange: (v: [number, number]) => void;
  selectedTypes: string[];
  toggleType: (t: string) => void;
  onReset: () => void;
  t: (k: string, opts?: any) => string;
}) => (
  <div className="space-y-6">
    <div>
      <label className="text-sm font-medium text-foreground mb-2 block">{t('plans.cityOrCountry')}</label>
      <Input
        placeholder={t('plans.cityPlaceholder')}
        value={region}
        onChange={(e) => setRegion(e.target.value)}
      />
    </div>

    <div>
      <label className="text-sm font-medium text-foreground mb-2 flex items-center justify-between">
        <span>{t('plans.tripLength')}</span>
        <span className="text-xs text-muted-foreground">
          {daysRange[0]}–{daysRange[1] >= 14 ? "14+" : daysRange[1]} {t('days_plural')}
        </span>
      </label>
      <Slider
        value={daysRange}
        min={1}
        max={14}
        step={1}
        minStepsBetweenThumbs={0}
        onValueChange={(v) => setDaysRange([v[0], v[1]] as [number, number])}
      />
    </div>

    <div>
      <label className="text-sm font-medium text-foreground mb-2 block">{t('plans.placeTypes')}</label>
      <div className="grid grid-cols-1 gap-1.5 max-h-64 overflow-auto pr-1">
        {TYPE_OPTIONS.map((opt) => {
          const checked = selectedTypes.includes(opt.id);
          return (
            <label
              key={opt.id}
              className="flex items-center gap-2 text-sm cursor-pointer rounded-md px-2 py-1.5 hover:bg-muted"
            >
              <Checkbox checked={checked} onCheckedChange={() => toggleType(opt.id)} />
              <span>{t(opt.labelKey)}</span>
            </label>
          );
        })}
      </div>
    </div>

    <Button variant="ghost" size="sm" onClick={onReset} className="w-full">
      <X className="h-4 w-4 mr-1" /> {t('plans.resetFilters')}
    </Button>
  </div>
);

const PlanGridCard = ({ plan, t }: { plan: PlanCard; t: (k: string) => string }) => {
  const cover = plan.cover_photo || plan.photos?.[0] || "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=1000";
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <Link
        to={`/plan/${plan.id}`}
        className="group block bg-card rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-shadow"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          <OptimizedImage
            src={cover}
            alt={plan.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          {plan.total_days_planned != null && (
            <div className="absolute top-2 right-2 bg-background/90 backdrop-blur text-foreground text-xs font-semibold rounded-full px-2.5 py-1">
              {plan.total_days_planned} {plan.total_days_planned === 1 ? t('day') : t('days_plural')}
            </div>
          )}
          <div className="absolute bottom-2 left-2 right-2">
            <p className="text-white font-semibold text-base leading-tight line-clamp-2 drop-shadow">
              {plan.name}
            </p>
            {plan.location_region && (
              <p className="text-white/85 text-xs mt-0.5 drop-shadow">{plan.location_region}</p>
            )}
          </div>
        </div>
        {plan.description && (
          <div className="p-3">
            <p className="text-xs text-muted-foreground line-clamp-2">{plan.description}</p>
          </div>
        )}
      </Link>
    </motion.div>
  );
};

const Plans = () => {
  const { language, t } = useLanguage();
  const url = useUrlState();
  const [search, setSearch] = useState(url.q);
  const [region, setRegion] = useState(url.region);
  const [daysRange, setDaysRange] = useState<[number, number]>([url.minDays, url.maxDays]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(url.types);
  const [sort, setSort] = useState(url.sort);
  const [page, setPage] = useState(url.page);

  const [plans, setPlans] = useState<PlanCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [reload, setReload] = useState(0);

  // Debounce search
  const [debouncedQ, setDebouncedQ] = useState(search);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Sync URL
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedQ) next.set("q", debouncedQ);
    if (region) next.set("region", region);
    if (daysRange[0] !== 1) next.set("min_days", String(daysRange[0]));
    if (daysRange[1] !== 14) next.set("max_days", String(daysRange[1]));
    if (selectedTypes.length) next.set("types", selectedTypes.join(","));
    if (sort !== "newest") next.set("sort", sort);
    if (page !== 1) next.set("page", String(page));
    url.setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, region, daysRange, selectedTypes, sort, page]);

  // Fetch
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const res = await api.tripPlans.listPlansCatalog({
        page,
        size: PAGE_SIZE,
        lang: language,
        q: debouncedQ || undefined,
        region: region || undefined,
        minDays: daysRange[0] > 1 ? daysRange[0] : null,
        maxDays: daysRange[1] < 14 ? daysRange[1] : null,
        types: selectedTypes,
        sort,
      });
      if (cancelled) return;
      if (res.success && res.data) {
        setPlans(res.data.items as PlanCard[]);
        setTotalPages(res.data.totalPages);
        setTotal(res.data.total);
      } else {
        toast.error(t('plans.failedLoad'), {
          id: 'catalog-load-error',
          duration: 12000,
          action: { label: t('tryAgain'), onClick: () => setReload((n) => n + 1) },
        });
        setPlans([]);
      }
      setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [page, debouncedQ, region, daysRange, selectedTypes, sort, language, reload]);

  const toggleType = (t: string) => {
    setPage(1);
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const resetFilters = () => {
    setSearch("");
    setRegion("");
    setDaysRange([1, 14]);
    setSelectedTypes([]);
    setSort("newest");
    setPage(1);
  };

  const activeFilterCount = useMemo(
    () =>
      (region ? 1 : 0) +
      (daysRange[0] !== 1 || daysRange[1] !== 14 ? 1 : 0) +
      selectedTypes.length,
    [region, daysRange, selectedTypes],
  );

  return (
    <div className="min-h-screen bg-background">
      <Header showTabs={false} title={t('plans.title')} />

      <div className="container mx-auto px-4 py-6 lg:py-10">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Sidebar — desktop */}
          <aside className="hidden lg:block w-64 shrink-0">
            <div className="sticky top-20 bg-card border border-border rounded-2xl p-5">
              <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4" /> {t('plans.filters')}
              </h3>
              <FilterControls
                t={t}
                region={region}
                setRegion={(v) => {
                  setRegion(v);
                  setPage(1);
                }}
                daysRange={daysRange}
                setDaysRange={(v) => {
                  setDaysRange(v);
                  setPage(1);
                }}
                selectedTypes={selectedTypes}
                toggleType={toggleType}
                onReset={resetFilters}
              />
            </div>
          </aside>

          {/* Main column */}
          <main className="flex-1 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('plans.searchPlaceholder')}
                  className="pl-9"
                />
              </div>

              <div className="flex items-center gap-2">
                <Select
                  value={sort}
                  onValueChange={(v) => {
                    setSort(v as typeof sort);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SORT_KEYS.map(({ key, tk }) => (
                      <SelectItem key={key} value={key}>{t(tk)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Mobile filter trigger */}
                <Sheet>
                  <SheetTrigger asChild>
                    <Button variant="outline" size="icon" className="lg:hidden relative">
                      <Filter className="h-4 w-4" />
                      {activeFilterCount > 0 && (
                        <Badge className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center">
                          {activeFilterCount}
                        </Badge>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-80 overflow-auto">
                    <SheetHeader className="mb-4">
                      <SheetTitle>{t('plans.filters')}</SheetTitle>
                    </SheetHeader>
                    <FilterControls
                      t={t}
                      region={region}
                      setRegion={(v) => {
                        setRegion(v);
                        setPage(1);
                      }}
                      daysRange={daysRange}
                      setDaysRange={(v) => {
                        setDaysRange(v);
                        setPage(1);
                      }}
                      selectedTypes={selectedTypes}
                      toggleType={toggleType}
                      onReset={resetFilters}
                    />
                  </SheetContent>
                </Sheet>
              </div>
            </div>

            {/* Active filter chips */}
            {(region || selectedTypes.length > 0 || daysRange[0] !== 1 || daysRange[1] !== 14) && (
              <div className="flex flex-wrap gap-2 mb-4">
                {region && (
                  <Badge variant="secondary" className="gap-1">
                    {region}
                    <button onClick={() => setRegion("")} className="ml-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                )}
                {(daysRange[0] !== 1 || daysRange[1] !== 14) && (
                  <Badge variant="secondary" className="gap-1">
                    {daysRange[0]}–{daysRange[1] >= 14 ? "14+" : daysRange[1]} {t('days_plural')}
                    <button onClick={() => setDaysRange([1, 14])} className="ml-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                )}
                {selectedTypes.map((typeId) => (
                  <Badge key={typeId} variant="secondary" className="gap-1">
                    {(() => { const o = TYPE_OPTIONS.find((o) => o.id === typeId); return o ? t(o.labelKey) : typeId; })()}
                    <button onClick={() => toggleType(typeId)} className="ml-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
              </div>
            )}

            <div className="text-xs text-muted-foreground mb-3">
              {loading ? t('plans.loading') : (total === 1 ? t('plans.foundOne', { count: total }) : t('plans.found', { count: total }))}
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[4/3] rounded-2xl" />
                ))}
              </div>
            ) : plans.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-muted-foreground">{t('plans.noMatch')}</p>
                <Button variant="outline" onClick={resetFilters} className="mt-4">{t('plans.resetFilters')}</Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {plans.map((p) => <PlanGridCard key={p.id} plan={p} t={t} />)}
                </div>

                {totalPages > 1 && (
                  <div className="mt-8">
                    <Pagination>
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className={page === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                          />
                        </PaginationItem>
                        {Array.from({ length: totalPages }).slice(0, 7).map((_, i) => {
                          const pageNum = i + 1;
                          return (
                            <PaginationItem key={pageNum}>
                              <PaginationLink
                                isActive={pageNum === page}
                                onClick={() => setPage(pageNum)}
                                className="cursor-pointer"
                              >
                                {pageNum}
                              </PaginationLink>
                            </PaginationItem>
                          );
                        })}
                        <PaginationItem>
                          <PaginationNext
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            className={page === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

export default Plans;
