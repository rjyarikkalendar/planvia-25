import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type Plan = { id: string; months: number; price_cents: number; ios_product_id: string | null; is_default: boolean; is_active: boolean };
type Feature = { id: string; sort_order: number; text: Record<string, string>; platforms: string[]; is_active: boolean };
type Limit = { key: string; value: number; description: string | null };
const LANGS = ["en", "ru", "es", "de"] as const;

// Admin editor for subscription prices, features and limits (read by web and iOS APIs).
export function SubscriptionCatalogCard() {
  const db = supabase as any;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [limits, setLimits] = useState<Limit[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [p, f, l] = await Promise.all([
      db.from("subscription_plans").select("*").order("sort_order"),
      db.from("subscription_features").select("*").order("sort_order"),
      db.from("app_limits").select("*").order("key"),
    ]);
    setPlans(p.data ?? []); setFeatures(f.data ?? []); setLimits(l.data ?? []);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      for (const p of plans) {
        const { error } = await db.from("subscription_plans").update({ price_cents: p.price_cents, ios_product_id: p.ios_product_id || null, is_default: p.is_default, is_active: p.is_active }).eq("id", p.id);
        if (error) throw error;
      }
      for (const f of features) {
        const { error } = await db.from("subscription_features").update({ text: f.text, platforms: f.platforms, is_active: f.is_active, sort_order: f.sort_order }).eq("id", f.id);
        if (error) throw error;
      }
      for (const l of limits) {
        const { error } = await db.from("app_limits").update({ value: l.value }).eq("key", l.key);
        if (error) throw error;
      }
      toast.success("Subscription catalog saved");
      load();
    } catch (e: any) {
      toast.error(e.message || "Save failed");
    } finally { setSaving(false); }
  };

  const addFeature = async () => {
    const { error } = await db.from("subscription_features").insert({ sort_order: features.length + 1, text: { en: "New feature" } });
    if (error) toast.error(error.message); else load();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subscription catalog</CardTitle>
        <CardDescription>Prices, features and limits served to the website and iOS app. Changes apply immediately, no release needed. iOS prices themselves are set in App Store Connect.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <section className="space-y-2">
          <h3 className="font-semibold">Plus plans</h3>
          {plans.map((p, i) => (
            <div key={p.id} className="grid grid-cols-2 gap-2 sm:grid-cols-5 items-center text-sm">
              <span className="font-medium">{p.id} · {p.months} mo</span>
              <label className="flex items-center gap-1">€<Input type="number" step="0.01" value={(p.price_cents / 100).toString()} onChange={(e) => setPlans(plans.map((x, j) => j === i ? { ...x, price_cents: Math.round(Number(e.target.value) * 100) } : x))} /></label>
              <Input placeholder="App Store product ID" value={p.ios_product_id ?? ""} onChange={(e) => setPlans(plans.map((x, j) => j === i ? { ...x, ios_product_id: e.target.value } : x))} />
              <label className="flex items-center gap-2"><input type="radio" name="default-plan" checked={p.is_default} onChange={() => setPlans(plans.map((x, j) => ({ ...x, is_default: j === i })))} />Default</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={p.is_active} onChange={(e) => setPlans(plans.map((x, j) => j === i ? { ...x, is_active: e.target.checked } : x))} />Active</label>
            </div>
          ))}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Features</h3><Button size="sm" variant="outline" onClick={addFeature}>Add feature</Button></div>
          {features.map((f, i) => (
            <div key={f.id} className="space-y-2 rounded-lg border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-4">
                {LANGS.map((lg) => (
                  <Input key={lg} placeholder={lg.toUpperCase()} value={f.text?.[lg] ?? ""} onChange={(e) => setFeatures(features.map((x, j) => j === i ? { ...x, text: { ...x.text, [lg]: e.target.value } } : x))} />
                ))}
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                {(["web", "ios"] as const).map((pl) => (
                  <label key={pl} className="flex items-center gap-2"><input type="checkbox" checked={f.platforms.includes(pl)} onChange={(e) => setFeatures(features.map((x, j) => j === i ? { ...x, platforms: e.target.checked ? [...x.platforms, pl] : x.platforms.filter((y) => y !== pl) } : x))} />{pl === "web" ? "Web" : "iOS"}</label>
                ))}
                <label className="flex items-center gap-2"><input type="checkbox" checked={f.is_active} onChange={(e) => setFeatures(features.map((x, j) => j === i ? { ...x, is_active: e.target.checked } : x))} />Active</label>
              </div>
            </div>
          ))}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">Limits</h3>
          {limits.map((l, i) => (
            <div key={l.key} className="grid grid-cols-[1fr_120px] gap-2 items-center text-sm">
              <span>{l.description || l.key}</span>
              <Input type="number" min={0} value={l.value} onChange={(e) => setLimits(limits.map((x, j) => j === i ? { ...x, value: Number(e.target.value) } : x))} />
            </div>
          ))}
        </section>

        <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save catalog"}</Button>
      </CardContent>
    </Card>
  );
}
