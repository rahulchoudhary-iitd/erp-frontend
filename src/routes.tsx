import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Gate, RequireAuth } from '@/components/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { AccountPage, ForgotPasswordPage, LoginPage, SetPasswordPage, SetupPage } from '@/features/auth/pages';
import { Home } from '@/features/dashboard/Home';
import { AuditPage, DepartmentsPage, NotificationsPage, SettingsPage } from '@/features/people/OrgPages';
import { EnterpriseDetailPage, EnterprisesPage, ModuleCatalogPage } from '@/features/platform/pages';

const PeoplePage = lazy(() => import('@/features/people/PeoplePage'));
const RolesPage = lazy(() => import('@/features/people/RolesPage'));
const MyAttendance = lazy(() => import('@/features/attendance/MyAttendance'));
const TeamAttendance = lazy(() => import('@/features/attendance/TeamAttendance'));
const RegularisationPage = lazy(() => import('@/features/attendance/Regularisation'));
const AttendanceSetup = lazy(() => import('@/features/attendance/AttendanceSetup'));
const Holidays = lazy(() => import('@/features/attendance/Holidays'));
const L = <T extends { default: any }>(f: () => Promise<T>) => lazy(f);
const el = (C: React.ComponentType, gate: Parameters<typeof Gate>[0] extends infer P ? Omit<P & object, 'children'> : never = {}) => <Gate {...(gate as object)}><C /></Gate>;
export { L, el };

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/set-password', element: <SetPasswordPage /> },
  { path: '/setup', element: <SetupPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <Home /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'people', element: el(PeoplePage, { perms: ['users.view', 'users.manage'] }) },
          { path: 'roles', element: el(RolesPage, { perms: ['roles.view', 'roles.manage'] }) },
          { path: 'departments', element: el(DepartmentsPage, { perms: ['departments.manage', 'users.view'] }) },
          { path: 'settings', element: el(SettingsPage, { perms: ['settings.manage'] }) },
          { path: 'audit', element: el(AuditPage, { perms: ['audit.view'] }) },
          { path: 'notifications', element: el(NotificationsPage) },
          { path: 'attendance', element: el(MyAttendance, { module: 'attendance', perms: ['attendance.self', 'attendance.team', 'attendance.view_all'] }) },
          { path: 'attendance/team', element: el(TeamAttendance, { module: 'attendance', perms: ['attendance.team', 'attendance.view_all'] }) },
          { path: 'attendance/regularisation', element: el(RegularisationPage, { module: 'attendance', perms: ['attendance.self', 'attendance.approve'] }) },
          { path: 'attendance/setup', element: el(AttendanceSetup, { module: 'attendance', perms: ['attendance.configure'] }) },
          { path: 'holidays', element: el(Holidays, { module: 'attendance', perms: ['attendance.self', 'holidays.manage'] }) },
          { path: 'platform/enterprises', element: el(EnterprisesPage, { superOnly: true }) },
          { path: 'platform/enterprises/:id', element: el(EnterpriseDetailPage, { superOnly: true }) },
          { path: 'platform/modules', element: el(ModuleCatalogPage, { superOnly: true }) },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
