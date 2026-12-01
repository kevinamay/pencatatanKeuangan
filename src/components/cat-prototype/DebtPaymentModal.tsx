"use client";

import React, { useState, useEffect } from "react";
import { X, Coins, Calendar, FileText, CheckCircle2 } from "lucide-react";
import { DebtItem } from "@/types/finance";
import { FinanceStorage, formatRupiah } from "@/lib/storage";

interface DebtPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  debt: DebtItem | null;
}

export const DebtPaymentModal: React.FC<DebtPaymentModalProps> = ({
  isOpen,
  onClose,
  debt,
}) => {
  const [amountInput, setAmountInput] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const remaining = debt ? Math.max(0, debt.amount - (debt.paidAmount || 0)) : 0;

  useEffect(() => {
    if (!isOpen || !debt) return;
    setAmountInput(String(Math.max(0, debt.amount - (debt.paidAmount || 0))));
    setDate(new Date().toISOString().split("T")[0]);
    setNote("");
  }, [isOpen, debt]);

  if (!isOpen || !debt) return null;

  const parseAmount = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, "");
    return cleaned ? parseInt(cleaned, 10) : 0;
  };

  const formattedDisplay = (val: string) => {
    const num = parseAmount(val);
    return num > 0 ? num.toLocaleString("id-ID") : "";
  };

  const numericAmount = parseAmount(amountInput);
  const willSettle = numericAmount >= remaining && remaining > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) return;

    setIsSubmitting(true);
    try {
      await FinanceStorage.addDebtPayment(debt.id, {
        amount: numericAmount,
        date,
        note: note.trim() || undefined,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-md bg-[#FAF7F2] border border-[#E8E2D8] rounded-3xl p-5 sm:p-6 shadow-2xl relative my-auto space-y-5 text-stone-900">
        {/* Tombol Tutup */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 transition cursor-pointer"
          title="Tutup"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              debt.type === "receivable"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-stone-900 leading-tight">
              {debt.type === "receivable" ? "Catat Pembayaran Diterima" : "Catat Pembayaran Cicilan"}
            </h3>
            <p className="text-xs text-stone-500">
              {debt.type === "receivable" ? `Dari ${debt.personName}` : `Kepada ${debt.personName}`}
            </p>
          </div>
        </div>

        {/* Info Ringkas Sisa */}
        <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D8] grid grid-cols-3 gap-2 text-center">
          <div>
            <span className="text-[10px] font-bold uppercase text-stone-400 block">Pokok</span>
            <span className="text-xs font-black font-mono text-stone-800">{formatRupiah(debt.amount)}</span>
          </div>
          <div className="border-x border-[#E8E2D8]">
            <span className="text-[10px] font-bold uppercase text-stone-400 block">Terbayar</span>
            <span className="text-xs font-black font-mono text-emerald-700">{formatRupiah(debt.paidAmount || 0)}</span>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-stone-400 block">Sisa</span>
            <span className="text-xs font-black font-mono text-[#854D0E]">{formatRupiah(remaining)}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nominal Cicilan */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700">Nominal Pembayaran (Rp)</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-stone-400">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                required
                value={formattedDisplay(amountInput)}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-base font-black font-mono text-stone-900 outline-none focus:border-[#854D0E] transition"
              />
            </div>

            {/* Tombol Persentase Cepat */}
            {remaining > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAmountInput(String(Math.round(remaining * 0.25)))}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E8E2D8] text-[11px] font-bold text-stone-600 hover:text-[#854D0E] transition cursor-pointer"
                >
                  25%
                </button>
                <button
                  type="button"
                  onClick={() => setAmountInput(String(Math.round(remaining * 0.5)))}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E8E2D8] text-[11px] font-bold text-stone-600 hover:text-[#854D0E] transition cursor-pointer"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() => setAmountInput(String(remaining))}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-800 transition cursor-pointer"
                >
                  Lunasi Semua ({formatRupiah(remaining)})
                </button>
              </div>
            )}

            {willSettle && (
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Status otomatis menjadi Lunas setelah disimpan!</span>
              </div>
            )}
          </div>

          {/* Tanggal Pembayaran */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Tanggal Pembayaran</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-bold text-stone-800 outline-none focus:border-[#854D0E] transition"
            />
          </div>

          {/* Catatan Pembayaran */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Catatan Cicilan (Opsional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Transfer BCA, Cash, Cicilan ke-1..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-medium text-stone-800 outline-none focus:border-[#854D0E] transition"
            />
          </div>

          {/* Tombol Submit */}
          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-600 font-bold text-xs border border-[#E8E2D8] transition cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || numericAmount <= 0}
              className="flex-[2] py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-sm active:scale-95 transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? "Menyimpan..." : willSettle ? "Simpan & Tandai Lunas" : "Simpan Cicilan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
