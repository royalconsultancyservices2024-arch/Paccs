/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { LoginView, PendingActivationView } from './components/LoginView';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { MembersPage } from './pages/MembersPage';
import { LandRecordsPage } from './pages/LandRecordsPage';
import { CultivationPage } from './pages/CultivationPage';
import { ScaleOfFinancePage } from './pages/ScaleOfFinancePage';
import { GuarantorsPage } from './pages/GuarantorsPage';
import { LoanApplicationsPage } from './pages/LoanApplicationsPage';
import { LoanSanctionPage } from './pages/LoanSanctionPage';
import { LoanIssuePage } from './pages/LoanIssuePage';
import { LoanRenewalPage } from './pages/LoanRenewalPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { UsersPage } from './pages/UsersPage';
import { LocationMasterPage } from './pages/LocationMasterPage';
import { SettingsPage } from './pages/SettingsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';

function AdminOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function WorkspaceLoadingScreen() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-8 h-8 border-2 border-emerald-900 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-slate-600 font-medium">{t('app.loading')}</p>
      </div>
    </div>
  );
}

function WorkspaceWithLanguage() {
  const { society } = useData();
  return (
    <LanguageProvider society={society}>
      <HashRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/land-records" element={<LandRecordsPage />} />
            <Route path="/cultivation" element={<CultivationPage />} />
            <Route path="/scale-of-finance" element={<ScaleOfFinancePage />} />
            <Route path="/guarantors" element={<GuarantorsPage />} />
            <Route path="/loan-applications" element={<LoanApplicationsPage />} />
            <Route path="/loan-sanction" element={<LoanSanctionPage />} />
            <Route path="/loan-issue" element={<LoanIssuePage />} />
            <Route path="/loan-renewal" element={<LoanRenewalPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
            <Route
              path="/users"
              element={
                <AdminOnlyRoute>
                  <UsersPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="/locations"
              element={
                <AdminOnlyRoute>
                  <LocationMasterPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <AdminOnlyRoute>
                  <SettingsPage />
                </AdminOnlyRoute>
              }
            />
            <Route
              path="/backup"
              element={
                <AdminOnlyRoute>
                  <BackupRestorePage />
                </AdminOnlyRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </HashRouter>
    </LanguageProvider>
  );
}

function AuthenticatedWorkspace() {
  const { firebaseUser, loading, isActiveStaff } = useAuth();

  if (loading) {
    return (
      <LanguageProvider society={null}>
        <WorkspaceLoadingScreen />
      </LanguageProvider>
    );
  }

  if (!firebaseUser) {
    return (
      <LanguageProvider society={null}>
        <LoginView />
      </LanguageProvider>
    );
  }

  if (!isActiveStaff) {
    return (
      <LanguageProvider society={null}>
        <PendingActivationView />
      </LanguageProvider>
    );
  }

  return (
    <DataProvider>
      <WorkspaceWithLanguage />
    </DataProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AuthenticatedWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
