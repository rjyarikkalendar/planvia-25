import React, { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type GenStatus = "idle" | "pending" | "streaming" | "done" | "failed";

interface ProgressState {
  planId: string | null;
  status: GenStatus;
  daysGenerated: number;
  totalDays: number;
  // Whether the first batch (with photos) has been delivered — used to switch
  // from fullscreen overlay to inline sticky bar.
  firstBatchReady: boolean;
  error: string | null;
  /** Estimated total seconds — used for time-based smoothing of the bar. */
  startedAt: number | null;
}

interface ProgressContextValue extends ProgressState {
  /** Begin tracking a plan. Called from AiPlanner right after request fires. */
  startTracking: (planId: string, totalDaysHint?: number) => void;
  /** Mark first batch ready (called from Index once at least 1 day with photos is loaded). */
  markFirstBatchReady: () => void;
  /** Stop tracking (clear). Called when status reaches done/failed and overlay closes. */
  stopTracking: () => void;
  /**
   * Push a client-side observed progress (e.g. derived from already-loaded
   * places). Only increases counters — never lowers them — so DB lag doesn't
   * make the bar jump backward.
   */
  reportObservedProgress: (daysGenerated: number, totalDays?: number) => void;
}

const initialState: ProgressState = {
  planId: null,
  status: "idle",
  daysGenerated: 0,
  totalDays: 0,
  firstBatchReady: false,
  error: null,
  startedAt: null,
};

const ProgressContext = createContext<ProgressContextValue | undefined>(undefined);

const POLL_MS = 5000;

export const GenerationProgressProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ProgressState>(initialState);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const pollRef = useRef<number | null>(null);

  const cleanupSubs = useCallback(() => {
    if (channelRef.current) {
      try { supabase.removeChannel(channelRef.current); } catch { /* noop */ }
      channelRef.current = null;
    }
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startTracking = useCallback((planId: string, totalDaysHint = 0) => {
    setState({
      planId,
      status: "pending",
      daysGenerated: 0,
      totalDays: totalDaysHint,
      firstBatchReady: false,
      error: null,
      startedAt: Date.now(),
    });
  }, []);

  const markFirstBatchReady = useCallback(() => {
    setState((s) => (s.firstBatchReady ? s : { ...s, firstBatchReady: true }));
  }, []);

  const stopTracking = useCallback(() => {
    cleanupSubs();
    setState(initialState);
  }, [cleanupSubs]);

  const reportObservedProgress = useCallback((daysGenerated: number, totalDays?: number) => {
    setState((s) => {
      if (!s.planId) return s;
      const nextDays = Math.max(s.daysGenerated, daysGenerated);
      const nextTotal = totalDays && totalDays > s.totalDays ? totalDays : s.totalDays;
      if (nextDays === s.daysGenerated && nextTotal === s.totalDays) return s;
      return { ...s, daysGenerated: nextDays, totalDays: nextTotal };
    });
  }, []);

  // Subscribe to Realtime + polling fallback whenever planId changes.
  // Only poll while the plan is actually generating — once status is
  // done/failed we tear down all timers/channels.
  useEffect(() => {
    cleanupSubs();
    const planId = state.planId;
    if (!planId) return;
    if (state.status === "done" || state.status === "failed") return;

    const applyRow = (row: any) => {
      if (!row) return;
      setState((s) => {
        if (s.planId !== row.id) return s;
        const status = (row.generation_status as GenStatus) || s.status;
        return {
          ...s,
          status,
          daysGenerated: typeof row.days_generated === "number" ? row.days_generated : s.daysGenerated,
          totalDays: typeof row.total_days_planned === "number" && row.total_days_planned > 0
            ? row.total_days_planned
            : s.totalDays,
          error: row.generation_error ?? s.error,
        };
      });
    };

    // Initial fetch + polling fallback every 5s
    const fetchOnce = async () => {
      const { data } = await supabase
        .from("trip_plans")
        .select("id, generation_status, days_generated, total_days_planned, generation_error")
        .eq("id", planId)
        .maybeSingle();
      applyRow(data);
    };
    fetchOnce();
    pollRef.current = window.setInterval(fetchOnce, POLL_MS);

    // Realtime subscription on this specific row
    const channel = supabase
      .channel(`plan-progress-${planId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "trip_plans", filter: `id=eq.${planId}` },
        (payload) => applyRow(payload.new),
      )
      .subscribe();
    channelRef.current = channel;

    return () => {
      cleanupSubs();
    };
  }, [state.planId, state.status, cleanupSubs]);

  const value: ProgressContextValue = {
    ...state,
    startTracking,
    markFirstBatchReady,
    stopTracking,
    reportObservedProgress,
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
};

export const useGenerationProgress = () => {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useGenerationProgress must be used inside GenerationProgressProvider");
  return ctx;
};
