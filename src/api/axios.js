import axios from 'axios';

/**
 * Shared API client. Auth is cookie based, so every request carries credentials
 * and no token juggling is needed on this side.
 */
function resolveApiBaseUrl(raw) {
  const val = (raw || '').trim().replace(/\/+$/, '');
  if (!val) {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (import.meta.env.PROD && !isLocalHost) {
      return 'https://hrms-backend-production-3147.up.railway.app/api';
    }
    return '/api';
  }
  if (val.startsWith('/')) return val;
  const withScheme = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(withScheme);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = '/api';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return withScheme;
  }
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(import.meta.env.VITE_API_URL),
  withCredentials: true,
});

// Guards a single in-flight "is the session actually gone?" check so that
// e.g. a dashboard's 10 parallel requests all 401ing at once triggers one
// re-check and, at most, one redirect — never a redirect storm.
let sessionCheck = null;

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const url = err.config?.url || '';
    const isAuthProbe = url.includes('/auth/me') || url.includes('/auth/login');

    // 403 = authenticated but not authorized (RBAC). That is never a reason
    // to sign the user out — only a genuinely invalid/expired session (401)
    // on a real endpoint gets here. The initial /auth/me probe and the login
    // call itself handle their own 401s locally (unauthenticated state /
    // invalid-credentials message) and must never trigger this redirect.
    if (status !== 401 || isAuthProbe || window.location.pathname.startsWith('/login')) {
      return Promise.reject(err);
    }

    // A single 401 could in principle be a transient blip, so confirm the
    // session is truly gone with one /auth/me call before disrupting the
    // user — and share that confirmation across every concurrent 401 rather
    // than re-checking (or redirecting) once per failed request.
    if (!sessionCheck) {
      sessionCheck = api.get('/auth/me')
        .catch(() => {
          window.location.href = '/login';
        })
        .finally(() => {
          sessionCheck = null;
        });
    }
    return Promise.reject(err);
  },
);

export default api;

/** Every endpoint returns `{ data, meta? }`; these helpers unwrap that shape. */
export const unwrap = (res) => res?.data?.data;
export const unwrapMeta = (res) => res?.data?.meta;

/** Drops empty filter values so they never reach the query string. */
function clean(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  );
}

export const authAPI = {
  // `config` optionally carries { headers: { 'X-Device-Signal': ... } } — see
  // context/AuthContext.jsx login() and lib/geolocation.js getDeviceSignal().
  login: (data, config) => api.post('/auth/login', data, config),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  changePassword: (data) => api.post('/auth/change-password', data),
  completeFirstLoginPassword: (data) => api.post('/auth/complete-first-login-password', data),
};

export const employeeAPI = {
  list: (params) => api.get('/employees', { params: clean(params) }),
  get: (id) => api.get(`/employees/${id}`),
  create: (data) => api.post('/employees', data),
  update: (id, data) => api.patch(`/employees/${id}`, data),
  archive: (id) => api.post(`/employees/${id}/archive`),
  delete: (id) => api.delete(`/employees/${id}`),
  changePassword: (id, data) => api.patch(`/employees/${id}/password`, data),
  options: () => api.get('/employees/options'),
  uploadPhoto: (id, formData) => api.post(`/employees/${id}/photo`, formData),
  import: (rows) => api.post('/employees/import', { rows }),
};

/**
 * Employee self-service "request a profile change" — new, minimal flow (see
 * server/controllers/employeeEditRequestController.js). Not part of the
 * onboarding system; changes only ever apply once HR/Admin approves them.
 */
export const editRequestAPI = {
  create: (data) => api.post('/employees/edit-requests/me', data),
  list: (params) => api.get('/employees/edit-requests', { params: clean(params) }),
  get: (id) => api.get(`/employees/edit-requests/${id}`),
  approve: (id) => api.patch(`/employees/edit-requests/${id}/approve`),
  reject: (id, reason) => api.patch(`/employees/edit-requests/${id}/reject`, { reason }),
};

