
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import Home from './pages/Home';
import Index from './pages/Index';
import RouteView from './pages/Route';

// Создаем экземпляр QueryClient
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 минут
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/plan/:tripId" element={<Index />} />
          <Route path="/route" element={<RouteView />} />
        </Routes>
      </Router>
      <Toaster position="top-center" closeButton richColors />
    </QueryClientProvider>
  );
}

export default App;
