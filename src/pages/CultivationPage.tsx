import React, { useMemo, useState } from 'react';
import { Plus, Search, Edit2, AlertTriangle, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../components/Toast';
import { AreaUnit, CultivationRecord } from '../types/paccs';
import { saveRecord } from '../services/paccsService';
import {
  formatDateDisplay,
  formatNumber,
  formatSurveySubdivision,
  generateSafeId,
  getCurrentFinancialYear,
  toAcres,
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
import { TamilNaduAddressFields } from '../components/TamilNaduAddressFields';
import { MultilingualInput } from '../components/MultilingualInput';

const EMPTY_CULT: Partial<CultivationRecord> = {
  memberId: '',
  landRecordId: '',
  stateName: 'Tamil Nadu',
  districtId: '',
  talukId: '',
  villageId: '',
  districtNameTa: '',
  talukNameTa: '',
  villageNameTa: '',
  village: '',
  taluk: '',
  district: '',
  cropName: '',
  seasonName: 'Samba',
  financialYear: getCurrentFinancialYear(),
  cultivatedArea: 0,
  areaUnit: 'Acre',
  irrigationType: 'Canal',
  cultivationDate: new Date().toISOString().slice(0, 10),
  overrideApproved: false,
  overrideReason: '',
  remarks: '',
  status: 'Active',
};

export function CultivationPage() {
  const { members, landRecords, cultivationRecords, crops, seasons } = useData();
  const { profile, isAdmin } = useAuth();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  const { notify } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [seasonFilter, setSeasonFilter] = useState('All');
  const [fyFilter, setFyFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CultivationRecord | null>(null);
  const [form, setForm] = useState<Partial<CultivationRecord>>(EMPTY_CULT);
  const [surveyFilter, setSurveyFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const fyOptions = useMemo(() => {
    const s = new Set<string>(['2026-27', '2025-26']);
    cultivationRecords.forEach((c) => c.financialYear && s.add(c.financialYear));
    return ['All', ...Array.from(s).sort().reverse()];
  }, [cultivationRecords]);

  const filtered = useMemo(() => {
    return cultivationRecords.filter((c) => {
      if (seasonFilter !== 'All' && c.seasonName !== seasonFilter) return false;
      if (fyFilter !== 'All' && c.financialYear !== fyFilter) return false;
      if (!searchTerm.trim()) return true;
      const sfCombined = formatSurveySubdivision(c.surveyNumber, c.subdivisionNumber);
      const cropTa = getCropTa(c.cropName, c.cropNameTa);
      const seasonTa = getSeasonTa(c.seasonName, c.seasonNameTa);
      return matchesMultilingualSearch(
        searchTerm,
        c.memberName,
        c.memberNameTa,
        c.memberNumber,
        c.cropName,
        cropTa,
        c.seasonName,
        seasonTa,
        c.surveyNumber,
        c.subdivisionNumber,
        c.pattaNumber,
        sfCombined,
        c.village,
        c.villageNameTa
      );
    });
  }, [cultivationRecords, searchTerm, seasonFilter, fyFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const memberLands = useMemo(() => {
    return landRecords.filter((l) => l.memberId === form.memberId && l.status === 'Active');
  }, [landRecords, form.memberId]);

  const filteredMemberLands = useMemo(() => {
    if (!surveyFilter.trim()) return memberLands;
    return memberLands.filter((l) => {
      const combined = formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber);
      return matchesMultilingualSearch(
        surveyFilter,
        l.surveyNumber,
        l.subdivisionNumber,
        combined,
        l.pattaNumber,
        l.village,
        l.villageNameTa
      );
    });
  }, [memberLands, surveyFilter]);

  const selectedLand = useMemo(() => {
    return landRecords.find((l) => l.id === form.landRecordId) || null;
  }, [landRecords, form.landRecordId]);

  const areaComparison = useMemo(() => {
    if (!selectedLand) return { cultivableAcres: 0, requestedAcres: 0, exceeds: false };
    const cultivableAcres =
      selectedLand.cultivableAreaAcres ?? toAcres(selectedLand.cultivableArea, selectedLand.extentUnit);
    const requestedAcres = toAcres(
      Number(form.cultivatedArea || 0),
      (form.areaUnit || 'Acre') as AreaUnit
    );
    return {
      cultivableAcres,
      requestedAcres,
      exceeds: requestedAcres > cultivableAcres + 0.0001,
    };
  }, [selectedLand, form.cultivatedArea, form.areaUnit]);

  const openAdd = () => {
    setEditing(null);
    setSurveyFilter('');
    setForm({
      ...EMPTY_CULT,
      cropName: crops[0]?.cropName || 'Paddy',
      seasonName: seasons[0]?.seasonName || 'Samba',
    });
    setFormOpen(true);
  };

  const openEdit = (c: CultivationRecord) => {
    setEditing(c);
    setSurveyFilter('');
    const linkedLand = landRecords.find((l) => l.id === c.landRecordId);
    const linkedMember = members.find((m) => m.id === c.memberId);
    setForm({
      ...c,
      stateName: c.stateName || linkedLand?.stateName || linkedMember?.stateName || 'Tamil Nadu',
      districtId: c.districtId || linkedLand?.districtId || linkedMember?.districtId || '',
      talukId: c.talukId || linkedLand?.talukId || linkedMember?.talukId || '',
      villageId: c.villageId || linkedLand?.villageId || linkedMember?.villageId || '',
      districtNameTa: c.districtNameTa || linkedLand?.districtNameTa || linkedMember?.districtNameTa || '',
      talukNameTa: c.talukNameTa || linkedLand?.talukNameTa || linkedMember?.talukNameTa || '',
      villageNameTa: c.villageNameTa || linkedLand?.villageNameTa || linkedMember?.villageNameTa || '',
      village: c.village || linkedLand?.village || linkedMember?.village || '',
      taluk: c.taluk || linkedLand?.taluk || linkedMember?.taluk || '',
      district: c.district || linkedLand?.district || linkedMember?.district || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const member = members.find((m) => m.id === form.memberId);
    const land = landRecords.find((l) => l.id === form.landRecordId);
    if (!member || !land) {
      notify('Please select both Member and a Survey Number / Land Record.', 'error');
      return;
    }

    const areaVal = Number(form.cultivatedArea || 0);
    const unit = (form.areaUnit || 'Acre') as AreaUnit;
    if (areaVal <= 0) {
      notify('Cultivated area must be greater than zero.', 'error');
      return;
    }

    if (areaComparison.exceeds) {
      if (!isAdmin && !profile.canApproveLoans) {
        notify('Cultivated area exceeds eligible land cultivable area. Only authorized Admin/Approving Officers can override with a valid reason.', 'error');
        return;
      }
      if (!form.overrideApproved || !(form.overrideReason || '').trim()) {
        notify('Please enable Authorized Override and enter a valid override reason.', 'error');
        return;
      }
    }

    const finalVillage = (form.village || land.village || '').trim();
    const finalTaluk = (form.taluk || land.taluk || member.taluk || '').trim();
    const finalDistrict = (form.district || land.district || member.district || '').trim();
    if (!finalVillage || !finalTaluk || !finalDistrict) {
      notify('Please select District, Taluk, and Village for the cultivation parcel.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editing ? editing.id : generateSafeId('cult');
      const cropObj = crops.find((c) => c.cropName === form.cropName);
      const seasonObj = seasons.find((s) => s.seasonName === form.seasonName);
      const cropName = form.cropName || 'Paddy';
      const seasonName = form.seasonName || 'Samba';
      const payload = {
        memberId: member.id,
        memberNumber: member.memberNumber,
        memberName: member.memberName || member.memberNameTa || '',
        memberNameTa: member.memberNameTa || '',
        landRecordId: land.id,
        surveyNumber: land.surveyNumber.trim(),
        subdivisionNumber: (land.subdivisionNumber || '').trim(),
        pattaNumber: land.pattaNumber.trim(),
        stateName: form.stateName || land.stateName || 'Tamil Nadu',
        districtId: form.districtId || land.districtId || member.districtId || '',
        talukId: form.talukId || land.talukId || member.talukId || '',
        villageId: form.villageId || land.villageId || member.villageId || '',
        districtNameTa: form.districtNameTa || land.districtNameTa || member.districtNameTa || '',
        talukNameTa: form.talukNameTa || land.talukNameTa || member.talukNameTa || '',
        villageNameTa: form.villageNameTa || land.villageNameTa || member.villageNameTa || '',
        village: finalVillage,
        taluk: finalTaluk,
        district: finalDistrict,
        cropName,
        cropNameTa: getCropTa(cropName, cropObj?.cropNameTa),
        cropCategory: cropObj?.cropCategory || 'Cereals',
        seasonName,
        seasonNameTa: getSeasonTa(seasonName, seasonObj?.seasonNameTa),
        financialYear: form.financialYear || getCurrentFinancialYear(),
        cultivatedArea: areaVal,
        areaUnit: unit,
        cultivatedAreaAcres: toAcres(areaVal, unit),
        irrigationType: form.irrigationType || land.irrigationType || '',
        cultivationDate: form.cultivationDate || now.slice(0, 10),
        overrideApproved: areaComparison.exceeds ? Boolean(form.overrideApproved) : false,
        overrideReason: areaComparison.exceeds ? (form.overrideReason || '').trim() : '',
        remarks: form.remarks || '',
        status: form.status || 'Active',
        isDemoData: editing?.isDemoData ?? false,
        createdAt: editing ? editing.createdAt : now,
        updatedAt: now,
        createdBy: editing?.createdBy || profile.uid,
        updatedBy: profile.uid,
      };

      await saveRecord('cultivationRecords', id, payload, !editing, {
        recordLabel: `${payload.memberName} · ${payload.cropName} (${payload.seasonName})`,
        details: payload.overrideApproved
          ? `Area ${areaVal} ${unit} with OVERRIDE reason: ${payload.overrideReason}`
          : `Area ${areaVal} ${unit} on SF ${formatSurveySubdivision(payload.surveyNumber, payload.subdivisionNumber)}`,
      });

      notify('Cultivation record saved.');
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save cultivation record.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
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
              placeholder={t('cult.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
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
          <select
            value={fyFilter}
            onChange={(e) => {
              setFyFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>{fy === 'All' ? t('cult.allFy') : fy}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {t('cult.addRecord')}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('guar.borrower')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.surveyNo')} / {t('land.subdivNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('land.pattaNo')} / {t('common.village')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.crop')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.season')} / {t('common.financialYear')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('cult.cultivatedArea')}</th>
                <th className="px-4 py-3 font-semibold">{t('cult.cultivationDate')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((c) => {
                const land = landRecords.find((l) => l.id === c.landRecordId);
                const memberObj = members.find((m) => m.id === c.memberId);
                const subdiv = c.subdivisionNumber || land?.subdivisionNumber || '';
                const patta = c.pattaNumber || land?.pattaNumber || '—';
                const villageName = c.village || land?.village || '—';
                const villageNameTa = c.villageNameTa || land?.villageNameTa || '';
                return (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className="font-mono text-emerald-900 block">{c.memberNumber}</span>
                    <span className="font-medium text-slate-900">
                      {formatName(c.memberName || memberObj?.memberName, c.memberNameTa || memberObj?.memberNameTa)}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono font-medium text-slate-900">
                    {formatSurveySubdivision(c.surveyNumber || land?.surveyNumber, subdiv)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <span className="font-mono block">{patta}</span>
                    <span className="text-[11px] text-slate-500">{formatName(villageName, villageNameTa)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900">
                      {formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}
                    </span>
                    <span className="text-slate-500 block">{c.cropCategory}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span>{formatSeasonOption(c.seasonName, language, bilingualEnabled, c.seasonNameTa)}</span>
                    <span className="text-slate-500 font-mono block">{c.financialYear}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {c.cultivatedArea} {formatUnitLabel(c.areaUnit, language, bilingualEnabled)}
                    {c.overrideApproved && (
                      <span className="block text-[10px] text-amber-700 font-sans">{t('cult.overrideApplied')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{formatDateDisplay(c.cultivationDate)}</td>
                  <td className="px-4 py-3"><StatusText status={c.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      title={t('btn.edit')}
                      className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
              })}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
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
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? t('cult.editRecord') : t('cult.addRecord')}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('land.selectMember')} *</label>
                  <select
                    required
                    disabled={Boolean(editing)}
                    value={form.memberId || ''}
                    onChange={(e) => {
                      setSurveyFilter('');
                      const m = members.find((x) => x.id === e.target.value);
                      setForm({
                        ...form,
                        memberId: e.target.value,
                        landRecordId: '',
                        stateName: m?.stateName || 'Tamil Nadu',
                        districtId: m?.districtId || '',
                        talukId: m?.talukId || '',
                        villageId: m?.villageId || '',
                        districtNameTa: m?.districtNameTa || '',
                        talukNameTa: m?.talukNameTa || '',
                        villageNameTa: m?.villageNameTa || '',
                        village: m?.village || '',
                        taluk: m?.taluk || '',
                        district: m?.district || '',
                      });
                    }}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
                  >
                    <option value="">{t('land.chooseMember')}</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.memberNumber} — {formatName(m.memberName, m.memberNameTa)} ({formatName(m.village, m.villageNameTa)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Searchable Member Survey & Subdivision Picker */}
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-slate-700">
                      {t('cult.selectSurvey')} ({memberLands.length}) *
                    </label>
                    {form.memberId && memberLands.length > 0 && (
                      <div className="relative w-56">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          disabled={Boolean(editing)}
                          value={surveyFilter}
                          onChange={(e) => setSurveyFilter(e.target.value)}
                          placeholder={t('cult.filterSurveyPlaceholder')}
                          className="w-full pl-8 pr-2 py-1 text-xs border border-slate-300 rounded-lg"
                        />
                      </div>
                    )}
                  </div>

                  {!form.memberId ? (
                    <p className="text-xs text-slate-500 p-3 border border-slate-200 rounded-lg bg-slate-50">
                      {t('cult.selectMemberPrompt')}
                    </p>
                  ) : memberLands.length === 0 ? (
                    <p className="text-xs text-amber-800 p-3 border border-amber-200 rounded-lg bg-amber-50">
                      {t('cult.noLandsFound')}
                    </p>
                  ) : (
                    <>
                      <select
                        required
                        disabled={Boolean(editing)}
                        value={form.landRecordId || ''}
                        onChange={(e) => {
                          const lid = e.target.value;
                          const land = memberLands.find((x) => x.id === lid);
                          const m = members.find((x) => x.id === form.memberId);
                          setForm({
                            ...form,
                            landRecordId: lid,
                            areaUnit: land?.extentUnit || form.areaUnit || 'Acre',
                            irrigationType: land?.irrigationType || form.irrigationType || '',
                            stateName: land?.stateName || m?.stateName || 'Tamil Nadu',
                            districtId: land?.districtId || m?.districtId || '',
                            talukId: land?.talukId || m?.talukId || '',
                            villageId: land?.villageId || m?.villageId || '',
                            districtNameTa: land?.districtNameTa || m?.districtNameTa || '',
                            talukNameTa: land?.talukNameTa || m?.talukNameTa || '',
                            villageNameTa: land?.villageNameTa || m?.villageNameTa || '',
                            village: land?.village || m?.village || '',
                            taluk: land?.taluk || m?.taluk || '',
                            district: land?.district || m?.district || '',
                          });
                        }}
                        className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
                      >
                        <option value="">{t('cult.selectSurvey')}...</option>
                        {filteredMemberLands.map((l) => (
                          <option key={l.id} value={l.id}>
                            SF {formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber)} · Patta {l.pattaNumber} · {formatName(l.village, l.villageNameTa)} · {l.cultivableArea} {formatUnitLabel(l.extentUnit, language, bilingualEnabled)}
                          </option>
                        ))}
                      </select>

                      {!editing && filteredMemberLands.length > 1 && (
                        <div className="border border-slate-200 rounded-lg max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
                          {filteredMemberLands.map((l) => {
                            const active = form.landRecordId === l.id;
                            const m = members.find((x) => x.id === form.memberId);
                            return (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    landRecordId: l.id,
                                    areaUnit: l.extentUnit,
                                    irrigationType: l.irrigationType || form.irrigationType || '',
                                    stateName: l.stateName || m?.stateName || 'Tamil Nadu',
                                    districtId: l.districtId || m?.districtId || '',
                                    talukId: l.talukId || m?.talukId || '',
                                    villageId: l.villageId || m?.villageId || '',
                                    districtNameTa: l.districtNameTa || m?.districtNameTa || '',
                                    talukNameTa: l.talukNameTa || m?.talukNameTa || '',
                                    villageNameTa: l.villageNameTa || m?.villageNameTa || '',
                                    village: l.village || m?.village || '',
                                    taluk: l.taluk || m?.taluk || '',
                                    district: l.district || m?.district || '',
                                  })
                                }
                                className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 ${
                                  active ? 'bg-emerald-50 border-l-2 border-l-emerald-800' : ''
                                }`}
                              >
                                <div>
                                  <span className="font-mono font-semibold text-slate-900">
                                    SF {formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber)}
                                  </span>{' '}
                                  <span className="text-slate-500">· Patta {l.pattaNumber} · {formatName(l.village, l.villageNameTa)}</span>
                                </div>
                                <span className="font-mono text-emerald-900 tabular-nums">
                                  {l.cultivableArea} {formatUnitLabel(l.extentUnit, language, bilingualEnabled)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <TamilNaduAddressFields
                    compact={true}
                    showPostalFields={false}
                    required={true}
                    title={t('cult.parcelLocation')}
                    value={{
                      stateName: form.stateName || 'Tamil Nadu',
                      districtId: form.districtId || '',
                      district: form.district || '',
                      districtNameTa: form.districtNameTa || '',
                      talukId: form.talukId || '',
                      taluk: form.taluk || '',
                      talukNameTa: form.talukNameTa || '',
                      villageId: form.villageId || '',
                      village: form.village || '',
                      villageNameTa: form.villageNameTa || '',
                    }}
                    onChange={(loc) =>
                      setForm((prev) => ({
                        ...prev,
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
                      }))
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.crop')} *</label>
                  <select
                    required
                    value={form.cropName || ''}
                    onChange={(e) => setForm({ ...form, cropName: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="">{t('common.crop')}...</option>
                    {crops.filter((c) => c.status === 'Active').map((c) => (
                      <option key={c.id} value={c.cropName}>
                        {formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)} ({c.cropCategory})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.season')} *</label>
                  <select
                    required
                    value={form.seasonName || 'Samba'}
                    onChange={(e) => setForm({ ...form, seasonName: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {seasons.filter((s) => s.status === 'Active').map((s) => (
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('cult.cultivationDate')} *</label>
                  <input
                    type="date"
                    required
                    value={form.cultivationDate || ''}
                    onChange={(e) => setForm({ ...form, cultivationDate: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('cult.cultivatedArea')} *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={form.cultivatedArea || ''}
                    onChange={(e) => setForm({ ...form, cultivatedArea: Number(e.target.value) })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t('land.extentUnit')} *</label>
                  <select
                    value={form.areaUnit || 'Acre'}
                    onChange={(e) => setForm({ ...form, areaUnit: e.target.value as AreaUnit })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {(['Acre', 'Hectare', 'Cent'] as AreaUnit[]).map((u) => (
                      <option key={u} value={u}>{formatUnitLabel(u, language, bilingualEnabled)}</option>
                    ))}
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

              {selectedLand && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 tabular-nums">
                  {t('land.surveyNo')}: <strong className="font-mono">SF {formatSurveySubdivision(selectedLand.surveyNumber, selectedLand.subdivisionNumber)}</strong> ({t('land.pattaNo')}: {selectedLand.pattaNumber}) · {t('land.cultivableArea')}: <strong className="font-mono">{formatNumber(areaComparison.cultivableAcres)} {formatUnitLabel('Acre', language, bilingualEnabled)}</strong> · {t('cult.cultivatedArea')}: <strong className="font-mono">{formatNumber(areaComparison.requestedAcres)} {formatUnitLabel('Acre', language, bilingualEnabled)}</strong>
                </div>
              )}

              {areaComparison.exceeds && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    {t('cult.areaExceeded')}
                  </div>
                  {(isAdmin || profile?.canApproveLoans) ? (
                    <div className="space-y-2">
                      <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(form.overrideApproved)}
                          onChange={(e) => setForm({ ...form, overrideApproved: e.target.checked })}
                        />
                        {t('cult.approveOverride')}
                      </label>
                      {form.overrideApproved && (
                        <MultilingualInput
                          label={`${t('cult.overrideReason')} *`}
                          required
                          value={form.overrideReason || ''}
                          onValueChange={(val) => setForm({ ...form, overrideReason: val })}
                          className="border-amber-300 bg-white text-slate-900"
                        />
                      )}
                    </div>
                  ) : (
                    <p>{t('cult.overrideAdminOnly')}</p>
                  )}
                </div>
              )}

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