export const dashboardAPI = {
  stats: () => api.get('/dashboard/stats'),
};

export const attendanceAPI = {
  list: (params) => api.get('/attendance', { params: clean(params) }),
  // Who the dashboard's "Absent Today" tile is counting, by name — see
  // server/controllers/attendanceController.js getAbsentees.
  absentees: (params) => api.get('/attendance/absentees', { params: clean(params) }),
  stats: (params) => api.get('/attendance/stats', { params: clean(params) }),
  today: () => api.get('/attendance/me/today'),
  // `location`/`deviceSignal` mirror what login() already sends (see
  // context/AuthContext.jsx login() and lib/geolocation.js) — the server
  // now re-checks device/location on check-in/check-out too (previously
  // only login was ever gated, so a session that got past login once could
  // check in from anywhere, from any device, forever after). Both are
  // optional/best-effort; an exempt role or a policy that's turned off
  // never needs them.
  checkIn: (location, deviceSignal) => api.post('/attendance/checkin', { location: location || undefined }, deviceSignal ? { headers: { 'X-Device-Signal': deviceSignal } } : undefined),
  checkOut: (location, deviceSignal) => api.post('/attendance/checkout', { location: location || undefined }, deviceSignal ? { headers: { 'X-Device-Signal': deviceSignal } } : undefined),
  undoCheckOut: () => api.post('/attendance/checkout/undo'),
  breakStart: () => api.post('/attendance/break/start'),
  breakEnd: () => api.post('/attendance/break/end'),
  mark: (data) => api.post('/attendance', data),
  update: (id, data) => api.patch(`/attendance/${id}`, data),
};

/** Employee-submitted attendance correction / unlock requests — new, minimal flow (see server/controllers/attendanceRequestController.js). */
export const attendanceRequestAPI = {
  create: (data) => api.post('/attendance/requests', data),
  list: (params) => api.get('/attendance/requests', { params: clean(params) }),
  get: (id) => api.get(`/attendance/requests/${id}`),
  approve: (id) => api.patch(`/attendance/requests/${id}/approve`),
  reject: (id, reason) => api.patch(`/attendance/requests/${id}/reject`, { reason }),
};

/** Shift management — new, minimal (see server/models/Shift.js). */
export const shiftAPI = {
  list: (params) => api.get('/shifts', { params: clean(params) }),
  create: (data) => api.post('/shifts', data),
  update: (id, data) => api.patch(`/shifts/${id}`, data),
  assign: (employeeId, shiftId) => api.patch(`/employees/${employeeId}/shift`, { shiftId }),
};

export const leaveAPI = {
  types: (params) => api.get('/leave/types', { params: clean(params) }),
  createType: (data) => api.post('/leave/types', data),
  updateType: (id, data) => api.patch(`/leave/types/${id}`, data),
  stats: (params) => api.get('/leave/stats', { params: clean(params) }),
  requests: (params) => api.get('/leave/requests', { params: clean(params) }),
  create: (data) => api.post('/leave/requests', data),
  approve: (id, note) => api.patch(`/leave/requests/${id}/approve`, { note }),
  reject: (id, reason) => api.patch(`/leave/requests/${id}/reject`, { reason }),
  cancel: (id) => api.patch(`/leave/requests/${id}/cancel`),
  myBalances: (params) => api.get('/leave/balances/me', { params: clean(params) }),
  balances: (employeeId, params) => api.get(`/leave/balances/${employeeId}`, { params: clean(params) }),
  holidays: (params) => api.get('/leave/holidays', { params: clean(params) }),
  createHoliday: (data) => api.post('/leave/holidays', data),
  updateHoliday: (id, data) => api.patch(`/leave/holidays/${id}`, data),
  deleteHoliday: (id) => api.delete(`/leave/holidays/${id}`),
};

