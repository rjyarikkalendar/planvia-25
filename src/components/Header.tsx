
import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/i18n"; 
import { supabase } from "@/integrations/supabase/client";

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
      <div className="container mx-auto px-4 h-16 grid grid-cols-[auto_1fr_auto] items-center gap-2">
        {/* Left: back button + logo */}
        <div className="flex items-center gap-1">
          {showBackButton && (
            <Button
              variant="ghost"
              size="icon"
              className="text-black shrink-0"
              onClick={handleGoBack}
            >
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          <Button
            variant="ghost"
            className="p-0 shrink-0"
            onClick={() => navigate('/')}
          >
            <Logo size="sm" />
          </Button>
        </div>

        {/* Center: title */}
        <div className="min-w-0 flex justify-center">
          {title && (
            <h1 className="text-base sm:text-lg font-medium text-black truncate text-center">
              {title}
            </h1>
          )}
        </div>

        {/* Right: actions */}
        <div className="flex items-center gap-2 justify-end">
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
    </header>
  );
};

export default Header;
