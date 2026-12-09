import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Sliders, Megaphone, Sparkles, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { notificationAPI } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, Spinner, FormField, EmptyState } from '../components/ui';
import { relativeTime, errorMessage } from '../lib/format';

const CATEGORIES = [
  'SYSTEM_ALERT', 'ANNOUNCEMENT', 'BIRTHDAY', 'WORK_ANNIVERSARY',
  'LEAVE', 'PAYROLL', 'PAYSLIP', 'DOCUMENT',
  'ATTENDANCE', 'MISSING_PUNCH', 'HOLIDAY', 'POLICY',
];

const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

export default function NotificationCenter() {
  const qc = useQueryClient();
  const { isElevated, role } = useAuth();
  const canBroadcast = isElevated || role === 'HR_ADMIN';

  const [tab, setTab] = useState('inbox');
  const [catFilter, setCatFilter] = useState('');
  const [prioFilter, setPrioFilter] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const [prefs, setPrefs] = useState(null);
  const [broadcast, setBroadcast] = useState({
    title: '',
    message: '',
    category: 'ANNOUNCEMENT',
    priority: 'NORMAL',
    channels: { inApp: true, email: false, push: false },
    scheduledFor: '',
    targetRole: '',
  });

  const { data: listRes, isLoading } = useQuery({
    queryKey: ['notif-center', catFilter, prioFilter, unreadOnly],
    queryFn: () => notificationAPI.list({
      limit: 50,
      category: catFilter || undefined,
      priority: prioFilter || undefined,
      unreadOnly: unreadOnly ? 'true' : undefined,
    }),
  });

  const { data: prefRes } = useQuery({
    queryKey: ['notif-prefs'],
    queryFn: () => notificationAPI.preferences(),
  });

  useEffect(() => {
    if (prefRes?.data?.data) {
      setPrefs(structuredClone(prefRes.data.data));
    }
  }, [prefRes]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['notif-center'] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markRead = useMutation({
    mutationFn: (id) => notificationAPI.markRead(id),
    onSuccess: invalidate,
  });

  const markAll = useMutation({
    mutationFn: () => notificationAPI.markAllRead(),
    onSuccess: () => { toast.success('All notifications marked read'); invalidate(); },
  });

  const savePrefs = useMutation({
    mutationFn: (payload) => notificationAPI.updatePreferences(payload),
    onSuccess: () => {
      toast.success('Notification preferences saved');
      qc.invalidateQueries({ queryKey: ['notif-prefs'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const sendBroadcast = useMutation({
    mutationFn: (payload) => notificationAPI.broadcast(payload),
    onSuccess: (res) => {
      const d = res.data?.data;
      toast.success(`${d?.status === 'SCHEDULED' ? 'Scheduled' : 'Sent'} to ${d?.recipientCount || 0} user(s)`);
      setBroadcast({ title: '', message: '', category: 'ANNOUNCEMENT', priority: 'NORMAL', channels: { inApp: true, email: false, push: false }, scheduledFor: '', targetRole: '' });
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const triggerReminders = useMutation({
    mutationFn: () => notificationAPI.triggerReminders(),
    onSuccess: (res) => {
      toast.success(`Processed automated reminders (${res.data?.data?.generatedCount || 0} sent)`);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const handleTogglePush = async (checked) => {
    if (checked && typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await window.Notification.requestPermission();
      if (perm !== 'granted') {
        toast.error('Browser push permission was denied');
        return;
      }
      new window.Notification('HRMS Push Enabled', { body: 'You will now receive browser notifications for important HR updates.' });
    }
    setPrefs((p) => ({ ...p, channels: { ...(p?.channels || {}), push: checked } }));
  };

  const notifications = listRes?.data?.data || [];
  const meta = listRes?.data?.meta || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Enterprise Notification Center</h1>
          <p className="page-subtitle">In-app, email, and push alerts, automated reminders, and organization broadcasts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canBroadcast && (
            <button type="button" className="btn-secondary" onClick={() => triggerReminders.mutate()} disabled={triggerReminders.isPending}>
              <Sparkles className="h-4 w-4 text-amber-500" /> Run Automated Reminders
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => markAll.mutate()}>
            <CheckCheck className="h-4 w-4" /> Mark All Read ({meta.unreadCount || 0})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('inbox')}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${tab === 'inbox' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Bell className="h-4 w-4" /> Inbox & History
        </button>
        <button
          type="button"
          data-tour="notif-prefs-tab"
          onClick={() => setTab('prefs')}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${tab === 'prefs' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Sliders className="h-4 w-4" /> Preferences
        </button>
        {canBroadcast && (
          <button
            type="button"
            onClick={() => setTab('broadcast')}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${tab === 'broadcast' ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
          >
            <Megaphone className="h-4 w-4" /> Broadcast & Schedule
          </button>
        )}
      </div>

      {tab === 'inbox' && (
        <div className="space-y-4">
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <select className="input max-w-[13rem]" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
            <select className="input max-w-[10rem]" value={prioFilter} onChange={(e) => setPrioFilter(e.target.value)}>
              <option value="">All Priorities</option>
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
              Unread only
            </label>
          </div>

          <div className="card divide-y divide-gray-100 overflow-hidden">
            {isLoading ? (
              <div className="flex justify-center p-10"><Spinner /></div>
            ) : notifications.length === 0 ? (
              <EmptyState icon={Bell} title="No notifications found" description="Try clearing filters or check back later." />
            ) : (
              notifications.map((n) => (
                <div
                  key={n._id}
                  className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between ${n.isRead ? 'bg-white' : 'bg-primary-50/40'}`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-gray-900">{n.title}</span>
                      <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                        {(n.category || n.type || 'ALERT').replace(/_/g, ' ')}
                      </span>
                      {n.priority && n.priority !== 'NORMAL' && <StatusBadge status={n.priority} />}
                    </div>
                    <p className="text-sm text-gray-600">{n.message}</p>
                    <p className="text-xs text-gray-400">{relativeTime(n.createdAt)}</p>
                  </div>
                  {!n.isRead && (
                    <button type="button" className="btn-secondary self-start px-3 py-1.5 text-xs" onClick={() => markRead.mutate(n._id)}>
                      Mark Read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'prefs' && prefs && (
        <div className="card max-w-2xl space-y-5 p-6">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Delivery Channels</h2>
            <div className="mt-3 flex flex-wrap gap-5 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={prefs.channels?.inApp !== false} onChange={(e) => setPrefs({ ...prefs, channels: { ...prefs.channels, inApp: e.target.checked } })} />
                In-App Notifications
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={prefs.channels?.email !== false} onChange={(e) => setPrefs({ ...prefs, channels: { ...prefs.channels, email: e.target.checked } })} />
                Email Alerts
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(prefs.channels?.push)} onChange={(e) => handleTogglePush(e.target.checked)} />
                Browser Push Notifications
              </label>
            </div>
          </div>

          <div>
            <h2 className="text-base font-semibold text-gray-900">Alert Categories</h2>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    checked={prefs.categories?.[c] !== false}
                    onChange={(e) => setPrefs({ ...prefs, categories: { ...(prefs.categories || {}), [c]: e.target.checked } })}
                  />
                  {c.replace(/_/g, ' ')}
                </label>
              ))}
            </div>
          </div>

          <button type="button" className="btn-primary" onClick={() => savePrefs.mutate(prefs)} disabled={savePrefs.isPending}>
            Save Preferences
          </button>
        </div>
      )}

      {tab === 'broadcast' && canBroadcast && (
        <form
          className="card max-w-2xl space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            sendBroadcast.mutate(broadcast);
          }}
        >
          <h2 className="text-base font-semibold text-gray-900">Organization-Wide Broadcast & Scheduling</h2>
          <FormField label="Title" required>
            <input className="input" required value={broadcast.title} onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })} placeholder="Payroll Processed / Upcoming Holiday" />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Category">
              <select className="input" value={broadcast.category} onChange={(e) => setBroadcast({ ...broadcast, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
              </select>
            </FormField>
            <FormField label="Priority">
              <select className="input" value={broadcast.priority} onChange={(e) => setBroadcast({ ...broadcast, priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </FormField>
            <FormField label="Schedule For (optional)">
              <input type="datetime-local" className="input" value={broadcast.scheduledFor} onChange={(e) => setBroadcast({ ...broadcast, scheduledFor: e.target.value })} />
            </FormField>
          </div>
          <FormField label="Message" required>
            <textarea className="input" rows={4} required value={broadcast.message} onChange={(e) => setBroadcast({ ...broadcast, message: e.target.value })} />
          </FormField>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={broadcast.channels.inApp} onChange={(e) => setBroadcast({ ...broadcast, channels: { ...broadcast.channels, inApp: e.target.checked } })} />
              In-App
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={broadcast.channels.email} onChange={(e) => setBroadcast({ ...broadcast, channels: { ...broadcast.channels, email: e.target.checked } })} />
              Email
            </label>
          </div>
          <button type="submit" className="btn-primary" disabled={sendBroadcast.isPending}>
            {broadcast.scheduledFor ? <Clock className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
            {broadcast.scheduledFor ? 'Schedule Notification' : 'Send to Organization'}
          </button>
        </form>
      )}
    </div>
  );
}
