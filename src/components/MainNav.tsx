import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Sparkles, User, LogIn, LogOut, Menu, X, Home as HomeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { cn } from "@/lib/utils";
import LanguageSelector from "@/components/LanguageSelector";
import ThemeToggle from "@/components/ThemeToggle";
import logoPlus from "@/assets/logo-plus.png.asset.json";
import logoDefault from "@/assets/logo-default.png.asset.json";
import { usePlus } from "@/hooks/usePlus";

const MainNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { isPlus } = usePlus();
  const [user, setUser] = useState<any>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const handleAuthClick = async () => {
    if (user) {
      await supabase.auth.signOut();
      navigate("/");
    } else {
      navigate("/auth");
    }
  };

  const navLinks = [
    { to: "/", label: t("home") || "Home", icon: HomeIcon, exact: true },
    { to: "/ai-planner", label: t("aiPlanner") || "AI Planner", icon: Sparkles },
  ];

  const isActive = (to: string, exact = false) => {
    if (exact) return location.pathname === to;
    return location.pathname.startsWith(to);
  };

  return (
    <header className="sticky top-0 z-[200] bg-card border-b border-border shadow-sm">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 flex-shrink-0">
          <img
            src={isPlus ? logoPlus.url : logoDefault.url}
            alt="PlanVia"
            className="h-8 w-8 object-contain rounded-md"
          />
          <span className="text-xl font-bold text-primary">PlanVia</span>
          {isPlus && (
            <span className="rounded-full bg-warning px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-warning-foreground shadow-sm">
              Plus
            </span>
          )}
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map(({ to, label, icon: Icon, exact }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-colors",
                isActive(to, exact)
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
            >
              {Icon && <Icon className="h-4 w-4" />}
              {label}
            </Link>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <ThemeToggle />
          {/* Desktop Auth Buttons */}
          <div className="hidden md:flex items-center gap-2">
            {user ? (
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-2 rounded-full border-primary text-primary hover:bg-primary hover:text-primary-foreground"
                onClick={() => navigate("/profile")}
              >
                <User className="h-4 w-4" />
                {t("profile") || "Profile"}
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => navigate("/auth")}
                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <LogIn className="h-4 w-4 mr-1" />
                {t("signIn") || "Log In"}
              </Button>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-card border-t border-border px-4 pb-4 space-y-1">
          {navLinks.map(({ to, label, icon: Icon, exact }) => (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                isActive(to, exact)
                  ? "text-primary bg-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
            >
              {Icon && <Icon className="h-4 w-4" />}
              {label}
            </Link>
          ))}
          <div className="pt-2 mt-2 border-t border-border space-y-1">
            {user && (
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                  isActive("/profile")
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}
              >
                <User className="h-4 w-4" />
                {t("profile") || "Profile"}
              </Link>
            )}
            <button
              onClick={() => { handleAuthClick(); setMobileOpen(false); }}
              className="w-full flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            >
              {user ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              {user ? (t("signOut") || "Sign out") : (t("signIn") || "Sign in")}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};

export default MainNav;
