import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Coins,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  AlertCircle,
  Eye,
  EyeOff,
  History,
  Sliders,
  Save,
} from 'lucide-react';
import { api } from '../../lib/api-client';
import { AccessoryItem, RewardConfig, CoinTransaction } from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';

export function AdminShopManager() {
  const [catalog, setCatalog] = useState<AccessoryItem[]>([]);
  const [rewards, setRewards] = useState<RewardConfig>({
    welcomeBonus: 50,
    quizCorrectFirstTime: 10,
    moduleCompletionBonus: 25,
    codingChallengeBonus: 15,
    updatedAt: new Date().toISOString(),
  });
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'catalog' | 'rewards' | 'audit'>('catalog');

  // New Accessory Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AccessoryItem | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'Topi',
    slot: 'head' as any,
    price: 50,
    assetReference: 'hat_beanie',
    rarity: 'COMMON' as any,
    isActive: true,
  });

  // Reward Form state
  const [savingRewards, setSavingRewards] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotification = (text: string, type: 'success' | 'error' = 'success') => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 3000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [catRes, rewRes, txRes] = await Promise.all([
        api.getAdminShopCatalog(),
        api.getAdminRewardConfig(),
        api.getAdminCoinTransactions(),
      ]);
      setCatalog(Array.isArray(catRes) ? catRes : (catRes?.catalog || []));
      setRewards(rewRes);
      setTransactions(Array.isArray(txRes) ? txRes : (txRes?.transactions || []));
    } catch (err: any) {
      showNotification(err.message || 'Gagal memuat data toko admin.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleActive = async (item: AccessoryItem) => {
    try {
      const res = await api.updateAdminAccessory(item.id, { isActive: !item.isActive });
      const updated = res.accessory || res;
      setCatalog((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      showNotification(`Status aksesoris "${item.name}" berhasil diubah.`);
    } catch (err: any) {
      showNotification('Gagal mengubah status aksesoris.', 'error');
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    try {
      await api.deleteAdminAccessory(id);
      setCatalog((prev) => prev.filter((i) => i.id !== id));
      showNotification(`Aksesoris "${name}" berhasil dihapus.`);
    } catch (err: any) {
      showNotification('Gagal menghapus aksesoris.', 'error');
    }
  };

  const handleSaveAccessory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingItem) {
        const res = await api.updateAdminAccessory(editingItem.id, formData);
        const updated = res.accessory || res;
        setCatalog((prev) => prev.map((i) => (i.id === editingItem.id ? updated : i)));
        showNotification('Aksesoris berhasil diperbarui.');
      } else {
        const res = await api.createAdminAccessory(formData);
        const created = res.accessory || res;
        setCatalog((prev) => [created, ...prev]);
        showNotification('Aksesoris baru berhasil ditambahkan.');
      }
      setIsAddModalOpen(false);
      setEditingItem(null);
    } catch (err: any) {
      showNotification(err.message || 'Gagal menyimpan aksesoris.', 'error');
    }
  };

  const handleSaveRewards = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRewards(true);
    try {
      const updated = await api.updateAdminRewardConfig(rewards);
      setRewards(updated);
      showNotification('Aturan hadiah koin berhasil disimpan.');
    } catch (err: any) {
      showNotification('Gagal menyimpan aturan koin.', 'error');
    } finally {
      setSavingRewards(false);
    }
  };

  const openEditModal = (item: AccessoryItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      description: item.description,
      category: item.category,
      slot: item.slot,
      price: item.price,
      assetReference: item.assetReference,
      rarity: item.rarity,
      isActive: item.isActive,
    });
    setIsAddModalOpen(true);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      description: '',
      category: 'Topi',
      slot: 'head',
      price: 50,
      assetReference: 'hat_beanie',
      rarity: 'COMMON',
      isActive: true,
    });
    setIsAddModalOpen(true);
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-[#605043] dark:text-slate-400">
        Memuat manajemen toko & hadiah Rara...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {notification && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 ${
            notification.type === 'success'
              ? 'bg-[#78977A]/15 border border-[#78977A]/40 text-[#263B35] dark:text-emerald-300'
              : 'bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notification.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600" />
          )}
          <span>{notification.text}</span>
        </div>
      )}

      {/* Sub tabs */}
      <div className="flex items-center justify-between border-b border-[#D8B995]/30 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              subTab === 'catalog'
                ? 'bg-[#8B654A] text-white shadow-xs'
                : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Katalog Toko ({catalog.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rewards')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              subTab === 'rewards'
                ? 'bg-[#8B654A] text-white shadow-xs'
                : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Konfigurasi Hadiah Koin</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
              subTab === 'audit'
                ? 'bg-[#8B654A] text-white shadow-xs'
                : 'text-[#605043] dark:text-slate-400 hover:bg-[#D8B995]/20'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Audit Log Transaksi ({transactions.length})</span>
          </button>
        </div>

        {subTab === 'catalog' && (
          <button
            type="button"
            onClick={openAddModal}
            className="px-3.5 py-1.5 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white dark:bg-[#20B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Aksesoris</span>
          </button>
        )}
      </div>

      {/* SUBTAB 1: CATALOG MANAGEMENT */}
      {subTab === 'catalog' && (
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F1E5]/70 dark:bg-slate-800/80 border-b border-[#D8B995]/30 dark:border-slate-700 text-[#605043] dark:text-slate-400 font-mono uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Kategori / Slot</th>
                  <th className="py-3 px-4">Kelangkaan</th>
                  <th className="py-3 px-4 text-right">Harga (Coins)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800">
                {catalog.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 border border-[#D8B995]/30 flex items-center justify-center p-1 shrink-0">
                          {item.slot === 'skin' ? (
                            <CapybaraMascot size="xs" activeSkin={item.assetReference} interactive={false} />
                          ) : (
                            <CapybaraMascot size="xs" overrideItemRefs={[item.assetReference]} interactive={false} />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-[#263B35] dark:text-white">{item.name}</div>
                          <div className="text-[10px] text-[#605043] dark:text-slate-400 truncate max-w-xs">
                            {item.description}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[#263B35] dark:text-slate-300 block">{item.category}</span>
                      <span className="text-[10px] text-[#8B654A] dark:text-slate-500 font-mono">slot: {item.slot}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#D8B995]/60 bg-white dark:bg-slate-800">
                        {item.rarity}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-amber-700 dark:text-amber-400">
                      {item.price} Coins
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                          item.isActive
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {item.isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{item.isActive ? 'Aktif' : 'Nonaktif'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="p-1.5 rounded-lg text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-400 dark:hover:text-white"
                          title="Edit Aksesoris"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id, item.name)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          title="Hapus Aksesoris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: REWARD CONFIGURATION */}
      {subTab === 'rewards' && (
        <div className="max-w-2xl bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h3 className="text-lg font-extrabold text-[#263B35] dark:text-white">
              Konfigurasi Hadiah Koin Otomatis
            </h3>
            <p className="text-xs text-[#605043] dark:text-slate-400 mt-1">
              Tentukan besaran CodeCoins yang diberikan kepada siswa saat menyelesaikan aktivitas belajar.
            </p>
          </div>

          <form onSubmit={handleSaveRewards} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 block">
                Bonus Selamat Datang (Pendaftaran Akun Baru)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0"
                  max="1000"
                  value={rewards.welcomeBonus}
                  onChange={(e) => setRewards({ ...rewards, welcomeBonus: parseInt(e.target.value) || 0 })}
                  className="w-36 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-sm font-mono font-bold"
                />
                <span className="text-xs text-[#605043] dark:text-slate-400">Coins</span>
              </div>
              <p className="text-[11px] text-[#605043] dark:text-slate-500">
                Diberikan otomatis satu kali saat siswa pertama kali membuka dompet koin.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 block">
                Bonus Jawaban Benar Pertama Kali (Latihan / Kuis)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={rewards.quizCorrectFirstTime ?? (rewards as any).challengeBonus ?? 10}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 0;
                    setRewards({ ...rewards, quizCorrectFirstTime: val, challengeBonus: val } as any);
                  }}
                  className="w-36 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-sm font-mono font-bold"
                />
                <span className="text-xs text-[#605043] dark:text-slate-400">Coins</span>
              </div>
              <p className="text-[11px] text-[#605043] dark:text-slate-500">
                Diberikan saat siswa berhasil menjawab soal latihan pertama kali (dicegah double farming).
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-[#605043] dark:text-slate-300 block">
                Bonus Kelulusan Kuis Modul Pembelajaran
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={rewards.moduleCompletionBonus ?? (rewards as any).modulePassBonus ?? 25}
                  onChange={(e) => {
                    const val = parseInt(e.target.value) || 0;
                    setRewards({ ...rewards, moduleCompletionBonus: val, modulePassBonus: val } as any);
                  }}
                  className="w-36 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 dark:border-slate-700 text-sm font-mono font-bold"
                />
                <span className="text-xs text-[#605043] dark:text-slate-400">Coins</span>
              </div>
              <p className="text-[11px] text-[#605043] dark:text-slate-500">
                Diberikan ketika siswa mencapai nilai passing score modul pembelajaran pertama kali.
              </p>
            </div>

            <div className="pt-4 border-t border-[#D8B995]/30 dark:border-slate-800">
              <button
                type="submit"
                disabled={savingRewards}
                className="px-5 py-2.5 rounded-2xl bg-[#263B35] hover:bg-[#1A2824] text-white dark:bg-[#20B8A6] dark:text-[#111827] text-xs font-bold transition flex items-center gap-2 shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>{savingRewards ? 'Menyimpan...' : 'Simpan Konfigurasi Hadiah'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBTAB 3: AUDIT LOG */}
      {subTab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-[#D8B995]/40 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="p-4 border-b border-[#D8B995]/30 dark:border-slate-800 flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#263B35] dark:text-white">
              Log Transaksi Koin Seluruh Siswa
            </h4>
            <span className="text-xs text-[#605043] dark:text-slate-400 font-mono">
              Total {transactions.length} baris tercatat
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F1E5]/70 dark:bg-slate-800/80 border-b border-[#D8B995]/30 dark:border-slate-700 text-[#605043] dark:text-slate-400 font-mono uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">ID Siswa</th>
                  <th className="py-3 px-4">Aktivitas</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4 text-right">Perubahan Koin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8B995]/20 dark:divide-slate-800">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F7F1E5]/40 dark:hover:bg-slate-800/50">
                    <td className="py-3 px-4 text-[#605043] dark:text-slate-400 font-mono whitespace-nowrap">
                      {new Date(tx.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#263B35] dark:text-slate-300">
                      {tx.userId}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-[#78977A]/15 text-[#547356] dark:text-[#9BB89D] text-[10px] font-mono">
                        {tx.transactionType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#263B35] dark:text-slate-300">
                      {tx.description}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap ${
                        tx.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount} Coins
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Accessory Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-[#D8B995]/30 pb-3">
              <h3 className="font-extrabold text-lg text-[#263B35] dark:text-white">
                {editingItem ? 'Edit Aksesoris' : 'Tambah Aksesoris Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-xl text-[#605043] hover:text-[#263B35]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Live Preview on Capybara */}
            <div className="flex items-center gap-4 p-3.5 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/80 border border-[#D8B995]/40 dark:border-slate-700">
              <div className="w-20 h-20 bg-white dark:bg-slate-900 rounded-xl border border-[#D8B995]/30 flex items-center justify-center p-1 shrink-0 shadow-xs">
                {formData.slot === 'skin' ? (
                  <CapybaraMascot size="sm" activeSkin={formData.assetReference} interactive={false} />
                ) : (
                  <CapybaraMascot size="sm" overrideItemRefs={[formData.assetReference]} interactive={false} />
                )}
              </div>
              <div className="text-xs">
                <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-[#78977A]">
                  Pratinjau Rara
                </span>
                <div className="font-bold text-[#263B35] dark:text-white mt-0.5">
                  {formData.name || 'Nama Aksesoris'}
                </div>
                <div className="text-[11px] text-[#605043] dark:text-slate-400 mt-0.5">
                  Slot: <span className="font-mono font-semibold">{formData.slot}</span> • {formData.price} Coins • {formData.rarity}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveAccessory} className="space-y-4">
              <div>
                <label className="text-xs font-bold block mb-1">Nama Aksesoris</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Contoh: Topi Programmer Klasik"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-bold block mb-1">Deskripsi</label>
                <textarea
                  required
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Jelaskan aksesoris ini untuk menarik minat siswa..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Kategori</label>
                  <select
                    value={formData.category}
                    onChange={(e) => {
                      const cat = e.target.value;
                      let slot = 'head';
                      let defaultAsset = 'hat_beanie';
                      if (cat === 'Kacamata') { slot = 'eyewear'; defaultAsset = 'glasses_dev'; }
                      else if (cat === 'Pakaian') { slot = 'outfit'; defaultAsset = 'outfit_hoodie'; }
                      else if (cat === 'Tas') { slot = 'back'; defaultAsset = 'bag_backpack'; }
                      else if (cat === 'Aksesoris Tambahan') { slot = 'hand'; defaultAsset = 'item_headphones'; }
                      else if (cat === 'Variasi Warna') { slot = 'skin'; defaultAsset = 'skin_golden'; }
                      setFormData({ ...formData, category: cat, slot: slot as any, assetReference: defaultAsset });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs"
                  >
                    <option value="Topi">Topi</option>
                    <option value="Kacamata">Kacamata</option>
                    <option value="Pakaian">Pakaian</option>
                    <option value="Tas">Tas</option>
                    <option value="Aksesoris Tambahan">Aksesoris Tambahan</option>
                    <option value="Variasi Warna">Variasi Warna</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">Kelangkaan</label>
                  <select
                    value={formData.rarity}
                    onChange={(e) => setFormData({ ...formData, rarity: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs"
                  >
                    <option value="COMMON">COMMON</option>
                    <option value="RARE">RARE</option>
                    <option value="EPIC">EPIC</option>
                    <option value="LEGENDARY">LEGENDARY</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Harga (CodeCoins)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold block mb-1">Asset Reference</label>
                  <input
                    type="text"
                    required
                    value={formData.assetReference}
                    onChange={(e) => setFormData({ ...formData, assetReference: e.target.value })}
                    placeholder="Contoh: hat_beanie, outfit_hoodie"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#D8B995]/60 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Asset Reference Quick Presets */}
              <div className="space-y-1">
                <span className="text-[10px] text-[#605043] dark:text-slate-400 font-mono">
                  Pilihan Aset Cepat Sesuai Kategori:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {formData.slot === 'head' && [
                    { id: 'hat_beanie', label: 'Beanie' },
                    { id: 'hat_bucket', label: 'Bucket' },
                    { id: 'hat_graduation', label: 'Wisuda' },
                    { id: 'hat_explorer', label: 'Petualang' },
                    { id: 'hat_sprout_leaf', label: 'Daun Tunas' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {formData.slot === 'eyewear' && [
                    { id: 'glasses_dev', label: 'Kacamata Dev' },
                    { id: 'glasses_cool', label: 'Kacamata Hitam' },
                    { id: 'glasses_round', label: 'Kacamata Bundar' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {formData.slot === 'outfit' && [
                    { id: 'outfit_hoodie', label: 'Hoodie' },
                    { id: 'outfit_jacket', label: 'Jaket Bomber' },
                    { id: 'outfit_sweater', label: 'Sweater Cozy' },
                    { id: 'outfit_scientist', label: 'Jas Ilmuwan' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {formData.slot === 'back' && [
                    { id: 'bag_backpack', label: 'Tas Ransel' },
                    { id: 'bag_laptop', label: 'Tas Laptop' },
                    { id: 'bag_explorer', label: 'Tempat Minum' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {formData.slot === 'hand' && [
                    { id: 'item_headphones', label: 'Headphone' },
                    { id: 'item_coffee_mug', label: 'Mug Kopi' },
                    { id: 'item_js_book', label: 'Buku JS' },
                    { id: 'item_code_pin', label: 'Pin Tag' },
                    { id: 'item_trophy', label: 'Trofi Emas' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}

                  {formData.slot === 'skin' && [
                    { id: 'skin_golden', label: 'Golden' },
                    { id: 'skin_mocha', label: 'Mocha' },
                    { id: 'skin_matcha', label: 'Matcha' },
                    { id: 'skin_albino', label: 'Albino' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, assetReference: p.id })}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-mono border ${
                        formData.assetReference === p.id
                          ? 'bg-[#78977A] text-white border-[#78977A]'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#D8B995]/30">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#D8B995] text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-white text-xs font-bold"
                >
                  Simpan Aksesoris
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
