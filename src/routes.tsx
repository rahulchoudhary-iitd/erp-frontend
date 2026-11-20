import { lazy } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Gate, RequireAuth } from '@/components/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { AccountPage, ForgotPasswordPage, LoginPage, SetPasswordPage, SetupPage } from '@/features/auth/pages';
import { Home } from '@/features/dashboard/Home';
import { AuditPage, DepartmentsPage, NotificationsPage, SettingsPage } from '@/features/people/OrgPages';
import { EnterpriseDetailPage, EnterprisesPage, ModuleCatalogPage } from '@/features/platform/pages';
import { EXEC_VIEW } from '@/features/execution/perms';

const PeoplePage = lazy(() => import('@/features/people/PeoplePage'));
const RolesPage = lazy(() => import('@/features/people/RolesPage'));
const MyAttendance = lazy(() => import('@/features/attendance/MyAttendance'));
const TeamAttendance = lazy(() => import('@/features/attendance/TeamAttendance'));
const RegularisationPage = lazy(() => import('@/features/attendance/Regularisation'));
const AttendanceSetup = lazy(() => import('@/features/attendance/AttendanceSetup'));
const Holidays = lazy(() => import('@/features/attendance/Holidays'));
const LeavePage = lazy(() => import('@/features/leave/Leave'));
const LeaveSetup = lazy(() => import('@/features/leave/Leave').then((m) => ({ default: m.LeaveSetup })));
const ProjectsPage = lazy(() => import('@/features/projects/ProjectsPage'));
const ProjectDetail = lazy(() => import('@/features/projects/ProjectDetail'));
const ProjectSetup = lazy(() => import('@/features/projects/ProjectSetup'));
const TimePage = lazy(() => import('@/features/time/Time'));
const TeamTime = lazy(() => import('@/features/time/Time').then((m) => ({ default: m.TeamTime })));
const StockPage = lazy(() => import('@/features/inventory/StockPage'));
const RequestsPage = lazy(() => import('@/features/inventory/RequestsPage'));
const RequestDetail = lazy(() => import('@/features/inventory/RequestDetail'));
const CatalogPage = lazy(() => import('@/features/inventory/CatalogPage'));
const PlantsPage = lazy(() => import('@/features/inventory/PlantsPage'));
const ToolsPage = lazy(() => import('@/features/inventory/ToolsPage'));
const ProcurementPage = lazy(() => import('@/features/procurement/Procurement'));
const VendorsPage = lazy(() => import('@/features/procurement/Procurement').then((m) => ({ default: m.VendorsPage })));
const PoDetail = lazy(() => import('@/features/procurement/Procurement').then((m) => ({ default: m.PoDetail })));
const BillingPage = lazy(() => import('@/features/billing/Billing'));
const InvoiceEditor = lazy(() => import('@/features/billing/Billing').then((m) => ({ default: m.InvoiceEditor })));
const InvoiceView = lazy(() => import('@/features/billing/Billing').then((m) => ({ default: m.InvoiceView })));
const LabourPage = lazy(() => import('@/features/labour/Labour'));
const ReportsPage = lazy(() => import('@/features/reports/Reports'));
const ChatPage = lazy(() => import('@/features/chat/Chat'));
const ContentPage = lazy(() => import('@/features/content/Content'));
const SitesPage = lazy(() => import('@/features/execution/Sites'));
const ExecRequestsPage = lazy(() => import('@/features/execution/Requests'));
const ExecRequestDetail = lazy(() => import('@/features/execution/Requests').then((m) => ({ default: m.ExecRequestDetail })));
const ExecDispatches = lazy(() => import('@/features/execution/Dispatches'));
const ExecStore = lazy(() => import('@/features/execution/Store'));
const ExecPurchases = lazy(() => import('@/features/execution/Purchases'));
const ExecReturns = lazy(() => import('@/features/execution/Returns'));
const ExecSiteDetail = lazy(() => import('@/features/execution/Sites').then((m) => ({ default: m.SiteDetail })));
const ExecTransfers = lazy(() => import('@/features/execution/Transfers'));
const ExecLoans = lazy(() => import('@/features/execution/Loans'));
const ExecPos = lazy(() => import('@/features/execution/Pos'));
const ExecPoDetail = lazy(() => import('@/features/execution/Pos').then((m) => ({ default: m.PoDetail })));
const ExecWorkOrders = lazy(() => import('@/features/execution/WorkOrders'));
const ExecWorkOrderDetail = lazy(() => import('@/features/execution/WorkOrders').then((m) => ({ default: m.WorkOrderDetail })));
const ExecUndelivered = lazy(() => import('@/features/execution/Undelivered'));
const ExecBoqPortfolio = lazy(() => import('@/features/execution/BoqAnalysis'));
const ExecBoqChanges = lazy(() => import('@/features/execution/BoqChanges'));
const ExecSettings = lazy(() => import('@/features/execution/Settings'));
const AllDeliverables = lazy(() => import('@/features/projects/AllDeliverables'));
const TasksPage = lazy(() => import('@/features/tasks/Tasks'));
const TaskSettingsPage = lazy(() => import('@/features/tasks/Tasks').then((m) => ({ default: m.TaskSettingsPage })));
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
          { path: 'chat', element: el(ChatPage, { module: 'chat' }) },
          { path: 'chat/:id', element: el(ChatPage, { module: 'chat' }) },
          { path: 'attendance', element: el(MyAttendance, { module: 'attendance', perms: ['attendance.self', 'attendance.team', 'attendance.view_all'] }) },
          { path: 'attendance/team', element: el(TeamAttendance, { module: 'attendance', perms: ['attendance.team', 'attendance.view_all'] }) },
          { path: 'attendance/regularisation', element: el(RegularisationPage, { module: 'attendance', perms: ['attendance.self', 'attendance.approve'] }) },
          { path: 'attendance/setup', element: el(AttendanceSetup, { module: 'attendance', perms: ['attendance.configure'] }) },
          { path: 'holidays', element: el(Holidays, { module: 'attendance', perms: ['attendance.self', 'holidays.manage'] }) },
          { path: 'leave', element: el(LeavePage, { module: 'leave', perms: ['leave.self', 'leave.approve', 'leave.view_all'] }) },
          { path: 'leave/setup', element: el(LeaveSetup, { module: 'leave', perms: ['leave.configure'] }) },
          { path: 'deliverables', element: el(AllDeliverables, { module: 'projects', perms: ['projects.view_all', 'projects.view_assigned'] }) },
          { path: 'projects', element: el(ProjectsPage, { module: 'projects', perms: ['projects.view_all', 'projects.view_assigned'] }) },
          { path: 'projects/setup', element: el(ProjectSetup, { module: 'projects', perms: ['projects.templates'] }) },
          { path: 'projects/:id', element: el(ProjectDetail, { module: 'projects', perms: ['projects.view_all', 'projects.view_assigned'] }) },
          { path: 'tasks', element: el(TasksPage, { module: 'tasks', perms: ['tasks.use', 'tasks.view_all', 'tasks.manage'] }) },
          { path: 'tasks/settings', element: el(TaskSettingsPage, { module: 'tasks', perms: ['tasks.configure'] }) },
          { path: 'time', element: el(TimePage, { module: 'timetracking', perms: ['time.self'] }) },
          { path: 'time/team', element: el(TeamTime, { module: 'timetracking', perms: ['time.team', 'time.view_all'] }) },
          { path: 'inventory', element: el(StockPage, { module: 'inventory', perms: ['inventory.view', 'inventory.plant_head', 'inventory.store_manager'] }) },
          { path: 'inventory/requests', element: el(RequestsPage, { module: 'inventory', perms: ['inventory.request', 'inventory.approve', 'inventory.issue', 'inventory.receive', 'inventory.approve_return', 'inventory.receive_return', 'inventory.plant_head', 'inventory.store_manager'] }) },
          { path: 'inventory/requests/:id', element: el(RequestDetail, { module: 'inventory', perms: ['inventory.request', 'inventory.approve', 'inventory.issue', 'inventory.receive', 'inventory.approve_return', 'inventory.receive_return', 'inventory.plant_head', 'inventory.store_manager'] }) },
          { path: 'inventory/plants', element: el(PlantsPage, { module: 'inventory', perms: ['inventory.view', 'inventory.plants_manage', 'inventory.assign_plant_roles', 'inventory.assign_store_managers', 'inventory.plant_head', 'inventory.store_manager'] }) },
          { path: 'inventory/tools', element: el(ToolsPage, { module: 'inventory', perms: ['inventory.view', 'inventory.issue', 'inventory.store_manager', 'inventory.request', 'inventory.production_incharge'] }) },
          { path: 'inventory/catalog', element: el(CatalogPage, { module: 'inventory', perms: ['inventory.catalog'] }) },
          { path: 'procurement', element: el(ProcurementPage, { module: 'procurement', perms: ['procurement.view'] }) },
          { path: 'procurement/vendors', element: el(VendorsPage, { module: 'procurement', perms: ['procurement.view', 'procurement.vendors'] }) },
          { path: 'procurement/orders/:id', element: el(PoDetail, { module: 'procurement', perms: ['procurement.view'] }) },
          { path: 'billing', element: el(BillingPage, { module: 'billing', perms: ['billing.view', 'billing.manage', 'billing.view_studio', 'billing.view_furniture', 'billing.view_execution', 'billing.manage_studio', 'billing.manage_furniture', 'billing.manage_execution'] }) },
          { path: 'billing/new', element: el(InvoiceEditor, { module: 'billing', perms: ['billing.manage', 'billing.manage_studio', 'billing.manage_furniture', 'billing.manage_execution'] }) },
          { path: 'billing/:id', element: el(InvoiceView, { module: 'billing', perms: ['billing.view', 'billing.manage', 'billing.view_studio', 'billing.view_furniture', 'billing.view_execution', 'billing.manage_studio', 'billing.manage_furniture', 'billing.manage_execution'] }) },
          { path: 'billing/:id/edit', element: el(InvoiceEditor, { module: 'billing', perms: ['billing.manage', 'billing.manage_studio', 'billing.manage_furniture', 'billing.manage_execution'] }) },
          { path: 'labour', element: el(LabourPage, { module: 'labour', perms: ['labour.view', 'labour.log'] }) },
          { path: 'reports', element: el(ReportsPage, { module: 'costing', perms: ['reports.cost'] }) },
          { path: 'content', element: el(ContentPage, { module: 'content', perms: ['content.view'] }) },
          { path: 'execution', element: el(SitesPage, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/sites/:projectId', element: el(ExecSiteDetail, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/requests', element: el(ExecRequestsPage, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/requests/:id', element: el(ExecRequestDetail, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/dispatches', element: el(ExecDispatches, { module: 'execution', perms: ['execution.request', 'execution.store', 'execution.site_supervisor', 'execution.store_manager'] }) },
          { path: 'execution/store', element: el(ExecStore, { module: 'execution', perms: ['execution.view_all', 'execution.store', 'execution.catalog', 'execution.procure', 'execution.allocate', 'execution.approve_procurement', 'execution.stores_manage', 'execution.assign', 'execution.procurement_manager', 'execution.store_manager'] }) },
          { path: 'execution/purchases', element: el(ExecPurchases, { module: 'execution', perms: ['execution.view_all', 'execution.procure', 'execution.allocate', 'execution.approve_procurement', 'execution.store', 'execution.procurement_manager', 'execution.store_manager'] }) },
          { path: 'execution/returns', element: el(ExecReturns, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/transfers', element: el(ExecTransfers, { module: 'execution', perms: ['execution.approve_pm', 'execution.project_manager'] }) },
          { path: 'execution/loans', element: el(ExecLoans, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/pos', element: el(ExecPos, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/pos/:id', element: el(ExecPoDetail, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/work-orders', element: el(ExecWorkOrders, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/work-orders/:id', element: el(ExecWorkOrderDetail, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/boq-changes', element: el(ExecBoqChanges, { module: 'execution', perms: ['execution.view_all', 'execution.boq_prepare', 'execution.boq_approve', 'execution.view_costs'] }) },
          { path: 'execution/analysis', element: el(ExecBoqPortfolio, { module: 'execution', perms: ['execution.view_costs'] }) },
          { path: 'execution/undelivered', element: el(ExecUndelivered, { module: 'execution', perms: EXEC_VIEW }) },
          { path: 'execution/settings', element: el(ExecSettings, { module: 'execution', perms: ['execution.configure'] }) },
          { path: 'platform/enterprises', element: el(EnterprisesPage, { superOnly: true }) },
          { path: 'platform/enterprises/:id', element: el(EnterpriseDetailPage, { superOnly: true }) },
          { path: 'platform/modules', element: el(ModuleCatalogPage, { superOnly: true }) },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
