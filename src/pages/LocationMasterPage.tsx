import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Search,
  Edit2,
  Upload,
  History,
  Download,
  CheckCircle2,
  X,
  Power,
  Map as MapIcon,
} from 'lucide-react';
import {
  LocationDistrict,
  LocationImportHistory,
  LocationStatus,
  LocationTaluk,
  LocationVillage,
} from '../types/paccs';
import {
  createDistrictMaster,
  createTalukMaster,
  createVillageMaster,
  fetchDistricts,
  fetchLocationImportHistory,
  fetchLocationStats,
  fetchTaluks,
  fetchVillages,
  importLocationsBatch,
  LocationStatsResponse,
  updateDistrictMaster,
  updateTalukMaster,
  updateVillageMaster,
} from '../services/locationService';
import { logAudit } from '../services/paccsService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
import { formatDateDisplay } from '../utils/paccsUtils';

type MasterTab = 'districts' | 'taluks' | 'villages' | 'import' | 'history';
type ImportLevel = 'districts' | 'taluks' | 'villages';

export function LocationMasterPage() {
  const { profile } = useAuth();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<MasterTab>('districts');
  const [stats, setStats] = useState<LocationStatsResponse | null>(null);
  const [allDistricts, setAllDistricts] = useState<LocationDistrict[]>([]);

  // Districts Tab
  const [distSearch, setDistSearch] = useState('');
  const [distIncludeInactive, setDistIncludeInactive] = useState(true);
  const [distPage, setDistPage] = useState(1);
  const [distPageSize, setDistPageSize] = useState(15);

  // Taluks Tab
  const [talukDistrictFilter, setTalukDistrictFilter] = useState('');
  const [talukSearch, setTalukSearch] = useState('');
  const [talukIncludeInactive, setTalukIncludeInactive] = useState(true);
  const [taluks, setTaluks] = useState<LocationTaluk[]>([]);
  const [taluksTotal, setTaluksTotal] = useState(0);
  const [talukPage, setTalukPage] = useState(1);
  const [talukPageSize, setTalukPageSize] = useState(20);
  const [loadingTaluks, setLoadingTaluks] = useState(false);

  // Villages Tab
  const [vilDistrictFilter, setVilDistrictFilter] = useState('');
  const [vilTalukOptions, setVilTalukOptions] = useState<LocationTaluk[]>([]);
  const [vilTalukFilter, setVilTalukFilter] = useState('');
  const [vilSearch, setVilSearch] = useState('');
  const [vilIncludeInactive, setVilIncludeInactive] = useState(true);
  const [villages, setVillages] = useState<LocationVillage[]>([]);
  const [villagesTotal, setVillagesTotal] = useState(0);
  const [vilPage, setVilPage] = useState(1);
  const [vilPageSize, setVilPageSize] = useState(25);
  const [loadingVillages, setLoadingVillages] = useState(false);

  // Import Tab
  const [importLevel, setImportLevel] = useState<ImportLevel>('villages');
  const [importSource, setImportSource] = useState('Local Government Directory (LGD)');
  const [importVersion, setImportVersion] = useState(new Date().toISOString().slice(0, 10));
  const [importRemarks, setImportRemarks] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importRows, setImportRows] = useState<Record<string, unknown>[]>([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    imported: number;
    updated: number;
    skipped: number;
  } | null>(null);

  // History Tab
  const [importHistory, setImportHistory] = useState<LocationImportHistory[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Add/Edit Modal
  const [modalLevel, setModalLevel] = useState<'district' | 'taluk' | 'village' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formNameEn, setFormNameEn] = useState('');
  const [formNameTa, setFormNameTa] = useState('');
  const [formDistrictId, setFormDistrictId] = useState('');
  const [formTalukId, setFormTalukId] = useState('');
  const [formModalTaluks, setFormModalTaluks] = useState<LocationTaluk[]>([]);
  const [formPincode, setFormPincode] = useState('');
  const [formStatus, setFormStatus] = useState<LocationStatus>('Active');
  const [savingModal, setSavingModal] = useState(false);

  const loadBaseData = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([
        fetchLocationStats(),
        fetchDistricts({ includeInactive: true, forceRefresh: true }),
      ]);
      setStats(s);
      setAllDistricts(d);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load location stats.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    void loadBaseData();
  }, [loadBaseData]);

  const districtNameMap = useMemo(() => {
    const map = new Map<string, LocationDistrict>();
    allDistricts.forEach((d) => map.set(d.id, d));
    return map;
  }, [allDistricts]);

  // Filtered Districts
  const filteredDistricts = useMemo(() => {
    const q = distSearch.trim().toLowerCase();
    return allDistricts.filter((d) => {
      if (!distIncludeInactive && d.status !== 'Active') return false;
      if (!q) return true;
      return (
        d.districtNameEn.toLowerCase().includes(q) ||
        d.districtNameTa.toLowerCase().includes(q) ||
        d.districtCode.toLowerCase().includes(q)
      );
    });
  }, [allDistricts, distSearch, distIncludeInactive]);

  const pagedDistricts = useMemo(() => {
    const start = (distPage - 1) * distPageSize;
    return filteredDistricts.slice(start, start + distPageSize);
  }, [filteredDistricts, distPage, distPageSize]);

  // Load Taluks tab
  const loadTaluksTab = useCallback(async () => {
    setLoadingTaluks(true);
    try {
      const res = await fetchTaluks({
        districtId: talukDistrictFilter || undefined,
        all: !talukDistrictFilter,
        search: talukSearch,
        includeInactive: talukIncludeInactive,
        page: talukPage,
        pageSize: talukPageSize,
      });
      setTaluks(res.items);
      setTaluksTotal(res.total);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load taluks.', 'error');
    } finally {
      setLoadingTaluks(false);
    }
  }, [talukDistrictFilter, talukSearch, talukIncludeInactive, talukPage, talukPageSize, notify]);

  useEffect(() => {
    if (activeTab === 'taluks') {
      void loadTaluksTab();
    }
  }, [activeTab, loadTaluksTab]);

  // Load Taluk filter dropdown for Villages tab
  useEffect(() => {
    if (!vilDistrictFilter) {
      setVilTalukOptions([]);
      return;
    }
    fetchTaluks({ districtId: vilDistrictFilter, includeInactive: true })
      .then((res) => setVilTalukOptions(res.items))
      .catch(() => setVilTalukOptions([]));
  }, [vilDistrictFilter]);

  // Load Villages tab
  const loadVillagesTab = useCallback(async () => {
    setLoadingVillages(true);
    try {
      const res = await fetchVillages({
        districtId: vilDistrictFilter || undefined,
        talukId: vilTalukFilter || undefined,
        all: !vilTalukFilter,
        search: vilSearch,
        includeInactive: vilIncludeInactive,
        page: vilPage,
        pageSize: vilPageSize,
      });
      setVillages(res.items);
      setVillagesTotal(res.total);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load villages.', 'error');
    } finally {
      setLoadingVillages(false);
    }
  }, [vilDistrictFilter, vilTalukFilter, vilSearch, vilIncludeInactive, vilPage, vilPageSize, notify]);

  useEffect(() => {
    if (activeTab === 'villages') {
      void loadVillagesTab();
    }
  }, [activeTab, loadVillagesTab]);

  // Load Import History tab
  const loadHistoryTab = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const list = await fetchLocationImportHistory();
      setImportHistory(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load import history.', 'error');
    } finally {
      setLoadingHistory(false);
    }
  }, [notify]);

  useEffect(() => {
    if (activeTab === 'history') {
      void loadHistoryTab();
    }
  }, [activeTab, loadHistoryTab]);

  // Modal parent Taluk loader when editing/adding Village
  useEffect(() => {
    if (modalLevel !== 'village' || !formDistrictId) {
      setFormModalTaluks([]);
      return;
    }
    fetchTaluks({ districtId: formDistrictId, includeInactive: true })
      .then((res) => setFormModalTaluks(res.items))
      .catch(() => setFormModalTaluks([]));
  }, [modalLevel, formDistrictId]);

  const openDistrictModal = (d?: LocationDistrict) => {
    setModalLevel('district');
    setEditingId(d ? d.id : null);
    setFormCode(d?.districtCode || '');
    setFormNameEn(d?.districtNameEn || '');
    setFormNameTa(d?.districtNameTa || '');
    setFormDistrictId('');
    setFormTalukId('');
    setFormPincode('');
    setFormStatus(d?.status || 'Active');
  };

  const openTalukModal = (t?: LocationTaluk) => {
    setModalLevel('taluk');
    setEditingId(t ? t.id : null);
    setFormCode(t?.talukCode || '');
    setFormNameEn(t?.talukNameEn || '');
    setFormNameTa(t?.talukNameTa || '');
    setFormDistrictId(t?.districtId || talukDistrictFilter || allDistricts[0]?.id || '');
    setFormTalukId('');
    setFormPincode('');
    setFormStatus(t?.status || 'Active');
  };

  const openVillageModal = (v?: LocationVillage) => {
    setModalLevel('village');
    setEditingId(v ? v.id : null);
    setFormCode(v?.villageCode || '');
    setFormNameEn(v?.villageNameEn || '');
    setFormNameTa(v?.villageNameTa || '');
    setFormDistrictId(v?.districtId || vilDistrictFilter || allDistricts[0]?.id || '');
    setFormTalukId(v?.talukId || vilTalukFilter || '');
    setFormPincode(v?.pincode || '');
    setFormStatus(v?.status || 'Active');
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalLevel || !profile) return;
    const code = formCode.trim();
    const nameEn = formNameEn.trim();
    const nameTa = formNameTa.trim() || nameEn;

    if (!code || !nameEn) {
      notify('Code and English Name are required.', 'error');
      return;
    }

    setSavingModal(true);
    try {
      if (modalLevel === 'district') {
        if (editingId) {
          await updateDistrictMaster(editingId, {
            districtCode: code,
            districtNameEn: nameEn,
            districtNameTa: nameTa,
            status: formStatus,
          });
        } else {
          await createDistrictMaster({
            districtCode: code,
            districtNameEn: nameEn,
            districtNameTa: nameTa,
            status: formStatus,
          });
        }
        await logAudit({
          action: editingId ? 'UPDATE_TN_DISTRICT' : 'CREATE_TN_DISTRICT',
          operationType: editingId ? 'UPDATE' : 'CREATE',
          module: 'Location Master',
          recordId: editingId || code,
          recordLabel: `${nameEn} (${code})`,
          details: `Tamil: ${nameTa}, Status: ${formStatus}`,
          user: profile,
        });
      } else if (modalLevel === 'taluk') {
        if (!formDistrictId) {
          notify('Please select a parent District.', 'error');
          setSavingModal(false);
          return;
        }
        if (editingId) {
          await updateTalukMaster(editingId, {
            districtId: formDistrictId,
            talukCode: code,
            talukNameEn: nameEn,
            talukNameTa: nameTa,
            status: formStatus,
          });
        } else {
          await createTalukMaster({
            districtId: formDistrictId,
            talukCode: code,
            talukNameEn: nameEn,
            talukNameTa: nameTa,
            status: formStatus,
          });
        }
        await logAudit({
          action: editingId ? 'UPDATE_TN_TALUK' : 'CREATE_TN_TALUK',
          operationType: editingId ? 'UPDATE' : 'CREATE',
          module: 'Location Master',
          recordId: editingId || code,
          recordLabel: `${nameEn} (${code})`,
          details: `District ID: ${formDistrictId}, Tamil: ${nameTa}, Status: ${formStatus}`,
          user: profile,
        });
        await loadTaluksTab();
      } else if (modalLevel === 'village') {
        if (!formTalukId) {
          notify('Please select a parent Taluk.', 'error');
          setSavingModal(false);
          return;
        }
        if (editingId) {
          await updateVillageMaster(editingId, {
            districtId: formDistrictId,
            talukId: formTalukId,
            villageCode: code,
            villageNameEn: nameEn,
            villageNameTa: nameTa,
            pincode: formPincode.trim(),
            status: formStatus,
          });
        } else {
          await createVillageMaster({
            districtId: formDistrictId,
            talukId: formTalukId,
            villageCode: code,
            villageNameEn: nameEn,
            villageNameTa: nameTa,
            pincode: formPincode.trim(),
            status: formStatus,
          });
        }
        await logAudit({
          action: editingId ? 'UPDATE_TN_VILLAGE' : 'CREATE_TN_VILLAGE',
          operationType: editingId ? 'UPDATE' : 'CREATE',
          module: 'Location Master',
          recordId: editingId || code,
          recordLabel: `${nameEn} (${code})`,
          details: `Taluk ID: ${formTalukId}, PIN: ${formPincode.trim() || '—'}, Status: ${formStatus}`,
          user: profile,
        });
        await loadVillagesTab();
      }

      await loadBaseData();
      notify(`${modalLevel.charAt(0).toUpperCase() + modalLevel.slice(1)} saved successfully.`);
      setModalLevel(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save location.', 'error');
    } finally {
      setSavingModal(false);
    }
  };

  const handleToggleStatus = async (
    level: 'district' | 'taluk' | 'village',
    item: { id: string; status: LocationStatus; label: string }
  ) => {
    if (!profile) return;
    const nextStatus: LocationStatus = item.status === 'Active' ? 'Inactive' : 'Active';
    try {
      if (level === 'district') {
        await updateDistrictMaster(item.id, { status: nextStatus });
      } else if (level === 'taluk') {
        await updateTalukMaster(item.id, { status: nextStatus });
        await loadTaluksTab();
      } else {
        await updateVillageMaster(item.id, { status: nextStatus });
        await loadVillagesTab();
      }
      await loadBaseData();
      await logAudit({
        action: `TOGGLE_${level.toUpperCase()}_STATUS`,
        operationType: 'STATUS_CHANGE',
        module: 'Location Master',
        recordId: item.id,
        recordLabel: item.label,
        details: `Changed status from ${item.status} to ${nextStatus}`,
        user: profile,
      });
      notify(`${item.label} marked ${nextStatus}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleFileParse = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportResult(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        notify('Uploaded file contains no sheets.', 'error');
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      });
      setImportFileName(file.name);
      setImportRows(rows);
      notify(`Parsed ${rows.length.toLocaleString('en-IN')} rows from ${file.name}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to read CSV/Excel file.', 'error');
    }
  };

  const handleDownloadSample = () => {
    let csv = '';
    if (importLevel === 'districts') {
      csv = 'districtCode,districtNameEn,districtNameTa,status\n569,Coimbatore,கோயம்புத்தூர்,Active\n';
    } else if (importLevel === 'taluks') {
      csv = 'districtCode,talukCode,talukNameEn,talukNameTa,status\n569,5899,Pollachi,பொள்ளாச்சி,Active\n';
    } else {
      csv = 'districtCode,talukCode,villageCode,villageNameEn,villageNameTa,pincode,status\n569,5899,644301,Achipatti,ஆச்சிப்பட்டி,642002,Active\n';
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tn-${importLevel}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunImport = async () => {
    if (!profile) return;
    if (!importSource.trim() || !importVersion.trim()) {
      notify('Data Source and Data Version are required.', 'error');
      return;
    }
    if (importRows.length === 0) {
      notify('Please upload a CSV or Excel file first.', 'error');
      return;
    }

    setImporting(true);
    setImportResult(null);
    try {
      const chunkSize = 10000;
      let totalImported = 0;
      let totalUpdated = 0;
      let totalSkipped = 0;

      for (let i = 0; i < importRows.length; i += chunkSize) {
        const chunk = importRows.slice(i, i + chunkSize);
        const res = await importLocationsBatch({
          level: importLevel,
          dataSource: importSource.trim(),
          dataVersion: importVersion.trim(),
          remarks: importRemarks.trim() || `${importFileName} (${importRows.length} rows)`,
          rows: chunk,
        });
        totalImported += res.imported;
        totalUpdated += res.updated;
        totalSkipped += res.skipped;
      }

      await logAudit({
        action: 'BULK_IMPORT_TN_LOCATIONS',
        operationType: 'BULK_IMPORT',
        module: 'Location Master',
        recordId: importVersion.trim(),
        recordLabel: `TN ${importLevel} (${importSource.trim()})`,
        details: `File ${importFileName}: ${totalImported} new, ${totalUpdated} updated, ${totalSkipped} skipped`,
        severity: 'sensitive',
        user: profile,
      });

      setImportResult({
        imported: totalImported,
        updated: totalUpdated,
        skipped: totalSkipped,
      });
      await loadBaseData();
      notify(`Import completed: ${totalImported} added, ${totalUpdated} updated.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Location import failed.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const importPreviewCols = useMemo(() => {
    if (importRows.length === 0) return [];
    return Object.keys(importRows[0]).slice(0, 8);
  }, [importRows]);

  return (
    <div className="space-y-5">
      {/* Dataset Summary Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200">
              <MapIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tamil Nadu Revenue Location Master
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Official State → District → Taluk → Village hierarchy used across Member, Guarantor, Land, Cultivation, and KCC Loan forms.
              </p>
            </div>
          </div>
          {stats && (
            <div className="text-right text-xs text-slate-500">
              <div>
                Source: <strong className="text-slate-800">{stats.source}</strong>
              </div>
              <div>
                Dataset Version: <strong className="font-mono text-emerald-900">{stats.version}</strong>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Districts (மாவட்டங்கள்)</span>
            <strong className="text-lg font-mono text-slate-900">
              {stats?.activeDistricts ?? '—'}
            </strong>
            <span className="text-slate-400 ml-1">/ {stats?.totalDistricts ?? '—'} total</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Revenue Taluks (வட்டங்கள்)</span>
            <strong className="text-lg font-mono text-slate-900">
              {stats?.activeTaluks ?? '—'}
            </strong>
            <span className="text-slate-400 ml-1">/ {stats?.totalTaluks ?? '—'} total</span>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <span className="text-slate-500 block">Revenue Villages (கிராமங்கள்)</span>
            <strong className="text-lg font-mono text-emerald-900">
              {stats ? stats.activeVillages.toLocaleString('en-IN') : '—'}
            </strong>
            <span className="text-slate-400 ml-1">
              / {stats ? stats.totalVillages.toLocaleString('en-IN') : '—'} total
            </span>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
            <span className="text-emerald-900 font-medium block">Historical Integrity</span>
            <span className="text-[11px] text-slate-600 leading-snug block mt-0.5">
              Existing KCC loan applications preserve saved address snapshots automatically when masters are edited.
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
          {(
            [
              ['districts', 'Districts'],
              ['taluks', 'Taluks'],
              ['villages', 'Villages'],
              ['import', 'Import CSV / Excel'],
              ['history', 'Import History'],
            ] as [MasterTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                activeTab === id
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Districts Tab */}
      {activeTab === 'districts' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={distSearch}
                  onChange={(e) => {
                    setDistSearch(e.target.value);
                    setDistPage(1);
                  }}
                  placeholder="Search District (English, தமிழ், Code)..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={distIncludeInactive}
                  onChange={(e) => {
                    setDistIncludeInactive(e.target.checked);
                    setDistPage(1);
                  }}
                />
                Show Inactive
              </label>
            </div>
            <button
              type="button"
              onClick={() => openDistrictModal()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              Add District
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">LGD Code</th>
                    <th className="px-4 py-3 font-semibold">District Name (English)</th>
                    <th className="px-4 py-3 font-semibold">District Name (தமிழ்)</th>
                    <th className="px-4 py-3 font-semibold">State</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedDistricts.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-emerald-900">{d.districtCode}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{d.districtNameEn}</td>
                      <td className="px-4 py-3 text-slate-700">{d.districtNameTa}</td>
                      <td className="px-4 py-3 text-slate-500">{d.stateName}</td>
                      <td className="px-4 py-3"><StatusText status={d.status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => openDistrictModal(d)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                          title="Edit District"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleStatus('district', {
                              id: d.id,
                              status: d.status,
                              label: d.districtNameEn,
                            })
                          }
                          className="p-1.5 text-slate-600 hover:text-amber-700 rounded hover:bg-amber-50"
                          title={d.status === 'Active' ? 'Deactivate' : 'Activate'}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              totalItems={filteredDistricts.length}
              page={distPage}
              pageSize={distPageSize}
              onPageChange={setDistPage}
              onPageSizeChange={setDistPageSize}
            />
          </div>
        </div>
      )}

      {/* Taluks Tab */}
      {activeTab === 'taluks' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <select
                value={talukDistrictFilter}
                onChange={(e) => {
                  setTalukDistrictFilter(e.target.value);
                  setTalukPage(1);
                }}
                className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white min-w-[200px]"
              >
                <option value="">All Tamil Nadu Districts</option>
                {allDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.districtNameEn} / {d.districtNameTa}
                  </option>
                ))}
              </select>
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={talukSearch}
                  onChange={(e) => {
                    setTalukSearch(e.target.value);
                    setTalukPage(1);
                  }}
                  placeholder="Search Taluk (English, தமிழ், Code)..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={talukIncludeInactive}
                  onChange={(e) => {
                    setTalukIncludeInactive(e.target.checked);
                    setTalukPage(1);
                  }}
                />
                Show Inactive
              </label>
            </div>
            <button
              type="button"
              onClick={() => openTalukModal()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              Add Taluk
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">LGD Code</th>
                    <th className="px-4 py-3 font-semibold">Taluk Name (English)</th>
                    <th className="px-4 py-3 font-semibold">Taluk Name (தமிழ்)</th>
                    <th className="px-4 py-3 font-semibold">District</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {taluks.map((t) => {
                    const dist = districtNameMap.get(t.districtId);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-900">{t.talukCode}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{t.talukNameEn}</td>
                        <td className="px-4 py-3 text-slate-700">{t.talukNameTa}</td>
                        <td className="px-4 py-3 text-slate-600">{dist?.districtNameEn || t.districtId}</td>
                        <td className="px-4 py-3"><StatusText status={t.status} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openTalukModal(t)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                            title="Edit Taluk"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleStatus('taluk', {
                                id: t.id,
                                status: t.status,
                                label: t.talukNameEn,
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-amber-700 rounded hover:bg-amber-50"
                            title={t.status === 'Active' ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!loadingTaluks && taluks.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No taluks match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              totalItems={taluksTotal}
              page={talukPage}
              pageSize={talukPageSize}
              onPageChange={setTalukPage}
              onPageSizeChange={setTalukPageSize}
            />
          </div>
        </div>
      )}

      {/* Villages Tab */}
      {activeTab === 'villages' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              <select
                value={vilDistrictFilter}
                onChange={(e) => {
                  setVilDistrictFilter(e.target.value);
                  setVilTalukFilter('');
                  setVilPage(1);
                }}
                className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white min-w-[190px]"
              >
                <option value="">All Districts</option>
                {allDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.districtNameEn}
                  </option>
                ))}
              </select>
              <select
                disabled={!vilDistrictFilter}
                value={vilTalukFilter}
                onChange={(e) => {
                  setVilTalukFilter(e.target.value);
                  setVilPage(1);
                }}
                className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100 min-w-[190px]"
              >
                <option value="">{vilDistrictFilter ? 'All Taluks in District' : 'Select District first'}</option>
                {vilTalukOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.talukNameEn}
                  </option>
                ))}
              </select>
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={vilSearch}
                  onChange={(e) => {
                    setVilSearch(e.target.value);
                    setVilPage(1);
                  }}
                  placeholder="Search Village (English, தமிழ், Code, PIN)..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vilIncludeInactive}
                  onChange={(e) => {
                    setVilIncludeInactive(e.target.checked);
                    setVilPage(1);
                  }}
                />
                Show Inactive
              </label>
            </div>
            <button
              type="button"
              onClick={() => openVillageModal()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              <Plus className="w-4 h-4" />
              Add Village
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">LGD Code</th>
                    <th className="px-4 py-3 font-semibold">Village Name (English)</th>
                    <th className="px-4 py-3 font-semibold">Village Name (தமிழ்)</th>
                    <th className="px-4 py-3 font-semibold">District</th>
                    <th className="px-4 py-3 font-semibold">PIN</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {villages.map((v) => {
                    const dist = districtNameMap.get(v.districtId);
                    return (
                      <tr key={v.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-emerald-900">{v.villageCode}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{v.villageNameEn}</td>
                        <td className="px-4 py-3 text-slate-700">{v.villageNameTa}</td>
                        <td className="px-4 py-3 text-slate-600">{dist?.districtNameEn || v.districtId}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{v.pincode || '—'}</td>
                        <td className="px-4 py-3"><StatusText status={v.status} /></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openVillageModal(v)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                            title="Edit Village"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleStatus('village', {
                                id: v.id,
                                status: v.status,
                                label: v.villageNameEn,
                              })
                            }
                            className="p-1.5 text-slate-600 hover:text-amber-700 rounded hover:bg-amber-50"
                            title={v.status === 'Active' ? 'Deactivate' : 'Activate'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {!loadingVillages && villages.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                        No revenue villages match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              totalItems={villagesTotal}
              page={vilPage}
              pageSize={vilPageSize}
              onPageChange={setVilPage}
              onPageSizeChange={setVilPageSize}
            />
          </div>
        </div>
      )}

      {/* Bulk CSV / Excel Import Tab */}
      {activeTab === 'import' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Bulk Import / Update Tamil Nadu Administrative Units (CSV / Excel)
              </h3>
              <p className="text-xs text-slate-500">
                Upload official LGD / TNGIS updates without breaking existing member or historical KCC loan addresses.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              <Download className="w-3.5 h-3.5" />
              Download {importLevel} CSV Template
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Target Master Level *</label>
              <select
                value={importLevel}
                onChange={(e) => {
                  setImportLevel(e.target.value as ImportLevel);
                  setImportRows([]);
                  setImportFileName('');
                  setImportResult(null);
                }}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="districts">Districts</option>
                <option value="taluks">Revenue Taluks</option>
                <option value="villages">Revenue Villages</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Data Source *</label>
              <input
                type="text"
                value={importSource}
                onChange={(e) => setImportSource(e.target.value)}
                placeholder="e.g. LGD / TNGIS"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Dataset Version *</label>
              <input
                type="text"
                value={importVersion}
                onChange={(e) => setImportVersion(e.target.value)}
                placeholder="e.g. 2026-11"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Import Remarks</label>
              <input
                type="text"
                value={importRemarks}
                onChange={(e) => setImportRemarks(e.target.value)}
                placeholder="Optional release note"
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
          </div>

          <div className="p-4 border border-dashed border-slate-300 rounded-xl bg-slate-50 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                <Upload className="w-4 h-4 text-emerald-800" />
                <span>Select .csv or .xlsx File</span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => void handleFileParse(e)}
                  className="hidden"
                />
              </label>
              {importFileName && (
                <span className="ml-3 font-medium text-slate-900">
                  {importFileName} ({importRows.length.toLocaleString('en-IN')} rows parsed)
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={importing || importRows.length === 0}
              onClick={() => void handleRunImport()}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
            >
              {importing ? 'Importing...' : 'Import & Update Dataset'}
            </button>
          </div>

          {importResult && (
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                Import completed: <strong>{importResult.imported}</strong> new records imported,{' '}
                <strong>{importResult.updated}</strong> existing records updated,{' '}
                <strong>{importResult.skipped}</strong> skipped.
              </span>
            </div>
          )}

          {importRows.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-800">
                Preview (First {Math.min(10, importRows.length)} of {importRows.length.toLocaleString('en-IN')} rows)
              </h4>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {importPreviewCols.map((col) => (
                        <th key={col} className="px-3 py-2 font-semibold text-slate-600">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {importRows.slice(0, 10).map((row, idx) => (
                      <tr key={idx}>
                        {importPreviewCols.map((col) => (
                          <td key={col} className="px-3 py-2 text-slate-700">
                            {String(row[col] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Import History Tab */}
      {activeTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 bg-slate-50">
            <History className="w-4 h-4 text-emerald-800" />
            <h3 className="text-sm font-semibold text-slate-900">
              Location Dataset Import Audit Trail
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Import Date</th>
                  <th className="px-4 py-3 font-semibold">Data Source</th>
                  <th className="px-4 py-3 font-semibold">Version</th>
                  <th className="px-4 py-3 font-semibold">Imported By</th>
                  <th className="px-4 py-3 font-semibold text-right">Records Imported</th>
                  <th className="px-4 py-3 font-semibold text-right">Records Updated</th>
                  <th className="px-4 py-3 font-semibold">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importHistory.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono">{formatDateDisplay(h.importDate)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{h.dataSource}</td>
                    <td className="px-4 py-3 font-mono text-emerald-900">{h.dataVersion}</td>
                    <td className="px-4 py-3">{h.importedBy}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {h.recordsImported.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {h.recordsUpdated.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{h.remarks || '—'}</td>
                  </tr>
                ))}
                {!loadingHistory && importHistory.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No import history found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Location Modal */}
      {modalLevel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId ? 'Edit' : 'Add'} Tamil Nadu{' '}
                {modalLevel.charAt(0).toUpperCase() + modalLevel.slice(1)}
              </h3>
              <button type="button" onClick={() => setModalLevel(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveModal} className="p-6 space-y-4 text-xs">
              {(modalLevel === 'taluk' || modalLevel === 'village') && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Parent District *</label>
                  <select
                    required
                    value={formDistrictId}
                    onChange={(e) => {
                      setFormDistrictId(e.target.value);
                      setFormTalukId('');
                    }}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="">Select District...</option>
                    {allDistricts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.districtNameEn} / {d.districtNameTa}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {modalLevel === 'village' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Parent Revenue Taluk *</label>
                  <select
                    required
                    disabled={!formDistrictId}
                    value={formTalukId}
                    onChange={(e) => setFormTalukId(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
                  >
                    <option value="">Select Taluk...</option>
                    {formModalTaluks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.talukNameEn} / {t.talukNameTa}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">LGD / Revenue Code *</label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status *</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as LocationStatus)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Name (English) *</label>
                <input
                  type="text"
                  required
                  value={formNameEn}
                  onChange={(e) => setFormNameEn(e.target.value)}
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Name (தமிழ்)</label>
                <input
                  type="text"
                  value={formNameTa}
                  onChange={(e) => setFormNameTa(e.target.value)}
                  placeholder="தமிழ் பெயர்"
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              {modalLevel === 'village' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">PIN Code</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formPincode}
                    onChange={(e) => setFormPincode(e.target.value)}
                    placeholder="e.g. 642001"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalLevel(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingModal ? 'Saving...' : 'Save Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