export const payrollAPI = {
  summary: (params) => api.get('/payroll/summary', { params: clean(params) }),
  salaryStructures: (params) => api.get('/payroll/salary', { params: clean(params) }),
  salaryFor: (employeeId) => api.get(`/payroll/salary/${employeeId}`),
  createSalary: (employeeId, data) => api.post(`/payroll/salary/${employeeId}`, data),
  payslips: (params) => api.get('/payroll/payslips', { params: clean(params) }),
  generate: (data) => api.post('/payroll/payslips/generate', data),
  generateBulk: (data) => api.post('/payroll/payslips/generate-bulk', data),
  setStatus: (id, status) => api.patch(`/payroll/payslips/${id}/status`, { status }),
  download: (id) => api.get(`/payroll/payslips/${id}/download`, { responseType: 'blob' }),
  bulkExport: (params) => api.get('/payroll/payslips/export', { params: clean(params) }),
};

/**
 * Compensation change requests — HR requests a salary/allowance change, only
 * a platform administrator (SUPER_ADMIN/CTO) can approve or reject it. See
 * server/controllers/compensationController.js for the enforcement.
 */
export const compensationAPI = {
  list: (params) => api.get('/payroll/compensation-requests', { params: clean(params) }),
  get: (id) => api.get(`/payroll/compensation-requests/${id}`),
  create: (data) => api.post('/payroll/compensation-requests', data),
  approve: (id, comments) => api.patch(`/payroll/compensation-requests/${id}/approve`, { comments }),
  reject: (id, comments) => api.patch(`/payroll/compensation-requests/${id}/reject`, { comments }),
  cancel: (id) => api.patch(`/payroll/compensation-requests/${id}/cancel`),
};

export const documentAPI = {
  list: (params) => api.get('/documents', { params: clean(params) }),
  stats: () => api.get('/documents/stats'),
  forEmployee: (employeeId) => api.get(`/employees/${employeeId}/documents`),
  checklist: (employeeId) => api.get(`/employees/${employeeId}/documents/checklist`),
  upload: (formData, onUploadProgress) =>
    api.post('/documents/upload', formData, { onUploadProgress }),
  download: (id) => api.get(`/documents/${id}/download?dl=1`, { responseType: 'blob' }),
  /** Fetches document as blob for in-browser viewing */
  view: (id) => api.get(`/documents/${id}/download`, { responseType: 'blob' }),
  /** Direct URL for opening a document inline */
  viewUrl: (id) => `${import.meta.env.VITE_API_URL || '/api'}/documents/${id}/download`,
  verify: (id) => api.patch(`/documents/${id}/verify`),
  reject: (id, reason) => api.patch(`/documents/${id}/reject`, { reason }),
  archive: (id) => api.patch(`/documents/${id}/archive`),
  updateExtractedData: (id, extractedData) => api.patch(`/documents/${id}/extracted-data`, { extractedData }),
  identity: {
    list: (employeeId) => api.get(`/employees/${employeeId}/identity`),
    save: (employeeId, data) => api.post(`/employees/${employeeId}/identity`, data),
    reveal: (employeeId, docType) => api.post(`/employees/${employeeId}/identity/${docType}/reveal`),
  },
};

export const policyAPI = {
  list: (params) => api.get('/policies', { params: clean(params) }),
  get: (id) => api.get(`/policies/${id}`),
  create: (data) => api.post('/policies', data),
  update: (id, data) => api.patch(`/policies/${id}`, data),
  publish: (id) => api.patch(`/policies/${id}/publish`),
  archive: (id) => api.patch(`/policies/${id}/archive`),
  acknowledge: (id) => api.post(`/policies/${id}/acknowledge`),
};

export const announcementAPI = {
  list: (params) => api.get('/announcements', { params: clean(params) }),
  create: (data) => api.post('/announcements', data),
  update: (id, data) => api.patch(`/announcements/${id}`, data),
  remove: (id) => api.delete(`/announcements/${id}`),
  markRead: (id) => api.post(`/announcements/${id}/read`),
};

