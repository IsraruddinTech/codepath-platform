import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  MailCheck,
  Send,
  KeyRound,
  Loader2,
  Mail,
  Clock,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';
import {
  extractVerificationToken,
  formatCooldownDuration,
  mapAuthErrorMessage,
  scrubAuthTokenFromUrl,
  validateEmailFormat,
} from '../../lib/auth-ui-utils';

interface EmailVerificationViewProps {
  token: string;
  onSuccess: () => void;
  onNavigateHome: () => void;
  onOpenLogin: () => void;
}

const VERIFIED_SESSION_KEY = 'codepath_email_verified_once';

export function EmailVerificationView({
  token,
  onSuccess,
  onNavigateHome,
  onOpenLogin,
}: EmailVerificationViewProps) {
  const { user, refreshUser } = useAuth();
  const [isVerifying, setIsVerifying] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Resend verification state (supports both authenticated and public resend)
  const [resendEmail, setResendEmail] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Manual token input state
  const [manualToken, setManualToken] = useState('');
  const [isManualSubmitting, setIsManualSubmitting] = useState(false);

  // Prevent double-execution in React StrictMode or re-renders
  const hasAttemptedRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    let isMounted = true;
    const cleanToken = extractVerificationToken(token || '');

    // Scrub raw token from browser address bar immediately so refreshes do not re-submit or expose it
    if (typeof window !== 'undefined' && cleanToken) {
      const scrubbed = scrubAuthTokenFromUrl(window.location.href);
      if (scrubbed) {
        window.history.replaceState({}, '', scrubbed);
      }
    }

    async function verify() {
      if (!cleanToken) {
        // If user refreshed immediately after a successful verification, keep success state cleanly
        try {
          if (typeof window !== 'undefined' && window.sessionStorage.getItem(VERIFIED_SESSION_KEY) === '1') {
            if (isMounted) {
              setIsSuccess(true);
              setIsVerifying(false);
            }
            return;
          }
        } catch {
          // Ignore sessionStorage restrictions
        }

        if (isMounted) {
          setIsVerifying(false);
          setIsSuccess(false);
          setErrorMessage(
            'Token verifikasi tidak ditemukan di tautan ini. Anda dapat menempelkan kode verifikasi dari email atau meminta tautan baru di bawah.'
          );
        }
        return;
      }

      if (cleanToken.length < 32) {
        if (isMounted) {
          setIsVerifying(false);
          setIsSuccess(false);
          setErrorMessage('Format token verifikasi tidak valid. Pastikan Anda membuka tautan lengkap dari email.');
        }
        return;
      }

      if (hasAttemptedRef.current === cleanToken) {
        return;
      }
      hasAttemptedRef.current = cleanToken;

      try {
        const res = await api.verifyEmail(cleanToken);
        if (isMounted) {
          if (res.success) {
            try {
              window.sessionStorage.setItem(VERIFIED_SESSION_KEY, '1');
            } catch {
              // Ignore storage restrictions
            }
            setIsSuccess(true);
            if (refreshUser) {
              await refreshUser();
            }
          } else {
            setIsSuccess(false);
            setErrorMessage(res.message || 'Gagal memverifikasi alamat email Anda.');
          }
        }
      } catch (err: unknown) {
        if (isMounted) {
          const mapped = mapAuthErrorMessage(err, 'verify');
          setIsSuccess(false);
          setErrorMessage(mapped.message);
        }
      } finally {
        if (isMounted) {
          setIsVerifying(false);
        }
      }
    }

    verify();
    return () => {
      isMounted = false;
    };
  }, [token, refreshUser]);

  const handleAuthenticatedResend = async () => {
    if (isResending || resendCooldown > 0) return;

    setIsResending(true);
    setResendStatus(null);
    setResendError(null);
    try {
      const res = await api.resendVerification();
      setResendStatus(res.message || 'Tautan verifikasi baru telah dikirimkan ke email Anda.');
      setResendCooldown(60);
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, 'resend');
      setResendError(mapped.message);
      if (mapped.retryAfterSeconds) {
        setResendCooldown(mapped.retryAfterSeconds);
      }
    } finally {
      setIsResending(false);
    }
  };

  const handlePublicResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isResending || resendCooldown > 0) return;

    setResendStatus(null);
    setResendError(null);

    const cleanEmail = resendEmail.trim();
    if (!validateEmailFormat(cleanEmail)) {
      setResendError('Harap masukkan alamat email yang valid.');
      return;
    }

    setIsResending(true);
    try {
      const res = await api.resendVerificationPublic(cleanEmail);
      setResendStatus(
        res.message ||
          'Jika alamat email tersebut terdaftar dan belum terverifikasi, tautan verifikasi baru telah dikirimkan.'
      );
      setResendCooldown(60);
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, 'resend');
      setResendError(mapped.message);
      if (mapped.retryAfterSeconds) {
        setResendCooldown(mapped.retryAfterSeconds);
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = extractVerificationToken(manualToken);

    if (!clean || clean.length < 32) {
      setErrorMessage('Token verifikasi tidak valid. Harap masukkan kode 64 karakter atau tautan lengkap dari email.');
      return;
    }

    setIsManualSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await api.verifyEmail(clean);
      if (res.success) {
        try {
          window.sessionStorage.setItem(VERIFIED_SESSION_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }
        setManualToken('');
        setIsSuccess(true);
        if (refreshUser) {
          await refreshUser();
        }
      } else {
        setErrorMessage(res.message || 'Gagal memverifikasi alamat email.');
      }
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, 'verify');
      setErrorMessage(mapped.message);
    } finally {
      setIsManualSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden text-center">
        {/* Soft decorative background accent */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#78977A]/15 rounded-full blur-2xl pointer-events-none" />

        {/* LOADING STATE */}
        {isVerifying && (
          <div className="py-12 space-y-4">
            <RefreshCw className="w-8 h-8 text-[#78977A] animate-spin mx-auto" />
            <div className="text-sm font-semibold text-[#263B35] dark:text-slate-200">
              Memverifikasi alamat email Anda...
            </div>
            <p className="text-xs text-[#8B654A] dark:text-slate-400">
              Sistem CodePath sedang memvalidasi token keamanan Anda.
            </p>
          </div>
        )}

        {/* SUCCESS STATE */}
        {!isVerifying && isSuccess && (
          <div className="space-y-5 py-4 animate-fade-in">
            <div className="w-20 h-20 rounded-3xl bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-300/40 shadow-xs">
              <MailCheck className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Terverifikasi Resmi
              </span>
              <h1 className="text-xl font-extrabold text-[#263B35] dark:text-slate-100">
                Email Anda Berhasil Diverifikasi!
              </h1>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                Selamat! Akun CodePath Anda kini telah aktif sepenuhnya. Seluruh akses materi belajar, tantangan koding interaktif, dan kustomisasi teman belajar Rara siap kamu jelajahi.
              </p>
            </div>

            <div className="pt-3 space-y-2">
              <button
                type="button"
                onClick={onSuccess}
                className="w-full py-3 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <span>{user ? 'Lanjut ke Dashboard Belajar' : 'Masuk ke Akun Sekarang'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full py-2.5 rounded-xl border border-[#D8B995] text-[#263B35] dark:text-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-[#D8B995]/20 transition cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        )}

        {/* ERROR / EXPIRED / MANUAL STATE */}
        {!isVerifying && !isSuccess && (
          <div className="space-y-5 py-3 animate-fade-in">
            <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border border-rose-300/40">
              <AlertCircle className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Verifikasi Email Belum Selesai
              </h1>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                {errorMessage ||
                  'Tautan verifikasi email ini tidak valid, sudah pernah digunakan, atau telah melewati batas 24 jam.'}
              </p>
            </div>

            {resendStatus && (
              <div
                role="status"
                className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 text-left flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{resendStatus}</span>
              </div>
            )}

            {resendError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 text-left flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <span>{resendError}</span>
              </div>
            )}

            {/* Manual Token Paste Form */}
            <form
              onSubmit={handleManualVerify}
              className="pt-3 text-left space-y-2 border-t border-[#D8B995]/50 dark:border-slate-800"
            >
              <label
                htmlFor="verify-manual-token"
                className="block text-xs font-bold text-[#263B35] dark:text-slate-200"
              >
                Punya kode atau tautan verifikasi dari email?
              </label>
              <div className="flex gap-1.5">
                <input
                  id="verify-manual-token"
                  type="text"
                  value={manualToken}
                  onChange={(e) => {
                    setManualToken(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Tempel token atau URL verifikasi..."
                  disabled={isManualSubmitting}
                  className="flex-1 px-3 py-2 rounded-xl border border-[#D8B995] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263B35] dark:text-slate-100 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-[#78977A]"
                />
                <button
                  type="submit"
                  disabled={isManualSubmitting || !manualToken.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isManualSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  <span>Verifikasi</span>
                </button>
              </div>
            </form>

            {/* Resend Verification Section: Authenticated OR Public (no login required) */}
            <div className="pt-3 border-t border-[#D8B995]/50 dark:border-slate-800 space-y-2.5 text-left">
              {user ? (
                <button
                  type="button"
                  onClick={handleAuthenticatedResend}
                  disabled={isResending || resendCooldown > 0}
                  className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isResending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Mengirim...</span>
                    </>
                  ) : resendCooldown > 0 ? (
                    <>
                      <Clock className="w-3.5 h-3.5" />
                      <span>Tunggu {formatCooldownDuration(resendCooldown)}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Kirim Ulang Tautan Verifikasi</span>
                    </>
                  )}
                </button>
              ) : (
                <form onSubmit={handlePublicResend} className="space-y-2">
                  <label
                    htmlFor="verify-public-resend-email"
                    className="block text-xs font-bold text-[#263B35] dark:text-slate-200"
                  >
                    Minta Tautan Verifikasi Baru (Tanpa Perlu Login)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3 top-2.5" />
                    <input
                      id="verify-public-resend-email"
                      type="email"
                      required
                      value={resendEmail}
                      onChange={(e) => setResendEmail(e.target.value)}
                      placeholder="Masukkan alamat email akun Anda..."
                      disabled={isResending}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D8B995] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263B35] dark:text-slate-100 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#78977A]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isResending || resendCooldown > 0}
                    className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isResending ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengirim...</span>
                      </>
                    ) : resendCooldown > 0 ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Tunggu {formatCooldownDuration(resendCooldown)}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim Ulang Tautan Verifikasi</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              <div className="flex gap-2 pt-1">
                {!user && (
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="flex-1 py-2.5 rounded-xl border border-[#78977A] text-[#263B35] dark:text-teal-300 dark:border-teal-700 text-xs font-semibold hover:bg-[#78977A]/15 transition cursor-pointer"
                  >
                    Masuk Akun
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="flex-1 py-2.5 rounded-xl border border-[#D8B995] text-[#263B35] dark:text-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-[#D8B995]/20 transition cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
