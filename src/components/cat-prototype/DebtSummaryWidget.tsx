"use client";

import React, { useState } from "react";
import { Plus, ArrowRight, ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import { DebtItem } from "@/types/finance";
import { formatRupiah } from "@/lib/storage";
import { DebtModal } from "./DebtModal";

interface DebtSummaryWidgetProps {
  debts: DebtItem[];
  onNavigateToTab?: (tab: "dashboard" | "transactions" | "savings" | "report" | "planned" | "debts") => void;
  isBalanceHidden?: boolean;
}

export const DebtSummaryWidget: React.FC<DebtSummaryWidgetProps> = ({
  debts,
  onNavigateToTab,
  isBalanceHidden = false,
}) => {
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);

  const activeDebts = debts.filter((d) => !d.isSettled);
  const activeReceivables = activeDebts.filter((d) => d.type === "receivable");
  const activePayables = activeDebts.filter((d) => d.type === "payable");

  const totalReceivable = activeReceivables.reduce(
    (sum, d) => sum + Math.max(0, d.amount - (d.paidAmount || 0)),
    0
  );
  const totalPayable = activePayables.reduce(
    (sum, d) => sum + Math.max(0, d.amount - (d.paidAmount || 0)),
    0
  );
  const netPosition = totalReceivable - totalPayable;

  const existingNames = debts.map((d) => d.personName);

  return (
    <>
      <div className="rounded-3xl bg-white border border-[#E8E2D8] p-5 sm:p-6 shadow-2xs hover:shadow-sm transition-all space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-center text-lg">
              🤝
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-stone-900 tracking-tight">
                  Buku Hutang & Piutang
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF7F2] text-[#854D0E] border border-[#E8E2D8]">
                  {activeDebts.length} Aktif
                </span>
              </div>
              <p className="text-xs text-stone-400">
                Catatan mandiri lintas bulan — terpisah dari perhitungan saldo gaji bulanan.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsDebtModalOpen(true)}
              className="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Catat</span>
            </button>
            {onNavigateToTab && (
              <button
                type="button"
                onClick={() => onNavigateToTab("debts")}
                className="px-3.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 text-stone-700 font-bold text-xs border border-[#E8E2D8] active:scale-95 transition-all flex items-center gap-1 cursor-pointer"
              >
                <span>Kelola Semua</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#854D0E]" />
              </button>
            )}
          </div>
        </div>

        {/* 3 Summary Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {/* Piutang: Orang Lain Hutang ke Kita */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-900/70 uppercase tracking-wider">
                Piutang (Orang ke Kita)
              </span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
            </div>
            <span className="text-base font-black font-mono text-emerald-700 mt-1">
              {isBalanceHidden ? "Rp ••••••" : formatRupiah(totalReceivable)}
            </span>
            <span className="text-[10px] font-medium text-emerald-800/70 mt-2">
              {activeReceivables.length} catatan belum kembali
            </span>
          </div>

          {/* Hutang: Kita Hutang ke Orang Lain */}
          <div className="p-3.5 rounded-2xl bg-rose-50/50 border border-rose-200/70 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-rose-900/70 uppercase tracking-wider">
                Hutang (Kita ke Orang)
              </span>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
            </div>
            <span className="text-base font-black font-mono text-rose-700 mt-1">
              {isBalanceHidden ? "Rp ••••••" : formatRupiah(totalPayable)}
            </span>
            <span className="text-[10px] font-medium text-rose-800/70 mt-2">
              {activePayables.length} kewajiban belum lunas
            </span>
          </div>

          {/* Posisi Bersih */}
          <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
                Posisi Bersih (Net)
              </span>
              <Scale className="w-4 h-4 text-[#854D0E]" />
            </div>
            <span
              className={`text-base font-black font-mono mt-1 ${
                netPosition > 0
                  ? "text-emerald-700"
                  : netPosition < 0
                  ? "text-rose-600"
                  : "text-stone-800"
              }`}
            >
              {isBalanceHidden
                ? "Rp ••••••"
                : `${netPosition > 0 ? "+" : ""}${formatRupiah(netPosition)}`}
            </span>
            <span className="text-[10px] text-stone-500 mt-2">
              {netPosition > 0
                ? "Lebih banyak piutang masuk"
                : netPosition < 0
                ? "Lebih banyak kewajiban hutang"
                : "Seimbang / bebas hutang-piutang"}
            </span>
          </div>
        </div>
      </div>

      <DebtModal
        isOpen={isDebtModalOpen}
        onClose={() => setIsDebtModalOpen(false)}
        existingNames={existingNames}
      />
    </>
  );
};
