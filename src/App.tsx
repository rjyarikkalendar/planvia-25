
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import Home from './pages/Home';
import Index from './pages/Index';
import Plans from './pages/Plans';
import RouteView from './pages/Route';
import AiPlanner from './pages/AiPlanner';
import Auth from './pages/Auth';
import Verify from './pages/Verify';
import AdminSync from './pages/AdminSync';
import AdminPlans from './pages/AdminPlans';
import AdminTools from './pages/AdminTools';
import Booking from './pages/Booking';
import TripServicePage from './pages/TripServicePage';
import Cashback from './pages/Cashback';
import Profile from './pages/Profile';
import Unsubscribe from './pages/Unsubscribe';
import PaymentResult from './pages/PaymentResult';
import { LanguageProvider } from './i18n';
import { GenerationProgressProvider } from './contexts/GenerationProgressContext';
import { PlaceDetailProvider } from './contexts/PlaceDetailContext';
import PlaceDetailPanel from './components/PlaceDetailPanel';
import AdminGuard from './components/AdminGuard';
import AppStorePromo from "./components/AppStorePromo";
import About from './pages/About';
import Legal from './pages/Legal';
import Subscription from './pages/Subscription';
import ProDashboard from './pages/ProDashboard';
import ProPlanPage from './pages/ProPlanPage';
import { PRO_ENABLED } from './config/pro';
import CookieBanner from './components/CookieBanner';
import PlanTabPage from './pages/PlanTabPage';
import ReleaseNote from './pages/ReleaseNote';
import PageHead from './components/PageHead';
import { ThemeProvider } from 'next-themes';
import SiteAnalytics from './components/SiteAnalytics';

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
          <Routes>
            <Route path="/" element={<><PageHead title="planvia — AI travel trip planner" ogTitle="AI travel trip planner" description="Plan your trip in minutes with AI: day-by-day itineraries, maps and hand-picked places for 100+ destinations." path="/" jsonLd={[
              { "@context": "https://schema.org", "@type": "Organization", "@id": "https://yourplanvia.com/#org", name: "planvia", url: "https://yourplanvia.com/", logo: "https://storage.googleapis.com/gpt-engineer-file-uploads/zwZn5J6ikdSFD7lNsRGPEe42K7I2/uploads/1762777373296-planvia.png", email: "rjyarik@gmail.com" },
              { "@context": "https://schema.org", "@type": "WebSite", "@id": "https://yourplanvia.com/#website", name: "planvia", url: "https://yourplanvia.com/", inLanguage: ["en", "ru", "es", "de"], publisher: { "@id": "https://yourplanvia.com/#org" } },
              { "@context": "https://schema.org", "@type": "WebApplication", name: "planvia AI trip planner", url: "https://yourplanvia.com/ai-planner", applicationCategory: "TravelApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
            ]} /><Home /></>} />
            <Route path="/auth" element={<><PageHead title="Sign in — planvia" description="Sign in to planvia to save your trip plans and access them anywhere." path="/auth" /><Auth /></>} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/plans" element={<><PageHead title="Explore travel plans — planvia" description="Browse ready-made AI trip plans for cities around the world: itineraries, places and routes." path="/plans" /><Plans /></>} />
            <Route path="/plan/:tripId" element={<Index />} />
            {PRO_ENABLED && <Route path="/p/:handle/:tripId" element={<ProPlanPage />} />}
            {PRO_ENABLED && <Route path="/pro" element={<><PageHead title="PlanVia Pro — for creators & travel agencies" description="Personal plan links, analytics, branding and cashback for travel creators and agencies." path="/pro" /><ProDashboard /></>} />}
            <Route path="/concierge/:tripId" element={<PlanTabPage tab="concierge" />} />
            <Route path="/wallet/:tripId" element={<PlanTabPage tab="wallet" />} />
            <Route path="/route/:tripId" element={<RouteView />} />
            <Route path="/route" element={<RouteView />} />
            <Route path="/ai-planner" element={<><PageHead title="AI trip planner — planvia" description="Answer a few questions and get a personalized day-by-day travel itinerary built by AI." path="/ai-planner" /><AiPlanner /></>} />
            <Route path="/booking" element={<><PageHead title="Book flights & hotels — planvia" description="Compare prices and book flights and hotels for your trip." path="/booking" /><Booking /></>} />
            <Route path="/services/:service" element={<TripServicePage />} />
            <Route path="/cashback" element={<Cashback />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/about" element={<><PageHead title="About us — planvia" description="Learn about planvia: the AI-powered travel trip planner that builds personal itineraries in minutes." path="/about" /><About /></>} />
            <Route path="/legal" element={<><PageHead title="Terms & Privacy — planvia" description="planvia terms of service and privacy policy." path="/legal" /><Legal /></>} />
            <Route path="/legal/:section" element={<><PageHead title="Terms & Privacy — planvia" description="planvia terms of service and privacy policy." path="/legal" /><Legal /></>} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/plus" element={<><PageHead title="PlanVia Plus — unlimited AI trip planning" description="PlanVia Plus: unlimited plans, AI concierge, PDF export and offline access." path="/plus" /><Subscription /></>} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/releases" element={<><PageHead title="Release notes — planvia" description="What's new in planvia: product updates and release notes." path="/releases" /><ReleaseNote /></>} />
            <Route path="/releases/:date" element={<ReleaseNote />} />
            <Route path="/payment/success" element={<PaymentResult variant="success" />} />
            <Route path="/payment/failure" element={<PaymentResult variant="failure" />} />
            <Route path="/payment/abandoned" element={<PaymentResult variant="abandoned" />} />
            <Route path="/admin/sync" element={<AdminGuard><AdminSync /></AdminGuard>} />
            <Route path="/admin/tools" element={<AdminGuard><AdminTools /></AdminGuard>} />
            <Route path="/admin/plans" element={<AdminGuard><AdminPlans /></AdminGuard>} />
          </Routes>
          <PlaceDetailPanel />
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
