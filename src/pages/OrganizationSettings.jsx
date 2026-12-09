import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Palette, ShieldCheck, Save, Upload, Mail, CreditCard, CheckCircle2, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import { organizationAPI } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { Spinner, FormField } from '../components/ui';
import { errorMessage } from '../lib/format';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FONTS = ['Inter', 'Plus Jakarta Sans', 'Poppins', 'Roboto', 'DM Sans', 'System'];
const CONFIGURABLE_ROLES = ['HR_ADMIN', 'MANAGER', 'PROJECT_HEAD', 'FINANCE', 'IT_HEAD', 'DIRECTOR', 'EMPLOYEE'];
const PERM_KEYS = [
  { key: 'viewEmployees', label: 'View Employees' },
  { key: 'manageEmployees', label: 'Manage Employees' },
  { key: 'manageAttendance', label: 'Manage Attendance' },
  { key: 'approveLeave', label: 'Approve Leave' },
  { key: 'managePayroll', label: 'Manage Payroll' },
  { key: 'manageDocuments', label: 'Manage Documents' },
  { key: 'managePolicies', label: 'Manage Policies' },
  { key: 'manageAssets', label: 'Manage Assets' },
  { key: 'viewReports', label: 'View Reports' },
  { key: 'viewLeads', label: 'Access Sales Leads' },
];

