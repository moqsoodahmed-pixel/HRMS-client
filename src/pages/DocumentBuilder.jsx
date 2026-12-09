import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText, Plus, Save, Eye, FileDown, CheckCircle2, Upload, Trash2, Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { documentTemplateAPI, employeeAPI } from '../api/axios';
import { Modal, FormField, StatusBadge, Spinner } from '../components/ui';
import { errorMessage } from '../lib/format';

const CATEGORIES = [
  { value: 'APPOINTMENT_LETTER', label: 'Appointment Letter' },
  { value: 'OFFER_LETTER', label: 'Offer Letter' },
  { value: 'EXPERIENCE_LETTER', label: 'Experience Letter' },
  { value: 'PROMOTION_LETTER', label: 'Promotion Letter' },
  { value: 'RELIEVING_LETTER', label: 'Relieving Letter' },
  { value: 'SALARY_CERTIFICATE', label: 'Salary Certificate' },
  { value: 'INTERNSHIP_LETTER', label: 'Internship Letter' },
  { value: 'WARNING_LETTER', label: 'Warning Letter' },
  { value: 'TERMINATION_LETTER', label: 'Termination Letter' },
  { value: 'NDA', label: 'NDA' },
  { value: 'POLICY_DOCUMENT', label: 'Policy Documents' },
];

const PLACEHOLDERS = [
  '{{employee_name}}',
  '{{employee_code}}',
  '{{joining_date}}',
  '{{salary}}',
  '{{designation}}',
  '{{department}}',
  '{{work_location}}',
  '{{manager_name}}',
  '{{company_logo}}',
  '{{company_name}}',
  '{{company_address}}',
  '{{hr_email}}',
  '{{current_date}}',
];

