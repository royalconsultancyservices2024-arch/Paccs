import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  AuditLog,
  BackupHistory,
  CropMaster,
  CultivationRecord,
  Guarantor,
  LandRecord,
  LoanApplication,
  LoanApplicationDocument,
  LoanApplicationLandDetail,
  LoanIssue,
  LoanRenewal,
  LoanSanction,
  Member,
  ScaleOfFinance,
  SeasonMaster,
  SocietySettings,
  StaffInvite,
  UserProfile,
} from '../types/paccs';
import { useAuth } from './AuthContext';
import { seedDemonstrationData } from '../services/seedService';

interface DataContextValue {
  loadingData: boolean;
  society: SocietySettings | null;
  users: UserProfile[];
  staffInvites: StaffInvite[];
  crops: CropMaster[];
  seasons: SeasonMaster[];
  members: Member[];
  landRecords: LandRecord[];
  cultivationRecords: CultivationRecord[];
  scaleOfFinance: ScaleOfFinance[];
  guarantors: Guarantor[];
  loanApplications: LoanApplication[];
  loanApplicationLandDetails: LoanApplicationLandDetail[];
  loanApplicationDocuments: LoanApplicationDocument[];
  loanSanctions: LoanSanction[];
  loanIssues: LoanIssue[];
  loanRenewals: LoanRenewal[];
  auditLogs: AuditLog[];
  backupHistory: BackupHistory[];
}

const DataContext = createContext<DataContextValue>({
  loadingData: true,
  society: null,
  users: [],
  staffInvites: [],
  crops: [],
  seasons: [],
  members: [],
  landRecords: [],
  cultivationRecords: [],
  scaleOfFinance: [],
  guarantors: [],
  loanApplications: [],
  loanApplicationLandDetails: [],
  loanApplicationDocuments: [],
  loanSanctions: [],
  loanIssues: [],
  loanRenewals: [],
  auditLogs: [],
  backupHistory: [],
});

export function useData() {
  return useContext(DataContext);
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, isAdmin, isActiveStaff } = useAuth();
  const [loadingData, setLoadingData] = useState(true);

  const [society, setSociety] = useState<SocietySettings | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);
  const [crops, setCrops] = useState<CropMaster[]>([]);
  const [seasons, setSeasons] = useState<SeasonMaster[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [landRecords, setLandRecords] = useState<LandRecord[]>([]);
  const [cultivationRecords, setCultivationRecords] = useState<CultivationRecord[]>([]);
  const [scaleOfFinance, setScaleOfFinance] = useState<ScaleOfFinance[]>([]);
  const [guarantors, setGuarantors] = useState<Guarantor[]>([]);
  const [loanApplications, setLoanApplications] = useState<LoanApplication[]>([]);
  const [loanApplicationLandDetails, setLoanApplicationLandDetails] = useState<LoanApplicationLandDetail[]>([]);
  const [loanApplicationDocuments, setLoanApplicationDocuments] = useState<LoanApplicationDocument[]>([]);
  const [loanSanctions, setLoanSanctions] = useState<LoanSanction[]>([]);
  const [loanIssues, setLoanIssues] = useState<LoanIssue[]>([]);
  const [loanRenewals, setLoanRenewals] = useState<LoanRenewal[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupHistory[]>([]);

  const autoSeededRef = useRef(false);

  useEffect(() => {
    if (!firebaseUser || !isActiveStaff) {
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    const unsubs: (() => void)[] = [];

    const subscribeCol = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      orderField?: string
    ) => {
      const ref = orderField
        ? query(collection(db, colName), orderBy(orderField, 'desc'))
        : collection(db, colName);
      const unsub = onSnapshot(
        ref,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T));
          setter(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colName)
      );
      unsubs.push(unsub);
    };

    // Society settings listener + initial demo seed check for Admin
    const settingsUnsub = onSnapshot(
      collection(db, 'societySettings'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SocietySettings, 'id'>),
        }));
        const main = list.find((s) => s.id === 'main') || list[0] || null;
        setSociety(main);
        setLoadingData(false);

        if (!main && isAdmin && profile && !autoSeededRef.current) {
          autoSeededRef.current = true;
          void seedDemonstrationData(profile).catch((e) => {
            console.error('Initial demonstration seed skipped/failed:', e);
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'societySettings')
    );
    unsubs.push(settingsUnsub);

    subscribeCol<CropMaster>('crops', setCrops);
    subscribeCol<SeasonMaster>('seasons', setSeasons);
    subscribeCol<Member>('members', setMembers, 'createdAt');
    subscribeCol<LandRecord>('landRecords', setLandRecords, 'createdAt');
    subscribeCol<CultivationRecord>('cultivationRecords', setCultivationRecords, 'createdAt');
    subscribeCol<ScaleOfFinance>('scaleOfFinance', setScaleOfFinance, 'createdAt');
    subscribeCol<Guarantor>('guarantors', setGuarantors, 'createdAt');
    subscribeCol<LoanApplication>('loanApplications', setLoanApplications, 'createdAt');
    subscribeCol<LoanApplicationLandDetail>('loanApplicationLandDetails', setLoanApplicationLandDetails, 'createdAt');
    subscribeCol<LoanApplicationDocument>('loanApplicationDocuments', setLoanApplicationDocuments, 'createdAt');
    subscribeCol<LoanSanction>('loanSanctions', setLoanSanctions, 'createdAt');
    subscribeCol<LoanIssue>('loanIssues', setLoanIssues, 'createdAt');
    subscribeCol<LoanRenewal>('loanRenewals', setLoanRenewals, 'createdAt');
    subscribeCol<AuditLog>('auditLogs', setAuditLogs, 'createdAt');

    if (isAdmin) {
      subscribeCol<UserProfile>('users', setUsers, 'createdAt');
      subscribeCol<StaffInvite>('staffInvites', setStaffInvites, 'createdAt');
      subscribeCol<BackupHistory>('backupHistory', setBackupHistory, 'createdAt');
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, isAdmin, isActiveStaff, profile]);

  return (
    <DataContext.Provider
      value={{
        loadingData,
        society,
        users,
        staffInvites,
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
        auditLogs,
        backupHistory,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}
