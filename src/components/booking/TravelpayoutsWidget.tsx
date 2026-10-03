import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

interface TravelpayoutsWidgetProps {
  /** Full widget script URL (tp.media / partner.tutu.ru) */
  src: string;
  /** Optional id for the script tag (Tutu widget requires "widScrParams") */
  scriptId?: string;
  /** Optional id for the render container (Tutu renders into getElementById(id)) */
  containerId?: string;
  /** Minimum height placeholder while the widget loads */
  minHeight?: number;
}

/**
 * Embeds a third-party Travelpayouts-family widget.
 * tp.media widgets render a <tp-cascoon> web component (shadow DOM) after
 * their script tag; Tutu renders into a container with a known id.
 * We inject the script into a container div on mount and wipe the container
 * on unmount / src change (e.g. language switch).
 */
const TravelpayoutsWidget = ({ src, scriptId, containerId, minHeight = 480 }: TravelpayoutsWidgetProps) => {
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
    container.appendChild(script);

    // The widget renders asynchronously after the script loads (web component
    // or div, not necessarily an iframe) — poll for any rendered child.
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const rendered = [...container.querySelectorAll("*")].some(
        (el) => el.tagName !== "SCRIPT" && (el.shadowRoot || (el as HTMLElement).offsetHeight > 40)
      );
      if (rendered || Date.now() - startedAt > 12000) {
        setLoading(false);
        window.clearInterval(timer);
      }
    }, 300);

    return () => {
      window.clearInterval(timer);
      container.innerHTML = "";
    };
  }, [src, scriptId]);

  return (
    <div className="relative w-full overflow-visible">
      {loading && (
        <div className="absolute inset-0 space-y-3 p-4 z-10">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-2/3 rounded-xl" />
        </div>
      )}
      <div
        ref={containerRef}
        id={containerId}
        style={loading ? { minHeight } : undefined}
        className="w-full"
      />
    </div>
  );
};

export default TravelpayoutsWidget;
