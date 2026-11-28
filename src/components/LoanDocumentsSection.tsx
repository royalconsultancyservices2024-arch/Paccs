import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileImage,
  FileText,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from './Toast';
import { ConfirmDialog } from './ConfirmDialog';
import { MultilingualInput } from './MultilingualInput';
import {
  LoanApplication,
  LoanApplicationDocument,
  LoanDocumentCategory,
} from '../types/paccs';
import {
  ALLOWED_DOCUMENT_CATEGORIES,
  dataUrlToBlobUrl,
  deleteApplicationDocument,
  fetchApplicationDocumentContent,
  formatFileSize,
  PreparedScannedDocument,
  prepareScannedFile,
  uploadApplicationDocument,
} from '../services/loanDocumentService';
import { formatDateDisplay } from '../utils/paccsUtils';
import { formatCropOption, formatDocCategoryLabel, formatStatusLabel } from '../i18n/translations';

interface LoanDocumentsSectionProps {
  /** Existing saved application (persisted mode). Leave null when drafting a brand-new unsaved application. */
  application: LoanApplication | null;
  /** Pending queue for unsaved new applications. */
  pendingDocs?: PreparedScannedDocument[];
  onAddPendingDoc?: (doc: PreparedScannedDocument) => void;
  onRemovePendingDoc?: (index: number) => void;
  readOnly?: boolean;
}

