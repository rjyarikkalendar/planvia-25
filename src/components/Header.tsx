
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/i18n"; 
import { supabase } from "@/integrations/supabase/client";
import { useState, useEffect } from "react";

interface HeaderProps {
  title?: string;
  showBackButton?: boolean;
  showSettingsButton?: boolean;
  showTabs?: boolean;
  rightContent?: React.ReactNode;
  tripId?: string;
  onRouteClick?: () => void;
}

const Header = ({
  title,
  showBackButton = true,
  showSettingsButton = true,
  showTabs = true,
  rightContent,
  tripId,
  onRouteClick,
}: HeaderProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [user, setUser] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleGoBack = () => {
    navigate(-1);
  };

  const handleRouteNavigation = () => {
    if (onRouteClick) {
      onRouteClick();
    } else {
      navigate(tripId ? `/route/${tripId}` : '/route');
    }
  };

  const handleAuthClick = async () => {
    if (user) {
      await supabase.auth.signOut();
      navigate('/');
    } else {
      navigate('/auth');
    }
  };

  return (
    <header className="sticky top-0 z-[100] bg-white shadow-sm">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {showBackButton && (
            <Button 
              variant="ghost" 
              size="icon" 
              className="text-black"
              onClick={handleGoBack}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          {title && (
            <h1 className="text-xl font-medium text-black">
              {title}
            </h1>
          )}
        </div>

        <div className="absolute left-1/2 transform -translate-x-1/2">
          <Button 
            variant="ghost" 
            className="p-0"
            onClick={() => navigate('/')}
          >
            <Logo />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSelector />
          {rightContent}
          <Button 
            variant="ghost" 
            size="icon" 
            className="text-black"
            onClick={handleAuthClick}
          >
            <LogIn className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {showTabs && (
        <div className="container mx-auto px-4 pb-3">
          <div className="nav-tabs-list">
            <Link 
              to={tripId ? `/plan/${tripId}` : "/plan/11111111-1111-1111-1111-111111111111"} 
              className={cn(
                "nav-tab",
                location.pathname.includes("/plan") ? "active" : ""
              )}
            >
              {t('plan')}
            </Link>
            <button
              onClick={handleRouteNavigation}
              className={cn(
                "nav-tab",
                location.pathname.includes("/route") ? "active" : ""
              )}
            >
              {t('route')}
            </button>
          </div>
        </div>
      )}

      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="tripName">{t('tripName')}</Label>
              <Input id="tripName" placeholder={t('enterTripName')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tripDate">{t('tripDate')}</Label>
              <Input id="tripDate" type="date" />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
};

export default Header;
