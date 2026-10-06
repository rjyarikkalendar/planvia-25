import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { ProTier } from "@/config/pro";

/** Returns the signed-in user's Pro tier (creator/agency) or null. Admins count as agency. */
export function usePro() {
  const [state, setState] = useState<{ loading: boolean; tier: ProTier | null; userId: string | null }>({ loading: true, tier: null, userId: null });
  useEffect(() => {
    let alive = true;
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id ?? null;
      if (!uid) { if (alive) setState({ loading: false, tier: null, userId: null }); return; }
      const rpc = (supabase as any).rpc.bind(supabase);
      const [{ data: agency }, { data: creator }] = await Promise.all([
        rpc("has_pro_tier", { _user_id: uid, _tier: "agency" }),
        rpc("has_pro_tier", { _user_id: uid, _tier: "creator" }),
      ]);
      if (alive) setState({ loading: false, userId: uid, tier: agency ? "agency" : creator ? "creator" : null });
    });
    return () => { alive = false; };
  }, []);
  return state;
}
