import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import ErrorBoundary from './components/ErrorBoundary';
import AppLayout from './components/layout/AppLayout';
import Dashboard from './pages/Dashboard';
import Markets from './pages/Markets';
import Signals from './pages/Signals';
import PaperTrading from './pages/PaperTrading';
import TradeJournal from './pages/TradeJournal';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import BuildStrategy from './pages/BuildStrategy';

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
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
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
