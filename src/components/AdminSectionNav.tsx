import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

const links = [
  { to: "/admin/plans", label: "Plans & places" },
  { to: "/admin/tools", label: "Tools & analytics" },
  { to: "/admin/sync", label: "City sync" },
];

export const AdminSectionNav = () => (
  <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
    {links.map((l) => (
      <NavLink key={l.to} to={l.to}
        className={({ isActive }) => cn("rounded-md border px-3 py-1.5 text-sm transition-colors",
          isActive ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground hover:bg-muted")}>
        {l.label}
      </NavLink>
    ))}
  </nav>
);
