import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useLanguage } from "@/i18n";
import { useGenerationProgress } from "@/contexts/GenerationProgressContext";

const PHRASE_KEYS = [
  "gen.phrase.bestPlaces",
  "gen.phrase.routeShape",
  "gen.phrase.photoSpots",
  "gen.phrase.localGems",
  "gen.phrase.optimizing",
  "gen.phrase.translating",
  "gen.phrase.fetchingPhotos",
  "gen.phrase.finishing",
];

const PHRASE_INTERVAL_MS = 4000;

interface Props {
  visible: boolean;
}

/**
 * Sticky inline progress strip shown on the plan page after the first batch
 * has rendered, while remaining days continue to stream in.
 */
export const GenerationStickyBar = ({ visible }: Props) => {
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
    return status === "streaming" ? 25 : 10;
  }, [daysGenerated, totalDays, status]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="sticky"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="rounded-xl border border-primary/20 bg-card/90 backdrop-blur-sm shadow-sm p-3 sm:p-4 space-y-2"
        >
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <div className="absolute inset-0 rounded-full bg-primary/20 blur-md animate-pulse" />
              <div className="relative w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-primary" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <AnimatePresence mode="wait">
                <motion.p
                  key={PHRASE_KEYS[phraseIdx]}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25 }}
                  className="text-sm font-medium text-foreground truncate"
                >
                  {t(PHRASE_KEYS[phraseIdx])}
                </motion.p>
              </AnimatePresence>
              <p className="text-xs text-muted-foreground tabular-nums">
                {totalDays > 0
                  ? t("gen.daysProgress")
                      .replace("{done}", String(daysGenerated))
                      .replace("{total}", String(totalDays))
                  : t("gen.preparing")}
              </p>
            </div>
            <span className="text-xs font-semibold text-primary tabular-nums">
              {pct}%
            </span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <motion.div
              className="absolute left-0 top-0 h-full bg-gradient-to-r from-primary to-primary/70 rounded-full"
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
