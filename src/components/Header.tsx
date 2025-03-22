
import { Link, useLocation } from "react-router-dom";
import { ChevronLeft, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import LanguageSelector from "@/components/LanguageSelector";
import { useLanguage } from "@/i18n";

interface HeaderProps {
  title?: string;
  showBackButton?: boolean;
  showSettingsButton?: boolean;
  showTabs?: boolean;
  rightContent?: React.ReactNode;
}

const Header = ({
  title,
  showBackButton = true,
  showSettingsButton = true,
  showTabs = true,
  rightContent,
}: HeaderProps) => {
  const location = useLocation();
  const { t } = useLanguage();

  return (
    <header className="sticky top-0 z-[2000] bg-white shadow-sm">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {showBackButton && (
            <Link to="/">
              <Button variant="ghost" size="icon" className="text-black">
                <ChevronLeft className="h-5 w-5" />
              </Button>
            </Link>
          )}
          {title && (
            <h1 className="text-xl font-medium text-black">
              {title}
            </h1>
          )}
        </div>

        <div className="absolute left-1/2 transform -translate-x-1/2">
          <Logo />
        </div>

        <div className="flex items-center gap-2">
          <LanguageSelector />
          {rightContent}
          {showSettingsButton && (
            <Button variant="ghost" size="icon" className="text-black">
              <Settings2 className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>

      {showTabs && (
        <div className="container mx-auto px-4 pb-3">
          <div className="nav-tabs-list">
            <Link 
              to="/" 
              className={cn(
                "nav-tab",
                location.pathname === "/" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                {t('plan')}
              </Button>
            </Link>
            <Link 
              to="/route" 
              className={cn(
                "nav-tab",
                location.pathname === "/route" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/route" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                {t('route')}
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
