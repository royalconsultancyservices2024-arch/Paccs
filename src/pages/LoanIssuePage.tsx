import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, Printer, Search, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { LoanIssue, LoanSanction } from '../types/paccs';
import { saveRecord } from '../services/paccsService';
import {
  formatDateDisplay,
  formatINR,
  generateSafeId,
  maskSensitiveValue,
} from '../utils/paccsUtils';
import { StatusText } from '../components/StatusText';
import { PrintDocPayload, PrintDocumentModal } from '../components/PrintDocumentModal';

export function LoanIssuePage() {
  const { loanSanctions, loanIssues, members, society } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const canIssue = isAdmin || Boolean(profile?.canIssueLoans);

  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [issuingSanction, setIssuingSanction] = useState<LoanSanction | null>(null);
  const [issuedAmount, setIssuedAmount] = useState<number>(0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dccbAccountNumber, setDccbAccountNumber] = useState('');
  const [paymentMode, setPaymentMode] = useState<LoanIssue['paymentMode']>('DCCB Account Transfer');
  const [transactionReference, setTransactionReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const [printPayload, setPrintPayload] = useState<PrintDocPayload | null>(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) setSearchTerm(q);
  }, [searchParams]);

  // Strictly eligible: Sanctioned loans that have NOT already been issued
  const readyForIssue = useMemo(() => {
    const issuedSanctionIds = new Set(loanIssues.map((i) => i.sanctionId));
    return loanSanctions.filter(
      (s) => s.status === 'Sanctioned' && !issuedSanctionIds.has(s.id)
    );
  }, [loanSanctions, loanIssues]);

  const filteredIssues = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return loanIssues.filter((i) => {
      if (!q) return true;
      return (
        i.loanAccountNumber.toLowerCase().includes(q) ||
        (i.memberNumber || '').toLowerCase().includes(q) ||
        (i.memberName || '').toLowerCase().includes(q) ||
        (i.applicationNumber || '').toLowerCase().includes(q)
      );
    });
  }, [loanIssues, searchTerm]);

  const openIssueModal = (s: LoanSanction) => {
    const member = members.find((m) => m.id === s.memberId);
    setIssuingSanction(s);
    setIssuedAmount(s.sanctionedAmount);
    setIssueDate(new Date().toISOString().slice(0, 10));
    setDccbAccountNumber(member?.dccbAccountNumber || '');
    setPaymentMode('DCCB Account Transfer');
    setTransactionReference('');
    setRemarks('');
  };

  const handleIssueLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issuingSanction || !profile || !canIssue) return;

    const alreadyIssued = loanIssues.some((i) => i.sanctionId === issuingSanction.id);
    if (alreadyIssued) {
      notify('Duplicate Loan Issue prevented: This sanction has already been disbursed.', 'error');
      return;
    }

    if (issuedAmount <= 0 || issuedAmount > issuingSanction.sanctionedAmount) {
      notify('Issued amount must be positive and cannot exceed Sanctioned Amount.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const issueId = generateSafeId('iss');
      const payload = {
        sanctionId: issuingSanction.id,
        applicationId: issuingSanction.applicationId,
        applicationNumber: issuingSanction.applicationNumber,
        loanAccountNumber: issuingSanction.loanAccountNumber,
        memberId: issuingSanction.memberId,
        memberNumber: issuingSanction.memberNumber || '',
        memberName: issuingSanction.memberName || '',
        sanctionedAmount: issuingSanction.sanctionedAmount,
        issuedAmount: Number(issuedAmount),
        issueDate,
        renewalDate: issuingSanction.renewalDate || '',
        dccbAccountNumber: dccbAccountNumber.trim(),
        paymentMode,
        transactionReference: transactionReference.trim(),
        financialYear: issuingSanction.financialYear || '',
        seasonName: issuingSanction.seasonName || '',
        cropName: issuingSanction.cropName || '',
        loanStatus: 'Active',
        remarks,
        isDemoData: issuingSanction.isDemoData ?? false,
        createdAt: now,
        updatedAt: now,
        createdBy: profile.uid,
      };

      await saveRecord('loanIssues', issueId, payload, true, {
        recordLabel: `${issuingSanction.loanAccountNumber} (${issuingSanction.memberName})`,
        details: `Issued ${formatINR(issuedAmount)} via ${paymentMode}. Ref: ${transactionReference || 'N/A'}`,
      });
      await saveRecord(
        'loanSanctions',
        issuingSanction.id,
        { status: 'Issued', updatedAt: now },
        false,
        { skipAudit: true }
      );
      await saveRecord(
        'loanApplications',
        issuingSanction.applicationId,
        { status: 'Issued', updatedAt: now, updatedBy: profile.uid },
        false,
        { skipAudit: true }
      );

      notify(`Loan ${issuingSanction.loanAccountNumber} disbursed (${formatINR(issuedAmount)}).`);
      setIssuingSanction(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Loan issue failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sanctioned Loans Ready for Disbursement */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Sanctioned Loans Ready for Issue ({readyForIssue.length})
          </h3>
          <span className="text-xs text-slate-500">Only sanctioned applications without prior issue are eligible</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Loan Account No</th>
                <th className="px-4 py-2.5 font-semibold">Sanction Order</th>
                <th className="px-4 py-2.5 font-semibold">Member</th>
                <th className="px-4 py-2.5 font-semibold">Crop / FY</th>
                <th className="px-4 py-2.5 font-semibold text-right">Sanctioned Amount</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readyForIssue.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{s.loanAccountNumber}</td>
                  <td className="px-4 py-3 font-mono">{s.sanctionOrderNumber}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.memberName} ({s.memberNumber})</td>
                  <td className="px-4 py-3">{s.cropName} · {s.financialYear}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatINR(s.sanctionedAmount)}</td>
                  <td className="px-4 py-3 text-right">
                    {canIssue ? (
                      <button
                        type="button"
                        onClick={() => openIssueModal(s)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        Issue Loan
                      </button>
                    ) : (
                      <span className="text-slate-400">No Issue Permission</span>
                    )}
                  </td>
                </tr>
              ))}
              {readyForIssue.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No sanctioned loans awaiting disbursement.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Loan Issue Register */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-slate-900">
            KCC Loan Issue Register ({filteredIssues.length})
          </h3>
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Loan Acct, Member, App No..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Loan Account No</th>
                <th className="px-4 py-3 font-semibold">Issue Date</th>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">DCCB Account</th>
                <th className="px-4 py-3 font-semibold">Payment Mode / Ref</th>
                <th className="px-4 py-3 font-semibold text-right">Sanctioned</th>
                <th className="px-4 py-3 font-semibold text-right">Issued</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredIssues.map((iss) => (
                <tr key={iss.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{iss.loanAccountNumber}</td>
                  <td className="px-4 py-3">{formatDateDisplay(iss.issueDate)}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900 block">{iss.memberName}</span>
                    <span className="font-mono text-slate-500">{iss.memberNumber}</span>
                  </td>
                  <td className="px-4 py-3 font-mono">{maskSensitiveValue(iss.dccbAccountNumber)}</td>
                  <td className="px-4 py-3">
                    <span>{iss.paymentMode}</span>
                    <span className="font-mono text-slate-500 block">{iss.transactionReference || '—'}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(iss.sanctionedAmount)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-emerald-900">{formatINR(iss.issuedAmount)}</td>
                  <td className="px-4 py-3"><StatusText status={iss.loanStatus} /></td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setPrintPayload({
                          type: 'issue',
                          issue: iss,
                          member: members.find((m) => m.id === iss.memberId),
                        })
                      }
                      className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                      title="Print Loan Issue Receipt"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredIssues.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No loan disbursements recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Modal */}
      {issuingSanction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                Issue Sanctioned Loan — {issuingSanction.loanAccountNumber}
              </h3>
              <button type="button" onClick={() => setIssuingSanction(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleIssueLoan} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div>Member: <strong>{issuingSanction.memberName} ({issuingSanction.memberNumber})</strong></div>
                <div>Sanctioned Amount: <strong className="font-mono text-emerald-900">{formatINR(issuingSanction.sanctionedAmount)}</strong></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Issued Amount (INR) *</label>
                  <input
                    type="number"
                    min="1"
                    max={issuingSanction.sanctionedAmount}
                    required
                    value={issuedAmount}
                    onChange={(e) => setIssuedAmount(Number(e.target.value))}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Issue Date *</label>
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Payment Mode *</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as LoanIssue['paymentMode'])}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    <option value="DCCB Account Transfer">DCCB Account Transfer</option>
                    <option value="NEFT / RTGS">NEFT / RTGS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash Voucher">Cash Voucher</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">DCCB Account No</label>
                  <input
                    type="text"
                    value={dccbAccountNumber}
                    onChange={(e) => setDccbAccountNumber(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Transaction Reference / Cheque No</label>
                  <input
                    type="text"
                    value={transactionReference}
                    onChange={(e) => setTransactionReference(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setIssuingSanction(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50">
                  {saving ? 'Disbursing...' : 'Confirm Loan Issue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PrintDocumentModal
        payload={printPayload}
        society={society}
        onClose={() => setPrintPayload(null)}
      />
    </div>
  );
}
