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

      const { data, error } = await supabase
        .from("trip_plans")
        .select("id, name, description, access, expires_at, created_at, photos")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching user plans:", error);
        toast.error(isRu ? "Ошибка загрузки планов" : "Error loading plans");
      } else {
        setPlans(data || []);
      }
      setIsLoading(false);
    };

    fetchUserAndPlans();
  }, [navigate, isRu]);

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
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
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
            <div className="space-y-3">
              {plans.map((plan, i) => (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => navigate(`/plan/${plan.id}`)}
                  className="flex items-center gap-4 p-4 bg-card rounded-xl border border-border hover:border-primary/50 cursor-pointer transition-colors"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-muted flex-shrink-0">
                    {plan.photos?.[0] ? (
                      <img src={plan.photos[0]} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <MapPin className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-foreground truncate">{plan.name}</h3>
                    {plan.description && (
                      <p className="text-sm text-muted-foreground truncate">{plan.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(plan.created_at).toLocaleDateString()}
                      </span>
                      {plan.access === "TEMPORARY" && plan.expires_at && (
                        <span className="text-xs text-amber-600 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          {getTimeRemaining(plan.expires_at)}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Profile;
