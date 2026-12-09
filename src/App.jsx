import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { ShieldAlert, Compass } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandingProvider } from './context/BrandingContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false },
  },
});
import Layout from './components/Layout';
import { Spinner, EmptyState } from './components/ui';

// Route-level code splitting for instant initial load & zero main-thread stutter
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Employees = lazy(() => import('./pages/Employees'));
const EmployeeDetail = lazy(() => import('./pages/EmployeeDetail'));
const EmployeeForm = lazy(() => import('./pages/EmployeeForm'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Leave = lazy(() => import('./pages/Leave'));
const Payroll = lazy(() => import('./pages/Payroll'));
const Documents = lazy(() => import('./pages/Documents'));
const Policies = lazy(() => import('./pages/Policies'));
const Announcements = lazy(() => import('./pages/Announcements'));
const Assets = lazy(() => import('./pages/Assets'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const MyOnboarding = lazy(() => import('./pages/MyOnboarding'));
const Offboarding = lazy(() => import('./pages/Offboarding'));
const Training = lazy(() => import('./pages/Training'));
const Performance = lazy(() => import('./pages/Performance'));
const ExitProcess = lazy(() => import('./pages/ExitProcess'));
const Reports = lazy(() => import('./pages/Reports'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const DataHealth = lazy(() => import('./pages/DataHealth'));
const Settings = lazy(() => import('./pages/Settings'));
const SalesLeads = lazy(() => import('./pages/SalesLeads'));
const DailyReports = lazy(() => import('./pages/DailyReports'));
const AppointmentLetters = lazy(() => import('./pages/AppointmentLetters'));
const MasterAdmin = lazy(() => import('./pages/MasterAdmin'));
const OrganizationSettings = lazy(() => import('./pages/OrganizationSettings'));
const PayslipBuilder = lazy(() => import('./pages/PayslipBuilder'));
const DocumentBuilder = lazy(() => import('./pages/DocumentBuilder'));
const NotificationCenter = lazy(() => import('./pages/NotificationCenter'));

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <Spinner size="lg" />
    </div>
  );
}

function Forbidden() {
  return (
    <div className="card">
      <EmptyState
        icon={ShieldAlert}
        title="You do not have access to this page"
        description="Your role does not include this module. If you think that is wrong, ask an administrator to review your permissions."
        action={<Link to="/dashboard" className="btn-primary">Back to dashboard</Link>}
      />
    </div>
  );
}

function NotFound() {
  return (
    <div className="card">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you were looking for does not exist or has moved."
        action={<Link to="/dashboard" className="btn-primary">Back to dashboard</Link>}
      />
    </div>
  );
}

function Private({ children, access }) {
  const { user, loading, canAccess, isRouteLocked } = useAuth();
  const location = useLocation();

  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (isRouteLocked(location.pathname)) return <Navigate to="/onboarding/me" replace />;
  return <Layout>{access && !canAccess(access) ? <Forbidden /> : children}</Layout>;
}

function AppRoutes() {
  const { user, loading, isMasterAdmin } = useAuth();
  const homePath = isMasterAdmin ? '/master-admin' : '/dashboard';
  if (loading) return <FullScreenLoader />;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={homePath} replace /> : <Login />} />
      <Route path="/" element={<Navigate to={user ? homePath : '/login'} replace />} />

      <Route path="/dashboard" element={isMasterAdmin ? <Navigate to="/master-admin" replace /> : <Private><Dashboard /></Private>} />
      <Route path="/master-admin" element={<Private access="/master-admin"><MasterAdmin /></Private>} />
      <Route path="/organization-branding" element={<Private access="/organization-branding"><OrganizationSettings /></Private>} />
      <Route path="/payslip-builder" element={<Private access="/payslip-builder"><PayslipBuilder /></Private>} />
      <Route path="/document-builder" element={<Private access="/document-builder"><DocumentBuilder /></Private>} />
      <Route path="/notifications" element={<Private access="/notifications"><NotificationCenter /></Private>} />

      <Route path="/employees" element={<Private access="/employees"><Employees /></Private>} />
      <Route path="/employees/new" element={<Private access="/employees"><EmployeeForm /></Private>} />
      <Route path="/employees/:id" element={<Private><EmployeeDetail /></Private>} />
      <Route path="/employees/:id/edit" element={<Private access="/employees"><EmployeeForm /></Private>} />

      <Route path="/attendance" element={<Private access="/attendance"><Attendance /></Private>} />
      <Route path="/leave" element={<Private access="/leave"><Leave /></Private>} />
      <Route path="/payroll" element={<Private access="/payroll"><Payroll /></Private>} />
      <Route path="/documents" element={<Private access="/documents"><Documents /></Private>} />
      <Route path="/policies" element={<Private access="/policies"><Policies /></Private>} />
      <Route path="/announcements" element={<Private access="/announcements"><Announcements /></Private>} />
      <Route path="/assets" element={<Private access="/assets"><Assets /></Private>} />
      <Route path="/onboarding" element={<Private access="/onboarding"><Onboarding /></Private>} />
      <Route path="/onboarding/me" element={<Private access="/onboarding/me"><MyOnboarding /></Private>} />
      <Route path="/offboarding" element={<Private access="/offboarding"><Offboarding /></Private>} />
      <Route path="/training" element={<Private access="/training"><Training /></Private>} />
      <Route path="/performance" element={<Private access="/performance"><Performance /></Private>} />
      <Route path="/exit" element={<Private access="/exit"><ExitProcess /></Private>} />
      <Route path="/exit-process" element={<Navigate to="/exit" replace />} />
      <Route path="/reports" element={<Private access="/reports"><Reports /></Private>} />
      <Route path="/audit" element={<Private access="/audit"><AuditLogs /></Private>} />
      <Route path="/diagnostics" element={<Private access="/diagnostics"><DataHealth /></Private>} />
      <Route path="/settings" element={<Private access="/settings"><Settings /></Private>} />

      {/* New modules */}
      <Route path="/sales-leads" element={<Private access="/sales-leads"><SalesLeads /></Private>} />
      <Route path="/daily-reports" element={<Private access="/daily-reports"><DailyReports /></Private>} />
      <Route path="/appointment-letters" element={<Private access="/appointment-letters"><AppointmentLetters /></Private>} />

      <Route path="*" element={user ? <Private><NotFound /></Private> : <Navigate to="/login" replace />} />
    </Routes>
  );
}

// Matches vite.config.js's `base` at runtime (e.g. '/' locally, '/hrms/' in
// production — see that file's doc comment for the full "true path"
// deployment reasoning). import.meta.env.BASE_URL always ends with a
// trailing slash; React Router's `basename` expects none (an empty string
// for the root case is equivalent to "no prefix"), hence the strip.
const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, '');

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={routerBasename}>
        <AuthProvider><BrandingProvider>
          <Suspense fallback={<FullScreenLoader />}>
            <AppRoutes />
          </Suspense>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: { fontSize: '0.875rem' },
              success: { iconTheme: { primary: '#4f46e5', secondary: '#fff' } },
            }}
          />
        </BrandingProvider></AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}