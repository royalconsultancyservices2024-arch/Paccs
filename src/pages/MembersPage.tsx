import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Eye, EyeOff, Edit2, Trash2, X, UserCheck, MapPin } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../components/Toast';
import { Member } from '../types/paccs';
import { logAudit, removeRecord, saveRecord } from '../services/paccsService';
import {
  computeMemberLandSummary,
  formatDateDisplay,
  formatINR,
  formatNumber,
  formatSurveySubdivision,
  generateSafeId,
  maskSensitiveValue,
} from '../utils/paccsUtils';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TamilNaduAddressFields } from '../components/TamilNaduAddressFields';
import { MultilingualInput } from '../components/MultilingualInput';
import {
  formatAdministrativeAddressEn,
  formatAdministrativeAddressTa,
} from '../services/locationService';
import { matchesMultilingualSearch } from '../utils/tanglishTransliterator';
import {
  formatCropOption,
  formatGenderLabel,
  formatSeasonOption,
  formatStatusLabel,
  formatUnitLabel,
} from '../i18n/translations';

const EMPTY_FORM: Partial<Member> = {
  memberNumber: '',
  memberName: '',
  memberNameTa: '',
  fatherOrHusbandName: '',
  fatherOrHusbandNameTa: '',
  dob: '',
  gender: 'Male',
  mobileNumber: '',
  doorNumber: '',
  streetName: '',
  streetNameTa: '',
  postOffice: '',
  postOfficeTa: '',
  pinCode: '',
  address: '',
  addressTa: '',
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
  membershipDate: new Date().toISOString().slice(0, 10),
  membershipStatus: 'Active',
  aadhaarNumber: '',
  dccbAccountNumber: '',
  panNumber: '',
  rationCardNumber: '',
  remarks: '',
};

