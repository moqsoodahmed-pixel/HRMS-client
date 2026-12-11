import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2, Users, HardDrive, Server, Megaphone, ScrollText,
  Plus, PauseCircle, PlayCircle, KeyRound, Download, Upload, Sliders, CheckCircle2,
  AlertTriangle, Search, RefreshCw, Eye, Activity, DollarSign, Wrench, Database, BarChart3,
  Tag, Trash2, CreditCard,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { masterAdminAPI } from '../api/axios';
import { Modal, FormField, StatusBadge, Spinner, EmptyState } from '../components/ui';
import { formatDate, errorMessage } from '../lib/format';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const FEATURE_LABELS = {
  payroll: 'Payroll & Payslips',
  payslipBuilder: 'Payslip Builder',
  leads: 'Sales Leads CRM',
  exitManagement: 'Exit & Offboarding',
  attendanceGeo: 'Geo-Fence Attendance',
  performance: 'Performance Reviews',
  training: 'Training Module',
  assets: 'Asset Management',
  dailyReports: 'Daily Reports',
  customBranding: 'Custom Branding',
};

export default function MasterAdmin() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('orgs');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewOrg, setViewOrg] = useState(null);
  const [usageOrg, setUsageOrg] = useState(null);
  const [resetModal, setResetModal] = useState(null);
  const [flagsModal, setFlagsModal] = useState(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreJson, setRestoreJson] = useState('');

  const [newOrg, setNewOrg] = useState({
    companyName: '',
    organizationId: '',
    hrEmail: '',
    website: '',
    country: 'India',
    timezone: 'Asia/Kolkata',
    currencyCode: 'INR',
    currencySymbol: 'Rs.',
    brandColor: '#4f46e5',
    plan: 'ENTERPRISE',
    subscriptionStatus: 'ACTIVE',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    adminPassword: '',
  });
  const [newPwd, setNewPwd] = useState('');
  const [broadcast, setBroadcast] = useState({ title: '', description: '', priority: 'HIGH' });
  const [logOrgFilter, setLogOrgFilter] = useState('');

  const { data: analyticsRes, isLoading: loadingAnalytics } = useQuery({
    queryKey: ['master-analytics'],
    queryFn: () => masterAdminAPI.analytics(),
  });
  const { data: serverRes } = useQuery({
    queryKey: ['master-server-status'],
    queryFn: () => masterAdminAPI.serverStatus(),
    refetchInterval: 30_000,
  });
  const { data: logsRes, isLoading: loadingLogs } = useQuery({
    queryKey: ['master-logs', logOrgFilter],
    queryFn: () => masterAdminAPI.logs({ organization: logOrgFilter || undefined, limit: 40 }),
    enabled: tab === 'logs' || tab === 'analytics',
  });
  const { data: pricingRes } = useQuery({
    queryKey: ['master-pricing'],
    queryFn: () => masterAdminAPI.getPricing(),
    enabled: tab === 'pricing',
  });
  const activeWatchOrgId = watchOrgId || analyticsRes?.data?.data?.organizations?.[0]?._id || '';
  const { data: watchRes, isLoading: loadingWatch, refetch: refetchWatch } = useQuery({
    queryKey: ['master-watch-org', activeWatchOrgId],
    queryFn: () => masterAdminAPI.watchOrganization(activeWatchOrgId),
    enabled: tab === 'watch' && Boolean(activeWatchOrgId),
    refetchInterval: tab === 'watch' ? 15_000 : false,
  });

  const [pricingDraft, setPricingDraft] = useState([]);
  const [gstDraft, setGstDraft] = useState(18);
  const [whiteLabelPriceDraft, setWhiteLabelPriceDraft] = useState(1499);
  const [newOffer, setNewOffer] = useState({ code: '', title: '', discountType: 'PERCENTAGE', discountValue: 20, validUntil: '' });
  const [billingModal, setBillingModal] = useState(null);
  const [customizeModal, setCustomizeModal] = useState(null);
  const [customizeTab, setCustomizeTab] = useState('profile');
  const [watchOrgId, setWatchOrgId] = useState('');

  useEffect(() => {
    const d = pricingRes?.data?.data;
    if (!d) return;
    setPricingDraft(structuredClone(d.plans || []));
    setGstDraft(d.gstRatePct ?? 18);
    setWhiteLabelPriceDraft(d.whiteLabelPriceInr ?? 1499);
  }, [pricingRes]);

  const analytics = analyticsRes?.data?.data || {};
  const summary = analytics.summary || {};
  const maintenance = analytics.maintenanceMode || { enabled: false, message: '' };
  const latestBackups = analytics.latestBackups || [];
  const orgs = (analytics.organizations || []).filter((o) =>
    !search || `${o.companyName} ${o.organizationId} ${o.hrEmail}`.toLowerCase().includes(search.toLowerCase())
  );
  const server = serverRes?.data?.data;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['master-analytics'] });
    qc.invalidateQueries({ queryKey: ['master-logs'] });
    qc.invalidateQueries({ queryKey: ['master-server-status'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.createOrganization(payload),
    onSuccess: () => {
      toast.success('Organization and Company Super Admin created');
      setCreateOpen(false);
      setNewOrg({
        companyName: '', organizationId: '', hrEmail: '', website: '', country: 'India',
        timezone: 'Asia/Kolkata', currencyCode: 'INR', currencySymbol: 'Rs.', brandColor: '#4f46e5',
        plan: 'ENTERPRISE', subscriptionStatus: 'ACTIVE', adminFirstName: '', adminLastName: '',
        adminEmail: '', adminPassword: '',
      });
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, suspend }) => (suspend ? masterAdminAPI.suspendOrganization(id, 'Suspended by Master Admin') : masterAdminAPI.enableOrganization(id)),
    onSuccess: (_, vars) => {
      toast.success(vars.suspend ? 'Organization suspended' : 'Organization activated');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const maintenanceMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.toggleMaintenance(payload),
    onSuccess: (res) => {
      toast.success(res.data?.data?.enabled ? 'Maintenance Mode ENABLED' : 'Maintenance Mode DISABLED');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const resetPwdMutation = useMutation({
    mutationFn: ({ id, newPassword }) => masterAdminAPI.resetAdminPassword(id, { newPassword }),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'Admin password reset');
      setResetModal(null);
      setNewPwd('');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const savePricingMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.updatePricing(payload),
    onSuccess: () => {
      toast.success('Subscription pricing updated');
      qc.invalidateQueries({ queryKey: ['master-pricing'] });
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const createOfferMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.createOffer(payload),
    onSuccess: () => {
      toast.success('Promotional offer created');
      setNewOffer({ code: '', title: '', discountType: 'PERCENTAGE', discountValue: 20, validUntil: '' });
      qc.invalidateQueries({ queryKey: ['master-pricing'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const toggleOfferMutation = useMutation({
    mutationFn: (offerId) => masterAdminAPI.toggleOffer(offerId),
    onSuccess: () => {
      toast.success('Offer status updated');
      qc.invalidateQueries({ queryKey: ['master-pricing'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const deleteOfferMutation = useMutation({
    mutationFn: (offerId) => masterAdminAPI.deleteOffer(offerId),
    onSuccess: () => {
      toast.success('Offer removed');
      qc.invalidateQueries({ queryKey: ['master-pricing'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const applyOrgPricingMutation = useMutation({
    mutationFn: ({ id, payload }) => masterAdminAPI.applyOrgPricing(id, payload),
    onSuccess: () => {
      toast.success('Organization billing & offer updated');
      setBillingModal(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const customizeOrgMutation = useMutation({
    mutationFn: ({ id, payload }) => masterAdminAPI.updateOrganization(id, payload),
    onSuccess: () => {
      toast.success('Organization customization saved');
      setCustomizeModal(null);
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const updateFlagsMutation = useMutation({
    mutationFn: ({ id, featureFlags, plan, subscriptionStatus }) =>
      masterAdminAPI.updateOrganization(id, { featureFlags, plan, subscriptionStatus }),
    onSuccess: () => {
      toast.success('Organization plan & feature flags updated');
      setFlagsModal(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const broadcastMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.broadcast(payload),
    onSuccess: (res) => {
      toast.success(`Broadcast sent to ${res.data?.data?.organizationsReached || 0} organization(s)`);
      setBroadcast({ title: '', description: '', priority: 'HIGH' });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const restoreMutation = useMutation({
    mutationFn: (payload) => masterAdminAPI.restoreOrganization(payload),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'Backup restored');
      setRestoreOpen(false);
      setRestoreJson('');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const handleBackup = async (org) => {
    try {
      const res = await masterAdminAPI.backupOrganization(org._id);
      const blob = new Blob([JSON.stringify(res.data?.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-${org.organizationId}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Backup downloaded for ${org.companyName}`);
      invalidate();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (loadingAnalytics) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  const maxOrgEmployees = Math.max(1, ...(analytics.organizations || []).map((o) => o.employeeCount || 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Platform Control Center</h1>
          <p className="page-subtitle">Manage organizations, subscription pricing, promotional offers, system telemetry, and backups.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={maintenance.enabled ? 'btn-danger' : 'btn-secondary'}
            onClick={() => maintenanceMutation.mutate({ enabled: !maintenance.enabled })}
          >
            <Wrench className="h-4 w-4" /> {maintenance.enabled ? 'Maintenance: ON' : 'Maintenance Mode'}
          </button>
          <button type="button" className="btn-secondary" onClick={() => setRestoreOpen(true)}>
            <Upload className="h-4 w-4" /> Restore Backup
          </button>
          <button type="button" data-tour="ma-create-org" className="btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create Organization
          </button>
        </div>
      </div>

      {maintenance.enabled && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4" /> Platform Maintenance Mode is ACTIVE — tenant users are receiving 503 Maintenance notices.
          </span>
          <button type="button" className="underline" onClick={() => maintenanceMutation.mutate({ enabled: false })}>Disable Now</button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card tilt-card p-4">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>Organizations</span>
            <Building2 className="h-4 w-4 text-primary-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{summary.totalOrganizations || 0}</p>
          <p className="mt-1 text-xs text-gray-500">
            {summary.activeOrganizations || 0} active · {summary.inactiveOrganizations || 0} inactive/suspended
          </p>
        </div>
        <div className="card tilt-card p-4">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>Employees & Active Users</span>
            <Users className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{summary.totalEmployees || 0}</p>
          <p className="mt-1 text-xs text-gray-500">
            DAU: <strong>{summary.dau || 0}</strong> · MAU: <strong>{summary.mau || 0}</strong>
          </p>
        </div>
        <div className="card tilt-card p-4">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>Monthly Revenue (incl. GST)</span>
            <DollarSign className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">₹{(summary.estimatedMrrInr || 0).toLocaleString('en-IN')}/mo</p>
          <p className="mt-1 text-xs text-gray-500">ARR: ₹{(summary.estimatedArrInr || 0).toLocaleString('en-IN')}</p>
        </div>
        <div className="card tilt-card p-4">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>Storage & DB Size</span>
            <Database className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{formatBytes(summary.databaseSizeBytes)}</p>
          <p className="mt-1 text-xs text-gray-500">
            Tenant Storage: {formatBytes(summary.totalStorageBytes)} · Disk Uploads: {formatBytes(summary.uploadsDiskBytes)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {[
          { id: 'orgs', label: 'Organizations', icon: Building2 },
          { id: 'watch', label: 'Live Watch', icon: Activity },
          { id: 'pricing', label: 'Pricing & Offers', icon: Tag },
          { id: 'analytics', label: 'Analytics & Backups', icon: BarChart3 },
          { id: 'broadcast', label: 'Announcements', icon: Megaphone },
          { id: 'logs', label: 'Audit Logs', icon: ScrollText },
          { id: 'server', label: 'System Health', icon: Server },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
              tab === t.id ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Organizations Table */}
      {tab === 'orgs' && (
        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                className="input pl-9"
                placeholder="Search organization name, ID, HR email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button type="button" className="btn-secondary" onClick={invalidate}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
          </div>
          {orgs.length === 0 ? (
            <EmptyState icon={Building2} title="No organizations found" description="Create your first tenant organization." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Organization</th>
                    <th className="px-4 py-3">Plan & Billing</th>
                    <th className="px-4 py-3">Bought / Next Due</th>
                    <th className="px-4 py-3">Usage & Logins</th>
                    <th className="px-4 py-3">Employees</th>
                    <th className="px-4 py-3">Storage</th>
                    <th className="px-4 py-3">Admin</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {orgs.map((org) => (
                    <tr key={org._id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                            style={{ backgroundColor: org.branding?.primaryColor || org.brandColor || '#4f46e5' }}
                          >
                            {(org.companyName || 'O').slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-semibold text-gray-900">{org.companyName}</p>
                            <p className="text-xs text-gray-500">{org.organizationId} · {org.country || 'India'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <StatusBadge status={org.status} />
                          <span className="text-xs font-medium text-gray-700">
                            {org.plan} · ₹{(org.subscriptionCost?.totalMonthlyInr || 0).toLocaleString('en-IN')}/mo
                          </span>
                          <span className="text-[11px] text-gray-400">{org.billingCycle || 'ANNUAL'} · {org.subscriptionStatus}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="text-gray-700">Bought: {formatDate(org.subscriptionPurchasedAt || org.createdAt)}</p>
                        <p className="text-gray-500">Due: {formatDate(org.subscriptionExpiresAt)}</p>
                        {typeof org.daysUntilDue === 'number' && (
                          <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            org.daysUntilDue < 0 ? 'bg-red-50 text-red-700' : org.daysUntilDue <= 14 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            {org.daysUntilDue < 0 ? `Overdue ${Math.abs(org.daysUntilDue)}d` : `Due in ${org.daysUntilDue}d`}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          org.usageSummary?.usageStatus === 'Active Today'
                            ? 'bg-emerald-50 text-emerald-700'
                            : org.usageSummary?.usageStatus === 'Active 7d'
                              ? 'bg-blue-50 text-blue-700'
                              : org.usageSummary?.usageStatus === 'Idle'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-gray-100 text-gray-600'
                        }`}>
                          {org.usageSummary?.usageStatus || 'Never Used'}
                        </span>
                        <p className="mt-1 text-gray-700">
                          <strong>{org.usageSummary?.totalLogins || 0}</strong> logins · <strong>{org.usageSummary?.changesCount || 0}</strong> changes
                        </p>
                        {(org.usageSummary?.failedLogins || 0) > 0 && (
                          <p className="text-[11px] text-red-600">{org.usageSummary.failedLogins} failed/blocked</p>
                        )}
                        {org.usageSummary?.lastLoginAt && (
                          <p className="text-[11px] text-gray-400">Last: {formatDate(org.usageSummary.lastLoginAt)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">{org.employeeCount ?? 0}</td>
                      <td className="px-4 py-3 text-gray-600">{formatBytes(org.storageUsageBytes)}</td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-gray-900">{org.adminUser?.email || org.hrEmail || '—'}</p>
                        <p className="text-[11px] text-gray-400">{org.adminUser?.role || ''}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            className="btn-primary px-2 py-1 text-xs"
                            onClick={() => { setWatchOrgId(org._id); setTab('watch'); }}
                          >
                            <Activity className="h-3.5 w-3.5" /> Watch
                          </button>
                          <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setViewOrg(org)}>
                            <Eye className="h-3.5 w-3.5" /> View
                          </button>
                          <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setUsageOrg(org)}>
                            <HardDrive className="h-3.5 w-3.5" /> Usage
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => { setLogOrgFilter(org._id); setTab('logs'); }}
                          >
                            <ScrollText className="h-3.5 w-3.5" /> Logs
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => {
                              setCustomizeTab('profile');
                              setCustomizeModal({
                                _id: org._id,
                                companyName: org.companyName || '',
                                website: org.website || '',
                                hrEmail: org.hrEmail || '',
                                contactPhone: org.contactPhone || '',
                                address: org.address || '',
                                country: org.country || 'India',
                                timezone: org.timezone || 'Asia/Kolkata',
                                currency: { code: org.currency?.code || 'INR', symbol: org.currency?.symbol || 'Rs.' },
                                taxDetails: {
                                  gstin: org.taxDetails?.gstin || '',
                                  pan: org.taxDetails?.pan || '',
                                  tan: org.taxDetails?.tan || '',
                                },
                                workingDays: org.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                                workingHours: {
                                  start: org.workingHours?.start || '09:30',
                                  end: org.workingHours?.end || '18:30',
                                  breakDurationMinutes: org.workingHours?.breakDurationMinutes ?? 60,
                                },
                                plan: org.plan || 'ENTERPRISE',
                                subscriptionStatus: org.subscriptionStatus || 'ACTIVE',
                                featureFlags: { ...(org.featureFlags || {}) },
                                branding: {
                                  ...(org.branding || {}),
                                  companyName: org.branding?.companyName || org.companyName || '',
                                  portalTitle: org.branding?.portalTitle || `${org.companyName || 'HRMS'} — HRMS`,
                                  primaryColor: org.branding?.primaryColor || org.brandColor || '#4f46e5',
                                  secondaryColor: org.branding?.secondaryColor || '#0f172a',
                                  accentColor: org.branding?.accentColor || '#06b6d4',
                                  fontFamily: org.branding?.fontFamily || 'Inter',
                                  themeMode: org.branding?.themeMode || 'light',
                                  headerTagline: org.branding?.headerTagline || '',
                                  footerText: org.branding?.footerText || '',
                                  emailSignature: org.branding?.emailSignature || '',
                                  dashboardWelcomeBanner: {
                                    enabled: org.branding?.dashboardWelcomeBanner?.enabled !== false,
                                    title: org.branding?.dashboardWelcomeBanner?.title || '',
                                    subtitle: org.branding?.dashboardWelcomeBanner?.subtitle || '',
                                  },
                                  emailTemplates: {
                                    ...(org.branding?.emailTemplates || {}),
                                    greetingPrefix: org.branding?.emailTemplates?.greetingPrefix || 'Dear',
                                    footerNote: org.branding?.emailTemplates?.footerNote || '',
                                  },
                                },
                                rolePermissions: JSON.parse(JSON.stringify(org.rolePermissions || {})),
                                activeRole: 'HR_ADMIN',
                              });
                            }}
                          >
                            <Wrench className="h-3.5 w-3.5" /> Customize
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => setFlagsModal({ ...org, featureFlags: { ...(org.featureFlags || {}) } })}
                          >
                            <Sliders className="h-3.5 w-3.5" /> Flags
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => setBillingModal({
                              _id: org._id,
                              companyName: org.companyName,
                              plan: org.plan || 'ENTERPRISE',
                              billingCycle: org.billingCycle || 'ANNUAL',
                              subscriptionStatus: org.subscriptionStatus || 'ACTIVE',
                              appliedOfferCode: org.appliedOfferCode || '',
                              whiteLabelEnabled: Boolean(org.whiteLabelAddon?.enabled) || org.featureFlags?.customBranding === true,
                              whiteLabelGrantedFree: Boolean(org.whiteLabelAddon?.grantedByMasterAdmin),
                              customPricing: {
                                enabled: Boolean(org.customPricing?.enabled),
                                customMonthlyInr: org.customPricing?.customMonthlyInr || 0,
                                customDiscountPct: org.customPricing?.customDiscountPct || 0,
                                note: org.customPricing?.note || '',
                              },
                            })}
                          >
                            <CreditCard className="h-3.5 w-3.5" /> Billing
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => setResetModal(org)}
                          >
                            <KeyRound className="h-3.5 w-3.5" /> Reset Pwd
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-2 py-1 text-xs"
                            onClick={() => handleBackup(org)}
                          >
                            <Download className="h-3.5 w-3.5" /> Backup
                          </button>
                          {org.status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              className="btn-primary px-2 py-1 text-xs"
                              onClick={() => toggleStatusMutation.mutate({ id: org._id, suspend: false })}
                            >
                              <PlayCircle className="h-3.5 w-3.5" /> Activate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn-danger px-2 py-1 text-xs"
                              onClick={() => toggleStatusMutation.mutate({ id: org._id, suspend: true })}
                            >
                              <PauseCircle className="h-3.5 w-3.5" /> Suspend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Platform Analytics & Latest Backups */}
      {tab === 'analytics' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="text-sm font-semibold text-gray-900">Workforce Distribution by Organization</h2>
            <div className="mt-4 space-y-3">
              {(analytics.organizations || []).map((org) => {
                const pct = Math.max(4, Math.round(((org.employeeCount || 0) / maxOrgEmployees) * 100));
                return (
                  <div key={org._id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-gray-800">{org.companyName}</span>
                      <span className="text-gray-500">{org.employeeCount || 0} employees · {formatBytes(org.storageUsageBytes)}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: org.branding?.primaryColor || '#4f46e5' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="text-sm font-semibold text-gray-900">Latest Backups & Recent Activity</h2>
            <div className="mt-3 space-y-2">
              {latestBackups.length === 0 ? (
                <p className="text-xs text-gray-500">No backups exported yet. Click "Backup" on any organization to snapshot.</p>
              ) : (
                latestBackups.map((b, i) => (
                  <div key={b._id || i} className="flex items-center justify-between rounded-lg border border-gray-100 p-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-gray-800">{b.organizationName} ({b.organizationId})</p>
                      <p className="text-gray-500">{b.recordCount} records · {formatBytes(b.sizeBytes)}</p>
                    </div>
                    <span className="text-gray-400">{new Date(b.exportedAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-gray-500">Recent Platform Activities</h3>
            <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs">
              {(analytics.recentAuditLogs || []).slice(0, 8).map((l) => (
                <div key={l._id} className="flex justify-between border-b border-gray-50 py-1">
                  <span className="text-gray-700"><strong>{l.action}</strong> · {l.userEmail || 'System'}</span>
                  <span className="text-gray-400">{new Date(l.createdAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Broadcast Tab */}
      {tab === 'broadcast' && (
        <div className="card max-w-2xl p-6">
          <h2 className="text-base font-semibold text-gray-900">Broadcast Platform Announcement</h2>
          <p className="mt-1 text-sm text-gray-500">Sends an announcement and in-app notification to all active tenant organizations.</p>
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              broadcastMutation.mutate(broadcast);
            }}
          >
            <FormField label="Title" required>
              <input className="input" required value={broadcast.title} onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })} placeholder="Scheduled Maintenance / New Feature Release" />
            </FormField>
            <FormField label="Priority">
              <select className="input" value={broadcast.priority} onChange={(e) => setBroadcast({ ...broadcast, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </FormField>
            <FormField label="Message" required>
              <textarea className="input" rows={4} required value={broadcast.description} onChange={(e) => setBroadcast({ ...broadcast, description: e.target.value })} placeholder="Write your platform-wide announcement..." />
            </FormField>
            <button type="submit" className="btn-primary" disabled={broadcastMutation.isPending}>
              <Megaphone className="h-4 w-4" /> {broadcastMutation.isPending ? 'Broadcasting...' : 'Send Broadcast'}
            </button>
          </form>
        </div>
      )}

      {/* Platform Audit & Application Logs */}
      {tab === 'logs' && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-gray-200 p-4">
            <h2 className="text-sm font-semibold text-gray-900">Cross-Tenant Audit & Application Logs</h2>
            <select className="input max-w-xs" value={logOrgFilter} onChange={(e) => setLogOrgFilter(e.target.value)}>
              <option value="">All Organizations</option>
              {(analytics.organizations || []).map((o) => (
                <option key={o._id} value={o._id}>{o.companyName} ({o.organizationId})</option>
              ))}
            </select>
          </div>
          {loadingLogs ? (
            <div className="flex justify-center p-8"><Spinner /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50 text-left font-semibold uppercase text-gray-500">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Organization</th>
                    <th className="px-4 py-2.5">Actor</th>
                    <th className="px-4 py-2.5">Module / Action</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">IP / Browser</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(logsRes?.data?.data || []).map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-2.5 text-gray-500">{new Date(log.createdAt).toLocaleString()}</td>
                      <td className="px-4 py-2.5 font-medium text-gray-700">{log.organization?.companyName || 'Platform'}</td>
                      <td className="px-4 py-2.5 text-gray-700">{log.userEmail || 'System'}</td>
                      <td className="px-4 py-2.5"><span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono">{log.module}:{log.action}</span></td>
                      <td className="px-4 py-2.5"><span className={log.status === 'FAILURE' ? 'text-red-600 font-semibold' : 'text-emerald-600'}>{log.status || 'SUCCESS'}</span></td>
                      <td className="px-4 py-2.5 text-gray-500">{log.ipAddress || '—'} · {log.browser || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Server & Health Telemetry */}
      {tab === 'server' && server && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="card space-y-2 p-5 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-gray-900">
              <Activity className="h-4 w-4 text-emerald-600" /> API & CPU Status
            </h3>
            <p className="text-gray-600">API Status: <span className="font-semibold text-emerald-600">{server.apiStatus || 'ONLINE'}</span></p>
            <p className="text-gray-600">CPU Cores: <span className="font-medium">{server.cpu?.cores || 1}</span></p>
            <p className="text-gray-600">CPU Load / Usage: <span className="font-medium">{server.cpu?.usagePercent ?? 0}% (1m: {server.cpu?.loadAvg1m ?? 0})</span></p>
            <p className="text-gray-600">Uptime: <span className="font-medium">{Math.floor((server.uptimeSeconds || 0) / 60)} mins</span></p>
            <p className="text-gray-600">Node: <span className="font-mono text-xs">{server.nodeVersion}</span></p>
          </div>
          <div className="card space-y-2 p-5 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-gray-900">
              <Server className="h-4 w-4 text-indigo-600" /> RAM & Disk Usage
            </h3>
            <p className="text-gray-600">Process RSS: <span className="font-medium">{server.memory?.rssMB} MB</span></p>
            <p className="text-gray-600">Heap Used / Total: <span className="font-medium">{server.memory?.heapUsedMB} MB / {server.memory?.heapTotalMB} MB</span></p>
            <p className="text-gray-600">System Free / Total: <span className="font-medium">{server.memory?.systemFreeMB} MB / {server.memory?.systemTotalMB} MB</span></p>
            <p className="text-gray-600">
              Disk Usage: <span className="font-medium">{server.disk?.usedPercent !== null ? `${server.disk.usedPercent}% (${server.disk.freeGB} GB free / ${server.disk.totalGB} GB)` : 'N/A'}</span>
            </p>
          </div>
          <div className="card space-y-2 p-5 text-sm">
            <h3 className="flex items-center gap-2 font-semibold text-gray-900">
              <Database className="h-4 w-4 text-amber-600" /> Database Status
            </h3>
            <p className="text-gray-600">Status: <span className="font-semibold text-emerald-600">{server.databaseStatus || 'CONNECTED'}</span></p>
            <p className="text-gray-600">Database: <span className="font-mono font-medium">{server.database?.name}</span></p>
            <p className="text-gray-600">Collections: <span className="font-medium">{server.database?.collections}</span></p>
            <p className="text-gray-600">Total Objects: <span className="font-medium">{server.database?.objects}</span></p>
            <p className="text-gray-600">Data / Storage Size: <span className="font-medium">{server.database?.dataSizeMB} MB / {server.database?.storageSizeMB} MB</span></p>
          </div>
        </div>
      )}

      {/* View Organization Modal */}
      <Modal open={Boolean(viewOrg)} onClose={() => setViewOrg(null)} title={`Organization Details — ${viewOrg?.companyName || ''}`} size="lg">
        {viewOrg && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="text-gray-500">Org ID:</span> <strong>{viewOrg.organizationId}</strong></div>
            <div><span className="text-gray-500">Status:</span> <StatusBadge status={viewOrg.status} /></div>
            <div><span className="text-gray-500">Plan:</span> <strong>{viewOrg.plan} ({viewOrg.subscriptionStatus})</strong></div>
            <div><span className="text-gray-500">HR Email:</span> <strong>{viewOrg.hrEmail || '—'}</strong></div>
            <div><span className="text-gray-500">Country / TZ:</span> <strong>{viewOrg.country} · {viewOrg.timezone}</strong></div>
            <div><span className="text-gray-500">Currency:</span> <strong>{viewOrg.currency?.code} ({viewOrg.currency?.symbol})</strong></div>
            <div><span className="text-gray-500">Employees:</span> <strong>{viewOrg.employeeCount}</strong></div>
            <div><span className="text-gray-500">Storage Used:</span> <strong>{formatBytes(viewOrg.storageUsageBytes)}</strong></div>
            <div className="col-span-2"><span className="text-gray-500">Address:</span> <strong>{viewOrg.address || '—'}</strong></div>
          </div>
        )}
      </Modal>

      {/* View Usage Modal */}
      <Modal open={Boolean(usageOrg)} onClose={() => setUsageOrg(null)} title={`Resource Usage — ${usageOrg?.companyName || ''}`}>
        {usageOrg && (
          <div className="space-y-3 text-sm">
            <p>Active Employees: <strong>{usageOrg.employeeCount ?? 0}</strong></p>
            <p>Login Accounts: <strong>{usageOrg.userCount ?? 0}</strong></p>
            <p>Estimated Storage Usage: <strong>{formatBytes(usageOrg.storageUsageBytes)}</strong></p>
            <p>Enabled Modules: <strong>{Object.entries(usageOrg.featureFlags || {}).filter(([, v]) => v !== false).map(([k]) => k).join(', ')}</strong></p>
          </div>
        )}
      </Modal>

      {/* Create Organization Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Tenant Organization" size="lg">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate(newOrg);
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Company Name" required>
              <input className="input" required value={newOrg.companyName} onChange={(e) => setNewOrg({ ...newOrg, companyName: e.target.value })} placeholder="Acme Technologies Pvt Ltd" />
            </FormField>
            <FormField label="Organization ID (optional)">
              <input className="input uppercase" value={newOrg.organizationId} onChange={(e) => setNewOrg({ ...newOrg, organizationId: e.target.value })} placeholder="ORG-ACME" />
            </FormField>
            <FormField label="HR Contact Email (optional)">
              <input className="input" type="email" value={newOrg.hrEmail} onChange={(e) => setNewOrg({ ...newOrg, hrEmail: e.target.value })} placeholder="hr@acme.com (optional)" />
            </FormField>
            <FormField label="Brand Primary Color">
              <input className="h-10 w-full cursor-pointer rounded-lg border border-gray-300 p-1" type="color" value={newOrg.brandColor} onChange={(e) => setNewOrg({ ...newOrg, brandColor: e.target.value })} />
            </FormField>
            <FormField label="Admin First Name (optional)">
              <input className="input" value={newOrg.adminFirstName} onChange={(e) => setNewOrg({ ...newOrg, adminFirstName: e.target.value })} placeholder="Priya (optional)" />
            </FormField>
            <FormField label="Admin Last Name">
              <input className="input" value={newOrg.adminLastName} onChange={(e) => setNewOrg({ ...newOrg, adminLastName: e.target.value })} placeholder="Nair" />
            </FormField>
            <FormField label="Company Super Admin Email" required>
              <input className="input" type="email" required value={newOrg.adminEmail} onChange={(e) => setNewOrg({ ...newOrg, adminEmail: e.target.value })} placeholder="admin@acme.com" />
            </FormField>
            <FormField label="Initial Password" required>
              <input className="input" type="password" minLength={8} required value={newOrg.adminPassword} onChange={(e) => setNewOrg({ ...newOrg, adminPassword: e.target.value })} placeholder="Min 8 characters" />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Organization'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Org Admin Password Modal */}
      <Modal open={Boolean(resetModal)} onClose={() => setResetModal(null)} title={`Reset Admin Password — ${resetModal?.companyName || ''}`}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            resetPwdMutation.mutate({ id: resetModal._id, newPassword: newPwd });
          }}
        >
          <FormField label="New Admin Password (min 8 chars)" required>
            <input className="input" type="password" minLength={8} required value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setResetModal(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={resetPwdMutation.isPending}>Reset Password</button>
          </div>
        </form>
      </Modal>

      {/* Feature Flags & Subscription Modal */}
      <Modal open={Boolean(flagsModal)} onClose={() => setFlagsModal(null)} title={`Feature Flags & Plan — ${flagsModal?.companyName || ''}`}>
        {flagsModal && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Plan">
                <select className="input" value={flagsModal.plan || 'ENTERPRISE'} onChange={(e) => setFlagsModal({ ...flagsModal, plan: e.target.value })}>
                  <option value="STARTER">Starter ($49/mo)</option>
                  <option value="PRO">Pro ($199/mo)</option>
                  <option value="ENTERPRISE">Enterprise ($499/mo)</option>
                </select>
              </FormField>
              <FormField label="Subscription">
                <select className="input" value={flagsModal.subscriptionStatus || 'ACTIVE'} onChange={(e) => setFlagsModal({ ...flagsModal, subscriptionStatus: e.target.value })}>
                  <option value="ACTIVE">Active</option>
                  <option value="TRIAL">Trial</option>
                  <option value="PAST_DUE">Past Due</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </select>
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 p-3">
              {Object.entries(FEATURE_LABELS).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={flagsModal.featureFlags?.[key] !== false}
                    onChange={(e) => setFlagsModal({
                      ...flagsModal,
                      featureFlags: { ...(flagsModal.featureFlags || {}), [key]: e.target.checked },
                    })}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setFlagsModal(null)}>Cancel</button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => updateFlagsMutation.mutate({
                  id: flagsModal._id,
                  featureFlags: flagsModal.featureFlags,
                  plan: flagsModal.plan,
                  subscriptionStatus: flagsModal.subscriptionStatus,
                })}
              >
                Save Flags
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Restore Backup Modal */}
      <Modal open={restoreOpen} onClose={() => setRestoreOpen(false)} title="Restore Organization Backup">
        <div className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>Upload a JSON backup file exported from this Master Console to restore an organization.</span>
          </div>
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => setRestoreJson(String(reader.result || ''));
              reader.readAsText(file);
            }}
          />
            <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setRestoreOpen(false)}>Cancel</button>
            <button
              type="button"
              className="btn-primary"
              disabled={!restoreJson || restoreMutation.isPending}
              onClick={() => {
                try {
                  restoreMutation.mutate(JSON.parse(restoreJson));
                } catch {
                  toast.error('Invalid JSON backup file');
                }
              }}
            >
              Restore Now
            </button>
          </div>
        </div>
      </Modal>

      {/* Live Watch Tab — Everything visible on one screen */}
      {tab === 'watch' && (
        <div className="space-y-5">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Watching Organization</p>
                <select
                  className="input mt-1 min-w-[260px]"
                  value={activeWatchOrgId}
                  onChange={(e) => setWatchOrgId(e.target.value)}
                >
                  {(analytics.organizations || []).map((o) => (
                    <option key={o._id} value={o._id}>
                      {o.companyName} ({o.organizationId}) — {o.usageSummary?.usageStatus || 'Never Used'}
                    </option>
                  ))}
                </select>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                Live · Auto-refresh 15s
              </span>
            </div>
            <button type="button" className="btn-secondary" onClick={() => refetchWatch()}>
              <RefreshCw className="h-4 w-4" /> Refresh Now
            </button>
          </div>

          {loadingWatch ? (
            <div className="flex justify-center py-12"><Spinner /></div>
          ) : !watchRes?.data?.data ? (
            <EmptyState icon={Activity} title="Select an organization" description="Choose an organization above to watch live logins, usage, and configuration changes." />
          ) : (() => {
            const w = watchRes.data.data;
            const ws = w.summary || {};
            const mod = w.moduleUsage || {};
            return (
              <div className="space-y-5">
                {/* Watch KPI Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="card p-4">
                    <p className="text-xs text-gray-500">Software Usage</p>
                    <p className="mt-1 text-lg font-bold text-gray-900">{ws.usageStatus}</p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Last active: {ws.lastActivityAt ? new Date(ws.lastActivityAt).toLocaleString() : 'Never'}
                    </p>
                  </div>
                  <div className="card p-4">
                    <p className="text-xs text-gray-500">Successful Logins</p>
                    <p className="mt-1 text-2xl font-bold text-indigo-700">{ws.totalLogins ?? 0}</p>
                    <p className="mt-0.5 text-xs text-gray-500">24h: {ws.logins24h ?? 0} · 7d: {ws.logins7d ?? 0} · 30d: {ws.logins30d ?? 0}</p>
                  </div>
                  <div className="card p-4">
                    <p className="text-xs text-gray-500">Failed / Blocked Logins</p>
                    <p className={`mt-1 text-2xl font-bold ${(ws.failedLogins || 0) > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                      {ws.failedLogins ?? 0}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500">Wrong password or denied IP/device</p>
                  </div>
                  <div className="card p-4">
                    <p className="text-xs text-gray-500">Changes Made</p>
                    <p className="mt-1 text-2xl font-bold text-amber-700">{ws.totalChanges ?? 0}</p>
                    <p className="mt-0.5 text-xs text-gray-500">Settings, employees, payroll, docs</p>
                  </div>
                  <div className="card p-4">
                    <p className="text-xs text-gray-500">Users & Last Login</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-700">{ws.activeUsers ?? 0} / {ws.totalUsers ?? 0}</p>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Last: {ws.lastLoginAt ? new Date(ws.lastLoginAt).toLocaleString() : 'Never'}
                    </p>
                  </div>
                </div>

                {/* Module Adoption Grid */}
                <div className="card p-4">
                  <h3 className="text-sm font-semibold text-gray-900">Module Usage (Data Created by This Organization)</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                    {[
                      ['Employees', mod.employees],
                      ['Attendance', mod.attendance],
                      ['Leaves', mod.leaves],
                      ['Payslips', mod.payslips],
                      ['Documents', mod.documents],
                      ['Daily Reports', mod.dailyReports],
                      ['Sales Leads', mod.leads],
                      ['Assets', mod.assets],
                    ].map(([label, val]) => (
                      <div key={label} className="rounded-lg border border-gray-200 bg-gray-50 p-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900">{val ?? 0}</p>
                        <p className="text-[11px] text-gray-500">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* User Login Breakdown + Recent Changes side by side */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  <div className="card overflow-hidden">
                    <div className="border-b border-gray-200 px-4 py-3">
                      <h3 className="text-sm font-semibold text-gray-900">User Login & Check-In History</h3>
                      <p className="text-xs text-gray-500">How many times each user logged in, failed, or made changes.</p>
                    </div>
                    <div className="max-h-96 overflow-auto">
                      <table className="min-w-full divide-y divide-gray-200 text-xs">
                        <thead className="bg-gray-50 text-left font-semibold text-gray-500">
                          <tr>
                            <th className="px-3 py-2">User</th>
                            <th className="px-3 py-2">Logins</th>
                            <th className="px-3 py-2">Failed</th>
                            <th className="px-3 py-2">Changes</th>
                            <th className="px-3 py-2">Last Login / IP</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(w.userLogins || []).map((u) => (
                            <tr key={u._id}>
                              <td className="px-3 py-2">
                                <p className="font-medium text-gray-900">{u.email}</p>
                                <p className="text-[11px] text-gray-400">{u.role} · {u.isActive ? 'Active' : 'Inactive'}</p>
                              </td>
                              <td className="px-3 py-2 font-semibold text-indigo-700">{u.loginCount}</td>
                              <td className={`px-3 py-2 font-semibold ${u.failedCount > 0 ? 'text-red-600' : 'text-gray-500'}`}>{u.failedCount}</td>
                              <td className="px-3 py-2 font-semibold text-amber-700">{u.changesCount}</td>
                              <td className="px-3 py-2 text-gray-500">
                                <p>{u.lastLogin ? new Date(u.lastLogin).toLocaleString() : 'Never'}</p>
                                {u.lastLoginIp && <p className="font-mono text-[10px] text-gray-400">{u.lastLoginIp}</p>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="card overflow-hidden">
                    <div className="border-b border-gray-200 px-4 py-3">
                      <h3 className="text-sm font-semibold text-gray-900">What Did They Change?</h3>
                      <p className="text-xs text-gray-500">Settings, branding, employees, payroll, and policy updates.</p>
                    </div>
                    <div className="max-h-96 divide-y divide-gray-100 overflow-auto">
                      {(w.recentChanges || []).length === 0 ? (
                        <p className="p-6 text-center text-xs text-gray-500">No configuration or data changes recorded yet.</p>
                      ) : (
                        w.recentChanges.map((ch) => (
                          <div key={ch._id} className="p-3 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                                {ch.action}
                              </span>
                              <span className="text-[11px] text-gray-400">{new Date(ch.createdAt).toLocaleString()}</span>
                            </div>
                            <p className="mt-1 font-medium text-gray-900">
                              {ch.userEmail || 'System'} · <span className="text-gray-500">{ch.module}</span>
                              {ch.recordLabel ? ` · ${ch.recordLabel}` : ''}
                            </p>
                            {ch.newValue && (
                              <p className="mt-1 truncate font-mono text-[11px] text-gray-500">
                                {typeof ch.newValue === 'string' ? ch.newValue : JSON.stringify(ch.newValue)}
                              </p>
                            )}
                            <p className="mt-0.5 text-[10px] text-gray-400">{ch.ipAddress || '—'} · {ch.browser || '—'}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Combined Live Activity Feed */}
                <div className="card overflow-hidden">
                  <div className="border-b border-gray-200 px-4 py-3">
                    <h3 className="text-sm font-semibold text-gray-900">Live Activity Timeline (All Logins & Actions)</h3>
                  </div>
                  <div className="max-h-80 overflow-auto">
                    <table className="min-w-full divide-y divide-gray-200 text-xs">
                      <thead className="bg-gray-50 text-left font-semibold text-gray-500">
                        <tr>
                          <th className="px-3 py-2">Time</th>
                          <th className="px-3 py-2">User</th>
                          <th className="px-3 py-2">Action</th>
                          <th className="px-3 py-2">Module / Target</th>
                          <th className="px-3 py-2">IP / Device</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {(w.timeline || []).map((ev) => (
                          <tr key={ev._id}>
                            <td className="whitespace-nowrap px-3 py-2 text-gray-500">{new Date(ev.createdAt).toLocaleString()}</td>
                            <td className="px-3 py-2 font-medium text-gray-900">{ev.userEmail || '—'}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-indigo-700">{ev.action}</td>
                            <td className="px-3 py-2 text-gray-600">{ev.module}{ev.recordLabel ? ` · ${ev.recordLabel}` : ''}</td>
                            <td className="px-3 py-2 text-gray-400">{ev.ipAddress || '—'} · {ev.browser || '—'}</td>
                            <td className="px-3 py-2"><StatusBadge status={ev.status || 'SUCCESS'} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Master Admin Pricing & Offers Tab */}
      {tab === 'pricing' && (
        <div className="space-y-6">
          <div className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">Subscription Plan Pricing (INR)</h2>
                <p className="text-xs text-gray-500">Changes immediately update billing across all organizations.</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                  White-Label (₹/mo)
                  <input
                    type="number"
                    className="input w-24 py-1.5 text-xs"
                    min={0}
                    value={whiteLabelPriceDraft}
                    onChange={(e) => setWhiteLabelPriceDraft(Number(e.target.value))}
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
                  GST (%)
                  <input
                    type="number"
                    className="input w-20 py-1.5 text-xs"
                    min={0}
                    max={30}
                    value={gstDraft}
                    onChange={(e) => setGstDraft(Number(e.target.value))}
                  />
                </label>
                <button
                  type="button"
                  className="btn-primary text-xs"
                  disabled={savePricingMutation.isPending}
                  onClick={() => savePricingMutation.mutate({ gstRatePct: gstDraft, whiteLabelPriceInr: whiteLabelPriceDraft, plans: pricingDraft })}
                >
                  Save Pricing
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {pricingDraft.map((p, idx) => (
                <div key={p.code} className="rounded-xl border border-gray-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-primary-700">{p.code}</span>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                      <input
                        type="checkbox"
                        checked={p.recommended}
                        onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, recommended: e.target.checked } : x)))}
                      />
                      Recommended
                    </label>
                  </div>
                  <FormField label="Plan Display Name">
                    <input
                      className="input py-1.5 text-xs"
                      value={p.name}
                      onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-2">
                    <FormField label="Base Price (₹/mo)">
                      <input
                        type="number"
                        className="input py-1.5 text-xs"
                        value={p.basePriceInr}
                        onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, basePriceInr: Number(e.target.value) } : x)))}
                      />
                    </FormField>
                    <FormField label="Included Employees">
                      <input
                        type="number"
                        className="input py-1.5 text-xs"
                        value={p.includedEmployees}
                        onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, includedEmployees: Number(e.target.value) } : x)))}
                      />
                    </FormField>
                    <FormField label="Extra Emp (₹/mo)">
                      <input
                        type="number"
                        className="input py-1.5 text-xs"
                        value={p.extraPerEmployeeInr}
                        onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, extraPerEmployeeInr: Number(e.target.value) } : x)))}
                      />
                    </FormField>
                    <FormField label="Annual Discount (%)">
                      <input
                        type="number"
                        className="input py-1.5 text-xs"
                        value={p.annualDiscountPct}
                        onChange={(e) => setPricingDraft((arr) => arr.map((x, i) => (i === idx ? { ...x, annualDiscountPct: Number(e.target.value) } : x)))}
                      />
                    </FormField>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card space-y-4 p-5">
            <div>
              <h2 className="text-base font-bold text-gray-900">Promotional Offers & Promo Codes</h2>
              <p className="text-xs text-gray-500">Create discount codes that Company Super Admins can apply or you can assign directly.</p>
            </div>
            <form
              className="grid grid-cols-1 gap-3 rounded-xl bg-gray-50 p-4 sm:grid-cols-5"
              onSubmit={(e) => {
                e.preventDefault();
                createOfferMutation.mutate({
                  ...newOffer,
                  discountValue: Number(newOffer.discountValue),
                  validUntil: newOffer.validUntil || null,
                });
              }}
            >
              <FormField label="Promo Code" required>
                <input className="input py-1.5 text-xs uppercase" required placeholder="LAUNCH20" value={newOffer.code} onChange={(e) => setNewOffer({ ...newOffer, code: e.target.value })} />
              </FormField>
              <FormField label="Offer Title" required>
                <input className="input py-1.5 text-xs" required placeholder="Launch 20% Discount" value={newOffer.title} onChange={(e) => setNewOffer({ ...newOffer, title: e.target.value })} />
              </FormField>
              <FormField label="Discount Type">
                <select className="input py-1.5 text-xs" value={newOffer.discountType} onChange={(e) => setNewOffer({ ...newOffer, discountType: e.target.value })}>
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FLAT_INR">Flat Amount (₹)</option>
                </select>
              </FormField>
              <FormField label="Value" required>
                <input type="number" className="input py-1.5 text-xs" required min={1} value={newOffer.discountValue} onChange={(e) => setNewOffer({ ...newOffer, discountValue: e.target.value })} />
              </FormField>
              <div className="flex items-end">
                <button type="submit" className="btn-primary w-full py-2 text-xs" disabled={createOfferMutation.isPending}>
                  <Plus className="h-3.5 w-3.5" /> Create Offer
                </button>
              </div>
            </form>

            <div className="divide-y divide-gray-100">
              {(pricingRes?.data?.data?.offers || []).map((o) => (
                <div key={o._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                  <div>
                    <span className="rounded bg-primary-50 px-2 py-0.5 font-mono font-bold text-primary-700">{o.code}</span>
                    <span className="ml-2 font-semibold text-gray-900">{o.title}</span>
                    <span className="ml-2 text-gray-500">
                      ({o.discountType === 'PERCENTAGE' ? `${o.discountValue}% off` : `₹${o.discountValue} off`})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className={`rounded px-2.5 py-1 font-medium ${o.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}
                      onClick={() => toggleOfferMutation.mutate(o._id)}
                    >
                      {o.isActive ? 'Active' : 'Paused'}
                    </button>
                    <button type="button" className="btn-danger px-2 py-1" onClick={() => deleteOfferMutation.mutate(o._id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Per-Organization Billing & Custom Price Override Modal */}
      <Modal open={!!billingModal} onClose={() => setBillingModal(null)} title={`Billing & Custom Pricing — ${billingModal?.companyName || ''}`}>
        {billingModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              applyOrgPricingMutation.mutate({
                id: billingModal._id,
                payload: {
                  plan: billingModal.plan,
                  billingCycle: billingModal.billingCycle,
                  subscriptionStatus: billingModal.subscriptionStatus,
                  appliedOfferCode: billingModal.appliedOfferCode,
                  whiteLabelEnabled: billingModal.whiteLabelEnabled,
                  whiteLabelGrantedFree: billingModal.whiteLabelGrantedFree,
                  customPricing: billingModal.customPricing,
                },
              });
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Plan">
                <select className="input" value={billingModal.plan} onChange={(e) => setBillingModal({ ...billingModal, plan: e.target.value })}>
                  <option value="STARTER">Starter</option>
                  <option value="PRO">Growth (PRO)</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </select>
              </FormField>
              <FormField label="Billing Cycle">
                <select className="input" value={billingModal.billingCycle} onChange={(e) => setBillingModal({ ...billingModal, billingCycle: e.target.value })}>
                  <option value="MONTHLY">Monthly</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </FormField>
              <FormField label="Status">
                <select className="input" value={billingModal.subscriptionStatus} onChange={(e) => setBillingModal({ ...billingModal, subscriptionStatus: e.target.value })}>
                  <option value="ACTIVE">Active</option>
                  <option value="TRIAL">Trial</option>
                  <option value="PAST_DUE">Past Due</option>
                </select>
              </FormField>
              <FormField label="Applied Promo Code">
                <input
                  className="input uppercase"
                  placeholder="Optional code"
                  value={billingModal.appliedOfferCode}
                  onChange={(e) => setBillingModal({ ...billingModal, appliedOfferCode: e.target.value })}
                />
              </FormField>
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
                <input
                  type="checkbox"
                  checked={billingModal.whiteLabelEnabled}
                  onChange={(e) => setBillingModal({ ...billingModal, whiteLabelEnabled: e.target.checked })}
                />
                Allow White-Label Branding (Logo, Favicon, Colors, Theme)
              </label>
              {billingModal.whiteLabelEnabled && (
                <label className="block pl-6 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    className="mr-2"
                    checked={billingModal.whiteLabelGrantedFree}
                    onChange={(e) => setBillingModal({ ...billingModal, whiteLabelGrantedFree: e.target.checked })}
                  />
                  Grant White-Label Free (Master Admin Complimentary Override)
                </label>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-3">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
                <input
                  type="checkbox"
                  checked={billingModal.customPricing.enabled}
                  onChange={(e) => setBillingModal({
                    ...billingModal,
                    customPricing: { ...billingModal.customPricing, enabled: e.target.checked },
                  })}
                />
                Enable Custom Price Override for This Organization
              </label>
              {billingModal.customPricing.enabled && (
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Fixed Monthly Amount (₹ ex-GST)">
                    <input
                      type="number"
                      className="input"
                      min={0}
                      value={billingModal.customPricing.customMonthlyInr}
                      onChange={(e) => setBillingModal({
                        ...billingModal,
                        customPricing: { ...billingModal.customPricing, customMonthlyInr: Number(e.target.value) },
                      })}
                    />
                  </FormField>
                  <FormField label="Or Custom Discount (%)">
                    <input
                      type="number"
                      className="input"
                      min={0}
                      max={100}
                      value={billingModal.customPricing.customDiscountPct}
                      onChange={(e) => setBillingModal({
                        ...billingModal,
                        customPricing: { ...billingModal.customPricing, customDiscountPct: Number(e.target.value) },
                      })}
                    />
                  </FormField>
                  <div className="col-span-2">
                    <FormField label="Agreement Note">
                      <input
                        className="input"
                        placeholder="e.g., Special Annual Partner Rate"
                        value={billingModal.customPricing.note}
                        onChange={(e) => setBillingModal({
                          ...billingModal,
                          customPricing: { ...billingModal.customPricing, note: e.target.value },
                        })}
                      />
                    </FormField>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setBillingModal(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={applyOrgPricingMutation.isPending}>
                Save Organization Billing
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Full Organization Customization Modal (every section customizable by Master Admin) */}
      <Modal open={Boolean(customizeModal)} onClose={() => setCustomizeModal(null)} title={`Customize Organization — ${customizeModal?.companyName || ''}`} size="lg">
        {customizeModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const { _id, activeRole, ...rest } = customizeModal;
              customizeOrgMutation.mutate({
                id: _id,
                payload: {
                  ...rest,
                  brandColor: rest.branding?.primaryColor || '#4f46e5',
                },
              });
            }}
          >
            <div className="flex flex-wrap gap-1.5 border-b border-gray-200 pb-2">
              {[
                ['profile', 'Profile & Tax'],
                ['schedule', 'Schedule'],
                ['branding', 'Branding & Email'],
                ['modules', 'Modules & Plan'],
                ['roles', 'Role Permissions'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCustomizeTab(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    customizeTab === id ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {customizeTab === 'profile' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Company Name" required>
                  <input className="input" required value={customizeModal.companyName} onChange={(e) => setCustomizeModal({ ...customizeModal, companyName: e.target.value })} />
                </FormField>
                <FormField label="HR Contact Email (optional)">
                  <input className="input" type="email" value={customizeModal.hrEmail} onChange={(e) => setCustomizeModal({ ...customizeModal, hrEmail: e.target.value })} />
                </FormField>
                <FormField label="Website">
                  <input className="input" value={customizeModal.website} onChange={(e) => setCustomizeModal({ ...customizeModal, website: e.target.value })} placeholder="https://company.com" />
                </FormField>
                <FormField label="Contact Phone">
                  <input className="input" value={customizeModal.contactPhone} onChange={(e) => setCustomizeModal({ ...customizeModal, contactPhone: e.target.value })} />
                </FormField>
                <FormField label="Country">
                  <input className="input" value={customizeModal.country} onChange={(e) => setCustomizeModal({ ...customizeModal, country: e.target.value })} />
                </FormField>
                <FormField label="Timezone">
                  <input className="input" value={customizeModal.timezone} onChange={(e) => setCustomizeModal({ ...customizeModal, timezone: e.target.value })} />
                </FormField>
                <FormField label="Currency Code">
                  <input className="input" value={customizeModal.currency.code} onChange={(e) => setCustomizeModal({ ...customizeModal, currency: { ...customizeModal.currency, code: e.target.value } })} />
                </FormField>
                <FormField label="Currency Symbol">
                  <input className="input" value={customizeModal.currency.symbol} onChange={(e) => setCustomizeModal({ ...customizeModal, currency: { ...customizeModal.currency, symbol: e.target.value } })} />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Address">
                    <input className="input" value={customizeModal.address} onChange={(e) => setCustomizeModal({ ...customizeModal, address: e.target.value })} />
                  </FormField>
                </div>
                <FormField label="GSTIN">
                  <input className="input" value={customizeModal.taxDetails.gstin} onChange={(e) => setCustomizeModal({ ...customizeModal, taxDetails: { ...customizeModal.taxDetails, gstin: e.target.value } })} />
                </FormField>
                <FormField label="PAN / TAN">
                  <div className="grid grid-cols-2 gap-2">
                    <input className="input" placeholder="PAN" value={customizeModal.taxDetails.pan} onChange={(e) => setCustomizeModal({ ...customizeModal, taxDetails: { ...customizeModal.taxDetails, pan: e.target.value } })} />
                    <input className="input" placeholder="TAN" value={customizeModal.taxDetails.tan} onChange={(e) => setCustomizeModal({ ...customizeModal, taxDetails: { ...customizeModal.taxDetails, tan: e.target.value } })} />
                  </div>
                </FormField>
              </div>
            )}

            {customizeTab === 'schedule' && (
              <div className="space-y-3">
                <FormField label="Working Days">
                  <div className="flex flex-wrap gap-2">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                      const active = (customizeModal.workingDays || []).includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setCustomizeModal({
                            ...customizeModal,
                            workingDays: active
                              ? customizeModal.workingDays.filter((d) => d !== day)
                              : [...(customizeModal.workingDays || []), day],
                          })}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                            active ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-gray-200 bg-white text-gray-600'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </FormField>
                <div className="grid grid-cols-3 gap-3">
                  <FormField label="Work Start">
                    <input className="input" type="time" value={customizeModal.workingHours.start} onChange={(e) => setCustomizeModal({ ...customizeModal, workingHours: { ...customizeModal.workingHours, start: e.target.value } })} />
                  </FormField>
                  <FormField label="Work End">
                    <input className="input" type="time" value={customizeModal.workingHours.end} onChange={(e) => setCustomizeModal({ ...customizeModal, workingHours: { ...customizeModal.workingHours, end: e.target.value } })} />
                  </FormField>
                  <FormField label="Break (minutes)">
                    <input className="input" type="number" min={0} max={240} value={customizeModal.workingHours.breakDurationMinutes} onChange={(e) => setCustomizeModal({ ...customizeModal, workingHours: { ...customizeModal.workingHours, breakDurationMinutes: Number(e.target.value) || 0 } })} />
                  </FormField>
                </div>
              </div>
            )}

            {customizeTab === 'branding' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Portal Title">
                  <input className="input" value={customizeModal.branding.portalTitle} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, portalTitle: e.target.value } })} />
                </FormField>
                <FormField label="Header Tagline">
                  <input className="input" value={customizeModal.branding.headerTagline} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, headerTagline: e.target.value } })} />
                </FormField>
                <FormField label="Footer Text">
                  <input className="input" value={customizeModal.branding.footerText} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, footerText: e.target.value } })} />
                </FormField>
                <FormField label="Theme Mode">
                  <select className="input" value={customizeModal.branding.themeMode} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, themeMode: e.target.value } })}>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="auto">Auto</option>
                  </select>
                </FormField>
                <FormField label="Primary / Secondary / Accent Colors">
                  <div className="flex items-center gap-2">
                    <input className="h-9 w-14 cursor-pointer rounded border p-0.5" type="color" value={customizeModal.branding.primaryColor} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, primaryColor: e.target.value } })} />
                    <input className="h-9 w-14 cursor-pointer rounded border p-0.5" type="color" value={customizeModal.branding.secondaryColor} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, secondaryColor: e.target.value } })} />
                    <input className="h-9 w-14 cursor-pointer rounded border p-0.5" type="color" value={customizeModal.branding.accentColor} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, accentColor: e.target.value } })} />
                  </div>
                </FormField>
                <FormField label="Font Family">
                  <select className="input" value={customizeModal.branding.fontFamily} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, fontFamily: e.target.value } })}>
                    <option value="Inter">Inter</option>
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="Roboto">Roboto</option>
                    <option value="Poppins">Poppins</option>
                  </select>
                </FormField>
                <FormField label="Welcome Banner Title">
                  <input className="input" value={customizeModal.branding.dashboardWelcomeBanner.title} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, dashboardWelcomeBanner: { ...customizeModal.branding.dashboardWelcomeBanner, title: e.target.value } } })} />
                </FormField>
                <FormField label="Welcome Banner Subtitle">
                  <input className="input" value={customizeModal.branding.dashboardWelcomeBanner.subtitle} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, dashboardWelcomeBanner: { ...customizeModal.branding.dashboardWelcomeBanner, subtitle: e.target.value } } })} />
                </FormField>
                <div className="sm:col-span-2">
                  <FormField label="Email Signature">
                    <textarea className="input" rows={2} value={customizeModal.branding.emailSignature} onChange={(e) => setCustomizeModal({ ...customizeModal, branding: { ...customizeModal.branding, emailSignature: e.target.value } })} />
                  </FormField>
                </div>
              </div>
            )}

            {customizeTab === 'modules' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Plan">
                    <select className="input" value={customizeModal.plan} onChange={(e) => setCustomizeModal({ ...customizeModal, plan: e.target.value })}>
                      <option value="STARTER">Starter</option>
                      <option value="PRO">Growth / Pro</option>
                      <option value="ENTERPRISE">Enterprise</option>
                    </select>
                  </FormField>
                  <FormField label="Subscription Status">
                    <select className="input" value={customizeModal.subscriptionStatus} onChange={(e) => setCustomizeModal({ ...customizeModal, subscriptionStatus: e.target.value })}>
                      <option value="ACTIVE">Active</option>
                      <option value="TRIAL">Trial</option>
                      <option value="PAST_DUE">Past Due</option>
                      <option value="CANCELLED">Cancelled</option>
                      <option value="ENTERPRISE">Enterprise</option>
                    </select>
                  </FormField>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 p-3">
                  {Object.entries(FEATURE_LABELS).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={customizeModal.featureFlags?.[key] !== false}
                        onChange={(e) => setCustomizeModal({
                          ...customizeModal,
                          featureFlags: { ...(customizeModal.featureFlags || {}), [key]: e.target.checked },
                        })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {customizeTab === 'roles' && (
              <div className="space-y-3">
                <FormField label="Role to Customize">
                  <select className="input" value={customizeModal.activeRole} onChange={(e) => setCustomizeModal({ ...customizeModal, activeRole: e.target.value })}>
                    {['HR_ADMIN', 'MANAGER', 'PROJECT_HEAD', 'FINANCE', 'IT_HEAD', 'EMPLOYEE'].map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </FormField>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 p-3">
                  {[
                    ['canViewEmployees', 'View Employees'],
                    ['canManageEmployees', 'Manage Employees'],
                    ['canApproveLeaves', 'Approve Leaves'],
                    ['canViewPayroll', 'View Payroll'],
                    ['canManagePayroll', 'Manage Payroll'],
                    ['canViewReports', 'View Reports'],
                    ['canManageDocuments', 'Manage Documents'],
                    ['canViewAuditLogs', 'View Audit Logs'],
                  ].map(([permKey, permLabel]) => {
                    const roleObj = customizeModal.rolePermissions?.[customizeModal.activeRole] || {};
                    return (
                      <label key={permKey} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                        <input
                          type="checkbox"
                          checked={roleObj[permKey] !== false}
                          onChange={(e) => setCustomizeModal({
                            ...customizeModal,
                            rolePermissions: {
                              ...(customizeModal.rolePermissions || {}),
                              [customizeModal.activeRole]: {
                                ...roleObj,
                                [permKey]: e.target.checked,
                              },
                            },
                          })}
                        />
                        {permLabel}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setCustomizeModal(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={customizeOrgMutation.isPending}>
                {customizeOrgMutation.isPending ? 'Saving...' : 'Save All Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
