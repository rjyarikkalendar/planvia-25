import { useEffect, useState, ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_EMAIL = "rjyarik@gmail.com";

interface Props {
  children: ReactNode;
}

export const AdminGuard = ({ children }: Props) => {
  const [state, setState] = useState<"loading" | "allowed" | "denied">("loading");

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      const email = data.user?.email?.toLowerCase();
      setState(email === ADMIN_EMAIL ? "allowed" : "denied");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const email = session?.user?.email?.toLowerCase();
      setState(email === ADMIN_EMAIL ? "allowed" : "denied");
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (state === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading...
      </div>
    );
  }
  if (state === "denied") return <Navigate to="/" replace />;
  return <>{children}</>;
};

export default AdminGuard;