export function MembersPage() {
  const { members, landRecords, cultivationRecords, loanApplications, guarantors } = useData();
  const { profile, isAdmin } = useAuth();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'memberNumber' | 'memberName' | 'village'>('memberNumber');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [form, setForm] = useState<Partial<Member>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [viewingMember, setViewingMember] = useState<Member | null>(null);
  const [viewAddrLang, setViewAddrLang] = useState<'en' | 'ta'>(
    language === 'ta' ? 'ta' : 'en'
  );
  const [revealSensitive, setRevealSensitive] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);

  useEffect(() => {
    setViewAddrLang(language === 'ta' ? 'ta' : 'en');
  }, [language]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) setSearchTerm(q);
  }, [searchParams]);

  const filtered = useMemo(() => {
    return members
      .filter((m) => {
        if (statusFilter !== 'All' && m.membershipStatus !== statusFilter) return false;
        return matchesMultilingualSearch(
          searchTerm,
          m.memberNumber,
          m.memberName,
          m.memberNameTa,
          m.fatherOrHusbandName,
          m.fatherOrHusbandNameTa,
          m.mobileNumber,
          m.aadhaarNumber,
          m.village,
          m.villageNameTa,
          m.taluk,
          m.talukNameTa,
          m.district,
          m.districtNameTa,
          m.pinCode
        );
      })
      .sort((a, b) => {
        if (sortBy === 'memberName') {
          return (a.memberName || a.memberNameTa || '').localeCompare(
            b.memberName || b.memberNameTa || ''
          );
        }
        return (a[sortBy] || '').localeCompare(b[sortBy] || '');
      });
  }, [members, searchTerm, statusFilter, sortBy]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const openAdd = () => {
    setEditingMember(null);
    const nextNum = `MEM-${String(members.length + 1).padStart(4, '0')}`;
    setForm({ ...EMPTY_FORM, memberNumber: nextNum });
    setFormOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditingMember(m);
    setForm({ ...m });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const num = (form.memberNumber || '').trim();
    const nameEn = (form.memberName || '').trim();
    const nameTa = (form.memberNameTa || '').trim();
    const fatherEn = (form.fatherOrHusbandName || '').trim();
    const fatherTa = (form.fatherOrHusbandNameTa || '').trim();
    const mobile = (form.mobileNumber || '').trim();
    const village = (form.village || '').trim();
    const taluk = (form.taluk || '').trim();
    const district = (form.district || '').trim();

    if (!nameEn && !nameTa) {
      notify(t('members.nameValidation'), 'error');
      return;
    }
    if (!fatherEn && !fatherTa) {
      notify(t('members.nameValidation'), 'error');
      return;
    }
    if (!num || mobile.length < 10 || !village || !taluk || !district) {
      notify(
        `${t('members.memberNo')}, ${t('common.mobile')} (10+), ${t('common.district')}, ${t('common.taluk')}, ${t('common.village')} — ${t('common.required')}`,
        'error'
      );
      return;
    }

    const duplicate = members.find(
      (m) => m.memberNumber.toLowerCase() === num.toLowerCase() && m.id !== editingMember?.id
    );
    if (duplicate) {
      notify(`Member Number "${num}" already exists.`, 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editingMember ? editingMember.id : generateSafeId('mem');
      const displayLabel = nameEn || nameTa;
      const payload = {
        memberNumber: num,
        memberName: nameEn,
        memberNameTa: nameTa,
        fatherOrHusbandName: fatherEn,
        fatherOrHusbandNameTa: fatherTa,
        dob: form.dob || '',
        gender: form.gender || 'Male',
        mobileNumber: mobile,
        doorNumber: (form.doorNumber || '').trim(),
        streetName: (form.streetName || '').trim(),
        streetNameTa: (form.streetNameTa || '').trim(),
        postOffice: (form.postOffice || '').trim(),
        postOfficeTa: (form.postOfficeTa || '').trim(),
        pinCode: (form.pinCode || '').trim(),
        address: (form.address || '').trim(),
        addressTa: (form.addressTa || '').trim(),
        stateName: form.stateName || 'Tamil Nadu',
        districtId: form.districtId || '',
        talukId: form.talukId || '',
        villageId: form.villageId || '',
        districtNameTa: form.districtNameTa || '',
        talukNameTa: form.talukNameTa || '',
        villageNameTa: form.villageNameTa || '',
        village,
        taluk,
        district,
        membershipDate: form.membershipDate || now.slice(0, 10),
        membershipStatus: form.membershipStatus || 'Active',
        aadhaarNumber: (form.aadhaarNumber || '').trim(),
        dccbAccountNumber: (form.dccbAccountNumber || '').trim(),
        panNumber: (form.panNumber || '').trim().toUpperCase(),
        rationCardNumber: (form.rationCardNumber || '').trim(),
        remarks: (form.remarks || '').trim(),
        isDemoData: editingMember?.isDemoData ?? false,
        createdAt: editingMember ? editingMember.createdAt : now,
        updatedAt: now,
        createdBy: editingMember?.createdBy || profile.uid,
        updatedBy: profile.uid,
      };

      await saveRecord('members', id, payload, !editingMember, {
        recordLabel: `${num} - ${displayLabel}`,
        details: `${editingMember ? 'Updated' : 'Registered'} member in ${village}, ${taluk}, ${district}`,
      });

      notify(t('members.saved'));
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save member.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleReveal = async (m: Member) => {
    const next = !revealSensitive;
    setRevealSensitive(next);
    if (next && profile) {
      await logAudit({
        action: 'REVEAL_SENSITIVE_ID',
        operationType: 'ACCESS',
        module: 'Member Master',
        collectionName: 'members',
        recordId: m.id,
        recordLabel: `${m.memberNumber} - ${m.memberName || m.memberNameTa}`,
        details: 'Revealed masked Aadhaar/PAN/DCCB identifiers in Member 360° view.',
        severity: 'sensitive',
        user: profile,
      });
    }
  };

  const handleDeleteOrDeactivate = async () => {
    if (!deleteTarget || !profile) return;
    const hasLoans = loanApplications.some((a) => a.memberId === deleteTarget.id);
    const labelName = formatName(deleteTarget.memberName, deleteTarget.memberNameTa);
    try {
      if (hasLoans || !isAdmin) {
        await saveRecord(
          'members',
          deleteTarget.id,
          { membershipStatus: 'Inactive', updatedAt: new Date().toISOString(), updatedBy: profile.uid },
          false,
          {
            action: 'DEACTIVATE_MEMBER',
            recordLabel: `${deleteTarget.memberNumber} - ${labelName}`,
            details: 'Deactivated member (financial records preserved).',
          }
        );
        notify(`${labelName} — ${formatStatusLabel('Inactive', language)}`);
      } else {
        await removeRecord('members', deleteTarget.id, {
          action: 'DELETE_MEMBER',
          recordLabel: `${deleteTarget.memberNumber} - ${labelName}`,
          details: 'Deleted member record with no linked loan applications.',
        });
        notify(t('members.deleted'));
      }
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const memberDetails = useMemo(() => {
    if (!viewingMember) return null;
    const mLands = landRecords.filter((l) => l.memberId === viewingMember.id);
    const mCults = cultivationRecords.filter((c) => c.memberId === viewingMember.id);
    const mLoans = loanApplications.filter((a) => a.memberId === viewingMember.id);
    const mGuars = guarantors.filter((g) => g.linkedMemberId === viewingMember.id);
    const landSummary = computeMemberLandSummary(mLands);
    return { mLands, mCults, mLoans, mGuars, landSummary };
  }, [viewingMember, landRecords, cultivationRecords, loanApplications, guarantors]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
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
              placeholder={t('members.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="All">{t('members.allStatuses')}</option>
            <option value="Active">{formatStatusLabel('Active', language, bilingualEnabled)}</option>
            <option value="Inactive">{formatStatusLabel('Inactive', language, bilingualEnabled)}</option>
            <option value="Suspended">{formatStatusLabel('Suspended', language, bilingualEnabled)}</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'memberNumber' | 'memberName' | 'village')}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="memberNumber">{t('members.sortMemberNo')}</option>
            <option value="memberName">{t('members.sortName')}</option>
            <option value="village">{t('members.sortVillage')}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('members.addMember')}
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('members.memberNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('members.title')}</th>
                <th className="px-4 py-3 font-semibold">{t('members.fatherNameEn')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.mobile')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.village')} / {t('common.taluk')}</th>
                <th className="px-4 py-3 font-semibold">{t('members.aadhaarMasked')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.dccbAccount')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{m.memberNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {formatName(m.memberName, m.memberNameTa)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatName(m.fatherOrHusbandName, m.fatherOrHusbandNameTa)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{m.mobileNumber}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <span className="block text-slate-800">
                      {language === 'ta' && m.villageNameTa ? m.villageNameTa : m.village},{' '}
                      {language === 'ta' && m.talukNameTa ? m.talukNameTa : m.taluk}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {language === 'ta' && m.districtNameTa ? m.districtNameTa : m.district}
                      {m.pinCode ? ` · ${m.pinCode}` : ''}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600">{maskSensitiveValue(m.aadhaarNumber)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-600">{maskSensitiveValue(m.dccbAccountNumber)}</td>
                  <td className="px-4 py-3"><StatusText status={m.membershipStatus} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRevealSensitive(false);
                          setViewingMember(m);
                        }}
                        className="p-1.5 text-slate-600 hover:text-emerald-900 rounded hover:bg-slate-100"
                        title={t('members.view360')}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(m)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title={t('members.editMember')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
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
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    {t('members.noMatch')}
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
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {editingMember
                  ? t('members.editTitle', { number: editingMember.memberNumber })
                  : t('members.registerTitle')}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('members.memberNo')} *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingMember)}
                    value={form.memberNumber || ''}
                    onChange={(e) => setForm({ ...form, memberNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('members.nameEn')}
                    defaultTypingMode="en"
                    value={form.memberName || ''}
                    onValueChange={(val) => setForm({ ...form, memberName: val })}
                    placeholder="e.g., Ramasamy K"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('members.nameTa')}
                    defaultTypingMode="tanglish"
                    value={form.memberNameTa || ''}
                    onValueChange={(val) => setForm({ ...form, memberNameTa: val })}
                    placeholder="எ.கா. ராமசாமி"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <MultilingualInput
                    label={t('members.fatherNameEn')}
                    defaultTypingMode="en"
                    value={form.fatherOrHusbandName || ''}
                    onValueChange={(val) => setForm({ ...form, fatherOrHusbandName: val })}
                    placeholder="e.g., Karuppiah"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('members.fatherNameTa')}
                    defaultTypingMode="tanglish"
                    value={form.fatherOrHusbandNameTa || ''}
                    onValueChange={(val) => setForm({ ...form, fatherOrHusbandNameTa: val })}
                    placeholder="எ.கா. கருப்பையா"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.mobile')} *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    maxLength={15}
                    value={form.mobileNumber || ''}
                    onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('members.dob')}
                  </label>
                  <input
                    type="date"
                    value={form.dob || ''}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('members.gender')}
                  </label>
                  <select
                    value={form.gender || 'Male'}
                    onChange={(e) => setForm({ ...form, gender: e.target.value as Member['gender'] })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Male">{formatGenderLabel('Male', language, bilingualEnabled)}</option>
                    <option value="Female">{formatGenderLabel('Female', language, bilingualEnabled)}</option>
                    <option value="Other">{formatGenderLabel('Other', language, bilingualEnabled)}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('members.membershipDate')} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.membershipDate || ''}
                    onChange={(e) => setForm({ ...form, membershipDate: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.status')} *
                  </label>
                  <select
                    value={form.membershipStatus || 'Active'}
                    onChange={(e) => setForm({ ...form, membershipStatus: e.target.value as Member['membershipStatus'] })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Active">{formatStatusLabel('Active', language, bilingualEnabled)}</option>
                    <option value="Inactive">{formatStatusLabel('Inactive', language, bilingualEnabled)}</option>
                    <option value="Suspended">{formatStatusLabel('Suspended', language, bilingualEnabled)}</option>
                  </select>
                </div>

                <div className="sm:col-span-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <TamilNaduAddressFields
                    title={t('addr.title')}
                    showPostalFields={true}
                    required={true}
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
                      doorNumber: form.doorNumber || '',
                      streetName: form.streetName || '',
                      streetNameTa: form.streetNameTa || '',
                      postOffice: form.postOffice || '',
                      postOfficeTa: form.postOfficeTa || '',
                      pinCode: form.pinCode || '',
                      address: form.address || '',
                      addressTa: form.addressTa || '',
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
                        doorNumber: loc.doorNumber || '',
                        streetName: loc.streetName || '',
                        streetNameTa: loc.streetNameTa || '',
                        postOffice: loc.postOffice || '',
                        postOfficeTa: loc.postOfficeTa || '',
                        pinCode: loc.pinCode || '',
                        address: loc.address || '',
                        addressTa: loc.addressTa || '',
                      }))
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('members.aadhaarNoOtp')}
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.aadhaarNumber || ''}
                    onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.dccbAccount')}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.dccbAccountNumber || ''}
                    onChange={(e) => setForm({ ...form, dccbAccountNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.pan')}
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.panNumber || ''}
                    onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.rationCard')}
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.rationCardNumber || ''}
                    onChange={(e) => setForm({ ...form, rationCardNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <MultilingualInput
                    label={t('common.remarks')}
                    maxLength={500}
                    value={form.remarks || ''}
                    onValueChange={(val) => setForm({ ...form, remarks: val })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {t('btn.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? t('btn.saving') : t('btn.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member 360 View Modal */}
      {viewingMember && memberDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {formatName(viewingMember.memberName, viewingMember.memberNameTa)} ({viewingMember.memberNumber})
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingMember.village}, {viewingMember.taluk}, {viewingMember.district} · {t('members.membershipDate')}: {formatDateDisplay(viewingMember.membershipDate)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleReveal(viewingMember)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {revealSensitive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {revealSensitive ? t('members.maskIds') : t('members.revealIds')}
                </button>
                <button type="button" onClick={() => setViewingMember(null)} className="p-1 text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 border border-slate-200 rounded-lg">
                <div>
                  <span className="text-slate-500 block">{t('members.fatherNameEn')}</span>
                  <strong>{formatName(viewingMember.fatherOrHusbandName, viewingMember.fatherOrHusbandNameTa)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.mobile')}</span>
                  <strong className="font-mono">{viewingMember.mobileNumber}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('members.dob')} / {t('members.gender')}</span>
                  <strong>
                    {formatDateDisplay(viewingMember.dob)} ·{' '}
                    {viewingMember.gender ? formatGenderLabel(viewingMember.gender, language, bilingualEnabled) : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.status')}</span>
                  <StatusText status={viewingMember.membershipStatus} />
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.aadhaar')}</span>
                  <strong className="font-mono">
                    {revealSensitive ? viewingMember.aadhaarNumber || '—' : maskSensitiveValue(viewingMember.aadhaarNumber)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.dccbAccount')}</span>
                  <strong className="font-mono">
                    {revealSensitive ? viewingMember.dccbAccountNumber || '—' : maskSensitiveValue(viewingMember.dccbAccountNumber)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.pan')}</span>
                  <strong className="font-mono">
                    {revealSensitive ? viewingMember.panNumber || '—' : maskSensitiveValue(viewingMember.panNumber)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">{t('common.rationCard')}</span>
                  <strong className="font-mono">
                    {revealSensitive ? viewingMember.rationCardNumber || '—' : maskSensitiveValue(viewingMember.rationCardNumber)}
                  </strong>
                </div>
                <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-100 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-slate-500 block">
                      {viewAddrLang === 'en' ? t('addr.previewEn') : t('addr.previewTa')}
                    </span>
                    <strong className="text-slate-900">
                      {viewAddrLang === 'en'
                        ? formatAdministrativeAddressEn(viewingMember)
                        : formatAdministrativeAddressTa(viewingMember)}
                    </strong>
                    {(viewAddrLang === 'ta' ? viewingMember.addressTa || viewingMember.address : viewingMember.address || viewingMember.pinCode) && (
                      <span className="block text-slate-600">
                        {viewAddrLang === 'ta'
                          ? viewingMember.addressTa || viewingMember.address
                          : viewingMember.address}
                        {viewingMember.pinCode && !(viewingMember.address || '').includes(viewingMember.pinCode)
                          ? ` · PIN ${viewingMember.pinCode}`
                          : ''}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewAddrLang((p) => (p === 'en' ? 'ta' : 'en'))}
                    className="px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                  >
                    {viewAddrLang === 'en' ? 'தமிழ்' : 'English'}
                  </button>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="font-semibold text-slate-900">
                    {t('members.landSection')} ({memberDetails.landSummary.totalSurveyRecords} / {memberDetails.mLands.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const mid = viewingMember.id;
                      setViewingMember(null);
                      navigate(`/land-records?memberId=${mid}&manage=1`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {t('land.addMultiSurvey')}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3 p-3 rounded-lg bg-slate-50 border border-slate-200 tabular-nums">
                  <div>
                    <span className="text-slate-500 block">{t('land.totalParcels')}</span>
                    <strong className="font-mono text-slate-900">{memberDetails.landSummary.totalSurveyRecords}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t('land.distinctSurveys')}</span>
                    <strong className="font-mono text-slate-900">{memberDetails.landSummary.totalDistinctSurveyNumbers}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t('land.totalExtent')}</span>
                    <strong className="font-mono text-slate-900">{formatNumber(memberDetails.landSummary.totalExtentAcres)} Ac</strong>
                    <span className="block text-[11px] text-slate-500">
                      {formatNumber(memberDetails.landSummary.totalExtentHectares)} Ha · {formatNumber(memberDetails.landSummary.totalExtentCents, 0)} Cents
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">{t('land.totalCultivable')}</span>
                    <strong className="font-mono text-emerald-900">{formatNumber(memberDetails.landSummary.totalCultivableAcres)} Ac</strong>
                    <span className="block text-[11px] text-slate-500">
                      {formatNumber(memberDetails.landSummary.totalCultivableHectares)} Ha · {formatNumber(memberDetails.landSummary.totalCultivableCents, 0)} Cents
                    </span>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">{t('land.surveyNo')}</th>
                        <th className="p-2.5">{t('land.subdivNo')}</th>
                        <th className="p-2.5">{t('land.pattaNo')}</th>
                        <th className="p-2.5">{t('common.village')}</th>
                        <th className="p-2.5 text-right">{t('land.extent')}</th>
                        <th className="p-2.5 text-right">{t('land.cultivableArea')}</th>
                        <th className="p-2.5">{t('common.status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {memberDetails.mLands.map((l) => (
                        <tr key={l.id} className={l.status === 'Inactive' ? 'opacity-55' : ''}>
                          <td className="p-2.5 font-mono font-semibold">{l.surveyNumber}</td>
                          <td className="p-2.5 font-mono">{l.subdivisionNumber || '—'}</td>
                          <td className="p-2.5 font-mono">{l.pattaNumber}</td>
                          <td className="p-2.5">{language === 'ta' && l.villageNameTa ? l.villageNameTa : l.village}</td>
                          <td className="p-2.5 text-right tabular-nums">
                            {l.totalLandExtent} {formatUnitLabel(l.extentUnit, language, bilingualEnabled)}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">
                            {l.cultivableArea} {formatUnitLabel(l.extentUnit, language, bilingualEnabled)}
                          </td>
                          <td className="p-2.5"><StatusText status={l.status} /></td>
                        </tr>
                      ))}
                      {memberDetails.mLands.length === 0 && (
                        <tr><td colSpan={7} className="p-4 text-center text-slate-500">{t('common.noRecords')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  {t('members.cultSection')} ({memberDetails.mCults.length})
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">{t('common.financialYear')}</th>
                        <th className="p-2.5">{t('common.season')}</th>
                        <th className="p-2.5">{t('common.crop')}</th>
                        <th className="p-2.5">{t('land.surveyNo')}</th>
                        <th className="p-2.5 text-right">{t('cult.cultivatedArea')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {memberDetails.mCults.map((c) => (
                        <tr key={c.id}>
                          <td className="p-2.5 font-mono">{c.financialYear}</td>
                          <td className="p-2.5">{formatSeasonOption(c.seasonName, language, bilingualEnabled, c.seasonNameTa)}</td>
                          <td className="p-2.5 font-medium">{formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}</td>
                          <td className="p-2.5 font-mono">{formatSurveySubdivision(c.surveyNumber, c.subdivisionNumber)}</td>
                          <td className="p-2.5 text-right tabular-nums">
                            {c.cultivatedArea} {formatUnitLabel(c.areaUnit, language, bilingualEnabled)}
                          </td>
                        </tr>
                      ))}
                      {memberDetails.mCults.length === 0 && (
                        <tr><td colSpan={5} className="p-4 text-center text-slate-500">{t('common.noRecords')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  {t('members.loanSection')} ({memberDetails.mLoans.length})
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">{t('loan.appNo')}</th>
                        <th className="p-2.5">{t('common.financialYear')} / {t('common.crop')}</th>
                        <th className="p-2.5 text-right">{t('loan.eligibleAmt')}</th>
                        <th className="p-2.5 text-right">{t('loan.requestedAmt')}</th>
                        <th className="p-2.5">{t('common.status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {memberDetails.mLoans.map((a) => (
                        <tr key={a.id}>
                          <td className="p-2.5 font-mono">{a.applicationNumber}</td>
                          <td className="p-2.5">
                            {a.financialYear} · {formatCropOption(a.cropName, language, bilingualEnabled, a.cropNameTa)}
                          </td>
                          <td className="p-2.5 text-right font-mono tabular-nums">{formatINR(a.calculatedEligibleAmount)}</td>
                          <td className="p-2.5 text-right font-mono tabular-nums">{formatINR(a.requestedLoanAmount)}</td>
                          <td className="p-2.5"><StatusText status={a.status} /></td>
                        </tr>
                      ))}
                      {memberDetails.mLoans.length === 0 && (
                        <tr><td colSpan={5} className="p-4 text-center text-slate-500">{t('common.noRecords')}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {memberDetails.mGuars.length > 0 && (
                <div className="p-3.5 border border-slate-200 rounded-lg flex items-center gap-2 text-slate-700">
                  <UserCheck className="w-4 h-4 text-emerald-800" />
                  <span>
                    {t('members.registeredAsGuarantor')}: <strong>{memberDetails.mGuars.map((g) => g.guarantorNumber).join(', ')}</strong>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('members.deleteTitle')}
        message={
          deleteTarget
            ? `${formatName(deleteTarget.memberName, deleteTarget.memberNameTa)} (${deleteTarget.memberNumber})`
            : ''
        }
        confirmLabel={t('btn.confirm')}
        variant="danger"
        onConfirm={() => void handleDeleteOrDeactivate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