export const assetAPI = {
  list: (params) => api.get('/assets', { params: clean(params) }),
  stats: () => api.get('/assets/stats'),
  get: (id) => api.get(`/assets/${id}`),
  create: (data) => api.post('/assets', data),
  update: (id, data) => api.patch(`/assets/${id}`, data),
  assign: (id, data) => api.post(`/assets/${id}/assign`, data),
  returnAsset: (id, data) => api.post(`/assets/${id}/return`, data),
  history: (id) => api.get(`/assets/${id}/history`),
  qr: (id) => api.get(`/assets/${id}/qr`),
  timeline: (id) => api.get(`/assets/${id}/timeline`),
  updateWarranty: (id, data) => api.patch(`/assets/${id}/warranty`, data),
  markLost: (id, data) => api.post(`/assets/${id}/lost`, data),
  transfer: (id, data) => api.post(`/assets/${id}/transfer`, data),
  export: () => api.get('/assets/export'),
};

export const onboardingAPI = {
  overview: (params) => api.get('/onboarding', { params: clean(params) }),
  forEmployee: (employeeId) => api.get(`/onboarding/${employeeId}`),
  applyTemplate: (employeeId) => api.post(`/onboarding/${employeeId}/template`),
  createTask: (data) => api.post('/onboarding', data),
  updateTask: (id, data) => api.patch(`/onboarding/task/${id}`, data),
  deleteTask: (id) => api.delete(`/onboarding/task/${id}`),
};

/**
 * Employee self-service onboarding wizard (Personal/Education/Experience/
 * Bank/Emergency/Documents/Review). Separate from `onboardingAPI` above,
 * which drives the HR-run onboarding *task checklist* — these hit
 * /onboarding-profile* on the server, not /onboarding.
 */
export const onboardingProfileAPI = {
  me: () => api.get('/onboarding-profile/me'),
  saveStep: (stepKey, data) => api.put(`/onboarding-profile/me/step/${stepKey}`, data),
  submit: () => api.post('/onboarding-profile/me/submit'),
  list: (params) => api.get('/onboarding-profile', { params: clean(params) }),
  get: (employeeId) => api.get(`/onboarding-profile/${employeeId}`),
  approve: (employeeId) => api.patch(`/onboarding-profile/${employeeId}/approve`),
  reject: (employeeId, reason) => api.patch(`/onboarding-profile/${employeeId}/reject`, { reason }),
};

/** Training catalog + assignments — new, minimal (see server/controllers/trainingController.js). */
export const trainingAPI = {
  list: (params) => api.get('/training', { params: clean(params) }),
  stats: () => api.get('/training/stats'),
  get: (id) => api.get(`/training/${id}`),
  create: (formData) => api.post('/training', formData),
  update: (id, data) => api.patch(`/training/${id}`, data),
  deactivate: (id) => api.delete(`/training/${id}`),
  assign: (id, employeeIds) => api.post(`/training/${id}/assign`, { employeeIds }),
  assignees: (id) => api.get(`/training/${id}/assignees`),
  myAssignments: () => api.get('/training/assignments/me'),
  updateMyAssignment: (id, status) => api.patch(`/training/assignments/me/${id}`, { status }),
  download: (id) => api.get(`/training/${id}/download`, { responseType: 'blob' }),
  downloadUrl: (id) => `${import.meta.env.VITE_API_URL || '/api'}/training/${id}/download`,
};

/** Performance reviews — new, minimal (see server/controllers/performanceController.js). */
export const performanceAPI = {
  list: (params) => api.get('/performance-reviews', { params: clean(params) }),
  stats: () => api.get('/performance-reviews/stats'),
  get: (id) => api.get(`/performance-reviews/${id}`),
  myReviews: () => api.get('/performance-reviews/me'),
  create: (data) => api.post('/performance-reviews', data),
  update: (id, data) => api.patch(`/performance-reviews/${id}`, data),
  submit: (id) => api.patch(`/performance-reviews/${id}/submit`),
  complete: (id) => api.patch(`/performance-reviews/${id}/complete`),
  remove: (id) => api.delete(`/performance-reviews/${id}`),
  // Employees the caller may open a review for — a Sales Team Lead (MANAGER)
  // gets only their own team; HR/elevated get everyone. Used by the create
  // picker so a lead is never offered someone outside their team.
  reviewableEmployees: () => api.get('/performance-reviews/reviewable-employees'),
};

