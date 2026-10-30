
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from './components/ui/sonner';
import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { LanguageProvider } from './i18n';
import { GenerationProgressProvider } from './contexts/GenerationProgressContext';
import { PlaceDetailProvider, usePlaceDetail } from './contexts/PlaceDetailContext';
import AdminGuard from './components/AdminGuard';
import AppStorePromo from "./components/AppStorePromo";
import { PRO_ENABLED } from './config/pro';
import CookieBanner from './components/CookieBanner';
import PageHead from './components/PageHead';
import { useParams, useLocation } from 'react-router-dom';
import { PAGES, privatePage, releaseNotePage, SITE_URL, BRAND_LINE, LOGO_URL, CONTACT_EMAIL } from './seo/pages';
import { ThemeProvider } from 'next-themes';
import SiteAnalytics from './components/SiteAnalytics';

const Home = lazy(() => import('./pages/Home'));
const Blog = lazy(() => import('./pages/Blog'));
const Index = lazy(() => import('./pages/Index'));
const Plans = lazy(() => import('./pages/Plans'));
const RouteView = lazy(() => import('./pages/Route'));
const AiPlanner = lazy(() => import('./pages/AiPlanner'));
const Auth = lazy(() => import('./pages/Auth'));
const Verify = lazy(() => import('./pages/Verify'));
const AdminSync = lazy(() => import('./pages/AdminSync'));
const AdminPlans = lazy(() => import('./pages/AdminPlans'));
const AdminTools = lazy(() => import('./pages/AdminTools'));
const Booking = lazy(() => import('./pages/Booking'));
const TripServicePage = lazy(() => import('./pages/TripServicePage'));
const Cashback = lazy(() => import('./pages/Cashback'));
const Profile = lazy(() => import('./pages/Profile'));
const Unsubscribe = lazy(() => import('./pages/Unsubscribe'));
const PaymentResult = lazy(() => import('./pages/PaymentResult'));
const About = lazy(() => import('./pages/About'));
const Legal = lazy(() => import('./pages/Legal'));
const Subscription = lazy(() => import('./pages/Subscription'));
const ProDashboard = lazy(() => import('./pages/ProDashboard'));
const ProPlanPage = lazy(() => import('./pages/ProPlanPage'));
const PlanTabPage = lazy(() => import('./pages/PlanTabPage'));
const ReleaseNote = lazy(() => import('./pages/ReleaseNote'));
const NotFound = lazy(() => import('./pages/NotFound'));

function ReleaseNoteWithHead() {
  const { date = '' } = useParams<{ date: string }>();
  return <><PageHead meta={releaseNotePage(date)} /><ReleaseNote /></>;
}

function NotFoundWithHead() {
  const { pathname } = useLocation();
  return <><PageHead meta={privatePage(pathname)} /><NotFound /></>;
}
const PlaceDetailPanel = lazy(() => import('./components/PlaceDetailPanel'));

function DeferredPlaceDetail() {
  const { openPlaceId } = usePlaceDetail();
  return openPlaceId ? <Suspense fallback={null}><PlaceDetailPanel /></Suspense> : null;
}

