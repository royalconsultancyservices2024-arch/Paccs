import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { AuditOperationType, AuditSeverity, UserProfile } from '../types/paccs';
import {
  auditCrudMutation,
  AuditOptions,
  recordAuditEvent,
} from '../utils/auditLogger';

export type { AuditOptions };

export function cleanPayload<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

export async function logAudit(params: {
  action: string;
  operationType?: AuditOperationType;
  module: string;
  collectionName?: string;
  recordId: string;
  recordLabel?: string;
  details?: string;
  changedFields?: string[];
  changesSummary?: string;
  severity?: AuditSeverity;
  user?: UserProfile | null;
}): Promise<void> {
  await recordAuditEvent(params);
}

export async function saveRecord<T extends Record<string, unknown>>(
  collectionName: string,
  id: string,
  data: T,
  isNew: boolean,
  auditOptions?: AuditOptions
): Promise<void> {
  const cleaned = cleanPayload(data);
  let previousData: Record<string, unknown> | null = null;

  // Capture existing record snapshot prior to update so automatic field diffs can be audited
  if (!isNew && collectionName !== 'auditLogs' && !auditOptions?.skipAudit) {
    try {
      const existingSnap = await getDoc(doc(db, collectionName, id));
      if (existingSnap.exists()) {
        previousData = existingSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Proceed with mutation; diff will still record incoming fields
    }
  }

  try {
    if (isNew) {
      await setDoc(doc(db, collectionName, id), cleaned);
    } else {
      await updateDoc(doc(db, collectionName, id), cleaned);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `${collectionName}/${id}`
    );
  }

  await auditCrudMutation({
    collectionName,
    recordId: id,
    mode: isNew ? 'CREATE' : 'UPDATE',
    previousData,
    newData: cleaned,
    options: auditOptions,
  });
}

export async function removeRecord(
  collectionName: string,
  id: string,
  auditOptions?: AuditOptions
): Promise<void> {
  let previousData: Record<string, unknown> | null = null;
  if (collectionName !== 'auditLogs' && !auditOptions?.skipAudit) {
    try {
      const existingSnap = await getDoc(doc(db, collectionName, id));
      if (existingSnap.exists()) {
        previousData = existingSnap.data() as Record<string, unknown>;
      }
    } catch {
      // Proceed with delete
    }
  }

  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${id}`);
  }

  await auditCrudMutation({
    collectionName,
    recordId: id,
    mode: 'DELETE',
    previousData,
    newData: null,
    options: auditOptions,
  });
}

export async function batchWriteRecords(
  items: { collectionName: string; id: string; data: Record<string, unknown> }[],
  auditOptions?: AuditOptions
): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(collection(db, item.collectionName), item.id), cleanPayload(item.data));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, chunk[0]?.collectionName || 'batch');
    }
  }

  if (items.length > 0 && !auditOptions?.skipAudit) {
    const collections = Array.from(new Set(items.map((x) => x.collectionName)));
    const primaryCol = collections[0];
    await auditCrudMutation({
      collectionName: primaryCol,
      recordId: auditOptions?.recordLabel || `batch_${items.length}`,
      mode: 'BATCH_WRITE',
      options: {
        ...auditOptions,
        recordLabel: auditOptions?.recordLabel || `${items.length} records (${collections.join(', ')})`,
        details: auditOptions?.details || `Batch wrote ${items.length} records across ${collections.join(', ')}`,
      },
    });
  }
}

export async function batchDeleteRecords(
  items: { collectionName: string; id: string }[]
): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.delete(doc(collection(db, item.collectionName), item.id));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, chunk[0]?.collectionName || 'batch');
    }
  }
}

