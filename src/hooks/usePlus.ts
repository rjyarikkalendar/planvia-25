import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Returns true when the signed-in user has an active Planvia Plus subscription (or is admin). */
export function usePlus() {
  const [state, setState] = useState<{ loading: boolean; isPlus: boolean; signedIn: boolean }>({ loading: true, isPlus: false, signedIn: false });
  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id;
      if (!uid) { if (alive) setState({ loading: false, isPlus: false, signedIn: false }); return; }
      const [{ data: plus }, { data: admin }] = await Promise.all([
        (supabase as any).rpc("has_active_subscription", { _user_id: uid }),
        (supabase as any).rpc("has_role", { _user_id: uid, _role: "admin" }),
      ]);
      if (alive) setState({ loading: false, isPlus: !!plus || !!admin, signedIn: true });
    });
    return () => { alive = false; };
  }, []);
  return state;
}
