import React, { useMemo, useState } from 'react';
import { Search, X, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { maskSensitiveValue } from '../utils/paccsUtils';
import { matchesMultilingualSearch } from '../utils/tanglishTransliterator';
import { formatCropOption, formatSeasonOption, formatStatusLabel } from '../i18n/translations';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const [queryText, setQueryText] = useState('');
  const navigate = useNavigate();
  const { members, landRecords, guarantors, loanApplications, loanIssues } = useData();
  const { language, bilingualEnabled, t, formatName } = useLanguage();

  const results = useMemo(() => {
    const q = queryText.trim();
    if (!q) return { members: [], lands: [], guarantors: [], apps: [], issues: [] };

    return {
      members: members
        .filter((m) =>
          matchesMultilingualSearch(
            q,
            m.memberNumber,
            m.memberName,
            m.memberNameTa,
            m.fatherOrHusbandName,
            m.fatherOrHusbandNameTa,
            m.village,
            m.villageNameTa,
            m.taluk,
            m.district,
            m.mobileNumber,
            m.aadhaarNumber
          )
        )
        .slice(0, 5),
      lands: landRecords
        .filter((l) =>
          matchesMultilingualSearch(
            q,
            l.surveyNumber,
            l.subdivisionNumber,
            l.pattaNumber,
            l.memberName,
            l.memberNameTa,
            l.memberNumber,
            l.village,
            l.villageNameTa
          )
        )
        .slice(0, 5),
      guarantors: guarantors
        .filter((g) =>
          matchesMultilingualSearch(
            q,
            g.guarantorNumber,
            g.guarantorName,
            g.guarantorNameTa,
            g.mobileNumber,
            g.village,
            g.villageNameTa
          )
        )
        .slice(0, 5),
      apps: loanApplications
        .filter((a) =>
          matchesMultilingualSearch(
            q,
            a.applicationNumber,
            a.memberName,
            a.memberNameTa,
            a.memberNumber,
            a.cropName,
            a.cropNameTa,
            a.loanAccountNumber
          )
        )
        .slice(0, 5),
      issues: loanIssues
        .filter((i) =>
          matchesMultilingualSearch(
            q,
            i.loanAccountNumber,
            i.memberName,
            i.memberNameTa,
            i.memberNumber,
            i.cropName,
            i.cropNameTa
          )
        )
        .slice(0, 5),
    };
  }, [queryText, members, landRecords, guarantors, loanApplications, loanIssues]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  const hasAny =
    results.members.length +
      results.lands.length +
      results.guarantors.length +
      results.apps.length +
      results.issues.length >
    0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 pt-16 p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full shadow-xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('search.placeholder')}
            className="flex-1 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded"
            aria-label="Close global search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4 space-y-4">
          {!queryText.trim() && (
            <p className="text-sm text-slate-500 text-center py-6">
              {t('search.empty')}
            </p>
          )}

          {queryText.trim() && !hasAny && (
            <p className="text-sm text-slate-500 text-center py-6">
              {t('search.noMatches')} ("{queryText}")
            </p>
          )}

          {results.members.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">{t('search.members')}</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {results.members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => go(`/members?search=${encodeURIComponent(m.memberNumber)}`)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs text-emerald-800 font-medium mr-2">{m.memberNumber}</span>
                      <span className="font-medium text-slate-900">{formatName(m.memberName, m.memberNameTa)}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        · {language === 'ta' && m.villageNameTa ? m.villageNameTa : m.village} · {m.mobileNumber} · {maskSensitiveValue(m.aadhaarNumber)}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.lands.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">{t('search.lands')}</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {results.lands.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => go(`/land-records?search=${encodeURIComponent(l.surveyNumber)}`)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs text-slate-800 font-medium mr-2">
                        SF {l.surveyNumber}{l.subdivisionNumber ? `/${l.subdivisionNumber}` : ''}
                      </span>
                      <span className="text-slate-900">{t('land.pattaNo')}: {l.pattaNumber}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        · {formatName(l.memberName, l.memberNameTa)} ({language === 'ta' && l.villageNameTa ? l.villageNameTa : l.village})
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.apps.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">{t('search.apps')}</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {results.apps.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => go(`/loan-applications?search=${encodeURIComponent(a.applicationNumber)}`)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs text-emerald-800 font-medium mr-2">{a.applicationNumber}</span>
                      <span className="font-medium text-slate-900">{formatName(a.memberName, a.memberNameTa)}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        · {formatCropOption(a.cropName, language, bilingualEnabled, a.cropNameTa)} ({formatSeasonOption(a.seasonName, language, bilingualEnabled, a.seasonNameTa)}) · {formatStatusLabel(a.status, language, bilingualEnabled)}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.issues.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">{t('search.issues')}</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {results.issues.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => go(`/loan-issue?search=${encodeURIComponent(i.loanAccountNumber)}`)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs text-emerald-800 font-medium mr-2">{i.loanAccountNumber}</span>
                      <span className="font-medium text-slate-900">{formatName(i.memberName, i.memberNameTa)}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        · {formatStatusLabel(i.loanStatus, language, bilingualEnabled)}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.guarantors.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">{t('search.guarantors')}</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {results.guarantors.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => go(`/guarantors?search=${encodeURIComponent(g.guarantorNumber)}`)}
                    className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 text-sm"
                  >
                    <div>
                      <span className="font-mono text-xs text-slate-800 font-medium mr-2">{g.guarantorNumber}</span>
                      <span className="font-medium text-slate-900">{formatName(g.guarantorName, g.guarantorNameTa)}</span>
                      <span className="text-xs text-slate-500 ml-2">· {g.mobileNumber}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
