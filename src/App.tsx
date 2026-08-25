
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
import Booking from './pages/Booking';
import Cashback from './pages/Cashback';
import Profile from './pages/Profile';
import Unsubscribe from './pages/Unsubscribe';
import PaymentResult from './pages/PaymentResult';
import { LanguageProvider } from './i18n';
import { GenerationProgressProvider } from './contexts/GenerationProgressContext';
import { PlaceDetailProvider } from './contexts/PlaceDetailContext';
import PlaceDetailPanel from './components/PlaceDetailPanel';
import AdminGuard from './components/AdminGuard';
import About from './pages/About';
import Legal from './pages/Legal';
import Subscription from './pages/Subscription';
import CookieBanner from './components/CookieBanner';
import ReleaseNote from './pages/ReleaseNote';
import PageHead from './components/PageHead';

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
      <LanguageProvider>
        <GenerationProgressProvider>
        <PlaceDetailProvider>
        <Router>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/plan/:tripId" element={<Index />} />
            <Route path="/route/:tripId" element={<RouteView />} />
            <Route path="/route" element={<RouteView />} />
            <Route path="/ai-planner" element={<AiPlanner />} />
            <Route path="/booking" element={<Booking />} />
            <Route path="/cashback" element={<Cashback />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/about" element={<About />} />
            <Route path="/legal" element={<Legal />} />
            <Route path="/legal/:section" element={<Legal />} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/unsubscribe" element={<Unsubscribe />} />
            <Route path="/releases" element={<ReleaseNote />} />
            <Route path="/releases/:date" element={<ReleaseNote />} />
            <Route path="/payment/success" element={<PaymentResult variant="success" />} />
            <Route path="/payment/failure" element={<PaymentResult variant="failure" />} />
            <Route path="/payment/abandoned" element={<PaymentResult variant="abandoned" />} />
            <Route path="/admin/sync" element={<AdminGuard><AdminSync /></AdminGuard>} />
            <Route path="/admin/plans" element={<AdminGuard><AdminPlans /></AdminGuard>} />
          </Routes>
          <PlaceDetailPanel />
          <CookieBanner />
        </Router>
        <Toaster position="top-center" closeButton richColors />
        </PlaceDetailProvider>
        </GenerationProgressProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
