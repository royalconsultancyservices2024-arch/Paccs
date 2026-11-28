import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { AuditOperationType, AuditSeverity, UserProfile } from '../types/paccs';
import { generateSafeId, maskSensitiveValue } from './paccsUtils';

export interface AuditActor {
  uid: string;
  email: string;
  displayName: string;
  role: string;
}

export interface AuditOptions {
  skipAudit?: boolean;
  action?: string;
  operationType?: AuditOperationType;
  module?: string;
  recordLabel?: string;
  details?: string;
  severity?: AuditSeverity;
  user?: UserProfile | null;
}

let activeAuditActor: UserProfile | null = null;

export function setAuditActor(user: UserProfile | null): void {
  activeAuditActor = user;
}

export function resolveAuditActor(explicitUser?: UserProfile | null): AuditActor | null {
  const actor = explicitUser ?? activeAuditActor;
  if (actor && actor.uid && actor.email) {
    return {
      uid: actor.uid,
      email: actor.email,
      displayName: actor.displayName || actor.email,
      role: actor.role || 'staff',
    };
  }
  const fbUser = auth.currentUser;
  if (fbUser && fbUser.uid && fbUser.email) {
    return {
      uid: fbUser.uid,
      email: fbUser.email,
      displayName: fbUser.displayName || fbUser.email,
      role: 'staff',
    };
  }
  return null;
}

const COLLECTION_MODULE_MAP: Record<string, string> = {
  members: 'Member Master',
  landRecords: 'Land Record Master',
  cultivationRecords: 'Cultivation Record',
  scaleOfFinance: 'Scale of Finance Master',
  guarantors: 'Guarantor Master',
  loanApplications: 'KCC Loan Application',
  loanApplicationLandDetails: 'KCC Application Land Details',
  loanApplicationDocuments: 'KCC Loan Documents',
  loanSanctions: 'Loan Sanction',
  loanIssues: 'KCC Loan Issue',
  loanRenewals: 'Loan Renewal',
  societySettings: 'Settings',
  crops: 'Crop Master',
  seasons: 'Season Master',
  users: 'User Management',
  staffInvites: 'User Management',
  backupHistory: 'Backup & Restore',
};

const COLLECTION_ENTITY_CODE: Record<string, string> = {
  members: 'MEMBER',
  landRecords: 'LAND_RECORD',
  cultivationRecords: 'CULTIVATION',
  scaleOfFinance: 'SCALE_OF_FINANCE',
  guarantors: 'GUARANTOR',
  loanApplications: 'KCC_APPLICATION',
  loanApplicationLandDetails: 'APPLICATION_LAND_DETAIL',
  loanApplicationDocuments: 'APPLICATION_DOCUMENT',
  loanSanctions: 'LOAN_SANCTION',
  loanIssues: 'LOAN_ISSUE',
  loanRenewals: 'LOAN_RENEWAL',
  societySettings: 'SOCIETY_SETTINGS',
  crops: 'CROP',
  seasons: 'SEASON',
  users: 'USER_ACCOUNT',
  staffInvites: 'STAFF_INVITE',
  backupHistory: 'BACKUP_RECORD',
};

const SENSITIVE_PII_KEYS = new Set([
  'aadhaarNumber',
  'dccbAccountNumber',
  'panNumber',
  'rationCardNumber',
  'password',
  'passwordHash',
  'token',
  'secret',
]);

const IGNORED_DIFF_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
  'isDemoData',
]);

const STATUS_KEYS = ['status', 'loanStatus', 'membershipStatus', 'guarantorStatus'];

function sanitizeForLog(obj: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }
  return result;
}

