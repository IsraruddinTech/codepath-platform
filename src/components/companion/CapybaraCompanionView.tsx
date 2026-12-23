import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Shirt,
  Palette,
  History,
  RotateCcw,
  Edit3,
  Check,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  Award,
  Zap,
  Info,
  Layers,
  ChevronRight,
  Plus,
  Coins,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCompanion } from '../../context/CompanionContext';
import { api } from '../../lib/api-client';
import {
  CompanionFullData,
  AccessoryItem,
  UserAccessory,
  CoinTransaction,
  CapybaraProfile,
  CoinWallet,
  UserStats,
  AchievementBadge,
  Lesson,
} from '../../types';
import { CapybaraMascot, CapybaraExpression } from '../common/CapybaraMascot';
import { CoinBalanceWidget } from './CoinBalanceWidget';
import { EditProfileModal } from './EditProfileModal';
import { BuyAccessoryModal } from './BuyAccessoryModal';
import { ProgressBar } from '../common/Badge';
import { playRaraVoice, type RaraVoiceKey } from '../../lib/rara-voice';

const COMPANION_CLICK_VOICES: readonly RaraVoiceKey[] = ['poke', 'hydration', 'great_job'];

interface CapybaraCompanionViewProps {
  onNavigate: (view: string, param?: string) => void;
  onOpenLesson?: (lessonId: string) => void;
}

const CATEGORY_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'Topi', label: 'Topi' },
  { id: 'Kacamata', label: 'Kacamata' },
  { id: 'Pakaian', label: 'Pakaian' },
  { id: 'Tas', label: 'Tas' },
  { id: 'Aksesoris Tambahan', label: 'Aksesoris Tambahan' },
  { id: 'Variasi Warna', label: 'Variasi Warna' },
];

const COMPANION_SPEECHES = [
  'Halo! Rara senang kamu kembali. Siap belajar hari ini?',
  'Santai aja, pelan-pelan tulis fungsi yang rapi ya bareng Rara.',
  'Tarik napas dulu kayak Rara di kolam hangat~ ngoding dibawa rileks aja.',
  'Koin hasil belajarmu bisa dipakai jajan baju atau topi keren di toko loh!',
  'Tenang kalau nemu error, itu cuma cara komputer ngajak kita ngobrol lebih teliti.',
  'Udah siap lanjut ke tantangan berikutnya? Yuk gaskeun pelan-pelan bareng Rara!',
];

