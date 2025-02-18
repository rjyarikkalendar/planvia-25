
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Index from './pages/Index';
import RouteView from './pages/Route';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/route" element={<RouteView />} />
      </Routes>
    </Router>
  );
}

export default App;
