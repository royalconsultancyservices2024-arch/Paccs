import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  X,
  CopyPlus,
  AlertTriangle,
  Check,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { AreaUnit, LandRecord, Member } from '../types/paccs';
import { batchWriteRecords, removeRecord, saveRecord } from '../services/paccsService';
import {
  buildLandCompositeKey,
  computeMemberLandSummary,
  convertArea,
  formatDateDisplay,
  formatNumber,
  formatSurveySubdivision,
  generateSafeId,
  resolveApplicationLandItems,
  toAcres,
} from '../utils/paccsUtils';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TamilNaduAddressFields } from '../components/TamilNaduAddressFields';
import { MultilingualInput } from '../components/MultilingualInput';
import { useLanguage } from '../context/LanguageContext';
import { matchesMultilingualSearch } from '../utils/tanglishTransliterator';
import {
  formatCropOption,
  formatOwnershipLabel,
  formatSeasonOption,
  formatUnitLabel,
} from '../i18n/translations';

interface SurveyDraftRow {
  localKey: string;
  id?: string; // present when editing an existing saved LandRecord
  isNew: boolean;
  surveyNumber: string;
  subdivisionNumber: string;
  pattaNumber: string;
  stateName: string;
  districtId: string;
  talukId: string;
  villageId: string;
  districtNameTa: string;
  talukNameTa: string;
  villageNameTa: string;
  village: string;
  taluk: string;
  district: string;
  ownershipType: NonNullable<LandRecord['ownershipType']>;
  landOwnerName: string;
  landOwnerNameTa: string;
  totalLandExtent: string;
  extentUnit: AreaUnit;
  cultivableArea: string;
  irrigationType: string;
  soilType: string;
  landClassification: string;
  referenceNumber: string;
  remarks: string;
  status: 'Active' | 'Inactive';
}

function createDraftRow(member?: Member | null, seedFrom?: Partial<SurveyDraftRow | LandRecord>): SurveyDraftRow {
  return {
    localKey: generateSafeId('row'),
    isNew: true,
    surveyNumber: seedFrom?.surveyNumber ? String(seedFrom.surveyNumber) : '',
    subdivisionNumber: '',
    pattaNumber: seedFrom?.pattaNumber ? String(seedFrom.pattaNumber) : '',
    stateName: seedFrom?.stateName || member?.stateName || 'Tamil Nadu',
    districtId: seedFrom?.districtId || member?.districtId || '',
    talukId: seedFrom?.talukId || member?.talukId || '',
    villageId: seedFrom?.villageId || member?.villageId || '',
    districtNameTa: seedFrom?.districtNameTa || member?.districtNameTa || '',
    talukNameTa: seedFrom?.talukNameTa || member?.talukNameTa || '',
    villageNameTa: seedFrom?.villageNameTa || member?.villageNameTa || '',
    village: seedFrom?.village || member?.village || '',
    taluk: seedFrom?.taluk || member?.taluk || '',
    district: seedFrom?.district || member?.district || '',
    ownershipType: (seedFrom?.ownershipType as SurveyDraftRow['ownershipType']) || 'Self Owned',
    landOwnerName: seedFrom?.landOwnerName || member?.memberName || '',
    landOwnerNameTa: seedFrom?.landOwnerNameTa || member?.memberNameTa || '',
    totalLandExtent: '',
    extentUnit: (seedFrom?.extentUnit as AreaUnit) || 'Acre',
    cultivableArea: '',
    irrigationType: seedFrom?.irrigationType || 'Canal',
    soilType: seedFrom?.soilType || '',
    landClassification: seedFrom?.landClassification || 'Wet Land (Nanjai)',
    referenceNumber: '',
    remarks: '',
    status: 'Active',
  };
}

function toDraftFromRecord(l: LandRecord): SurveyDraftRow {
  return {
    localKey: l.id,
    id: l.id,
    isNew: false,
    surveyNumber: l.surveyNumber || '',
    subdivisionNumber: l.subdivisionNumber || '',
    pattaNumber: l.pattaNumber || '',
    stateName: l.stateName || 'Tamil Nadu',
    districtId: l.districtId || '',
    talukId: l.talukId || '',
    villageId: l.villageId || '',
    districtNameTa: l.districtNameTa || '',
    talukNameTa: l.talukNameTa || '',
    villageNameTa: l.villageNameTa || '',
    village: l.village || '',
    taluk: l.taluk || '',
    district: l.district || '',
    ownershipType: l.ownershipType || 'Self Owned',
    landOwnerName: l.landOwnerName || l.memberName || '',
    landOwnerNameTa: l.landOwnerNameTa || l.memberNameTa || '',
    totalLandExtent: String(l.totalLandExtent ?? ''),
    extentUnit: l.extentUnit || 'Acre',
    cultivableArea: String(l.cultivableArea ?? ''),
    irrigationType: l.irrigationType || '',
    soilType: l.soilType || '',
    landClassification: l.landClassification || '',
    referenceNumber: l.referenceNumber || '',
    remarks: l.remarks || '',
    status: l.status || 'Active',
  };
}

