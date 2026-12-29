import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { AmbientBackground } from './components/ui/AmbientBackground';

const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const AuthCallbackPage = lazy(() =>
  import('./pages/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage }))
);

const OverviewPage = lazy(() =>
  import('./pages/dashboard/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const DocumentsPage = lazy(() =>
  import('./pages/dashboard/DocumentsPage').then((m) => ({ default: m.DocumentsPage }))
);
const AnalysisPage = lazy(() =>
  import('./pages/dashboard/AnalysisPage').then((m) => ({ default: m.AnalysisPage }))
);
const McqGeneratorPage = lazy(() =>
  import('./pages/dashboard/McqGeneratorPage').then((m) => ({ default: m.McqGeneratorPage }))
);
const PracticePage = lazy(() =>
  import('./pages/dashboard/PracticePage').then((m) => ({ default: m.PracticePage }))
);
const MockExamsPage = lazy(() =>
  import('./pages/dashboard/MockExamsPage').then((m) => ({ default: m.MockExamsPage }))
);
const SavedQuestionsPage = lazy(() =>
  import('./pages/dashboard/SavedQuestionsPage').then((m) => ({ default: m.SavedQuestionsPage }))
);
const DownloadsPage = lazy(() =>
  import('./pages/dashboard/DownloadsPage').then((m) => ({ default: m.DownloadsPage }))
);
const PerformancePage = lazy(() =>
  import('./pages/dashboard/PerformancePage').then((m) => ({ default: m.PerformancePage }))
);
const AiToolsPage = lazy(() =>
  import('./pages/dashboard/AiToolsPage').then((m) => ({ default: m.AiToolsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/dashboard/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const PageFallback: React.FC = () => (
  <div className="relative min-h-screen flex items-center justify-center">
    <AmbientBackground />
    <div className="relative z-10 glass-elevated rounded-2xl p-6 flex items-center gap-3">
      <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
      <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
        Loading PrepGenius AI...
      </span>
    </div>
  </div>
);

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <Suspense fallback={<PageFallback />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/auth/callback" element={<AuthCallbackPage />} />

                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute>
                          <DashboardLayout />
                        </ProtectedRoute>
                      }
                    >
                      <Route index element={<OverviewPage />} />
                      <Route path="documents" element={<DocumentsPage />} />
                      <Route path="analysis" element={<AnalysisPage />} />
                      <Route path="mcq-generator" element={<McqGeneratorPage />} />
                      <Route path="practice" element={<PracticePage />} />
                      <Route path="mock-exams" element={<MockExamsPage />} />
                      <Route path="saved" element={<SavedQuestionsPage />} />
                      <Route path="downloads" element={<DownloadsPage />} />
                      <Route path="performance" element={<PerformancePage />} />
                      <Route path="ai-tools" element={<AiToolsPage />} />
                      <Route path="settings" element={<SettingsPage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
