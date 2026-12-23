import React, { useState, useEffect } from 'react';
import {
  X,
  Palette,
  Smile,
  Activity,
  RotateCcw,
  Check,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { CapybaraProfile, AccessoryItem } from '../../types';
import { CapybaraMascot, CapybaraExpression } from '../common/CapybaraMascot';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: CapybaraProfile;
  inventory: AccessoryItem[];
  onSave: (updates: {
    name: string;
    skinId?: string;
    defaultExpression?: string;
    animationPreference?: 'active' | 'minimal' | 'reduced';
  }) => Promise<void>;
  onResetAppearance: () => Promise<void>;
  onGoToShopSkin?: () => void;
}

const FUR_SKIN_OPTIONS = [
  { id: 'default', name: 'Klasik Alami', color: '#E3A871', assetRef: 'default', free: true },
  { id: 'acc-skin-1', name: 'Golden Honey', color: '#E5A93C', assetRef: 'skin_golden', price: 100 },
  { id: 'acc-skin-2', name: 'Mocha Espresso', color: '#6F4E37', assetRef: 'skin_mocha', price: 80 },
  { id: 'acc-skin-3', name: 'Matcha Sage', color: '#8BA688', assetRef: 'skin_matcha', price: 120 },
  { id: 'acc-skin-4', name: 'Creamy Albino', color: '#F4ECE1', assetRef: 'skin_albino', price: 160 },
];

const VALID_PG_MOODS: readonly CapybaraExpression[] = [
  'idle',
  'happy',
  'thinking',
  'coding',
  'reading',
];

const MOOD_OPTIONS: { id: CapybaraExpression; label: string; desc: string }[] = [
  { id: 'idle', label: 'Santai', desc: 'Tenang dan siap menemani' },
  { id: 'happy', label: 'Senang', desc: 'Ceria menyambut tantangan baru' },
  { id: 'thinking', label: 'Berpikir', desc: 'Fokus menganalisis logika' },
  { id: 'coding', label: 'Semangat Coding', desc: 'Siap ngetik baris kode' },
  { id: 'reading', label: 'Membaca', desc: 'Menyimak materi dengan teliti' },
];

