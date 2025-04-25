
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/i18n"; 
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface HeaderProps {
  title?: string;
  showBackButton?: boolean;
  showSettingsButton?: boolean;
  showTabs?: boolean;
  rightContent?: React.ReactNode;
  tripId?: string; // New prop for trip ID
  onRouteClick?: () => void; // New prop for route click handler
}

const Header = ({
  title,
  showBackButton = true,
  showSettingsButton = true,
  showTabs = true,
  rightContent,
  tripId, // Add the new prop here
  onRouteClick, // Add the new prop here
}: HeaderProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [showSettings, setShowSettings] = useState(false);

  const handleGoBack = () => {
    navigate(-1); // Go back to the previous page in history
  };

  // Modified to use the onRouteClick handler if provided
  const handleRouteNavigation = () => {
    if (onRouteClick) {
      onRouteClick();
    } else {
      // Default navigation if no handler is provided
      navigate(tripId ? `/route/${tripId}` : '/route');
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
          {showSettingsButton && (
            <Button 
              variant="ghost" 
              size="icon" 
              className="text-black"
              onClick={() => setShowSettings(true)}
            >
              <Settings2 className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>

      {showTabs && (
        <div className="container mx-auto px-4 pb-3">
          <div className="nav-tabs-list">
            <Link 
              to={tripId ? `/plan/${tripId}` : "/plan/11111111-1111-1111-1111-111111111111"} 
              className="nav-tab"
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname.includes("/plan") 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                {t('plan')}
              </Button>
            </Link>
            <Button
              variant="link"
              onClick={handleRouteNavigation}
              className={cn(
                "px-0 font-medium no-underline hover:no-underline",
                location.pathname.includes("/route") 
                  ? "text-[#FF7F51]" 
                  : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
              )}
            >
              {t('route')}
            </Button>
          </div>
        </div>
      )}

      {/* Settings Dialog */}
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
