import React, { useMemo, useState } from 'react';
import { CheckCircle2, XCircle, ShieldCheck, Printer, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { LoanApplication, LoanSanction } from '../types/paccs';
import { saveRecord } from '../services/paccsService';
import {
  addMonthsToIsoDate,
  formatDateDisplay,
  formatINR,
  generateSafeId,
} from '../utils/paccsUtils';
import { StatusText } from '../components/StatusText';
import { PrintDocPayload, PrintDocumentModal } from '../components/PrintDocumentModal';

export function LoanSanctionPage() {
  const { loanApplications, loanSanctions, members, society } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();

  const canApprove = isAdmin || Boolean(profile?.canApproveLoans);
  const canSanction = isAdmin || Boolean(profile?.canSanctionLoans);

  const [tab, setTab] = useState<'queue' | 'sanctions'>('queue');
  const [actionModal, setActionModal] = useState<{
    mode: 'approve' | 'reject' | 'sanction';
    app: LoanApplication;
  } | null>(null);

  const [approvedAmount, setApprovedAmount] = useState<number>(0);
  const [sanctionedAmount, setSanctionedAmount] = useState<number>(0);
  const [approvingOfficer, setApprovingOfficer] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [sanctionDate, setSanctionDate] = useState(new Date().toISOString().slice(0, 10));
  const [loanPeriodMonths, setLoanPeriodMonths] = useState<number>(12);
  const [renewalDate, setRenewalDate] = useState('');
  const [interestRate, setInterestRate] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [processing, setProcessing] = useState(false);

  const [printPayload, setPrintPayload] = useState<PrintDocPayload | null>(null);

  const queueApps = useMemo(
    () =>
      loanApplications.filter((a) =>
        ['Submitted', 'Under Verification', 'Approved', 'Rejected'].includes(a.status)
      ),
    [loanApplications]
  );

  const openModal = (mode: 'approve' | 'reject' | 'sanction', app: LoanApplication) => {
    setActionModal({ mode, app });
    const defaultAmt = app.approvedAmount || Math.min(app.requestedLoanAmount, app.calculatedEligibleAmount || app.requestedLoanAmount);
    setApprovedAmount(defaultAmt);
    setSanctionedAmount(defaultAmt);
    setApprovingOfficer(profile?.displayName || 'Secretary');
    setRejectionReason('');
    const today = new Date().toISOString().slice(0, 10);
    setSanctionDate(today);
    const period = society?.defaultLoanPeriodMonths || 12;
    setLoanPeriodMonths(period);
    setRenewalDate(addMonthsToIsoDate(today, period));
    setInterestRate(0);
    setRemarks('');
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal || !profile) return;
    const { mode, app } = actionModal;
    const now = new Date().toISOString();

    setProcessing(true);
    try {
      if (mode === 'approve') {
        if (!canApprove) {
          notify('You do not have permission to approve applications.', 'error');
          return;
        }
        if (approvedAmount <= 0) {
          notify('Approved amount must be greater than zero.', 'error');
          return;
        }
        await saveRecord(
          'loanApplications',
          app.id,
          {
            status: 'Approved',
            approvedAmount: Number(approvedAmount),
            approvalDate: now.slice(0, 10),
            approvingOfficer: approvingOfficer.trim(),
            remarks: remarks || app.remarks || '',
            updatedAt: now,
            updatedBy: profile.uid,
          },
          false,
          {
            module: 'Loan Approval',
            recordLabel: app.applicationNumber,
            details: `Approved ${formatINR(approvedAmount)} by ${approvingOfficer}`,
          }
        );
        notify(`Application ${app.applicationNumber} approved for ${formatINR(approvedAmount)}.`);
      } else if (mode === 'reject') {
        if (!canApprove) {
          notify('You do not have permission to reject applications.', 'error');
          return;
        }
        if (!rejectionReason.trim()) {
          notify('Rejection reason is mandatory.', 'error');
          return;
        }
        await saveRecord(
          'loanApplications',
          app.id,
          {
            status: 'Rejected',
            rejectionReason: rejectionReason.trim(),
            approvingOfficer: approvingOfficer.trim(),
            updatedAt: now,
            updatedBy: profile.uid,
          },
          false,
          {
            module: 'Loan Approval',
            recordLabel: app.applicationNumber,
            details: `Rejected reason: ${rejectionReason.trim()}`,
          }
        );
        notify(`Application ${app.applicationNumber} rejected.`);
      } else if (mode === 'sanction') {
        if (!canSanction) {
          notify('You do not have permission to sanction loans.', 'error');
          return;
        }
        if (sanctionedAmount <= 0) {
          notify('Sanctioned amount must be greater than zero.', 'error');
          return;
        }

        const seq = society?.nextLoanSequence || loanSanctions.length + 1001;
        const sanctionOrderNumber = `${society?.sanctionOrderPrefix || 'SO-'}${String(seq).padStart(4, '0')}`;
        const loanAccountNumber = `${society?.loanAccountPrefix || 'KCC-'}${seq}`;
        const sanctionId = generateSafeId('sanc');

        const sanctionPayload = {
          applicationId: app.id,
          applicationNumber: app.applicationNumber,
          memberId: app.memberId,
          memberNumber: app.memberNumber,
          memberName: app.memberName,
          financialYear: app.financialYear,
          seasonName: app.seasonName,
          cropName: app.cropName,
          recommendedAmount: app.calculatedEligibleAmount,
          approvedAmount: app.approvedAmount || sanctionedAmount,
          sanctionedAmount: Number(sanctionedAmount),
          approvalDate: app.approvalDate || sanctionDate,
          sanctionDate,
          approvingOfficer: approvingOfficer.trim(),
          sanctionOrderNumber,
          loanAccountNumber,
          loanPeriodMonths: Number(loanPeriodMonths || 12),
          renewalDate,
          interestRate: Number(interestRate || 0),
          remarks,
          status: 'Sanctioned',
          isDemoData: app.isDemoData ?? false,
          createdAt: now,
          updatedAt: now,
          createdBy: profile.uid,
        };

        await saveRecord('loanSanctions', sanctionId, sanctionPayload, true, {
          recordLabel: `${sanctionOrderNumber} / ${loanAccountNumber}`,
          details: `Sanctioned ${formatINR(sanctionedAmount)} for ${app.memberName}. Renewal due ${renewalDate}`,
        });
        await saveRecord(
          'loanApplications',
          app.id,
          {
            status: 'Sanctioned',
            sanctionedAmount: Number(sanctionedAmount),
            sanctionDate,
            sanctionOrderNumber,
            loanAccountNumber,
            loanPeriodMonths: Number(loanPeriodMonths || 12),
            renewalDate,
            interestRate: Number(interestRate || 0),
            updatedAt: now,
            updatedBy: profile.uid,
          },
          false,
          { skipAudit: true }
        );

        if (society) {
          await saveRecord(
            'societySettings',
            society.id,
            { nextLoanSequence: seq + 1, updatedAt: now, updatedBy: profile.uid },
            false,
            { skipAudit: true }
          );
        }

        notify(`Sanction Order ${sanctionOrderNumber} generated (${loanAccountNumber}).`);
      }

      setActionModal(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Operation failed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'queue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Approval &amp; Sanction Queue ({queueApps.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('sanctions')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${
            tab === 'sanctions' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Sanction Register ({loanSanctions.length})
        </button>
      </div>

      {tab === 'queue' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Application No</th>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Crop / Season / FY</th>
                  <th className="px-4 py-3 font-semibold text-right">Eligible</th>
                  <th className="px-4 py-3 font-semibold text-right">Requested</th>
                  <th className="px-4 py-3 font-semibold text-right">Approved</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queueApps.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-emerald-900">{a.applicationNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{a.memberName}</span>
                      <span className="font-mono text-slate-500">{a.memberNumber}</span>
                    </td>
                    <td className="px-4 py-3">{a.cropName} · {a.seasonName} · {a.financialYear}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(a.calculatedEligibleAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(a.requestedLoanAmount)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                      {a.approvedAmount ? formatINR(a.approvedAmount) : '—'}
                    </td>
                    <td className="px-4 py-3"><StatusText status={a.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {['Submitted', 'Under Verification'].includes(a.status) && canApprove && (
                          <>
                            <button
                              type="button"
                              onClick={() => openModal('approve', a)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-emerald-900 rounded hover:bg-emerald-800"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => openModal('reject', a)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {a.status === 'Approved' && canSanction && (
                          <button
                            type="button"
                            onClick={() => openModal('sanction', a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Sanction Order
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {queueApps.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No applications pending verification, approval, or sanction.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'sanctions' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Sanction Order No</th>
                  <th className="px-4 py-3 font-semibold">Loan Account No</th>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Sanction Date</th>
                  <th className="px-4 py-3 font-semibold">Renewal Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Sanctioned Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loanSanctions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-emerald-900">{s.sanctionOrderNumber}</td>
                    <td className="px-4 py-3 font-mono">{s.loanAccountNumber}</td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{s.memberName}</span>
                      <span className="font-mono text-slate-500">{s.memberNumber}</span>
                    </td>
                    <td className="px-4 py-3">{formatDateDisplay(s.sanctionDate)}</td>
                    <td className="px-4 py-3">{formatDateDisplay(s.renewalDate)}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{formatINR(s.sanctionedAmount)}</td>
                    <td className="px-4 py-3"><StatusText status={s.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintPayload({
                            type: 'sanction',
                            sanction: s,
                            application: loanApplications.find((a) => a.id === s.applicationId),
                            member: members.find((m) => m.id === s.memberId),
                          })
                        }
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title="Print Sanction Order"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {loanSanctions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No sanctions recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">
                {actionModal.mode === 'approve' && `Approve Application — ${actionModal.app.applicationNumber}`}
                {actionModal.mode === 'reject' && `Reject Application — ${actionModal.app.applicationNumber}`}
                {actionModal.mode === 'sanction' && `Sanction KCC Loan — ${actionModal.app.applicationNumber}`}
              </h3>
              <button type="button" onClick={() => setActionModal(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmAction} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                <div>Member: <strong>{actionModal.app.memberName} ({actionModal.app.memberNumber})</strong></div>
                <div>Calculated Eligible: <strong className="font-mono">{formatINR(actionModal.app.calculatedEligibleAmount)}</strong> · Requested: <strong className="font-mono">{formatINR(actionModal.app.requestedLoanAmount)}</strong></div>
              </div>

              {actionModal.mode === 'approve' && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Approved Amount (INR) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={approvedAmount}
                      onChange={(e) => setApprovedAmount(Number(e.target.value))}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Approving Officer *</label>
                    <input
                      type="text"
                      required
                      value={approvingOfficer}
                      onChange={(e) => setApprovingOfficer(e.target.value)}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                </>
              )}

              {actionModal.mode === 'reject' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Rejection Reason *</label>
                  <textarea
                    required
                    rows={3}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Specify reason for rejecting this application..."
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              )}

              {actionModal.mode === 'sanction' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Sanctioned Amount (INR) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={sanctionedAmount}
                      onChange={(e) => setSanctionedAmount(Number(e.target.value))}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Sanction Date *</label>
                    <input
                      type="date"
                      required
                      value={sanctionDate}
                      onChange={(e) => {
                        setSanctionDate(e.target.value);
                        setRenewalDate(addMonthsToIsoDate(e.target.value, loanPeriodMonths));
                      }}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Loan Period (Months)</label>
                    <input
                      type="number"
                      min="1"
                      value={loanPeriodMonths}
                      onChange={(e) => {
                        const m = Number(e.target.value);
                        setLoanPeriodMonths(m);
                        setRenewalDate(addMonthsToIsoDate(sanctionDate, m));
                      }}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Renewal Date *</label>
                    <input
                      type="date"
                      required
                      value={renewalDate}
                      onChange={(e) => setRenewalDate(e.target.value)}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Interest Rate % (Optional)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={interestRate}
                      onChange={(e) => setInterestRate(Number(e.target.value))}
                      placeholder="0 if board configured separately"
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Approving Officer</label>
                    <input
                      type="text"
                      value={approvingOfficer}
                      onChange={(e) => setApprovingOfficer(e.target.value)}
                      className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processing}
                  className={`px-5 py-2 text-sm font-medium text-white rounded-lg disabled:opacity-50 ${
                    actionModal.mode === 'reject'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-900 hover:bg-emerald-800'
                  }`}
                >
                  {processing ? 'Processing...' : 'Confirm'}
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