export function CapybaraCompanionView({
  onNavigate,
  onOpenLesson,
}: CapybaraCompanionViewProps) {
  const { user } = useAuth();
  const companionCtx = useCompanion();
  const [data, setData] = useState<CompanionFullData | null>(companionCtx.companionData);
  const [catalog, setCatalog] = useState<AccessoryItem[]>(companionCtx.catalog || []);
  const [transactions, setTransactions] = useState<CoinTransaction[]>(companionCtx.recentTransactions || []);
  const [progressStats, setProgressStats] = useState<{ stats: UserStats; lastLesson: Lesson | null } | null>(null);
  const [badges, setBadges] = useState<AchievementBadge[]>([]);
  const [loading, setLoading] = useState(!companionCtx.companionData);

  // Active view tab
  const [activeTab, setActiveTab] = useState<'overview' | 'shop' | 'wardrobe' | 'history'>('overview');

  // Shop filter & search
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals state
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [buyTargetAccessory, setBuyTargetAccessory] = useState<AccessoryItem | null>(null);

  // Quick speech message
  const [speechIndex, setSpeechIndex] = useState(0);
  const [voiceCycleIndex, setVoiceCycleIndex] = useState(0);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadAllCompanionData = async () => {
    try {
      const [compRes, catRes, transRes, progRes, badgesRes] = await Promise.all([
        api.getCompanionData(),
        api.getShopCatalog(),
        api.getCoinTransactions(),
        api.getMyProgress().catch(() => null),
        api.getMyBadges().catch(() => []),
      ]);
      setData(compRes);
      setCatalog(catRes.catalog || []);
      setTransactions(transRes.transactions || []);
      if (progRes) setProgressStats(progRes);
      if (badgesRes) setBadges(badgesRes);
    } catch (err) {
      console.error('Error loading companion data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllCompanionData();
  }, [user]);

  useEffect(() => {
    if (companionCtx.companionData) {
      setData(companionCtx.companionData);
      setCatalog(companionCtx.catalog);
      setTransactions(companionCtx.recentTransactions);
      setLoading(false);
    }
  }, [companionCtx.companionData, companionCtx.catalog, companionCtx.recentTransactions]);

  if (loading || !data) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center space-y-4 animate-capy-entry">
        <div className="flex justify-center">
          <CapybaraMascot
            mood="loading"
            size="lg"
            speechBubble="Lagi beresin kamar dan lemari Rara..."
            bubblePosition="top"
          />
        </div>
        <h2 className="text-xl font-bold text-[#263B35] dark:text-white">
          Membuka Ruang Teman Rara
        </h2>
        <p className="text-xs text-[#605043] dark:text-slate-400">
          Menata lemari aksesoris, saldo koin, dan kostum favoritmu...
        </p>
      </div>
    );
  }

  const { profile, wallet, equipped, inventory } = data;

  // Transform equipped record into array
  const equippedList = (
    Object.entries(equipped || {}) as [import('../../types').AccessorySlot, AccessoryItem | null][]
  )
    .filter(([_, item]) => item !== null)
    .map(([slot, item]) => ({ slot, item: item! }));

  const ownedItemIds = new Set(inventory.map((i) => i.id));
  const equippedItemIds = new Set(equippedList.map((e) => e.item.id));

  // Handle Profile Update
  const handleSaveProfile = async (updates: {
    name: string;
    skinId?: string;
    furColor?: string;
    defaultExpression?: string;
    animationPreference?: 'active' | 'minimal' | 'reduced' | 'none';
  }) => {
    const previousSkinId =
      profile.appearanceSettings?.skinId ||
      (profile.appearanceSettings as any)?.color ||
      'default';
    const res = await companionCtx.updateProfile(updates);
    if (!res.success) {
      const errMessage = res.error || 'Gagal memperbarui profil teman belajarmu.';
      showToast(errMessage, 'error');
      throw new Error(errMessage);
    }
    if (updates.skinId && updates.skinId !== previousSkinId) {
      playRaraVoice('shop_equip');
    }
    const updatedName = res.profile?.name || updates.name || profile.name;
    showToast(`Profil ${updatedName} berhasil diperbarui!`);
    await loadAllCompanionData();
  };

  // Handle Appearance Reset
  const handleResetAppearance = async () => {
    const ok = await companionCtx.resetAppearance();
    if (!ok) {
      const errMessage = 'Gagal mereset tampilan ke setelan awal.';
      showToast(errMessage, 'error');
      throw new Error(errMessage);
    }
    showToast(`Tampilan ${profile.name} kembali ke setelan awal!`);
    await loadAllCompanionData();
  };

  // Handle Accessory Buy
  const handleConfirmBuy = async (accessoryId: string): Promise<boolean> => {
    const res = await companionCtx.buyAccessory(accessoryId);
    const succeeded = Boolean(res.success && res.item);
    if (succeeded && res.item) {
      showToast(`Wah, ${profile.name} punya penampilan baru! Berhasil beli "${res.item.name}"!`);
    } else {
      showToast(res.error || 'Gagal membeli aksesoris.', 'error');
      throw new Error(res.error || 'Gagal membeli aksesoris.');
    }
    await loadAllCompanionData();
    return succeeded;
  };

  // Handle Equip / Unequip
  const handleToggleEquip = async (item: AccessoryItem) => {
    const isCurrentlyEquipped = equippedItemIds.has(item.id);
    if (isCurrentlyEquipped) {
      const ok = await companionCtx.unequipAccessory(item.slot);
      if (ok) {
        showToast('Aksesoris sudah dilepas.');
      } else {
        showToast('Gagal melepas aksesoris.', 'error');
      }
    } else {
      const ok = await companionCtx.equipAccessory(item.id);
      if (ok) {
        playRaraVoice('shop_equip');
        showToast(`Wah, ${profile.name} punya penampilan baru!`);
      } else {
        showToast('Gagal memasang aksesoris.', 'error');
      }
    }
    await loadAllCompanionData();
  };

  // Handle Unequip All
  const handleUnequipAll = async () => {
    const ok = await companionCtx.unequipAll();
    if (ok) {
      showToast('Semua aksesoris dilepas. Tampil santai lagi deh!');
    } else {
      showToast('Gagal melepas aksesoris.', 'error');
    }
    await loadAllCompanionData();
  };

  // Filtered Shop Catalog
  const filteredCatalog = catalog.filter((item) => {
    const matchCategory =
      selectedCategory === 'all' || item.category === selectedCategory;
    const matchSearch =
      searchQuery === '' ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const getRarityBadge = (rarity: string) => {
    switch (rarity) {
      case 'LEGENDARY':
        return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700';
      case 'EPIC':
        return 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-700';
      case 'RARE':
        return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-700';
      default:
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700';
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl text-xs font-bold shadow-xl flex items-center gap-2 ${
            toastMsg.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-[#263B35] text-[#F7F1E5] dark:bg-[#20B8A6] dark:text-[#111827] animate-bounce'
          }`}
        >
          {toastMsg.type === 'error' ? <Info className="w-4 h-4" /> : <Check className="w-4 h-4" />}
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* 1. Header Bar with Mascot Identity & Coin Counter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 shadow-md">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#78977A]/15 border border-[#78977A]/30 flex items-center justify-center p-1 overflow-hidden shrink-0">
            <CapybaraMascot
              size="sm"
              profile={profile}
              equippedAccessories={equipped}
              interactive={false}
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#78977A]/15 text-[#547356] dark:text-[#9BB89D]">
                Asisten Belajar Pribadi
              </span>
              <span className="text-xs font-mono text-[#8B654A] dark:text-slate-400">
                Lvl {profile.level || 1}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#263B35] dark:text-white tracking-tight flex items-center gap-2 mt-0.5">
              <span>{profile.name}</span>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(true)}
                className="p-1 rounded-lg text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-400 dark:hover:text-white transition"
                title="Edit Nama & Profil"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            </h1>
          </div>
        </div>

        {/* Right side: Coin HUD & Quick actions */}
        <div className="flex items-center gap-3">
          <CoinBalanceWidget
            balance={wallet.balance}
            size="lg"
            onClick={() => setActiveTab('shop')}
            showEarnHint
          />
          <button
            type="button"
            onClick={() => setIsEditProfileOpen(true)}
            className="px-4 py-2 rounded-2xl border border-[#D8B995]/60 dark:border-slate-700 bg-[#F7F1E5] dark:bg-slate-800 text-xs font-bold text-[#263B35] dark:text-slate-200 hover:border-[#78977A] transition flex items-center gap-1.5 shadow-xs"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#78977A]" />
            <span>Kustomisasi</span>
          </button>
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#D8B995]/40 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'overview'
              ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-slate-800 dark:text-[#20B8A6] shadow-sm'
              : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800/50'
          }`}
        >
          <img
            src="/assets/mascot/capybara-sprout-clean.png"
            alt="Rara"
            className="w-4 h-4 object-contain inline-block"
          />
          <span>Profil Rara</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'shop'
              ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-slate-800 dark:text-[#20B8A6] shadow-sm'
              : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800/50'
          }`}
        >
          <ShoppingBag className="w-4 h-4 text-amber-500" />
          <span>Toko Aksesoris</span>
          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-mono">
            {catalog.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('wardrobe')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'wardrobe'
              ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-slate-800 dark:text-[#20B8A6] shadow-sm'
              : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800/50'
          }`}
        >
          <Shirt className="w-4 h-4 text-[#78977A]" />
          <span>Lemari Aksesoris ({inventory.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'history'
              ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-slate-800 dark:text-[#20B8A6] shadow-sm'
              : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800/50'
          }`}
        >
          <History className="w-4 h-4 text-[#8B654A]" />
          <span>Catatan Koin</span>
        </button>
      </div>

      {/* 3. TAB CONTENT */}

      {/* TAB A: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Mascot Display & Interactive Playground (Col 7) */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl flex flex-col items-center justify-between text-center relative overflow-hidden">
            {/* Ambient background rings */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-[#78977A]/5 dark:bg-[#20B8A6]/5 rounded-full blur-2xl pointer-events-none" />

            <div className="w-full flex items-center justify-between text-xs text-[#605043] dark:text-slate-400 z-10 mb-2">
              <span className="font-mono">
                Ekspresi: <strong className="text-[#263B35] dark:text-white capitalize">{profile.defaultExpression || (profile as any).defaultMood || 'idle'}</strong>
              </span>
              <button
                type="button"
                onClick={() => setSpeechIndex((prev) => (prev + 1) % COMPANION_SPEECHES.length)}
                className="text-xs font-semibold text-[#78977A] dark:text-[#20B8A6] hover:underline"
              >
                Tanya Lagi ↻
              </button>
            </div>

            {/* Central Giant Mascot */}
            <div className="my-4 py-6 z-10 flex flex-col items-center">
              <CapybaraMascot
                size="2xl"
                profile={profile}
                equippedAccessories={equipped}
                speechBubble={COMPANION_SPEECHES[speechIndex]}
                bubblePosition="top"
                interactive={true}
                voiceKey={COMPANION_CLICK_VOICES[voiceCycleIndex % COMPANION_CLICK_VOICES.length]}
                onClick={() => setVoiceCycleIndex((prev) => (prev + 1) % COMPANION_CLICK_VOICES.length)}
              />
              <p className="text-[11px] text-[#605043] dark:text-slate-400 mt-4 italic">
                Klik Rara buat dengerin celotehan santai dan semangat belajarnya!
              </p>

              {/* 3 Prominent Main Action Buttons: Edit Profil, Aksesoris Saya, Toko Aksesoris */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5 w-full max-w-md">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="flex-1 min-w-[120px] py-2.5 px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-[#263B35] dark:text-slate-200 hover:border-[#78977A] text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#78977A]" />
                  <span>Edit Profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('wardrobe')}
                  className="flex-1 min-w-[120px] py-2.5 px-3.5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-[#263B35] dark:text-slate-200 hover:border-[#78977A] text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Shirt className="w-3.5 h-3.5 text-[#8B654A]" />
                  <span>Aksesoris Saya ({inventory.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('shop')}
                  className="flex-1 min-w-[120px] py-2.5 px-3.5 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-[#263B35]/15"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400 dark:text-[#111827]" />
                  <span>Toko Aksesoris</span>
                </button>
              </div>
            </div>

            {/* Quick Mood Selector Chips */}
            <div className="w-full z-10 pt-4 border-t border-[#D8B995]/30 dark:border-slate-800 space-y-2">
              <div className="text-[11px] uppercase font-mono font-bold tracking-wider text-[#605043] dark:text-slate-400">
                Ekspresi Singkat {profile.name}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  { id: 'idle', label: 'Santai' },
                  { id: 'happy', label: 'Senang' },
                  { id: 'thinking', label: 'Berpikir' },
                  { id: 'coding', label: 'Coding' },
                  { id: 'reading', label: 'Membaca' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      void handleSaveProfile({ name: profile.name, defaultExpression: m.id }).catch(
                        () => {}
                      );
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      profile.defaultExpression === m.id
                        ? 'bg-[#263B35] text-white dark:bg-[#20B8A6] dark:text-[#111827] shadow-xs'
                        : 'bg-[#F7F1E5] dark:bg-slate-800 text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/30'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Learning Stats + Equipped Items + Coin Guide (Col 5) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Ringkasan Aktivitas Belajar & Pencapaian Terbaru Card */}
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#78977A]" />
                  <h3 className="font-extrabold text-[#263B35] dark:text-white text-base">
                    Ringkasan Aktivitas &amp; Pencapaian
                  </h3>
                </div>
                <span className="text-xs font-mono font-bold text-[#8B654A] dark:text-teal-400">
                  {progressStats?.stats.totalPoints || 0} XP
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-[#F7F1E5]/70 dark:bg-slate-800/60 border border-[#D8B995]/30">
                  <span className="text-[10px] text-[#605043] dark:text-slate-400 block font-mono">
                    Materi Selesai
                  </span>
                  <span className="text-lg font-black text-[#263B35] dark:text-white">
                    {progressStats?.stats.completedLessonsCount || 0}
                    <span className="text-xs font-normal text-[#8B654A] dark:text-slate-400 ml-1">
                      / {progressStats?.stats.totalPublishedLessons || 10}
                    </span>
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-[#F7F1E5]/70 dark:bg-slate-800/60 border border-[#D8B995]/30">
                  <span className="text-[10px] text-[#605043] dark:text-slate-400 block font-mono">
                    Lencana Terbuka
                  </span>
                  <span className="text-lg font-black text-[#78977A] dark:text-teal-400">
                    {badges.filter((b) => b.isUnlocked).length}
                    <span className="text-xs font-normal text-[#8B654A] dark:text-slate-400 ml-1">
                      / {badges.length || 8}
                    </span>
                  </span>
                </div>
              </div>

              {progressStats?.stats.overallProgressPercentage !== undefined && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[#605043] dark:text-slate-400 font-mono">
                    <span>Kemajuan Belajar Keseluruhan</span>
                    <span>{progressStats.stats.overallProgressPercentage}%</span>
                  </div>
                  <ProgressBar
                    value={progressStats.stats.overallProgressPercentage}
                    size="sm"
                    variant="sage"
                  />
                </div>
              )}

              {/* Recent Unlocked Badges Mini Ribbon */}
              {badges.some((b) => b.isUnlocked) && (
                <div className="pt-2 border-t border-[#D8B995]/20 dark:border-slate-800 space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#605043] dark:text-slate-400">
                    Lencana Terbaru:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {badges
                      .filter((b) => b.isUnlocked)
                      .slice(0, 3)
                      .map((b) => (
                        <span
                          key={b.id}
                          className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold flex items-center gap-1"
                        >
                          <Award className="w-3 h-3 text-amber-600" />
                          <span>{b.title}</span>
                        </span>
                      ))}
                  </div>
                </div>
              )}

              {progressStats?.lastLesson && (
                <button
                  type="button"
                  onClick={() => onOpenLesson && onOpenLesson(progressStats.lastLesson!.id)}
                  className="w-full py-2 px-3 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition flex items-center justify-center gap-1.5"
                >
                  <span>Lanjutkan Materi: {progressStats.lastLesson.title}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {/* Equipped Items Card */}
            <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shirt className="w-4 h-4 text-[#78977A]" />
                  <h3 className="font-extrabold text-[#263B35] dark:text-white text-base">
                    Aksesoris Terpasang
                  </h3>
                </div>
                {equippedList.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUnequipAll}
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                  >
                    Lepas Semua
                  </button>
                )}
              </div>

              {equippedList.length === 0 ? (
                <div className="p-5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/60 border border-dashed border-[#D8B995]/50 dark:border-slate-700 text-center space-y-2">
                  <p className="text-xs text-[#605043] dark:text-slate-400">
                    Rara saat ini lagi tampil santai apa adanya tanpa aksesoris.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shop')}
                    className="px-3.5 py-1.5 rounded-xl bg-[#263B35] text-[#F7F1E5] dark:bg-[#20B8A6] dark:text-[#111827] text-xs font-bold transition inline-flex items-center gap-1.5"
                  >
                    Yuk Intip Toko Aksesoris →
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {equippedList.map(({ slot, item }) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/70 border border-[#D8B995]/40 dark:border-slate-700 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-[#D8B995]/30 flex items-center justify-center p-1 shrink-0">
                          {item.slot === 'skin' ? (
                            <CapybaraMascot
                              size="xs"
                              activeSkin={item.assetReference}
                              interactive={false}
                            />
                          ) : (
                            <CapybaraMascot
                              size="xs"
                              overrideItemRefs={[item.assetReference]}
                              interactive={false}
                            />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#263B35] dark:text-white">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-[#605043] dark:text-slate-400 uppercase font-mono">
                            Slot: {slot}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleEquip(item)}
                        className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-700 border border-[#D8B995]/50 dark:border-slate-600 text-[11px] font-semibold text-[#8B654A] dark:text-slate-300 hover:text-rose-600 transition"
                      >
                        Lepas
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('wardrobe')}
                  className="flex-1 py-2.5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-xs font-bold text-[#263B35] dark:text-slate-200 hover:border-[#78977A] transition text-center"
                >
                  Buka Lemari ({inventory.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('shop')}
                  className="flex-1 py-2.5 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] text-xs font-bold transition text-center"
                >
                  Beli di Toko
                </button>
              </div>
            </div>

            {/* Earn Coins & Learning Quest Card */}
            <div className="bg-gradient-to-br from-amber-500/10 via-[#F7F1E5] to-amber-500/5 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/20 border border-amber-500/30 rounded-3xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-600" />
                  <h4 className="font-bold text-sm text-[#263B35] dark:text-white">
                    Cara Kumpulin Koin Belajar
                  </h4>
                </div>
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
                  {wallet.balance} Coins
                </span>
              </div>
              <p className="text-xs text-[#605043] dark:text-slate-400 leading-relaxed">
                Koin bakal otomatis masuk ke dompetmu tiap kali kamu menyelesaikan latihan atau kuis:
              </p>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-amber-500/20">
                  <span className="font-medium text-[#263B35] dark:text-slate-200">
                    Selesaikan Tantangan Koding Baru
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +10 Coins
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-amber-500/20">
                  <span className="font-medium text-[#263B35] dark:text-slate-200">
                    Lulus Kuis Modul Pembelajaran (≥70%)
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +25 Coins
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('learning-paths')}
                className="w-full mt-2 py-2.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold transition flex items-center justify-center gap-2"
              >
                Mulai Kumpulkan Koin di Materi <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB B: SHOP CATALOG */}
      {activeTab === 'shop' && (
        <div className="space-y-6">
          {/* Shop Controls: Category Pills & Search */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 p-4 rounded-3xl shadow-xs">
            {/* Category pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                    selectedCategory === cat.id
                      ? 'bg-[#263B35] text-[#F7F1E5] dark:bg-[#20B8A6] dark:text-[#111827] shadow-xs'
                      : 'bg-[#F7F1E5] dark:bg-slate-800 text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/30'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-[#605043] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari aksesoris..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/50 dark:border-slate-700 text-xs text-[#263B35] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#78977A]"
              />
            </div>
          </div>

          {/* Catalog Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {filteredCatalog.map((item) => {
              const isOwned = ownedItemIds.has(item.id);
              const isEquipped = equippedItemIds.has(item.id);
              const canAfford = wallet.balance >= item.price;

              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-5 shadow-xs hover:shadow-md transition flex flex-col justify-between space-y-4 group"
                >
                  <div className="space-y-3">
                    {/* Item Thumbnail */}
                    <div className="w-full h-36 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/80 border border-[#D8B995]/30 dark:border-slate-700/60 flex items-center justify-center p-2 relative overflow-hidden group-hover:scale-[1.02] transition-transform">
                      {item.slot === 'skin' ? (
                        <CapybaraMascot
                          size="lg"
                          activeSkin={item.assetReference}
                          interactive={false}
                        />
                      ) : (
                        <CapybaraMascot
                          size="lg"
                          overrideItemRefs={[item.assetReference]}
                          interactive={false}
                        />
                      )}

                      {/* Owned Badge */}
                      {isOwned && (
                        <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold flex items-center gap-1">
                          <Check className="w-3 h-3" /> Milikmu
                        </span>
                      )}
                    </div>

                    {/* Metadata */}
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[#605043] dark:text-slate-400">
                          {item.category}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${getRarityBadge(
                            item.rarity
                          )}`}
                        >
                          {item.rarity}
                        </span>
                      </div>
                      <h4 className="font-extrabold text-[#263B35] dark:text-white text-sm">
                        {item.name}
                      </h4>
                      <p className="text-xs text-[#605043] dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  {/* Price & Action Button */}
                  <div className="pt-3 border-t border-[#D8B995]/30 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="font-mono font-bold text-amber-700 dark:text-amber-400 text-sm flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" />
                      <span>{item.price}</span>
                      <span className="text-[10px] font-normal text-[#605043] dark:text-slate-400">
                        Coins
                      </span>
                    </div>

                    {isOwned ? (
                      <button
                        type="button"
                        onClick={() => handleToggleEquip(item)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                          isEquipped
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/60 text-[#263B35] dark:text-slate-200 hover:border-[#78977A]'
                        }`}
                      >
                        {isEquipped ? 'Lepas' : 'Pasang'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setBuyTargetAccessory(item)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                          canAfford
                            ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500 hover:bg-slate-300'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Beli</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB C: WARDROBE / INVENTORY */}
      {activeTab === 'wardrobe' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 p-5 rounded-3xl">
            <div>
              <h3 className="text-lg font-extrabold text-[#263B35] dark:text-white">
                Lemari Aksesoris Rara
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400">
                Koleksi aksesoris milikmu. Pasang, padu-padankan, atau ganti sesuka hati kapan aja!
              </p>
            </div>
            {equippedList.length > 0 && (
              <button
                type="button"
                onClick={handleUnequipAll}
                className="px-4 py-2 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 transition"
              >
                Lepas Semua Aksesoris
              </button>
            )}
          </div>

          {inventory.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl space-y-3">
              <div className="w-16 h-16 rounded-full bg-[#78977A]/15 text-[#78977A] flex items-center justify-center mx-auto">
                <Shirt className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-[#263B35] dark:text-white">
                Lemarimu Masih Kosong Nih
              </h4>
              <p className="text-xs text-[#605043] dark:text-slate-400 max-w-sm mx-auto">
                Kamu belum punya aksesoris. Yuk kerjain tantangan koding atau kuis buat ngumpulin koin, terus beliin topi atau pakaian pertamamu di toko!
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('shop')}
                className="px-4 py-2 rounded-2xl bg-[#263B35] text-[#F7F1E5] dark:bg-[#20B8A6] dark:text-[#111827] text-xs font-bold transition inline-flex items-center gap-1.5"
              >
                Yuk Beli Aksesoris di Toko →
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {inventory.map((item) => {
                const isEquipped = equippedItemIds.has(item.id);

                return (
                  <div
                    key={item.id}
                    className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-xs transition flex flex-col justify-between space-y-3 ${
                      isEquipped
                        ? 'border-[#78977A] dark:border-[#20B8A6] ring-2 ring-[#78977A]/20'
                        : 'border-[#D8B995]/50 dark:border-slate-800 hover:border-[#78977A]/50'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="w-full h-32 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/80 border border-[#D8B995]/30 flex items-center justify-center p-2 relative">
                        {item.slot === 'skin' ? (
                          <CapybaraMascot
                            size="md"
                            activeSkin={item.assetReference}
                            interactive={false}
                          />
                        ) : (
                          <CapybaraMascot
                            size="md"
                            overrideItemRefs={[item.assetReference]}
                            interactive={false}
                          />
                        )}
                        {isEquipped && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#78977A] text-white text-[10px] font-mono font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Terpasang
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-[10px] uppercase font-mono text-[#605043] dark:text-slate-400">
                          Slot: {item.slot}
                        </div>
                        <h4 className="font-extrabold text-[#263B35] dark:text-white text-sm">
                          {item.name}
                        </h4>
                        <p className="text-xs text-[#605043] dark:text-slate-400 mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleEquip(item)}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                        isEquipped
                          ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100'
                          : 'bg-[#263B35] text-[#F7F1E5] hover:bg-[#1A2824] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827]'
                      }`}
                    >
                      {isEquipped ? 'Lepas dari Rara' : 'Pasang ke Rara'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB D: TRANSACTION AUDIT LOG */}
      {activeTab === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/50 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-[#263B35] dark:text-white">
                Catatan Riwayat Koin
              </h3>
              <p className="text-xs text-[#605043] dark:text-slate-400">
                Rekap semua koin yang kamu peroleh dari belajar dan yang kamu belanjakan di toko.
              </p>
            </div>
            <div className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400">
              Total Saldo: {wallet.balance} Coins
            </div>
          </div>

          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#605043] dark:text-slate-400">
              Belum ada riwayat koin. Yuk kerjain tantangan koding atau kuis pertama buat dapetin koin!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8B995]/30 dark:border-slate-800 text-[11px] font-mono uppercase tracking-wider text-[#605043] dark:text-slate-400">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Aktivitas</th>
                    <th className="py-3 px-4">Keterangan</th>
                    <th className="py-3 px-4 text-right">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 text-[#605043] dark:text-slate-400 font-mono whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full bg-[#78977A]/15 text-[#547356] dark:text-[#9BB89D] font-mono text-[10px]">
                          {tx.transactionType}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[#263B35] dark:text-slate-200">
                        {tx.description}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap ${
                          tx.amount > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.amount > 0 ? `+${tx.amount}` : tx.amount} Coins
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Edit Profile Modal */}
      <EditProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        profile={profile}
        inventory={inventory}
        onSave={handleSaveProfile}
        onResetAppearance={handleResetAppearance}
        onGoToShopSkin={() => {
          setIsEditProfileOpen(false);
          setActiveTab('shop');
          setSelectedCategory('Variasi Warna');
        }}
      />

      {/* Buy Accessory Modal */}
      <BuyAccessoryModal
        isOpen={!!buyTargetAccessory}
        onClose={() => setBuyTargetAccessory(null)}
        accessory={buyTargetAccessory}
        currentBalance={wallet.balance}
        onConfirmBuy={handleConfirmBuy}
        onNavigateToEarn={() => {
          setBuyTargetAccessory(null);
          onNavigate('learning-paths');
        }}
      />
    </div>
  );
}
