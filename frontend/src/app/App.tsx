import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../contexts/AuthContext'
import { useAuth } from '../contexts/useAuth'
import { ThemeProvider } from '../contexts/ThemeContext'
import { ReservationProvider } from '../contexts/ReservationContext'
import { PreferencesProvider } from '../contexts/PreferencesContext'
import { AppShell } from '../components/layout/AppShell'

const LandingPage = lazy(() => import('../pages/LandingPage').then((module) => ({ default: module.LandingPage })))
const AuthPage = lazy(() => import('../pages/AuthPage').then((module) => ({ default: module.AuthPage })))
const DashboardPage = lazy(() => import('../pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const ResourcesPage = lazy(() => import('../pages/ResourcesPage').then((module) => ({ default: module.ResourcesPage })))
const ResourceDetailPage = lazy(() => import('../pages/ResourceDetailPage').then((module) => ({ default: module.ResourceDetailPage })))
const ReservationsPage = lazy(() => import('../pages/ReservationsPage').then((module) => ({ default: module.ReservationsPage })))
const NotificationsPage = lazy(() => import('../pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })))
const SettingsPage = lazy(() => import('../pages/SettingsPage').then((module) => ({ default: module.SettingsPage })))
const ManagementPage = lazy(() => import('../pages/ManagementPage').then((module) => ({ default: module.ManagementPage })))
const ApprovalsPage = lazy(() => import('../pages/ApprovalsPage').then((module) => ({ default: module.ApprovalsPage })))
const LocationsPage = lazy(() => import('../pages/LocationsPage').then((module) => ({ default: module.LocationsPage })))
const AcceptInvitationPage = lazy(() => import('../pages/AcceptInvitationPage').then((module) => ({ default: module.AcceptInvitationPage })))
const AdminOperationsPage = lazy(() => import('../pages/AdminOperationsPage').then((module) => ({ default: module.AdminOperationsPage })))
const CollegeOnboardingPage = lazy(() => import('../pages/CollegeOnboardingPage').then((module) => ({ default: module.CollegeOnboardingPage })))
const CampusAdminInvitationPage = lazy(() => import('../pages/CampusAdminInvitationPage').then((module) => ({ default: module.CampusAdminInvitationPage })))
const PlatformPortalPage = lazy(() => import('../pages/PlatformPortalPage').then((module) => ({ default: module.PlatformPortalPage })))

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return <div className="route-loading" role="status">Checking your campus account…</div>
  return user ? children : <Navigate to="/login" replace />
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return user.role === 'admin' ? children : <Navigate to="/app" replace />
}

function RequireApprovalAccess({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  return user && (user.role === 'admin' || user.role === 'faculty')
    ? children
    : <Navigate to="/app" replace />
}

function ProtectedLayout() {
  return (
    <RequireAuth>
      <AppShell />
    </RequireAuth>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
      <Route path="/accept-campus-admin-invitation" element={<CampusAdminInvitationPage />} />
      <Route path="/college-onboarding" element={<CollegeOnboardingPage />} />
      <Route path="/platform" element={<PlatformPortalPage />} />
      <Route path="/app" element={<ProtectedLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="resources" element={<ResourcesPage />} />
        <Route path="resources/:resourceId" element={<ResourceDetailPage />} />
        <Route path="reservations" element={<ReservationsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route
          path="manage/resources"
          element={<RequireAdmin><ManagementPage mode="resources" /></RequireAdmin>}
        />
        <Route
          path="manage/users"
          element={<RequireAdmin><ManagementPage mode="users" /></RequireAdmin>}
        />
        <Route path="manage/locations" element={<RequireAdmin><LocationsPage /></RequireAdmin>} />
        <Route path="manage/reservations" element={<RequireAdmin><AdminOperationsPage mode="reservations" /></RequireAdmin>} />
        <Route path="manage/audit" element={<RequireAdmin><AdminOperationsPage mode="audit" /></RequireAdmin>} />
        <Route path="manage/notifications" element={<RequireAdmin><AdminOperationsPage mode="notifications" /></RequireAdmin>} />
        <Route path="manage/settings" element={<RequireAdmin><AdminOperationsPage mode="settings" /></RequireAdmin>} />
        <Route path="manage/approvals" element={<RequireApprovalAccess><ApprovalsPage /></RequireApprovalAccess>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ReservationProvider>
          <PreferencesProvider>
            <BrowserRouter>
              <Suspense fallback={<div className="route-loading" role="status">Loading CampusSphere…</div>}>
                <AppRoutes />
              </Suspense>
            </BrowserRouter>
          </PreferencesProvider>
        </ReservationProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
