import { useState } from "react";
import { Loader2, UtensilsCrossed, Landmark, Trees, Wine } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useLanguage } from "@/i18n";
import { cn } from "@/lib/utils";

export type PlaceCategory = "gastronomic" | "cultural" | "nature" | "nightlife";

interface AddPlacesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayNumber: number;
  loading?: boolean;
  onConfirm: (categories: PlaceCategory[], count: number) => void;
}

const AddPlacesDialog = ({ open, onOpenChange, dayNumber, loading, onConfirm }: AddPlacesDialogProps) => {
  const { t } = useLanguage();
  const [selected, setSelected] = useState<PlaceCategory[]>([]);
  const [count, setCount] = useState<number>(1);

  const categories: { id: PlaceCategory; icon: typeof UtensilsCrossed; labelKey: string; fallback: string }[] = [
    { id: "gastronomic", icon: UtensilsCrossed, labelKey: "categoryGastronomic", fallback: "Gastronomic" },
    { id: "cultural", icon: Landmark, labelKey: "categoryCultural", fallback: "Cultural" },
    { id: "nature", icon: Trees, labelKey: "categoryNature", fallback: "Nature" },
    { id: "nightlife", icon: Wine, labelKey: "categoryNightlife", fallback: "Nightlife" },
  ];

  const minCount = Math.max(1, selected.length);
  const effectiveCount = Math.max(count, minCount);

  const toggle = (id: PlaceCategory) => {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id];
      if (next.length > count) setCount(next.length);
      return next;
    });
  };

  const handleConfirm = () => {
    onConfirm(selected, effectiveCount);
  };

  const handleOpenChange = (v: boolean) => {
    if (!loading) onOpenChange(v);
    if (!v) {
      setSelected([]);
      setCount(1);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("addPlacesToDay").replace("{day}", String(dayNumber))}
          </DialogTitle>
          <DialogDescription>{t("addPlacesDialogDescription")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div>
            <p className="text-sm font-medium mb-2">{t("placeCategories")}</p>
            <div className="grid grid-cols-2 gap-2">
              {categories.map(({ id, icon: Icon, labelKey, fallback }) => {
                const isActive = selected.includes(id);
                const label = t(labelKey);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggle(id)}
                    disabled={loading}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border p-3 text-sm transition-colors text-left",
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background hover:bg-accent",
                      loading && "opacity-50 cursor-not-allowed"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="font-medium">{label === labelKey ? fallback : label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {t("categoriesHint")}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-medium">{t("placesCount")}</p>
              <span className="text-sm font-semibold text-primary">{effectiveCount}</span>
            </div>
            <Slider
              min={minCount}
              max={5}
              step={1}
              value={[effectiveCount]}
              onValueChange={(v) => setCount(v[0])}
              disabled={loading}
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>{minCount}</span>
              <span>5</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>
            {t("cancel")}
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("adding")}
              </>
            ) : (
              t("add")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AddPlacesDialog;
