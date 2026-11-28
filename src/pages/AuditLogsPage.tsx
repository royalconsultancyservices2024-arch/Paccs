import React, { useMemo, useState } from 'react';
import { Download, Search, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { DataTablePagination } from '../components/DataTablePagination';
import { AuditLog } from '../types/paccs';
import { exportReportToExcel } from '../utils/exportUtils';

export function AuditLogsPage() {
  const { auditLogs, society } = useData();
  const { profile, isAdmin } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All');
  const [opFilter, setOpFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const canExport = isAdmin || Boolean(profile?.canExportData);

  const modules = useMemo(() => {
    const s = new Set<string>();
    auditLogs.forEach((a) => a.module && s.add(a.module));
    return ['All', ...Array.from(s).sort()];
  }, [auditLogs]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (moduleFilter !== 'All' && log.module !== moduleFilter) return false;
      if (opFilter !== 'All' && (log.operationType || 'UPDATE') !== opFilter) return false;
      if (severityFilter !== 'All' && (log.severity || 'info') !== severityFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        (log.recordLabel || '').toLowerCase().includes(q) ||
        (log.details || '').toLowerCase().includes(q) ||
        (log.changesSummary || '').toLowerCase().includes(q) ||
        log.performedByEmail.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, searchTerm, moduleFilter, opFilter, severityFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const handleExport = () => {
    if (!canExport) return;
    exportReportToExcel({
      title: 'Operational Audit Log Register',
      fileName: `PACCS_Audit_Logs_${new Date().toISOString().slice(0, 10)}`,
      society,
      filtersSummary: `Module: ${moduleFilter} | Op: ${opFilter} | Severity: ${severityFilter}`,
      columns: [
        { header: 'Timestamp', key: 'timestamp' },
        { header: 'Module', key: 'module' },
        { header: 'Operation', key: 'operation' },
        { header: 'Severity', key: 'severity' },
        { header: 'Action', key: 'action' },
        { header: 'Record', key: 'record' },
        { header: 'Changed Fields', key: 'changedFields' },
        { header: 'Changes / Details', key: 'details' },
        { header: 'Performed By', key: 'user' },
      ],
      rows: filtered.map((l) => ({
        timestamp: new Date(l.createdAt).toLocaleString('en-IN'),
        module: l.module,
        operation: l.operationType || '—',
        severity: l.severity || 'info',
        action: l.action,
        record: l.recordLabel || l.recordId,
        changedFields: (l.changedFields || []).join(', ') || '—',
        details: l.changesSummary || l.details || '—',
        user: `${l.performedByName || ''} (${l.performedByEmail})`,
      })),
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, record, field diff, user email..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            {modules.map((m) => (
              <option key={m} value={m}>{m === 'All' ? 'All Modules' : m}</option>
            ))}
          </select>
          <select
            value={opFilter}
            onChange={(e) => {
              setOpFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="All">All Operations</option>
            {['CREATE', 'UPDATE', 'DELETE', 'STATUS_CHANGE', 'APPROVAL', 'SETTINGS_UPDATE', 'BULK_IMPORT', 'ACCESS'].map((op) => (
              <option key={op} value={op}>{op}</option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="All">All Severities</option>
            <option value="critical">Critical</option>
            <option value="sensitive">Sensitive</option>
            <option value="info">Standard</option>
          </select>
        </div>

        {canExport && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp</th>
                <th className="px-4 py-3 font-semibold">Module / Op</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Record</th>
                <th className="px-4 py-3 font-semibold">Changes &amp; Details</th>
                <th className="px-4 py-3 font-semibold">Performed By</th>
                <th className="px-4 py-3 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="block font-medium text-slate-800">{log.module}</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {log.operationType || 'LOG'} · {log.severity || 'info'}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-2.5 font-mono font-medium ${
                      log.severity === 'critical'
                        ? 'text-red-800'
                        : log.severity === 'sensitive'
                          ? 'text-amber-800'
                          : 'text-emerald-900'
                    }`}
                  >
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {log.recordLabel || log.recordId}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 max-w-md">
                    <span className="block truncate max-w-md">{log.details || '—'}</span>
                    {log.changedFields && log.changedFields.length > 0 && (
                      <span className="block text-[11px] font-mono text-slate-500 truncate max-w-md">
                        Fields: {log.changedFields.join(', ')}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="block font-medium text-slate-800">{log.performedByName}</span>
                    <span className="font-mono text-[11px] text-slate-500">{log.performedByEmail}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="text-emerald-900 font-medium hover:underline"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No audit log entries found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <DataTablePagination
          totalItems={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Audit Detail Drawer / Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{selectedLog.action}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {new Date(selectedLog.createdAt).toLocaleString('en-IN')} · {selectedLog.module}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close audit detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Operation Type</span>
                <span className="font-mono font-medium text-slate-900">
                  {selectedLog.operationType || 'LOG'} ({selectedLog.severity || 'info'})
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Collection / Table</span>
                <span className="font-mono font-medium text-slate-900">
                  {selectedLog.collectionName || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Record Label</span>
                <span className="font-medium text-slate-900">
                  {selectedLog.recordLabel || selectedLog.recordId}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Record ID</span>
                <span className="font-mono text-slate-800">{selectedLog.recordId}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 block">Performed By</span>
                <span className="font-medium text-slate-900">
                  {selectedLog.performedByName} ({selectedLog.performedByEmail}) · Role: {selectedLog.performedByRole || 'staff'}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 block">Operation Details</span>
                <p className="mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded text-slate-800 whitespace-pre-wrap">
                  {selectedLog.details || '—'}
                </p>
              </div>
              {selectedLog.changedFields && selectedLog.changedFields.length > 0 && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Changed Fields</span>
                  <p className="mt-1 font-mono text-slate-800">
                    {selectedLog.changedFields.join(', ')}
                  </p>
                </div>
              )}
              {selectedLog.changesSummary && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Masked Field Diff Snapshot</span>
                  <p className="mt-1 p-2.5 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800 whitespace-pre-wrap">
                    {selectedLog.changesSummary}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
