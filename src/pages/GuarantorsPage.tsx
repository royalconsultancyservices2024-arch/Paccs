import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Eye, Edit2, X, UserCheck } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../components/Toast';
import { Guarantor } from '../types/paccs';
import { saveRecord } from '../services/paccsService';
import { formatINR, generateSafeId, maskSensitiveValue } from '../utils/paccsUtils';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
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
  formatStatusLabel,
} from '../i18n/translations';

const EMPTY_GUARANTOR: Partial<Guarantor> = {
  guarantorNumber: '',
  guarantorName: '',
  guarantorNameTa: '',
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
  aadhaarNumber: '',
  dccbAccountNumber: '',
  panNumber: '',
  rationCardNumber: '',
  relationshipWithBorrower: '',
  isMember: false,
  linkedMemberId: '',
  linkedMemberNumber: '',
  guarantorStatus: 'Active',
  remarks: '',
};

export function GuarantorsPage() {
  const { guarantors, members, loanApplications } = useData();
  const { profile } = useAuth();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Guarantor | null>(null);
  const [form, setForm] = useState<Partial<Guarantor>>(EMPTY_GUARANTOR);
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<Guarantor | null>(null);
  const [viewAddrLang, setViewAddrLang] = useState<'en' | 'ta'>(
    language === 'ta' ? 'ta' : 'en'
  );

  useEffect(() => {
    setViewAddrLang(language === 'ta' ? 'ta' : 'en');
  }, [language]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) setSearchTerm(q);
  }, [searchParams]);

  const filtered = useMemo(() => {
    return guarantors.filter((g) =>
      matchesMultilingualSearch(
        searchTerm,
        g.guarantorNumber,
        g.guarantorName,
        g.guarantorNameTa,
        g.fatherOrHusbandName,
        g.fatherOrHusbandNameTa,
        g.mobileNumber,
        g.linkedMemberNumber,
        g.village,
        g.villageNameTa,
        g.taluk,
        g.talukNameTa,
        g.district,
        g.districtNameTa
      )
    );
  }, [guarantors, searchTerm]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const getCommitments = (guarantorId: string) => {
    return loanApplications.filter(
      (a) => (a.guarantorIds || []).includes(guarantorId) && a.status !== 'Rejected' && a.status !== 'Cancelled'
    );
  };

  const openAdd = () => {
    setEditing(null);
    const nextNum = `GUA-${String(guarantors.length + 1).padStart(4, '0')}`;
    setForm({ ...EMPTY_GUARANTOR, guarantorNumber: nextNum });
    setFormOpen(true);
  };

  const openEdit = (g: Guarantor) => {
    setEditing(g);
    setForm({ ...g });
    setFormOpen(true);
  };

  const linkMember = (memberId: string) => {
    const m = members.find((x) => x.id === memberId);
    if (!m) {
      setForm({ ...form, isMember: false, linkedMemberId: '', linkedMemberNumber: '' });
      return;
    }
    setForm({
      ...form,
      isMember: true,
      linkedMemberId: m.id,
      linkedMemberNumber: m.memberNumber,
      guarantorName: m.memberName,
      guarantorNameTa: m.memberNameTa || '',
      fatherOrHusbandName: m.fatherOrHusbandName,
      fatherOrHusbandNameTa: m.fatherOrHusbandNameTa || '',
      dob: m.dob || '',
      gender: m.gender || 'Male',
      mobileNumber: m.mobileNumber,
      doorNumber: m.doorNumber || '',
      streetName: m.streetName || '',
      streetNameTa: m.streetNameTa || '',
      postOffice: m.postOffice || '',
      postOfficeTa: m.postOfficeTa || '',
      pinCode: m.pinCode || '',
      address: m.address || '',
      addressTa: m.addressTa || '',
      stateName: m.stateName || 'Tamil Nadu',
      districtId: m.districtId || '',
      talukId: m.talukId || '',
      villageId: m.villageId || '',
      districtNameTa: m.districtNameTa || '',
      talukNameTa: m.talukNameTa || '',
      villageNameTa: m.villageNameTa || '',
      village: m.village,
      taluk: m.taluk,
      district: m.district,
      aadhaarNumber: m.aadhaarNumber || '',
      dccbAccountNumber: m.dccbAccountNumber || '',
      panNumber: m.panNumber || '',
      rationCardNumber: m.rationCardNumber || '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const num = (form.guarantorNumber || '').trim();
    const nameEn = (form.guarantorName || '').trim();
    const nameTa = (form.guarantorNameTa || '').trim();
    const fatherEn = (form.fatherOrHusbandName || '').trim();
    const fatherTa = (form.fatherOrHusbandNameTa || '').trim();
    const mobile = (form.mobileNumber || '').trim();
    const aadhaar = (form.aadhaarNumber || '').trim();
    const village = (form.village || '').trim();
    const taluk = (form.taluk || '').trim();
    const district = (form.district || '').trim();

    if ((!nameEn && !nameTa) || (!fatherEn && !fatherTa)) {
      notify(t('members.nameValidation'), 'error');
      return;
    }

    if (!num || mobile.length < 10 || !village || !taluk || !district) {
      notify(
        `${t('guar.guarantorNo')}, ${t('common.mobile')} (10+), ${t('common.district')}, ${t('common.taluk')}, ${t('common.village')} — ${t('common.required')}`,
        'error'
      );
      return;
    }

    const dupNumber = guarantors.find(
      (g) => g.guarantorNumber.toLowerCase() === num.toLowerCase() && g.id !== editing?.id
    );
    if (dupNumber) {
      notify(`Guarantor Number "${num}" already exists.`, 'error');
      return;
    }

    if (aadhaar) {
      const dupAadhaar = guarantors.find(
        (g) => (g.aadhaarNumber || '').trim() === aadhaar && g.id !== editing?.id
      );
      if (dupAadhaar) {
        notify(`A guarantor with this Aadhaar already exists (${dupAadhaar.guarantorNumber}).`, 'error');
        return;
      }
    }

    if (form.isMember && form.linkedMemberId) {
      const dupMember = guarantors.find(
        (g) => g.linkedMemberId === form.linkedMemberId && g.id !== editing?.id
      );
      if (dupMember) {
        notify(`Member is already registered as Guarantor ${dupMember.guarantorNumber}.`, 'error');
        return;
      }
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editing ? editing.id : generateSafeId('guar');
      const displayLabel = nameEn || nameTa;
      const payload = {
        guarantorNumber: num,
        guarantorName: nameEn,
        guarantorNameTa: nameTa,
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
        aadhaarNumber: aadhaar,
        dccbAccountNumber: (form.dccbAccountNumber || '').trim(),
        panNumber: (form.panNumber || '').trim().toUpperCase(),
        rationCardNumber: (form.rationCardNumber || '').trim(),
        relationshipWithBorrower: (form.relationshipWithBorrower || '').trim(),
        isMember: Boolean(form.isMember),
        linkedMemberId: form.isMember ? form.linkedMemberId || '' : '',
        linkedMemberNumber: form.isMember ? form.linkedMemberNumber || '' : '',
        guarantorStatus: form.guarantorStatus || 'Active',
        remarks: (form.remarks || '').trim(),
        isDemoData: editing?.isDemoData ?? false,
        createdAt: editing ? editing.createdAt : now,
        updatedAt: now,
        createdBy: editing?.createdBy || profile.uid,
        updatedBy: profile.uid,
      };

      await saveRecord('guarantors', id, payload, !editing, {
        recordLabel: `${num} - ${displayLabel}`,
        details: payload.isMember ? `Linked member ${payload.linkedMemberNumber}` : 'Non-member guarantor',
      });

      notify(`${displayLabel} (${num}) — ${t('btn.save')}`);
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save guarantor.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            placeholder={t('guar.searchPlaceholder')}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {t('guar.addGuarantor')}
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">{t('guar.guarantorNo')}</th>
                <th className="px-4 py-3 font-semibold">{t('guar.nameEn')}</th>
                <th className="px-4 py-3 font-semibold">{t('guar.typeMemberLink')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.mobile')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.village')}</th>
                <th className="px-4 py-3 font-semibold">{t('members.aadhaarMasked')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('guar.commitments')}</th>
                <th className="px-4 py-3 font-semibold">{t('common.status')}</th>
                <th className="px-4 py-3 font-semibold text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((g) => {
                const commitments = getCommitments(g.id);
                return (
                  <tr key={g.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-emerald-900">{g.guarantorNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">
                        {formatName(g.guarantorName, g.guarantorNameTa)}
                      </span>
                      <span className="text-slate-500">
                        {formatName(g.fatherOrHusbandName, g.fatherOrHusbandNameTa)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {g.isMember ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <UserCheck className="w-3.5 h-3.5" />
                          {t('guar.memberLinked', { num: g.linkedMemberNumber || '' })}
                        </span>
                      ) : (
                        <span className="text-slate-600">{t('guar.nonMember')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{g.mobileNumber}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="block text-slate-800">
                        {(language === 'ta' && g.villageNameTa ? g.villageNameTa : g.village) || '—'}
                        {g.taluk ? `, ${language === 'ta' && g.talukNameTa ? g.talukNameTa : g.taluk}` : ''}
                      </span>
                      {g.district && (
                        <span className="text-[11px] text-slate-400">
                          {language === 'ta' && g.districtNameTa ? g.districtNameTa : g.district}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600">{maskSensitiveValue(g.aadhaarNumber)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">{commitments.length}</td>
                    <td className="px-4 py-3"><StatusText status={g.guarantorStatus} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewing(g)}
                        className="p-1.5 text-slate-600 hover:text-emerald-900 rounded hover:bg-slate-100"
                        title={t('btn.view')}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(g)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title={t('btn.edit')}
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
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? `${t('btn.edit')} — ${editing.guarantorNumber}` : t('guar.addGuarantor')}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.isMember)}
                    onChange={(e) => {
                      if (!e.target.checked) {
                        setForm({ ...form, isMember: false, linkedMemberId: '', linkedMemberNumber: '' });
                      } else {
                        setForm({ ...form, isMember: true });
                      }
                    }}
                  />
                  {t('guar.linkMember')}
                </label>
                {form.isMember && (
                  <select
                    value={form.linkedMemberId || ''}
                    onChange={(e) => linkMember(e.target.value)}
                    className="flex-1 min-w-[220px] text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white"
                  >
                    <option value="">{t('guar.selectMemberAutofill')}</option>
                    {members.filter((m) => m.membershipStatus === 'Active').map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.memberNumber} — {formatName(m.memberName, m.memberNameTa)} ({m.village})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('guar.guarantorNo')} *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing)}
                    value={form.guarantorNumber || ''}
                    onChange={(e) => setForm({ ...form, guarantorNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('guar.nameEn')}
                    defaultTypingMode="en"
                    value={form.guarantorName || ''}
                    onValueChange={(val) => setForm({ ...form, guarantorName: val })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('guar.nameTa')}
                    defaultTypingMode="tanglish"
                    value={form.guarantorNameTa || ''}
                    onValueChange={(val) => setForm({ ...form, guarantorNameTa: val })}
                    placeholder="தமிழ் பெயர்..."
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>

                <div>
                  <MultilingualInput
                    label={t('members.fatherNameEn')}
                    defaultTypingMode="en"
                    value={form.fatherOrHusbandName || ''}
                    onValueChange={(val) => setForm({ ...form, fatherOrHusbandName: val })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <MultilingualInput
                    label={t('members.fatherNameTa')}
                    defaultTypingMode="tanglish"
                    value={form.fatherOrHusbandNameTa || ''}
                    onValueChange={(val) => setForm({ ...form, fatherOrHusbandNameTa: val })}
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
                  <MultilingualInput
                    label={t('guar.relationship')}
                    value={form.relationshipWithBorrower || ''}
                    onValueChange={(val) => setForm({ ...form, relationshipWithBorrower: val })}
                    placeholder="Co-Member / சக உறுப்பினர்"
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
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
                    onChange={(e) => setForm({ ...form, gender: e.target.value as Guarantor['gender'] })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Male">{formatGenderLabel('Male', language, bilingualEnabled)}</option>
                    <option value="Female">{formatGenderLabel('Female', language, bilingualEnabled)}</option>
                    <option value="Other">{formatGenderLabel('Other', language, bilingualEnabled)}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t('common.status')}
                  </label>
                  <select
                    value={form.guarantorStatus || 'Active'}
                    onChange={(e) => setForm({ ...form, guarantorStatus: e.target.value as Guarantor['guarantorStatus'] })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="Active">{formatStatusLabel('Active', language, bilingualEnabled)}</option>
                    <option value="Inactive">{formatStatusLabel('Inactive', language, bilingualEnabled)}</option>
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
                    value={form.panNumber || ''}
                    onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-3">
                  <MultilingualInput
                    label={t('common.remarks')}
                    value={form.remarks || ''}
                    onValueChange={(val) => setForm({ ...form, remarks: val })}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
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

      {/* Commitment Viewer */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {t('guar.commitmentsTitle', {
                    name: formatName(viewing.guarantorName, viewing.guarantorNameTa),
                    num: viewing.guarantorNumber,
                  })}
                </h3>
                <p className="text-xs text-slate-500">
                  {t('common.mobile')}: {viewing.mobileNumber} · {t('common.village')}: {viewing.village || '—'}
                </p>
              </div>
              <button type="button" onClick={() => setViewing(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-xs space-y-4">
              {(() => {
                const list = getCommitments(viewing.id);
                const totalExposure = list.reduce(
                  (acc, a) => acc + (a.sanctionedAmount || a.approvedAmount || a.requestedLoanAmount || 0),
                  0
                );
                return (
                  <>
                    <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-emerald-900 block">
                          {viewAddrLang === 'en' ? t('addr.previewEn') : t('addr.previewTa')}
                        </span>
                        <strong className="text-slate-900">
                          {viewAddrLang === 'en'
                            ? formatAdministrativeAddressEn(viewing)
                            : formatAdministrativeAddressTa(viewing)}
                        </strong>
                        {(viewAddrLang === 'ta' ? viewing.addressTa || viewing.address : viewing.address) && (
                          <span className="block text-slate-600">
                            {viewAddrLang === 'ta' ? viewing.addressTa || viewing.address : viewing.address}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setViewAddrLang((p) => (p === 'en' ? 'ta' : 'en'))}
                        className="px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100"
                      >
                        {viewAddrLang === 'en' ? 'தமிழ்' : 'English'}
                      </button>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between tabular-nums">
                      <span>{t('guar.activeGuarantees')}: <strong>{list.length}</strong></span>
                      <span>{t('guar.totalExposure')}: <strong className="font-mono text-emerald-900">{formatINR(totalExposure)}</strong></span>
                    </div>
                    <table className="w-full border border-slate-200 text-left">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="p-2.5">{t('loan.appNo')}</th>
                          <th className="p-2.5">{t('guar.borrower')}</th>
                          <th className="p-2.5">{t('common.crop')} / {t('common.financialYear')}</th>
                          <th className="p-2.5 text-right">{t('guar.amount')}</th>
                          <th className="p-2.5">{t('common.status')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {list.map((a) => (
                          <tr key={a.id}>
                            <td className="p-2.5 font-mono">{a.applicationNumber}</td>
                            <td className="p-2.5 font-medium">{formatName(a.memberName, a.memberNameTa)}</td>
                            <td className="p-2.5">
                              {formatCropOption(a.cropName, language, bilingualEnabled, a.cropNameTa)} · {a.financialYear}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums">{formatINR(a.sanctionedAmount || a.requestedLoanAmount)}</td>
                            <td className="p-2.5"><StatusText status={a.status} /></td>
                          </tr>
                        ))}
                        {list.length === 0 && (
                          <tr><td colSpan={5} className="p-4 text-center text-slate-500">{t('guar.noCommitments')}</td></tr>
                        )}
                      </tbody>
                    </table>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
