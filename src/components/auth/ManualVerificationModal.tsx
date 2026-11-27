import React, { useState } from 'react';
import { MailCheck, CheckCircle2, AlertCircle, X, KeyRound, Loader2, ArrowRight, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api-client';
import { useAuth } from '../../context/AuthContext';

interface ManualVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ManualVerificationModal({
  isOpen,
  onClose,
  onSuccess,
}: ManualVerificationModalProps) {
  const { refreshUser } = useAuth();
  const [tokenInput, setTokenInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string>('');

  if (!isOpen) return null;

  // Helper to extract clean token whether user enters bare hex or pastes the full URL
  const extractToken = (raw: string): string => {
    const trimmed = raw.trim();
    if (trimmed.includes('token=')) {
      try {
        const queryIdx = trimmed.indexOf('?');
        const search = queryIdx > -1 ? trimmed.substring(queryIdx) : `?${trimmed}`;
        const params = new URLSearchParams(search);
        const extracted = params.get('token');
        if (extracted) return extracted.trim();
      } catch {}
    }
    return trimmed;
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanToken = extractToken(tokenInput);

    if (!cleanToken || cleanToken.length < 32) {
      setErrorMessage('Token verifikasi tidak valid. Harap masukkan 64 karakter kode atau tautan lengkap dari email.');
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await api.verifyEmail(cleanToken);
      if (res.success) {
        setIsSuccess(true);
        setSuccessMessage(res.message || 'Alamat email Anda berhasil diverifikasi!');
        // Update user session in-memory without forcing logout
        await refreshUser();
        if (onSuccess) {
          onSuccess();
        }
      } else {
        setErrorMessage(res.message || 'Gagal memverifikasi alamat email.');
      }
    } catch (err: any) {
      const msg = err.message || 'Gagal memverifikasi token email.';
      if (msg.toLowerCase().includes('kedaluwarsa') || msg.toLowerCase().includes('expired')) {
        setErrorMessage('Tautan atau token ini telah kedaluwarsa (masa berlaku 24 jam). Silakan minta tautan verifikasi baru.');
      } else if (msg.toLowerCase().includes('digunakan') || msg.toLowerCase().includes('used')) {
        setErrorMessage('Token verifikasi ini sudah pernah digunakan sebelumnya (Single-Use).');
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      setTokenInput('');
      setErrorMessage(null);
      setIsSuccess(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div
        className="w-full max-w-md bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995] dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative soft capybara ambient glow */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-[#78977A]/15 rounded-full blur-2xl pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          disabled={isSubmitting}
          className="absolute top-4 right-4 p-2 text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white rounded-full transition disabled:opacity-50"
          aria-label="Tutup modal"
        >
          <X className="w-5 h-5" />
        </button>

        {isSuccess ? (
          /* SUCCESS STATE */
          <div className="text-center py-4 space-y-4 animate-fade-in">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto border border-emerald-300/40 shadow-xs">
              <MailCheck className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Terverifikasi Sukses
              </span>
              <h2 className="text-lg font-extrabold text-[#263B35] dark:text-slate-100">
                Email Berhasil Diverifikasi!
              </h2>
              <p className="text-xs text-[#605043] dark:text-slate-300 leading-relaxed">
                {successMessage || 'Akun CodePath Anda kini telah aktif sepenuhnya. Status verifikasi telah diperbarui langsung di sesi Anda.'}
              </p>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Tutup & Lanjutkan Belajar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          /* INPUT STATE */
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#78977A]/20 text-[#263B35] dark:text-teal-300 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#263B35] dark:text-slate-100">
                  Verifikasi Email Manual
                </h2>
                <p className="text-xs text-[#8B654A] dark:text-slate-400">
                  Masukkan token atau tautan verifikasi dari email Anda
                </p>
              </div>
            </div>

            <div className="p-3 bg-[#F7F1E5] dark:bg-slate-800/60 rounded-2xl border border-[#D8B995]/60 dark:border-slate-700/60 text-xs text-[#605043] dark:text-slate-300 leading-relaxed">
              💡 <strong>Tips:</strong> Anda dapat menyalin <strong>kode token 64-karakter</strong> atau langsung menempelkan <strong>seluruh tautan URL</strong> yang tercantum di kotak masuk email Anda.
            </div>

            <form onSubmit={handleVerify} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#263B35] dark:text-slate-200 mb-1.5">
                  Token atau Tautan Verifikasi
                </label>
                <textarea
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  rows={3}
                  placeholder="Tempel kode token (contoh: 4b803fa5...) atau URL verifikasi lengkap di sini..."
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8B995] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#263B35] dark:text-slate-100 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-[#78977A] transition resize-none"
                />
              </div>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200 animate-fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span className="leading-snug">{errorMessage}</span>
                </div>
              )}

              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSubmitting}
                  className="w-1/3 py-2.5 rounded-xl border border-[#D8B995] dark:border-slate-700 text-[#263B35] dark:text-slate-300 text-xs font-semibold hover:bg-[#D8B995]/20 transition cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !tokenInput.trim()}
                  className="w-2/3 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Memverifikasi...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verifikasi Email</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