export default function OrganizationSettings() {
  const qc = useQueryClient();
  const { user, setOrganization, hasWhiteLabel, hasFeature } = useAuth();
  const isCompanySuperAdmin = ['COMPANY_SUPER_ADMIN', 'FOUNDER_CEO', 'CTO', 'SUPER_ADMIN'].includes(user?.role);
  const [tab, setTab] = useState('profile');
  const [orgForm, setOrgForm] = useState(null);
  const [brandForm, setBrandForm] = useState(null);
  const [rolePerms, setRolePerms] = useState({});
  const [selectedCycle, setSelectedCycle] = useState('ANNUAL');
  const [promoCode, setPromoCode] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['my-organization'],
    queryFn: () => organizationAPI.get(),
  });

  const { data: subRes } = useQuery({
    queryKey: ['my-subscription'],
    queryFn: () => organizationAPI.getSubscription(),
    enabled: isCompanySuperAdmin,
  });

  const subData = subRes?.data?.data;

  const updateSub = useMutation({
    mutationFn: (payload) => organizationAPI.updateSubscription(payload),
    onSuccess: (res) => {
      toast.success('Subscription updated');
      const d = res.data?.data;
      if (d) {
        setOrganization((prev) => prev ? ({
          ...prev,
          plan: d.plan || prev.plan,
          billingCycle: d.billingCycle || prev.billingCycle,
          subscriptionStatus: d.subscriptionStatus || prev.subscriptionStatus,
          featureFlags: d.featureFlags || prev.featureFlags,
          whiteLabelAddon: d.whiteLabelAddon || prev.whiteLabelAddon,
        }) : prev);
      }
      qc.invalidateQueries({ queryKey: ['my-subscription'] });
      qc.invalidateQueries({ queryKey: ['my-organization'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  useEffect(() => {
    const org = data?.data?.data;
    if (!org) return;
    setOrgForm({
      companyName: org.companyName || '',
      website: org.website || '',
      hrEmail: org.hrEmail || '',
      contactPhone: org.contactPhone || '',
      address: org.address || '',
      country: org.country || 'India',
      timezone: org.timezone || 'Asia/Kolkata',
      currency: org.currency || { code: 'INR', symbol: 'Rs.' },
      taxDetails: org.taxDetails || { gstin: '', pan: '', tan: '', registrationNumber: '' },
      workingDays: org.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      workingHours: org.workingHours || { start: '09:30', end: '18:30', breakDurationMinutes: 60 },
      holidayCalendar: org.holidayCalendar || 'India (Standard)',
    });
    setBrandForm({
      companyName: org.branding?.companyName || org.companyName || '',
      companyLogo: org.branding?.companyLogo || org.companyLogo || '',
      favicon: org.branding?.favicon || '',
      portalTitle: org.branding?.portalTitle || '',
      primaryColor: org.branding?.primaryColor || org.brandColor || '#4f46e5',
      secondaryColor: org.branding?.secondaryColor || '#0f172a',
      accentColor: org.branding?.accentColor || '#06b6d4',
      fontFamily: org.branding?.fontFamily || 'Inter',
      themeMode: org.branding?.themeMode || 'light',
      headerText: org.branding?.headerText || '',
      footerText: org.branding?.footerText || '',
      dashboardWelcomeBanner: org.branding?.dashboardWelcomeBanner || { enabled: true, title: '', subtitle: '', backgroundImage: '' },
      emailSignature: org.branding?.emailSignature || '',
      emailTemplates: org.branding?.emailTemplates || { headerBgColor: '#1e293b', buttonColor: '#2563eb', footerNote: '', greetingPrefix: 'Dear' },
      brandAssets: org.branding?.brandAssets || [],
    });
    setRolePerms(org.rolePermissions || {});
  }, [data]);

  const saveOrg = useMutation({
    mutationFn: (payload) => organizationAPI.update(payload),
    onSuccess: (res) => {
      toast.success('Organization profile saved');
      if (res.data?.data) setOrganization(res.data.data);
      qc.invalidateQueries({ queryKey: ['my-organization'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveBranding = useMutation({
    mutationFn: (payload) => organizationAPI.updateBranding(payload),
    onSuccess: (res) => {
      toast.success('Branding updated across the portal');
      if (res.data?.data) setOrganization(res.data.data);
      qc.invalidateQueries({ queryKey: ['my-organization'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const savePerms = useMutation({
    mutationFn: (payload) => organizationAPI.updateRolePermissions(payload),
    onSuccess: () => {
      toast.success('Role permissions saved');
      qc.invalidateQueries({ queryKey: ['my-organization'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const handleAssetUpload = async (file, type) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', type);
      fd.append('name', file.name);
      const res = await organizationAPI.uploadAsset(fd);
      const updatedOrg = res.data?.data?.organization;
      if (updatedOrg) setOrganization(updatedOrg);
      qc.invalidateQueries({ queryKey: ['my-organization'] });
      toast.success(`${type} uploaded`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (isLoading || !orgForm || !brandForm) {
    return <div className="flex h-64 items-center justify-center"><Spinner size="lg" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Organization Settings</h1>
        <p className="page-subtitle">Manage company profile, branding, email templates, role permissions, and billing.</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {[
          { id: 'profile', label: 'Company Profile & Tax', icon: Building2 },
          { id: 'branding', label: 'Branding & Theme', icon: Palette },
          { id: 'email', label: 'Email Templates & Signature', icon: Mail },
          { id: 'roles', label: 'Roles & Permissions', icon: ShieldCheck },
          ...(isCompanySuperAdmin ? [{ id: 'subscription', label: 'Subscription & Billing', icon: CreditCard }] : []),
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

      {tab === 'profile' && (
        <form
          className="card space-y-5 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            saveOrg.mutate(orgForm);
          }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Company Name" required>
              <input className="input" required value={orgForm.companyName} onChange={(e) => setOrgForm({ ...orgForm, companyName: e.target.value })} />
            </FormField>
            <FormField label="Website">
              <input className="input" value={orgForm.website} onChange={(e) => setOrgForm({ ...orgForm, website: e.target.value })} placeholder="https://example.com" />
            </FormField>
            <FormField label="HR Email">
              <input className="input" type="email" value={orgForm.hrEmail} onChange={(e) => setOrgForm({ ...orgForm, hrEmail: e.target.value })} />
            </FormField>
            <FormField label="Contact Phone">
              <input className="input" value={orgForm.contactPhone} onChange={(e) => setOrgForm({ ...orgForm, contactPhone: e.target.value })} />
            </FormField>
            <FormField label="Country">
              <input className="input" value={orgForm.country} onChange={(e) => setOrgForm({ ...orgForm, country: e.target.value })} />
            </FormField>
            <FormField label="Timezone">
              <input className="input" value={orgForm.timezone} onChange={(e) => setOrgForm({ ...orgForm, timezone: e.target.value })} />
            </FormField>
            <FormField label="Currency Code">
              <input className="input" value={orgForm.currency?.code || 'INR'} onChange={(e) => setOrgForm({ ...orgForm, currency: { ...orgForm.currency, code: e.target.value } })} />
            </FormField>
            <FormField label="Currency Symbol">
              <input className="input" value={orgForm.currency?.symbol || 'Rs.'} onChange={(e) => setOrgForm({ ...orgForm, currency: { ...orgForm.currency, symbol: e.target.value } })} />
            </FormField>
            <FormField label="Holiday Calendar">
              <input className="input" value={orgForm.holidayCalendar} onChange={(e) => setOrgForm({ ...orgForm, holidayCalendar: e.target.value })} />
            </FormField>
          </div>

          <FormField label="Registered Address">
            <textarea className="input" rows={2} value={orgForm.address} onChange={(e) => setOrgForm({ ...orgForm, address: e.target.value })} />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <FormField label="GSTIN">
              <input className="input" value={orgForm.taxDetails?.gstin || ''} onChange={(e) => setOrgForm({ ...orgForm, taxDetails: { ...orgForm.taxDetails, gstin: e.target.value } })} />
            </FormField>
            <FormField label="Company PAN">
              <input className="input" value={orgForm.taxDetails?.pan || ''} onChange={(e) => setOrgForm({ ...orgForm, taxDetails: { ...orgForm.taxDetails, pan: e.target.value } })} />
            </FormField>
            <FormField label="TAN">
              <input className="input" value={orgForm.taxDetails?.tan || ''} onChange={(e) => setOrgForm({ ...orgForm, taxDetails: { ...orgForm.taxDetails, tan: e.target.value } })} />
            </FormField>
            <FormField label="CIN / Registration No.">
              <input className="input" value={orgForm.taxDetails?.registrationNumber || ''} onChange={(e) => setOrgForm({ ...orgForm, taxDetails: { ...orgForm.taxDetails, registrationNumber: e.target.value } })} />
            </FormField>
          </div>

          <div>
            <p className="form-label">Working Days</p>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((d) => {
                const checked = orgForm.workingDays.includes(d);
                return (
                  <label key={d} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked ? orgForm.workingDays.filter((x) => x !== d) : [...orgForm.workingDays, d];
                        setOrgForm({ ...orgForm, workingDays: next });
                      }}
                    />
                    {d}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={saveOrg.isPending}>
              <Save className="h-4 w-4" /> {saveOrg.isPending ? 'Saving...' : 'Save Company Profile'}
            </button>
          </div>
        </form>
      )}

      {tab === 'branding' && (
        <form
          className="card space-y-6 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!hasWhiteLabel) return;
            saveBranding.mutate(brandForm);
          }}
        >
          {!hasWhiteLabel && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-amber-900">
                <Lock className="mt-0.5 h-5 w-5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-bold">White-Label Branding Add-On Required</p>
                  <p className="text-xs text-amber-800">
                    Customizing logo, favicon, brand colors, portal title, or dark/light theme requires the monthly White-Label Add-On (or approval from Master Admin).
                  </p>
                </div>
              </div>
              {isCompanySuperAdmin && (
                <button type="button" className="btn-primary flex-shrink-0 text-xs" onClick={() => setTab('subscription')}>
                  Unlock in Subscription & Billing
                </button>
              )}
            </div>
          )}

          <fieldset disabled={!hasWhiteLabel} className={!hasWhiteLabel ? 'space-y-6 opacity-55' : 'space-y-6'}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormField label="Portal Title (Browser Tab)">
              <input className="input" value={brandForm.portalTitle} onChange={(e) => setBrandForm({ ...brandForm, portalTitle: e.target.value })} />
            </FormField>
            <FormField label="Display Company Name">
              <input className="input" value={brandForm.companyName} onChange={(e) => setBrandForm({ ...brandForm, companyName: e.target.value })} />
            </FormField>
            <FormField label="Font Family">
              <select className="input" value={brandForm.fontFamily} onChange={(e) => setBrandForm({ ...brandForm, fontFamily: e.target.value })}>
                {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </FormField>
            <FormField label="Primary Brand Color">
              <div className="flex items-center gap-2">
                <input type="color" className="h-10 w-14 cursor-pointer rounded border border-gray-300" value={brandForm.primaryColor} onChange={(e) => setBrandForm({ ...brandForm, primaryColor: e.target.value })} />
                <input className="input" value={brandForm.primaryColor} onChange={(e) => setBrandForm({ ...brandForm, primaryColor: e.target.value })} />
              </div>
            </FormField>
            <FormField label="Secondary Color">
              <div className="flex items-center gap-2">
                <input type="color" className="h-10 w-14 cursor-pointer rounded border border-gray-300" value={brandForm.secondaryColor} onChange={(e) => setBrandForm({ ...brandForm, secondaryColor: e.target.value })} />
                <input className="input" value={brandForm.secondaryColor} onChange={(e) => setBrandForm({ ...brandForm, secondaryColor: e.target.value })} />
              </div>
            </FormField>
            <FormField label="Accent Color">
              <div className="flex items-center gap-2">
                <input type="color" className="h-10 w-14 cursor-pointer rounded border border-gray-300" value={brandForm.accentColor} onChange={(e) => setBrandForm({ ...brandForm, accentColor: e.target.value })} />
                <input className="input" value={brandForm.accentColor} onChange={(e) => setBrandForm({ ...brandForm, accentColor: e.target.value })} />
              </div>
            </FormField>
            <FormField label="Header Tagline">
              <input className="input" value={brandForm.headerText} onChange={(e) => setBrandForm({ ...brandForm, headerText: e.target.value })} placeholder="Enterprise HR Suite" />
            </FormField>
            <FormField label="Sidebar / Portal Footer">
              <input className="input" value={brandForm.footerText} onChange={(e) => setBrandForm({ ...brandForm, footerText: e.target.value })} placeholder="© 2026 Your Company" />
            </FormField>
            <FormField label="Theme Mode">
              <select className="input" value={brandForm.themeMode} onChange={(e) => setBrandForm({ ...brandForm, themeMode: e.target.value })}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="auto">Auto</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:grid-cols-2">
            <div>
              <p className="text-sm font-medium text-gray-800">Company Logo</p>
              <div className="mt-2 flex items-center gap-3">
                {brandForm.companyLogo && <img src={brandForm.companyLogo} alt="Logo" className="h-10 rounded border bg-white p-1 object-contain" />}
                <label className="btn-secondary cursor-pointer text-xs">
                  <Upload className="h-3.5 w-3.5" /> Upload Logo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAssetUpload(e.target.files?.[0], 'LOGO')} />
                </label>
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-800">Favicon</p>
              <div className="mt-2 flex items-center gap-3">
                {brandForm.favicon && <img src={brandForm.favicon} alt="Favicon" className="h-8 w-8 rounded border bg-white p-1 object-contain" />}
                <label className="btn-secondary cursor-pointer text-xs">
                  <Upload className="h-3.5 w-3.5" /> Upload Favicon
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleAssetUpload(e.target.files?.[0], 'FAVICON')} />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-gray-200 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
              <input
                type="checkbox"
                checked={brandForm.dashboardWelcomeBanner?.enabled !== false}
                onChange={(e) => setBrandForm({ ...brandForm, dashboardWelcomeBanner: { ...brandForm.dashboardWelcomeBanner, enabled: e.target.checked } })}
              />
              Show Dashboard Welcome Banner
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Banner Title">
                <input className="input" value={brandForm.dashboardWelcomeBanner?.title || ''} onChange={(e) => setBrandForm({ ...brandForm, dashboardWelcomeBanner: { ...brandForm.dashboardWelcomeBanner, title: e.target.value } })} />
              </FormField>
              <FormField label="Banner Subtitle">
                <input className="input" value={brandForm.dashboardWelcomeBanner?.subtitle || ''} onChange={(e) => setBrandForm({ ...brandForm, dashboardWelcomeBanner: { ...brandForm.dashboardWelcomeBanner, subtitle: e.target.value } })} />
              </FormField>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={!hasWhiteLabel || saveBranding.isPending}>
              <Save className="h-4 w-4" /> {saveBranding.isPending ? 'Applying...' : 'Apply Branding'}
            </button>
          </div>
          </fieldset>
        </form>
      )}

      {tab === 'email' && (
        <form
          className="card space-y-5 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!hasWhiteLabel) return;
            saveBranding.mutate({ emailSignature: brandForm.emailSignature, emailTemplates: brandForm.emailTemplates });
          }}
        >
          {!hasWhiteLabel && (
            <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <span className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> Activate the White-Label Branding Add-On to customize email templates.</span>
              {isCompanySuperAdmin && (
                <button type="button" className="btn-primary px-3 py-1.5 text-xs" onClick={() => setTab('subscription')}>Unlock Now</button>
              )}
            </div>
          )}
          <fieldset disabled={!hasWhiteLabel} className={!hasWhiteLabel ? 'space-y-5 opacity-55' : 'space-y-5'}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Email Header Color">
              <input type="color" className="h-10 w-full cursor-pointer rounded border border-gray-300" value={brandForm.emailTemplates?.headerBgColor || '#1e293b'} onChange={(e) => setBrandForm({ ...brandForm, emailTemplates: { ...brandForm.emailTemplates, headerBgColor: e.target.value } })} />
            </FormField>
            <FormField label="Email CTA Button Color">
              <input type="color" className="h-10 w-full cursor-pointer rounded border border-gray-300" value={brandForm.emailTemplates?.buttonColor || '#2563eb'} onChange={(e) => setBrandForm({ ...brandForm, emailTemplates: { ...brandForm.emailTemplates, buttonColor: e.target.value } })} />
            </FormField>
            <FormField label="Greeting Prefix">
              <input className="input" value={brandForm.emailTemplates?.greetingPrefix || 'Dear'} onChange={(e) => setBrandForm({ ...brandForm, emailTemplates: { ...brandForm.emailTemplates, greetingPrefix: e.target.value } })} />
            </FormField>
          </div>
          <FormField label="Email Signature">
            <textarea className="input" rows={4} value={brandForm.emailSignature} onChange={(e) => setBrandForm({ ...brandForm, emailSignature: e.target.value })} />
          </FormField>
          <FormField label="Email Footer Note">
            <input className="input" value={brandForm.emailTemplates?.footerNote || ''} onChange={(e) => setBrandForm({ ...brandForm, emailTemplates: { ...brandForm.emailTemplates, footerNote: e.target.value } })} />
          </FormField>
          <div className="flex justify-end">
            <button type="submit" className="btn-primary" disabled={!hasWhiteLabel || saveBranding.isPending}>
              <Save className="h-4 w-4" /> Save Email Branding
            </button>
          </div>
          </fieldset>
        </form>
      )}

      {tab === 'roles' && (
        !hasFeature('roleMatrix') ? (
          <div className="card p-6">
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-amber-900">
                <Lock className="mt-0.5 h-5 w-5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-bold">Enterprise Plan Required</p>
                  <p className="text-xs text-amber-800">Granular role & permission customization is available on the Enterprise plan.</p>
                </div>
              </div>
              {isCompanySuperAdmin && (
                <button type="button" className="btn-primary flex-shrink-0 text-xs" onClick={() => setTab('subscription')}>
                  Upgrade to Enterprise
                </button>
              )}
            </div>
          </div>
        ) : (
        <div className="card space-y-4 p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Organization Role Permission Overrides</h2>
              <p className="text-xs text-gray-500">Customize module permissions per role inside your organization.</p>
            </div>
            <button type="button" className="btn-primary" onClick={() => savePerms.mutate(rolePerms)} disabled={savePerms.isPending}>
              <Save className="h-4 w-4" /> Save Permissions
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 text-left font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Permission</th>
                  {CONFIGURABLE_ROLES.map((r) => (
                    <th key={r} className="px-3 py-2 text-center">{r}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {PERM_KEYS.map((p) => (
                  <tr key={p.key}>
                    <td className="px-3 py-2 font-medium text-gray-800">{p.label}</td>
                    {CONFIGURABLE_ROLES.map((r) => {
                      const val = rolePerms?.[r]?.[p.key];
                      return (
                        <td key={r} className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={val === true}
                            onChange={(e) => setRolePerms({
                              ...rolePerms,
                              [r]: { ...(rolePerms[r] || {}), [p.key]: e.target.checked },
                            })}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        )
      )}

      {tab === 'subscription' && isCompanySuperAdmin && (
        <div className="space-y-5">
          {subData && (
            <div className="card grid grid-cols-1 gap-4 p-5 sm:grid-cols-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Current Plan</p>
                <p className="mt-1 text-lg font-bold text-gray-900">{subData.currentCost?.planName || subData.plan}</p>
                <span className="mt-1 inline-block rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {subData.subscriptionStatus} · {subData.billingCycle}
                </span>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Active Employees</p>
                <p className="mt-1 text-lg font-bold text-gray-900">{subData.activeEmployees}</p>
                <p className="text-xs text-gray-500">Included: {subData.currentCost?.includedEmployees}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-400">Monthly Bill (incl. {subData.gstRatePct ?? 18}% GST)</p>
                <p className="mt-1 text-lg font-bold text-primary-700">
                  ₹{(subData.currentCost?.totalMonthlyInr || 0).toLocaleString('en-IN')}/mo
                </p>
                <p className="text-xs text-gray-500">
                  Base ₹{(subData.currentCost?.monthlySubtotalInr || 0).toLocaleString('en-IN')} + ₹{(subData.currentCost?.gstMonthlyInr || 0).toLocaleString('en-IN')} GST
                </p>
                {subData.currentCost?.appliedOffer && (
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                    Offer {subData.currentCost.appliedOffer.code} (-₹{subData.currentCost.discountAmountInr.toLocaleString('en-IN')})
                  </p>
                )}
                {subData.currentCost?.customPricingApplied && (
                  <p className="mt-0.5 text-[11px] font-medium text-indigo-700">
                    {subData.currentCost.customNote || 'Custom Agreement Rate'}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-gray-400">White-Label Add-On</p>
                <p className="mt-1 text-lg font-bold text-gray-900">
                  {subData.whiteLabelAddon?.enabled ? 'Active' : 'Locked'}
                </p>
                <p className="text-xs text-gray-500">
                  {subData.whiteLabelAddon?.grantedByMasterAdmin
                    ? 'Enabled by Master Admin'
                    : `₹${(subData.whiteLabelPriceInr ?? 1499).toLocaleString('en-IN')}/mo + GST`}
                </p>
              </div>
            </div>
          )}

          {/* White-Label Monthly Add-On Card (Positioned Between Current Plan & Plans) */}
          {subData && (
            <div className="card flex flex-col gap-4 border-2 border-indigo-100 bg-indigo-50/40 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Palette className="h-5 w-5 text-primary-600" />
                  <h3 className="text-sm font-bold text-gray-900">White-Label Branding Add-On (Monthly)</h3>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    subData.whiteLabelAddon?.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-700'
                  }`}>
                    {subData.whiteLabelAddon?.enabled ? 'Active' : 'Not Subscribed'}
                  </span>
                </div>
                <p className="text-xs text-gray-600">
                  Unlock custom company logo, favicon, brand colors, portal title, Dark/Light/Auto theme, and custom email templates.
                  {subData.whiteLabelAddon?.grantedByMasterAdmin
                    ? ' Enabled for your organization by Master Admin.'
                    : ` Billed monthly at ₹${(subData.whiteLabelPriceInr ?? 1499).toLocaleString('en-IN')}/mo + ${subData.gstRatePct ?? 18}% GST.`}
                </p>
              </div>
              {!subData.whiteLabelAddon?.grantedByMasterAdmin && (
                <button
                  type="button"
                  disabled={updateSub.isPending}
                  onClick={() => updateSub.mutate({
                    plan: subData.plan,
                    billingCycle: subData.billingCycle,
                    offerCode: promoCode || subData.appliedOfferCode || '',
                    whiteLabelEnabled: !subData.whiteLabelAddon?.enabled,
                  })}
                  className={subData.whiteLabelAddon?.enabled ? 'btn-secondary flex-shrink-0 text-xs' : 'btn-primary flex-shrink-0 text-xs'}
                >
                  {subData.whiteLabelAddon?.enabled
                    ? 'Cancel White-Label Add-On'
                    : `Add White-Label (₹${(subData.whiteLabelPriceInr ?? 1499).toLocaleString('en-IN')}/mo)`}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">Subscription Plans (INR)</h2>
              <p className="text-xs text-gray-500">Select a plan or apply an active promotional code. All amounts exclude {subData?.gstRatePct ?? 18}% GST.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                className="input w-40 py-1.5 text-xs uppercase"
                placeholder="Promo code (optional)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              />
              <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedCycle('MONTHLY')}
                  className={`rounded-md px-3 py-1.5 font-medium ${selectedCycle === 'MONTHLY' ? 'bg-primary-600 text-white' : 'text-gray-600'}`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCycle('ANNUAL')}
                  className={`rounded-md px-3 py-1.5 font-medium ${selectedCycle === 'ANNUAL' ? 'bg-primary-600 text-white' : 'text-gray-600'}`}
                >
                  Annual (Save 15%)
                </button>
              </div>
            </div>
          </div>

          {subData?.activeOffers?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-800">
              <span className="font-semibold">Available Offers:</span>
              {subData.activeOffers.map((off) => (
                <button
                  key={off._id || off.code}
                  type="button"
                  onClick={() => setPromoCode(off.code)}
                  className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 font-medium text-emerald-800 transition hover:bg-emerald-100"
                >
                  <span className="font-mono font-bold">{off.code}</span> — {off.title}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {(subData?.plans || []).map((p) => {
              const isCurrent = subData?.plan === p.code && subData?.billingCycle === selectedCycle && (!promoCode || promoCode === subData?.appliedOfferCode);
              const discount = selectedCycle === 'ANNUAL' ? (1 - (p.annualDiscountPct ?? 15) / 100) : 1;
              const activeCount = Math.max(1, subData?.activeEmployees || 1);
              const extra = Math.max(0, activeCount - p.includedEmployees);
              let subtotal = Math.round((p.basePriceInr + extra * p.extraPerEmployeeInr) * discount);

              const matchedOffer = promoCode
                ? (subData?.activeOffers || []).find((o) => o.code === promoCode && (!o.applicablePlans?.length || o.applicablePlans.includes(p.code)))
                : null;
              if (matchedOffer) {
                const offAmt = matchedOffer.discountType === 'PERCENTAGE'
                  ? Math.round(subtotal * (matchedOffer.discountValue / 100))
                  : Math.min(subtotal, matchedOffer.discountValue);
                subtotal = Math.max(0, subtotal - offAmt);
              }

              const gstPct = subData?.gstRatePct ?? 18;
              const withGst = subtotal + Math.round(subtotal * (gstPct / 100));

              return (
                <div
                  key={p.code}
                  className={`card tilt-card flex flex-col justify-between p-5 ${p.recommended ? 'border-2 border-primary-500 ring-1 ring-primary-100' : ''}`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-gray-900">{p.name}</h3>
                      {p.recommended && (
                        <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-semibold text-primary-700">Popular</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-gray-500">{p.tagline}</p>

                    <div className="mt-4 border-y border-gray-100 py-3">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-gray-900">₹{subtotal.toLocaleString('en-IN')}</span>
                        <span className="text-xs text-gray-500">/mo + {gstPct}% GST (₹{withGst.toLocaleString('en-IN')} total)</span>
                      </div>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Includes up to {p.includedEmployees} employees · ₹{p.extraPerEmployeeInr}/extra emp/mo
                      </p>
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-gray-700">
                      {p.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-600" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || updateSub.isPending}
                    onClick={() => updateSub.mutate({ plan: p.code, billingCycle: selectedCycle, offerCode: promoCode })}
                    className={`mt-5 w-full ${isCurrent ? 'btn-secondary opacity-70' : 'btn-primary'}`}
                  >
                    {isCurrent ? 'Active Plan' : `Select ${p.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
