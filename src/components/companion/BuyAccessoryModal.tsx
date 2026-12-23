import React, { useState } from 'react';
import { X, ShoppingBag, Coins, AlertCircle, Check } from 'lucide-react';
import { AccessoryItem } from '../../types';
import { CapybaraMascot } from '../common/CapybaraMascot';
import { playRaraVoice } from '../../lib/rara-voice';

interface BuyAccessoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  accessory: AccessoryItem | null;
  currentBalance: number;
  onConfirmBuy: (accessoryId: string) => Promise<boolean | void>;
  onNavigateToEarn?: () => void;
}

export function BuyAccessoryModal({
  isOpen,
  onClose,
  accessory,
  currentBalance,
  onConfirmBuy,
  onNavigateToEarn,
}: BuyAccessoryModalProps) {
  const [buying, setBuying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !accessory) return null;

  const canAfford = currentBalance >= accessory.price;
  const remaining = currentBalance - accessory.price;

  const handleBuy = async () => {
    if (!canAfford) {
      setErrorMsg('Koinmu belum cukup nih buat bawa pulang aksesoris ini.');
      return;
    }

    setBuying(true);
    setErrorMsg(null);
    try {
      const outcome = await onConfirmBuy(accessory.id);
      if (outcome === false) {
        setErrorMsg('Pembelian belum berhasil, yuk coba lagi.');
        return;
      }
      playRaraVoice('celebrate');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Pembelian belum berhasil, yuk coba lagi.');
    } finally {
      setBuying(false);
    }
  };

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#D8B995]/30 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <h3 className="text-lg font-extrabold text-[#263B35] dark:text-white">
              Beli Aksesoris
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-[#605043] hover:text-[#263B35] hover:bg-[#D8B995]/20 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Item Preview */}
        <div className="flex flex-col items-center p-4 rounded-2xl bg-[#F7F1E5] dark:bg-slate-800/80 border border-[#D8B995]/40 dark:border-slate-700 text-center space-y-3">
          <div className="w-28 h-28 flex items-center justify-center bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-[#D8B995]/30 shadow-xs">
            {accessory.slot === 'skin' ? (
              <CapybaraMascot
                size="md"
                activeSkin={accessory.assetReference}
                interactive={false}
              />
            ) : (
              <CapybaraMascot
                size="md"
                overrideItemRefs={[accessory.assetReference]}
                interactive={false}
              />
            )}
          </div>

          <div>
            <div className="flex items-center justify-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-mono font-bold tracking-wider px-2 py-0.5 rounded-full bg-[#78977A]/15 text-[#547356] dark:text-[#9BB89D]">
                {accessory.category}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getRarityBadge(
                  accessory.rarity
                )}`}
              >
                {accessory.rarity}
              </span>
            </div>
            <h4 className="text-base font-bold text-[#263B35] dark:text-white">
              {accessory.name}
            </h4>
            <p className="text-xs text-[#605043] dark:text-slate-400 max-w-xs mt-1">
              {accessory.description}
            </p>
          </div>
        </div>

        {/* Cost Breakdown */}
        <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs">
          <div className="flex items-center justify-between text-[#605043] dark:text-slate-400">
            <span>Saldo Koin Saat Ini:</span>
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
              {currentBalance} Coins
            </span>
          </div>
          <div className="flex items-center justify-between text-[#605043] dark:text-slate-400">
            <span>Harga Aksesoris:</span>
            <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
              - {accessory.price} Coins
            </span>
          </div>
          <div className="border-t border-slate-200 dark:border-slate-700 pt-2 flex items-center justify-between font-bold text-[#263B35] dark:text-white">
            <span>Sisa Saldo Setelah Beli:</span>
            <span
              className={`font-mono ${
                canAfford ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {canAfford ? `${remaining} Coins` : 'Kurang Koin'}
            </span>
          </div>
        </div>

        {!canAfford && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 text-xs space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" /> Mau Kumpulin Koin Lagi?
            </div>
            <ul className="list-disc list-inside text-[11px] space-y-0.5 text-amber-800 dark:text-amber-300/90">
              <li>Selesaikan tantangan koding baru (+10 Koin per soal)</li>
              <li>Lulus kuis modul pembelajaran (+25 Koin)</li>
            </ul>
            {onNavigateToEarn && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToEarn();
                }}
                className="mt-2 text-xs font-bold text-[#263B35] dark:text-white underline hover:no-underline"
              >
                Yuk Cari Koin di Materi Sekarang →
              </button>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={buying}
            className="px-4 py-2 rounded-2xl border border-[#D8B995]/60 dark:border-slate-700 text-xs font-semibold text-[#605043] dark:text-slate-300 hover:bg-[#D8B995]/20 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleBuy}
            disabled={!canAfford || buying}
            className={`px-5 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-2 shadow-md ${
              canAfford
                ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20'
                : 'bg-slate-300 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {buying ? (
              'Memproses...'
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" />
                Beli ({accessory.price} Coins)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
