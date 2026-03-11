import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { MapPin, Clock, AlertTriangle, LogOut, User } from "lucide-react";
import { motion } from "framer-motion";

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
  const [plans, setPlans] = useState<UserPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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
                      <img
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
      </div>
    </div>
  );
};

export default Profile;
