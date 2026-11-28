import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check, Search, MapPin, Languages, Loader2 } from 'lucide-react';
import {
  LocationDistrict,
  LocationTaluk,
  LocationVillage,
} from '../types/paccs';
import {
  composePostalAddressString,
  composePostalAddressStringTa,
  fetchDistricts,
  fetchTaluks,
  fetchVillages,
  formatAdministrativeAddressEn,
  formatAdministrativeAddressTa,
  resolveLocationNames,
} from '../services/locationService';
import { useLanguage } from '../context/LanguageContext';
import { formatBilingualOption, matchesMultilingualSearch } from '../utils/tanglishTransliterator';
import { MultilingualInput } from './MultilingualInput';

export interface TamilNaduAddressValue {
  stateName?: string;
  districtId?: string;
  district: string;
  districtNameTa?: string;
  talukId?: string;
  taluk: string;
  talukNameTa?: string;
  villageId?: string;
  village: string;
  villageNameTa?: string;
  doorNumber?: string;
  streetName?: string;
  streetNameTa?: string;
  postOffice?: string;
  postOfficeTa?: string;
  pinCode?: string;
  address?: string;
  addressTa?: string;
}

interface DropdownOption {
  id: string;
  labelEn: string;
  labelTa: string;
  meta?: string;
}

