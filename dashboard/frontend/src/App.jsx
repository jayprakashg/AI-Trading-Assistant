import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { MarketProvider } from './context/MarketContext';
import { SignalMonitorProvider } from './context/SignalMonitorContext';
import HighProbabilityPopup from './components/market/HighProbabilityPopup';
import ErrorBoundary from './components/ErrorBoundary';
import AppLayout from './components/layout/AppLayout';
import Loader from './components/ui/Loader';

/**
 * Lazy-loaded page routes — each page chunk (and its unique vendor deps) is
 * fetched only when the route is first visited. This shrinks the initial
 * bundle and improves first-load performance without changing any behavior.
 */
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Markets = lazy(() => import('./pages/Markets'));
const BuildStrategy = lazy(() => import('./pages/BuildStrategy'));
const Signals = lazy(() => import('./pages/Signals'));
const PaperTrading = lazy(() => import('./pages/PaperTrading'));
const TradeJournal = lazy(() => import('./pages/TradeJournal'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));

function RouteFallback() {
  return (
    <div className="flex items-center justify-center w-full h-full min-h-[60vh]">
      <Loader size={42} />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <MarketProvider>
              <SignalMonitorProvider>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route element={<AppLayout />}>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/markets" element={<Markets />} />
                      <Route path="/build-strategy" element={<BuildStrategy />} />
                      <Route path="/signals" element={<Signals />} />
                      <Route path="/paper-trading" element={<PaperTrading />} />
                      <Route path="/trade-journal" element={<TradeJournal />} />
                      <Route path="/analytics" element={<Analytics />} />
                      <Route path="/settings" element={<Settings />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Route>
                  </Routes>
                </Suspense>
                {/* Global high-probability popup — renders on any page */}
                <HighProbabilityPopup />
              </SignalMonitorProvider>
            </MarketProvider>
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
