import { useEffect, useRef } from 'react';
import { europeanRailWidgetAssets } from '@/config/tripServices';

/** Omio's public search form; bookings take place on Omio. No partner ID is claimed without approval. */
export default function EuropeanRailWidget({ language }: { language: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { stylesheet: cssUrl, script: scriptUrl } = europeanRailWidgetAssets(language);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = cssUrl;
    document.head.appendChild(stylesheet);

    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    // Defer insertion so React StrictMode's effect cleanup cannot load two copies.
    const mountTimer = window.setTimeout(() => document.body.appendChild(script), 0);

    return () => {
      window.clearTimeout(mountTimer);
      script.remove();
      stylesheet.remove();
      container.replaceChildren();
    };
  }, [cssUrl, scriptUrl]);

  return <div ref={containerRef} data-omio-widget="true" data-default-travel-mode="train" className="min-h-44 w-full" />;
}