import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  Mail,
  User as UserIcon,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Send,
  Clock,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api-client';
import {
  extractValidAuthUser,
  formatCooldownDuration,
  mapAuthErrorMessage,
  validateEmailFormat,
  validateRegisterInput,
} from '../../lib/auth-ui-utils';
import { User } from '../../types';

export type AuthModalMode = 'login' | 'register' | 'forgot-password';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: AuthModalMode;
  onSuccess?: (user: User) => void;
}

export function AuthModal({
  isOpen,
  onClose,
  initialMode = 'login',
  onSuccess,
}: AuthModalProps) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Login / Register status
  const [error, setError] = useState<string | null>(null);
  const [isWrongCredentialsError, setIsWrongCredentialsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authCooldown, setAuthCooldown] = useState(0);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotCooldown, setForgotCooldown] = useState(0);

  // Sync mode when modal opens or initialMode changes, and wipe sensitive password state on close
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setIsWrongCredentialsError(false);
      setForgotMessage(null);
      setForgotError(null);
    } else {
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setError(null);
      setIsWrongCredentialsError(false);
      setForgotError(null);
    }
  }, [isOpen, initialMode]);

  // Close modal with Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting && !forgotSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, forgotSubmitting, onClose]);

  // Countdown timers for Retry-After cooldowns
  useEffect(() => {
    if (authCooldown <= 0 && forgotCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setAuthCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setForgotCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [authCooldown, forgotCooldown]);

  if (!isOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setError(null);
    setIsWrongCredentialsError(false);
    setForgotError(null);
    setForgotMessage(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextMode === 'forgot-password' && email && !forgotEmail) {
      setForgotEmail(email.trim());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || authCooldown > 0) return;

    setError(null);
    setIsWrongCredentialsError(false);

    const normalizedEmail = email.trim();

    if (mode === 'login') {
      if (!validateEmailFormat(normalizedEmail)) {
        setError('Harap masukkan alamat email yang valid.');
        return;
      }
      if (!password) {
        setError('Harap masukkan kata sandi Anda.');
        return;
      }
    } else if (mode === 'register') {
      const validationError = validateRegisterInput({
        name,
        email: normalizedEmail,
        password,
        confirmPassword,
        agreeTerms,
      });
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const loggedUser = extractValidAuthUser(await login(normalizedEmail, password));
        if (!loggedUser) {
          setError('Data sesi akun tidak lengkap. Silakan coba masuk kembali.');
          return;
        }
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        if (onSuccess) {
          onSuccess(loggedUser);
        }
        onClose();
      } else {
        const createdUser = extractValidAuthUser(
          await register(
            name.trim(),
            normalizedEmail,
            password,
            confirmPassword,
            agreeTerms
          )
        );
        if (!createdUser) {
          setError('Data akun pendaftaran tidak lengkap. Silakan coba kembali.');
          return;
        }
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        if (onSuccess) {
          onSuccess(createdUser);
        }
        onClose();
      }
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, mode === 'login' ? 'login' : 'register');
      setError(mapped.message);
      setIsWrongCredentialsError(mode === 'login' && mapped.category === 'unauthorized');
      if (mapped.isRateLimited && mapped.retryAfterSeconds) {
        setAuthCooldown(mapped.retryAfterSeconds);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotSubmitting || forgotCooldown > 0) return;

    setForgotError(null);
    setForgotMessage(null);

    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!validateEmailFormat(cleanEmail)) {
      setForgotError('Harap masukkan alamat email yang valid.');
      return;
    }

    setForgotSubmitting(true);
    try {
      const res = await api.forgotPassword(cleanEmail);
      if (
        !res ||
        res.success !== true ||
        res.deliveryStatus === 'SMTP_FAILED' ||
        res.deliveryStatus === 'SMTP_NOT_CONFIGURED'
      ) {
        setForgotError(
          res?.error ||
            res?.message ||
            'Pengiriman email pemulihan kata sandi gagal. Silakan coba beberapa saat lagi.'
        );
        return;
      }
      setForgotMessage(
        res.message ||
          'Jika alamat email terdaftar di sistem kami, tautan pemulihan kata sandi telah dikirimkan ke kotak masuk Anda.'
      );
      setForgotCooldown(60);
    } catch (err: unknown) {
      const mapped = mapAuthErrorMessage(err, 'forgot');
      setForgotError(mapped.message);
      if (mapped.retryAfterSeconds) {
        setForgotCooldown(mapped.retryAfterSeconds);
      }
    } finally {
      setForgotSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      onClick={() => {
        if (!isSubmitting && !forgotSubmitting) {
          onClose();
        }
      }}
    >
      <div
        className="relative w-full max-w-md bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Soft decorative background accent */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-[#78977A]/10 dark:bg-teal-500/5 rounded-full blur-2xl pointer-events-none" />

        <button
          onClick={onClose}
          type="button"
          disabled={isSubmitting || forgotSubmitting}
          aria-label="Tutup formulir autentikasi"
          className="absolute top-4 right-4 p-2 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-slate-200 rounded-xl hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        {mode === 'forgot-password' ? (
          /* FORGOT PASSWORD VIEW */
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-2.5 pr-8">
              <div className="w-10 h-10 rounded-xl bg-[#78977A]/20 flex items-center justify-center text-[#263B35] dark:text-[#20B8A6] shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="auth-modal-heading"
                  className="text-base font-extrabold text-[#263B35] dark:text-slate-100"
                >
                  Lupa Kata Sandi?
                </h2>
                <p className="text-xs text-[#8B654A] dark:text-slate-400">
                  Minta tautan pemulihan satu kali pakai
                </p>
              </div>
            </div>

            {forgotMessage ? (
              <div className="space-y-4 py-2">
                <div
                  role="status"
                  className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 text-emerald-900 dark:text-emerald-200 text-xs leading-relaxed flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold mb-1">Permintaan Diproses</p>
                    <p>{forgotMessage}</p>
                  </div>
                </div>
                <p className="text-[11px] text-[#8B654A] dark:text-slate-400 text-center leading-relaxed">
                  Tautan pemulihan berlaku selama <strong>30 menit</strong>. Periksa juga folder spam jika email belum masuk dalam beberapa menit.
                </p>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2.5 rounded-xl bg-[#263B35] text-white text-xs font-bold hover:bg-[#1A2824] transition cursor-pointer"
                >
                  Kembali ke Halaman Masuk
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3.5">
                <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed">
                  Masukkan alamat email akun CodePath Anda. Jika terdaftar, kami akan mengirimkan tautan aman untuk menyetel ulang kata sandi.
                </p>

                {forgotError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <span>{forgotError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-forgot-email"
                    className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                  >
                    Alamat Email Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="auth-forgot-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={forgotEmail}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        if (forgotError) setForgotError(null);
                      }}
                      placeholder="nama@email.com"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/70 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A]"
                    />
                  </div>
                </div>

                <div className="pt-1 space-y-2">
                  <button
                    type="submit"
                    disabled={forgotSubmitting || forgotCooldown > 0}
                    className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] disabled:opacity-60 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    {forgotSubmitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Mengirimkan Tautan...</span>
                      </>
                    ) : forgotCooldown > 0 ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Tunggu {formatCooldownDuration(forgotCooldown)}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Kirim Tautan Pemulihan</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full py-2 rounded-xl text-xs font-medium text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Halaman Masuk</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          /* LOGIN & REGISTER FORM VIEW */
          <>
            <h2 id="auth-modal-heading" className="sr-only">
              {mode === 'login' ? 'Masuk ke Akun CodePath' : 'Daftar Akun Siswa CodePath'}
            </h2>

            {/* Tab switcher */}
            <div
              role="tablist"
              aria-label="Pilihan autentikasi"
              className="flex border-b border-[#D8B995]/40 dark:border-slate-800 mb-6 pr-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`flex-1 pb-3 text-sm font-semibold transition border-b-2 cursor-pointer ${
                  mode === 'login'
                    ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
                    : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`flex-1 pb-3 text-sm font-semibold transition border-b-2 cursor-pointer ${
                  mode === 'register'
                    ? 'border-[#263B35] text-[#263B35] dark:border-[#20B8A6] dark:text-[#20B8A6]'
                    : 'border-transparent text-[#605043] hover:text-[#263B35] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Daftar Baru
              </button>
            </div>

            {/* Informative student notice when registering */}
            {mode === 'register' && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#78977A]/15 dark:bg-teal-950/30 border border-[#78977A]/30 dark:border-teal-800/40 text-xs text-[#263B35] dark:text-teal-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#547356] dark:text-teal-400 shrink-0 mt-0.5" />
                <span>
                  Pendaftaran publik akun <strong>Siswa CodePath</strong>. Akun Anda akan langsung aktif dan siap digunakan untuk belajar.
                </span>
              </div>
            )}

            {/* Standard error alert */}
            {error && (
              <div
                role="alert"
                className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-950/30 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs leading-relaxed flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p>{error}</p>
                  {mode === 'login' && isWrongCredentialsError && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot-password')}
                      className="font-bold text-[#263B35] dark:text-teal-300 underline underline-offset-2 hover:opacity-80 transition cursor-pointer"
                    >
                      Lupa kata sandi? Pulihkan akun sekarang
                    </button>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                  >
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="auth-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A] transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                >
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A] transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#263B35] dark:text-slate-300"
                  >
                    Kata Sandi
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot-password')}
                      className="text-xs text-[#8B654A] dark:text-teal-400 hover:text-[#263B35] dark:hover:text-teal-300 font-medium transition cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimal 8 karakter' : '••••••••'}
                    className="w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:border-[#78977A] focus:ring-1 focus:ring-[#78977A] transition"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] transition cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm-password"
                    className="block text-xs font-semibold text-[#263B35] dark:text-slate-300 mb-1.5"
                  >
                    Konfirmasi Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#8B654A] dark:text-slate-500 absolute left-3.5 top-3" />
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className={`w-full pl-10 pr-10 py-2.5 bg-white dark:bg-slate-800 border rounded-xl text-sm text-[#263B35] dark:text-slate-100 placeholder-[#8B654A]/50 focus:outline-none focus:ring-1 transition ${
                        confirmPassword && confirmPassword !== password
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-400'
                          : 'border-[#D8B995]/60 dark:border-slate-700 focus:border-[#78977A] focus:ring-[#78977A]'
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
                      className="absolute right-3 top-3 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] transition cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {confirmPassword && confirmPassword !== password && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      Kata sandi tidak cocok.
                    </p>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 rounded border-[#D8B995] text-[#263B35] focus:ring-[#78977A]"
                  />
                  <span className="text-xs text-[#605043] dark:text-slate-400 leading-snug">
                    Saya menyetujui Ketentuan Penggunaan dan Kebijakan Privasi CodePath untuk akun Siswa.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={isSubmitting || authCooldown > 0}
                className="w-full mt-3 py-3 px-4 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-semibold text-sm transition flex items-center justify-center gap-2 shadow-md shadow-[#263B35]/15 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : authCooldown > 0 ? (
                  <>
                    <Clock className="w-4 h-4" />
                    <span>Tunggu {formatCooldownDuration(authCooldown)}</span>
                  </>
                ) : mode === 'login' ? (
                  <>
                    Masuk Sekarang <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    Daftar Akun Siswa <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Toggle Mode footer */}
            <div className="mt-4 text-center text-xs text-[#605043] dark:text-slate-400">
              {mode === 'login' ? (
                <span>
                  Belum memiliki akun Siswa?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-bold text-[#263B35] dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Daftar Sekarang
                  </button>
                </span>
              ) : (
                <span>
                  Sudah memiliki akun?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-bold text-[#263B35] dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Masuk ke Akun
                  </button>
                </span>
              )}
            </div>

            {/* Security notice */}
            <div className="mt-4 pt-4 border-t border-[#D8B995]/30 dark:border-slate-800 text-center">
              <p className="text-[11px] text-[#8B654A] dark:text-slate-500">
                Akses akun Anda aman dan terlindungi dengan enkripsi kata sandi serta sesi HttpOnly.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