export function EditProfileModal({
  isOpen,
  onClose,
  profile,
  inventory,
  onSave,
  onResetAppearance,
  onGoToShopSkin,
}: EditProfileModalProps) {
  const getInitialSkin = () =>
    profile.appearanceSettings?.skinId ||
    (profile.appearanceSettings as any)?.color ||
    'default';
  const getInitialMood = (): CapybaraExpression => {
    const raw =
      ((profile as any).defaultExpression as CapybaraExpression) ||
      ((profile as any).defaultMood as CapybaraExpression) ||
      'idle';
    return VALID_PG_MOODS.includes(raw) ? raw : 'idle';
  };
  const getInitialAnim = () =>
    (profile as any).animationPreference ||
    (profile as any).animationSetting ||
    'active';

  const [name, setName] = useState(profile.name || 'Rara');
  const [selectedSkin, setSelectedSkin] = useState<string>(getInitialSkin());
  const [selectedMood, setSelectedMood] = useState<CapybaraExpression>(getInitialMood());
  const [animationSetting, setAnimationSetting] = useState<'active' | 'minimal' | 'reduced'>(
    getInitialAnim() === 'none' ? 'reduced' : getInitialAnim()
  );

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(profile.name || 'Rara');
      setSelectedSkin(getInitialSkin());
      setSelectedMood(getInitialMood());
      setAnimationSetting(getInitialAnim() === 'none' ? 'reduced' : getInitialAnim());
      setErrorMsg(null);
      setShowResetConfirm(false);
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  // Check which skins the student owns in inventory
  const ownedSkinRefs = new Set(
    inventory
      .filter((u: any) => u.slot === 'skin' || u.accessory?.slot === 'skin')
      .map((u: any) => u.assetReference || u.accessory?.assetReference)
  );
  ownedSkinRefs.add('default');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Nama panggilan tidak boleh kosong.');
      return;
    }
    if (cleanName.length < 2) {
      setErrorMsg('Nama panggilan minimal 2 karakter.');
      return;
    }
    if (cleanName.length > 25) {
      setErrorMsg('Nama panggilan maksimal 25 karakter.');
      return;
    }
    if (!/^[a-zA-Z0-9\s\-_'’.]+$/.test(cleanName)) {
      setErrorMsg('Nama hanya boleh memuat huruf, angka, spasi, dan tanda hubung.');
      return;
    }

    const safeMood: CapybaraExpression = VALID_PG_MOODS.includes(selectedMood)
      ? selectedMood
      : 'idle';

    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        name: cleanName,
        skinId: selectedSkin,
        defaultExpression: safeMood,
        animationPreference: animationSetting,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan profil teman belajarmu.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    setErrorMsg(null);
    try {
      await onResetAppearance();
      setSelectedSkin('default');
      setSelectedMood('idle');
      setShowResetConfirm(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mereset penampilan.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8B995]/30 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#78977A]/20 text-[#263B35] dark:text-[#20B8A6] flex items-center justify-center">
              <Palette className="w-5 h-5 text-[#78977A] dark:text-[#20B8A6]" />
            </div>
            <div>
              <h3 className="text-xl font-extrabold text-[#263B35] dark:text-white tracking-tight">
                Edit Profil Rara
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400">
                Atur nama panggilan, corak bulu, ekspresi utama, dan animasi teman belajarmu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Live Preview Box */}
        <div className="rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/80 border border-[#D8B995]/40 dark:border-slate-700/60 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-24 h-24 shrink-0 flex items-center justify-center bg-white/70 dark:bg-slate-900/70 rounded-2xl border border-[#D8B995]/30 shadow-xs">
              <CapybaraMascot
                size="md"
                mood={selectedMood}
                activeSkin={selectedSkin}
                profile={profile}
                animation={animationSetting === 'reduced' ? 'none' : 'breathing'}
                interactive={false}
              />
            </div>
            <div>
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-[#78977A] dark:text-[#20B8A6]">
                Pratinjau Langsung
              </span>
              <h4 className="text-lg font-bold text-[#263B35] dark:text-white">
                {name.trim() || 'Rara'}
              </h4>
              <p className="text-xs text-[#605043] dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                <span className="w-2 h-2 rounded-full bg-[#78977A]" />
                Ekspresi: {MOOD_OPTIONS.find((m) => m.id === selectedMood)?.label}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[#605043] dark:text-slate-400">
            <span className="block font-mono text-[11px]">Level Ikatan</span>
            <span className="font-bold text-[#263B35] dark:text-teal-400">
              Teman Setia CodePath
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* 1. Name Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300">
              Nama Panggilan Rara
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Rara, Capy, Kopi..."
              maxLength={25}
              required
              className="w-full px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-[#263B35] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#78977A] text-sm shadow-xs transition"
            />
            <div className="flex justify-between text-[11px] text-[#605043] dark:text-slate-400">
              <span>Beri nama panggilan favorit untuk asisten belajarmu.</span>
              <span>{name.length}/25</span>
            </div>
          </div>

          {/* 2. Fur Color Variation */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#78977A]" />
                Corak & Warna Bulu
              </label>
              {onGoToShopSkin && (
                <button
                  type="button"
                  onClick={onGoToShopSkin}
                  className="text-xs text-[#8B654A] dark:text-[#20B8A6] hover:underline font-semibold"
                >
                  Lihat Toko Skin →
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {FUR_SKIN_OPTIONS.map((skin) => {
                const isOwned = ownedSkinRefs.has(skin.assetRef);
                const isSelected = selectedSkin === skin.assetRef;

                return (
                  <button
                    key={skin.id}
                    type="button"
                    onClick={() => {
                      if (isOwned) {
                        setSelectedSkin(skin.assetRef);
                      } else if (onGoToShopSkin) {
                        onGoToShopSkin();
                      }
                    }}
                    className={`relative p-3 rounded-2xl text-left border transition flex items-center gap-2.5 ${
                      isSelected
                        ? 'bg-[#78977A]/15 border-[#78977A] text-[#263B35] dark:text-white ring-2 ring-[#78977A]/40'
                        : isOwned
                        ? 'bg-white dark:bg-slate-800 border-[#D8B995]/50 dark:border-slate-700 hover:border-[#78977A]/60'
                        : 'bg-slate-100 dark:bg-slate-800/40 border-dashed border-slate-300 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div
                      className="w-7 h-7 rounded-full border-2 border-[#301E16]/30 shadow-xs shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: skin.color }}
                    >
                      {!isOwned && <Lock className="w-3.5 h-3.5 text-[#301E16]/80" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{skin.name}</div>
                      <div className="text-[10px] text-[#605043] dark:text-slate-400">
                        {isOwned ? (skin.free ? 'Bawaan' : 'Dimiliki') : `${skin.price} Coins`}
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="w-4 h-4 text-[#78977A] dark:text-[#20B8A6] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Default Mood / Expression */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 flex items-center gap-1.5">
              <Smile className="w-3.5 h-3.5 text-[#78977A]" />
              Ekspresi Utama
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MOOD_OPTIONS.map((mood) => {
                const isSelected = selectedMood === mood.id;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => setSelectedMood(mood.id)}
                    className={`p-2.5 rounded-2xl text-left border transition text-xs ${
                      isSelected
                        ? 'bg-[#263B35] text-white dark:bg-[#20B8A6] dark:text-[#111827] border-transparent font-bold shadow-xs'
                        : 'bg-white dark:bg-slate-800 border-[#D8B995]/50 dark:border-slate-700 text-[#263B35] dark:text-slate-200 hover:border-[#78977A]'
                    }`}
                  >
                    <div className="font-semibold">{mood.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isSelected
                          ? 'text-[#F7F1E5]/80 dark:text-[#111827]/80'
                          : 'text-[#605043] dark:text-slate-400'
                      }`}
                    >
                      {mood.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Animation Settings */}
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#78977A]" />
              Preferensi Animasi Rara
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'active', label: 'Aktif', desc: 'Gerakan ekspresif & berkedip' },
                { id: 'minimal', label: 'Minimal', desc: 'Napas santai & tenang' },
                { id: 'reduced', label: 'Tereduksi', desc: 'Hormati reduced motion' },
              ].map((opt) => {
                const isSelected = animationSetting === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnimationSetting(opt.id as any)}
                    className={`p-2.5 rounded-2xl text-center border transition ${
                      isSelected
                        ? 'bg-[#78977A]/20 border-[#78977A] text-[#263B35] dark:text-white font-bold ring-2 ring-[#78977A]/30'
                        : 'bg-white dark:bg-slate-800 border-[#D8B995]/50 dark:border-slate-700 text-[#605043] dark:text-slate-300 hover:border-[#78977A]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-[#605043] dark:text-slate-400 mt-0.5">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reset Appearance Confirmation or Trigger */}
          <div className="pt-2 border-t border-[#D8B995]/30 dark:border-slate-800">
            {showResetConfirm ? (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Kembalikan tampilan ke setelan awal?
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/80">
                  Warna bulu, ekspresi default, dan aksesoris yang sedang dipakai akan kembali ke setelan awal. Nama panggilan, koin, dan aksesoris yang kamu punya tetap aman!
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleConfirmReset}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition"
                  >
                    {resetting ? 'Mengembalikan...' : 'Ya, Kembalikan ke Awal'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetConfirm(false)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 text-xs text-[#263B35] dark:text-white"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#8B654A] dark:text-slate-400 hover:text-rose-600 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Tampilan ke Awal</span>
                </button>
                <span className="text-[10px] text-[#605043] dark:text-slate-500">
                  Koin &amp; koleksi aksesoris tetap aman
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D8B995]/30 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-2xl border border-[#D8B995]/60 dark:border-slate-700 text-xs font-semibold text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800 transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition shadow-md shadow-[#263B35]/20 flex items-center gap-2"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
