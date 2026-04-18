import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useLanguage } from "@/i18n";
import { useGenerationProgress } from "@/contexts/GenerationProgressContext";

const PHRASE_KEYS = [
  "gen.phrase.scouting",
  "gen.phrase.bestPlaces",
  "gen.phrase.routeShape",
  "gen.phrase.photoSpots",
  "gen.phrase.localGems",
  "gen.phrase.optimizing",
  "gen.phrase.checkingHours",
  "gen.phrase.foodieStops",
  "gen.phrase.crowdFree",
  "gen.phrase.translating",
  "gen.phrase.fetchingPhotos",
  "gen.phrase.finishing",
];

const PHRASE_INTERVAL_MS = 3500;

interface Props {
  /**
   * Show overlay only when active. The component itself decides whether to
   * fade in/out using AnimatePresence.
   */
  visible: boolean;
}

export const GenerationOverlay = ({ visible }: Props) => {
  const { t } = useLanguage();
  const { daysGenerated, totalDays, status } = useGenerationProgress();
  const [phraseIdx, setPhraseIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const iv = window.setInterval(
      () => setPhraseIdx((i) => (i + 1) % PHRASE_KEYS.length),
      PHRASE_INTERVAL_MS,
    );
    return () => window.clearInterval(iv);
  }, [visible]);

  const pct = useMemo(() => {
    if (totalDays > 0) return Math.min(99, Math.round((daysGenerated / totalDays) * 100));
    // Indeterminate-ish pseudo-progress before we know totals: cap at 15%.
    return status === "pending" ? 8 : 15;
  }, [daysGenerated, totalDays, status]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-background/70 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="w-full max-w-sm bg-card border border-border rounded-2xl shadow-2xl p-7 flex flex-col items-center gap-5"
          >
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl animate-pulse" />
              <div className="relative w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                <Sparkles className="h-10 w-10 text-primary" />
              </div>
            </div>

            <div className="text-center w-full space-y-1.5">
              <p className="font-semibold text-foreground text-lg">
                {t("gen.title")}
              </p>
              <AnimatePresence mode="wait">
                <motion.p
                  key={PHRASE_KEYS[phraseIdx]}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3 }}
                  className="text-sm text-muted-foreground min-h-[2.25rem]"
                >
                  {t(PHRASE_KEYS[phraseIdx])}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Progress bar */}
            <div className="w-full space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {totalDays > 0
                    ? t("gen.daysProgress")
                        .replace("{done}", String(daysGenerated))
                        .replace("{total}", String(totalDays))
                    : t("gen.preparing")}
                </span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-secondary">
                <motion.div
                  className="absolute left-0 top-0 h-full bg-gradient-to-r from-primary to-primary/70 rounded-full"
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
