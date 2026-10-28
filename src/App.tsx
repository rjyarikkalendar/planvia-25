
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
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
import { ThemeProvider } from 'next-themes';
import SiteAnalytics from './components/SiteAnalytics';

const Home = lazy(() => import('./pages/Home'));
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
            <Route path="/" element={<><PageHead title="PlanVIA — AI Trip Planner for Trips With Friends" ogTitle="PlanVIA — AI Trip Planner for Trips With Friends" description="Plan a trip with friends in minutes: AI builds a day-by-day itinerary with maps and real places for 100+ destinations. Free to start." path="/" jsonLd={[
              { "@context": "https://schema.org", "@type": "Organization", "@id": "https://yourplanvia.com/#org", name: "PlanVIA", url: "https://yourplanvia.com/", logo: "https://storage.googleapis.com/gpt-engineer-file-uploads/zwZn5J6ikdSFD7lNsRGPEe42K7I2/uploads/1762777373296-planvia.png", email: "rjyarik@gmail.com" },
              { "@context": "https://schema.org", "@type": "WebSite", "@id": "https://yourplanvia.com/#website", name: "PlanVIA", url: "https://yourplanvia.com/", inLanguage: ["en", "ru", "es", "de"], publisher: { "@id": "https://yourplanvia.com/#org" } },
              { "@context": "https://schema.org", "@type": "WebApplication", name: "PlanVIA AI trip planner", url: "https://yourplanvia.com/ai-planner", applicationCategory: "TravelApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
            ]} /><Home /></>} />
            <Route path="/auth" element={<><PageHead title="Sign in — PlanVIA" description="Sign in to PlanVIA to save your trip plans and access them anywhere." path="/auth" /><Auth /></>} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/plans" element={<><PageHead title="Explore travel plans — PlanVIA" description="Browse ready-made AI trip plans for cities around the world: itineraries, places and routes." path="/plans" /><Plans /></>} />
            <Route path="/plan/:tripId" element={<Index />} />
            {PRO_ENABLED && <Route path="/p/:handle/:tripId" element={<ProPlanPage />} />}
            {PRO_ENABLED && <Route path="/pro" element={<><PageHead title="PlanVIA Pro — for creators & travel agencies" description="Personal plan links, analytics, branding and cashback for travel creators and agencies." path="/pro" /><ProDashboard /></>} />}
            <Route path="/concierge/:tripId" element={<PlanTabPage tab="concierge" />} />
            <Route path="/wallet/:tripId" element={<PlanTabPage tab="wallet" />} />
            <Route path="/route/:tripId" element={<RouteView />} />
            <Route path="/route" element={<RouteView />} />
            <Route path="/ai-planner" element={<><PageHead title="AI trip planner — PlanVIA" description="Answer a few questions and get a personalized day-by-day travel itinerary built by AI." path="/ai-planner" /><AiPlanner /></>} />
            <Route path="/booking" element={<><PageHead title="Book flights & hotels — PlanVIA" description="Compare prices and book flights and hotels for your trip." path="/booking" /><Booking /></>} />
            <Route path="/services/:service" element={<TripServicePage />} />
            <Route path="/cashback" element={<Cashback />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/about" element={<><PageHead title="About us — PlanVIA" description="Learn about PlanVIA: the AI-powered travel trip planner that builds personal itineraries in minutes." path="/about" /><About /></>} />
            <Route path="/legal" element={<><PageHead title="Terms & Privacy — PlanVIA" description="PlanVIA terms of service and privacy policy." path="/legal" /><Legal /></>} />
            <Route path="/legal/:section" element={<><PageHead title="Terms & Privacy — PlanVIA" description="PlanVIA terms of service and privacy policy." path="/legal" /><Legal /></>} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/plus" element={<><PageHead title="PlanVIA Plus — unlimited AI trip planning" description="PlanVIA Plus: unlimited plans, AI concierge, PDF export and offline access." path="/plus" /><Subscription /></>} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/releases" element={<><PageHead title="Release notes — PlanVIA" description="What's new in PlanVIA: product updates and release notes." path="/releases" /><ReleaseNote /></>} />
            <Route path="/releases/:date" element={<ReleaseNote />} />
            <Route path="/payment/success" element={<PaymentResult variant="success" />} />
            <Route path="/payment/failure" element={<PaymentResult variant="failure" />} />
            <Route path="/payment/abandoned" element={<PaymentResult variant="abandoned" />} />
            <Route path="/admin/sync" element={<AdminGuard><AdminSync /></AdminGuard>} />
            <Route path="/admin/tools" element={<AdminGuard><AdminTools /></AdminGuard>} />
            <Route path="/admin/plans" element={<AdminGuard><AdminPlans /></AdminGuard>} />
          </Routes>
          </Suspense>
          <DeferredPlaceDetail />
          <CookieBanner />
          <AppStorePromo />
        </Router>
        <Toaster position="top-center" closeButton richColors />
        </PlaceDetailProvider>
        </GenerationProgressProvider>
      </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
