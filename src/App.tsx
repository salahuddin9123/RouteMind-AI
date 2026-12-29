import React, { useEffect } from 'react';
import { AppProvider, useApp } from './context';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { RoleSelectorModal } from './components/RoleSelectorModal';
import { parseCampusShareUrl } from './data/campusConfig';

import { DashboardPage } from './pages/DashboardPage';
import { AIPlannerPage } from './pages/AIPlannerPage';
import { LiveMapPage } from './pages/LiveMapPage';
import { RoadIntelligencePage } from './pages/RoadIntelligencePage';
import { FloodRiskPage } from './pages/FloodRiskPage';
import { WeatherPage } from './pages/WeatherPage';
import { SavedRoutesPage } from './pages/SavedRoutesPage';
import { HistoryPage } from './pages/HistoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CampusPage } from './pages/CampusPage';

import { ErrorBoundary } from './components/ErrorBoundary';

function AppContent() {
  const { state, dispatch } = useApp();

  // Handle shared route URL parameters on first load
  useEffect(() => {
    const shared = parseCampusShareUrl();
    if (shared.role) {
      dispatch({ type: 'SET_ROLE', payload: shared.role });
    }
    if (shared.page === 'campus' || shared.from || shared.to || shared.stops || shared.room) {
      dispatch({ type: 'SET_PAGE', payload: 'campus' });
    }
    if (shared.from || shared.to || shared.stops || shared.room || shared.mode) {
      dispatch({
        type: 'SET_ACTIVE_CAMPUS_ROUTE',
        payload: {
          from: shared.from,
          to: shared.to,
          stops: shared.stops,
          mode: shared.mode,
          roomLabel: shared.room,
        },
      });
    }
  }, [dispatch]);

  const renderPage = () => {
    switch (state.activePage) {
      case 'dashboard': return <DashboardPage />;
      case 'planner': return <AIPlannerPage />;
      case 'map': return <LiveMapPage />;
      case 'road-intelligence': return <RoadIntelligencePage />;
      case 'flood-risk': return <FloodRiskPage />;
      case 'weather': return <WeatherPage />;
      case 'saved-routes': return <SavedRoutesPage />;
      case 'history': return <HistoryPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'settings': return <SettingsPage />;
      case 'campus': return <CampusPage />;
      default: return <DashboardPage />;
    }
  };

  return (
    <div className="flex h-screen w-full bg-surface-900 text-white overflow-hidden">
      <RoleSelectorModal />
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 relative overflow-y-auto scroll-area">
          <ErrorBoundary>
            {renderPage()}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary
      fallbackTitle="Application Recovery"
      fallbackMessage="RouteMind AI encountered an unexpected issue. Click below to reload safely."
    >
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
