import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { saveRecord, removeRecord } from '../services/paccsService';
import {
  LoanApplication,
  LoanApplicationDocument,
  LoanDocumentCategory,
  UserProfile,
} from '../types/paccs';
import { generateSafeId } from '../utils/paccsUtils';

export const ALLOWED_DOCUMENT_CATEGORIES: LoanDocumentCategory[] = [
  'Land Record (Patta / Chitta)',
  'ID Proof (Aadhaar / PAN / Voter ID)',
  'Signed KCC Application Form',
  'Cultivation / Adangal Proof',
  'Guarantor Identity / Consent',
  'DCCB Bank Passbook',
  'Other Supporting Document',
];

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type AllowedDocMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export interface PreparedScannedDocument {
  documentCategory: LoanDocumentCategory;
  fileName: string;
  mimeType: AllowedDocMimeType;
  fileSizeBytes: number;
  dataUrl: string;
  remarks: string;
  wasCompressed: boolean;
  originalSizeBytes: number;
}

const MAX_DATA_URL_CHARS = 900_000;
const MAX_RAW_PDF_BYTES = 650_000;
const MAX_IMAGE_INPUT_BYTES = 15 * 1024 * 1024;

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._\- ]+/g, '_').trim();
  return (cleaned || 'scanned_document').slice(0, 180);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageFile(file: File): Promise<{ dataUrl: string; mimeType: 'image/jpeg'; sizeBytes: number; compressed: boolean }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas is unavailable for image processing.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > MAX_DATA_URL_CHARS && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > MAX_DATA_URL_CHARS) {
          reject(new Error('Image remains too large after compression. Please use a smaller scan resolution.'));
          return;
        }

        const approxBytes = Math.round((dataUrl.length * 3) / 4);
        resolve({
          dataUrl,
          mimeType: 'image/jpeg',
          sizeBytes: approxBytes,
          compressed: true,
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to compress scanned image.'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Selected file could not be decoded as a valid image.'));
    };

    img.src = objectUrl;
  });
}

export async function prepareScannedFile(
  file: File,
  documentCategory: LoanDocumentCategory,
  remarks = ''
): Promise<PreparedScannedDocument> {
  const mime = file.type as AllowedDocMimeType;
  if (!ALLOWED_MIME_TYPES.includes(mime)) {
    throw new Error('Unsupported file type. Only JPG, PNG, WebP images and PDF scans are allowed.');
  }

  const safeName = sanitizeFileName(file.name);

  if (mime === 'application/pdf') {
    if (file.size > MAX_RAW_PDF_BYTES) {
      throw new Error('PDF scan exceeds 650 KB limit. Please compress the PDF or upload scanned pages as JPG/PNG images.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl.startsWith('data:application/pdf;base64,') || dataUrl.length > MAX_DATA_URL_CHARS) {
      throw new Error('Encoded PDF exceeds document storage limit (650 KB max).');
    }
    return {
      documentCategory,
      fileName: safeName,
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
      dataUrl,
      remarks: remarks.trim().slice(0, 500),
      wasCompressed: false,
      originalSizeBytes: file.size,
    };
  }

  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Image file exceeds 15 MB maximum upload size.');
  }

  const compressed = await compressImageFile(file);
  const jpegName = safeName.replace(/\.[^.]+$/, '') + '.jpg';

  return {
    documentCategory,
    fileName: jpegName.slice(0, 200),
    mimeType: compressed.mimeType,
    fileSizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
    remarks: remarks.trim().slice(0, 500),
    wasCompressed: compressed.compressed,
    originalSizeBytes: file.size,
  };
}

export async function uploadApplicationDocument(params: {
  application: Pick<
    LoanApplication,
    'id' | 'applicationNumber' | 'memberId' | 'memberNumber' | 'memberName'
  >;
  prepared: PreparedScannedDocument;
  user: UserProfile;
}): Promise<string> {
  const { application, prepared, user } = params;
  const docId = generateSafeId('doc');
  const now = new Date().toISOString();

  const metaPayload = {
    applicationId: application.id,
    applicationNumber: application.applicationNumber,
    memberId: application.memberId,
    memberNumber: application.memberNumber,
    memberName: application.memberName,
    documentCategory: prepared.documentCategory,
    fileName: prepared.fileName,
    mimeType: prepared.mimeType,
    fileSizeBytes: prepared.fileSizeBytes,
    remarks: prepared.remarks,
    uploadedByUid: user.uid,
    uploadedByName: user.displayName || user.email,
    createdAt: now,
    updatedAt: now,
  };

  await saveRecord('loanApplicationDocuments', docId, metaPayload, true, {
    action: 'ATTACH_APPLICATION_DOCUMENT',
    recordLabel: `${application.applicationNumber} · ${prepared.documentCategory}`,
    details: `Attached ${prepared.fileName} (${formatFileSize(prepared.fileSizeBytes)})`,
    severity: 'sensitive',
    user,
  });

  try {
    await setDoc(doc(db, 'loanApplicationDocuments', docId, 'content', 'file'), {
      dataUrl: prepared.dataUrl,
      mimeType: prepared.mimeType,
      createdAt: now,
    });
  } catch (err) {
    // Roll back metadata document if binary payload write fails
    try {
      await deleteDoc(doc(db, 'loanApplicationDocuments', docId));
    } catch {
      // Best-effort cleanup
    }
    handleFirestoreError(err, OperationType.CREATE, `loanApplicationDocuments/${docId}/content/file`);
  }

  return docId;
}

export async function fetchApplicationDocumentContent(docId: string): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'loanApplicationDocuments', docId, 'content', 'file'));
    if (!snap.exists()) {
      throw new Error('Document file payload was not found.');
    }
    const data = snap.data() as { dataUrl?: string };
    if (!data.dataUrl) {
      throw new Error('Stored document payload is empty.');
    }
    return data.dataUrl;
  } catch (err) {
    if (err instanceof Error && err.message.includes('payload')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, `loanApplicationDocuments/${docId}/content/file`);
  }
}

export async function deleteApplicationDocument(
  docRecord: LoanApplicationDocument,
  user: UserProfile
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'loanApplicationDocuments', docRecord.id, 'content', 'file'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `loanApplicationDocuments/${docRecord.id}/content/file`);
  }

  await removeRecord('loanApplicationDocuments', docRecord.id, {
    action: 'REMOVE_APPLICATION_DOCUMENT',
    recordLabel: `${docRecord.applicationNumber || docRecord.applicationId} · ${docRecord.fileName}`,
    details: `Removed ${docRecord.documentCategory} (${docRecord.fileName})`,
    severity: 'critical',
    user,
  });
}

export function dataUrlToBlobUrl(dataUrl: string): string {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64$/);
  if (!mimeMatch || !base64) {
    throw new Error('Invalid or unsupported document encoding.');
  }
  const mime = mimeMatch[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