export function LandRecordsPage() {
  const {
    members,
    landRecords,
    cultivationRecords,
    loanApplications,
    loanApplicationLandDetails,
  } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  const [searchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [memberFilter, setMemberFilter] = useState(searchParams.get('memberId') || 'All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Multi-Survey Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [modalMemberId, setModalMemberId] = useState('');
  const [editingExistingIds, setEditingExistingIds] = useState<string[]>([]);
  const [draftRows, setDraftRows] = useState<SurveyDraftRow[]>([]);
  const [saving, setSaving] = useState(false);

  // View Details Modal & Delete Dialog
  const [viewingLand, setViewingLand] = useState<LandRecord | null>(null);
  const [viewingDraft, setViewingDraft] = useState<SurveyDraftRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LandRecord | null>(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearchTerm(q);
    const mid = searchParams.get('memberId');
    if (mid) {
      setMemberFilter(mid);
      if (searchParams.get('manage') === '1') {
        const m = members.find((x) => x.id === mid) || null;
        setModalMemberId(mid);
        setEditingExistingIds([]);
        setDraftRows([createDraftRow(m)]);
        setFormOpen(true);
      }
    }
  }, [searchParams, members]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim();
    return landRecords.filter((l) => {
      if (memberFilter !== 'All' && l.memberId !== memberFilter) return false;
      if (statusFilter !== 'All' && l.status !== statusFilter) return false;
      if (!q) return true;
      const sfCombined = formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber);
      return matchesMultilingualSearch(
        q,
        l.memberName,
        l.memberNameTa,
        l.memberNumber,
        l.surveyNumber,
        l.subdivisionNumber,
        sfCombined,
        l.pattaNumber,
        l.village,
        l.villageNameTa,
        l.taluk,
        l.talukNameTa,
        l.district,
        l.districtNameTa,
        l.landOwnerName,
        l.landOwnerNameTa
      );
    });
  }, [landRecords, searchTerm, memberFilter, statusFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  // Active Totals Summary for Page Toolbar
  const pageSummary = useMemo(() => {
    const baseList =
      memberFilter === 'All'
        ? filtered
        : landRecords.filter((l) => l.memberId === memberFilter);
    return computeMemberLandSummary(baseList);
  }, [filtered, landRecords, memberFilter]);

  const modalMember = useMemo(
    () => members.find((m) => m.id === modalMemberId) || null,
    [members, modalMemberId]
  );

  const modalExistingLands = useMemo(() => {
    if (!modalMemberId) return [];
    return landRecords.filter((l) => l.memberId === modalMemberId);
  }, [landRecords, modalMemberId]);

  // Combined Active Totals inside the Multi-Survey Modal (existing unedited active + all active draft rows)
  const modalTotals = useMemo(() => {
    const editingSet = new Set(editingExistingIds);
    const untouchedExisting = modalExistingLands.filter((l) => !editingSet.has(l.id));
    const draftAsCalculable = draftRows.map((d) => ({
      surveyNumber: d.surveyNumber,
      totalLandExtent: Number(d.totalLandExtent || 0),
      extentUnit: d.extentUnit,
      cultivableArea: Number(d.cultivableArea || 0),
      status: d.status,
    }));
    return computeMemberLandSummary([...untouchedExisting, ...draftAsCalculable]);
  }, [modalExistingLands, editingExistingIds, draftRows]);

  // Real-time duplicate composite-key check inside the modal
  const duplicateRowKeys = useMemo(() => {
    const dupes = new Set<string>();
    if (!modalMemberId) return dupes;

    const editingSet = new Set(editingExistingIds);
    const keyCounts = new Map<string, number>();

    // Count existing untouched ACTIVE records for this member
    modalExistingLands.forEach((l) => {
      if (editingSet.has(l.id)) return;
      if (l.status !== 'Active') return;
      if (!l.surveyNumber.trim() || !l.village.trim()) return;
      const key = buildLandCompositeKey({
        memberId: modalMemberId,
        surveyNumber: l.surveyNumber,
        subdivisionNumber: l.subdivisionNumber,
        village: l.village,
        taluk: l.taluk,
        district: l.district,
      });
      keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
    });

    // Check active draft rows against existing & each other
    const draftKeys = new Map<string, string[]>();
    draftRows.forEach((d) => {
      if (d.status !== 'Active') return;
      if (!d.surveyNumber.trim() || !d.village.trim()) return;
      const key = buildLandCompositeKey({
        memberId: modalMemberId,
        surveyNumber: d.surveyNumber,
        subdivisionNumber: d.subdivisionNumber,
        village: d.village,
        taluk: d.taluk,
        district: d.district,
      });
      if ((keyCounts.get(key) || 0) > 0) {
        dupes.add(d.localKey);
      }
      const list = draftKeys.get(key) || [];
      list.push(d.localKey);
      draftKeys.set(key, list);
    });

    draftKeys.forEach((keys) => {
      if (keys.length > 1) {
        keys.forEach((k) => dupes.add(k));
      }
    });

    return dupes;
  }, [modalMemberId, modalExistingLands, editingExistingIds, draftRows]);

  const openMultiAdd = (preselectedMemberId?: string, seedRecord?: LandRecord) => {
    const targetMemberId = preselectedMemberId || (memberFilter !== 'All' ? memberFilter : '');
    const m = members.find((x) => x.id === targetMemberId) || null;
    setModalMemberId(targetMemberId);
    setEditingExistingIds([]);
    setDraftRows([createDraftRow(m, seedRecord)]);
    setFormOpen(true);
  };

  const openEditRecord = (l: LandRecord) => {
    setModalMemberId(l.memberId);
    setEditingExistingIds([l.id]);
    setDraftRows([toDraftFromRecord(l)]);
    setFormOpen(true);
  };

  const handleModalMemberChange = (nextMemberId: string) => {
    const m = members.find((x) => x.id === nextMemberId) || null;
    setModalMemberId(nextMemberId);
    setEditingExistingIds([]);
    setDraftRows([createDraftRow(m)]);
  };

  const addSurveyRow = (seedFrom?: Partial<SurveyDraftRow | LandRecord>) => {
    const lastDraft = draftRows[draftRows.length - 1];
    const seed = seedFrom || lastDraft;
    setDraftRows((prev) => [...prev, createDraftRow(modalMember, seed)]);
  };

  const startEditingExistingInModal = (l: LandRecord) => {
    if (editingExistingIds.includes(l.id)) return;
    setEditingExistingIds((prev) => [...prev, l.id]);
    setDraftRows((prev) => [toDraftFromRecord(l), ...prev]);
  };

  const updateDraftRow = (localKey: string, patch: Partial<SurveyDraftRow>) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.localKey === localKey ? { ...row, ...patch } : row))
    );
  };

  const removeDraftRow = (row: SurveyDraftRow) => {
    if (!row.isNew && row.id) {
      setEditingExistingIds((prev) => prev.filter((id) => id !== row.id));
    }
    setDraftRows((prev) => prev.filter((r) => r.localKey !== row.localKey));
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!modalMember) {
      notify('Please select a valid Member.', 'error');
      return;
    }
    if (draftRows.length === 0) {
      notify('Please add at least one Survey Number entry to save.', 'error');
      return;
    }

    // Row-by-row validation
    for (let idx = 0; idx < draftRows.length; idx += 1) {
      const r = draftRows[idx];
      const label = `Row #${idx + 1}`;
      if (!r.surveyNumber.trim() || !r.pattaNumber.trim() || !r.district.trim() || !r.taluk.trim() || !r.village.trim()) {
        notify(`${label}: Survey Number, Patta Number, District, Taluk, and Village are required.`, 'error');
        return;
      }
      const total = Number(r.totalLandExtent);
      const cultivable = Number(r.cultivableArea === '' ? 0 : r.cultivableArea);
      if (!Number.isFinite(total) || total <= 0) {
        notify(`${label}: Total Land Extent must be greater than zero.`, 'error');
        return;
      }
      if (!Number.isFinite(cultivable) || cultivable < 0 || cultivable > total) {
        notify(`${label}: Cultivable Area must be between 0 and Total Land Extent (${total}).`, 'error');
        return;
      }
    }

    if (duplicateRowKeys.size > 0) {
      notify(
        'Duplicate active Survey + Subdivision + Location found for this member. Use distinct Subdivision Numbers or locations.',
        'error'
      );
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newItems: { collectionName: string; id: string; data: Record<string, unknown> }[] = [];
      const editedRows: { id: string; existing: LandRecord; data: Record<string, unknown> }[] = [];

      for (const r of draftRows) {
        const total = Number(r.totalLandExtent);
        const cultivable = Number(r.cultivableArea === '' ? 0 : r.cultivableArea);
        const unit = r.extentUnit;
        const existingRecord = r.id ? landRecords.find((x) => x.id === r.id) : undefined;

        const memberDisplayName = modalMember.memberName || modalMember.memberNameTa || '';
        const payload: Record<string, unknown> = {
          memberId: modalMember.id,
          memberNumber: modalMember.memberNumber,
          memberName: memberDisplayName,
          memberNameTa: modalMember.memberNameTa || '',
          surveyNumber: r.surveyNumber.trim(),
          subdivisionNumber: r.subdivisionNumber.trim(),
          pattaNumber: r.pattaNumber.trim(),
          stateName: r.stateName || 'Tamil Nadu',
          districtId: r.districtId || '',
          talukId: r.talukId || '',
          villageId: r.villageId || '',
          districtNameTa: r.districtNameTa || '',
          talukNameTa: r.talukNameTa || '',
          villageNameTa: r.villageNameTa || '',
          village: r.village.trim(),
          taluk: r.taluk.trim(),
          district: r.district.trim(),
          ownershipType: r.ownershipType || 'Self Owned',
          landOwnerName: (r.landOwnerName || modalMember.memberName || '').trim(),
          landOwnerNameTa: (r.landOwnerNameTa || modalMember.memberNameTa || '').trim(),
          totalLandExtent: total,
          extentUnit: unit,
          totalExtentAcres: toAcres(total, unit),
          cultivableArea: cultivable,
          cultivableAreaAcres: toAcres(cultivable, unit),
          irrigationType: r.irrigationType.trim(),
          soilType: r.soilType.trim(),
          landClassification: r.landClassification.trim(),
          referenceNumber: r.referenceNumber.trim(),
          remarks: r.remarks.trim(),
          status: r.status || 'Active',
          isDemoData: existingRecord?.isDemoData ?? false,
          createdAt: existingRecord ? existingRecord.createdAt : now,
          updatedAt: now,
          createdBy: existingRecord?.createdBy || profile.uid,
          updatedBy: profile.uid,
        };

        if (r.isNew || !existingRecord) {
          newItems.push({
            collectionName: 'landRecords',
            id: generateSafeId('land'),
            data: payload,
          });
        } else {
          editedRows.push({
            id: existingRecord.id,
            existing: existingRecord,
            data: payload,
          });
        }
      }

      if (newItems.length === 1 && editedRows.length === 0) {
        const item = newItems[0];
        await saveRecord('landRecords', item.id, item.data, true, {
          recordLabel: `SF ${formatSurveySubdivision(String(item.data.surveyNumber), String(item.data.subdivisionNumber || ''))} (${modalMember.memberName})`,
          details: `Patta ${item.data.pattaNumber}, Extent ${item.data.totalLandExtent} ${item.data.extentUnit}`,
        });
      } else if (newItems.length > 0) {
        await batchWriteRecords(newItems, {
          action: 'BATCH_CREATE_LAND_SURVEYS',
          recordLabel: `${modalMember.memberNumber} - ${modalMember.memberName} (${newItems.length} Survey Records)`,
          details: `Saved ${newItems.length} survey records for ${modalMember.memberName}: ${newItems
            .slice(0, 8)
            .map((x) => formatSurveySubdivision(String(x.data.surveyNumber), String(x.data.subdivisionNumber || '')))
            .join(', ')}${newItems.length > 8 ? ` (+${newItems.length - 8} more)` : ''}`,
        });
      }

      for (const ed of editedRows) {
        await saveRecord('landRecords', ed.id, ed.data, false, {
          recordLabel: `SF ${formatSurveySubdivision(String(ed.data.surveyNumber), String(ed.data.subdivisionNumber || ''))} (${modalMember.memberName})`,
          details: `Updated Patta ${ed.data.pattaNumber}, Cultivable ${ed.data.cultivableArea} ${ed.data.extentUnit}`,
        });
      }

      const savedCount = newItems.length + editedRows.length;
      notify(`Saved ${savedCount} survey record${savedCount === 1 ? '' : 's'} for ${modalMember.memberName}.`);
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save survey records.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !profile) return;
    const hasCult = cultivationRecords.some((c) => c.landRecordId === deleteTarget.id);
    const hasLoans = loanApplications.some((a) =>
      resolveApplicationLandItems(a, loanApplicationLandDetails).some(
        (li) => li.landRecordId === deleteTarget.id
      )
    );
    const linked = hasCult || hasLoans;
    try {
      if (linked || !isAdmin) {
        await saveRecord(
          'landRecords',
          deleteTarget.id,
          { status: 'Inactive', updatedAt: new Date().toISOString(), updatedBy: profile.uid },
          false,
          {
            action: 'DEACTIVATE_LAND_RECORD',
            recordLabel: `SF ${formatSurveySubdivision(deleteTarget.surveyNumber, deleteTarget.subdivisionNumber)} (${deleteTarget.memberNumber})`,
          }
        );
        notify('Survey record marked Inactive (linked cultivation/loan history preserved).');
      } else {
        await removeRecord('landRecords', deleteTarget.id, {
          action: 'DELETE_LAND_RECORD',
          recordLabel: `SF ${formatSurveySubdivision(deleteTarget.surveyNumber, deleteTarget.subdivisionNumber)} (${deleteTarget.memberNumber})`,
        });
        notify('Survey record deleted.');
      }
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update survey record.', 'error');
    }
  };

  const viewingLandLinkedCults = useMemo(() => {
    if (!viewingLand) return [];
    return cultivationRecords.filter((c) => c.landRecordId === viewingLand.id);
  }, [viewingLand, cultivationRecords]);

  const viewingLandLinkedLoans = useMemo(() => {
    if (!viewingLand) return [];
    return loanApplications.filter((a) =>
      resolveApplicationLandItems(a, loanApplicationLandDetails).some(
        (li) => li.landRecordId === viewingLand.id
      )
    );
  }, [viewingLand, loanApplications, loanApplicationLandDetails]);

  return (
    <div className="space-y-5">
      {/* Toolbar + Active Land Extent Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder={t('land.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={memberFilter}
              onChange={(e) => {
                setMemberFilter(e.target.value);
                setPage(1);
              }}
              className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white max-w-xs"
            >
              <option value="All">{t('land.allMembers')}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.memberNumber} — {formatName(m.memberName, m.memberNameTa)}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | 'Active' | 'Inactive');
                setPage(1);
              }}
              className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
            >
              <option value="All">{t('members.allStatuses')}</option>
              <option value="Active">{t('land.activeOnly')}</option>
              <option value="Inactive">{t('land.inactiveOnly')}</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => openMultiAdd()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t('btn.addSurveyNumber')}
          </button>
        </div>

        {/* Active Totals Strip (excludes Inactive/Deleted records) */}
        <div className="flex flex-wrap gap-x-6 gap-y-2 pt-3 border-t border-slate-100 text-xs text-slate-600 tabular-nums">
          <span>
            {t('land.totalParcels')}:{' '}
            <strong className="text-slate-900 font-mono">{pageSummary.totalSurveyRecords}</strong>
          </span>
          <span>
            {t('land.distinctSurveys')}:{' '}
            <strong className="text-slate-900 font-mono">{pageSummary.totalDistinctSurveyNumbers}</strong>
          </span>
          <span>
            {t('land.totalExtent')}:{' '}
            <strong className="text-slate-900 font-mono">{formatNumber(pageSummary.totalExtentAcres)} {formatUnitLabel('Acre', language, false)}</strong>{' '}
            <span className="text-slate-400">
              ({formatNumber(pageSummary.totalExtentHectares)} Ha · {formatNumber(pageSummary.totalExtentCents, 0)} Cents)
            </span>
          </span>
          <span>
            {t('land.totalCultivable')}:{' '}
            <strong className="text-emerald-900 font-mono">{formatNumber(pageSummary.totalCultivableAcres)} {formatUnitLabel('Acre', language, false)}</strong>{' '}
            <span className="text-slate-400">
              ({formatNumber(pageSummary.totalCultivableHectares)} Ha · {formatNumber(pageSummary.totalCultivableCents, 0)} Cents)
            </span>
          </span>
        </div>
      </div>

      {/* Main Land Records Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('nav.members')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.surveyNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.subdivNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.pattaNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.village')} / {t('common.taluk')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.ownershipType')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('land.extent')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('land.cultivableArea')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('land.cultivableArea')} (Ac)</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((l) => (
                <tr key={l.id} className={`hover:bg-slate-50 ${l.status === 'Inactive' ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3">
                    <span className="font-mono text-emerald-900 block">{l.memberNumber}</span>
                    <span className="font-medium text-slate-900">{formatName(l.memberName, l.memberNameTa)}</span>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{l.surveyNumber}</td>
                  <td className="px-4 py-3 font-mono text-slate-700">{l.subdivisionNumber || '—'}</td>
                  <td className="px-4 py-3 font-mono">{l.pattaNumber}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <span>{formatName(l.village, l.villageNameTa)}</span>
                    {(l.taluk || l.talukNameTa) && (
                      <span className="block text-[11px] text-slate-400">{formatName(l.taluk, l.talukNameTa)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatOwnershipLabel(l.ownershipType || 'Self Owned', language, bilingualEnabled)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {l.totalLandExtent} {formatUnitLabel(l.extentUnit, language, false)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-emerald-900">
                    {l.cultivableArea} {formatUnitLabel(l.extentUnit, language, false)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                    {formatNumber(l.cultivableAreaAcres ?? toAcres(l.cultivableArea, l.extentUnit))} Ac
                  </td>
                  <td className="px-4 py-3">
                    <StatusText status={l.status} />
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openMultiAdd(l.memberId, l)}
                        className="p-1.5 text-emerald-800 hover:text-emerald-950 rounded hover:bg-emerald-50"
                        title={t('land.addNewSurveyBtn')}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewingLand(l)}
                        className="p-1.5 text-slate-600 hover:text-emerald-900 rounded hover:bg-slate-100"
                        title={t('btn.view')}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditRecord(l)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title={t('btn.edit')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(l)}
                        className="p-1.5 text-slate-600 hover:text-red-700 rounded hover:bg-red-50"
                        title={t('btn.delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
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

      {/* Multi-Survey Entry & Batch Management Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-6xl w-full shadow-xl my-4 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {t('land.modalTitle')}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('land.modalSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBatch} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-xs">
                {/* Member Selection Header */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('land.selectMember')} *
                    </label>
                    <select
                      required
                      disabled={editingExistingIds.length > 0 && draftRows.every((r) => !r.isNew)}
                      value={modalMemberId}
                      onChange={(e) => handleModalMemberChange(e.target.value)}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
                    >
                      <option value="">{t('land.chooseMember')}</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.memberNumber} — {formatName(m.memberName, m.memberNameTa)} ({formatName(m.village, m.villageNameTa)}, {formatName(m.taluk, m.talukNameTa)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      disabled={!modalMemberId}
                      onClick={() => addSurveyRow()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" />
                      {t('btn.addSurveyNumber')}
                    </button>
                  </div>
                </div>

                {/* Existing Saved Survey Records for Selected Member */}
                {modalMember && modalExistingLands.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-semibold text-slate-800">
                        {t('land.savedRecordsFor', { name: formatName(modalMember.memberName, modalMember.memberNameTa) })} ({modalExistingLands.length})
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-48 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200 sticky top-0">
                          <tr>
                            <th className="px-3 py-2">{t('land.surveyNo')} / {t('land.subdivNo')}</th>
                            <th className="px-3 py-2">{t('land.pattaNo')}</th>
                            <th className="px-3 py-2">{t('common.village')}</th>
                            <th className="px-3 py-2 text-right">{t('land.extent')}</th>
                            <th className="px-3 py-2 text-right">{t('land.cultivableArea')}</th>
                            <th className="px-3 py-2">{t('common.status')}</th>
                            <th className="px-3 py-2 text-right">{t('common.actions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {modalExistingLands.map((l) => {
                            const isInEditor = editingExistingIds.includes(l.id);
                            return (
                              <tr key={l.id} className={l.status === 'Inactive' ? 'opacity-55 bg-slate-50' : ''}>
                                <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                  {formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber)}
                                </td>
                                <td className="px-3 py-2 font-mono">{l.pattaNumber}</td>
                                <td className="px-3 py-2 text-slate-600">{formatName(l.village, l.villageNameTa)}</td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums">
                                  {l.totalLandExtent} {formatUnitLabel(l.extentUnit, language, false)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-900 font-medium">
                                  {l.cultivableArea} {formatUnitLabel(l.extentUnit, language, false)}
                                </td>
                                <td className="px-3 py-2">
                                  <StatusText status={l.status} />
                                </td>
                                <td className="px-3 py-2 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => addSurveyRow(l)}
                                      className="p-1 text-emerald-800 hover:bg-emerald-50 rounded"
                                      title={t('land.addNewSurveyBtn')}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setViewingLand(l)}
                                      className="p-1 text-slate-600 hover:bg-slate-100 rounded"
                                      title={t('btn.view')}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isInEditor}
                                      onClick={() => startEditingExistingInModal(l)}
                                      className="p-1 text-slate-600 hover:bg-slate-100 rounded disabled:opacity-35"
                                      title={t('btn.edit')}
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(l)}
                                      className="p-1 text-red-600 hover:bg-red-50 rounded"
                                      title={t('btn.delete')}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Pending / Editable Survey Number Rows */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-slate-900 text-sm">
                      {t('land.entriesToSave')} ({draftRows.length})
                    </h4>
                    <button
                      type="button"
                      disabled={!modalMemberId}
                      onClick={() => addSurveyRow()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t('btn.addSurveyNumber')}
                    </button>
                  </div>

                  {draftRows.length === 0 ? (
                    <div className="p-6 text-center border border-dashed border-slate-300 rounded-xl text-slate-500">
                      {t('common.noRecords')}
                    </div>
                  ) : (
                    draftRows.map((row, index) => {
                      const isDupe = duplicateRowKeys.has(row.localKey);
                      const extentNum = Number(row.totalLandExtent || 0);
                      const cultNum = Number(row.cultivableArea === '' ? 0 : row.cultivableArea);
                      const areaInvalid =
                        extentNum > 0 && (cultNum < 0 || cultNum > extentNum);
                      const rowAcres = toAcres(extentNum, row.extentUnit);
                      const rowCultAcres = toAcres(cultNum, row.extentUnit);

                      return (
                        <div
                          key={row.localKey}
                          className={`border rounded-xl p-4 space-y-3 ${
                            isDupe || areaInvalid
                              ? 'border-red-300 bg-red-50/40'
                              : row.isNew
                                ? 'border-slate-200 bg-white'
                                : 'border-emerald-300 bg-emerald-50/20'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-800">
                                {t('land.surveyEntryN', { n: index + 1 })}
                              </span>
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                                  row.isNew
                                    ? 'bg-slate-100 text-slate-700'
                                    : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {row.isNew ? t('land.newSurvey') : t('land.editingSaved')}
                              </span>
                              {isDupe && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {t('land.duplicateWarning')}
                                </span>
                              )}
                              {areaInvalid && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  {t('land.areaInvalidWarning')}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => addSurveyRow(row)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-50 rounded"
                              >
                                <CopyPlus className="w-3.5 h-3.5" />
                                {t('land.addNewSurveyBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setViewingDraft(row)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                {t('btn.view')}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeDraftRow(row)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {t('btn.remove')}
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.surveyNo')} *
                              </label>
                              <input
                                type="text"
                                required
                                value={row.surveyNumber}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, { surveyNumber: e.target.value })
                                }
                                placeholder="e.g. 125"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.subdivNo')}
                              </label>
                              <input
                                type="text"
                                value={row.subdivisionNumber}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    subdivisionNumber: e.target.value,
                                  })
                                }
                                placeholder="e.g. 1A, 1B"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.pattaNo')} *
                              </label>
                              <input
                                type="text"
                                required
                                value={row.pattaNumber}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, { pattaNumber: e.target.value })
                                }
                                placeholder="e.g. 500"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.extent')} *
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={row.totalLandExtent}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    totalLandExtent: e.target.value,
                                    cultivableArea:
                                      row.cultivableArea === '' ||
                                      row.cultivableArea === row.totalLandExtent
                                        ? e.target.value
                                        : row.cultivableArea,
                                  })
                                }
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.extentUnit')} *
                              </label>
                              <select
                                value={row.extentUnit}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    extentUnit: e.target.value as AreaUnit,
                                  })
                                }
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              >
                                <option value="Acre">{formatUnitLabel('Acre', language, bilingualEnabled)}</option>
                                <option value="Hectare">{formatUnitLabel('Hectare', language, bilingualEnabled)}</option>
                                <option value="Cent">{formatUnitLabel('Cent', language, bilingualEnabled)}</option>
                              </select>
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.cultivableArea')} *
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={row.cultivableArea}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    cultivableArea: e.target.value,
                                  })
                                }
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('land.ownershipType')}
                              </label>
                              <select
                                value={row.ownershipType}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    ownershipType: e.target.value as SurveyDraftRow['ownershipType'],
                                  })
                                }
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              >
                                <option value="Self Owned">{formatOwnershipLabel('Self Owned', language, bilingualEnabled)}</option>
                                <option value="Joint Patta">{formatOwnershipLabel('Joint Patta', language, bilingualEnabled)}</option>
                                <option value="Leased / Tenant">{formatOwnershipLabel('Leased / Tenant', language, bilingualEnabled)}</option>
                                <option value="Ancestral">{formatOwnershipLabel('Ancestral', language, bilingualEnabled)}</option>
                              </select>
                            </div>

                            <div className="sm:col-span-2">
                              <MultilingualInput
                                label={t('land.ownerNameEn')}
                                defaultTypingMode="en"
                                value={row.landOwnerName}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { landOwnerName: val })
                                }
                                placeholder="Patta holder name (English)"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <MultilingualInput
                                label={t('land.ownerNameTa')}
                                defaultTypingMode="tanglish"
                                value={row.landOwnerNameTa}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { landOwnerNameTa: val })
                                }
                                placeholder="பட்டாதாரர் பெயர் (தமிழ்)"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <MultilingualInput
                                label={t('land.irrigationType')}
                                value={row.irrigationType}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { irrigationType: val })
                                }
                                placeholder="Canal / Borewell"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <MultilingualInput
                                label={t('land.soilType')}
                                value={row.soilType}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { soilType: val })
                                }
                                placeholder="Red / Clay Loam"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <MultilingualInput
                                label={t('land.classification')}
                                value={row.landClassification}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { landClassification: val })
                                }
                                placeholder="Wet Land (Nanjai)"
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700 mb-1">
                                {t('common.status')}
                              </label>
                              <select
                                value={row.status}
                                onChange={(e) =>
                                  updateDraftRow(row.localKey, {
                                    status: e.target.value as 'Active' | 'Inactive',
                                  })
                                }
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              >
                                <option value="Active">{t('common.active')}</option>
                                <option value="Inactive">{t('common.inactive')}</option>
                              </select>
                            </div>
                          </div>

                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                            <TamilNaduAddressFields
                              compact={true}
                              showPostalFields={false}
                              required={true}
                              title={t('land.parcelLocation')}
                              value={{
                                stateName: row.stateName || 'Tamil Nadu',
                                districtId: row.districtId,
                                district: row.district,
                                districtNameTa: row.districtNameTa,
                                talukId: row.talukId,
                                taluk: row.taluk,
                                talukNameTa: row.talukNameTa,
                                villageId: row.villageId,
                                village: row.village,
                                villageNameTa: row.villageNameTa,
                              }}
                              onChange={(loc) =>
                                updateDraftRow(row.localKey, {
                                  stateName: loc.stateName || 'Tamil Nadu',
                                  districtId: loc.districtId || '',
                                  district: loc.district,
                                  districtNameTa: loc.districtNameTa || '',
                                  talukId: loc.talukId || '',
                                  taluk: loc.taluk,
                                  talukNameTa: loc.talukNameTa || '',
                                  villageId: loc.villageId || '',
                                  village: loc.village,
                                  villageNameTa: loc.villageNameTa || '',
                                })
                              }
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                            <div className="sm:col-span-2">
                              <MultilingualInput
                                label={t('common.remarks')}
                                value={row.remarks}
                                onValueChange={(val) =>
                                  updateDraftRow(row.localKey, { remarks: val })
                                }
                                placeholder="Patta / Adangal notes or remarks..."
                                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                              />
                            </div>
                            <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 tabular-nums">
                              {t('land.extent')} = <strong className="font-mono text-slate-900">{formatNumber(rowAcres)} Ac</strong> ({formatNumber(convertArea(rowAcres, 'Acre', 'Hectare'))} Ha · {formatNumber(convertArea(rowAcres, 'Acre', 'Cent'), 0)} Cents)
                              <br />
                              {t('land.cultivableArea')} = <strong className="font-mono text-emerald-900">{formatNumber(rowCultAcres)} Ac</strong>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Bottom Automatic Totals & Actions Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">{t('land.totalExtent')}</span>
                    <strong className="font-mono text-slate-900 text-sm">
                      {formatNumber(modalTotals.totalExtentAcres)} Ac
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      {formatNumber(modalTotals.totalExtentHectares)} Ha · {formatNumber(modalTotals.totalExtentCents, 0)} Cents
                    </span>
                  </div>
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">{t('land.totalCultivable')}</span>
                    <strong className="font-mono text-emerald-900 text-sm">
                      {formatNumber(modalTotals.totalCultivableAcres)} Ac
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      {formatNumber(modalTotals.totalCultivableHectares)} Ha · {formatNumber(modalTotals.totalCultivableCents, 0)} Cents
                    </span>
                  </div>
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">{t('land.totalParcels')}</span>
                    <strong className="font-mono text-slate-900 text-sm">
                      {modalTotals.totalSurveyRecords}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <span className="text-slate-500 block">{t('land.distinctSurveys')}</span>
                    <strong className="font-mono text-slate-900 text-sm">
                      {modalTotals.totalDistinctSurveyNumbers}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={!modalMemberId}
                    onClick={() => addSurveyRow()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t('btn.addSurveyNumber')}
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setFormOpen(false)}
                      className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      {t('btn.cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={saving || draftRows.length === 0 || duplicateRowKeys.size > 0}
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      {saving
                        ? t('btn.saving')
                        : t('land.saveCount', { count: draftRows.length })}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Survey Details Modal (for Saved LandRecord or Unsaved Draft Preview) */}
      {(viewingLand || viewingDraft) && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {t('land.detailsTitle', {
                    sf: viewingLand
                      ? formatSurveySubdivision(viewingLand.surveyNumber, viewingLand.subdivisionNumber)
                      : formatSurveySubdivision(viewingDraft?.surveyNumber, viewingDraft?.subdivisionNumber),
                  })}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingLand
                    ? `${viewingLand.memberNumber} — ${formatName(viewingLand.memberName, viewingLand.memberNameTa)}`
                    : `${modalMember?.memberNumber || ''} — ${formatName(modalMember?.memberName, modalMember?.memberNameTa)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewingLand(null);
                  setViewingDraft(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto">
              {(() => {
                const src = viewingLand
                  ? {
                      surveyNumber: viewingLand.surveyNumber,
                      subdivisionNumber: viewingLand.subdivisionNumber || '—',
                      pattaNumber: viewingLand.pattaNumber,
                      village: formatName(viewingLand.village, viewingLand.villageNameTa),
                      taluk: formatName(viewingLand.taluk, viewingLand.talukNameTa),
                      district: formatName(viewingLand.district, viewingLand.districtNameTa),
                      ownershipType: viewingLand.ownershipType || 'Self Owned',
                      landOwnerName: formatName(
                        viewingLand.landOwnerName || viewingLand.memberName,
                        viewingLand.landOwnerNameTa || viewingLand.memberNameTa
                      ),
                      totalLandExtent: viewingLand.totalLandExtent,
                      extentUnit: viewingLand.extentUnit,
                      cultivableArea: viewingLand.cultivableArea,
                      irrigationType: viewingLand.irrigationType || '—',
                      soilType: viewingLand.soilType || '—',
                      landClassification: viewingLand.landClassification || '—',
                      remarks: viewingLand.remarks || '—',
                      status: viewingLand.status,
                    }
                  : {
                      surveyNumber: viewingDraft?.surveyNumber || '—',
                      subdivisionNumber: viewingDraft?.subdivisionNumber || '—',
                      pattaNumber: viewingDraft?.pattaNumber || '—',
                      village: formatName(viewingDraft?.village, viewingDraft?.villageNameTa),
                      taluk: formatName(viewingDraft?.taluk, viewingDraft?.talukNameTa),
                      district: formatName(viewingDraft?.district, viewingDraft?.districtNameTa),
                      ownershipType: viewingDraft?.ownershipType || 'Self Owned',
                      landOwnerName: formatName(viewingDraft?.landOwnerName, viewingDraft?.landOwnerNameTa),
                      totalLandExtent: Number(viewingDraft?.totalLandExtent || 0),
                      extentUnit: (viewingDraft?.extentUnit || 'Acre') as AreaUnit,
                      cultivableArea: Number(viewingDraft?.cultivableArea || 0),
                      irrigationType: viewingDraft?.irrigationType || '—',
                      soilType: viewingDraft?.soilType || '—',
                      landClassification: viewingDraft?.landClassification || '—',
                      remarks: viewingDraft?.remarks || '—',
                      status: viewingDraft?.status || 'Active',
                    };
                const totalAc = toAcres(src.totalLandExtent, src.extentUnit);
                const cultAc = toAcres(src.cultivableArea, src.extentUnit);

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 border border-slate-200 rounded-lg bg-slate-50/50">
                    <div>
                      <span className="text-slate-500 block">{t('land.surveyNo')}</span>
                      <strong className="font-mono text-slate-900">{src.surveyNumber}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.subdivNo')}</span>
                      <strong className="font-mono text-slate-900">{src.subdivisionNumber}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.pattaNo')}</span>
                      <strong className="font-mono">{src.pattaNumber}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('common.status')}</span>
                      <StatusText status={src.status} />
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('common.village')}</span>
                      <strong>{src.village}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('common.taluk')}</span>
                      <strong>{src.taluk}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('common.district')}</span>
                      <strong>{src.district}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.ownershipType')}</span>
                      <strong>{formatOwnershipLabel(src.ownershipType, language, bilingualEnabled)}</strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 block">{t('land.extent')}</span>
                      <strong className="font-mono">
                        {src.totalLandExtent} {formatUnitLabel(src.extentUnit, language, false)}
                      </strong>
                      <span className="block text-[11px] text-slate-500 font-mono">
                        {formatNumber(totalAc)} Ac · {formatNumber(convertArea(totalAc, 'Acre', 'Hectare'))} Ha · {formatNumber(convertArea(totalAc, 'Acre', 'Cent'), 0)} Cents
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-500 block">{t('land.cultivableArea')}</span>
                      <strong className="font-mono text-emerald-900">
                        {src.cultivableArea} {formatUnitLabel(src.extentUnit, language, false)}
                      </strong>
                      <span className="block text-[11px] text-slate-500 font-mono">
                        {formatNumber(cultAc)} Ac · {formatNumber(convertArea(cultAc, 'Acre', 'Hectare'))} Ha · {formatNumber(convertArea(cultAc, 'Acre', 'Cent'), 0)} Cents
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.irrigationType')}</span>
                      <strong>{src.irrigationType}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.soilType')}</span>
                      <strong>{src.soilType}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.classification')}</span>
                      <strong>{src.landClassification}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">{t('land.ownerNameEn')}</span>
                      <strong>{src.landOwnerName}</strong>
                    </div>
                    <div className="col-span-2 sm:col-span-4">
                      <span className="text-slate-500 block">{t('common.remarks')}</span>
                      <span>{src.remarks}</span>
                    </div>
                  </div>
                );
              })()}

              {viewingLand && (
                <>
                  <div>
                    <h4 className="font-semibold text-slate-900 mb-2">
                      {t('land.linkedCult')} ({viewingLandLinkedCults.length})
                    </h4>
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5">{t('common.financialYear')}</th>
                            <th className="p-2.5">{t('common.season')}</th>
                            <th className="p-2.5">{t('common.crop')}</th>
                            <th className="p-2.5 text-right">{t('cult.cultivatedArea')}</th>
                            <th className="p-2.5">{t('common.date')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {viewingLandLinkedCults.map((c) => (
                            <tr key={c.id}>
                              <td className="p-2.5 font-mono">{c.financialYear}</td>
                              <td className="p-2.5">{formatSeasonOption(c.seasonName, language, bilingualEnabled, c.seasonNameTa)}</td>
                              <td className="p-2.5 font-medium">{formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}</td>
                              <td className="p-2.5 text-right font-mono tabular-nums">
                                {c.cultivatedArea} {formatUnitLabel(c.areaUnit, language, false)}
                              </td>
                              <td className="p-2.5">{formatDateDisplay(c.cultivationDate)}</td>
                            </tr>
                          ))}
                          {viewingLandLinkedCults.length === 0 && (
                            <tr>
                              <td colSpan={5} className="p-3 text-center text-slate-500">
                                {t('common.noRecords')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-semibold text-slate-900 mb-2">
                      {t('land.linkedLoans')} ({viewingLandLinkedLoans.length})
                    </h4>
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5">{t('loan.appNo')}</th>
                            <th className="p-2.5">{t('common.financialYear')} / {t('common.crop')}</th>
                            <th className="p-2.5">{t('common.status')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {viewingLandLinkedLoans.map((a) => (
                            <tr key={a.id}>
                              <td className="p-2.5 font-mono">{a.applicationNumber}</td>
                              <td className="p-2.5">
                                {a.financialYear} · {formatCropOption(a.cropName, language, bilingualEnabled, a.cropNameTa)}
                              </td>
                              <td className="p-2.5">
                                <StatusText status={a.status} />
                              </td>
                            </tr>
                          ))}
                          {viewingLandLinkedLoans.length === 0 && (
                            <tr>
                              <td colSpan={3} className="p-3 text-center text-slate-500">
                                {t('common.noRecords')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('land.removeTitle')}
        message={`${t('land.surveyNo')} ${formatSurveySubdivision(
          deleteTarget?.surveyNumber,
          deleteTarget?.subdivisionNumber
        )} (${t('land.pattaNo')} ${deleteTarget?.pattaNumber})?`}
        confirmLabel={t('btn.confirm')}
        variant="danger"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
