import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Copy, Loader2, Trash2, Wallet, Eye, MousePointerClick, ShoppingBag, Euro } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { usePro } from "@/hooks/usePro";
import { proPlanPath } from "@/config/pro";

type Lang = "en" | "ru" | "es" | "de";
const T = {
  title: { en: "Pro dashboard", ru: "Кабинет Pro", es: "Panel Pro", de: "Pro-Dashboard" },
  upsell: { en: "Pro is for creators and travel agencies: personal plan links, analytics, branding and cashback.", ru: "Pro — для блогеров и турагентств: личные ссылки на планы, аналитика, брендинг и кешбэк.", es: "Pro es para creadores y agencias: enlaces personales, analítica, marca y cashback.", de: "Pro ist für Creator und Reisebüros: persönliche Plan-Links, Analysen, Branding und Cashback." },
  getPro: { en: "Get Pro", ru: "Оформить Pro", es: "Obtener Pro", de: "Pro holen" },
  profile: { en: "Profile", ru: "Профиль", es: "Perfil", de: "Profil" },
  plans: { en: "Plans", ru: "Планы", es: "Planes", de: "Pläne" },
  analytics: { en: "Analytics", ru: "Аналитика", es: "Analítica", de: "Analysen" },
  cashback: { en: "Cashback", ru: "Кешбэк", es: "Cashback", de: "Cashback" },
  clients: { en: "Clients", ru: "Клиенты", es: "Clientes", de: "Kunden" },
  handle: { en: "Handle (used in links)", ru: "Ник (в ссылках)", es: "Usuario (en enlaces)", de: "Handle (in Links)" },
  name: { en: "Display name", ru: "Имя / бренд", es: "Nombre / marca", de: "Name / Marke" },
  bio: { en: "Short bio", ru: "О себе", es: "Biografía", de: "Kurzbio" },
  logo: { en: "Logo URL", ru: "Ссылка на логотип", es: "URL del logo", de: "Logo-URL" },
  color: { en: "Accent color", ru: "Цвет акцента", es: "Color de acento", de: "Akzentfarbe" },
  save: { en: "Save", ru: "Сохранить", es: "Guardar", de: "Speichern" },
  saved: { en: "Saved", ru: "Сохранено", es: "Guardado", de: "Gespeichert" },
  needProfile: { en: "Create your profile first.", ru: "Сначала заполните профиль.", es: "Primero crea tu perfil.", de: "Erstelle zuerst dein Profil." },
  publish: { en: "Publish", ru: "Опубликовать", es: "Publicar", de: "Veröffentlichen" },
  unpublish: { en: "Unpublish", ru: "Снять", es: "Retirar", de: "Zurückziehen" },
  copy: { en: "Copy link", ru: "Копировать ссылку", es: "Copiar enlace", de: "Link kopieren" },
  copied: { en: "Link copied", ru: "Ссылка скопирована", es: "Enlace copiado", de: "Link kopiert" },
  noPlans: { en: "You have no saved plans yet.", ru: "У вас пока нет сохранённых планов.", es: "Aún no tienes planes guardados.", de: "Noch keine gespeicherten Pläne." },
  views: { en: "Views", ru: "Просмотры", es: "Vistas", de: "Aufrufe" },
  clicks: { en: "Partner clicks", ru: "Клики к партнёрам", es: "Clics a socios", de: "Partner-Klicks" },
  purchases: { en: "Purchases", ru: "Покупки", es: "Compras", de: "Käufe" },
  earned: { en: "Cashback earned", ru: "Начислено кешбэка", es: "Cashback ganado", de: "Cashback verdient" },
  plan: { en: "Plan", ru: "План", es: "Plan", de: "Plan" },
  balance: { en: "Available balance", ru: "Доступный баланс", es: "Saldo disponible", de: "Verfügbares Guthaben" },
  pending: { en: "Pending confirmation", ru: "Ожидает подтверждения", es: "Pendiente", de: "Ausstehend" },
  apply: { en: "Use for my subscription", ru: "Оплатить подписку", es: "Usar en mi suscripción", de: "Für Abo verwenden" },
  applied: { en: "Credit applied to your next invoice", ru: "Сумма зачтётся в следующее списание", es: "Crédito aplicado a la próxima factura", de: "Guthaben auf nächste Rechnung angerechnet" },
  cbNote: { en: "You get 50% of our partner commission on purchases made through your links. Balance is added after the partner confirms the purchase and can be spent on your subscription.", ru: "Вы получаете 50% нашей партнёрской комиссии с покупок по вашим ссылкам. Баланс начисляется после подтверждения покупки партнёром и тратится на подписку.", es: "Recibes el 50% de nuestra comisión por compras desde tus enlaces. Se añade tras la confirmación del socio y se usa en tu suscripción.", de: "Du erhältst 50% unserer Partnerprovision für Käufe über deine Links. Gutschrift nach Bestätigung, einlösbar fürs Abo." },
  history: { en: "History", ru: "История", es: "Historial", de: "Verlauf" },
  agencyOnly: { en: "Clients are available on Pro Agency.", ru: "Клиенты доступны на тарифе Pro Agency.", es: "Clientes disponibles en Pro Agency.", de: "Kunden gibt es in Pro Agency." },
  addClient: { en: "Add client", ru: "Добавить клиента", es: "Añadir cliente", de: "Kunde hinzufügen" },
  email: { en: "Email", ru: "Email", es: "Email", de: "E-Mail" },
  notes: { en: "Notes", ru: "Заметки", es: "Notas", de: "Notizen" },
  assign: { en: "Assign plan", ru: "Назначить план", es: "Asignar plan", de: "Plan zuweisen" },
  clientLink: { en: "Client link", ru: "Ссылка для клиента", es: "Enlace del cliente", de: "Kunden-Link" },
  templates: { en: "Tip: publish a plan once and assign it to many clients as a template.", ru: "Совет: опубликуйте план один раз и назначайте его разным клиентам как шаблон.", es: "Consejo: publica un plan y asígnalo a varios clientes como plantilla.", de: "Tipp: Einen Plan veröffentlichen und vielen Kunden als Vorlage zuweisen." },
} as const;

