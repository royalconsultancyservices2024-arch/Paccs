import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  LoanApplication,
  LoanIssue,
  LoanSanction,
  Member,
  SocietySettings,
} from '../types/paccs';
import {
  formatDateDisplay,
  formatINR,
  formatSurveySubdivision,
  maskSensitiveValue,
  resolveApplicationLandItems,
} from '../utils/paccsUtils';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import {
  formatCropOption,
  formatPaymentModeLabel,
  formatSeasonOption,
  formatStatusLabel,
  formatUnitLabel,
} from '../i18n/translations';

export type PrintDocPayload =
  | { type: 'application'; application: LoanApplication; member?: Member }
  | { type: 'sanction'; sanction: LoanSanction; application?: LoanApplication; member?: Member }
  | { type: 'issue'; issue: LoanIssue; member?: Member };

interface PrintDocumentModalProps {
  payload: PrintDocPayload | null;
  society: SocietySettings | null;
  onClose: () => void;
}

export function PrintDocumentModal({ payload, society, onClose }: PrintDocumentModalProps) {
  const { loanApplicationLandDetails } = useData();
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  if (!payload) return null;

  const appLandItems =
    payload.type === 'application'
      ? resolveApplicationLandItems(payload.application, loanApplicationLandDetails)
      : [];

  const societyHeading =
    language === 'ta' && society?.societyNameTa
      ? society.societyNameTa
      : society?.societyName || t('app.societyFallback');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto">
      <div className="bg-white rounded-xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 no-print">
          <h3 className="text-sm font-semibold text-slate-900">
            {payload.type === 'application' && `${t('nav.loanApplications')} — ${payload.application.applicationNumber}`}
            {payload.type === 'sanction' && `${t('loan.sanctionOrderNo')} — ${payload.sanction.sanctionOrderNumber}`}
            {payload.type === 'issue' && `${t('loan.issueTitle')} — ${payload.issue.loanAccountNumber}`}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              <Printer className="w-3.5 h-3.5" />
              {t('print.printBtn')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-700 rounded-lg"
              aria-label="Close print preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 text-slate-900 text-sm space-y-6">
          {/* Society Header */}
          <div className="text-center border-b border-slate-300 pb-4">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {societyHeading}
            </h2>
            {language !== 'ta' && society?.societyNameTa && (
              <p className="text-xs font-medium text-slate-700">{society.societyNameTa}</p>
            )}
            <p className="text-xs text-slate-600 mt-1">
              {[
                society?.societyCode && `${society.societyCode}`,
                language === 'ta' && society?.addressTa ? society.addressTa : society?.address,
                language === 'ta' && society?.talukTa ? society.talukTa : society?.taluk,
                language === 'ta' && society?.districtTa ? society.districtTa : society?.district,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-emerald-900">
              {payload.type === 'application' && t('print.appFormTitle')}
              {payload.type === 'sanction' && t('print.sanctionOrderTitle')}
              {payload.type === 'issue' && t('print.issueReceiptTitle')}
            </p>
          </div>

          {payload.type === 'application' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 text-xs border border-slate-200 rounded-lg p-4">
                <div><span className="text-slate-500">{t('loan.appNo')}:</span> <strong className="font-mono">{payload.application.applicationNumber}</strong></div>
                <div><span className="text-slate-500">{t('loan.appDate')}:</span> <strong>{formatDateDisplay(payload.application.applicationDate)}</strong></div>
                <div><span className="text-slate-500">{t('members.memberNo')}:</span> <strong className="font-mono">{payload.application.memberNumber}</strong></div>
                <div><span className="text-slate-500">{t('nav.members')}:</span> <strong>{formatName(payload.application.memberName, payload.application.memberNameTa)}</strong></div>
                <div><span className="text-slate-500">{t('common.financialYear')}:</span> <strong>{payload.application.financialYear}</strong></div>
                <div>
                  <span className="text-slate-500">{t('common.season')} / {t('common.crop')}:</span>{' '}
                  <strong>
                    {formatSeasonOption(payload.application.seasonName, language, bilingualEnabled, payload.application.seasonNameTa)} /{' '}
                    {formatCropOption(payload.application.cropName, language, bilingualEnabled, payload.application.cropNameTa)}
                  </strong>
                </div>
                <div><span className="text-slate-500">{t('common.status')}:</span> <strong>{formatStatusLabel(payload.application.status, language, bilingualEnabled)}</strong></div>
                <div><span className="text-slate-500">{t('common.dccbAccount')}:</span> <strong className="font-mono">{maskSensitiveValue(payload.member?.dccbAccountNumber)}</strong></div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  {t('print.landDetailsTitle')} ({appLandItems.length})
                </h4>
                <table className="w-full text-xs border border-slate-200">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left border-b border-slate-200">{t('land.surveyNo')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('land.pattaNo')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('common.village')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('common.crop')} / {t('common.season')}</th>
                      <th className="p-2 text-right border-b border-slate-200">{t('cult.cultivatedArea')}</th>
                      <th className="p-2 text-right border-b border-slate-200">{t('sof.amountPerUnit')}</th>
                      <th className="p-2 text-right border-b border-slate-200">{t('loan.eligibleAmt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appLandItems.map((ld, idx) => (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{formatSurveySubdivision(ld.surveyNumber, ld.subdivisionNumber)}</td>
                        <td className="p-2 font-mono">{ld.pattaNumber}</td>
                        <td className="p-2">{language === 'ta' && ld.villageNameTa ? ld.villageNameTa : ld.village}</td>
                        <td className="p-2">
                          {formatCropOption(ld.cropName || payload.application.cropName, language, bilingualEnabled, ld.cropNameTa || payload.application.cropNameTa)}{' '}
                          ({formatSeasonOption(ld.seasonName || payload.application.seasonName, language, bilingualEnabled, ld.seasonNameTa || payload.application.seasonNameTa)})
                        </td>
                        <td className="p-2 text-right tabular-nums">
                          {ld.eligibleArea} {formatUnitLabel(ld.areaUnit, language, bilingualEnabled)}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums">
                          {ld.scaleOfFinanceRate ? formatINR(ld.scaleOfFinanceRate) : formatINR(payload.application.scaleOfFinanceRate)}
                        </td>
                        <td className="p-2 text-right font-mono tabular-nums font-medium">
                          {ld.lineEligibleAmount !== undefined
                            ? formatINR(ld.lineEligibleAmount)
                            : formatINR((ld.convertedAreaInSofUnit || 0) * (payload.application.scaleOfFinanceRate || 0))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 text-xs space-y-1.5">
                <h4 className="font-semibold text-slate-800 mb-2">{t('print.sofAuditTitle')}</h4>
                <div className="flex justify-between"><span>{t('nav.scaleOfFinance')}:</span><span>{payload.application.calculationBreakdown?.formulaLabel || 'Area × Scale of Finance'}</span></div>
                <div className="flex justify-between"><span>{t('sof.amountPerUnit')}:</span><span className="font-mono">{formatINR(payload.application.scaleOfFinanceRate)} / {formatUnitLabel(payload.application.areaUnit || 'Acre', language, bilingualEnabled)}</span></div>
                <div className="flex justify-between"><span>{t('loan.eligibleAmt')}:</span><strong className="font-mono">{formatINR(payload.application.calculatedEligibleAmount)}</strong></div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5 mt-1.5"><span>{t('loan.requestedAmt')}:</span><strong className="font-mono text-emerald-900">{formatINR(payload.application.requestedLoanAmount)}</strong></div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">{t('print.guarantorsTitle')}</h4>
                <table className="w-full text-xs border border-slate-200">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2 text-left border-b border-slate-200">{t('guar.guarantorNo')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('guar.nameEn')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('common.mobile')}</th>
                      <th className="p-2 text-left border-b border-slate-200">{t('guar.relationship')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(payload.application.guarantorSummaries || []).map((g, idx) => (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="p-2 font-mono">{g.guarantorNumber}</td>
                        <td className="p-2">{formatName(g.guarantorName, g.guarantorNameTa)}</td>
                        <td className="p-2 font-mono">{g.mobileNumber}</td>
                        <td className="p-2">{g.relationship || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {payload.type === 'sanction' && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-4 border border-slate-200 rounded-lg p-4">
                <div><span className="text-slate-500">{t('loan.sanctionOrderNo')}:</span> <strong className="font-mono">{payload.sanction.sanctionOrderNumber}</strong></div>
                <div><span className="text-slate-500">{t('loan.loanAccountNo')}:</span> <strong className="font-mono">{payload.sanction.loanAccountNumber}</strong></div>
                <div><span className="text-slate-500">{t('loan.appNo')}:</span> <strong className="font-mono">{payload.sanction.applicationNumber}</strong></div>
                <div><span className="text-slate-500">{t('loan.sanctionDate')}:</span> <strong>{formatDateDisplay(payload.sanction.sanctionDate)}</strong></div>
                <div><span className="text-slate-500">{t('nav.members')}:</span> <strong>{formatName(payload.sanction.memberName, payload.sanction.memberNameTa)} ({payload.sanction.memberNumber})</strong></div>
                <div>
                  <span className="text-slate-500">{t('common.crop')} / {t('common.season')} / {t('common.financialYear')}:</span>{' '}
                  <strong>
                    {formatCropOption(payload.sanction.cropName, language, bilingualEnabled, payload.sanction.cropNameTa)} /{' '}
                    {formatSeasonOption(payload.sanction.seasonName, language, bilingualEnabled, payload.sanction.seasonNameTa)} /{' '}
                    {payload.sanction.financialYear}
                  </strong>
                </div>
                <div><span className="text-slate-500">{t('loan.eligibleAmt')}:</span> <strong className="font-mono">{formatINR(payload.sanction.approvedAmount)}</strong></div>
                <div><span className="text-slate-500">{t('loan.sanctionedAmt')}:</span> <strong className="font-mono text-emerald-900">{formatINR(payload.sanction.sanctionedAmount)}</strong></div>
                <div><span className="text-slate-500">{t('loan.renewalDate')}:</span> <strong>{formatDateDisplay(payload.sanction.renewalDate)}</strong></div>
                <div><span className="text-slate-500">{t('common.status')}:</span> <strong>{formatStatusLabel(payload.sanction.status, language, bilingualEnabled)}</strong></div>
              </div>
            </div>
          )}

          {payload.type === 'issue' && (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-4 border border-slate-200 rounded-lg p-4">
                <div><span className="text-slate-500">{t('loan.loanAccountNo')}:</span> <strong className="font-mono">{payload.issue.loanAccountNumber}</strong></div>
                <div><span className="text-slate-500">{t('loan.issueDate')}:</span> <strong>{formatDateDisplay(payload.issue.issueDate)}</strong></div>
                <div><span className="text-slate-500">{t('loan.appNo')}:</span> <strong className="font-mono">{payload.issue.applicationNumber}</strong></div>
                <div><span className="text-slate-500">{t('nav.members')}:</span> <strong>{formatName(payload.issue.memberName, payload.issue.memberNameTa)} ({payload.issue.memberNumber})</strong></div>
                <div><span className="text-slate-500">{t('loan.sanctionedAmt')}:</span> <strong className="font-mono">{formatINR(payload.issue.sanctionedAmount)}</strong></div>
                <div><span className="text-slate-500">{t('loan.issuedAmt')}:</span> <strong className="font-mono text-emerald-900">{formatINR(payload.issue.issuedAmount)}</strong></div>
                <div><span className="text-slate-500">{t('loan.paymentMode')}:</span> <strong>{formatPaymentModeLabel(payload.issue.paymentMode, language, bilingualEnabled)}</strong></div>
                <div><span className="text-slate-500">{t('loan.txnRef')}:</span> <strong className="font-mono">{payload.issue.transactionReference || '—'}</strong></div>
                <div><span className="text-slate-500">{t('common.dccbAccount')}:</span> <strong className="font-mono">{maskSensitiveValue(payload.issue.dccbAccountNumber)}</strong></div>
                <div><span className="text-slate-500">{t('loan.renewalDate')}:</span> <strong>{formatDateDisplay(payload.issue.renewalDate)}</strong></div>
              </div>
            </div>
          )}

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-6 pt-12 text-xs text-center text-slate-700">
            <div>
              <div className="border-t border-slate-400 pt-2">{t('print.sigMember')}</div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-2">{t('print.sigClerk')}</div>
            </div>
            <div>
              <div className="border-t border-slate-400 pt-2">{t('print.sigSecretary')}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