function SearchableLocationDropdown({
  label,
  placeholder,
  required,
  disabled,
  compact,
  valueId,
  valueDisplayEn,
  valueDisplayTa,
  options,
  loading,
  searchTerm,
  onSearchTermChange,
  onSelect,
  totalCount,
  onLoadMore,
  loadingMore,
}: {
  label: string;
  placeholder: string;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
  valueId?: string;
  valueDisplayEn?: string;
  valueDisplayTa?: string;
  options: DropdownOption[];
  loading?: boolean;
  searchTerm: string;
  onSearchTermChange: (val: string) => void;
  onSelect: (id: string) => void;
  totalCount?: number;
  onLoadMore?: () => void;
  loadingMore?: boolean;
}) {
  const { language, bilingualEnabled, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(id);
    }
  }, [open]);

  const displayText =
    valueDisplayEn || valueDisplayTa
      ? formatBilingualOption({
          en: valueDisplayEn,
          ta: valueDisplayTa,
          language,
          bilingualEnabled,
        })
      : '';

  return (
    <div ref={containerRef} className="relative">
      <label className={`block font-medium text-slate-700 mb-1 ${compact ? 'text-[11px]' : 'text-xs'}`}>
        {label} {required ? '*' : ''}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 text-left border rounded-lg bg-white transition-colors disabled:bg-slate-100 disabled:text-slate-400 ${
          compact ? 'text-xs px-2.5 py-1.5' : 'text-sm px-3 py-2'
        } ${
          open ? 'border-emerald-700 ring-2 ring-emerald-700/20' : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <span className={`truncate ${displayText ? 'text-slate-900' : 'text-slate-400'}`}>
          {displayText || placeholder}
        </span>
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 text-emerald-700 animate-spin shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
      </button>

      {open && !disabled && (
        <div className="absolute z-40 mt-1 w-full min-w-[240px] bg-white border border-slate-300 rounded-lg shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-200 bg-slate-50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchTermChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setOpen(false);
                  }
                }}
                placeholder={t('addr.searchPrompt')}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {loading && options.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                {t('addr.loadingRecords')}
              </div>
            ) : options.length === 0 ? (
              <div className="px-3 py-4 text-xs text-slate-500 text-center">
                {t('addr.noMatch')}
              </div>
            ) : (
              options.map((opt) => {
                const selected =
                  Boolean(valueId && opt.id === valueId) ||
                  (!valueId && Boolean(valueDisplayEn) && opt.labelEn.toLowerCase() === valueDisplayEn?.toLowerCase());
                const primaryLabel = language === 'ta' && opt.labelTa ? opt.labelTa : opt.labelEn;
                const secondaryLabel =
                  bilingualEnabled && opt.labelTa && opt.labelTa !== opt.labelEn
                    ? language === 'ta'
                      ? opt.labelEn
                      : opt.labelTa
                    : '';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onSelect(opt.id);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 ${
                      selected ? 'bg-emerald-50/90 text-emerald-950 font-medium' : 'text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block truncate font-medium">{primaryLabel}</span>
                      {secondaryLabel && (
                        <span className="block truncate text-[11px] text-slate-500">
                          {secondaryLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.meta && (
                        <span className="text-[10px] font-mono text-slate-400">{opt.meta}</span>
                      )}
                      {selected && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {totalCount !== undefined && options.length < totalCount && onLoadMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="w-full px-3 py-2 text-[11px] font-medium text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-t border-emerald-200 flex items-center justify-center gap-1.5"
            >
              {loadingMore && <Loader2 className="w-3 h-3 animate-spin" />}
              {t('addr.loadMore', { count: options.length, total: totalCount })}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function TamilNaduAddressFields({
  value,
  onChange,
  showPostalFields = true,
  compact = false,
  required = true,
  disabled = false,
  showPreview = true,
  title,
}: {
  value: TamilNaduAddressValue;
  onChange: (next: TamilNaduAddressValue) => void;
  showPostalFields?: boolean;
  compact?: boolean;
  required?: boolean;
  disabled?: boolean;
  showPreview?: boolean;
  title?: string;
}) {
  const { language, t } = useLanguage();
  const [districts, setDistricts] = useState<LocationDistrict[]>([]);
  const [taluks, setTaluks] = useState<LocationTaluk[]>([]);
  const [villages, setVillages] = useState<LocationVillage[]>([]);
  const [villagesTotal, setVillagesTotal] = useState(0);
  const [villagesPage, setVillagesPage] = useState(1);

  const [distSearch, setDistSearch] = useState('');
  const [talukSearch, setTalukSearch] = useState('');
  const [villageSearch, setVillageSearch] = useState('');
  const [debouncedVillageSearch, setDebouncedVillageSearch] = useState('');

  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingTaluks, setLoadingTaluks] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);
  const [loadingMoreVillages, setLoadingMoreVillages] = useState(false);

  const [previewLang, setPreviewLang] = useState<'en' | 'ta'>(language === 'ta' ? 'ta' : 'en');
  const resolvedRef = useRef<string>('');

  useEffect(() => {
    setPreviewLang(language === 'ta' ? 'ta' : 'en');
  }, [language]);

  // Load Tamil Nadu Districts (38) once
  useEffect(() => {
    let cancelled = false;
    setLoadingDistricts(true);
    fetchDistricts()
      .then((list) => {
        if (!cancelled) setDistricts(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Resolve legacy text district/taluk/village records that lack IDs
  useEffect(() => {
    const hasNames = Boolean(value.district || value.taluk || value.village);
    const missingIds = !value.districtId || (Boolean(value.taluk) && !value.talukId) || (Boolean(value.village) && !value.villageId);
    const key = `${value.district}|${value.taluk}|${value.village}|${value.districtId || ''}|${value.talukId || ''}|${value.villageId || ''}`;
    if (!hasNames || !missingIds || resolvedRef.current === key) return;

    resolvedRef.current = key;
    let cancelled = false;
    resolveLocationNames({
      district: value.districtId || value.district,
      taluk: value.talukId || value.taluk,
      village: value.villageId || value.village,
    })
      .then((res) => {
        if (cancelled) return;
        const next: TamilNaduAddressValue = {
          ...value,
          stateName: value.stateName || 'Tamil Nadu',
        };
        let changed = false;
        if (res.district && (!value.districtId || !value.districtNameTa)) {
          next.districtId = res.district.id;
          next.district = res.district.districtNameEn;
          next.districtNameTa = res.district.districtNameTa;
          changed = true;
        }
        if (res.taluk && (!value.talukId || !value.talukNameTa)) {
          next.talukId = res.taluk.id;
          next.taluk = res.taluk.talukNameEn;
          next.talukNameTa = res.taluk.talukNameTa;
          changed = true;
        }
        if (res.village && (!value.villageId || !value.villageNameTa)) {
          next.villageId = res.village.id;
          next.village = res.village.villageNameEn;
          next.villageNameTa = res.village.villageNameTa;
          if (!next.pinCode && res.village.pincode) next.pinCode = res.village.pincode;
          changed = true;
        }
        if (changed) onChange(next);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [value, onChange]);

  // Fetch Taluks for selected District
  useEffect(() => {
    if (!value.districtId) {
      setTaluks([]);
      return;
    }
    let cancelled = false;
    setLoadingTaluks(true);
    fetchTaluks({ districtId: value.districtId })
      .then((res) => {
        if (!cancelled) setTaluks(res.items);
      })
      .catch(() => {
        if (!cancelled) setTaluks([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingTaluks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [value.districtId]);

  // Debounce village search
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedVillageSearch(villageSearch);
      setVillagesPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [villageSearch]);

  // Fetch Paginated Villages for selected Taluk + search query
  useEffect(() => {
    if (!value.talukId) {
      setVillages([]);
      setVillagesTotal(0);
      return;
    }
    let cancelled = false;
    setLoadingVillages(true);
    fetchVillages({
      talukId: value.talukId,
      districtId: value.districtId,
      search: debouncedVillageSearch,
      page: 1,
      pageSize: 50,
    })
      .then((res) => {
        if (!cancelled) {
          setVillages(res.items);
          setVillagesTotal(res.total);
          setVillagesPage(1);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVillages([]);
          setVillagesTotal(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVillages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [value.talukId, value.districtId, debouncedVillageSearch]);

  const handleLoadMoreVillages = async () => {
    if (!value.talukId || loadingMoreVillages) return;
    const nextPage = villagesPage + 1;
    setLoadingMoreVillages(true);
    try {
      const res = await fetchVillages({
        talukId: value.talukId,
        districtId: value.districtId,
        search: debouncedVillageSearch,
        page: nextPage,
        pageSize: 50,
      });
      setVillages((prev) => {
        const ids = new Set(prev.map((v) => v.id));
        const merged = [...prev];
        for (const item of res.items) {
          if (!ids.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setVillagesTotal(res.total);
      setVillagesPage(nextPage);
    } finally {
      setLoadingMoreVillages(false);
    }
  };

  const filteredDistrictOptions: DropdownOption[] = useMemo(() => {
    const q = distSearch.trim();
    return districts
      .filter((d) =>
        matchesMultilingualSearch(q, d.districtNameEn, d.districtNameTa, d.districtCode)
      )
      .map((d) => ({
        id: d.id,
        labelEn: d.districtNameEn,
        labelTa: d.districtNameTa,
        meta: d.districtCode,
      }));
  }, [districts, distSearch]);

  const filteredTalukOptions: DropdownOption[] = useMemo(() => {
    const q = talukSearch.trim();
    return taluks
      .filter((tl) =>
        matchesMultilingualSearch(q, tl.talukNameEn, tl.talukNameTa, tl.talukCode)
      )
      .map((tl) => ({
        id: tl.id,
        labelEn: tl.talukNameEn,
        labelTa: tl.talukNameTa,
        meta: tl.talukCode,
      }));
  }, [taluks, talukSearch]);

  const villageOptions: DropdownOption[] = useMemo(() => {
    return villages.map((v) => ({
      id: v.id,
      labelEn: v.villageNameEn,
      labelTa: v.villageNameTa,
      meta: v.pincode || v.villageCode,
    }));
  }, [villages]);

  const syncCompositeAddress = (next: TamilNaduAddressValue): TamilNaduAddressValue => {
    if (!showPostalFields) return next;
    const composedEn = composePostalAddressString(next);
    const composedTa = composePostalAddressStringTa(next);
    return {
      ...next,
      address: composedEn || next.address || '',
      addressTa: composedTa || next.addressTa || '',
    };
  };

  const handleSelectDistrict = (districtId: string) => {
    const d = districts.find((x) => x.id === districtId);
    if (!d) return;
    setTalukSearch('');
    setVillageSearch('');
    setDebouncedVillageSearch('');
    const next: TamilNaduAddressValue = {
      ...value,
      stateName: 'Tamil Nadu',
      districtId: d.id,
      district: d.districtNameEn,
      districtNameTa: d.districtNameTa,
      // Clear Taluk & Village on District change
      talukId: '',
      taluk: '',
      talukNameTa: '',
      villageId: '',
      village: '',
      villageNameTa: '',
    };
    onChange(syncCompositeAddress(next));
  };

  const handleSelectTaluk = (talukId: string) => {
    const tl = taluks.find((x) => x.id === talukId);
    if (!tl) return;
    setVillageSearch('');
    setDebouncedVillageSearch('');
    const next: TamilNaduAddressValue = {
      ...value,
      stateName: 'Tamil Nadu',
      talukId: tl.id,
      taluk: tl.talukNameEn,
      talukNameTa: tl.talukNameTa,
      // Clear Village on Taluk change
      villageId: '',
      village: '',
      villageNameTa: '',
    };
    onChange(syncCompositeAddress(next));
  };

  const handleSelectVillage = (villageId: string) => {
    const v = villages.find((x) => x.id === villageId);
    if (!v) return;
    const next: TamilNaduAddressValue = {
      ...value,
      stateName: 'Tamil Nadu',
      villageId: v.id,
      village: v.villageNameEn,
      villageNameTa: v.villageNameTa,
      pinCode: v.pincode || value.pinCode || '',
    };
    onChange(syncCompositeAddress(next));
  };

  const updatePostalField = (
    field: 'doorNumber' | 'streetName' | 'streetNameTa' | 'postOffice' | 'postOfficeTa' | 'pinCode' | 'address' | 'addressTa',
    fieldVal: string
  ) => {
    const next: TamilNaduAddressValue = {
      ...value,
      [field]: fieldVal,
    };
    if (field !== 'address' && field !== 'addressTa') {
      next.address = composePostalAddressString(next);
      next.addressTa = composePostalAddressStringTa(next);
    }
    onChange(next);
  };

  const formattedEn = formatAdministrativeAddressEn({
    village: value.village,
    taluk: value.taluk,
    district: value.district,
    stateName: value.stateName || 'Tamil Nadu',
  });
  const formattedTa = formatAdministrativeAddressTa({
    villageNameTa: value.villageNameTa,
    talukNameTa: value.talukNameTa,
    districtNameTa: value.districtNameTa,
    village: value.village,
    taluk: value.taluk,
    district: value.district,
  });

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {title && (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <MapPin className="w-3.5 h-3.5 text-emerald-800" />
          <span>{title}</span>
        </div>
      )}

      <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}`}>
        <div>
          <label className={`block font-medium text-slate-700 mb-1 ${compact ? 'text-[11px]' : 'text-xs'}`}>
            {t('addr.state')}
          </label>
          <input
            type="text"
            readOnly
            value={language === 'ta' ? 'தமிழ்நாடு (Tamil Nadu)' : value.stateName || 'Tamil Nadu'}
            className={`w-full border border-slate-200 rounded-lg bg-slate-100 text-slate-700 font-medium ${
              compact ? 'text-xs px-2.5 py-1.5' : 'text-sm px-3 py-2'
            }`}
          />
        </div>

        <SearchableLocationDropdown
          label={t('addr.district')}
          placeholder={t('addr.selectDistrict')}
          required={required}
          disabled={disabled}
          compact={compact}
          valueId={value.districtId}
          valueDisplayEn={value.district}
          valueDisplayTa={value.districtNameTa}
          options={filteredDistrictOptions}
          loading={loadingDistricts}
          searchTerm={distSearch}
          onSearchTermChange={setDistSearch}
          onSelect={handleSelectDistrict}
        />

        <SearchableLocationDropdown
          label={t('addr.taluk')}
          placeholder={value.districtId || value.district ? t('addr.selectTaluk') : t('addr.selectDistrictFirst')}
          required={required}
          disabled={disabled || !value.districtId}
          compact={compact}
          valueId={value.talukId}
          valueDisplayEn={value.taluk}
          valueDisplayTa={value.talukNameTa}
          options={filteredTalukOptions}
          loading={loadingTaluks}
          searchTerm={talukSearch}
          onSearchTermChange={setTalukSearch}
          onSelect={handleSelectTaluk}
        />

        <SearchableLocationDropdown
          label={t('addr.village')}
          placeholder={value.talukId ? t('addr.selectVillage') : t('addr.selectTalukFirst')}
          required={required}
          disabled={disabled || !value.talukId}
          compact={compact}
          valueId={value.villageId}
          valueDisplayEn={value.village}
          valueDisplayTa={value.villageNameTa}
          options={villageOptions}
          loading={loadingVillages}
          searchTerm={villageSearch}
          onSearchTermChange={setVillageSearch}
          onSelect={handleSelectVillage}
          totalCount={villagesTotal}
          onLoadMore={() => void handleLoadMoreVillages()}
          loadingMore={loadingMoreVillages}
        />
      </div>

      {showPreview && (value.district || value.taluk || value.village) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-emerald-800 block">
              {previewLang === 'en' ? t('addr.previewEn') : t('addr.previewTa')}
            </span>
            <strong className="text-slate-900 break-words">
              {previewLang === 'en' ? formattedEn : formattedTa}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setPreviewLang((p) => (p === 'en' ? 'ta' : 'en'))}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 shrink-0"
          >
            <Languages className="w-3 h-3" />
            {previewLang === 'en' ? 'தமிழ்' : 'English'}
          </button>
        </div>
      )}

      {showPostalFields && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t('members.doorNo')}</label>
            <input
              type="text"
              disabled={disabled}
              maxLength={60}
              value={value.doorNumber || ''}
              onChange={(e) => updatePostalField('doorNumber', e.target.value)}
              placeholder="e.g. 4/112"
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{t('common.pincode')}</label>
            <input
              type="text"
              disabled={disabled}
              maxLength={10}
              value={value.pinCode || ''}
              onChange={(e) => updatePostalField('pinCode', e.target.value)}
              placeholder="642001"
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
            />
          </div>
          <MultilingualInput
            label={t('members.streetEn')}
            defaultTypingMode="en"
            disabled={disabled}
            maxLength={160}
            value={value.streetName || ''}
            onValueChange={(val) => updatePostalField('streetName', val)}
            placeholder="e.g. Mariamman Kovil St"
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
          />
          <MultilingualInput
            label={t('members.streetTa')}
            defaultTypingMode="tanglish"
            disabled={disabled}
            maxLength={160}
            value={value.streetNameTa || ''}
            onValueChange={(val) => updatePostalField('streetNameTa', val)}
            placeholder="எ.கா. மாரியம்மன் கோவில் தெரு"
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
          />
          <MultilingualInput
            label={t('members.postOfficeEn')}
            defaultTypingMode="en"
            disabled={disabled}
            maxLength={120}
            value={value.postOffice || ''}
            onValueChange={(val) => updatePostalField('postOffice', val)}
            placeholder="e.g. Pollachi HO"
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
          />
          <MultilingualInput
            label={t('members.postOfficeTa')}
            defaultTypingMode="tanglish"
            disabled={disabled}
            maxLength={120}
            value={value.postOfficeTa || ''}
            onValueChange={(val) => updatePostalField('postOfficeTa', val)}
            placeholder="எ.கா. பொள்ளாச்சி அஞ்சல்"
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
          />
          <div className="sm:col-span-2">
            <MultilingualInput
              label={t('members.addressEn')}
              defaultTypingMode="en"
              disabled={disabled}
              maxLength={300}
              value={value.address || ''}
              onValueChange={(val) => updatePostalField('address', val)}
              placeholder="Door No, Street, Post Office, Village, Taluk, District, Tamil Nadu - PIN"
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <MultilingualInput
              label={t('members.addressTa')}
              defaultTypingMode="tanglish"
              disabled={disabled}
              maxLength={300}
              value={value.addressTa || ''}
              onValueChange={(val) => updatePostalField('addressTa', val)}
              placeholder="கதவு எண், தெரு, அஞ்சல், கிராமம், வட்டம், மாவட்டம், தமிழ்நாடு"
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>
      )}
    </div>
  );
}
