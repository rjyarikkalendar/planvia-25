import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RefreshCw, Database, Globe2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type SyncAction =
  | 'sync-continents'
  | 'sync-countries'
  | 'sync-regions'
  | 'sync-cities'
  | 'sync-all';

interface SyncResult {
  success: boolean;
  count?: number;
  results?: {
    continents: { success: boolean; count: number };
    countries: { success: boolean; count: number };
    regions: { success: boolean; count: number };
    cities: { success: boolean; count: number };
  };
}

interface BulkJobCountry {
  code: string;
  status: 'queued' | 'running' | 'done' | 'error';
  cityCount?: number;
  error?: string;
}

interface BulkJobStatus {
  jobId: string;
  done: boolean;
  total: number;
  completed: number;
  countries: BulkJobCountry[];
}

export const SyncGeodataButton = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [currentAction, setCurrentAction] = useState<string>("");
  const [countryCode, setCountryCode] = useState("");
  const [language, setLanguage] = useState("en");

  // Bulk-sync state
  const [bulkJobId, setBulkJobId] = useState<string | null>(null);
  const [bulkStatus, setBulkStatus] = useState<BulkJobStatus | null>(null);
  const pollRef = useRef<number | null>(null);

  const syncGeodata = async (action: SyncAction) => {
    setIsLoading(true);
    setCurrentAction(action);

    try {
      const { data, error } = await supabase.functions.invoke('sync-geodata', {
        body: {
          action,
          language,
          ...(countryCode && { countryCode: countryCode.toUpperCase() })
        }
      });

      if (error) throw error;

      const result = data as SyncResult;

      if (result.success) {
        if (action === 'sync-all' && result.results) {
          toast.success('All data synced', {
            description: `Continents: ${result.results.continents.count}, Countries: ${result.results.countries.count}, Regions: ${result.results.regions.count}, Cities: ${result.results.cities.count}`,
          });
        } else {
          toast.success(`Sync complete: ${result.count} records`);
        }
      } else {
        toast.error('Sync failed');
      }
    } catch (error) {
      console.error('Sync error:', error);
      toast.error('Sync failed');
    } finally {
      setIsLoading(false);
      setCurrentAction("");
    }
  };


  const REGION_PRESETS: Record<string, { label: string; countries?: string[] }> = {
    europe: { label: 'Europe (all countries)' },
    mena: { label: 'Middle East & Africa', countries: ['AE','QA','EG','JO','MA','TN','ZA','KE','MU','NA'] },
    latam: { label: 'Latin America', countries: ['BR','AR','CL','CO','CU','PE','CR','PA','UY','DO','EC','BO'] },
    asia: { label: 'Asia', countries: ['CN','VN','IN','PH','KH','LA','MM','LK','NP','MN'] },
  };
  const [bulkRegion, setBulkRegion] = useState<string>('europe');

  const startBulkSync = async () => {
    try {
      const preset = REGION_PRESETS[bulkRegion];
      const body: Record<string, unknown> = { action: 'start', language: 'all' };
      if (preset?.countries) body.countries = preset.countries;
      const { data, error } = await supabase.functions.invoke('bulk-sync-cities', { body });
      if (error) throw error;
      if (!data?.jobId) throw new Error(data?.error || 'No available countries');
      setBulkJobId(data.jobId);
      setBulkStatus({ jobId: data.jobId, done: false, total: data.queued || data.total || 0, completed: data.completed || 0, countries: (data.countries || []).map((c: any) => typeof c === 'string' ? { code: c, status: 'queued' as const } : c) });
      toast.success(data.alreadyRunning ? 'Existing sync is still running' : `Sync started: ${data.queued} countries`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not start sync');
    }
  };

  // Poll bulk job status every 5s.
  useEffect(() => {
    if (!bulkJobId) return;
    const tick = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('bulk-sync-cities', {
          body: { action: 'status', jobId: bulkJobId },
        });
        if (error) throw error;
        if (data?.error) {
          // Worker recycled — stop polling.
          if (pollRef.current) window.clearInterval(pollRef.current);
          return;
        }
        setBulkStatus(data as BulkJobStatus);
        if (data?.done) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          const ok = (data.countries as BulkJobCountry[]).filter((c) => c.status === 'done').length;
          const fail = (data.countries as BulkJobCountry[]).filter((c) => c.status === 'error').length;
          toast.success(`Sync finished: ${ok} succeeded, ${fail} failed`);
        }
      } catch (e) {
        console.warn('poll failed', e);
      }
    };
    tick();
    pollRef.current = window.setInterval(tick, 5000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [bulkJobId]);

  const getActionLabel = (action: SyncAction) => {
    switch (action) {
      case 'sync-continents': return 'Continents';
      case 'sync-countries': return 'Countries';
      case 'sync-regions': return 'Regions';
      case 'sync-cities': return 'Cities';
      case 'sync-all': return 'All';
      default: return '';
    }
  };

  const SyncButton = ({ action, variant = "outline" }: { action: SyncAction; variant?: "outline" | "default" }) => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variant} disabled={isLoading} className="gap-2">
          {isLoading && currentAction === action ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Database className="h-4 w-4" />
          )}
          {getActionLabel(action)}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm sync</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to sync: {getActionLabel(action)}?
            {action === 'sync-all' && (
              <span className="block mt-2 font-semibold">This may take several minutes.</span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => syncGeodata(action)}>Continue</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const bulkRunning = bulkStatus && !bulkStatus.done;
  const bulkProgress = bulkStatus
    ? Math.round((bulkStatus.completed / Math.max(bulkStatus.total, 1)) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* --- Manual sync card --- */}
      <div className="flex flex-col gap-4 p-6 border rounded-lg bg-card">
        <h2 className="text-2xl font-bold">Sync</h2>
        <p className="text-sm text-muted-foreground">
          Populate continent, country, region, and city catalogues from Oxilor API
        </p>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="language">Language</Label>
              <Select value={language} onValueChange={setLanguage} disabled={isLoading}>
                <SelectTrigger id="language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="es">Español</SelectItem>
                  <SelectItem value="ru">Русский</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="countryCode">Country code</Label>
              <Input
                id="countryCode"
                placeholder="RU, US, CN..."
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                maxLength={2}
                disabled={isLoading}
              />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Country code for regions and cities. Empty means all countries (slow).
          </p>

          <div className="grid grid-cols-2 gap-3">
            <SyncButton action="sync-continents" />
            <SyncButton action="sync-countries" />
            <SyncButton action="sync-regions" />
            <SyncButton action="sync-cities" />
          </div>

          <div className="pt-2">
            <SyncButton action="sync-all" variant="default" />
          </div>
        </div>
      </div>

      {/* --- Bulk city loader --- */}
      <div className="flex flex-col gap-4 p-6 border rounded-lg bg-card">
        <h2 className="text-2xl font-bold">Load cities</h2>
        <p className="text-sm text-muted-foreground">Loads cities for the selected region in English, Russian, and Spanish. Skips countries with existing cities. Uses Oxilor requests; check your quota first.</p>
        <div className="space-y-2 max-w-xs">
          <Label htmlFor="bulkRegion">Region</Label>
          <Select value={bulkRegion} onValueChange={setBulkRegion} disabled={!!bulkRunning}>
            <SelectTrigger id="bulkRegion">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(REGION_PRESETS).map(([key, p]) => (
                <SelectItem key={key} value={key}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={!!bulkRunning} className="self-start gap-2">
              {bulkRunning ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Globe2 size={16} />}
              {bulkRunning ? 'Syncing...' : 'Load region'}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Load cities in this region?</AlertDialogTitle><AlertDialogDescription>Region: {REGION_PRESETS[bulkRegion]?.label}. Each country will be fetched page by page in three languages. This may take a long time and use your Oxilor quota.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={startBulkSync}>Start</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>



        {bulkStatus && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {bulkStatus.completed} / {bulkStatus.total} countries
              </span>
              <span className="text-muted-foreground">{bulkProgress}%</span>
            </div>
            <Progress value={bulkProgress} />
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-48 overflow-y-auto">
              {bulkStatus.countries.map((c) => (
                <div
                  key={c.code}
                  title={c.error || (c.cityCount != null ? `${c.cityCount} cities` : c.status)}
                  className={`text-center text-xs font-mono px-1.5 py-1 rounded border ${
                    c.status === 'done'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                      : c.status === 'running'
                      ? 'bg-primary/10 border-primary/40 text-primary animate-pulse'
                      : c.status === 'error'
                      ? 'bg-destructive/10 border-destructive/30 text-destructive'
                      : 'bg-muted border-border text-muted-foreground'
                  }`}
                >
                  {c.code}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
