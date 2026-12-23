"use client";

import React from "react";
import { WalletId } from "@/types/finance";

export const WALLET_OPTIONS: Array<{ id: WalletId; label: string }> = [
  { id: "makan", label: "🍽️ Makan" },
  { id: "keseharian", label: "🛍️ Keseharian" },
  { id: "investasi", label: "📈 Investasi" },
];

interface WalletPickerProps {
  value: WalletId;
  onChange: (walletId: WalletId) => void;
  helperText?: string;
}

export const WalletPicker: React.FC<WalletPickerProps> = ({
  value,
  onChange,
  helperText,
}) => {
  return (
    <div className="p-3 bg-[#FFF0F0] rounded-2xl border border-[#FFD9D9] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-bold text-slate-800">
          Potong dari Dompet
        </label>
        {helperText && (
          <span className="text-[10px] font-medium text-slate-500">
            {helperText}
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {WALLET_OPTIONS.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => onChange(w.id)}
            className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
              value === w.id
                ? "bg-[#8B0000] text-white shadow-xs"
                : "bg-white text-slate-700 border border-[#FFD9D9] hover:text-[#8B0000]"
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>
    </div>
  );
};
