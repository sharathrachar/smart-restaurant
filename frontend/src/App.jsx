import React, { useState } from 'react';
import Layout from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LiveDataProvider } from './context/LiveDataContext';
import AlertsPage from './pages/AlertsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import CameraMonitoringPage from './pages/CameraMonitoringPage';
import DashboardPage from './pages/DashboardPage';
import FloorPlanPage from './pages/FloorPlanPage';
import LoginPage from './pages/LoginPage';
import QueuePage from './pages/QueuePage';
import SettingsPage from './pages/SettingsPage';
import StaffPage from './pages/StaffPage';

function MainRouter() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090F1E] flex items-center justify-center text-white text-sm font-semibold">
        Loading SmartTable AI...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setCurrentPage} />;
      case 'floor-plan':
        return <FloorPlanPage />;
      case 'camera':
        return <CameraMonitoringPage />;
      case 'alerts':
        return <AlertsPage />;
      case 'queue':
        return <QueuePage />;
      case 'staff':
        return <StaffPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setCurrentPage} />;
    }
  };

  return (
    <LiveDataProvider>
      <Layout currentPage={currentPage} onNavigate={setCurrentPage}>
        {renderPage()}
      </Layout>
    </LiveDataProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainRouter />
    </AuthProvider>
  );
}
