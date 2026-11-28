import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Plus, Search, Upload, Download, Edit2, Power, Info, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../components/Toast';
import { AreaUnit, ScaleOfFinance } from '../types/paccs';
import { batchWriteRecords, saveRecord } from '../services/paccsService';
import {
  formatDateDisplay,
  formatINR,
  generateSafeId,
  getCurrentFinancialYear,
} from '../utils/paccsUtils';
import { matchesMultilingualSearch } from '../utils/tanglishTransliterator';
import {
  formatCropOption,
  formatSeasonOption,
  formatUnitLabel,
  getCropTa,
  getSeasonTa,
} from '../i18n/translations';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
import { MultilingualInput } from '../components/MultilingualInput';

const EMPTY_SOF: Partial<ScaleOfFinance> = {
  cropName: '',
  cropCategory: '',
  seasonName: 'Samba',
  financialYear: getCurrentFinancialYear(),
  district: '',
  districtNameTa: '',
  paccsName: '',
  unitOfArea: 'Acre',
  amountPerUnit: 0,
  effectiveFrom: `${new Date().getFullYear()}-04-01`,
  effectiveTo: `${new Date().getFullYear() + 1}-03-31`,
  approvalReference: '',
  remarks: '',
  status: 'Active',
};

export function ScaleOfFinancePage() {
  const { scaleOfFinance, crops, seasons, society } = useData();
  const { profile, isAdmin } = useAuth();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canManage = isAdmin || Boolean(profile?.canManageScaleOfFinance);

  const [searchTerm, setSearchTerm] = useState('');
  const [fyFilter, setFyFilter] = useState('All');
  const [seasonFilter, setSeasonFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ScaleOfFinance | null>(null);
  const [form, setForm] = useState<Partial<ScaleOfFinance>>(EMPTY_SOF);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const fyOptions = useMemo(() => {
    const s = new Set<string>();
    scaleOfFinance.forEach((x) => x.financialYear && s.add(x.financialYear));
    return ['All', ...Array.from(s).sort().reverse()];
  }, [scaleOfFinance]);

  const filtered = useMemo(() => {
    return scaleOfFinance.filter((s) => {
      if (fyFilter !== 'All' && s.financialYear !== fyFilter) return false;
      if (seasonFilter !== 'All' && s.seasonName !== seasonFilter) return false;
      if (!searchTerm.trim()) return true;
      return matchesMultilingualSearch(
        searchTerm,
        s.cropName,
        getCropTa(s.cropName, s.cropNameTa),
        s.seasonName,
        getSeasonTa(s.seasonName, s.seasonNameTa),
        s.district,
        s.districtNameTa,
        s.paccsName,
        s.approvalReference
      );
    });
  }, [scaleOfFinance, searchTerm, fyFilter, seasonFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_SOF,
      cropName: crops[0]?.cropName || 'Paddy',
      cropCategory: crops[0]?.cropCategory || 'Cereals',
      district: society?.district || '',
      districtNameTa: society?.districtTa || '',
      paccsName: society?.societyName || '',
    });
    setFormOpen(true);
  };

  const openEdit = (s: ScaleOfFinance) => {
    setEditing(s);
    setForm({ ...s });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canManage) return;

    const amount = Number(form.amountPerUnit || 0);
    if (!form.cropName || !form.seasonName || !form.financialYear || !form.district || amount <= 0) {
      notify('Crop, Season, Financial Year, District, and positive Amount per Unit are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editing ? editing.id : generateSafeId('sof');
      const cropObj = crops.find((c) => c.cropName === form.cropName);
      const seasonObj = seasons.find((s) => s.seasonName === form.seasonName);
      const payload = {
        cropName: form.cropName,
        cropNameTa: getCropTa(form.cropName, cropObj?.cropNameTa),
        cropCategory: form.cropCategory || cropObj?.cropCategory || 'General',
        seasonName: form.seasonName,
        seasonNameTa: getSeasonTa(form.seasonName, seasonObj?.seasonNameTa),
        financialYear: form.financialYear,
        district: (form.district || '').trim(),
        districtNameTa: form.districtNameTa || (society?.district === form.district ? society?.districtTa : '') || '',
        paccsName: (form.paccsName || society?.societyName || '').trim(),
        unitOfArea: (form.unitOfArea || 'Acre') as AreaUnit,
        amountPerUnit: amount,
        effectiveFrom: form.effectiveFrom || now.slice(0, 10),
        effectiveTo: form.effectiveTo || now.slice(0, 10),
        approvalReference: (form.approvalReference || '').trim(),
        remarks: form.remarks || '',
        status: form.status || 'Active',
        isDemoData: false,
        createdAt: editing ? editing.createdAt : now,
        updatedAt: now,
        createdBy: editing?.createdBy || profile.uid,
        updatedBy: profile.uid,
      };

      await saveRecord('scaleOfFinance', id, payload, !editing, {
        recordLabel: `${payload.cropName} · ${payload.seasonName} (${payload.financialYear})`,
        details: `Rate ${formatINR(amount)} per ${payload.unitOfArea} in ${payload.district}. Ref: ${payload.approvalReference || 'N/A'}`,
      });

      notify('Scale of Finance record saved.');
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save Scale of Finance.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (s: ScaleOfFinance) => {
    if (!profile || !canManage) return;
    const nextStatus = s.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await saveRecord(
        'scaleOfFinance',
        s.id,
        { status: nextStatus, updatedAt: new Date().toISOString(), updatedBy: profile.uid },
        false,
        {
          action: 'TOGGLE_SCALE_OF_FINANCE',
          recordLabel: `${s.cropName} (${s.financialYear})`,
          details: `Changed status to ${nextStatus}`,
        }
      );
      notify(`Scale of Finance marked ${nextStatus}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      [
        'Crop',
        'CropCategory',
        'Season',
        'FinancialYear',
        'District',
        'PACCS',
        'UnitOfArea',
        'AmountPerUnit',
        'EffectiveFrom',
        'EffectiveTo',
        'ApprovalReference',
        'Remarks',
      ],
      [
        'Paddy',
        'Cereals',
        'Samba',
        '2026-27',
        society?.district || 'Thanjavur',
        society?.societyName || 'PACCS',
        'Acre',
        32000,
        '2026-04-01',
        '2027-03-31',
        'DLTC-REF-2026-01',
        'Enter official approved amount before importing',
      ],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ScaleOfFinance');
    XLSX.writeFile(wb, 'Scale_of_Finance_Import_Template.xlsx');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || !canManage) return;
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      if (!rows.length) {
        notify('The uploaded file contains no data rows.', 'error');
        return;
      }

      const now = new Date().toISOString();
      const items: { collectionName: string; id: string; data: Record<string, unknown> }[] = [];

      for (const r of rows) {
        const cropName = String(r['Crop'] || r['cropName'] || '').trim();
        const seasonName = String(r['Season'] || r['seasonName'] || '').trim();
        const fy = String(r['FinancialYear'] || r['financialYear'] || '').trim();
        const district = String(r['District'] || r['district'] || society?.district || '').trim();
        const unit = (String(r['UnitOfArea'] || r['unitOfArea'] || 'Acre').trim() as AreaUnit);
        const amount = Number(r['AmountPerUnit'] || r['amountPerUnit'] || 0);

        if (!cropName || !seasonName || !fy || !district || amount <= 0) continue;
        if (!['Acre', 'Hectare', 'Cent'].includes(unit)) continue;

        items.push({
          collectionName: 'scaleOfFinance',
          id: generateSafeId('sof'),
          data: {
            cropName,
            cropNameTa: getCropTa(cropName),
            cropCategory: String(r['CropCategory'] || r['cropCategory'] || 'General').trim(),
            seasonName,
            seasonNameTa: getSeasonTa(seasonName),
            financialYear: fy,
            district,
            districtNameTa: district === society?.district ? (society?.districtTa || '') : '',
            paccsName: String(r['PACCS'] || r['paccsName'] || society?.societyName || '').trim(),
            unitOfArea: unit,
            amountPerUnit: amount,
            effectiveFrom: String(r['EffectiveFrom'] || r['effectiveFrom'] || now.slice(0, 10)).trim(),
            effectiveTo: String(r['EffectiveTo'] || r['effectiveTo'] || now.slice(0, 10)).trim(),
            approvalReference: String(r['ApprovalReference'] || r['approvalReference'] || file.name).trim(),
            remarks: String(r['Remarks'] || r['remarks'] || '').trim(),
            status: 'Active',
            isDemoData: false,
            createdAt: now,
            updatedAt: now,
            createdBy: profile.uid,
            updatedBy: profile.uid,
          },
        });
      }

      if (!items.length) {
        notify('No valid Scale of Finance rows found. Check column headers using the template.', 'error');
        return;
      }

      await batchWriteRecords(items, {
        action: 'IMPORT_SCALE_OF_FINANCE',
        operationType: 'BULK_IMPORT',
        module: 'Scale of Finance Master',
        recordLabel: `Imported ${items.length} records`,
        details: `Bulk imported ${items.length} records from ${file.name}`,
      });

      notify(`Imported ${items.length} Scale of Finance records successfully.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to parse Excel/CSV file.', 'error');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700">
        <Info className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
        <p>{t('sof.governanceNotice')}</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder={t('sof.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={fyFilter}
            onChange={(e) => {
              setFyFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>{fy === 'All' ? t('loan.allFy') : fy}</option>
            ))}
          </select>
          <select
            value={seasonFilter}
            onChange={(e) => {
              setSeasonFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="All">{t('cult.allSeasons')}</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.seasonName}>
                {formatSeasonOption(s.seasonName, language, bilingualEnabled, s.seasonNameTa)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={downloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            {t('sof.template')}
          </button>
          {canManage && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {importing ? t('sof.importing') : t('sof.importExcel')}
              </button>
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {t('sof.addRate')}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('common.crop')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.season')} / {t('common.financialYear')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.district')} / PACCS</th>
                <th className="px-4 py-3 font-semibold text-right">{t('sof.amountPerUnit')}</th>
                <th className="px-4 py-3 font-semibold">{t('sof.effectivePeriod')}</th>
                <th className="px-4 py-3 font-semibold">{t('sof.approvalRef')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                {canManage && <th className="px-4 py-3 font-semibold text-right">{t('common.actions')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900 block">
                      {formatCropOption(s.cropName, language, bilingualEnabled, s.cropNameTa)}
                    </span>
                    <span className="text-slate-500">{s.cropCategory}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span>{formatSeasonOption(s.seasonName, language, bilingualEnabled, s.seasonNameTa)}</span>
                    <span className="font-mono text-slate-500 block">{s.financialYear}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-slate-900 block">{formatName(s.district, s.districtNameTa)}</span>
                    <span className="text-slate-500 truncate max-w-[180px] block">{s.paccsName || t('sof.allPaccs')}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-900">
                    {formatINR(s.amountPerUnit)} / {formatUnitLabel(s.unitOfArea, language, bilingualEnabled)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 tabular-nums">
                    {formatDateDisplay(s.effectiveFrom)} – {formatDateDisplay(s.effectiveTo)}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {s.approvalReference || '—'}
                    {s.isDemoData && <span className="block text-[10px] font-sans text-amber-700">{t('sof.demoSample')}</span>}
                  </td>
                  <td className="px-4 py-3"><StatusText status={s.status} /></td>
                  {canManage && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title={t('btn.edit')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleStatus(s)}
                        className="p-1.5 text-slate-600 hover:text-amber-700 rounded hover:bg-slate-100"
                        title={s.status === 'Active' ? t('common.inactive') : t('common.active')}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="px-4 py-10 text-center text-slate-500">
                    {t('common.noRecords')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <DataTablePagination
          totalItems={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Add/Edit Modal */}
      {formOpen && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? t('sof.editRate') : t('sof.addRate')}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.crop')} *</label>
                  <select
                    required
                    value={form.cropName || ''}
                    onChange={(e) => {
                      const c = crops.find((x) => x.cropName === e.target.value);
                      setForm({
                        ...form,
                        cropName: e.target.value,
                        cropNameTa: getCropTa(e.target.value, c?.cropNameTa),
                        cropCategory: c?.cropCategory || '',
                      });
                    }}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="">{t('common.crop')}...</option>
                    {crops.map((c) => (
                      <option key={c.id} value={c.cropName}>
                        {formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.season')} *</label>
                  <select
                    required
                    value={form.seasonName || ''}
                    onChange={(e) => {
                      const s = seasons.find((x) => x.seasonName === e.target.value);
                      setForm({
                        ...form,
                        seasonName: e.target.value,
                        seasonNameTa: getSeasonTa(e.target.value, s?.seasonNameTa),
                      });
                    }}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.seasonName}>
                        {formatSeasonOption(s.seasonName, language, bilingualEnabled, s.seasonNameTa)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.financialYear')} *</label>
                  <input
                    type="text"
                    required
                    value={form.financialYear || ''}
                    onChange={(e) => setForm({ ...form, financialYear: e.target.value })}
                    placeholder="2026-27"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={`${t('common.district')} *`}
                    required
                    value={form.district || ''}
                    onValueChange={(val) => setForm({ ...form, district: val })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('sof.unitOfArea')} *</label>
                  <select
                    value={form.unitOfArea || 'Acre'}
                    onChange={(e) => setForm({ ...form, unitOfArea: e.target.value as AreaUnit })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {(['Acre', 'Hectare', 'Cent'] as AreaUnit[]).map((u) => (
                      <option key={u} value={u}>{formatUnitLabel(u, language, bilingualEnabled)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('sof.amountPerUnit')} *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={form.amountPerUnit || ''}
                    onChange={(e) => setForm({ ...form, amountPerUnit: Number(e.target.value) })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('sof.effectiveFrom')} *</label>
                  <input
                    type="date"
                    required
                    value={form.effectiveFrom || ''}
                    onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('sof.effectiveTo')} *</label>
                  <input
                    type="date"
                    required
                    value={form.effectiveTo || ''}
                    onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <MultilingualInput
                    label={t('sof.paccsOptional')}
                    value={form.paccsName || ''}
                    onValueChange={(val) => setForm({ ...form, paccsName: val })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('sof.approvalRef')}</label>
                  <input
                    type="text"
                    value={form.approvalReference || ''}
                    onChange={(e) => setForm({ ...form, approvalReference: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.status')}</label>
                  <select
                    value={form.status || 'Active'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ScaleOfFinance['status'] })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Active">{t('common.active')}</option>
                    <option value="Inactive">{t('common.inactive')}</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <MultilingualInput
                    label={t('common.remarks')}
                    value={form.remarks || ''}
                    onValueChange={(val) => setForm({ ...form, remarks: val })}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
                  {t('btn.cancel')}
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50">
                  {saving ? t('btn.saving') : t('btn.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

