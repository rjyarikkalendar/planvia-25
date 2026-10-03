import { useEffect, useRef } from 'react';
import { getServiceLocale } from '@/config/tripServices';

/** Omio's public search form; bookings take place on Omio. No partner ID is claimed without approval. */
export default function EuropeanRailWidget({ language }: { language: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const locale = getServiceLocale(language);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = `https://www.omio.com/gcs-proxy/b2b-nemo-prod/bundle/${locale}/bundle.css`;
    document.head.appendChild(stylesheet);

    const script = document.createElement('script');
    script.src = `https://www.omio.com/gcs-proxy/b2b-nemo-prod/bundle/${locale}/bundle.js`;
    script.async = true;
    document.body.appendChild(script);

    return () => {
      script.remove();
      stylesheet.remove();
      container.replaceChildren();
    };
  }, [locale]);

  return <div ref={containerRef} data-omio-widget="true" data-default-travel-mode="train" className="min-h-44 w-full" />;
}