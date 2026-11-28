import React, { useEffect, useState } from 'react';
import { Languages, Plus, Save, Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_LANGUAGE_SETTINGS, useLanguage } from '../context/LanguageContext';
import { useToast } from '../components/Toast';
import {
  AppLanguage,
  AreaUnit,
  CalculationRuleComponent,
  LanguageSettings,
  NameDisplayPreference,
  ReportLanguageMode,
  SocietySettings,
  TypingLanguageMode,
} from '../types/paccs';
import { removeRecord, saveRecord } from '../services/paccsService';
import { generateSafeId } from '../utils/paccsUtils';
import { StatusText } from '../components/StatusText';
import { MultilingualInput } from '../components/MultilingualInput';
import { formatCropOption, formatSeasonOption } from '../i18n/translations';

export function SettingsPage() {
  const { society, crops, seasons } = useData();
  const { profile, isAdmin } = useAuth();
  const { language, bilingualEnabled, t } = useLanguage();
  const { notify } = useToast();

  const [form, setForm] = useState<Partial<SocietySettings>>({});
  const [langSettings, setLangSettings] = useState<LanguageSettings>(DEFAULT_LANGUAGE_SETTINGS);
  const [components, setComponents] = useState<CalculationRuleComponent[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  const [newCrop, setNewCrop] = useState({
    cropCode: '',
    cropName: '',
    cropNameTa: '',
    cropCategory: 'Cereals',
    defaultUnit: 'Acre' as AreaUnit,
  });
  const [newSeason, setNewSeason] = useState({
    seasonCode: '',
    seasonName: '',
    seasonNameTa: '',
    startMonth: '',
    endMonth: '',
  });

  useEffect(() => {
    if (society) {
      setForm({ ...society });
      setComponents(society.calculationRules?.components || []);
      setLangSettings({
        ...DEFAULT_LANGUAGE_SETTINGS,
        ...(society.languageSettings || {}),
      });
    }
  }, [society]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        {t('settings.adminOnly')}
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingSettings(true);
    try {
      const now = new Date().toISOString();
      const payload = {
        societyName: (form.societyName || 'PACCS Ltd.').trim(),
        societyNameTa: (form.societyNameTa || '').trim(),
        societyCode: (form.societyCode || 'PACCS').trim(),
        registrationNo: form.registrationNo || '',
        address: (form.address || '').trim(),
        addressTa: (form.addressTa || '').trim(),
        taluk: (form.taluk || '').trim(),
        talukTa: (form.talukTa || '').trim(),
        district: (form.district || '').trim(),
        districtTa: (form.districtTa || '').trim(),
        dccbBranch: form.dccbBranch || '',
        loanAccountPrefix: (form.loanAccountPrefix || 'KCC-').trim(),
        sanctionOrderPrefix: (form.sanctionOrderPrefix || 'SO-').trim(),
        nextLoanSequence: Number(form.nextLoanSequence || 1001),
        defaultLoanPeriodMonths: Number(form.defaultLoanPeriodMonths || 12),
        languageSettings: {
          defaultLanguage: langSettings.defaultLanguage,
          defaultTypingLanguage: langSettings.defaultTypingLanguage,
          defaultNameDisplayFormat: langSettings.defaultNameDisplayFormat,
          defaultReportLanguage: langSettings.defaultReportLanguage,
          enableTanglish: Boolean(langSettings.enableTanglish),
          enableBilingualDropdowns: Boolean(langSettings.enableBilingualDropdowns),
        },
        calculationRules: {
          formulaName:
            form.calculationRules?.formulaName ||
            'Eligible Cultivated Area × Approved Scale of Finance',
          allowManualOverride: Boolean(form.calculationRules?.allowManualOverride ?? true),
          maxLoanCapPerApplication: Number(form.calculationRules?.maxLoanCapPerApplication || 0),
          components,
        },
        updatedAt: now,
        updatedBy: profile.uid,
      };
      await saveRecord('societySettings', society?.id || 'main', payload, !society, {
        recordLabel: payload.societyName,
      });
      notify(t('settings.saved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const addCalcComponent = () => {
    setComponents((prev) => [
      ...prev,
      {
        id: generateSafeId('comp'),
        label: 'Additional Approved Component',
        type: 'addition',
        mode: 'percentage',
        value: 5,
        active: true,
      },
    ]);
  };

  const handleAddCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !newCrop.cropCode.trim() || !newCrop.cropName.trim()) return;
    const now = new Date().toISOString();
    const id = generateSafeId('crop');
    await saveRecord(
      'crops',
      id,
      {
        cropCode: newCrop.cropCode.trim(),
        cropName: newCrop.cropName.trim(),
        cropNameTa: newCrop.cropNameTa.trim(),
        cropCategory: newCrop.cropCategory.trim(),
        defaultUnit: newCrop.defaultUnit,
        status: 'Active',
        createdAt: now,
        updatedAt: now,
        createdBy: profile.uid,
      },
      true,
      {
        action: 'ADD_CROP',
        recordLabel: `${newCrop.cropCode.trim()} - ${newCrop.cropName.trim()}`,
      }
    );
    setNewCrop({
      cropCode: '',
      cropName: '',
      cropNameTa: '',
      cropCategory: 'Cereals',
      defaultUnit: 'Acre',
    });
    notify(`${t('common.crop')} (${newCrop.cropName.trim()}) ${t('btn.add')}`);
  };

  const handleAddSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !newSeason.seasonCode.trim() || !newSeason.seasonName.trim()) return;
    const now = new Date().toISOString();
    const id = generateSafeId('sea');
    await saveRecord(
      'seasons',
      id,
      {
        seasonCode: newSeason.seasonCode.trim(),
        seasonName: newSeason.seasonName.trim(),
        seasonNameTa: newSeason.seasonNameTa.trim(),
        startMonth: newSeason.startMonth.trim(),
        endMonth: newSeason.endMonth.trim(),
        status: 'Active',
        createdAt: now,
        updatedAt: now,
        createdBy: profile.uid,
      },
      true,
      {
        action: 'ADD_SEASON',
        recordLabel: `${newSeason.seasonCode.trim()} - ${newSeason.seasonName.trim()}`,
      }
    );
    setNewSeason({
      seasonCode: '',
      seasonName: '',
      seasonNameTa: '',
      startMonth: '',
      endMonth: '',
    });
    notify(`${t('common.season')} (${newSeason.seasonName.trim()}) ${t('btn.add')}`);
  };

  const handleRemoveCrop = async (id: string, label: string) => {
    await removeRecord('crops', id, { action: 'DELETE_CROP', recordLabel: label });
    notify(`${t('btn.remove')}: ${label}`);
  };

  const handleRemoveSeason = async (id: string, label: string) => {
    await removeRecord('seasons', id, { action: 'DELETE_SEASON', recordLabel: label });
    notify(`${t('btn.remove')}: ${label}`);
  };

  return (
    <div className="space-y-6">
      {/* Society, Language & KCC Calculation Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{t('settings.title')}</h3>
            <p className="text-xs text-slate-500">{t('settings.subtitle')}</p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingSettings ? t('btn.saving') : t('btn.save')}
          </button>
        </div>

        {/* Society Bilingual Profile & Numbering */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">
              {t('app.societyFallback')} (English) *
            </label>
            <input
              type="text"
              required
              value={form.societyName || ''}
              onChange={(e) => setForm({ ...form, societyName: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.societyCode')} *
            </label>
            <input
              type="text"
              required
              value={form.societyCode || ''}
              onChange={(e) => setForm({ ...form, societyCode: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>

          <div className="sm:col-span-2">
            <MultilingualInput
              label={t('settings.societyNameTa')}
              defaultTypingMode="tanglish"
              value={form.societyNameTa || ''}
              onValueChange={(val) => setForm({ ...form, societyNameTa: val })}
              placeholder="தொடக்க வேளாண்மை கூட்டுறவு கடன் சங்கம்..."
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">{t('settings.regNo')}</label>
            <input
              type="text"
              value={form.registrationNo || ''}
              onChange={(e) => setForm({ ...form, registrationNo: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>

          <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('settings.addressEn')}
              </label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <MultilingualInput
                label={t('settings.addressTa')}
                defaultTypingMode="tanglish"
                value={form.addressTa || ''}
                onValueChange={(val) => setForm({ ...form, addressTa: val })}
                placeholder="தமிழ் முகவரி..."
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.talukEn')}
            </label>
            <input
              type="text"
              value={form.taluk || ''}
              onChange={(e) => setForm({ ...form, taluk: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <MultilingualInput
              label={t('settings.talukTa')}
              defaultTypingMode="tanglish"
              value={form.talukTa || ''}
              onValueChange={(val) => setForm({ ...form, talukTa: val })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.dccbBranch')}
            </label>
            <input
              type="text"
              value={form.dccbBranch || ''}
              onChange={(e) => setForm({ ...form, dccbBranch: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.districtEn')}
            </label>
            <input
              type="text"
              value={form.district || ''}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <MultilingualInput
              label={t('settings.districtTa')}
              defaultTypingMode="tanglish"
              value={form.districtTa || ''}
              onValueChange={(val) => setForm({ ...form, districtTa: val })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.defaultPeriodMonths')}
            </label>
            <input
              type="number"
              min="1"
              value={form.defaultLoanPeriodMonths || 12}
              onChange={(e) =>
                setForm({ ...form, defaultLoanPeriodMonths: Number(e.target.value) })
              }
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.loanPrefix')} *
            </label>
            <input
              type="text"
              required
              value={form.loanAccountPrefix || ''}
              onChange={(e) => setForm({ ...form, loanAccountPrefix: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.sanctionPrefix')} *
            </label>
            <input
              type="text"
              required
              value={form.sanctionOrderPrefix || ''}
              onChange={(e) => setForm({ ...form, sanctionOrderPrefix: e.target.value })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.nextLoanSeq')} *
            </label>
            <input
              type="number"
              min="1"
              required
              value={form.nextLoanSequence || 1001}
              onChange={(e) => setForm({ ...form, nextLoanSequence: Number(e.target.value) })}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.maxLoanCap')}
            </label>
            <input
              type="number"
              min="0"
              value={form.calculationRules?.maxLoanCapPerApplication ?? 0}
              onChange={(e) =>
                setForm({
                  ...form,
                  calculationRules: {
                    formulaName:
                      form.calculationRules?.formulaName ||
                      'Eligible Cultivated Area × Approved Scale of Finance',
                    allowManualOverride: Boolean(
                      form.calculationRules?.allowManualOverride ?? true
                    ),
                    maxLoanCapPerApplication: Number(e.target.value),
                    components,
                  },
                })
              }
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">
              {t('settings.formulaLabel')}
            </label>
            <input
              type="text"
              value={form.calculationRules?.formulaName || ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  calculationRules: {
                    formulaName: e.target.value,
                    allowManualOverride: Boolean(
                      form.calculationRules?.allowManualOverride ?? true
                    ),
                    maxLoanCapPerApplication: Number(
                      form.calculationRules?.maxLoanCapPerApplication || 0
                    ),
                    components,
                  },
                })
              }
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>

        {/* Language, Typing & Bilingual Display Settings */}
        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-emerald-900" />
            <h4 className="text-xs font-semibold text-slate-900">{t('settings.langSection')}</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('settings.defaultUiLang')}
              </label>
              <select
                value={langSettings.defaultLanguage}
                onChange={(e) =>
                  setLangSettings({
                    ...langSettings,
                    defaultLanguage: e.target.value as AppLanguage,
                  })
                }
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="ta">{t('app.lang.tamil')}</option>
                <option value="en">{t('app.lang.english')}</option>
                <option value="tanglish">{t('app.lang.tanglish')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('settings.defaultTypingLang')}
              </label>
              <select
                value={langSettings.defaultTypingLanguage}
                onChange={(e) =>
                  setLangSettings({
                    ...langSettings,
                    defaultTypingLanguage: e.target.value as TypingLanguageMode,
                  })
                }
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="tanglish">{t('typing.tanglish')}</option>
                <option value="ta">{t('typing.ta')}</option>
                <option value="en">{t('typing.en')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('settings.defaultNameDisplay')}
              </label>
              <select
                value={langSettings.defaultNameDisplayFormat}
                onChange={(e) =>
                  setLangSettings({
                    ...langSettings,
                    defaultNameDisplayFormat: e.target.value as NameDisplayPreference,
                  })
                }
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="both">{t('settings.namePref.both')}</option>
                <option value="ta">{t('settings.namePref.ta')}</option>
                <option value="en">{t('settings.namePref.en')}</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {t('settings.defaultReportLang')}
              </label>
              <select
                value={langSettings.defaultReportLanguage}
                onChange={(e) =>
                  setLangSettings({
                    ...langSettings,
                    defaultReportLanguage: e.target.value as ReportLanguageMode,
                  })
                }
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="bilingual">{t('common.bilingual')}</option>
                <option value="ta">{t('common.tamil')}</option>
                <option value="en">{t('common.english')}</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap gap-6 pt-1">
              <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={langSettings.enableTanglish}
                  onChange={(e) =>
                    setLangSettings({ ...langSettings, enableTanglish: e.target.checked })
                  }
                />
                {t('settings.enableTanglish')}
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={langSettings.enableBilingualDropdowns}
                  onChange={(e) =>
                    setLangSettings({
                      ...langSettings,
                      enableBilingualDropdowns: e.target.checked,
                    })
                  }
                />
                {t('settings.enableBilingualDropdowns')}
              </label>
            </div>
          </div>
        </div>

        {/* Configurable KCC Components */}
        <div className="border-t border-slate-200 pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              {t('settings.calcComponentsTitle')}
            </h4>
            <button
              type="button"
              onClick={addCalcComponent}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              <Plus className="w-3.5 h-3.5" /> {t('settings.addComponent')}
            </button>
          </div>
          <div className="space-y-2">
            {components.map((c, idx) => (
              <div
                key={c.id}
                className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center p-2.5 border border-slate-200 rounded-lg text-xs"
              >
                <input
                  type="text"
                  value={c.label}
                  onChange={(e) =>
                    setComponents((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                    )
                  }
                  className="sm:col-span-2 border border-slate-300 rounded px-2.5 py-1.5"
                />
                <select
                  value={c.type}
                  onChange={(e) =>
                    setComponents((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, type: e.target.value as 'addition' | 'deduction' }
                          : x
                      )
                    )
                  }
                  className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                >
                  <option value="addition">{t('settings.addition')}</option>
                  <option value="deduction">{t('settings.deduction')}</option>
                </select>
                <select
                  value={c.mode}
                  onChange={(e) =>
                    setComponents((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, mode: e.target.value as 'percentage' | 'fixed' } : x
                      )
                    )
                  }
                  className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                >
                  <option value="percentage">{t('settings.pctBase')}</option>
                  <option value="fixed">{t('settings.fixedInr')}</option>
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={c.value}
                  onChange={(e) =>
                    setComponents((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, value: Number(e.target.value) } : x
                      )
                    )
                  }
                  className="border border-slate-300 rounded px-2.5 py-1.5 font-mono"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={c.active}
                      onChange={(e) =>
                        setComponents((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, active: e.target.checked } : x
                          )
                        )
                      }
                    />
                    {t('common.active')}
                  </label>
                  <button
                    type="button"
                    onClick={() => setComponents((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>

      {/* Crop & Season Masters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900">
            {t('settings.cropMaster')} ({crops.length})
          </h4>
          <form onSubmit={handleAddCrop} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder={t('settings.cropCode')}
              value={newCrop.cropCode}
              onChange={(e) => setNewCrop({ ...newCrop, cropCode: e.target.value })}
              className="border border-slate-300 rounded px-2.5 py-1.5 font-mono"
            />
            <input
              type="text"
              required
              placeholder={t('settings.cropCategory')}
              value={newCrop.cropCategory}
              onChange={(e) => setNewCrop({ ...newCrop, cropCategory: e.target.value })}
              className="border border-slate-300 rounded px-2.5 py-1.5"
            />
            <MultilingualInput
              defaultTypingMode="en"
              showTypingSwitcher={false}
              required
              placeholder={t('settings.cropNameEn')}
              value={newCrop.cropName}
              onValueChange={(val) => setNewCrop({ ...newCrop, cropName: val })}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
            />
            <MultilingualInput
              defaultTypingMode="tanglish"
              placeholder={t('settings.cropNameTa')}
              value={newCrop.cropNameTa}
              onValueChange={(val) => setNewCrop({ ...newCrop, cropNameTa: val })}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 font-medium text-white bg-emerald-900 rounded hover:bg-emerald-800"
            >
              {t('settings.addCrop')}
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border border-slate-200">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">{t('settings.cropCode')}</th>
                  <th className="p-2.5">{t('common.crop')}</th>
                  <th className="p-2.5">{t('settings.cropCategory')}</th>
                  <th className="p-2.5">{t('common.status')}</th>
                  <th className="p-2.5 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {crops.map((c) => (
                  <tr key={c.id}>
                    <td className="p-2.5 font-mono">{c.cropCode}</td>
                    <td className="p-2.5 font-medium">
                      {formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}
                    </td>
                    <td className="p-2.5 text-slate-600">{c.cropCategory}</td>
                    <td className="p-2.5">
                      <StatusText status={c.status} />
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveCrop(c.id, `${c.cropCode} - ${c.cropName}`)
                        }
                        className="text-red-600 hover:underline"
                      >
                        {t('btn.remove')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h4 className="text-sm font-semibold text-slate-900">
            {t('settings.seasonMaster')} ({seasons.length})
          </h4>
          <form onSubmit={handleAddSeason} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              required
              placeholder={t('settings.seasonCode')}
              value={newSeason.seasonCode}
              onChange={(e) => setNewSeason({ ...newSeason, seasonCode: e.target.value })}
              className="border border-slate-300 rounded px-2.5 py-1.5 font-mono"
            />
            <input
              type="text"
              placeholder={t('settings.seasonMonths')}
              value={newSeason.startMonth}
              onChange={(e) => setNewSeason({ ...newSeason, startMonth: e.target.value })}
              className="border border-slate-300 rounded px-2.5 py-1.5"
            />
            <MultilingualInput
              defaultTypingMode="en"
              showTypingSwitcher={false}
              required
              placeholder={t('settings.seasonNameEn')}
              value={newSeason.seasonName}
              onValueChange={(val) => setNewSeason({ ...newSeason, seasonName: val })}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
            />
            <MultilingualInput
              defaultTypingMode="tanglish"
              placeholder={t('settings.seasonNameTa')}
              value={newSeason.seasonNameTa}
              onValueChange={(val) => setNewSeason({ ...newSeason, seasonNameTa: val })}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
            />
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 font-medium text-white bg-emerald-900 rounded hover:bg-emerald-800"
            >
              {t('settings.addSeason')}
            </button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border border-slate-200">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="p-2.5">{t('settings.seasonCode')}</th>
                  <th className="p-2.5">{t('common.season')}</th>
                  <th className="p-2.5">{t('settings.seasonMonths')}</th>
                  <th className="p-2.5">{t('common.status')}</th>
                  <th className="p-2.5 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {seasons.map((s) => (
                  <tr key={s.id}>
                    <td className="p-2.5 font-mono">{s.seasonCode}</td>
                    <td className="p-2.5 font-medium">
                      {formatSeasonOption(s.seasonName, language, bilingualEnabled, s.seasonNameTa)}
                    </td>
                    <td className="p-2.5 text-slate-600">
                      {s.startMonth || '—'} {s.endMonth ? `– ${s.endMonth}` : ''}
                    </td>
                    <td className="p-2.5">
                      <StatusText status={s.status} />
                    </td>
                    <td className="p-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRemoveSeason(s.id, `${s.seasonCode} - ${s.seasonName}`)
                        }
                        className="text-red-600 hover:underline"
                      >
                        {t('btn.remove')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