/** Employee-initiated exit requests — new, minimal (see server/controllers/exitRequestController.js). */
export const exitRequestAPI = {
  create: (data) => {
    if (data instanceof FormData) {
      return api.post('/exit-requests/me', data, { headers: { 'Content-Type': 'multipart/form-data' } });
    }
    return api.post('/exit-requests/me', data);
  },
  mine: () => api.get('/exit-requests/me'),
  cancel: (id) => api.patch('/exit-requests/me/' + id + '/cancel'),
  list: (params) => api.get('/exit-requests', { params: clean(params) }),
  get: (id) => api.get('/exit-requests/' + id),
  reviewStage: (id, data) => api.patch('/exit-requests/' + id + '/review-stage', data),
  updateChecklist: (id, data) => api.patch('/exit-requests/' + id + '/checklist-item', data),
  updateAsset: (id, data) => api.patch('/exit-requests/' + id + '/asset-return', data),
  sendAssetReminder: (id) => api.post('/exit-requests/' + id + '/asset-reminder'),
  calculateFNF: (id, data) => api.patch('/exit-requests/' + id + '/fnf/calculate', data),
  approveFNF: (id) => api.patch('/exit-requests/' + id + '/fnf/approve'),
  recordFNFPayment: (id, data) => api.patch('/exit-requests/' + id + '/fnf/record-payment', data),
  complete: (id) => api.patch('/exit-requests/' + id + '/complete'),
  downloadDocument: (id, docType) => api.get('/exit-requests/' + id + '/documents/' + docType, { responseType: 'blob' }),
  // Backward compatibility
  approve: (id, notes) => api.patch('/exit-requests/' + id + '/review-stage', { stage: 'HR', action: 'APPROVE', notes: notes || '' }),
  reject: (id, reason) => api.patch('/exit-requests/' + id + '/review-stage', { stage: 'HR', action: 'REJECT', notes: reason || '' }),
};

/** Organization settings — new, minimal, elevated-only (see server/controllers/orgSettingsController.js). */
export const settingsAPI = {
  get: () => api.get('/settings'),
  update: (data) => api.patch('/settings', data),
  telegramTest: () => api.post('/settings/telegram/test'),
  dailyReportTelegramTest: () => api.post('/settings/telegram/test-daily-report'),
};

/** Temporary Remote Work Access (geo-fencing exception) — see server/controllers/remoteWorkController.js. */
export const remoteWorkAPI = {
  list: (params) => api.get('/remote-work-approvals', { params: clean(params) }),
  create: (data) => api.post('/remote-work-approvals', data),
  revoke: (id) => api.post(`/remote-work-approvals/${id}/revoke`),
  // Company-wide employee search for the grant-access picker — see
  // server/controllers/remoteWorkController.js searchEmployeesForApproval
  // for why this is separate from employeeAPI.list (that one is scoped to
  // a Project Head's own team; this one isn't, because approving remote
  // work isn't limited to your own reports).
  searchEmployees: (params) => api.get('/remote-work-approvals/employees', { params: clean(params) }),
};

/** Manual account lock/unlock — see server/controllers/accountAccessController.js. */
export const accountAccessAPI = {
  listLocked: () => api.get('/account-access/locked'),
  search: (params) => api.get('/account-access/search', { params: clean(params) }),
  lock: (userId, reason) => api.post(`/account-access/${userId}/lock`, reason ? { reason } : {}),
  unlock: (userId) => api.post(`/account-access/${userId}/unlock`),
};

export const offboardingAPI = {
  overview: (params) => api.get('/offboarding', { params: clean(params) }),
  forEmployee: (employeeId) => api.get(`/offboarding/${employeeId}`),
  clearance: (employeeId) => api.get(`/offboarding/${employeeId}/clearance`),
  initiate: (employeeId, data) => api.post(`/offboarding/${employeeId}/initiate`, data),
  applyTemplate: (employeeId) => api.post(`/offboarding/${employeeId}/template`),
  createTask: (data) => api.post('/offboarding', data),
  updateTask: (id, data) => api.patch(`/offboarding/task/${id}`, data),
  deleteTask: (id) => api.delete(`/offboarding/task/${id}`),
};

