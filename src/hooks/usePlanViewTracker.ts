import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const STORAGE_KEY = "viewedPlans:v1";

/**
 * Increments the trip plan's views_count once per browser session per plan.
 * Used to power the "popular" sort on /plans.
 */
export const usePlanViewTracker = (planId: string | null | undefined) => {
  const sentRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!planId) return;
    if (sentRef.current.has(planId)) return;

    let viewed: string[] = [];
    try {
      viewed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      viewed = [];
    }
    if (viewed.includes(planId)) {
      sentRef.current.add(planId);
      return;
    }

    sentRef.current.add(planId);
    (async () => {
      const { error } = await supabase.rpc("increment_plan_views", { plan_id: planId });
      if (error) {
        console.warn("[usePlanViewTracker] RPC failed:", error.message);
        return;
      }
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...viewed, planId]));
      } catch {
        /* ignore */
      }
    })();
  }, [planId]);
};