type Profile = { handle: string; display_name: string; bio: string | null; logo_url: string | null; accent_color: string | null };
type MyPlan = { id: string; name: string };
type Client = { id: string; name: string; email: string | null; notes: string | null; trip_plan_ids: string[] };

const db = supabase as any;
const PERIODS = [7, 30, 90] as const;

export default function ProDashboard() {
  const { language } = useLanguage();
  const lang = (["ru", "es", "de"].includes(language) ? language : "en") as Lang;
  const t = (k: keyof typeof T) => T[k][lang];
  const navigate = useNavigate();
  const { loading, tier, userId } = usePro();

  const [profile, setProfile] = useState<Profile>({ handle: "", display_name: "", bio: "", logo_url: "", accent_color: "#E8603C" });
  const [hasProfile, setHasProfile] = useState(false);
  const [plans, setPlans] = useState<MyPlan[]>([]);
  const [published, setPublished] = useState<Set<string>>(new Set());
  const [clicks, setClicks] = useState<any[]>([]);
  const [conversions, setConversions] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [period, setPeriod] = useState<number>(30);
  const [busy, setBusy] = useState(false);
  const [newClient, setNewClient] = useState({ name: "", email: "", notes: "" });

  const load = useCallback(async () => {
    if (!userId) return;
    const { data: { session } } = await supabase.auth.getSession();
    const [prof, pub, cl, cv, lg, cls, myPlans] = await Promise.all([
      db.from("pro_profiles").select("*").eq("user_id", userId).maybeSingle(),
      db.from("pro_published_plans").select("trip_plan_id").eq("user_id", userId),
      db.from("affiliate_clicks").select("kind, trip_plan_id, partner, created_at").order("created_at", { ascending: false }).limit(5000),
      db.from("affiliate_conversions").select("*").order("occurred_at", { ascending: false }),
      db.from("cashback_ledger").select("*").order("created_at", { ascending: false }),
      db.from("agency_clients").select("*").order("created_at", { ascending: false }),
      session ? fetch(`https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/api-plans/my?lang=${language}`, {
        headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      }).then((r) => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })) : { items: [] },
    ]);
    if (prof.data) { setProfile(prof.data); setHasProfile(true); }
    setPublished(new Set((pub.data ?? []).map((r: any) => r.trip_plan_id)));
    setClicks(cl.data ?? []); setConversions(cv.data ?? []); setLedger(lg.data ?? []); setClients(cls.data ?? []);
    setPlans((myPlans.items ?? []).map((p: any) => ({ id: p.id, name: p.name })));
  }, [userId, language]);

  useEffect(() => { load(); }, [load]);

  const since = useMemo(() => Date.now() - period * 86400_000, [period]);
  const stats = useMemo(() => {
    const c = clicks.filter((x) => new Date(x.created_at).getTime() >= since);
    const v = conversions.filter((x) => new Date(x.occurred_at).getTime() >= since && x.status !== "cancelled");
    const perPlan = new Map<string, { views: number; clicks: number }>();
    for (const x of c) {
      if (!x.trip_plan_id) continue;
      const s = perPlan.get(x.trip_plan_id) ?? { views: 0, clicks: 0 };
      if (x.kind === "view") s.views++; else s.clicks++;
      perPlan.set(x.trip_plan_id, s);
    }
    return {
      views: c.filter((x) => x.kind === "view").length,
      clicks: c.filter((x) => x.kind === "click").length,
      purchases: v.length,
      earned: v.reduce((s, x) => s + Number(x.commission_eur) * 0.5, 0),
      perPlan,
    };
  }, [clicks, conversions, since]);

  const balance = ledger.filter((r) => r.status === "confirmed").reduce((s, r) => s + Number(r.amount_eur), 0);
  const pendingSum = ledger.filter((r) => r.status === "pending").reduce((s, r) => s + Number(r.amount_eur), 0);

  const saveProfile = async () => {
    if (!userId) return;
    setBusy(true);
    const row = { ...profile, user_id: userId, handle: profile.handle.trim().toLowerCase() };
    const { error } = await db.from("pro_profiles").upsert(row, { onConflict: "user_id" });
    setBusy(false);
    if (error) return toast.error(error.message);
    setHasProfile(true); toast.success(t("saved"));
  };

  const togglePublish = async (planId: string) => {
    if (!hasProfile) return toast.info(t("needProfile"));
    if (published.has(planId)) {
      await db.from("pro_published_plans").delete().eq("trip_plan_id", planId);
    } else {
      const { error } = await db.from("pro_published_plans").insert({ user_id: userId, trip_plan_id: planId });
      if (error) return toast.error(error.message);
    }
    load();
  };

  const copy = (path: string) => {
    navigator.clipboard.writeText(`${window.location.origin}${path}`);
    toast.success(t("copied"));
  };

  const applyCashback = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("apply-cashback", { body: {} });
    setBusy(false);
    if (error || data?.error) return toast.error(data?.error || error?.message);
    toast.success(t("applied")); load();
  };

  const addClient = async () => {
    if (!newClient.name.trim()) return;
    const { error } = await db.from("agency_clients").insert({
      agency_id: userId, name: newClient.name.trim(), email: newClient.email.trim() || null, notes: newClient.notes.trim() || null,
    });
    if (error) return toast.error(error.message);
    setNewClient({ name: "", email: "", notes: "" }); load();
  };

  const assignPlan = async (c: Client, planId: string) => {
    if (!planId || c.trip_plan_ids.includes(planId)) return;
    await db.from("agency_clients").update({ trip_plan_ids: [...c.trip_plan_ids, planId] }).eq("id", c.id);
    load();
  };

  if (loading) return <div className="min-h-screen bg-background"><MainNav /><div className="flex justify-center py-20"><Loader2 className="animate-spin text-muted-foreground" /></div></div>;

  if (!userId) { navigate("/auth"); return null; }

  if (!tier) {
    return (
      <div className="min-h-screen bg-background"><MainNav />
        <main className="container mx-auto max-w-xl px-4 py-16 text-center space-y-4">
          <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>
          <p className="text-muted-foreground">{t("upsell")}</p>
          <Button asChild size="lg"><Link to="/plus?tier=creator">{t("getPro")}</Link></Button>
        </main>
      </div>
    );
  }

  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id.slice(0, 8);
  const Stat = ({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) => (
    <Card className="p-4"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className="h-4 w-4" />{label}</div><div className="mt-1 text-2xl font-bold text-foreground">{value}</div></Card>
  );

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>
          <Badge variant="secondary">{tier === "agency" ? "Pro Agency" : "Pro Creator"}</Badge>
        </div>

        <Tabs defaultValue={hasProfile ? "analytics" : "profile"}>
          <TabsList className="mb-6 flex w-full flex-wrap h-auto">
            <TabsTrigger value="analytics">{t("analytics")}</TabsTrigger>
            <TabsTrigger value="plans">{t("plans")}</TabsTrigger>
            <TabsTrigger value="cashback">{t("cashback")}</TabsTrigger>
            <TabsTrigger value="clients">{t("clients")}</TabsTrigger>
            <TabsTrigger value="profile">{t("profile")}</TabsTrigger>
          </TabsList>

          <TabsContent value="analytics" className="space-y-4">
            <div className="flex gap-2">
              {PERIODS.map((p) => <Button key={p} size="sm" variant={period === p ? "default" : "outline"} onClick={() => setPeriod(p)}>{p}d</Button>)}
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat icon={Eye} label={t("views")} value={stats.views} />
              <Stat icon={MousePointerClick} label={t("clicks")} value={stats.clicks} />
              <Stat icon={ShoppingBag} label={t("purchases")} value={stats.purchases} />
              <Stat icon={Euro} label={t("earned")} value={`${stats.earned.toFixed(2)} €`} />
            </div>
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted text-muted-foreground"><tr><th className="p-3 text-left">{t("plan")}</th><th className="p-3 text-right">{t("views")}</th><th className="p-3 text-right">{t("clicks")}</th><th className="p-3 text-right">CTR</th></tr></thead>
                <tbody>
                  {[...stats.perPlan.entries()].map(([id, s]) => (
                    <tr key={id} className="border-t border-border"><td className="p-3 text-foreground">{planName(id)}</td><td className="p-3 text-right">{s.views}</td><td className="p-3 text-right">{s.clicks}</td><td className="p-3 text-right">{s.views ? `${((s.clicks / s.views) * 100).toFixed(1)}%` : "—"}</td></tr>
                  ))}
                  {stats.perPlan.size === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">—</td></tr>}
                </tbody>
              </table>
            </Card>
          </TabsContent>

          <TabsContent value="plans" className="space-y-3">
            {!hasProfile && <p className="text-sm text-muted-foreground">{t("needProfile")}</p>}
            {plans.length === 0 && <p className="text-muted-foreground">{t("noPlans")}</p>}
            {plans.map((p) => (
              <Card key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <span className="flex-1 min-w-0 truncate font-medium text-foreground">{p.name}</span>
                {published.has(p.id) && <Button size="sm" variant="outline" onClick={() => copy(proPlanPath(profile.handle, p.id))}><Copy className="mr-1 h-4 w-4" />{t("copy")}</Button>}
                <Button size="sm" variant={published.has(p.id) ? "ghost" : "default"} onClick={() => togglePublish(p.id)}>{published.has(p.id) ? t("unpublish") : t("publish")}</Button>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="cashback" className="space-y-4">
            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-muted-foreground"><Wallet className="h-5 w-5" />{t("balance")}</div>
              <div className="text-4xl font-bold text-foreground">{balance.toFixed(2)} €</div>
              <div className="text-sm text-muted-foreground">{t("pending")}: {pendingSum.toFixed(2)} €</div>
              <Button disabled={busy || balance < 1} onClick={applyCashback}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t("apply")}</Button>
              <p className="text-xs text-muted-foreground">{t("cbNote")}</p>
            </Card>
            <h2 className="font-semibold text-foreground">{t("history")}</h2>
            {ledger.length === 0 ? <p className="text-muted-foreground">—</p> : ledger.map((r) => (
              <div key={r.id} className="flex justify-between border-b border-border py-2 text-sm">
                <span className="text-muted-foreground">{new Date(r.created_at).toLocaleDateString()} · {r.kind} · {r.status}</span>
                <span className={Number(r.amount_eur) >= 0 ? "text-foreground" : "text-muted-foreground"}>{Number(r.amount_eur).toFixed(2)} €</span>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="clients" className="space-y-4">
            {tier !== "agency" ? (
              <div className="space-y-3 text-center py-8"><p className="text-muted-foreground">{t("agencyOnly")}</p><Button asChild><Link to="/plus?tier=agency">Pro Agency</Link></Button></div>
            ) : (
              <>
                <Card className="grid gap-2 p-4 md:grid-cols-3">
                  <Input placeholder={t("name")} value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} maxLength={120} />
                  <Input placeholder={t("email")} type="email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} maxLength={255} />
                  <Input placeholder={t("notes")} value={newClient.notes} onChange={(e) => setNewClient({ ...newClient, notes: e.target.value })} maxLength={2000} />
                  <Button className="md:col-span-3" onClick={addClient}>{t("addClient")}</Button>
                </Card>
                <p className="text-xs text-muted-foreground">{t("templates")}</p>
                {clients.map((c) => (
                  <Card key={c.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div><div className="font-medium text-foreground">{c.name}</div><div className="text-sm text-muted-foreground">{c.email}{c.notes ? ` · ${c.notes}` : ""}</div></div>
                      <Button size="icon" variant="ghost" aria-label="Delete" onClick={async () => { await db.from("agency_clients").delete().eq("id", c.id); load(); }}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                    {c.trip_plan_ids.map((pid) => (
                      <div key={pid} className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="flex-1 truncate">{planName(pid)}</span>
                        {published.has(pid) && <Button size="sm" variant="outline" onClick={() => copy(proPlanPath(profile.handle, pid, c.id))}><Copy className="mr-1 h-4 w-4" />{t("clientLink")}</Button>}
                      </div>
                    ))}
                    <select className="w-full rounded-md border border-input bg-background p-2 text-sm text-foreground" value="" onChange={(e) => assignPlan(c, e.target.value)}>
                      <option value="">{t("assign")}…</option>
                      {plans.filter((p) => published.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Card>
                ))}
              </>
            )}
          </TabsContent>

          <TabsContent value="profile">
            <Card className="space-y-3 p-5">
              <label className="block text-sm text-muted-foreground">{t("handle")}
                <Input value={profile.handle} onChange={(e) => setProfile({ ...profile, handle: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })} maxLength={30} />
              </label>
              <label className="block text-sm text-muted-foreground">{t("name")}
                <Input value={profile.display_name} onChange={(e) => setProfile({ ...profile, display_name: e.target.value })} maxLength={80} />
              </label>
              <label className="block text-sm text-muted-foreground">{t("bio")}
                <Textarea value={profile.bio ?? ""} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} maxLength={300} />
              </label>
              <label className="block text-sm text-muted-foreground">{t("logo")}
                <Input value={profile.logo_url ?? ""} onChange={(e) => setProfile({ ...profile, logo_url: e.target.value })} placeholder="https://" />
              </label>
              <label className="flex items-center gap-3 text-sm text-muted-foreground">{t("color")}
                <input type="color" value={profile.accent_color ?? "#E8603C"} onChange={(e) => setProfile({ ...profile, accent_color: e.target.value })} className="h-9 w-14 rounded border border-input bg-background" />
              </label>
              <Button disabled={busy || profile.handle.length < 3 || !profile.display_name.trim()} onClick={saveProfile}>{t("save")}</Button>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
