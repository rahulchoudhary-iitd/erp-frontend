/** Everyone who takes part in execution (mirrors the backend's VIEW list). */
export const EXEC_VIEW = [
  'execution.view_all', 'execution.request', 'execution.approve_pm', 'execution.approve_procurement', 'execution.allocate', 'execution.store', 'execution.procure', 'execution.catalog', 'execution.assign',
  'execution.boq_prepare', 'execution.boq_approve', 'execution.view_costs', 'execution.wo_create', 'execution.wo_approve', 'execution.wo_progress', 'execution.configure',
  'execution.site_supervisor', 'execution.project_manager', 'execution.procurement_manager', 'execution.store_manager', 'execution.stores_manage',
];
/** The jobs, each as the older blanket permission or the "Can be a ..." permission. */
export const EXEC_SUPERVISOR = ['execution.request', 'execution.site_supervisor'];
export const EXEC_PM = ['execution.approve_pm', 'execution.project_manager'];
export const EXEC_PROC = ['execution.approve_procurement', 'execution.procurement_manager'];
export const EXEC_STORE = ['execution.store', 'execution.store_manager'];
