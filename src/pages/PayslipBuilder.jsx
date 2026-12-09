import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  GripVertical, Plus, Save, Star, History, FileDown, Trash2, RotateCcw, Eye, EyeOff, QrCode,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { payslipTemplateAPI } from '../api/axios';
import { useBranding } from '../context/BrandingContext';
import { Modal, FormField, Spinner } from '../components/ui';
import { errorMessage } from '../lib/format';

const BLOCK_CATALOG = [
  { type: 'HEADER', label: 'Company Header & Logo' },
  { type: 'EMPLOYEE_DETAILS', label: 'Employee Information Grid' },
  { type: 'SALARY_TABLE', label: 'Salary Components Table' },
  { type: 'NET_PAY_SUMMARY', label: 'Net Pay & Amount in Words' },
  { type: 'BANK_STATUTORY', label: 'Bank & Statutory Details' },
  { type: 'QR_SIGNATURE_STAMP', label: 'QR Code, Stamp & Signature' },
  { type: 'TERMS_FOOTER', label: 'Terms & Conditions / Footer' },
  { type: 'CUSTOM_TEXT', label: 'Custom Note Block' },
];

export default function PayslipBuilder() {
  const qc = useQueryClient();
  const branding = useBranding();
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [saveNote, setSaveNote] = useState('');

  const { data: listRes, isLoading } = useQuery({
    queryKey: ['payslip-templates'],
    queryFn: () => payslipTemplateAPI.list(),
  });

  const templates = listRes?.data?.data || [];

  useEffect(() => {
    if (!templates.length) return;
    if (!selectedId || !templates.some((t) => t._id === selectedId)) {
      const def = templates.find((t) => t.isDefault) || templates[0];
      setSelectedId(def._id);
      setDraft(structuredClone(def));
    }
  }, [templates, selectedId]);

  const selectTemplate = (tpl) => {
    setSelectedId(tpl._id);
    setDraft(structuredClone(tpl));
  };

  const invalidate = () => qc.invalidateQueries({ queryKey: ['payslip-templates'] });

  const createMutation = useMutation({
    mutationFn: (payload) => payslipTemplateAPI.create(payload),
    onSuccess: (res) => {
      toast.success('New template created');
      setNewModalOpen(false);
      setNewName('');
      invalidate();
      if (res.data?.data) selectTemplate(res.data.data);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) => payslipTemplateAPI.update(id, payload),
    onSuccess: (res) => {
      toast.success(`Saved v${res.data?.data?.version || ''}`);
      setSaveNote('');
      invalidate();
      if (res.data?.data) setDraft(structuredClone(res.data.data));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const defaultMutation = useMutation({
    mutationFn: (id) => payslipTemplateAPI.setDefault(id),
    onSuccess: () => {
      toast.success('Default payslip template updated');
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const restoreMutation = useMutation({
    mutationFn: ({ id, version }) => payslipTemplateAPI.restoreVersion(id, version),
    onSuccess: (res) => {
      toast.success('Template version restored');
      setHistoryOpen(false);
      invalidate();
      if (res.data?.data) setDraft(structuredClone(res.data.data));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => payslipTemplateAPI.remove(id),
    onSuccess: () => {
      toast.success('Template deleted');
      setSelectedId(null);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const handleExportPdf = async () => {
    try {
      const res = await payslipTemplateAPI.previewPdf(draft?._id || 'live', {
        pageConfig: draft?.pageConfig,
        blocks: draft?.blocks,
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(draft?.name || 'payslip-template').replace(/\s+/g, '-').toLowerCase()}-preview.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('PDF preview exported');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const handleDrop = (targetIdx) => {
    if (dragIdx === null || dragIdx === targetIdx || !draft) return;
    const next = [...(draft.blocks || [])];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    const reordered = next.map((b, i) => ({ ...b, order: i }));
    setDraft({ ...draft, blocks: reordered });
    setDragIdx(null);
  };

  const addBlock = (item) => {
    if (!draft) return;
    const next = [
      ...(draft.blocks || []),
      {
        id: `blk-${Date.now()}`,
        type: item.type,
        label: item.label,
        enabled: true,
        order: (draft.blocks || []).length,
        config: item.type === 'CUSTOM_TEXT' ? { text: 'Thank you for your continued contribution.' } : {},
      },
    ];
    setDraft({ ...draft, blocks: next });
  };

  const toggleBlock = (idx) => {
    const next = [...draft.blocks];
    next[idx] = { ...next[idx], enabled: !next[idx].enabled };
    setDraft({ ...draft, blocks: next });
  };

  const removeBlock = (idx) => {
    const next = draft.blocks.filter((_, i) => i !== idx).map((b, i) => ({ ...b, order: i }));
    setDraft({ ...draft, blocks: next });
  };

  if (isLoading || !draft) {
    return <div className="flex h-64 items-center justify-center"><Spinner size="lg" /></div>;
  }

  const cfg = draft.pageConfig || {};
  const blocks = [...(draft.blocks || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Payslip Builder</h1>
            <p className="text-xs text-gray-500">Customize company payslip layout, branding, and PDF export settings.</p>
          </div>
          <select
            className="input max-w-xs"
            value={draft._id}
            onChange={(e) => {
              const found = templates.find((t) => t._id === e.target.value);
              if (found) selectTemplate(found);
            }}
          >
            {templates.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name} {t.isDefault ? '★ Default' : ''} (v{t.version})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary" onClick={() => setNewModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Template
          </button>
          {!draft.isDefault && (
            <button type="button" className="btn-secondary" onClick={() => defaultMutation.mutate(draft._id)}>
              <Star className="h-4 w-4 text-amber-500" /> Set Default
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => setHistoryOpen(true)}>
            <History className="h-4 w-4" /> History ({draft.versions?.length || 1})
          </button>
          <button type="button" className="btn-secondary" onClick={handleExportPdf}>
            <FileDown className="h-4 w-4" /> Export PDF
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate({
              id: draft._id,
              payload: { name: draft.name, pageConfig: draft.pageConfig, blocks: draft.blocks, note: saveNote || undefined },
            })}
          >
            <Save className="h-4 w-4" /> {saveMutation.isPending ? 'Saving...' : 'Save Version'}
          </button>
          {!draft.isDefault && (
            <button type="button" className="btn-danger px-2.5" onClick={() => deleteMutation.mutate(draft._id)} title="Delete Template">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Drag & Drop Builder */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Sections & Palette */}
        <div className="space-y-4 xl:col-span-3">
          <div className="card p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Canvas Sections (Drag to Reorder)</h2>
            <div className="mt-3 space-y-2">
              {blocks.map((b, idx) => (
                <div
                  key={b.id || idx}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(idx)}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition ${
                    b.enabled ? 'border-gray-200 bg-white' : 'border-dashed border-gray-200 bg-gray-50 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <GripVertical className="h-4 w-4 cursor-grab text-gray-400" />
                    <span className="font-medium text-gray-800">{b.label || b.type}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => toggleBlock(idx)} className="rounded p-1 text-gray-500 hover:bg-gray-100">
                      {b.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button type="button" onClick={() => removeBlock(idx)} className="rounded p-1 text-red-500 hover:bg-red-50">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Add Section</h2>
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              {BLOCK_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => addBlock(item)}
                  className="flex items-center justify-between rounded-lg border border-gray-200 px-2.5 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
                >
                  <span>{item.label}</span>
                  <Plus className="h-3.5 w-3.5 text-primary-600" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center: Live WYSIWYG A4 Canvas */}
        <div className="xl:col-span-5">
          <div className="rounded-xl border border-gray-300 bg-gray-100 p-4">
            <div
              className="relative mx-auto overflow-hidden rounded bg-white shadow-md"
              style={{
                paddingTop: `${cfg.margins?.top ?? 24}px`,
                paddingRight: `${cfg.margins?.right ?? 24}px`,
                paddingBottom: `${cfg.margins?.bottom ?? 24}px`,
                paddingLeft: `${cfg.margins?.left ?? 24}px`,
                fontFamily: cfg.fontFamily === 'Times-Roman' ? 'Georgia, serif' : cfg.fontFamily === 'Courier' ? 'monospace' : 'Inter, sans-serif',
              }}
            >
              {cfg.watermark?.enabled && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl font-bold uppercase tracking-widest"
                  style={{ opacity: cfg.watermark.opacity ?? 0.08, color: cfg.primaryColor || '#1e3a8a', transform: 'rotate(-30deg)' }}
                >
                  {cfg.watermark.text || 'CONFIDENTIAL'}
                </div>
              )}

              {cfg.layoutMode !== 'MODERN_BLOCKS' ? (
                <div className="relative text-[11px] text-gray-900">
                  {/* Top Header: Logo Left, Company Name & Address Right */}
                  <div className="mb-3 flex items-start justify-between gap-4">
                    <div>
                      {cfg.showLogo !== false && (cfg.logoUrl || branding.companyLogo) ? (
                        <img src={cfg.logoUrl || branding.companyLogo} alt="Logo" className="h-9 max-w-[130px] object-contain" />
                      ) : (
                        <div className="text-sm font-bold" style={{ color: cfg.primaryColor || '#1c15bf' }}>
                          {cfg.companyNameOverride || branding.companyName}
                        </div>
                      )}
                    </div>
                    <div className="text-right leading-tight">
                      <p className="text-xs font-bold text-gray-900">{cfg.companyNameOverride || branding.companyName}</p>
                      <p className="mt-0.5 text-[10px] text-gray-600">{cfg.companyAddressOverride || 'Corporate Office Address'}</p>
                    </div>
                  </div>

                  {/* Classic Outer Box */}
                  <div className="border border-black">
                    {/* Title Bar */}
                    <div className="border-b border-black py-1.5 text-center font-bold" style={{ color: cfg.primaryColor || '#1c15bf' }}>
                      {cfg.headerTitle && cfg.headerTitle !== 'PAYSLIP'
                        ? `${cfg.headerTitle} — Current Month`
                        : 'Payslip for the month of Current Month'}
                    </div>

                    {/* Employee Info 4-column Grid */}
                    <div className="grid grid-cols-4 border-b-2 text-[10px]" style={{ borderBottomColor: cfg.primaryColor || '#1c15bf' }}>
                      <div className="border-r border-black px-1.5 py-1 font-bold">Emp. Code</div>
                      <div className="border-r border-black px-1.5 py-1 font-bold">EMP-001</div>
                      <div className="border-r border-black px-1.5 py-1">Bank Name</div>
                      <div className="px-1.5 py-1">HDFC Bank</div>

                      <div className="border-r border-black px-1.5 py-1 font-bold">Emp. Name</div>
                      <div className="border-r border-black px-1.5 py-1 font-bold">Aarav Sharma</div>
                      <div className="border-r border-black px-1.5 py-1">Account No.</div>
                      <div className="px-1.5 py-1">501004829104</div>

                      <div className="border-r border-black px-1.5 py-1">Designation</div>
                      <div className="border-r border-black px-1.5 py-1">Senior Software Engineer</div>
                      <div className="border-r border-black px-1.5 py-1">PAN</div>
                      <div className="px-1.5 py-1">ABCDE1234F</div>

                      <div className="border-r border-black px-1.5 py-1">Department</div>
                      <div className="border-r border-black px-1.5 py-1">Engineering</div>
                      <div className="border-r border-black px-1.5 py-1">UAN / PF No.</div>
                      <div className="px-1.5 py-1">101234567890</div>

                      <div className="border-r border-black px-1.5 py-1">Date of Joining</div>
                      <div className="border-r border-black px-1.5 py-1">01-04-2025</div>
                      <div className="border-r border-black px-1.5 py-1">Payable Days</div>
                      <div className="px-1.5 py-1">30 (LOP: 0)</div>
                    </div>

                    {/* 6-Column Earnings & Deductions Table */}
                    <table className="w-full border-collapse text-[10px]">
                      <thead>
                        <tr className="border-b-2 text-center font-bold" style={{ borderBottomColor: cfg.primaryColor || '#1c15bf' }}>
                          <th className="w-[27%] border-r border-black px-1.5 py-1.5">{cfg.columns?.earningsLabel || 'Earnings'}</th>
                          <th className="w-[11%] border-r border-black px-1 py-1.5 text-[9px]">Current Month</th>
                          <th className="w-[12%] border-r border-black px-1 py-1.5 text-[9px]">Year To Date</th>
                          <th className="w-[27%] border-r border-black px-1.5 py-1.5">{cfg.columns?.deductionsLabel || 'Deductions'}</th>
                          <th className="w-[11%] border-r border-black px-1 py-1.5 text-[9px]">Current Month</th>
                          <th className="w-[12%] px-1 py-1.5 text-[9px]">Year To Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ['Basic Salary', '45,000.00', '5,40,000.00', 'Provident Fund (PF)', '1,800.00', '21,600.00'],
                          ['House Rent Allowance (HRA)', '18,000.00', '2,16,000.00', 'TDS / Income Tax', '4,200.00', '50,400.00'],
                          ['Dearness Allowance (DA)', '4,500.00', '54,000.00', 'Professional Tax', '200.00', '2,400.00'],
                          ['Special Allowance', '12,500.00', '1,50,000.00', '', '', ''],
                          ['Bonus', '5,000.00', '60,000.00', '', '', ''],
                          ['Travel Allowance', '2,500.00', '30,000.00', '', '', ''],
                          ['Medical Allowance', '1,250.00', '15,000.00', '', '', ''],
                          ['', '', '', '', '', ''],
                          ['', '', '', '', '', ''],
                        ].map((row, idx) => (
                          <tr key={idx}>
                            <td className="border-r border-black px-1.5 py-0.5">{row[0]}</td>
                            <td className="border-r border-black px-1.5 py-0.5 text-right">{row[1]}</td>
                            <td className="border-r border-black px-1.5 py-0.5 text-right">{row[2]}</td>
                            <td className="border-r border-black px-1.5 py-0.5">{row[3]}</td>
                            <td className="border-r border-black px-1.5 py-0.5 text-right">{row[4]}</td>
                            <td className="px-1.5 py-0.5 text-right">{row[5]}</td>
                          </tr>
                        ))}
                        <tr className="border-t border-black font-bold">
                          <td className="border-r border-black px-1.5 py-1 text-right">Total</td>
                          <td className="border-r border-black px-1.5 py-1 text-right">88,750.00</td>
                          <td className="border-r border-black px-1.5 py-1 text-right">10,65,000.00</td>
                          <td className="border-r border-black px-1.5 py-1" />
                          <td className="border-r border-black px-1.5 py-1 text-right">6,200.00</td>
                          <td className="px-1.5 py-1 text-right">74,400.00</td>
                        </tr>
                      </tbody>
                    </table>

                    {/* Net Pay Bar */}
                    <div className="flex flex-wrap items-center gap-4 border-t border-black px-2 py-1.5">
                      <span className="text-xs font-bold">Net Pay : Rs. 82,550.00</span>
                      <span className="italic text-gray-800">Rupees Eighty Two Thousand Five Hundred Fifty Only.</span>
                    </div>
                  </div>

                  {/* Optional QR / Stamp / Signature */}
                  {(cfg.qrCode?.enabled !== false || cfg.stamp?.enabled || cfg.digitalSignature?.enabled !== false) && (
                    <div className="mt-3 flex items-center justify-between">
                      {cfg.qrCode?.enabled !== false ? (
                        <div className="flex items-center gap-1.5 rounded border border-gray-200 p-1">
                          <QrCode className="h-8 w-8 text-gray-800" />
                          <span className="text-[9px] text-gray-500">Verified QR</span>
                        </div>
                      ) : <span />}
                      {cfg.stamp?.enabled && (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 text-center text-[8px] font-bold" style={{ borderColor: cfg.primaryColor || '#1c15bf', color: cfg.primaryColor || '#1c15bf' }}>
                          {cfg.stamp.label || 'SEAL'}
                        </div>
                      )}
                      {cfg.digitalSignature?.enabled !== false && (
                        <div className="border-t border-gray-400 pt-1 text-right text-[10px]">
                          <p className="font-semibold text-gray-800">{cfg.digitalSignature?.signerName || cfg.digitalSignature?.label || 'Authorised Signatory'}</p>
                          <p className="text-[9px] text-gray-500">{cfg.digitalSignature?.signerTitle || 'HR / Finance'}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {cfg.termsAndConditions && (
                    <p className="mt-2 text-[9px] text-gray-500">{cfg.termsAndConditions}</p>
                  )}
                  <p className="mt-2 text-[9px] italic text-gray-700">
                    {cfg.footerNotes || 'This is a system generated report, hence signature not required.'}
                  </p>
                </div>
              ) : (
              <div className="relative space-y-3 text-xs">
                {blocks.filter((b) => b.enabled).map((b, idx) => (
                  <div
                    key={b.id || idx}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDrop(idx)}
                    className="cursor-move rounded transition hover:ring-2 hover:ring-primary-400"
                  >
                    {b.type === 'HEADER' && (
                      <div className="flex items-center justify-between rounded border p-3" style={{ backgroundColor: cfg.accentColor || '#eff6ff', borderColor: cfg.primaryColor || '#1e3a8a' }}>
                        <div className="flex items-center gap-3">
                          {cfg.showLogo !== false && (cfg.logoUrl || branding.companyLogo) && (
                            <img src={cfg.logoUrl || branding.companyLogo} alt="Logo" className="h-9 object-contain" />
                          )}
                          <div>
                            <p className="text-sm font-bold" style={{ color: cfg.primaryColor || '#1e3a8a' }}>
                              {cfg.companyNameOverride || branding.companyName}
                            </p>
                            <p className="text-[10px] text-gray-500">{cfg.companyAddressOverride || 'Corporate Office Address'}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold" style={{ color: cfg.primaryColor || '#1e3a8a' }}>{cfg.headerTitle || 'PAYSLIP'}</p>
                          <p className="text-[10px] text-gray-600">Current Month</p>
                        </div>
                      </div>
                    )}

                    {b.type === 'EMPLOYEE_DETAILS' && (
                      <div className="grid grid-cols-2 gap-1.5 rounded border border-gray-200 p-2.5 text-[11px]">
                        <div><span className="text-gray-500">Employee:</span> <strong>Aarav Sharma (EMP-001)</strong></div>
                        <div><span className="text-gray-500">Department:</span> <strong>Engineering</strong></div>
                        <div><span className="text-gray-500">Designation:</span> <strong>Senior Engineer</strong></div>
                        <div><span className="text-gray-500">Payable Days:</span> <strong>30 / LOP: 0</strong></div>
                      </div>
                    )}

                    {b.type === 'SALARY_TABLE' && (
                      <div className="overflow-hidden rounded border border-gray-200">
                        <div className="grid grid-cols-2 px-2.5 py-1.5 text-[11px] font-bold text-white" style={{ backgroundColor: cfg.primaryColor || '#1e3a8a' }}>
                          <span>{cfg.columns?.earningsLabel || 'Earnings'}</span>
                          <span className="text-right">{cfg.columns?.deductionsLabel || 'Deductions'}</span>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-gray-200 p-2 text-[11px]">
                          <div className="space-y-1 pr-2">
                            <div className="flex justify-between"><span>Basic</span><span>45,000.00</span></div>
                            <div className="flex justify-between"><span>HRA</span><span>18,000.00</span></div>
                            <div className="flex justify-between"><span>Special Allowance</span><span>12,500.00</span></div>
                          </div>
                          <div className="space-y-1 pl-2">
                            <div className="flex justify-between"><span>PF</span><span>1,800.00</span></div>
                            <div className="flex justify-between"><span>TDS</span><span>4,200.00</span></div>
                            <div className="flex justify-between"><span>Prof. Tax</span><span>200.00</span></div>
                          </div>
                        </div>
                      </div>
                    )}

                    {b.type === 'NET_PAY_SUMMARY' && (
                      <div className="rounded border p-2.5" style={{ backgroundColor: cfg.accentColor || '#eff6ff', borderColor: cfg.primaryColor || '#1e3a8a' }}>
                        <p className="text-sm font-bold" style={{ color: cfg.primaryColor || '#1e3a8a' }}>Net Payable: Rs. 82,550.00</p>
                        <p className="text-[10px] text-gray-600">In Words: Eighty Two Thousand Five Hundred Fifty Only</p>
                      </div>
                    )}

                    {b.type === 'BANK_STATUTORY' && (
                      <div className="flex flex-wrap justify-between rounded border border-gray-200 p-2 text-[10px] text-gray-600">
                        <span>Bank: HDFC Bank</span>
                        <span>A/C: 501004829104</span>
                        <span>IFSC: HDFC0001234</span>
                      </div>
                    )}

                    {b.type === 'QR_SIGNATURE_STAMP' && (
                      <div className="flex items-center justify-between pt-2">
                        {cfg.qrCode?.enabled !== false ? (
                          <div className="flex items-center gap-1.5 rounded border border-gray-200 p-1.5">
                            <QrCode className="h-9 w-9 text-gray-800" />
                            <span className="text-[9px] text-gray-500">Verified QR</span>
                          </div>
                        ) : <span />}
                        {cfg.stamp?.enabled && (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 text-center text-[8px] font-bold" style={{ borderColor: cfg.primaryColor || '#1e3a8a', color: cfg.primaryColor || '#1e3a8a' }}>
                            {cfg.stamp.label || 'SEAL'}
                          </div>
                        )}
                        {cfg.digitalSignature?.enabled !== false && (
                          <div className="border-t border-gray-400 pt-1 text-center text-[10px]">
                            <p className="font-semibold text-gray-800">{cfg.digitalSignature?.signerName || cfg.digitalSignature?.label || 'Authorised Signatory'}</p>
                            <p className="text-[9px] text-gray-500">{cfg.digitalSignature?.signerTitle || 'HR / Finance'}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {b.type === 'CUSTOM_TEXT' && (
                      <div className="rounded bg-gray-50 p-2 text-[10px] text-gray-700">{b.config?.text || 'Custom text'}</div>
                    )}

                    {b.type === 'TERMS_FOOTER' && (
                      <div className="border-t border-gray-200 pt-2 text-[9px] text-gray-500">
                        {cfg.termsAndConditions && <p><strong>Terms:</strong> {cfg.termsAndConditions}</p>}
                        {cfg.footerNotes && <p className="mt-1 text-center">{cfg.footerNotes}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Inspector Panel */}
        <div className="space-y-4 xl:col-span-4">
          <div className="card space-y-4 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Template Styles & Controls</h2>
            <FormField label="Layout Preset">
              <select
                className="input"
                value={cfg.layoutMode || 'CLASSIC_ORIGINAL'}
                onChange={(e) => updateCfg('layoutMode', e.target.value)}
              >
                <option value="CLASSIC_ORIGINAL">Classic Corporate (Original DutyLaunch)</option>
                <option value="MODERN_BLOCKS">Modern Drag-and-Drop Blocks</option>
              </select>
            </FormField>

            <FormField label="Template Name">
              <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </FormField>

            <div className="grid grid-cols-3 gap-2">
              <FormField label="Primary">
                <input type="color" className="h-9 w-full cursor-pointer rounded border" value={cfg.primaryColor || '#1e3a8a'} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, primaryColor: e.target.value } })} />
              </FormField>
              <FormField label="Secondary">
                <input type="color" className="h-9 w-full cursor-pointer rounded border" value={cfg.secondaryColor || '#475569'} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, secondaryColor: e.target.value } })} />
              </FormField>
              <FormField label="Accent">
                <input type="color" className="h-9 w-full cursor-pointer rounded border" value={cfg.accentColor || '#eff6ff'} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, accentColor: e.target.value } })} />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <FormField label="Font">
                <select className="input" value={cfg.fontFamily || 'Helvetica'} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, fontFamily: e.target.value } })}>
                  <option value="Helvetica">Helvetica</option>
                  <option value="Times-Roman">Times Roman</option>
                  <option value="Courier">Courier</option>
                </select>
              </FormField>
              <FormField label="Table Layout">
                <select className="input" value={cfg.tableLayout || 'SPLIT_EARNINGS_DEDUCTIONS'} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, tableLayout: e.target.value } })}>
                  <option value="SPLIT_EARNINGS_DEDUCTIONS">Side-by-Side Split</option>
                  <option value="UNIFIED_STACKED">Stacked Unified</option>
                </select>
              </FormField>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {['top', 'right', 'bottom', 'left'].map((side) => (
                <FormField key={side} label={`M.${side}`}>
                  <input
                    type="number"
                    className="input"
                    min={12}
                    max={80}
                    value={cfg.margins?.[side] ?? 36}
                    onChange={(e) => setDraft({
                      ...draft,
                      pageConfig: { ...cfg, margins: { ...(cfg.margins || {}), [side]: Number(e.target.value) } },
                    })}
                  />
                </FormField>
              ))}
            </div>

            <div className="space-y-2 rounded-lg border border-gray-200 p-3 text-xs">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={Boolean(cfg.watermark?.enabled)} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, watermark: { ...(cfg.watermark || {}), enabled: e.target.checked } } })} />
                Watermark
              </label>
              {cfg.watermark?.enabled && (
                <input className="input" placeholder="Watermark text" value={cfg.watermark?.text || ''} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, watermark: { ...(cfg.watermark || {}), text: e.target.value } } })} />
              )}
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={cfg.qrCode?.enabled !== false} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, qrCode: { ...(cfg.qrCode || {}), enabled: e.target.checked } } })} />
                Verification QR Code
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={Boolean(cfg.stamp?.enabled)} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, stamp: { ...(cfg.stamp || {}), enabled: e.target.checked } } })} />
                Company Stamp / Seal
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={cfg.digitalSignature?.enabled !== false} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, digitalSignature: { ...(cfg.digitalSignature || {}), enabled: e.target.checked } } })} />
                Digital Signature
              </label>
              {cfg.digitalSignature?.enabled !== false && (
                <input className="input" placeholder="Signatory Name" value={cfg.digitalSignature?.signerName || ''} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, digitalSignature: { ...(cfg.digitalSignature || {}), signerName: e.target.value } } })} />
              )}
            </div>

            <FormField label="Terms & Conditions">
              <textarea className="input" rows={2} value={cfg.termsAndConditions || ''} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, termsAndConditions: e.target.value } })} />
            </FormField>
            <FormField label="Footer Notes">
              <input className="input" value={cfg.footerNotes || ''} onChange={(e) => setDraft({ ...draft, pageConfig: { ...cfg, footerNotes: e.target.value } })} />
            </FormField>
            <FormField label="Version Note (optional)">
              <input className="input" placeholder="e.g. Added QR & company seal" value={saveNote} onChange={(e) => setSaveNote(e.target.value)} />
            </FormField>
          </div>
        </div>
      </div>

      {/* New Template Modal */}
      <Modal open={newModalOpen} onClose={() => setNewModalOpen(false)} title="Create New Payslip Template">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate({ name: newName, pageConfig: draft.pageConfig, blocks: draft.blocks });
          }}
        >
          <FormField label="Template Name" required>
            <input className="input" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Executive Minimalist" />
          </FormField>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setNewModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>Create Template</button>
          </div>
        </form>
      </Modal>

      {/* Version History Modal */}
      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title={`Version History — ${draft.name}`}>
        <div className="space-y-2">
          {[...(draft.versions || [])].reverse().map((v) => (
            <div key={v.version} className="flex items-center justify-between rounded-lg border border-gray-200 p-3 text-sm">
              <div>
                <p className="font-semibold text-gray-900">v{v.version} — {v.note || 'Saved snapshot'}</p>
                <p className="text-xs text-gray-500">{v.savedByEmail || 'Admin'} · {new Date(v.savedAt).toLocaleString()}</p>
              </div>
              <button
                type="button"
                className="btn-secondary px-2.5 py-1 text-xs"
                onClick={() => restoreMutation.mutate({ id: draft._id, version: v.version })}
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restore
              </button>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
