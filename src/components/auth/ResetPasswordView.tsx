import React, { useState, useEffect } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  RefreshCw,
  Clock,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import {
  formatCooldownDuration,
  mapAuthErrorMessage,
  scrubAuthTokenFromUrl,
} from '../../lib/auth-ui-utils';

interface ResetPasswordViewProps {
  token: string;
  onSuccess: () => void;
  onNavigateHome: () => void;
  onRequestNewLink: () => void;
  onBackToLogin?: () => void;
}

type ResetTokenErrorCode = 'RESET_TOKEN_INVALID' | 'RESET_TOKEN_USED' | 'RESET_TOKEN_EXPIRED' | null;

function extractResetTokenErrorCode(source: unknown): ResetTokenErrorCode {
  if (!source || typeof source !== 'object') return null;
  const code = (source as { code?: unknown }).code;
  if (
    code === 'RESET_TOKEN_USED' ||
    code === 'RESET_TOKEN_EXPIRED' ||
    code === 'RESET_TOKEN_INVALID'
  ) {
    return code;
  }
  return null;
}

export function ResetPasswordView({
  token,
  onSuccess,
  onNavigateHome,
  onRequestNewLink,
  onBackToLogin,
}: ResetPasswordViewProps) {
  const [isValidating, setIsValidating] = useState(true);
  const [isValidToken, setIsValidToken] = useState(false);
  const [associatedEmail, setAssociatedEmail] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [tokenErrorCode, setTokenErrorCode] = useState<ResetTokenErrorCode>(null);

  // Form states
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formErrorCode, setFormErrorCode] = useState<ResetTokenErrorCode>(null);
  const [submitCooldown, setSubmitCooldown] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    if (submitCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setSubmitCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [submitCooldown]);

  useEffect(() => {
    let isMounted = true;
    const cleanToken = token ? token.trim() : '';

    // Scrub sensitive token from browser address bar once read into component state
    if (typeof window !== 'undefined' && cleanToken) {
      const scrubbed = scrubAuthTokenFromUrl(window.location.href);
      if (scrubbed) {
        window.history.replaceState({}, '', scrubbed);
      }
    }

    async function checkToken() {
      if (!cleanToken || cleanToken.length < 32) {
        if (isMounted) {
          setIsValidating(false);
          setIsValidToken(false);
          setTokenErrorCode('RESET_TOKEN_INVALID');
          setValidationError('Token reset kata sandi tidak ditemukan atau formatnya tidak valid.');
        }
        return;
      }

      try {
        const res = await api.validateResetToken(cleanToken);
        if (isMounted) {
          if (res.valid) {
            setIsValidToken(true);
            setAssociatedEmail(res.email || null);
            setTokenErrorCode(null);
          } else {
            setIsValidToken(false);
            setTokenErrorCode(extractResetTokenErrorCode(res) || 'RESET_TOKEN_INVALID');
            setValidationError(res.error || 'Tautan pemulihan kata sandi tidak valid atau telah kedaluwarsa.');
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          const mapped = mapAuthErrorMessage(err, 'reset');
          setIsValidToken(false);
          setTokenErrorCode(extractResetTokenErrorCode(err) || 'RESET_TOKEN_INVALID');
          setValidationError(mapped.message);
        }
      } finally {
        if (isMounted) {
          setIsValidating(false);
        }
      }
    }

    checkToken();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submitCooldown > 0) return;
    setFormError(null);
    setFormErrorCode(null);

    if (password.length < 8) {
      setFormError('Kata sandi baru minimal harus 8 karakter untuk memenuhi standar keamanan.');
      return;
    }

    if (password.length > 128) {
      setFormError('Kata sandi maksimal 128 karakter.');
      return;
    }

    if (password !== confirmPassword) {
      setFormError('Konfirmasi kata sandi tidak cocok. Harap periksa kembali.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.resetPassword({
        token: token.trim(),
        password,
        confirmPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setIsSuccess(true);
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, 'reset');
      setFormError(mapped.message);
      setFormErrorCode(extractResetTokenErrorCode(err));
      if (mapped.isRateLimited && mapped.retryAfterSeconds) {
        setSubmitCooldown(mapped.retryAfterSeconds);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const invalidTokenTitle =
    tokenErrorCode === 'RESET_TOKEN_USED'
      ? 'Tautan Sudah Pernah Digunakan'
      : tokenErrorCode === 'RESET_TOKEN_EXPIRED'
      ? 'Tautan Pemulihan Kedaluwarsa'
      : 'Tautan Pemulihan Tidak Valid';

  const hasMinLength = password.length >= 8;
  const hasMaxLength = password.length <= 128;
  const hasMatchingConfirm = confirmPassword.length > 0 && password === confirmPassword;

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        {/* Soft decorative background accent */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#78977A]/15 rounded-full blur-2xl pointer-events-none" />

        {/* LOADING STATE */}
        {isValidating && (
          <div className="py-12 text-center space-y-4">
            <RefreshCw className="w-8 h-8 text-[#78977A] animate-spin mx-auto" />
            <div className="text-sm font-semibold text-[#263B35] dark:text-slate-200">
              Memverifikasi tautan pemulihan sandi...
            </div>
            <p className="text-xs text-[#8B654A] dark:text-slate-400">
              Mohon tunggu sejenak sementara sistem memeriksa token keamanan Anda.
            </p>
          </div>
        )}

        {/* INVALID / EXPIRED TOKEN STATE */}
        {!isValidating && !isValidToken && (
          <div className="text-center space-y-4 py-4 animate-fade-in">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border border-rose-300/40">
              <AlertCircle className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                {invalidTokenTitle}
              </h1>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                {validationError ||
                  'Tautan pemulihan kata sandi ini sudah pernah digunakan atau telah melewati batas masa berlaku 30 menit demi keamanan akun Anda.'}
              </p>
            </div>

            <div className="pt-3 space-y-2">
              <button
                type="button"
                onClick={onRequestNewLink}
                className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Minta Tautan Pemulihan Baru</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {onBackToLogin && (
                <button
                  type="button"
                  onClick={onBackToLogin}
                  className="w-full py-2.5 rounded-xl border border-[#D8B995] text-[#263B35] dark:text-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-[#D8B995]/20 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Halaman Masuk</span>
                </button>
              )}

              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full py-2 rounded-xl text-xs font-medium text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-slate-200 transition cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        )}

        {/* SUCCESS STATE */}
        {!isValidating && isValidToken && isSuccess && (
          <div className="text-center space-y-4 py-4 animate-fade-in">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-300/40">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Kata Sandi Berhasil Diperbarui!
              </h1>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                Kata sandi baru Anda telah tersimpan dengan aman. Seluruh sesi login lama Anda telah dicabut demi keamanan akun.
              </p>
            </div>

            <div className="pt-3">
              <button
                type="button"
                onClick={onSuccess}
                className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Masuk dengan Kata Sandi Baru</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* RESET FORM */}
        {!isValidating && isValidToken && !isSuccess && (
          <div className="space-y-5 animate-fade-in">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 rounded-2xl bg-[#78977A]/20 text-[#263B35] dark:text-[#20B8A6] flex items-center justify-center mx-auto mb-2 border border-[#78977A]/30">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h1 className="text-xl font-extrabold text-[#263B35] dark:text-slate-100">
                Atur Ulang Kata Sandi
              </h1>
              {associatedEmail && (
                <p className="text-xs text-[#8B654A] dark:text-slate-400">
                  Untuk akun: <strong className="font-mono text-[#263B35] dark:text-slate-200">{associatedEmail}</strong>
                </p>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs leading-relaxed flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p>{formError}</p>
                  {(formErrorCode === 'RESET_TOKEN_USED' ||
                    formErrorCode === 'RESET_TOKEN_EXPIRED' ||
                    formErrorCode === 'RESET_TOKEN_INVALID') && (
                    <button
                      type="button"
                      onClick={onRequestNewLink}
                      className="font-bold text-[#263B35] dark:text-teal-300 underline underline-offset-2 hover:opacity-80 transition cursor-pointer"
                    >
                      Ajukan tautan pemulihan baru
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-new-password"
                  className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                >
                  Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/70 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan kata sandi baru' : 'Tampilkan kata sandi baru'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[#8B654A] dark:text-slate-400">
                  Kombinasikan huruf, angka, dan simbol untuk keamanan maksimal.
                </p>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className={`w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:ring-1 ${
                      confirmPassword && confirmPassword !== password
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-400'
                        : 'border-[#D8B995]/70 dark:border-slate-700 focus:border-[#78977A] focus:ring-[#78977A]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword
                        ? 'Sembunyikan konfirmasi kata sandi'
                        : 'Tampilkan konfirmasi kata sandi'
                    }
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && confirmPassword !== password && (
                  <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                    Konfirmasi kata sandi tidak cocok.
                  </p>
                )}
              </div>

              {/* Live password requirements checklist */}
              <div className="rounded-xl bg-[#F7F0E4]/80 dark:bg-slate-800/70 border border-[#D8B995]/60 dark:border-slate-700 px-3.5 py-2.5 space-y-1.5 text-[11px]">
                <p className="font-semibold text-[#263B35] dark:text-slate-200">
                  Ketentuan kata sandi baru:
                </p>
                <ul className="space-y-1 text-[#605043] dark:text-slate-400">
                  <li className={`flex items-center gap-1.5 ${hasMinLength && hasMaxLength ? 'text-[#263B35] dark:text-emerald-300 font-medium' : ''}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${hasMinLength && hasMaxLength ? 'text-[#78977A] dark:text-emerald-400' : 'text-[#8B654A]/40'}`} />
                    <span>Panjang 8 hingga 128 karakter</span>
                  </li>
                  <li className={`flex items-center gap-1.5 ${hasMatchingConfirm ? 'text-[#263B35] dark:text-emerald-300 font-medium' : ''}`}>
                    <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${hasMatchingConfirm ? 'text-[#78977A] dark:text-emerald-400' : 'text-[#8B654A]/40'}`} />
                    <span>Konfirmasi kata sandi cocok</span>
                  </li>
                </ul>
              </div>

              <div className="pt-1 space-y-2">
                <button
                  type="submit"
                  disabled={isSubmitting || submitCooldown > 0}
                  className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan Kata Sandi...</span>
                    </>
                  ) : submitCooldown > 0 ? (
                    <>
                      <Clock className="w-4 h-4" />
                      <span>Tunggu {formatCooldownDuration(submitCooldown)}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Simpan Kata Sandi Baru</span>
                    </>
                  )}
                </button>

                {onBackToLogin && (
                  <button
                    type="button"
                    onClick={onBackToLogin}
                    className="w-full py-2 rounded-xl text-xs font-medium text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Halaman Masuk</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
