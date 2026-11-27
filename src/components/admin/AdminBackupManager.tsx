import React, { useState, useEffect } from 'react';
import {
  Database,
  ShieldCheck,
  RotateCcw,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  FileCheck,
  Clock,
  HardDrive,
  Copy,
  Check,
  X,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import { DatabaseBackupMetadata } from '../../types';

export function AdminBackupManager() {
  const [backups, setBackups] = useState<DatabaseBackupMetadata[]>([]);
  const [dbDriver, setDbDriver] = useState<'json' | 'postgres'>('json');
  const [jsonBackupSupported, setJsonBackupSupported] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<{
    id: string;
    valid: boolean;
    checksum?: string;
    error?: string;
  } | null>(null);

  // Restore modal state
  const [restoreTarget, setRestoreTarget] = useState<DatabaseBackupMetadata | null>(null);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [copiedChecksum, setCopiedChecksum] = useState<string | null>(null);

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4500);
  };

  const loadBackups = async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await api.getBackupOverview();
      setBackups(overview.backups || []);
      setDbDriver(overview.driver);
      setJsonBackupSupported(overview.capabilities.jsonBackupSupported);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat daftar cadangan database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const handleCreateBackup = async () => {
    if (!jsonBackupSupported) {
      showNotification(
        'error',
        'Mode PostgreSQL aktif: gunakan Neon Branch Snapshot / PITR atau utilitas pg_dump untuk pencadangan.'
      );
      return;
    }
    setIsCreating(true);
    try {
      const res = await api.createBackup();
      showNotification('success', `Cadangan baru berhasil dibuat: ${res.backup.filename}`);
      loadBackups();
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal membuat cadangan database.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleValidateBackup = async (backup: DatabaseBackupMetadata) => {
    setValidatingId(backup.id);
    setValidationResult(null);
    try {
      const res = await api.validateBackup(backup.id);
      if (res.valid) {
        setValidationResult({
          id: backup.id,
          valid: true,
          checksum: res.metadata?.checksum || backup.checksum,
        });
        showNotification('success', `Integritas cadangan ${backup.filename} terverifikasi valid (SHA-256 lolos).`);
      } else {
        setValidationResult({
          id: backup.id,
          valid: false,
          error: res.error || 'Checksum atau struktur berkas tidak valid.',
        });
        showNotification('error', res.error || 'Validasi integritas gagal.');
      }
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal menguji integritas cadangan.');
    } finally {
      setValidatingId(null);
    }
  };

  const handleRestoreBackup = async () => {
    if (!restoreTarget) return;
    if (confirmPhrase.trim().toUpperCase() !== 'PULIHKAN DATABASE') {
      showNotification('error', 'Frasa konfirmasi tidak cocok. Ketik "PULIHKAN DATABASE" persis untuk melanjutkan.');
      return;
    }

    setIsRestoring(true);
    try {
      const res = await api.restoreBackup(restoreTarget.id);
      showNotification(
        'success',
        `Database berhasil dipulihkan! Snapshot pengaman otomatis dibuat: ${res.safetyBackup?.filename || 'Sukses'}`
      );
      setRestoreTarget(null);
      setConfirmPhrase('');
      loadBackups();
    } catch (err: any) {
      showNotification('error', err.message || 'Gagal memulihkan database.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleCopyChecksum = (checksum: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(checksum);
      setCopiedChecksum(checksum);
      setTimeout(() => setCopiedChecksum(null), 2000);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Banner & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#78977A]/15 dark:bg-teal-950/40 text-[#263B35] dark:text-[#20B8A6] flex items-center justify-center shrink-0 border border-[#78977A]/30">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-[#263B35] dark:text-slate-100">
                Cadangan & Pemulihan Basis Data
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-300/40">
                Super Admin
              </span>
            </div>
            <p className="text-xs text-[#605043] dark:text-slate-400 mt-1 max-w-xl">
              Sistem manajemen cadangan mandiri dengan verifikasi integritas checksum SHA-256 dan perlindungan snapshot pra-pemulihan otomatis untuk menjamin keutuhan data CodePath.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadBackups}
            disabled={loading}
            className="p-2.5 rounded-xl border border-[#D8B995] text-[#263B35] dark:text-slate-300 dark:border-slate-700 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition disabled:opacity-50"
            title="Muat Ulang Riwayat"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleCreateBackup}
            disabled={isCreating || !jsonBackupSupported}
            title={
              jsonBackupSupported
                ? 'Buat snapshot database JSON baru'
                : 'Dinonaktifkan pada mode PostgreSQL'
            }
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {isCreating
              ? 'Menyimpan...'
              : jsonBackupSupported
              ? 'Buat Cadangan Sekarang'
              : 'Khusus Mode JSON'}
          </button>
        </div>
      </div>

      {dbDriver === 'postgres' && (
        <div className="p-4 sm:p-5 rounded-2xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100 text-xs leading-relaxed flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">
              Mode Penyimpanan Aktif: PostgreSQL (Managed Database)
            </div>
            <p>
              Backup/restore berbasis berkas JSON di panel ini dinonaktifkan secara aman ketika aplikasi berjalan pada PostgreSQL. Untuk pencadangan &amp; pemulihan tingkat produksi, gunakan{' '}
              <strong>Neon Branch Snapshot / Point-in-Time Recovery (PITR)</strong> pada konsol Neon atau utilitas <code>pg_dump</code> melalui prosedur resmi tim ops.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl border bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs leading-relaxed flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notification && (
        <div
          className={`p-4 rounded-2xl border text-xs leading-relaxed flex items-center gap-3 transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            <HardDrive className="w-4 h-4 text-[#78977A]" />
            Total Cadangan
          </div>
          <div className="text-xl font-extrabold text-[#263B35] dark:text-slate-100 mt-2">
            {backups.length} Arsip
          </div>
          <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
            {dbDriver === 'postgres' ? 'PostgreSQL: Neon PITR & pg_dump' : 'Tersimpan di /data/backups'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            <Clock className="w-4 h-4 text-amber-600" />
            Cadangan Terakhir
          </div>
          <div className="text-sm font-bold text-[#263B35] dark:text-slate-100 mt-2 truncate">
            {backups[0] ? formatDate(backups[0].timestamp) : 'Belum ada'}
          </div>
          <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
            {backups[0]?.triggeredBy ? `Pemicu: ${backups[0].triggeredBy}` : 'Siap dicadangkan'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Integritas Sistem
          </div>
          <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2">
            SHA-256
          </div>
          <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
            Enkripsi checksum aktif
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-[#8B654A] dark:text-slate-400 font-medium">
            <RotateCcw className="w-4 h-4 text-[#78977A]" />
            Perlindungan Safety
          </div>
          <div className="text-xl font-extrabold text-[#263B35] dark:text-slate-100 mt-2">
            Otomatis
          </div>
          <div className="text-[11px] text-[#8B654A] dark:text-slate-500 mt-1">
            Snapshot dibuat sebelum pemulihan
          </div>
        </div>
      </div>

      {/* Backups List */}
      <div className="bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995]/70 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-[#263B35] dark:text-slate-100 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#78977A]" />
            Daftar Berkas Cadangan Database
          </h3>
          <span className="text-xs text-[#8B654A] dark:text-slate-400">
            {backups.length} cadangan tersedia
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-[#8B654A] dark:text-slate-400 flex flex-col items-center gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-[#78977A]" />
            <span>Memeriksa direktori cadangan...</span>
          </div>
        ) : backups.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#8B654A] dark:text-slate-400 bg-white/40 dark:bg-slate-800/40 rounded-2xl border border-dashed border-[#D8B995]/60 p-6">
            <Database className="w-8 h-8 text-[#8B654A]/40 mx-auto mb-2" />
            <p className="font-semibold text-sm text-[#263B35] dark:text-slate-200">Belum ada berkas cadangan</p>
            <p className="mt-1">Klik tombol &quot;Buat Cadangan Sekarang&quot; untuk membuat snapshot database perdana.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8B995]/40 dark:border-slate-800 text-[#8B654A] dark:text-slate-400">
                  <th className="pb-3 font-semibold pl-2">Nama Berkas & Pemicu</th>
                  <th className="pb-3 font-semibold">Waktu Pembuatan</th>
                  <th className="pb-3 font-semibold">Ukuran</th>
                  <th className="pb-3 font-semibold">Checksum SHA-256</th>
                  <th className="pb-3 font-semibold">Rincian Data</th>
                  <th className="pb-3 font-semibold text-right pr-2">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B995]/25 dark:divide-slate-800">
                {backups.map((item) => {
                  const isCurrentValidating = validatingId === item.id;
                  const valRes = validationResult?.id === item.id ? validationResult : null;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-white/50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 pl-2">
                        <div className="font-mono font-bold text-[#263B35] dark:text-slate-200">
                          {item.filename}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.triggeredBy === 'PRE_RESTORE'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : item.triggeredBy === 'MANUAL'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {item.triggeredBy}
                          </span>
                          <span className="text-[10px] text-[#8B654A] dark:text-slate-400">
                            ID: {item.id}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 text-[#605043] dark:text-slate-300 whitespace-nowrap">
                        {formatDate(item.timestamp)}
                      </td>

                      <td className="py-3.5 text-[#605043] dark:text-slate-300 font-mono">
                        {formatBytes(item.sizeBytes)}
                      </td>

                      <td className="py-3.5 font-mono text-[11px] text-[#605043] dark:text-slate-400">
                        <div className="flex items-center gap-1.5">
                          <span className="bg-[#FAF6EE] dark:bg-slate-800 px-2 py-0.5 rounded border border-[#D8B995]/40 dark:border-slate-700">
                            {item.checksum ? `${item.checksum.slice(0, 10)}...${item.checksum.slice(-6)}` : 'N/A'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyChecksum(item.checksum)}
                            className="p-1 rounded hover:bg-[#D8B995]/30 text-[#8B654A] dark:text-slate-400"
                            title="Salin Checksum Lengkap"
                          >
                            {copiedChecksum === item.checksum ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {valRes && (
                          <div className="mt-1">
                            {valRes.valid ? (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Valid SHA-256
                              </span>
                            ) : (
                              <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                                <AlertCircle className="w-3 h-3" /> Rusak / Tidak cocok
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 text-[11px] text-[#605043] dark:text-slate-400">
                        {item.recordCounts ? (
                          <div className="space-y-0.5">
                            <div>👥 {item.recordCounts.users} Akun • 📚 {item.recordCounts.learningPaths} Jalur Belajar</div>
                            <div>📝 {item.recordCounts.lessons} Materi • ⚡ {item.recordCounts.challenges} Tantangan</div>
                          </div>
                        ) : (
                          <span className="text-[#8B654A]">-</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleValidateBackup(item)}
                            disabled={isCurrentValidating || !jsonBackupSupported}
                            className="px-2.5 py-1.5 rounded-lg border border-[#D8B995] text-[#263B35] dark:text-slate-200 dark:border-slate-700 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title={
                              jsonBackupSupported
                                ? 'Uji Integritas Checksum'
                                : 'Verifikasi snapshot JSON tidak tersedia pada mode PostgreSQL'
                            }
                          >
                            <FileCheck className="w-3.5 h-3.5 text-[#78977A]" />
                            {isCurrentValidating ? 'Menguji...' : 'Verifikasi'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (!jsonBackupSupported) return;
                              setRestoreTarget(item);
                              setConfirmPhrase('');
                            }}
                            disabled={!jsonBackupSupported}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition font-medium flex items-center gap-1 cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                            title={
                              jsonBackupSupported
                                ? 'Pulihkan database dari cadangan ini'
                                : 'Pemulihan file JSON tidak tersedia pada mode PostgreSQL'
                            }
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Pulihkan
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Restore Confirmation Modal with Safety Snapshot Guarantee */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-[#FAF6EE] dark:bg-slate-900 border border-[#D8B995] dark:border-slate-800 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#D8B995]/40 dark:border-slate-800">
              <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400 font-bold text-base">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                Konfirmasi Pemulihan Database
              </div>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="p-1 rounded-lg text-[#8B654A] dark:text-slate-400 hover:bg-[#D8B995]/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-[#605043] dark:text-slate-300">
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200">
                <div className="font-bold flex items-center gap-1.5 mb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Perlindungan Keselamatan Otomatis
                </div>
                Sebelum live database ditimpa, sistem akan secara otomatis membuat berkas snapshot pengaman (<strong>PRE_RESTORE</strong>). Data saat ini tidak akan hilang jika Anda perlu membatalkannya.
              </div>

              <div className="bg-white/70 dark:bg-slate-800/70 p-3.5 rounded-xl border border-[#D8B995]/50 dark:border-slate-700 space-y-1.5 font-mono text-[11px]">
                <div><span className="text-[#8B654A]">Target Berkas:</span> <strong>{restoreTarget.filename}</strong></div>
                <div><span className="text-[#8B654A]">Waktu Snapshot:</span> {formatDate(restoreTarget.timestamp)}</div>
                <div><span className="text-[#8B654A]">Checksum:</span> {restoreTarget.checksum.slice(0, 16)}...</div>
                {restoreTarget.recordCounts && (
                  <div>
                    <span className="text-[#8B654A]">Total Data:</span> {restoreTarget.recordCounts.users} Akun, {restoreTarget.recordCounts.learningPaths} Jalur, {restoreTarget.recordCounts.lessons} Materi
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-[#263B35] dark:text-slate-200 mb-1.5">
                  Untuk melanjutkan, ketik frasa konfirmasi <span className="font-mono font-bold text-rose-600 select-all">PULIHKAN DATABASE</span> di bawah ini:
                </label>
                <input
                  type="text"
                  value={confirmPhrase}
                  onChange={(e) => setConfirmPhrase(e.target.value)}
                  placeholder="Ketik PULIHKAN DATABASE"
                  className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#D8B995] dark:border-slate-700 rounded-xl font-mono text-xs text-[#263B35] dark:text-slate-100 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="flex-1 py-2.5 rounded-xl border border-[#D8B995] text-[#263B35] dark:text-slate-300 text-xs font-semibold hover:bg-[#D8B995]/20 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleRestoreBackup}
                disabled={isRestoring || confirmPhrase.trim().toUpperCase() !== 'PULIHKAN DATABASE'}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <RotateCcw className={`w-4 h-4 ${isRestoring ? 'animate-spin' : ''}`} />
                {isRestoring ? 'Memulihkan Database...' : 'Lanjutkan Pemulihan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