// Create QueryClient instance with better error handling
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      refetchOnWindowFocus: false,
      retry: 1, // Retry failed requests once
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange={false}>
      <LanguageProvider>
        <GenerationProgressProvider>
        <PlaceDetailProvider>
        <Router>
          <SiteAnalytics />
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-background" role="status" aria-label="Loading"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}>
          <Routes>
            <Route path="/" element={<><PageHead meta={PAGES.home} jsonLd={[
              { "@context": "https://schema.org", "@type": "Organization", "@id": `${SITE_URL}/#org`, name: BRAND_LINE, alternateName: "PlanVIA", url: `${SITE_URL}/`, logo: LOGO_URL, email: CONTACT_EMAIL },
              { "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: BRAND_LINE, alternateName: "PlanVIA", url: `${SITE_URL}/`, inLanguage: ["en", "ru", "es", "de"], publisher: { "@id": `${SITE_URL}/#org` } },
              { "@context": "https://schema.org", "@type": "WebApplication", name: "PlanVIA AI trip planner", url: `${SITE_URL}/ai-planner`, applicationCategory: "TravelApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
            ]} /><Home /></>} />
            <Route path="/auth" element={<><PageHead meta={privatePage("/auth")} /><Auth /></>} />
            <Route path="/verify" element={<><PageHead meta={privatePage("/verify")} /><Verify /></>} />
            <Route path="/plans" element={<><PageHead meta={PAGES.plans} /><Plans /></>} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<Blog />} />
            <Route path="/plan/:tripId" element={<Index />} />
            {PRO_ENABLED && <Route path="/p/:handle/:tripId" element={<ProPlanPage />} />}
            {PRO_ENABLED && <Route path="/pro" element={<><PageHead meta={privatePage("/pro")} /><ProDashboard /></>} />}
            <Route path="/concierge/:tripId" element={<PlanTabPage tab="concierge" />} />
            <Route path="/wallet/:tripId" element={<PlanTabPage tab="wallet" />} />
            <Route path="/route/:tripId" element={<RouteView />} />
            <Route path="/route" element={<><PageHead meta={privatePage("/route")} /><RouteView /></>} />
            <Route path="/ai-planner" element={<><PageHead meta={PAGES.aiPlanner} /><AiPlanner /></>} />
            <Route path="/booking" element={<><PageHead meta={PAGES.booking} /><Booking /></>} />
            <Route path="/services/:service" element={<TripServicePage />} />
            <Route path="/cashback" element={<><PageHead meta={privatePage("/cashback")} /><Cashback /></>} />
            <Route path="/profile" element={<><PageHead meta={privatePage("/profile")} /><Profile /></>} />
            <Route path="/about" element={<><PageHead meta={PAGES.about} /><About /></>} />
            <Route path="/legal" element={<><PageHead meta={PAGES.legal} /><Legal /></>} />
            <Route path="/legal/:section" element={<><PageHead meta={PAGES.legal} /><Legal /></>} />
            <Route path="/subscription" element={<><PageHead meta={privatePage("/subscription")} canonical="/plus" /><Subscription /></>} />
            <Route path="/plus" element={<><PageHead meta={PAGES.plus} /><Subscription /></>} />
            <Route path="/unsubscribe" element={<><PageHead meta={privatePage("/unsubscribe")} /><Unsubscribe /></>} />
            <Route path="/releases" element={<><PageHead meta={PAGES.releases} /><ReleaseNote /></>} />
            <Route path="/releases/:date" element={<ReleaseNoteWithHead />} />
            <Route path="/payment/success" element={<><PageHead meta={privatePage("/payment/success")} /><PaymentResult variant="success" /></>} />
            <Route path="/payment/failure" element={<><PageHead meta={privatePage("/payment/failure")} /><PaymentResult variant="failure" /></>} />
            <Route path="/payment/abandoned" element={<><PageHead meta={privatePage("/payment/abandoned")} /><PaymentResult variant="abandoned" /></>} />
            <Route path="/admin/sync" element={<><PageHead meta={privatePage("/admin/sync")} /><AdminGuard><AdminSync /></AdminGuard></>} />
            <Route path="/admin/tools" element={<><PageHead meta={privatePage("/admin/tools")} /><AdminGuard><AdminTools /></AdminGuard></>} />
            <Route path="/admin/plans" element={<><PageHead meta={privatePage("/admin/plans")} /><AdminGuard><AdminPlans /></AdminGuard></>} />
            <Route path="*" element={<NotFoundWithHead />} />
          </Routes>
          </Suspense>
          <DeferredPlaceDetail />
          <CookieBanner />
          <AppStorePromo />
        </Router>
        <Toaster />
        </PlaceDetailProvider>
        </GenerationProgressProvider>
      </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