export const reportAPI = {
  employees: (params) => api.get('/reports/employees', { params: clean(params) }),
  attendance: (params) => api.get('/reports/attendance', { params: clean(params) }),
  leave: (params) => api.get('/reports/leave', { params: clean(params) }),
  payroll: (params) => api.get('/reports/payroll', { params: clean(params) }),
  assets: (params) => api.get('/reports/assets', { params: clean(params) }),
  lifecycle: (params) => api.get('/reports/lifecycle', { params: clean(params) }),
};

export const auditAPI = {
  list: (params) => api.get('/audit', { params: clean(params) }),
  get: (id) => api.get(`/audit/${id}`),
  filters: () => api.get('/audit/filters'),
  exportFile: (params) => api.get('/audit/export', { params: clean(params), responseType: 'blob' }),
};

// Read-only DB counts — the app-side alternative to direct MongoDB Atlas
// access (see diagnosticsController.js).
export const diagnosticsAPI = {
  dataHealth: () => api.get('/diagnostics/data-health'),
};

export const notificationAPI = {
  list: (params) => api.get('/notifications', { params: clean(params) }),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
  preferences: () => api.get('/notifications/preferences'),
  updatePreferences: (data) => api.put('/notifications/preferences', data),
  broadcast: (data) => api.post('/notifications/broadcast', data),
  triggerReminders: () => api.post('/notifications/trigger-reminders'),
};