export default function DocumentBuilder() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState(null);

  const { data: tplRes, isLoading } = useQuery({
    queryKey: ['document-templates'],
    queryFn: () => documentTemplateAPI.list(),
  });
  const { data: empRes } = useQuery({
    queryKey: ['employees-options-doc'],
    queryFn: () => employeeAPI.list({ limit: 100 }),
  });

  const templates = tplRes?.data?.data || [];
  const employees = empRes?.data?.data || [];

  useEffect(() => {
    if (!templates.length) return;
    if (!selectedId || !templates.some((t) => t._id === selectedId)) {
      setSelectedId(templates[0]._id);
      setDraft(structuredClone(templates[0]));
    }
  }, [templates, selectedId]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['document-templates'] });

  const createMutation = useMutation({
    mutationFn: (payload) => documentTemplateAPI.create(payload),
    onSuccess: (res) => {
      toast.success('Document template created');
      invalidate();
      if (res.data?.data) {
        setSelectedId(res.data.data._id);
        setDraft(structuredClone(res.data.data));
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) => documentTemplateAPI.update(id, payload),
    onSuccess: (res) => {
      toast.success(`Saved v${res.data?.data?.version || ''}`);
      invalidate();
      if (res.data?.data) setDraft(structuredClone(res.data.data));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const publishMutation = useMutation({
    mutationFn: (id) => documentTemplateAPI.publish(id),
    onSuccess: (res) => {
      toast.success('Template published');
      invalidate();
      if (res.data?.data) setDraft(structuredClone(res.data.data));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => documentTemplateAPI.remove(id),
    onSuccess: () => {
      toast.success('Template archived');
      setSelectedId(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const handleUploadTemplate = async (file) => {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await documentTemplateAPI.uploadFile(fd);
      setDraft((d) => ({ ...d, bodyContent: res.data?.data?.content || d.bodyContent }));
      toast.success(`Loaded content from ${file.name}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const handlePreview = async () => {
    try {
      const res = await documentTemplateAPI.preview({
        employeeId: selectedEmpId || undefined,
        headerTitle: draft.headerTitle,
        bodyContent: draft.bodyContent,
        footerText: draft.footerText,
      });
      setPreviewData(res.data?.data);
      setPreviewOpen(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const handleDownloadPdf = async () => {
    try {
      const res = await documentTemplateAPI.generatePdf(draft._id, {
        employeeId: selectedEmpId || undefined,
        overrideTemplate: draft,
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(draft.category || 'document').toLowerCase()}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('PDF generated');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const handleNewBlank = () => {
    createMutation.mutate({
      name: 'New HR Document Template',
      category: 'OFFER_LETTER',
      headerTitle: 'OFFICIAL LETTER',
      bodyContent: `Dear {{employee_name}},\n\nThis letter is issued by {{company_name}} regarding your role as {{designation}} in {{department}}.\n\nJoining Date: {{joining_date}}\nCompensation: {{salary}}\n\nRegards,\nHuman Resources`,
      status: 'DRAFT',
    });
  };

  if (isLoading || !draft) {
    return <div className="flex h-64 items-center justify-center"><Spinner size="lg" /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Document Builder</h1>
          <p className="page-subtitle">Manage HR letter templates, placeholders, and PDF exports.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-tour="doc-new-btn" className="btn-secondary" onClick={handleNewBlank} disabled={createMutation.isPending}>
            <Plus className="h-4 w-4" /> New Template
          </button>
          <button type="button" className="btn-secondary" onClick={handlePreview}>
            <Eye className="h-4 w-4" /> Preview
          </button>
          <button type="button" className="btn-secondary" onClick={handleDownloadPdf}>
            <FileDown className="h-4 w-4" /> Generate PDF
          </button>
          {draft.status !== 'PUBLISHED' && (
            <button type="button" className="btn-secondary" onClick={() => publishMutation.mutate(draft._id)}>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Publish
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate({ id: draft._id, payload: draft })}
          >
            <Save className="h-4 w-4" /> {saveMutation.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Template List */}
        <div className="space-y-3 lg:col-span-4">
          <div className="card p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">Templates ({templates.length})</h2>
            <div className="max-h-[34rem] space-y-2 overflow-y-auto">
              {templates.map((t) => (
                <button
                  key={t._id}
                  type="button"
                  onClick={() => { setSelectedId(t._id); setDraft(structuredClone(t)); }}
                  className={`flex w-full items-start justify-between rounded-lg border p-3 text-left transition ${
                    draft._id === t._id ? 'border-primary-500 bg-primary-50/40' : 'border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate text-sm font-semibold text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-500">{CATEGORIES.find((c) => c.value === t.category)?.label || t.category}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </button>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Generate / Preview For Employee</h3>
            <select className="input mt-2" value={selectedEmpId} onChange={(e) => setSelectedEmpId(e.target.value)}>
              <option value="">Sample Employee (Preview)</option>
              {employees.map((emp) => (
                <option key={emp._id} value={emp._id}>{emp.fullName} ({emp.employeeCode})</option>
              ))}
            </select>
          </div>
        </div>

        {/* Right: Template Designer */}
        <div className="space-y-4 lg:col-span-8">
          <div className="card space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Template Name">
                <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </FormField>
              <FormField label="Document Category">
                <select
                  className="input"
                  value={draft.category}
                  onChange={(e) => {
                    const nextCat = e.target.value;
                    const match = templates.find((t) => t.category === nextCat && t.isDefault)
                      || templates.find((t) => t.category === nextCat);
                    if (match) {
                      setSelectedId(match._id);
                      setDraft(structuredClone(match));
                    } else {
                      setDraft({ ...draft, category: nextCat });
                    }
                  }}
                >
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </FormField>
              <FormField label="Accent Color">
                <div className="flex items-center gap-2">
                  <input type="color" className="h-10 w-12 cursor-pointer rounded border" value={draft.primaryColor || '#1e3a8a'} onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })} />
                  <button type="button" className="btn-danger px-2.5 py-2 text-xs" onClick={() => deleteMutation.mutate(draft._id)} title="Archive Template">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Document Header Title">
                <input className="input" value={draft.headerTitle || ''} onChange={(e) => setDraft({ ...draft, headerTitle: e.target.value })} />
              </FormField>
              <FormField label="Upload Text/HTML Template">
                <label className="btn-secondary w-full cursor-pointer justify-center text-xs">
                  <Upload className="h-3.5 w-3.5" /> Import .txt / .html Template
                  <input type="file" accept=".txt,.html,.htm,.md" className="hidden" onChange={(e) => handleUploadTemplate(e.target.files?.[0])} />
                </label>
              </FormField>
            </div>

            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                <Sparkles className="h-3.5 w-3.5 text-primary-600" /> Click to Insert Placeholders
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, bodyContent: `${d.bodyContent || ''}${d.bodyContent?.endsWith(' ') ? '' : ' '}${ph}` }))}
                    className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700 hover:bg-indigo-100"
                  >
                    {ph}
                  </button>
                ))}
              </div>
            </div>

            <FormField label="Document Body">
              <textarea
                className="input font-mono text-xs leading-relaxed"
                rows={12}
                value={draft.bodyContent || ''}
                onChange={(e) => setDraft({ ...draft, bodyContent: e.target.value })}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Signatory Name">
                <input className="input" value={draft.signerName || ''} onChange={(e) => setDraft({ ...draft, signerName: e.target.value })} />
              </FormField>
              <FormField label="Signatory Title">
                <input className="input" value={draft.signerTitle || ''} onChange={(e) => setDraft({ ...draft, signerTitle: e.target.value })} />
              </FormField>
              <FormField label="Footer Text">
                <input className="input" value={draft.footerText || ''} onChange={(e) => setDraft({ ...draft, footerText: e.target.value })} />
              </FormField>
            </div>

            <div className="flex gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={draft.showLogo !== false} onChange={(e) => setDraft({ ...draft, showLogo: e.target.checked })} />
                Include Company Logo
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={draft.showSignature !== false} onChange={(e) => setDraft({ ...draft, showSignature: e.target.checked })} />
                Include Authorised Signature
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Live Preview Modal */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Document Live Preview" size="lg">
        {previewData && (
          <div className="space-y-4">
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-inner">
              <h3 className="border-b pb-3 text-center text-lg font-bold" style={{ color: draft.primaryColor || '#1e3a8a' }}>
                {previewData.headerTitle}
              </h3>
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-800">
                {previewData.bodyContent}
              </pre>
              {previewData.footerText && (
                <p className="mt-6 border-t pt-2 text-center text-xs text-gray-400">{previewData.footerText}</p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setPreviewOpen(false)}>Close</button>
              <button type="button" className="btn-primary" onClick={handleDownloadPdf}>
                <FileDown className="h-4 w-4" /> Download PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
