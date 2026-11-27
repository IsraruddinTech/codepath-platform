import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, User as UserIcon, CheckCircle2, AlertCircle, ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { api } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../types';

interface AdminInviteAcceptanceViewProps {
  token: string;
  onSuccess: () => void;
  onNavigateHome: () => void;
}

export function AdminInviteAcceptanceView({
  token,
  onSuccess,
  onNavigateHome,
}: AdminInviteAcceptanceViewProps) {
  const { refreshUser } = useAuth();
  const [isValidating, setIsValidating] = useState(true);
  const [inviteData, setInviteData] = useState<{
    id: string;
    email: string;
    name: string;
    role: Role;
    expiresAt: string;
  } | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function checkToken() {
      if (!token) {
        setValidationError('Token undangan tidak ditemukan atau tidak valid.');
        setIsValidating(false);
        return;
      }
      try {
        const res = await api.validateInvitation(token);
        if (isMounted) {
          if (res.valid && res.invitation) {
            setInviteData(res.invitation);
            setName(res.invitation.name || '');
          } else {
            setValidationError('Tautan undangan tidak valid atau sudah kedaluwarsa.');
          }
        }
      } catch (err: any) {
        if (isMounted) {
          setValidationError(err.message || 'Tautan undangan tidak valid, telah kedaluwarsa, atau sudah pernah digunakan.');
        }
      } finally {
        if (isMounted) setIsValidating(false);
      }
    }

    checkToken();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (password.length < 8) {
      setSubmitError('Kata sandi administrator minimal 8 karakter demi standar keamanan.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.acceptInvitation({
        token,
        name: name.trim(),
        password,
        confirmPassword,
      });

      await refreshUser();
      setIsSuccess(true);
      setTimeout(() => {
        onSuccess();
      }, 1500);
    } catch (err: any) {
      setSubmitError(err.message || 'Gagal mengaktifkan akun administrator.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl p-7 sm:p-9 shadow-2xl relative overflow-hidden">
        {/* Soft top gradient accent */}
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#78977A] via-[#8B654A] to-[#263B35]" />

        {isValidating ? (
          <div className="py-16 text-center space-y-4">
            <Loader2 className="w-8 h-8 text-[#78977A] animate-spin mx-auto" />
            <h3 className="text-base font-bold text-[#263B35] dark:text-slate-200">
              Memvalidasi Tautan Undangan...
            </h3>
            <p className="text-xs text-[#605043] dark:text-slate-400">
              Mohon tunggu sejenak sementara sistem memeriksa token keamanan.
            </p>
          </div>
        ) : validationError ? (
          <div className="py-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Undangan Tidak Dapat Digunakan
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 mt-2 max-w-sm mx-auto leading-relaxed">
                {validationError}
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onNavigateHome}
                className="px-5 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-semibold transition"
              >
                Kembali ke Beranda CodePath
              </button>
            </div>
          </div>
        ) : isSuccess ? (
          <div className="py-10 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Akun Administrator Berhasil Diaktifkan!
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400 mt-2">
                Mengarahkan Anda langsung ke Dashboard CMS Administrator...
              </p>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-2xl bg-[#78977A]/20 dark:bg-teal-500/20 text-[#263B35] dark:text-teal-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                  Aktivasi Undangan Administrator
                </h2>
                <p className="text-xs text-[#605043] dark:text-slate-400">
                  Lengkapi data akun Anda untuk mengakses CMS CodePath.
                </p>
              </div>
            </div>

            {/* Invitation Details Banner */}
            {inviteData && (
              <div className="mb-5 p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#8B654A] dark:text-slate-400">Email Calon:</span>
                  <span className="font-bold text-[#263B35] dark:text-slate-200">{inviteData.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8B654A] dark:text-slate-400">Tingkat Hak Akses:</span>
                  <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                    inviteData.role === 'SUPER_ADMIN'
                      ? 'bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
                      : 'bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  }`}>
                    {inviteData.role === 'SUPER_ADMIN' ? 'Super Administrator' : 'Administrator Konten'}
                  </span>
                </div>
              </div>
            )}

            {submitError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs leading-relaxed flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5">
                  Nama Lengkap Administrator
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A] transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5">
                  Kata Sandi Baru (Min. 8 Karakter)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 8 karakter kombinasi aman"
                    className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A] transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5">
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className={`w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:ring-1 transition ${
                      confirmPassword && confirmPassword !== password
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-400'
                        : 'border-[#D8B995]/60 dark:border-slate-700 focus:border-[#78977A] focus:ring-[#78977A]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] transition"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && confirmPassword !== password && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    Kata sandi tidak cocok.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-3 py-3 px-4 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-semibold text-sm transition flex items-center justify-center gap-2 shadow-md shadow-[#263B35]/15 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  'Mengaktivasi Akun...'
                ) : (
                  <>
                    Aktivasi Akun Administrator <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
