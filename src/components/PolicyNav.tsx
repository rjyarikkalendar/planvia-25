import { NavLink } from "react-router-dom";
import { useLanguage } from "@/i18n";

export type SectionId = "terms" | "privacy" | "cookies" | "refund" | "imprint";

export const POLICY_SECTIONS = [
  { id: "terms", ru: "Условия использования", en: "Terms of Service", es: "Términos de servicio", de: "Nutzungsbedingungen" },
  { id: "privacy", ru: "Политика конфиденциальности", en: "Privacy Policy", es: "Política de privacidad", de: "Datenschutzerklärung" },
  { id: "cookies", ru: "Политика cookies", en: "Cookie Policy", es: "Política de cookies", de: "Cookie-Richtlinie" },
  { id: "refund", ru: "Возвраты", en: "Refund Policy", es: "Política de reembolso", de: "Rückerstattungen" },
  { id: "imprint", ru: "Правовая информация", en: "Imprint", es: "Aviso legal", de: "Impressum" },
  { id: "about", ru: "О нас", en: "About us", es: "Sobre nosotros", de: "Über uns" },
] as const;

export const usePolicyLanguage = () => {
  const { language } = useLanguage();
  return language === "ru" || language === "es" || language === "de" ? language : "en";
};

const PolicyNav = ({ current }: { current: SectionId | "about" }) => {
  const language = usePolicyLanguage();
  return (
    <nav className="space-y-1">
      {POLICY_SECTIONS.map((section) => (
        <NavLink
          key={section.id}
          to={section.id === "about" ? "/about" : `/legal/${section.id}`}
          className={({ isActive }) =>
            `block px-3 py-2 rounded-lg text-sm transition ${
              isActive || section.id === current
                ? "bg-primary/10 text-primary font-medium"
                : "text-muted-foreground hover:bg-muted"
            }`
          }
        >
          {section[language]}
        </NavLink>
      ))}
    </nav>
  );
};

export default PolicyNav;