function formatAuditValue(key: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  if (SENSITIVE_PII_KEYS.has(key)) {
    return maskSensitiveValue(String(value));
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    return value.length > 60 ? `${value.slice(0, 57)}...` : value;
  }
  if (Array.isArray(value)) {
    return `[${value.length} items]`;
  }
  if (typeof value === 'object') {
    return '{object}';
  }
  return String(value);
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a === undefined || a === null || a === '') && (b === undefined || b === null || b === '')) {
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

function deriveRecordLabel(
  collectionName: string,
  recordId: string,
  data?: Record<string, unknown> | null
): string {
  if (!data) return recordId;
  switch (collectionName) {
    case 'members':
      return [data.memberNumber, data.memberName].filter(Boolean).join(' - ') || recordId;
    case 'landRecords':
      return data.surveyNumber
        ? `SF ${data.surveyNumber}${data.subdivisionNumber ? `/${data.subdivisionNumber}` : ''} (${data.memberName || data.memberNumber || ''})`
        : recordId;
    case 'cultivationRecords':
      return [data.memberName || data.memberNumber, data.cropName, data.seasonName].filter(Boolean).join(' · ') || recordId;
    case 'scaleOfFinance':
      return data.cropName ? `${data.cropName} · ${data.seasonName || ''} (${data.financialYear || ''})` : recordId;
    case 'guarantors':
      return [data.guarantorNumber, data.guarantorName].filter(Boolean).join(' - ') || recordId;
    case 'loanApplications':
      return data.applicationNumber
        ? `${data.applicationNumber}${data.memberName ? ` (${data.memberName})` : ''}`
        : recordId;
    case 'loanApplicationLandDetails':
      return data.surveyNumber
        ? `SF ${data.surveyNumber}${data.subdivisionNumber ? `/${data.subdivisionNumber}` : ''}${data.applicationNumber ? ` · ${data.applicationNumber}` : ''}`
        : recordId;
    case 'loanApplicationDocuments':
      return data.fileName
        ? `${data.fileName}${data.applicationNumber ? ` (${data.applicationNumber})` : ''}`
        : recordId;
    case 'loanSanctions':
      return [data.sanctionOrderNumber, data.loanAccountNumber].filter(Boolean).join(' / ') || recordId;
    case 'loanIssues':
      return data.loanAccountNumber
        ? `${data.loanAccountNumber}${data.memberName ? ` (${data.memberName})` : ''}`
        : recordId;
    case 'loanRenewals':
      return data.loanAccountNumber
        ? `${data.loanAccountNumber}${data.memberName ? ` (${data.memberName})` : ''}`
        : recordId;
    case 'societySettings':
      return String(data.societyName || data.societyCode || 'Society Settings');
    case 'crops':
      return [data.cropCode, data.cropName].filter(Boolean).join(' - ') || recordId;
    case 'seasons':
      return [data.seasonCode, data.seasonName].filter(Boolean).join(' - ') || recordId;
    case 'users':
    case 'staffInvites':
      return String(data.email || data.displayName || recordId);
    case 'backupHistory':
      return String(data.fileName || recordId);
    default:
      return recordId;
  }
}

export function computeFieldDiff(
  previousData: Record<string, unknown> | null | undefined,
  newData: Record<string, unknown> | null | undefined
): { changedFields: string[]; changesSummary: string } {
  if (!newData && previousData) {
    // Delete diff
    const previewKeys = Object.keys(previousData)
      .filter((k) => !IGNORED_DIFF_KEYS.has(k) && typeof previousData[k] !== 'object')
      .slice(0, 6);
    const summary = previewKeys
      .map((k) => `${k}: ${formatAuditValue(k, previousData[k])}`)
      .join('; ');
    return {
      changedFields: previewKeys.slice(0, 40),
      changesSummary: summary ? `Deleted snapshot -> ${summary}` : 'Record permanently removed',
    };
  }

  if (!previousData && newData) {
    // Create diff
    const keys = Object.keys(newData).filter(
      (k) => !IGNORED_DIFF_KEYS.has(k) && newData[k] !== undefined && newData[k] !== ''
    );
    const highlight = keys
      .filter((k) => typeof newData[k] !== 'object' || Array.isArray(newData[k]))
      .slice(0, 8)
      .map((k) => `${k}=${formatAuditValue(k, newData[k])}`)
      .join('; ');
    return {
      changedFields: keys.slice(0, 40).map((k) => k.slice(0, 60)),
      changesSummary: highlight ? `Created with ${highlight}` : 'Record created',
    };
  }

  if (!previousData || !newData) {
    return { changedFields: [], changesSummary: '' };
  }

  const keys = Array.from(new Set([...Object.keys(previousData), ...Object.keys(newData)])).filter(
    (k) => !IGNORED_DIFF_KEYS.has(k)
  );
  const changed: string[] = [];
  const summaryParts: string[] = [];

  for (const key of keys) {
    const oldVal = previousData[key];
    const nextVal = newData[key];
    // For partial updates, skip keys absent in newData
    if (!(key in newData)) continue;
    if (!valuesEqual(oldVal, nextVal)) {
      changed.push(key.slice(0, 60));
      if (summaryParts.length < 10) {
        summaryParts.push(
          `${key}: ${formatAuditValue(key, oldVal)} -> ${formatAuditValue(key, nextVal)}`
        );
      }
    }
  }

  return {
    changedFields: changed.slice(0, 40),
    changesSummary: summaryParts.join('; '),
  };
}

function classifyOperation(params: {
  collectionName: string;
  mode: 'CREATE' | 'UPDATE' | 'DELETE' | 'BATCH_WRITE';
  previousData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  changedFields: string[];
}): {
  action: string;
  operationType: AuditOperationType;
  severity: AuditSeverity;
} {
  const { collectionName, mode, previousData, newData, changedFields } = params;
  const entity = COLLECTION_ENTITY_CODE[collectionName] || collectionName.toUpperCase();

  if (mode === 'DELETE') {
    return {
      action: `DELETE_${entity}`,
      operationType: 'DELETE',
      severity: 'critical',
    };
  }

  if (mode === 'BATCH_WRITE') {
    return {
      action: `BATCH_IMPORT_${entity}`,
      operationType: 'BULK_IMPORT',
      severity: 'sensitive',
    };
  }

  if (collectionName === 'societySettings') {
    return {
      action: 'UPDATE_SOCIETY_SETTINGS',
      operationType: 'SETTINGS_UPDATE',
      severity: 'critical',
    };
  }

  if (collectionName === 'users') {
    const statusChanged = changedFields.includes('status');
    const roleChanged = changedFields.includes('role');
    return {
      action: roleChanged
        ? 'UPDATE_USER_ROLE'
        : statusChanged
          ? 'TOGGLE_USER_STATUS'
          : 'UPDATE_USER_PERMISSIONS',
      operationType: statusChanged && !roleChanged ? 'STATUS_CHANGE' : 'SETTINGS_UPDATE',
      severity: 'critical',
    };
  }

  if (collectionName === 'staffInvites' && mode === 'CREATE') {
    return {
      action: 'CREATE_STAFF_INVITE',
      operationType: 'CREATE',
      severity: 'sensitive',
    };
  }

  if (collectionName === 'loanApplications') {
    const nextStatus = newData?.status as string | undefined;
    const prevStatus = previousData?.status as string | undefined;
    if (nextStatus && nextStatus !== prevStatus) {
      if (nextStatus === 'Approved') {
        return { action: 'APPROVE_LOAN_APPLICATION', operationType: 'APPROVAL', severity: 'critical' };
      }
      if (nextStatus === 'Rejected') {
        return { action: 'REJECT_LOAN_APPLICATION', operationType: 'APPROVAL', severity: 'critical' };
      }
      if (nextStatus === 'Sanctioned') {
        return { action: 'SANCTION_LOAN_APPLICATION', operationType: 'APPROVAL', severity: 'critical' };
      }
      if (nextStatus === 'Issued') {
        return { action: 'ISSUE_LOAN_APPLICATION', operationType: 'STATUS_CHANGE', severity: 'critical' };
      }
      return {
        action: `APP_STATUS_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
        operationType: 'STATUS_CHANGE',
        severity: 'sensitive',
      };
    }
  }

  if (collectionName === 'loanSanctions' && mode === 'CREATE') {
    return { action: 'SANCTION_KCC_LOAN', operationType: 'APPROVAL', severity: 'critical' };
  }
  if (collectionName === 'loanIssues' && mode === 'CREATE') {
    return { action: 'ISSUE_KCC_LOAN', operationType: 'CREATE', severity: 'critical' };
  }
  if (collectionName === 'loanRenewals' && mode === 'CREATE') {
    return { action: 'RENEW_KCC_LOAN', operationType: 'CREATE', severity: 'critical' };
  }
  if (collectionName === 'cultivationRecords' && newData?.overrideApproved === true) {
    return {
      action: mode === 'CREATE' ? 'CREATE_CULTIVATION_OVERRIDE' : 'UPDATE_CULTIVATION_OVERRIDE',
      operationType: mode,
      severity: 'sensitive',
    };
  }

  if (mode === 'UPDATE') {
    const touchedStatus = STATUS_KEYS.find(
      (k) => changedFields.includes(k) && newData && previousData && newData[k] !== previousData[k]
    );
    if (touchedStatus && newData) {
      const val = String(newData[touchedStatus] || '').toUpperCase().replace(/\s+/g, '_');
      return {
        action: `STATUS_${entity}_${val}`.slice(0, 80),
        operationType: 'STATUS_CHANGE',
        severity: 'sensitive',
      };
    }
  }

  const sensitiveCollections = new Set([
    'scaleOfFinance',
    'loanApplications',
    'loanSanctions',
    'loanIssues',
    'loanRenewals',
    'backupHistory',
  ]);

  return {
    action: `${mode}_${entity}`.slice(0, 80),
    operationType: mode,
    severity: sensitiveCollections.has(collectionName) ? 'sensitive' : 'info',
  };
}

export async function recordAuditEvent(params: {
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
  const actor = resolveAuditActor(params.user);
  if (!actor) return;

  const id = generateSafeId('audit');
  const payload = sanitizeForLog({
    action: params.action.slice(0, 80),
    operationType: params.operationType,
    module: params.module.slice(0, 80),
    collectionName: params.collectionName ? params.collectionName.slice(0, 80) : undefined,
    recordId: params.recordId.slice(0, 128),
    recordLabel: (params.recordLabel || '').slice(0, 200),
    details: (params.details || '').slice(0, 1000),
    changedFields: params.changedFields?.slice(0, 40).map((f) => String(f).slice(0, 60)),
    changesSummary: params.changesSummary ? params.changesSummary.slice(0, 1500) : undefined,
    severity: params.severity || 'info',
    performedByUid: actor.uid,
    performedByEmail: actor.email.slice(0, 200),
    performedByName: actor.displayName.slice(0, 150),
    performedByRole: actor.role.slice(0, 40),
    createdAt: new Date().toISOString(),
  });

  try {
    // Firestore collection `auditLogs` (corresponding to `audit_logs` in PostgreSQL reference DDL)
    await setDoc(doc(db, 'auditLogs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function auditCrudMutation(params: {
  collectionName: string;
  recordId: string;
  mode: 'CREATE' | 'UPDATE' | 'DELETE' | 'BATCH_WRITE';
  previousData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  options?: AuditOptions;
}): Promise<void> {
  if (params.collectionName === 'auditLogs') return;
  if (params.options?.skipAudit) return;

  const { changedFields, changesSummary } = computeFieldDiff(params.previousData, params.newData);
  const classified = classifyOperation({
    collectionName: params.collectionName,
    mode: params.mode,
    previousData: params.previousData,
    newData: params.newData,
    changedFields,
  });

  const moduleName =
    params.options?.module ||
    COLLECTION_MODULE_MAP[params.collectionName] ||
    params.collectionName;

  const recordLabel =
    params.options?.recordLabel ||
    deriveRecordLabel(
      params.collectionName,
      params.recordId,
      params.newData || params.previousData
    );

  const details =
    params.options?.details ||
    changesSummary ||
    `${classified.action} on ${moduleName}`;

  await recordAuditEvent({
    action: params.options?.action || classified.action,
    operationType: params.options?.operationType || classified.operationType,
    module: moduleName,
    collectionName: params.collectionName,
    recordId: params.recordId,
    recordLabel,
    details,
    changedFields,
    changesSummary,
    severity: params.options?.severity || classified.severity,
    user: params.options?.user,
  });
}
