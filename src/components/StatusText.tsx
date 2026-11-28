import React from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  ShieldCheck,
  Banknote,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatStatusLabel } from '../i18n/translations';

export function StatusText({ status }: { status: string }) {
  const { language, bilingualEnabled, t } = useLanguage();
  const s = status || '';
  const displayLabel =
    s === 'admin'
      ? t('role.admin')
      : s === 'staff'
        ? t('role.staff')
        : s === 'pending'
          ? t('role.pending')
          : formatStatusLabel(s, language, bilingualEnabled);

  if (['Active', 'Approved', 'Issued', 'Sanctioned', 'Renewed', 'admin'].includes(s)) {
    const Icon =
      s === 'Sanctioned'
        ? ShieldCheck
        : s === 'Issued'
          ? Banknote
          : CheckCircle2;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 whitespace-nowrap">
        <Icon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>{displayLabel}</span>
      </span>
    );
  }
  if (['Draft', 'Submitted', 'Under Verification', 'Applied', 'pending', 'staff'].includes(s)) {
    const Icon = s === 'Draft' ? FileText : Clock;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
        <Icon className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>{displayLabel}</span>
      </span>
    );
  }
  if (['Rejected', 'Cancelled', 'Suspended', 'Inactive', 'inactive', 'Closed'].includes(s)) {
    const Icon = s === 'Inactive' || s === 'inactive' || s === 'Closed' ? AlertCircle : XCircle;
    const color =
      s === 'Rejected' || s === 'Cancelled' || s === 'Suspended'
        ? 'text-red-700'
        : 'text-slate-600';
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{displayLabel}</span>
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-700">{displayLabel}</span>;
}
