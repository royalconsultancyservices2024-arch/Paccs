import React, { useState } from 'react';
import { Plus, Edit2, Power, X } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { StaffInvite, UserProfile } from '../types/paccs';
import { removeRecord, saveRecord } from '../services/paccsService';
import { formatDateDisplay, generateSafeId } from '../utils/paccsUtils';
import { StatusText } from '../components/StatusText';

export function UsersPage() {
  const { users, staffInvites } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    displayName: '',
    employeeCode: '',
    role: 'staff' as 'admin' | 'staff',
    canApproveLoans: false,
    canSanctionLoans: false,
    canIssueLoans: false,
    canManageScaleOfFinance: false,
    canExportData: true,
  });

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        Access restricted to PACCS Administrators.
      </div>
    );
  }

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const email = inviteForm.email.trim().toLowerCase();
    if (!email || !inviteForm.displayName.trim()) {
      notify('Email and Display Name are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = generateSafeId('inv');
      const payload = {
        email,
        displayName: inviteForm.displayName.trim(),
        employeeCode: inviteForm.employeeCode.trim(),
        role: inviteForm.role,
        status: 'active',
        canApproveLoans: inviteForm.role === 'admin' ? true : inviteForm.canApproveLoans,
        canSanctionLoans: inviteForm.role === 'admin' ? true : inviteForm.canSanctionLoans,
        canIssueLoans: inviteForm.role === 'admin' ? true : inviteForm.canIssueLoans,
        canManageScaleOfFinance: inviteForm.role === 'admin' ? true : inviteForm.canManageScaleOfFinance,
        canExportData: inviteForm.role === 'admin' ? true : inviteForm.canExportData,
        createdAt: now,
        updatedAt: now,
        createdBy: profile.uid,
      };
      await saveRecord('staffInvites', id, payload, true, {
        recordLabel: `${email} (${inviteForm.role})`,
        details: 'Pre-authorized staff account created.',
      });
      notify(`Staff authorization added for ${email}. They will automatically activate on Google Sign-In.`);
      setInviteOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to authorize staff user.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !profile) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await saveRecord(
        'users',
        editingUser.id,
        {
          displayName: editingUser.displayName,
          employeeCode: editingUser.employeeCode || '',
          role: editingUser.role,
          status: editingUser.status,
          canApproveLoans: Boolean(editingUser.canApproveLoans),
          canSanctionLoans: Boolean(editingUser.canSanctionLoans),
          canIssueLoans: Boolean(editingUser.canIssueLoans),
          canManageScaleOfFinance: Boolean(editingUser.canManageScaleOfFinance),
          canExportData: Boolean(editingUser.canExportData),
          updatedAt: now,
        },
        false,
        {
          recordLabel: editingUser.email,
        }
      );
      notify(`Updated permissions for ${editingUser.email}.`);
      setEditingUser(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update user.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleUserStatus = async (u: UserProfile) => {
    if (!profile || u.uid === profile.uid) {
      notify('You cannot deactivate your own active administrator session.', 'error');
      return;
    }
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    await saveRecord(
      'users',
      u.id,
      { status: nextStatus, updatedAt: new Date().toISOString() },
      false,
      {
        action: 'TOGGLE_USER_STATUS',
        recordLabel: u.email,
      }
    );
    notify(`Account ${u.email} marked ${nextStatus}.`);
  };

  const revokeInvite = async (inv: StaffInvite) => {
    if (!profile) return;
    await removeRecord('staffInvites', inv.id, {
      action: 'REVOKE_STAFF_INVITE',
      recordLabel: inv.email,
    });
    notify(`Removed pre-authorization for ${inv.email}.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Registered Society Accounts</h3>
          <p className="text-xs text-slate-500">Manage staff roles, granular KCC approval/sanction/issue permissions, and account status.</p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Staff Operator
        </button>
      </div>

      {/* Registered Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Name / Emp Code</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Permissions</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const perms = [
                  u.canApproveLoans ? 'Approve' : '',
                  u.canSanctionLoans ? 'Sanction' : '',
                  u.canIssueLoans ? 'Issue' : '',
                  u.canManageScaleOfFinance ? 'Scale of Finance' : '',
                  u.canExportData ? 'Export' : '',
                ].filter(Boolean);

                return (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{u.displayName}</span>
                      <span className="font-mono text-slate-500">{u.employeeCode || '—'}</span>
                    </td>
                    <td className="px-4 py-3 font-mono">{u.email}</td>
                    <td className="px-4 py-3"><StatusText status={u.role} /></td>
                    <td className="px-4 py-3 text-slate-600">
                      {u.role === 'admin' ? 'Full Administrator Access' : perms.join(', ') || 'Basic Data Entry'}
                    </td>
                    <td className="px-4 py-3"><StatusText status={u.status} /></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingUser({ ...u })}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title="Edit Role & Permissions"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleUserStatus(u)}
                        className="p-1.5 text-slate-600 hover:text-amber-700 rounded hover:bg-slate-100"
                        title="Toggle Active/Inactive"
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pre-Authorized Staff Invites */}
      {staffInvites.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h4 className="text-xs font-semibold text-slate-900">Pre-Authorized Staff Email Directory</h4>
          </div>
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Email</th>
                <th className="px-4 py-2.5 font-semibold">Display Name</th>
                <th className="px-4 py-2.5 font-semibold">Role</th>
                <th className="px-4 py-2.5 font-semibold">Created</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffInvites.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-2.5 font-mono">{inv.email}</td>
                  <td className="px-4 py-2.5">{inv.displayName}</td>
                  <td className="px-4 py-2.5"><StatusText status={inv.role} /></td>
                  <td className="px-4 py-2.5">{formatDateDisplay(inv.createdAt)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => void revokeInvite(inv)}
                      className="text-red-700 hover:underline font-medium"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Staff Modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Authorize New Staff Operator</h3>
              <button type="button" onClick={() => setInviteOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvite} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Google Account Email *</label>
                <input type="email" required value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Staff Name *</label>
                  <input type="text" required value={inviteForm.displayName} onChange={(e) => setInviteForm({ ...inviteForm, displayName: e.target.value })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Employee Code</label>
                  <input type="text" value={inviteForm.employeeCode} onChange={(e) => setInviteForm({ ...inviteForm, employeeCode: e.target.value })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Assigned Role</label>
                <select value={inviteForm.role} onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as 'admin' | 'staff' })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  <option value="staff">Staff / Operator</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              {inviteForm.role === 'staff' && (
                <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="font-semibold text-slate-800">Module Permissions</p>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={inviteForm.canApproveLoans} onChange={(e) => setInviteForm({ ...inviteForm, canApproveLoans: e.target.checked })} /> Can Approve / Reject KCC Loans</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={inviteForm.canSanctionLoans} onChange={(e) => setInviteForm({ ...inviteForm, canSanctionLoans: e.target.checked })} /> Can Generate Sanction Orders</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={inviteForm.canIssueLoans} onChange={(e) => setInviteForm({ ...inviteForm, canIssueLoans: e.target.checked })} /> Can Issue / Disburse Loans</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={inviteForm.canManageScaleOfFinance} onChange={(e) => setInviteForm({ ...inviteForm, canManageScaleOfFinance: e.target.checked })} /> Can Edit Scale of Finance</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={inviteForm.canExportData} onChange={(e) => setInviteForm({ ...inviteForm, canExportData: e.target.checked })} /> Can Export Reports (Excel / PDF)</label>
                </div>
              )}
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setInviteOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800">{saving ? 'Saving...' : 'Authorize Staff'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Existing User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-slate-900">Edit Account — {editingUser.email}</h3>
              <button type="button" onClick={() => setEditingUser(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSaveUserEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Display Name</label>
                  <input type="text" required value={editingUser.displayName} onChange={(e) => setEditingUser({ ...editingUser, displayName: e.target.value })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Employee Code</label>
                  <input type="text" value={editingUser.employeeCode || ''} onChange={(e) => setEditingUser({ ...editingUser, employeeCode: e.target.value })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Role</label>
                  <select value={editingUser.role} onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value as UserProfile['role'] })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white">
                    <option value="admin">Admin</option>
                    <option value="staff">Staff</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select value={editingUser.status} onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value as UserProfile['status'] })} className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white">
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-semibold text-slate-800">Staff Permissions</p>
                <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingUser.canApproveLoans)} onChange={(e) => setEditingUser({ ...editingUser, canApproveLoans: e.target.checked })} /> Approve / Reject Loans</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingUser.canSanctionLoans)} onChange={(e) => setEditingUser({ ...editingUser, canSanctionLoans: e.target.checked })} /> Sanction Loans</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingUser.canIssueLoans)} onChange={(e) => setEditingUser({ ...editingUser, canIssueLoans: e.target.checked })} /> Issue / Disburse Loans</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingUser.canManageScaleOfFinance)} onChange={(e) => setEditingUser({ ...editingUser, canManageScaleOfFinance: e.target.checked })} /> Manage Scale of Finance</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingUser.canExportData)} onChange={(e) => setEditingUser({ ...editingUser, canExportData: e.target.checked })} /> Export Reports</label>
              </div>
              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800">{saving ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
