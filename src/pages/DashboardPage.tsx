import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ArrowUpRight, Info } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { formatDateDisplay, formatINR, isRenewalDue } from '../utils/paccsUtils';
import {
  formatCropOption,
  formatSeasonOption,
  formatStatusLabel,
} from '../i18n/translations';
import { StatusText } from '../components/StatusText';

export function DashboardPage() {
  const {
    loadingData,
    members,
    landRecords,
    cultivationRecords,
    loanApplications,
    loanIssues,
    crops,
    seasons,
  } = useData();
  const { language, bilingualEnabled, t, formatName } = useLanguage();

  const [fyFilter, setFyFilter] = useState('All');
  const [cropFilter, setCropFilter] = useState('All');
  const [seasonFilter, setSeasonFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const fyOptions = useMemo(() => {
    const set = new Set<string>();
    loanApplications.forEach((a) => a.financialYear && set.add(a.financialYear));
    cultivationRecords.forEach((c) => c.financialYear && set.add(c.financialYear));
    return ['All', ...Array.from(set).sort().reverse()];
  }, [loanApplications, cultivationRecords]);

  const filteredApps = useMemo(() => {
    return loanApplications.filter((a) => {
      if (fyFilter !== 'All' && a.financialYear !== fyFilter) return false;
      if (cropFilter !== 'All' && a.cropName !== cropFilter) return false;
      if (seasonFilter !== 'All' && a.seasonName !== seasonFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      return true;
    });
  }, [loanApplications, fyFilter, cropFilter, seasonFilter, statusFilter]);

  const filteredIssues = useMemo(() => {
    return loanIssues.filter((i) => {
      if (fyFilter !== 'All' && i.financialYear !== fyFilter) return false;
      if (cropFilter !== 'All' && i.cropName !== cropFilter) return false;
      if (seasonFilter !== 'All' && i.seasonName !== seasonFilter) return false;
      return true;
    });
  }, [loanIssues, fyFilter, cropFilter, seasonFilter]);

  const filteredCultivations = useMemo(() => {
    return cultivationRecords.filter((c) => {
      if (fyFilter !== 'All' && c.financialYear !== fyFilter) return false;
      if (cropFilter !== 'All' && c.cropName !== cropFilter) return false;
      if (seasonFilter !== 'All' && c.seasonName !== seasonFilter) return false;
      return true;
    });
  }, [cultivationRecords, fyFilter, cropFilter, seasonFilter]);

  const metrics = useMemo(() => {
    const activeMembers = members.filter((m) => m.membershipStatus === 'Active').length;
    const pendingApps = filteredApps.filter((a) =>
      ['Draft', 'Submitted', 'Under Verification'].includes(a.status)
    ).length;
    const approvedLoans = filteredApps.filter((a) =>
      ['Approved', 'Sanctioned', 'Issued'].includes(a.status)
    ).length;
    const rejectedApps = filteredApps.filter((a) => a.status === 'Rejected').length;
    const totalIssuedAmount = filteredIssues
      .filter((i) => i.loanStatus !== 'Cancelled')
      .reduce((acc, i) => acc + (i.issuedAmount || 0), 0);
    const renewalDueList = filteredIssues.filter(
      (i) => i.loanStatus === 'Active' && isRenewalDue(i.renewalDate, 45)
    );

    return {
      totalMembers: members.length,
      activeMembers,
      totalLandRecords: landRecords.length,
      totalCultivations: filteredCultivations.length,
      totalApplications: filteredApps.length,
      pendingApps,
      approvedLoans,
      loansIssued: filteredIssues.length,
      totalIssuedAmount,
      renewalDueCount: renewalDueList.length,
      renewalDueList,
      rejectedApps,
    };
  }, [members, landRecords, filteredCultivations, filteredApps, filteredIssues]);

  const statusChartData = useMemo(() => {
    const statuses = ['Draft', 'Submitted', 'Under Verification', 'Approved', 'Sanctioned', 'Issued', 'Rejected'];
    return statuses.map((st) => ({
      status: st,
      statusLabel: formatStatusLabel(st, language, false),
      count: filteredApps.filter((a) => a.status === st).length,
    }));
  }, [filteredApps, language]);

  const cropChartData = useMemo(() => {
    const map = new Map<string, number>();
    filteredIssues.forEach((i) => {
      const key = i.cropName || 'Other';
      map.set(key, (map.get(key) || 0) + (i.issuedAmount || 0));
    });
    if (map.size === 0) {
      filteredApps.forEach((a) => {
        const key = a.cropName || 'Other';
        map.set(key, (map.get(key) || 0) + (a.requestedLoanAmount || 0));
      });
    }
    return Array.from(map.entries()).map(([crop, amount]) => ({
      crop,
      cropLabel: formatCropOption(crop, language, false),
      amount,
    }));
  }, [filteredIssues, filteredApps, language]);

  const hasDemoData = members.some((m) => m.isDemoData) || loanApplications.some((a) => a.isDemoData);

  if (loadingData) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const kpiCards = [
    { label: t('dash.totalMembers'), value: metrics.totalMembers, to: '/members' },
    { label: t('dash.activeMembers'), value: metrics.activeMembers, to: '/members' },
    { label: t('dash.totalLandRecords'), value: metrics.totalLandRecords, to: '/land-records' },
    { label: t('dash.totalCultivation'), value: metrics.totalCultivations, to: '/cultivation' },
    { label: t('dash.totalApplications'), value: metrics.totalApplications, to: '/loan-applications' },
    { label: t('dash.pendingApplications'), value: metrics.pendingApps, to: '/loan-sanction', tone: 'amber' },
    { label: t('dash.approvedLoans'), value: metrics.approvedLoans, to: '/loan-sanction', tone: 'emerald' },
    { label: t('dash.loansIssued'), value: metrics.loansIssued, to: '/loan-issue', tone: 'emerald' },
    { label: t('dash.issuedAmount'), value: formatINR(metrics.totalIssuedAmount), to: '/loan-issue', wide: true },
    { label: t('dash.dueRenewals'), value: metrics.renewalDueCount, to: '/loan-renewal', tone: metrics.renewalDueCount > 0 ? 'amber' : undefined },
    { label: t('dash.rejectedApplications'), value: metrics.rejectedApps, to: '/loan-applications', tone: metrics.rejectedApps > 0 ? 'red' : undefined },
  ];

  return (
    <div className="space-y-6">
      {hasDemoData && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p>{t('dash.demoBanner')}</p>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[160px] flex-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">{t('common.financialYear')}</label>
          <select
            value={fyFilter}
            onChange={(e) => setFyFilter(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
          >
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>{fy === 'All' ? t('loan.allFy') : fy}</option>
            ))}
          </select>
        </div>
        <div className="min-w-[160px] flex-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">{t('common.crop')}</label>
          <select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
          >
            <option value="All">{t('dash.allCrops')}</option>
            {crops.map((c) => (
              <option key={c.id} value={c.cropName}>
                {formatCropOption(c.cropName, language, bilingualEnabled, c.cropNameTa)}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[160px] flex-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">{t('common.season')}</label>
          <select
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
          >
            <option value="All">{t('cult.allSeasons')}</option>
            {seasons.map((s) => (
              <option key={s.id} value={s.seasonName}>
                {formatSeasonOption(s.seasonName, language, bilingualEnabled, s.seasonNameTa)}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[160px] flex-1">
          <label className="block text-xs font-medium text-slate-600 mb-1">{t('common.status')}</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/25"
          >
            <option value="All">{t('dash.allStatuses')}</option>
            {['Draft', 'Submitted', 'Under Verification', 'Approved', 'Sanctioned', 'Issued', 'Rejected', 'Cancelled'].map((st) => (
              <option key={st} value={st}>{formatStatusLabel(st, language, bilingualEnabled)}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            setFyFilter('All');
            setCropFilter('All');
            setSeasonFilter('All');
            setStatusFilter('All');
          }}
          className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
        >
          {t('btn.resetFilters')}
        </button>
      </div>

      {/* 11 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <Link
            key={card.label}
            to={card.to}
            className={`bg-white border border-slate-200 rounded-xl p-4 hover:border-emerald-700/40 transition-colors flex flex-col justify-between ${
              card.wide ? 'sm:col-span-2' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">{card.label}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div
              className={`mt-2 text-2xl font-bold tabular-nums font-mono ${
                card.tone === 'emerald'
                  ? 'text-emerald-900'
                  : card.tone === 'amber'
                    ? 'text-amber-700'
                    : card.tone === 'red'
                      ? 'text-red-700'
                      : 'text-slate-900'
              }`}
            >
              {card.value}
            </div>
          </Link>
        ))}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t('dash.statusBreakdown')}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="statusLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f5132" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            {t('dash.cropDistribution')}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cropChartData} margin={{ top: 8, right: 16, left: 10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="cropLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip formatter={(val) => formatINR(Number(val ?? 0))} />
                <Bar dataKey="amount" fill="#1e293b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Applications & Renewal Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t('dash.recentApps')}</h3>
            <Link to="/loan-applications" className="text-xs font-medium text-emerald-800 hover:underline">
              {t('dash.viewAll')}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{t('loan.appNo')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('guar.borrower')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('common.crop')} / {t('common.season')}</th>
                  <th className="px-4 py-2.5 font-semibold text-right">{t('loan.requestedAmt')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('common.status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.slice(0, 6).map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-800">{app.applicationNumber}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{formatName(app.memberName, app.memberNameTa)}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatCropOption(app.cropName, language, bilingualEnabled, app.cropNameTa)} · {formatSeasonOption(app.seasonName, language, bilingualEnabled, app.seasonNameTa)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(app.requestedLoanAmount)}</td>
                    <td className="px-4 py-2.5"><StatusText status={app.status} /></td>
                  </tr>
                ))}
                {filteredApps.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      {t('dash.noAppsFilter')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">{t('dash.renewalWatchlist')}</h3>
            <Link to="/loan-renewal" className="text-xs font-medium text-emerald-800 hover:underline">
              {t('dash.manageRenewals')}
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">{t('loan.loanAccountNo')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('guar.borrower')}</th>
                  <th className="px-4 py-2.5 font-semibold">{t('loan.renewalDate')}</th>
                  <th className="px-4 py-2.5 font-semibold text-right">{t('loan.issuedAmt')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.renewalDueList.slice(0, 6).map((iss) => (
                  <tr key={iss.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-slate-800">{iss.loanAccountNumber}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{formatName(iss.memberName, iss.memberNameTa)}</td>
                    <td className="px-4 py-2.5 font-mono text-amber-700 font-medium">{formatDateDisplay(iss.renewalDate)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatINR(iss.issuedAmount)}</td>
                  </tr>
                ))}
                {metrics.renewalDueList.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                      {t('dash.noRenewalsDue')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

