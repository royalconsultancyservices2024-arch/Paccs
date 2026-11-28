import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleAuthProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { StaffInvite, UserProfile } from '../types/paccs';
import { cleanPayload, logAudit } from '../services/paccsService';
import { setAuditActor } from '../utils/auditLogger';

const BOOTSTRAP_ADMIN_EMAIL = 'royalconsultancyservices2024@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  isAdmin: boolean;
  isActiveStaff: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  loading: true,
  authError: null,
  isAdmin: false,
  isActiveStaff: false,
  signInWithGoogle: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setAuditActor(profile);
  }, [profile]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setProfile(null);
        setAuditActor(null);
        setLoading(false);
        return;
      }

      try {
        const userRef = doc(db, 'users', user.uid);
        let snap;
        try {
          snap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        }

        if (snap.exists()) {
          const data = snap.data() as Omit<UserProfile, 'id'>;
          const loaded = { id: snap.id, ...data };
          setProfile(loaded);
          setAuditActor(loaded);
        } else {
          const now = new Date().toISOString();
          const email = (user.email || '').toLowerCase();
          const isBootstrap = email === BOOTSTRAP_ADMIN_EMAIL;

          let matchedInvite: (StaffInvite & { id: string }) | null = null;
          if (!isBootstrap && email) {
            try {
              const invQ = query(
                collection(db, 'staffInvites'),
                where('email', '==', email)
              );
              const invSnap = await getDocs(invQ);
              const activeInv = invSnap.docs
                .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvite, 'id'>) }))
                .find((inv) => inv.status === 'active');
              if (activeInv) {
                matchedInvite = activeInv;
              }
            } catch {
              // No invite match or permission denied; proceed as pending
            }
          }

          const newProfile: Omit<UserProfile, 'id'> = isBootstrap
            ? {
                uid: user.uid,
                email: user.email || BOOTSTRAP_ADMIN_EMAIL,
                displayName: user.displayName || 'PACCS Administrator',
                employeeCode: 'ADMIN-001',
                role: 'admin',
                status: 'active',
                canApproveLoans: true,
                canSanctionLoans: true,
                canIssueLoans: true,
                canManageScaleOfFinance: true,
                canExportData: true,
                createdAt: now,
                updatedAt: now,
                createdBy: user.uid,
              }
            : matchedInvite
              ? {
                  uid: user.uid,
                  email: user.email || matchedInvite.email,
                  displayName: matchedInvite.displayName || user.displayName || 'PACCS Staff',
                  employeeCode: matchedInvite.employeeCode || '',
                  role: matchedInvite.role,
                  status: 'active',
                  canApproveLoans: matchedInvite.canApproveLoans,
                  canSanctionLoans: matchedInvite.canSanctionLoans,
                  canIssueLoans: matchedInvite.canIssueLoans,
                  canManageScaleOfFinance: matchedInvite.canManageScaleOfFinance,
                  canExportData: matchedInvite.canExportData,
                  inviteId: matchedInvite.id,
                  createdAt: now,
                  updatedAt: now,
                  createdBy: user.uid,
                }
              : {
                  uid: user.uid,
                  email: user.email || '',
                  displayName: user.displayName || 'New Operator',
                  role: 'pending',
                  status: 'inactive',
                  canApproveLoans: false,
                  canSanctionLoans: false,
                  canIssueLoans: false,
                  canManageScaleOfFinance: false,
                  canExportData: false,
                  createdAt: now,
                  updatedAt: now,
                  createdBy: user.uid,
                };

          try {
            await setDoc(userRef, cleanPayload(newProfile));
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
          }
          const created = { id: user.uid, ...newProfile };
          setProfile(created);
          setAuditActor(created);

          if (created.status === 'active') {
            await logAudit({
              action: isBootstrap ? 'BOOTSTRAP_ADMIN_PROVISIONED' : 'STAFF_ACCOUNT_ACTIVATED',
              operationType: 'ACCESS',
              module: 'User Management',
              collectionName: 'users',
              recordId: user.uid,
              recordLabel: created.email,
              details: `Provisioned ${created.role} account on sign-in.`,
              severity: 'sensitive',
              user: created,
            });
          }
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize user session.');
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const signOut = async () => {
    if (profile && (profile.role === 'admin' || profile.role === 'staff') && profile.status === 'active') {
      try {
        await logAudit({
          action: 'USER_SIGN_OUT',
          operationType: 'ACCESS',
          module: 'User Management',
          collectionName: 'users',
          recordId: profile.uid,
          recordLabel: profile.email,
          details: 'User signed out of PACCS KCC Workspace.',
          severity: 'info',
          user: profile,
        });
      } catch {
        // Non-blocking on sign-out
      }
    }
    await firebaseSignOut(auth);
    setAuditActor(null);
    setProfile(null);
  };

  const isAdmin =
    Boolean(profile && profile.role === 'admin' && profile.status === 'active') ||
    (firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL &&
      firebaseUser?.emailVerified === true);

  const isActiveStaff =
    isAdmin ||
    Boolean(profile && (profile.role === 'staff' || profile.role === 'admin') && profile.status === 'active');

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        authError,
        isAdmin,
        isActiveStaff,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
