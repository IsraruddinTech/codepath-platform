import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
  Copy,
  Check,
  X,
  AlertTriangle,
  History,
  Key,
  Trash2,
  ToggleLeft,
  ToggleRight,
  RefreshCw,
  Mail,
  User as UserIcon,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import { User, AdminInvitation, AuditLog, Role } from '../../types';

interface AdminManagementTabProps {
  currentUser: User;
}

export function AdminManagementTab({ currentUser }: AdminManagementTabProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invite modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('ADMIN');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    type: 'toggle-status' | 'change-role' | 'revoke-invite';
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, invitesRes, logsRes] = await Promise.all([
        api.getAdminUsers(),
        api.getAdminInvitations(),
        api.getAdminAuditLogs(),
      ]);
      setUsers(usersRes || []);
      setInvitations(invitesRes || []);
      setAuditLogs(logsRes || []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat data manajemen admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const adminUsers = users.filter((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN');

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    setIsInviting(true);

    try {
      const res = await api.createAdminInvitation({
        email: inviteEmail,
        name: inviteName,
        role: inviteRole,
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const fullLink = `${origin}/?view=accept-invite&token=${res.token}`;
      setGeneratedInviteUrl(fullLink);
      loadData();
    } catch (err: any) {
      setInviteError(err.message || 'Gagal mengirimkan undangan.');
    } finally {
      setIsInviting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleToggleStatus = (targetUser: User) => {
    const nextStatus = targetUser.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    setConfirmAction({
      type: 'toggle-status',
      title: `${nextStatus === 'ACTIVE' ? 'Aktifkan' : 'Nonaktifkan'} Akun Administrator`,
      description: `Apakah Anda yakin ingin mengubah status akun ${targetUser.name} (${targetUser.email}) menjadi ${nextStatus}? ${
        nextStatus === 'INACTIVE' ? 'Pengguna tidak akan dapat login ke CMS hingga diaktifkan kembali.' : ''
      }`,
      onConfirm: async () => {
        await api.updateAdminUserStatus(targetUser.id, nextStatus);
        await loadData();
        setConfirmAction(null);
      },
    });
  };

  const handleChangeRole = (targetUser: User, newRole: Role) => {
    setConfirmAction({
      type: 'change-role',
      title: 'Ubah Hak Akses Administrator',
      description: `Apakah Anda yakin ingin mengubah hak akses ${targetUser.name} (${targetUser.email}) menjadi ${
        newRole === 'SUPER_ADMIN' ? 'Super Administrator' : 'Administrator Konten'
      }?`,
      onConfirm: async () => {
        await api.updateAdminUserRole(targetUser.id, newRole);
        await loadData();
        setConfirmAction(null);
      },
    });
  };

  const handleRevokeInvite = (invite: AdminInvitation) => {
    setConfirmAction({
      type: 'revoke-invite',
      title: 'Cabut Undangan Administrator',
      description: `Apakah Anda yakin ingin mencabut undangan untuk ${invite.email}? Tautan yang telah dibagikan tidak akan dapat digunakan lagi.`,
      onConfirm: async () => {
        await api.revokeAdminInvitation(invite.id);
        await loadData();
        setConfirmAction(null);
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#263B35] dark:text-slate-100">
              Manajemen Akses Administrator
            </h2>
            <p className="text-xs text-[#605043] dark:text-slate-400">
              Kelola administrator sistem, undang admin baru via tautan rahasia, audit log keamanan, dan kontrol peran.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            title="Muat ulang data"
            className="p-2.5 rounded-xl border border-[#D8B995]/50 dark:border-slate-700 bg-[#FAF6EE] dark:bg-slate-800 text-[#605043] dark:text-slate-300 hover:text-[#263B35] transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setGeneratedInviteUrl(null);
              setInviteName('');
              setInviteEmail('');
              setInviteRole('ADMIN');
              setInviteError(null);
              setIsInviteModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition"
          >
            <UserPlus className="w-4 h-4" />
            + Undang Admin Baru
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {/* Metric summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800">
          <div className="text-[11px] font-bold text-[#8B654A] dark:text-slate-400 uppercase tracking-wider">
            Total Administrator
          </div>
          <div className="text-2xl font-black text-[#263B35] dark:text-slate-100 mt-1">
            {adminUsers.length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800">
          <div className="text-[11px] font-bold text-purple-700 dark:text-purple-300 uppercase tracking-wider">
            Super Admin
          </div>
          <div className="text-2xl font-black text-purple-700 dark:text-purple-300 mt-1">
            {adminUsers.filter((u) => u.role === 'SUPER_ADMIN').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800">
          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Undangan Pending
          </div>
          <div className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
            {invitations.filter((i) => i.status === 'PENDING').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Total Siswa Terdaftar
          </div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
            {users.filter((u) => u.role === 'STUDENT').length}
          </div>
        </div>
      </div>

      {/* Section 1: Daftar Administrator */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#78977A]" />
            <h3 className="text-base font-bold text-[#263B35] dark:text-slate-100">
              Daftar Akun Administrator
            </h3>
          </div>
          <span className="text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            {adminUsers.length} akun terdaftar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D8B995]/30 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-[#8B654A] dark:text-slate-400">
                <th className="py-3 px-3">Nama & Email</th>
                <th className="py-3 px-3">Peran (Role)</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Terdaftar</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-xs">
              {adminUsers.map((admin) => {
                const isCurrent = admin.id === currentUser.id;
                const isInactive = admin.status === 'INACTIVE';

                return (
                  <tr
                    key={admin.id}
                    className={`hover:bg-[#FAF6EE]/50 dark:hover:bg-slate-800/40 transition ${
                      isInactive ? 'opacity-60 bg-gray-50/50 dark:bg-slate-950/20' : ''
                    }`}
                  >
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-[#FAF6EE] dark:bg-slate-800 border border-[#D8B995]/40 dark:border-slate-700 flex items-center justify-center font-bold text-xs text-[#263B35] dark:text-slate-200">
                          {admin.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-[#263B35] dark:text-slate-200 flex items-center gap-1.5">
                            {admin.name}
                            {isCurrent && (
                              <span className="text-[10px] px-1.5 py-0.2 bg-[#78977A]/20 text-[#263B35] dark:text-teal-300 rounded font-semibold">
                                Anda
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8B654A] dark:text-slate-400">
                            {admin.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold ${
                          admin.role === 'SUPER_ADMIN'
                            ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                            : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        {admin.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin Konten'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                          isInactive
                            ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isInactive ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                        {isInactive ? 'Nonaktif' : 'Aktif'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-[#605043] dark:text-slate-400">
                      {new Date(admin.createdAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Role Change Option */}
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() =>
                              handleChangeRole(
                                admin,
                                admin.role === 'SUPER_ADMIN' ? 'ADMIN' : 'SUPER_ADMIN'
                              )
                            }
                            title={`Ubah peran menjadi ${
                              admin.role === 'SUPER_ADMIN' ? 'Admin Konten' : 'Super Admin'
                            }`}
                            className="px-2 py-1 rounded-lg border border-[#D8B995]/50 dark:border-slate-700 hover:bg-[#FAF6EE] dark:hover:bg-slate-800 text-[#263B35] dark:text-slate-300 text-[11px] font-semibold transition"
                          >
                            {admin.role === 'SUPER_ADMIN' ? 'Jadikan Admin' : 'Jadikan Super Admin'}
                          </button>
                        )}

                        {/* Status Toggle Option */}
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(admin)}
                            title={isInactive ? 'Aktifkan akun' : 'Nonaktifkan akun'}
                            className={`p-1.5 rounded-lg border transition ${
                              isInactive
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {isInactive ? (
                              <ToggleLeft className="w-4 h-4" />
                            ) : (
                              <ToggleRight className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Daftar Undangan Admin */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-[#8B654A]" />
            <h3 className="text-base font-bold text-[#263B35] dark:text-slate-100">
              Riwayat Undangan Administrator
            </h3>
          </div>
          <span className="text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            {invitations.length} undangan tercatat
          </span>
        </div>

        {invitations.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#8B654A] dark:text-slate-400">
            Belum ada riwayat undangan administrator.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D8B995]/30 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-[#8B654A] dark:text-slate-400">
                  <th className="py-3 px-3">Calon Admin</th>
                  <th className="py-3 px-3">Role Ditawarkan</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Dibuat Pada</th>
                  <th className="py-3 px-3">Kedaluwarsa</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-xs">
                {invitations.map((inv) => {
                  const isPending = inv.status === 'PENDING';
                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-[#FAF6EE]/50 dark:hover:bg-slate-800/40 transition"
                    >
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#263B35] dark:text-slate-200">
                          {inv.name}
                        </div>
                        <div className="text-[11px] text-[#8B654A] dark:text-slate-400">
                          {inv.email}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            inv.role === 'SUPER_ADMIN'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {inv.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin Konten'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            inv.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-700'
                              : inv.status === 'ACCEPTED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : inv.status === 'REVOKED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#605043] dark:text-slate-400">
                        {new Date(inv.createdAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-3 text-[#605043] dark:text-slate-400">
                        {new Date(inv.expiresAt).toLocaleString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(inv)}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition"
                          >
                            Cabut Undangan
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 3: Audit Log Aktivitas Keamanan */}
      <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-bold text-[#263B35] dark:text-slate-100">
              Audit Log Aktivitas Keamanan & Peran
            </h3>
          </div>
          <span className="text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            {auditLogs.length} riwayat tercatat
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#8B654A] dark:text-slate-400">
            Belum ada aktivitas audit log yang tercatat.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D8B995]/30 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-[#8B654A] dark:text-slate-400 sticky top-0 bg-white dark:bg-slate-900">
                  <th className="py-2.5 px-3">Waktu</th>
                  <th className="py-2.5 px-3">Aksi</th>
                  <th className="py-2.5 px-3">Pelaksana</th>
                  <th className="py-2.5 px-3">Target</th>
                  <th className="py-2.5 px-3">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800/60 text-xs font-mono">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF6EE]/40 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 text-[#605043] dark:text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-3 font-sans font-bold">
                      <span className={`px-2 py-0.5 rounded text-[10px] ${
                        log.action.includes('INVITE')
                          ? 'bg-amber-100 text-amber-800'
                          : log.action.includes('FAIL')
                          ? 'bg-rose-100 text-rose-800'
                          : log.action.includes('ACTIVAT')
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-purple-100 text-purple-800'
                      }`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-sans text-[#263B35] dark:text-slate-300">
                      {log.actorEmail || 'Sistem'}
                    </td>
                    <td className="py-2.5 px-3 font-sans text-[#605043] dark:text-slate-400">
                      {log.targetEmail || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#8B654A] dark:text-slate-400 max-w-xs truncate">
                      {log.details ? JSON.stringify(log.details) : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Undang Admin Baru */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="relative w-full max-w-md bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl">
            <button
              onClick={() => setIsInviteModalOpen(false)}
              type="button"
              className="absolute top-4 right-4 p-2 text-[#8B654A] hover:text-[#263B35] rounded-xl hover:bg-[#D8B995]/20"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#263B35] dark:text-slate-100">
                  Undang Administrator Baru
                </h3>
                <p className="text-xs text-[#605043] dark:text-slate-400">
                  Buat tautan undangan rahasia berbatas waktu 24 jam.
                </p>
              </div>
            </div>

            {inviteError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {inviteError}
              </div>
            )}

            {generatedInviteUrl ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                  Tautan undangan berhasil dibuat! Silakan salin tautan berikut dan bagikan langsung kepada calon administrator. Tautan ini hanya berlaku 24 jam dan hanya bisa digunakan satu kali.
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5">
                    Tautan Undangan Rahasia:
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedInviteUrl}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-slate-200 font-mono select-all"
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(generatedInviteUrl)}
                      className="px-3 py-2 rounded-xl bg-[#263B35] text-white hover:bg-[#1A2824] transition shrink-0 flex items-center gap-1.5 text-xs font-bold"
                    >
                      {copiedLink ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                      {copiedLink ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsInviteModalOpen(false);
                      setGeneratedInviteUrl(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#FAF6EE] border border-[#D8B995] text-[#263B35] text-xs font-semibold hover:bg-[#F2ECE1] transition"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateInvite} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1">
                    Nama Calon Administrator
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#8B654A] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="Contoh: Rian Pratama"
                      className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1">
                    Email Calon Administrator
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8B654A] absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="calon.admin@domain.com"
                      className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-xs text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1">
                    Tingkat Hak Akses (Role)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setInviteRole('ADMIN')}
                      className={`p-3 rounded-xl border text-left transition ${
                        inviteRole === 'ADMIN'
                          ? 'border-[#263B35] bg-[#FAF6EE] ring-1 ring-[#263B35]'
                          : 'border-[#D8B995]/50 bg-white hover:border-[#8B654A]'
                      }`}
                    >
                      <div className="font-bold text-xs text-[#263B35]">Admin Konten</div>
                      <div className="text-[10px] text-[#605043] mt-0.5">
                        Kelola materi, modul, soal kuis, tantangan, dan katalog reward.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInviteRole('SUPER_ADMIN')}
                      className={`p-3 rounded-xl border text-left transition ${
                        inviteRole === 'SUPER_ADMIN'
                          ? 'border-purple-600 bg-purple-50 ring-1 ring-purple-600'
                          : 'border-[#D8B995]/50 bg-white hover:border-purple-400'
                      }`}
                    >
                      <div className="font-bold text-xs text-purple-700">Super Admin</div>
                      <div className="text-[10px] text-[#605043] mt-0.5">
                        Akses penuh CMS, mengundang admin baru, audit log, & kontrol peran.
                      </div>
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isInviting}
                    className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-semibold transition disabled:opacity-50"
                  >
                    {isInviting ? 'Membuat Undangan...' : 'Buat Tautan Undangan'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h4 className="text-sm font-bold text-[#263B35] dark:text-slate-100">
                {confirmAction.title}
              </h4>
            </div>
            <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed">
              {confirmAction.description}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isConfirming}
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 rounded-xl border border-[#D8B995]/60 bg-white text-xs font-semibold text-[#263B35] hover:bg-[#FAF6EE] transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isConfirming}
                onClick={async () => {
                  setIsConfirming(true);
                  try {
                    await confirmAction.onConfirm();
                  } finally {
                    setIsConfirming(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition disabled:opacity-50"
              >
                {isConfirming ? 'Memproses...' : 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
