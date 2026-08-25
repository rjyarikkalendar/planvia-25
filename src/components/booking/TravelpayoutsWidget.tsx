import { useEffect, useRef } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useState } from "react";

interface TravelpayoutsWidgetProps {
  /** Full widget script URL (tp.media / partner.tutu.ru) */
  src: string;
  /** Optional id for the script tag (Tutu widget requires "widScrParams") */
  scriptId?: string;
  /** Minimum height placeholder while the widget iframe loads */
  minHeight?: number;
}

/**
 * Embeds a third-party Travelpayouts-family widget.
 * These widgets are script tags that render an iframe right after their own
 * script element, so we inject the script into a container div on mount and
 * wipe the container on unmount / src change (e.g. language switch).
 */
const TravelpayoutsWidget = ({ src, scriptId, minHeight = 480 }: TravelpayoutsWidgetProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setLoading(true);
    container.innerHTML = "";

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.charset = "utf-8";
    if (scriptId) script.id = scriptId;
    script.onload = () => {
      // The widget iframe is rendered asynchronously after the script loads —
      // hide the skeleton once an iframe actually appears (poll briefly).
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        if (container.querySelector("iframe") || Date.now() - startedAt > 8000) {
          setLoading(false);
          window.clearInterval(timer);
        }
      }, 200);
    };
    script.onerror = () => setLoading(false);

    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [src, scriptId]);

  return (
    <div className="relative w-full overflow-hidden">
      {loading && (
        <div className="absolute inset-0 space-y-3 p-4">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-2/3 rounded-xl" />
        </div>
      )}
      <div ref={containerRef} style={{ minHeight }} className="w-full" />
    </div>
  );
};

export default TravelpayoutsWidget;
