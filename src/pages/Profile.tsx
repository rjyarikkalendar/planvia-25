import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { MapPin, AlertTriangle, LogOut, User, ShieldCheck, ShieldAlert, Trash2, LifeBuoy, Info, FileText, Sparkles, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import OptimizedImage from '@/components/OptimizedImage';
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

interface UserPlan {
  id: string;
  name: string;
  description: string | null;
  access: string;
  expires_at: string | null;
  created_at: string;
  photos: string[];
  cover_photo: string | null;
}

const Profile = () => {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [plans, setPlans] = useState<UserPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [emailCode, setEmailCode] = useState("");
  const [emailActionLoading, setEmailActionLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const isRu = language === "ru";
  const isEs = language === "es";

  useEffect(() => {
    const fetchUserAndPlans = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/auth");
        return;
      }
      setUser(user);
      const { data: profileRow } = await (supabase as any)
        .from("profiles")
        .select("email_verified,email_verified_at,email_verification_expires_at")
        .eq("id", user.id)
        .maybeSingle();
      setProfile(profileRow || null);

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          navigate("/auth");
          return;
        }

        const response = await fetch(
          `https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-plans/my?lang=${language}`,
          {
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
            },
          }
        );

        if (!response.ok) throw new Error('Failed to fetch plans');
        const result = await response.json();
        setPlans(result.items || []);
      } catch (err) {
        console.error("Error fetching user plans:", err);
        toast.error(isRu ? "Ошибка загрузки планов" : "Error loading plans");
      }
      setIsLoading(false);
    };

    fetchUserAndPlans();
  }, [navigate, isRu, language]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeleteLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/user/delete/${user.id}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) throw new Error(data?.error || "delete_failed");
      toast.success(isRu ? "Аккаунт удалён" : isEs ? "Cuenta eliminada" : "Account deleted");
      await supabase.auth.signOut();
      navigate("/");
    } catch (e: any) {
      console.error("user/delete failed", e);
      toast.error(isRu ? "Не удалось удалить аккаунт" : isEs ? "No se pudo eliminar la cuenta" : "Failed to delete account");
    } finally {
      setDeleteLoading(false);
    }
  };

  const requestEmailCode = async () => {
    setEmailActionLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-email-verification", {
        body: { language },
      });
      if (error) throw error;
      if (!data?.success) throw new Error("send_failed");
      toast.success(isRu ? "Код отправлен на ваш email" : isEs ? "Código enviado a tu email" : "Code sent to your email");
    } catch (e: any) {
      console.error("send-email-verification failed", e);
      toast.error(isRu ? "Не удалось отправить код" : isEs ? "No se pudo enviar el código" : "Failed to send code");
    } finally {
      setEmailActionLoading(false);
    }
  };

  const verifyEmailCode = async () => {
    const code = emailCode.trim();
    if (!/^\d{6}$/.test(code)) {
      toast.error(isRu ? "Введите 6-значный код" : isEs ? "Introduce un código de 6 dígitos" : "Enter a 6-digit code");
      return;
    }
    setEmailActionLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from("profiles")
        .select("email_verification_code,email_verification_expires_at")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data?.email_verification_code || data.email_verification_code !== code) throw new Error("invalid");
      if (data.email_verification_expires_at && new Date(data.email_verification_expires_at).getTime() < Date.now()) throw new Error("expired");
      const { error: updateError } = await (supabase as any)
        .from("profiles")
        .update({ email_verified: true, email_verified_at: new Date().toISOString(), email_verification_code: null, email_verification_expires_at: null })
        .eq("id", user.id);
      if (updateError) throw updateError;
      setProfile((prev: any) => ({ ...(prev || {}), email_verified: true, email_verified_at: new Date().toISOString() }));
      toast.success(isRu ? "Email подтверждён" : isEs ? "Email verificado" : "Email verified");
    } catch (e: any) {
      toast.error(e.message === "expired" ? (isRu ? "Код истёк" : isEs ? "El código expiró" : "Code expired") : (isRu ? "Неверный код" : isEs ? "Código incorrecto" : "Invalid code"));
    } finally {
      setEmailActionLoading(false);
    }
  };

  const getTimeRemaining = (expiresAt: string) => {
    const diff = new Date(expiresAt).getTime() - Date.now();
    if (diff <= 0) return isRu ? "Истёк" : isEs ? "Expirado" : "Expired";
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    if (isRu) return `${hours}ч ${minutes}мин осталось`;
    if (isEs) return `${hours}h ${minutes}min restantes`;
    return `${hours}h ${minutes}m remaining`;
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      <div className="container mx-auto px-4 py-10 max-w-3xl">
        {/* User info */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                {isRu ? "Мой профиль" : isEs ? "Mi perfil" : "My Profile"}
              </h1>
              <p className="text-muted-foreground text-sm">{user?.email}</p>
            </div>
          </div>
          <Button variant="outline" onClick={handleSignOut} className="gap-2">
            <LogOut className="h-4 w-4" />
            {isRu ? "Выйти" : isEs ? "Salir" : "Sign Out"}
          </Button>
        </div>

        <div className="mb-8 rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-start gap-3">
            {profile?.email_verified ? <ShieldCheck className="h-5 w-5 text-primary mt-0.5" /> : <ShieldAlert className="h-5 w-5 text-destructive mt-0.5" />}
            <div className="flex-1">
              <h2 className="font-semibold text-foreground">{isRu ? "Подтверждение email" : isEs ? "Verificación de email" : "Email verification"}</h2>
              <p className="text-sm text-muted-foreground mt-1">
                {profile?.email_verified
                  ? (isRu ? "Ваш email подтверждён." : isEs ? "Tu email está verificado." : "Your email is verified.")
                  : (isRu ? "Подтверждение теперь можно пройти позже из профиля." : isEs ? "Ahora puedes verificarlo más tarde desde el perfil." : "You can now verify it later from your profile.")}
              </p>
            </div>
          </div>
          {!profile?.email_verified && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Button onClick={requestEmailCode} disabled={emailActionLoading} variant="outline">
                {isRu ? "Отправить код" : isEs ? "Enviar código" : "Send code"}
              </Button>
              <Input value={emailCode} onChange={(e) => setEmailCode(e.target.value)} inputMode="numeric" maxLength={6} placeholder={isRu ? "6-значный код" : isEs ? "Código de 6 dígitos" : "6-digit code"} />
              <Button onClick={verifyEmailCode} disabled={emailActionLoading}>
                {isRu ? "Подтвердить" : isEs ? "Verificar" : "Verify"}
              </Button>
            </div>
          )}
        </div>

        {/* My Plans */}
        <div>
          <h2 className="text-xl font-bold text-foreground mb-4">
            {isRu ? "Мои планы" : isEs ? "Mis planes" : "My Plans"}
          </h2>

          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <MapPin className="h-10 w-10 mx-auto mb-3 opacity-40" />
              <p>{isRu ? "У вас пока нет планов" : isEs ? "Aún no tienes planes" : "You don't have any plans yet"}</p>
              <Button className="mt-4" onClick={() => navigate("/ai-planner")}>
                {isRu ? "Создать план" : isEs ? "Crear plan" : "Create a Plan"}
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {plans.map((plan, i) => {
                const planImage = plan.photos?.[0]
                  || "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=800&auto=format&fit=crop";

                return (
                  <motion.div
                    key={plan.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                  >
                    <div
                      onClick={() => navigate(`/plan/${plan.id}`)}
                      className="group block relative aspect-[3/4] rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-shadow cursor-pointer"
                    >
                      <OptimizedImage
                        src={planImage}
                        alt={plan.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-4">
                        <p className="text-white font-semibold text-lg leading-tight">
                          {plan.name}
                        </p>
                        {plan.access === "TEMPORARY" && plan.expires_at ? (
                          <div className="flex items-center gap-1 mt-1.5">
                            <AlertTriangle className="h-3 w-3 text-amber-400" />
                            <span className="text-amber-300 text-xs">{getTimeRemaining(plan.expires_at)}</span>
                          </div>
                        ) : (
                          <span className="text-white/60 text-xs mt-1 block">
                            {new Date(plan.created_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick links: Subscription, Support, About, Legal */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link to="/subscription" className="flex items-center justify-between p-4 bg-card rounded-xl border border-border hover:shadow-sm transition">
            <span className="flex items-center gap-3 text-foreground"><Sparkles className="h-5 w-5 text-primary" />
              {isRu ? "Подписка" : isEs ? "Suscripción" : "Subscription"}
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          <a
            href="mailto:support@yourplanvia.com?subject=Planvia%20Support"
            className="flex items-center justify-between p-4 bg-card rounded-xl border border-border hover:shadow-sm transition"
          >
            <span className="flex items-center gap-3 text-foreground"><LifeBuoy className="h-5 w-5 text-primary" />
              {isRu ? "Поддержка" : isEs ? "Soporte" : "Support"}
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </a>
          <Link to="/about" className="flex items-center justify-between p-4 bg-card rounded-xl border border-border hover:shadow-sm transition">
            <span className="flex items-center gap-3 text-foreground"><Info className="h-5 w-5 text-primary" />
              {isRu ? "О нас" : isEs ? "Sobre nosotros" : "About us"}
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
          <Link to="/legal/terms" className="flex items-center justify-between p-4 bg-card rounded-xl border border-border hover:shadow-sm transition">
            <span className="flex items-center gap-3 text-foreground"><FileText className="h-5 w-5 text-primary" />
              {isRu ? "Документы" : isEs ? "Legal" : "Legal"}
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        </div>

        {/* Delete account */}
        <div className="mt-12 pt-6 border-t border-border flex justify-center">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-destructive gap-2"
                disabled={deleteLoading}
              >
                <Trash2 className="h-4 w-4" />
                {isRu ? "Удалить аккаунт" : isEs ? "Eliminar cuenta" : "Delete account"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {isRu ? "Удалить аккаунт?" : isEs ? "¿Eliminar la cuenta?" : "Delete your account?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {isRu
                    ? "Это действие необратимо. Все ваши планы и данные будут удалены навсегда."
                    : isEs
                    ? "Esta acción es irreversible. Todos tus planes y datos se eliminarán para siempre."
                    : "This action cannot be undone. All your plans and data will be permanently deleted."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>
                  {isRu ? "Отмена" : isEs ? "Cancelar" : "Cancel"}
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDeleteAccount}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {isRu ? "Удалить" : isEs ? "Eliminar" : "Delete"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
};

export default Profile;