export const leadsAPI = {
  preview: (formData) => api.post('/leads/preview', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  upload: (formData) => api.post('/leads/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  list: (params) => api.get('/leads', { params: clean(params) }),
  get: (id) => api.get(`/leads/${id}`),
  updateStatus: (id, data) => api.patch(`/leads/${id}/status`, data),
  reassign: (id, data) => api.patch(`/leads/${id}/assign`, data),
  // Re-splits every lead evenly across the CURRENTLY active Sales/Business
  // Development team — for when someone joined the team after the last
  // file import and so never received any leads in that round-robin.
  rebalance: () => api.post('/leads/rebalance'),
  // Manual assignment — CEO/Admin picks exactly which sales employee a
  // chosen set of leads goes to, instead of the automatic round-robin split.
  bulkAssign: (data) => api.post('/leads/bulk-assign', data),
  stats: (params) => api.get('/leads/stats', { params: clean(params) }),
  // Sales Team Lead's roster + per-rep lead progress (see
  // server/controllers/leadController.js getSalesTeamOverview).
  teamOverview: () => api.get('/leads/team-overview'),
  batches: () => api.get('/leads/batches'),
  deleteBatch: (batch) => api.delete(`/leads/batch/${encodeURIComponent(batch)}`),
  reveal: (id) => api.post(`/leads/${id}/reveal`),
};

export const dailyReportAPI = {
  create: (data) => api.post('/daily-reports', data),
  update: (id, data) => api.patch(`/daily-reports/${id}`, data),
  submit: (id) => api.post(`/daily-reports/${id}/submit`),
  review: (id, data) => api.post(`/daily-reports/${id}/review`, data),
  mine: (params) => api.get('/daily-reports/me', { params: clean(params) }),
  list: (params) => api.get('/daily-reports', { params: clean(params) }),
  get: (id) => api.get(`/daily-reports/${id}`),
  stats: () => api.get('/daily-reports/stats'),
};

export const appointmentLetterAPI = {
  create: (data) => api.post('/appointment-letters', data),
  list: (params) => api.get('/appointment-letters', { params: clean(params) }),
  get: (id) => api.get(`/appointment-letters/${id}`),
  update: (id, data) => api.patch(`/appointment-letters/${id}`, data),
  generate: (id) => api.post(`/appointment-letters/${id}/generate`),
  downloadUrl: (id) => `${import.meta.env.VITE_API_URL || '/api'}/appointment-letters/${id}/pdf`,
  downloadPDF: async (id, filename) => {
    const res = await api.get(`/appointment-letters/${id}/pdf`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `appointment_letter_${id}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};


export const brandingAPI = {
  getPublic: (orgId) => api.get('/branding', { params: orgId ? { orgId } : undefined }),
};

export const organizationAPI = {
  get: () => api.get('/organization'),
  update: (data) => api.put('/organization', data),
  updateBranding: (data) => api.put('/organization/branding', data),
  uploadAsset: (formData) => api.post('/organization/branding/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  getRolePermissions: () => api.get('/organization/role-permissions'),
  updateRolePermissions: (rolePermissions) => api.put('/organization/role-permissions', { rolePermissions }),
  getSubscription: () => api.get('/organization/subscription'),
  updateSubscription: (data) => api.put('/organization/subscription', data),
};

export const payslipTemplateAPI = {
  list: () => api.get('/payslip-templates'),
  get: (id) => api.get(`/payslip-templates/${id}`),
  create: (data) => api.post('/payslip-templates', data),
  update: (id, data) => api.put(`/payslip-templates/${id}`, data),
  setDefault: (id) => api.post(`/payslip-templates/${id}/set-default`),
  restoreVersion: (id, version) => api.post(`/payslip-templates/${id}/restore-version`, { version }),
  remove: (id) => api.delete(`/payslip-templates/${id}`),
  previewPdf: (id, payload) => api.post(`/payslip-templates/${id || 'live'}/preview-pdf`, payload || {}, { responseType: 'blob' }),
};

export const masterAdminAPI = {
  analytics: () => api.get('/master/analytics'),
  listOrganizations: () => api.get('/master/organizations'),
  createOrganization: (data) => api.post('/master/organizations', data),
  updateOrganization: (id, data) => api.patch(`/master/organizations/${id}`, data),
  suspendOrganization: (id, reason) => api.post(`/master/organizations/${id}/suspend`, { reason }),
  enableOrganization: (id) => api.post(`/master/organizations/${id}/enable`),
  resetAdminPassword: (id, data) => api.post(`/master/organizations/${id}/reset-admin-password`, data),
  logs: (params) => api.get('/master/logs', { params: clean(params) }),
  serverStatus: () => api.get('/master/server-status'),
  broadcast: (data) => api.post('/master/broadcast', data),
  backupOrganization: (id) => api.get(`/master/organizations/${id}/backup`),
  watchOrganization: (id) => api.get(`/master/organizations/${id}/watch`),
  restoreOrganization: (data) => api.post('/master/organizations/restore', data),
  toggleMaintenance: (data) => api.post('/master/maintenance', data),
  getPricing: () => api.get('/master/pricing'),
  updatePricing: (data) => api.put('/master/pricing', data),
  createOffer: (data) => api.post('/master/offers', data),
  toggleOffer: (offerId) => api.patch(`/master/offers/${offerId}/toggle`),
  deleteOffer: (offerId) => api.delete(`/master/offers/${offerId}`),
  applyOrgPricing: (id, data) => api.put(`/master/organizations/${id}/pricing`, data),
};

export const documentTemplateAPI = {
  list: (params) => api.get('/document-templates', { params: clean(params) }),
  create: (data) => api.post('/document-templates', data),
  update: (id, data) => api.put(`/document-templates/${id}`, data),
  publish: (id) => api.post(`/document-templates/${id}/publish`),
  remove: (id) => api.delete(`/document-templates/${id}`),
  uploadFile: (formData) => api.post('/document-templates/upload-file', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  preview: (data) => api.post('/document-templates/preview', data),
  generatePdf: (id, data) => api.post(`/document-templates/${id}/pdf`, data || {}, { responseType: 'blob' }),
};

export const learningAPI = {
  getGuides: () => api.get('/learning/guides'),
  updateProgress: (data) => api.post('/learning/progress', data),
};