export function LoanDocumentsSection({
  application,
  pendingDocs = [],
  onAddPendingDoc,
  onRemovePendingDoc,
  readOnly = false,
}: LoanDocumentsSectionProps) {
  const { loanApplicationDocuments } = useData();
  const { profile, isAdmin } = useAuth();
  const { language, bilingualEnabled, t } = useLanguage();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<LoanDocumentCategory>('Land Record (Patta / Chitta)');
  const [remarks, setRemarks] = useState('');
  const [uploading, setUploading] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    blobUrl?: string;
    category: string;
  } | null>(null);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LoanApplicationDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [contentCache, setContentCache] = useState<Record<string, string>>({});

  const attachedDocs = application
    ? loanApplicationDocuments.filter((d) => d.applicationId === application.id)
    : [];

  const canDeletePersisted =
    Boolean(application) &&
    (isAdmin ||
      ['Draft', 'Submitted', 'Under Verification'].includes(application?.status || ''));

  useEffect(() => {
    return () => {
      if (previewDoc?.blobUrl) {
        URL.revokeObjectURL(previewDoc.blobUrl);
      }
    };
  }, [previewDoc]);

  const closePreview = () => {
    if (previewDoc?.blobUrl) {
      URL.revokeObjectURL(previewDoc.blobUrl);
    }
    setPreviewDoc(null);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !profile) return;

    setUploading(true);
    let successCount = 0;
    try {
      for (const file of files) {
        try {
          const prepared = await prepareScannedFile(file, category, remarks);
          if (application) {
            await uploadApplicationDocument({
              application,
              prepared,
              user: profile,
            });
          } else if (onAddPendingDoc) {
            onAddPendingDoc(prepared);
          }
          successCount += 1;
        } catch (err) {
          notify(
            `${file.name}: ${err instanceof Error ? err.message : 'Failed to process file.'}`,
            'error'
          );
        }
      }

      if (successCount > 0) {
        setRemarks('');
        notify(
          application
            ? `Attached ${successCount} scanned document${successCount > 1 ? 's' : ''} to ${application.applicationNumber}.`
            : `Queued ${successCount} scanned document${successCount > 1 ? 's' : ''} (will upload on Save/Submit).`
        );
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const getOrLoadDataUrl = async (docItem: LoanApplicationDocument): Promise<string> => {
    if (contentCache[docItem.id]) {
      return contentCache[docItem.id];
    }
    const dataUrl = await fetchApplicationDocumentContent(docItem.id);
    setContentCache((prev) => ({ ...prev, [docItem.id]: dataUrl }));
    return dataUrl;
  };

  const handlePreviewPersisted = async (docItem: LoanApplicationDocument) => {
    setLoadingDocId(docItem.id);
    try {
      const dataUrl = await getOrLoadDataUrl(docItem);
      const blobUrl = docItem.mimeType === 'application/pdf' ? dataUrlToBlobUrl(dataUrl) : undefined;
      setPreviewDoc({
        fileName: docItem.fileName,
        mimeType: docItem.mimeType,
        dataUrl,
        blobUrl,
        category: formatDocCategoryLabel(docItem.documentCategory, language, bilingualEnabled),
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load document preview.', 'error');
    } finally {
      setLoadingDocId(null);
    }
  };

  const handlePreviewPending = (p: PreparedScannedDocument) => {
    const blobUrl = p.mimeType === 'application/pdf' ? dataUrlToBlobUrl(p.dataUrl) : undefined;
    setPreviewDoc({
      fileName: p.fileName,
      mimeType: p.mimeType,
      dataUrl: p.dataUrl,
      blobUrl,
      category: formatDocCategoryLabel(p.documentCategory, language, bilingualEnabled),
    });
  };

  const handleDownloadPersisted = async (docItem: LoanApplicationDocument) => {
    setLoadingDocId(docItem.id);
    try {
      const dataUrl = await getOrLoadDataUrl(docItem);
      const blobUrl = dataUrlToBlobUrl(dataUrl);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = docItem.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Download failed.', 'error');
    } finally {
      setLoadingDocId(null);
    }
  };

  const handleDownloadPending = (p: PreparedScannedDocument) => {
    const blobUrl = dataUrlToBlobUrl(p.dataUrl);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = p.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !profile) return;
    setDeleting(true);
    try {
      await deleteApplicationDocument(deleteTarget, profile);
      notify(`Removed attachment ${deleteTarget.fileName}.`);
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove attachment.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const totalCount = attachedDocs.length + pendingDocs.length;

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="w-3.5 h-3.5 text-emerald-900" />
          <h4 className="font-semibold text-slate-900">
            {t('docs.title')} ({totalCount})
          </h4>
        </div>
        <span className="text-[11px] text-slate-500">
          {t('docs.accepted')}
        </span>
      </div>

      {!readOnly && (
        <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">{t('docs.docType')} *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as LoanDocumentCategory)}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
              >
                {ALLOWED_DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatDocCategoryLabel(c, language, bilingualEnabled)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <MultilingualInput
                label={t('docs.remarks')}
                value={remarks}
                onValueChange={setRemarks}
                placeholder={t('docs.remarksPlaceholder')}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
              />
            </div>
            <div className="flex items-end">
              <label className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? t('docs.processing') : t('docs.attachFiles')}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  disabled={uploading}
                  onChange={(e) => void handleFilesSelected(e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* List of attached & pending documents */}
      <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
        {attachedDocs.map((docItem) => {
          const isPdf = docItem.mimeType === 'application/pdf';
          const isBusy = loadingDocId === docItem.id;
          return (
            <div
              key={docItem.id}
              className="p-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {isPdf ? (
                  <FileText className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                ) : (
                  <FileImage className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    {formatDocCategoryLabel(docItem.documentCategory, language, bilingualEnabled)}
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    <span className="font-mono">{docItem.fileName}</span> · {formatFileSize(docItem.fileSizeBytes)} · {formatDateDisplay(docItem.createdAt.slice(0, 10))} · {docItem.uploadedByName || 'Staff'}
                  </div>
                  {docItem.remarks && (
                    <div className="text-[11px] text-slate-500 mt-0.5">{docItem.remarks}</div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handlePreviewPersisted(docItem)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  <Eye className="w-3 h-3" />
                  {isBusy ? t('docs.processing') : t('docs.preview')}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDownloadPersisted(docItem)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="w-3 h-3" />
                  {t('docs.download')}
                </button>
                {!readOnly && canDeletePersisted && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(docItem)}
                    className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                    title={t('btn.remove')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {pendingDocs.map((p, idx) => {
          const isPdf = p.mimeType === 'application/pdf';
          return (
            <div
              key={`${p.fileName}-${idx}`}
              className="p-3 flex flex-wrap items-center justify-between gap-3 bg-amber-50/40"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {isPdf ? (
                  <FileText className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                ) : (
                  <FileImage className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">
                    {formatDocCategoryLabel(p.documentCategory, language, bilingualEnabled)}{' '}
                    <span className="text-amber-800 font-normal">({t('docs.queued')})</span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    <span className="font-mono">{p.fileName}</span> · {formatFileSize(p.fileSizeBytes)}
                    {p.wasCompressed ? ` (${formatFileSize(p.originalSizeBytes)})` : ''}
                  </div>
                  {p.remarks && <div className="text-[11px] text-slate-500 mt-0.5">{p.remarks}</div>}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePreviewPending(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Eye className="w-3 h-3" />
                  {t('docs.preview')}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPending(p)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
                >
                  <Download className="w-3 h-3" />
                  {t('docs.download')}
                </button>
                {onRemovePendingDoc && (
                  <button
                    type="button"
                    onClick={() => onRemovePendingDoc(idx)}
                    className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                    title={t('btn.remove')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {totalCount === 0 && (
          <div className="p-4 text-center text-slate-500">
            {t('docs.empty')}
          </div>
        )}
      </div>

      {/* Inline Preview Lightbox */}
      {previewDoc && (
        <div className="fixed inset-0 z-[60] bg-slate-900/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-slate-900 truncate">
                  {previewDoc.category} — {previewDoc.fileName}
                </h4>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="p-1 text-slate-500 hover:text-slate-900"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[400px]">
              {previewDoc.mimeType === 'application/pdf' && previewDoc.blobUrl ? (
                <iframe
                  src={previewDoc.blobUrl}
                  title={previewDoc.fileName}
                  className="w-full h-[70vh] bg-white border border-slate-200 rounded"
                />
              ) : (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.fileName}
                  className="max-w-full max-h-[72vh] object-contain rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t('docs.removeTitle')}
        message={
          deleteTarget
            ? `${formatDocCategoryLabel(deleteTarget.documentCategory, language, bilingualEnabled)} (${deleteTarget.fileName})`
            : ''
        }
        confirmLabel={t('docs.deleteBtn')}
        variant="danger"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}

export function LoanDocumentsModal({
  application,
  onClose,
}: {
  application: LoanApplication | null;
  onClose: () => void;
}) {
  const { language, bilingualEnabled, t, formatName } = useLanguage();
  if (!application) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full shadow-xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {t('docs.modalTitle')} — {application.applicationNumber}
            </h3>
            <p className="text-xs text-slate-500">
              {formatName(application.memberName, application.memberNameTa)} ({application.memberNumber}) ·{' '}
              {formatCropOption(application.cropName, language, bilingualEnabled, application.cropNameTa)} ·{' '}
              {formatStatusLabel(application.status, language, bilingualEnabled)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="Close documents modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[78vh] overflow-y-auto">
          <LoanDocumentsSection application={application} />
        </div>
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            {t('btn.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
