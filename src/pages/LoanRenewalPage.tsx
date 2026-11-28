import React, { useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { LoanIssue } from '../types/paccs';
import { saveRecord } from '../services/paccsService';
import {
  addMonthsToIsoDate,
  formatDateDisplay,
  formatINR,
  generateSafeId,
  getCurrentFinancialYear,
  isRenewalDue,
} from '../utils/paccsUtils';
import { StatusText } from '../components/StatusText';

export function LoanRenewalPage() {
  const { loanIssues, loanRenewals, society } = useData();
  const { profile } = useAuth();
  const { notify } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [fyFilter, setFyFilter] = useState('All');
  const [dueOnly, setDueOnly] = useState(true);

  const [renewingIssue, setRenewingIssue] = useState<LoanIssue | null>(null);
  const [renewalAppDate, setRenewalAppDate] = useState(new Date().toISOString().slice(0, 10));
  const [renewalApprovalDate, setRenewalApprovalDate] = useState(new Date().toISOString().slice(0, 10));
  const [newRenewalDate, setNewRenewalDate] = useState('');
  const [renewedAmount, setRenewedAmount] = useState<number>(0);
  const [financialYear, setFinancialYear] = useState(getCurrentFinancialYear());
  const [approvingOfficer, setApprovingOfficer] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const fyOptions = useMemo(() => {
    const s = new Set<string>();
    loanIssues.forEach((i) => i.financialYear && s.add(i.financialYear));
    return ['All', ...Array.from(s).sort().reverse()];
  }, [loanIssues]);

  const filteredIssues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return loanIssues.filter((i) => {
      if (i.loanStatus === 'Closed' || i.loanStatus === 'Cancelled') return false;
      if (dueOnly && !isRenewalDue(i.renewalDate, 60)) return false;
      if (fyFilter !== 'All' && i.financialYear !== fyFilter) return false;
      if (!q) return true;
      return (
        i.loanAccountNumber.toLowerCase().includes(q) ||
        (i.memberNumber || '').toLowerCase().includes(q) ||
        (i.memberName || '').toLowerCase().includes(q)
      );
    });
  }, [loanIssues, searchTerm, fyFilter, dueOnly]);

  const openRenewModal = (iss: LoanIssue) => {
    const today = new Date().toISOString().slice(0, 10);
    setRenewingIssue(iss);
    setRenewalAppDate(today);
    setRenewalApprovalDate(today);
    setNewRenewalDate(addMonthsToIsoDate(today, society?.defaultLoanPeriodMonths || 12));
    setRenewedAmount(iss.issuedAmount);
    setFinancialYear(getCurrentFinancialYear());
    setApprovingOfficer(profile?.displayName || 'Secretary');
    setRemarks('');
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingIssue || !profile) return;

    if (renewedAmount <= 0 || !newRenewalDate) {
      notify('Renewed amount and new renewal date are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const renewalId = generateSafeId('ren');

      // Append immutable history entry in loanRenewals
      const renewalPayload = {
        issueId: renewingIssue.id,
        sanctionId: renewingIssue.sanctionId,
        applicationId: renewingIssue.applicationId,
        loanAccountNumber: renewingIssue.loanAccountNumber,
        memberId: renewingIssue.memberId,
        memberNumber: renewingIssue.memberNumber || '',
        memberName: renewingIssue.memberName || '',
        financialYear,
        previousRenewalDate: renewingIssue.renewalDate || '',
        newRenewalDate,
        renewalApplicationDate: renewalAppDate,
        renewalApprovalDate,
        renewedAmount: Number(renewedAmount),
        status: 'Approved',
        approvingOfficer: approvingOfficer.trim(),
        remarks,
        createdAt: now,
        createdBy: profile.uid,
      };

      await saveRecord('loanRenewals', renewalId, renewalPayload, true, {
        recordLabel: `${renewingIssue.loanAccountNumber} (${renewingIssue.memberName})`,
        details: `Renewed for FY ${financialYear} (${formatINR(renewedAmount)}). Next renewal: ${newRenewalDate}`,
      });

      // Update active loanIssue renewalDate and status (automatically tracks field diffs)
      await saveRecord(
        'loanIssues',
        renewingIssue.id,
        {
          renewalDate: newRenewalDate,
          loanStatus: 'Renewed',
          remarks: remarks || renewingIssue.remarks || '',
          updatedAt: now,
        },
        false,
        { skipAudit: true }
      );

      notify(`Loan ${renewingIssue.loanAccountNumber} renewed until ${formatDateDisplay(newRenewalDate)}.`);
      setRenewingIssue(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Loan renewal failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Loan Account No, Member No, Name..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={fyFilter}
            onChange={(e) => setFyFilter(e.target.value)}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            {fyOptions.map((fy) => (
              <option key={fy} value={fy}>{fy === 'All' ? 'All FY' : fy}</option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={dueOnly}
              onChange={(e) => setDueOnly(e.target.checked)}
            />
            Show Due / Overdue Only (Next 60 Days)
          </label>
        </div>
      </div>

      {/* Loans Eligible for Renewal */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">
            Loans for Renewal ({filteredIssues.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Loan Account No</th>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">Crop / FY</th>
                <th className="px-4 py-3 font-semibold">Issue Date</th>
                <th className="px-4 py-3 font-semibold">Current Renewal Date</th>
                <th className="px-4 py-3 font-semibold text-right">Issued Amount</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredIssues.map((iss) => (
                <tr key={iss.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{iss.loanAccountNumber}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900 block">{iss.memberName}</span>
                    <span className="font-mono text-slate-500">{iss.memberNumber}</span>
                  </td>
                  <td className="px-4 py-3">{iss.cropName} · {iss.financialYear}</td>
                  <td className="px-4 py-3">{formatDateDisplay(iss.issueDate)}</td>
                  <td className="px-4 py-3 font-mono font-medium text-amber-800">{formatDateDisplay(iss.renewalDate)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(iss.issuedAmount)}</td>
                  <td className="px-4 py-3"><StatusText status={iss.loanStatus} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openRenewModal(iss)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Renew Loan
                    </button>
                  </td>
                </tr>
              ))}
              {filteredIssues.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No loans match the renewal criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Renewal History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">
            Preserved Loan Renewal History ({loanRenewals.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Loan Account No</th>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">FY</th>
                <th className="px-4 py-3 font-semibold">Previous Renewal</th>
                <th className="px-4 py-3 font-semibold">New Renewal Date</th>
                <th className="px-4 py-3 font-semibold text-right">Renewed Amount</th>
                <th className="px-4 py-3 font-semibold">Approving Officer</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loanRenewals.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{r.loanAccountNumber}</td>
                  <td className="px-4 py-3">{r.memberName} ({r.memberNumber})</td>
                  <td className="px-4 py-3 font-mono">{r.financialYear}</td>
                  <td className="px-4 py-3">{formatDateDisplay(r.previousRenewalDate)}</td>
                  <td className="px-4 py-3 font-medium">{formatDateDisplay(r.newRenewalDate)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(r.renewedAmount)}</td>
                  <td className="px-4 py-3">{r.approvingOfficer || '—'}</td>
                  <td className="px-4 py-3"><StatusText status={r.status} /></td>
                </tr>
              ))}
              {loanRenewals.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No prior renewal history recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Renewal Modal */}
      {renewingIssue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                Record KCC Loan Renewal — {renewingIssue.loanAccountNumber}
              </h3>
              <button type="button" onClick={() => setRenewingIssue(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRenewSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Renewal Application Date *</label>
                  <input type="date" required value={renewalAppDate} onChange={(e) => setRenewalAppDate(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Renewal Approval Date *</label>
                  <input type="date" required value={renewalApprovalDate} onChange={(e) => setRenewalApprovalDate(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">New Renewal Due Date *</label>
                  <input type="date" required value={newRenewalDate} onChange={(e) => setNewRenewalDate(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Financial Year *</label>
                  <input type="text" required value={financialYear} onChange={(e) => setFinancialYear(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Renewed Amount (INR) *</label>
                  <input type="number" min="1" required value={renewedAmount} onChange={(e) => setRenewedAmount(Number(e.target.value))} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Approving Officer</label>
                  <input type="text" value={approvingOfficer} onChange={(e) => setApprovingOfficer(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Remarks</label>
                  <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setRenewingIssue(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save Renewal Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
