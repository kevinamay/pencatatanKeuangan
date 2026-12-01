"use client";

import React, { useState, useEffect } from "react";
import { X, HandCoins, ArrowDownLeft, ArrowUpRight, User, Calendar, FileText } from "lucide-react";
import { DebtItem, DebtType } from "@/types/finance";
import { FinanceStorage } from "@/lib/storage";

interface DebtModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingDebt?: DebtItem | null;
  defaultType?: DebtType;
  existingNames?: string[];
}

export const DebtModal: React.FC<DebtModalProps> = ({
  isOpen,
  onClose,
  editingDebt = null,
  defaultType = "receivable",
  existingNames = [],
}) => {
  const [type, setType] = useState<DebtType>(defaultType);
  const [personName, setPersonName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingDebt) {
      setType(editingDebt.type);
      setPersonName(editingDebt.personName);
      setAmountInput(String(editingDebt.amount));
      setDate(editingDebt.date || new Date().toISOString().split("T")[0]);
      setNote(editingDebt.note || "");
    } else {
      setType(defaultType);
      setPersonName("");
      setAmountInput("");
      setDate(new Date().toISOString().split("T")[0]);
      setNote("");
    }
  }, [isOpen, editingDebt, defaultType]);

  if (!isOpen) return null;

  const parseAmount = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, "");
    return cleaned ? parseInt(cleaned, 10) : 0;
  };

  const formattedDisplay = (val: string) => {
    const num = parseAmount(val);
    return num > 0 ? num.toLocaleString("id-ID") : "";
  };

  const handleQuickAddAmount = (delta: number) => {
    const current = parseAmount(amountInput);
    setAmountInput(String(current + delta));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseAmount(amountInput);
    if (!personName.trim() || numericAmount <= 0) return;

    setIsSubmitting(true);
    try {
      if (editingDebt) {
        await FinanceStorage.updateDebt(editingDebt.id, {
          type,
          personName: personName.trim(),
          amount: numericAmount,
          date,
          note: note.trim() || undefined,
        });
      } else {
        await FinanceStorage.addDebt({
          type,
          personName: personName.trim(),
          amount: numericAmount,
          date,
          note: note.trim() || undefined,
        });
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const uniqueNames = Array.from(new Set(existingNames.filter(Boolean))).sort();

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
          <div className="w-11 h-11 rounded-2xl bg-[#854D0E]/10 flex items-center justify-center text-[#854D0E] shrink-0 border border-[#854D0E]/20">
            <HandCoins className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-stone-900 leading-tight">
              {editingDebt ? "Edit Catatan Hutang / Piutang" : "Catat Hutang / Piutang Baru"}
            </h3>
            <p className="text-xs text-stone-500">
              Tersimpan otomatis di buku catatan mandiri & Firebase Cloud
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Pilihan Jenis: Piutang vs Hutang */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-stone-200/60 rounded-2xl border border-[#E8E2D8]">
            <button
              type="button"
              onClick={() => setType("receivable")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                type === "receivable"
                  ? "bg-white text-emerald-800 shadow-xs border border-emerald-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="flex items-center gap-1">
                <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
                <span>Piutang</span>
              </span>
              <span className="text-[10px] font-medium text-stone-500">
                Orang hutang ke kita
              </span>
            </button>

            <button
              type="button"
              onClick={() => setType("payable")}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                type === "payable"
                  ? "bg-white text-rose-800 shadow-xs border border-rose-200"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span className="flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" />
                <span>Hutang</span>
              </span>
              <span className="text-[10px] font-medium text-stone-500">
                Kita hutang ke orang
              </span>
            </button>
          </div>

          {/* Nama Orang / Pihak */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>{type === "receivable" ? "Nama Peminjam (Orang Lain)" : "Nama Pemberi Pinjaman"}</span>
            </label>
            <input
              type="text"
              required
              list="debt-person-suggestions"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder={type === "receivable" ? "Misal: Budi, Andi, Rekan Kantor..." : "Misal: Kakak, Rina, Warung Bu Siti..."}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-sm font-semibold text-stone-900 outline-none focus:border-[#854D0E] transition"
            />
            {uniqueNames.length > 0 && (
              <datalist id="debt-person-suggestions">
                {uniqueNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            )}
          </div>

          {/* Nominal */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700">Nominal (Rp)</label>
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
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[25000, 50000, 100000, 500000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAddAmount(val)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E8E2D8] text-[11px] font-bold text-stone-600 hover:text-[#854D0E] transition cursor-pointer"
                >
                  +{val >= 1000000 ? `${val / 1000000}jt` : `${val / 1000}rb`}
                </button>
              ))}
            </div>
          </div>

          {/* Tanggal */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Tanggal Pencatatan</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-bold text-stone-800 outline-none focus:border-[#854D0E] transition"
            />
          </div>

          {/* Keterangan */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Keterangan / Keperluan (Opsional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Talangan makan siang, pinjam uang bensin..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-xs font-medium text-stone-800 outline-none focus:border-[#854D0E] transition"
            />
          </div>

          {/* Tombol Aksi */}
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
              disabled={isSubmitting || !personName.trim() || parseAmount(amountInput) <= 0}
              className="flex-[2] py-2.5 px-4 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-sm active:scale-95 transition cursor-pointer disabled:opacity-50"
            >
              {isSubmitting
                ? "Menyimpan..."
                : editingDebt
                ? "Simpan Perubahan"
                : type === "receivable"
                ? "Simpan Catatan Piutang"
                : "Simpan Catatan Hutang"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
