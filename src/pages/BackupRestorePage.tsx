import React, { useRef, useState } from 'react';
import { Download, Upload, Database, Terminal } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { batchWriteRecords, saveRecord } from '../services/paccsService';
import { seedDemonstrationData } from '../services/seedService';
import { generateSafeId } from '../utils/paccsUtils';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function BackupRestorePage() {
  const {
    society,
    crops,
    seasons,
    members,
    landRecords,
    cultivationRecords,
    scaleOfFinance,
    guarantors,
    loanApplications,
    loanApplicationLandDetails,
    loanApplicationDocuments,
    loanSanctions,
    loanIssues,
    loanRenewals,
    backupHistory,
  } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [restoring, setRestoring] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmSeedOpen, setConfirmSeedOpen] = useState(false);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        Database Backup &amp; Restore is restricted to PACCS Administrators.
      </div>
    );
  }

  const handleDownloadBackup = async () => {
    if (!profile) return;
    const backupObj = {
      exportedAt: new Date().toISOString(),
      exportedBy: profile.email,
      version: '1.0',
      collections: {
        societySettings: society ? [society] : [],
        crops,
        seasons,
        members,
        landRecords,
        cultivationRecords,
        scaleOfFinance,
        guarantors,
        loanApplications,
        loanApplicationLandDetails,
        loanApplicationDocuments,
        loanSanctions,
        loanIssues,
        loanRenewals,
      },
    };

    const totalRecords = Object.values(backupObj.collections).reduce(
      (acc, arr) => acc + arr.length,
      0
    );
    const fileName = `paccs_kcc_backup_${new Date().toISOString().slice(0, 10)}.json`;

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);

    const histId = generateSafeId('bkp');
    await saveRecord(
      'backupHistory',
      histId,
      {
        fileName,
        backupType: 'Export',
        totalRecords,
        createdAt: new Date().toISOString(),
        createdBy: profile.uid,
        createdByEmail: profile.email,
      },
      true,
      {
        action: 'EXPORT_DATABASE_BACKUP',
        recordLabel: fileName,
        details: `Downloaded full JSON backup (${totalRecords} records).`,
        severity: 'sensitive',
      }
    );
    notify(`Database backup downloaded (${totalRecords} records).`);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { collections?: Record<string, Record<string, unknown>[]> };
      if (!parsed?.collections || typeof parsed.collections !== 'object') {
        notify('Invalid backup file structure.', 'error');
        return;
      }

      const orderedCollections = [
        'societySettings',
        'crops',
        'seasons',
        'members',
        'landRecords',
        'cultivationRecords',
        'scaleOfFinance',
        'guarantors',
        'loanApplications',
        'loanApplicationLandDetails',
        'loanApplicationDocuments',
        'loanSanctions',
        'loanIssues',
        'loanRenewals',
      ];

      let restoredCount = 0;
      for (const colName of orderedCollections) {
        const docs = parsed.collections[colName];
        if (!Array.isArray(docs) || docs.length === 0) continue;
        const batchItems = docs
          .filter((d) => d && typeof d === 'object' && typeof d.id === 'string')
          .map((d) => {
            const { id, ...rest } = d as Record<string, unknown> & { id: string };
            return { collectionName: colName, id, data: rest };
          });
        if (batchItems.length > 0) {
          await batchWriteRecords(batchItems, { skipAudit: true });
          restoredCount += batchItems.length;
        }
      }

      const histId = generateSafeId('bkp');
      await saveRecord(
        'backupHistory',
        histId,
        {
          fileName: file.name,
          backupType: 'Restore',
          totalRecords: restoredCount,
          createdAt: new Date().toISOString(),
          createdBy: profile.uid,
          createdByEmail: profile.email,
        },
        true,
        {
          action: 'RESTORE_DATABASE_BACKUP',
          operationType: 'BULK_IMPORT',
          recordLabel: file.name,
          details: `Restored ${restoredCount} records from backup file.`,
          severity: 'critical',
        }
      );
      notify(`Restored ${restoredCount} records from backup.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Restore failed.', 'error');
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const count = await seedDemonstrationData(profile);
      notify(`Loaded ${count} demonstration records.`);
      setConfirmSeedOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Export Full Database Backup</h3>
            <p className="text-xs text-slate-600 mt-1">
              Download a complete JSON snapshot of Society Settings, Masters, Members, Land, Cultivation, Scale of Finance, Guarantors, Applications, Sanctions, Issues, and Renewals.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
          >
            <Download className="w-4 h-4" />
            Download Backup (.json)
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Restore from Backup File</h3>
            <p className="text-xs text-slate-600 mt-1">
              Upload a valid PACCS KCC JSON backup file to restore records in referential order.
            </p>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={(e) => void handleRestoreFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={restoring}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Upload className="w-4 h-4" />
              {restoring ? 'Restoring...' : 'Select Backup File (.json)'}
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Demonstration Dataset</h3>
            <p className="text-xs text-slate-600 mt-1">
              Reload sample testing data (clearly marked as demonstration values, not official DCCB rates).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmSeedOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
          >
            <Database className="w-4 h-4" />
            Load Demonstration Data
          </button>
        </div>
      </div>

      {/* Backup History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">Backup &amp; Restore History</h3>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
              <th className="px-4 py-3 font-semibold">Operation</th>
              <th className="px-4 py-3 font-semibold">File Name</th>
              <th className="px-4 py-3 font-semibold text-right">Records</th>
              <th className="px-4 py-3 font-semibold">Performed By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {backupHistory.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-2.5 font-mono">{new Date(b.createdAt).toLocaleString('en-IN')}</td>
                <td className="px-4 py-2.5 font-medium">{b.backupType}</td>
                <td className="px-4 py-2.5 font-mono">{b.fileName}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.totalRecords}</td>
                <td className="px-4 py-2.5">{b.createdByEmail || b.createdBy}</td>
              </tr>
            ))}
            {backupHistory.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No backup or restore operations recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Manual PostgreSQL pg_dump & Windows On-Premise Instructions */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-700">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Terminal className="w-4 h-4 text-emerald-900" />
          Manual PostgreSQL Backup (`pg_dump`) &amp; On-Premise Windows Reference
        </div>
        <p>
          For societies maintaining an on-premise PostgreSQL mirror using the included <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">scripts/postgres_schema.sql</code> and <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">scripts/start.bat</code>:
        </p>
        <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto font-mono text-[11px] leading-relaxed">
{`# Manual PostgreSQL Backup (Windows Command Prompt / PowerShell)
pg_dump -U postgres -h localhost -F c -b -v -f "C:\\PACCS_Backups\\paccs_kcc_%date:~-4,4%%date:~-7,2%%date:~-10,2%.backup" paccs_kcc

# Manual PostgreSQL Restore
pg_restore -U postgres -h localhost -d paccs_kcc -v "C:\\PACCS_Backups\\paccs_kcc_backup.backup"`}
        </pre>
      </div>

      <ConfirmDialog
        open={confirmSeedOpen}
        title="Load Sample Demonstration Data"
        message="This will populate or refresh the sample PACCS demonstration records (members, land holdings, cultivations, Scale of Finance, guarantors, and sample loans). Existing custom records with distinct IDs will remain untouched."
        confirmLabel="Load Demo Data"
        loading={seeding}
        onConfirm={() => void handleSeedDemo()}
        onCancel={() => setConfirmSeedOpen(false)}
      />
    </div>
  );
}
