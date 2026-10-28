import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FileText, Image as ImageIcon, Trash2, Upload, Loader2, Ticket } from "lucide-react";
import Header from "@/components/Header";
import PageHead from "@/components/PageHead";
import { planCity, planTabPage } from "@/seo/pages";
import PlanConcierge from "@/components/PlanConcierge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";

const MAX = 2 * 1024 * 1024;
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

const T = {
  en: { title: "Ticket wallet", sub: "Keep tickets and bookings for this trip — PDF or images, up to 2 MB.", up: "Upload ticket", empty: "No tickets yet", big: "File is larger than 2 MB", type: "Only PDF or images", login: "Sign in to use the wallet", signin: "Sign in", err: "Upload failed" },
  ru: { title: "Кошелёк билетов", sub: "Храните билеты и брони этой поездки — PDF или изображения до 2 МБ.", up: "Загрузить билет", empty: "Билетов пока нет", big: "Файл больше 2 МБ", type: "Только PDF или изображения", login: "Войдите, чтобы пользоваться кошельком", signin: "Войти", err: "Не удалось загрузить" },
  es: { title: "Billetera de billetes", sub: "Guarda billetes y reservas de este viaje — PDF o imágenes, hasta 2 MB.", up: "Subir billete", empty: "Aún no hay billetes", big: "El archivo supera 2 MB", type: "Solo PDF o imágenes", login: "Inicia sesión para usar la billetera", signin: "Iniciar sesión", err: "Error al subir" },
  de: { title: "Ticket-Wallet", sub: "Tickets und Buchungen für diese Reise — PDF oder Bilder, bis 2 MB.", up: "Ticket hochladen", empty: "Noch keine Tickets", big: "Datei größer als 2 MB", type: "Nur PDF oder Bilder", login: "Melde dich an, um die Wallet zu nutzen", signin: "Anmelden", err: "Upload fehlgeschlagen" },
};

type F = { name: string; size: number };

function Wallet({ planId }: { planId: string }) {
  const { language } = useLanguage();
  const t = T[language as keyof typeof T] ?? T.en;
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [files, setFiles] = useState<F[]>([]);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const dir = uid ? `${uid}/${planId}` : "";

  const load = async (d: string) => {
    const { data } = await supabase.storage.from("tickets").list(d, { sortBy: { column: "created_at", order: "desc" } });
    setFiles((data ?? []).filter((f) => f.id).map((f) => ({ name: f.name, size: (f.metadata as any)?.size ?? 0 })));
  };
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? null;
      setUid(id);
      if (id) load(`${id}/${planId}`);
    });
  }, [planId]);

  const upload = async (file?: File) => {
    if (!file) return;
    if (file.size > MAX) return toast.error(t.big);
    if (!TYPES.includes(file.type)) return toast.error(t.type);
    setBusy(true);
    const safe = file.name.replace(/[^\w.\-]+/g, "_");
    const { error } = await supabase.storage.from("tickets").upload(`${dir}/${Date.now()}_${safe}`, file, { contentType: file.type });
    setBusy(false);
    if (ref.current) ref.current.value = "";
    if (error) return toast.error(`${t.err}: ${error.message}`);
    load(dir);
  };
  const open = async (name: string) => {
    const { data } = await supabase.storage.from("tickets").createSignedUrl(`${dir}/${name}`, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  };
  const remove = async (name: string) => {
    await supabase.storage.from("tickets").remove([`${dir}/${name}`]);
    load(dir);
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center"><Ticket className="h-5 w-5 text-primary" /></div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t.title}</h2>
          <p className="text-sm text-muted-foreground">{t.sub}</p>
        </div>
      </div>
      {uid === null ? (
        <div className="text-center py-6 space-y-3">
          <p className="text-sm text-muted-foreground">{t.login}</p>
          <Button asChild><Link to="/auth">{t.signin}</Link></Button>
        </div>
      ) : (
        <>
          <input ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          <Button onClick={() => ref.current?.click()} disabled={busy || !uid} className="mb-4">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{t.up}
          </Button>
          {files.length === 0 ? <p className="text-sm text-muted-foreground">{t.empty}</p> : (
            <ul className="divide-y divide-border">
              {files.map((f) => (
                <li key={f.name} className="flex items-center gap-3 py-2">
                  {f.name.toLowerCase().endsWith(".pdf") ? <FileText className="h-5 w-5 text-primary shrink-0" /> : <ImageIcon className="h-5 w-5 text-primary shrink-0" />}
                  <button className="flex-1 min-w-0 text-left text-sm text-foreground truncate hover:underline" onClick={() => open(f.name)}>{f.name.replace(/^\d+_/, "")}</button>
                  <span className="text-xs text-muted-foreground">{Math.round(f.size / 1024)} KB</span>
                  <Button variant="ghost" size="icon" aria-label="Delete" onClick={() => remove(f.name)}><Trash2 className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export default function PlanTabPage({ tab }: { tab: "concierge" | "wallet" }) {
  const { tripId = "" } = useParams();
  const [name, setName] = useState<string>();
  const [city, setCity] = useState<string>();
  useEffect(() => {
    (supabase as any).from("trip_plans").select("name, location").eq("id", tripId).maybeSingle().then(({ data }: any) => { setName(data?.name); setCity(data?.location?.city); });
  }, [tripId]);
  return (
    <div className="min-h-screen bg-background">
      <PageHead meta={planTabPage(`/${tab}/${tripId}`, planCity(name, city))} />
      <Header title={name} tripId={tripId} />
      <main className="container mx-auto px-4 py-6 max-w-3xl">
        {tab === "concierge" ? <PlanConcierge planId={tripId} /> : <Wallet planId={tripId} />}
      </main>
    </div>
  );
}
