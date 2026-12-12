import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAppStore } from './store/useAppStore';
import { Layout } from './components/Layout';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';

// Code-split secondary routes and heavy chart modules (Recharts) for fast initial Dashboard load
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const VerifyEmailPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.VerifyEmailPage })));
const ForgotResetPasswordPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.ForgotResetPasswordPage }))
);
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const HabitsPage = lazy(() => import('./pages/HabitsPage').then((m) => ({ default: m.HabitsPage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const HealthPage = lazy(() => import('./pages/HealthPage').then((m) => ({ default: m.HealthPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const ReviewPage = lazy(() => import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })));
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })));
const InboxPage = lazy(() => import('./pages/InboxPage').then((m) => ({ default: m.InboxPage })));
const DevOpsPage = lazy(() => import('./pages/DevOpsPage').then((m) => ({ default: m.DevOpsPage })));
const LegalPage = lazy(() => import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const PlannerPage = lazy(() => import('./pages/PlannerPage').then((m) => ({ default: m.PlannerPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20000,
      retry: 1,
    },
  },
});

function PageLoader() {
  return (
    <div className="p-8 space-y-4 animate-pulse" aria-label="Loading page">
      <div className="h-8 w-48 rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="h-48 rounded-2xl bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}

function ProtectedShell() {
  const { accessToken } = useAppStore();
  if (!accessToken) return <Navigate to="/login" replace />;
  return <Layout />;
}

function ModuleGate({ moduleKey, children }: { moduleKey: string; children: React.ReactElement }) {
  const { user } = useAppStore();
  if (user?.role === 'ADMIN' || !user?.allowedModules || user.allowedModules.includes(moduleKey)) {
    return children;
  }
  return (
    <div className="max-w-lg mx-auto my-12 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
      <h2 className="text-lg font-bold">Module Restricted</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Access to the <strong>{moduleKey}</strong> module has been restricted by your administrator.
      </p>
    </div>
  );
}

function RootEntry() {
  const { accessToken } = useAppStore();
  if (!accessToken) return <LandingPage />;
  return <Layout />;
}

export function App() {
  const { theme } = useAppStore();

  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotResetPasswordPage />} />
            <Route path="/reset-password" element={<ForgotResetPasswordPage />} />
            <Route path="/privacy" element={<LegalPage mode="privacy" />} />
            <Route path="/terms" element={<LegalPage mode="terms" />} />
            <Route path="/admin/*" element={<AdminPage />} />

            {/* Public landing page when signed out; Command Center Dashboard when signed in */}
            <Route path="/" element={<RootEntry />}>
              <Route index element={<DashboardPage />} />
            </Route>

            <Route element={<ProtectedShell />}>
              <Route path="planner" element={<ModuleGate moduleKey="dashboard"><PlannerPage /></ModuleGate>} />
              <Route path="goals" element={<ModuleGate moduleKey="goals"><GoalsPage /></ModuleGate>} />
              <Route path="tasks" element={<ModuleGate moduleKey="tasks"><TasksPage /></ModuleGate>} />
              <Route path="habits" element={<ModuleGate moduleKey="habits"><HabitsPage /></ModuleGate>} />
              <Route path="finance" element={<ModuleGate moduleKey="finance"><FinancePage /></ModuleGate>} />
              <Route path="health" element={<ModuleGate moduleKey="health"><HealthPage /></ModuleGate>} />
              <Route path="journal" element={<ModuleGate moduleKey="journal"><JournalPage /></ModuleGate>} />
              <Route path="review" element={<ModuleGate moduleKey="review"><ReviewPage /></ModuleGate>} />
              <Route path="documents" element={<ModuleGate moduleKey="documents"><DocumentsPage /></ModuleGate>} />
              <Route path="insights" element={<ModuleGate moduleKey="insights"><InsightsPage /></ModuleGate>} />
              <Route path="focus" element={<ModuleGate moduleKey="focus"><FocusPage /></ModuleGate>} />
              <Route path="inbox" element={<ModuleGate moduleKey="inbox"><InboxPage /></ModuleGate>} />
              <Route path="devops" element={<ModuleGate moduleKey="devops"><DevOpsPage /></ModuleGate>} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
