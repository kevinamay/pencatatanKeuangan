"use client";

import React from "react";
import {
  Plus,
  ChevronDown,
  ChevronUp,
  Pencil,
  Check,
  X,
  LucideIcon,
} from "lucide-react";
import { WalletId } from "@/types/finance";
import { formatInputRupiah } from "@/lib/walletCalculations";

const WALLET_PALETTE: Record<
  WalletId,
  {
    iconBox: string;
    badge: string;
    highlightBox: string;
    editBtn: string;
    primaryText: string;
    limitDivider: string;
    limitLabel: string;
    barBorder: string;
    ctaBtn: string;
    inlineBorder: string;
    inlineLabel: string;
    inlineRp: string;
    inlineInputBg: string;
    inlineInputBorder: string;
    inlineInputFocus: string;
  }
> = {
  makan: {
    iconBox: "bg-amber-50 border-amber-200/90 text-amber-700",
    badge: "text-amber-700 bg-amber-50 border-amber-200/80",
    highlightBox: "bg-amber-50/50 border-amber-200/70",
    editBtn: "hover:bg-amber-100/70 border-amber-200 text-amber-900",
    primaryText: "text-amber-900",
    limitDivider: "border-amber-200/70",
    limitLabel: "text-amber-800/80",
    barBorder: "border-amber-200/60",
    ctaBtn: "bg-amber-700 hover:bg-amber-800",
    inlineBorder: "border-amber-300",
    inlineLabel: "text-amber-900",
    inlineRp: "text-amber-800",
    inlineInputBg: "bg-amber-50/40",
    inlineInputBorder: "border-amber-200",
    inlineInputFocus: "focus:border-amber-600",
  },
  keseharian: {
    iconBox: "bg-indigo-50 border-indigo-200/90 text-indigo-700",
    badge: "text-indigo-700 bg-indigo-50 border-indigo-200/80",
    highlightBox: "bg-indigo-50/50 border-indigo-200/70",
    editBtn: "hover:bg-indigo-100/70 border-indigo-200 text-indigo-900",
    primaryText: "text-indigo-950",
    limitDivider: "border-indigo-200/70",
    limitLabel: "text-indigo-800/80",
    barBorder: "border-indigo-200/60",
    ctaBtn: "bg-indigo-700 hover:bg-indigo-800",
    inlineBorder: "border-indigo-300",
    inlineLabel: "text-indigo-900",
    inlineRp: "text-indigo-800",
    inlineInputBg: "bg-indigo-50/40",
    inlineInputBorder: "border-indigo-200",
    inlineInputFocus: "focus:border-indigo-600",
  },
  investasi: {
    iconBox: "bg-emerald-50 border-emerald-200/90 text-emerald-700",
    badge: "text-emerald-700 bg-emerald-50 border-emerald-200/80",
    highlightBox: "bg-emerald-50/50 border-emerald-200/70",
    editBtn: "hover:bg-emerald-100/70 border-emerald-200 text-emerald-900",
    primaryText: "text-emerald-800",
    limitDivider: "border-emerald-200/70",
    limitLabel: "text-emerald-800/80",
    barBorder: "border-emerald-200/60",
    ctaBtn: "bg-emerald-700 hover:bg-emerald-800",
    inlineBorder: "border-emerald-300",
    inlineLabel: "text-emerald-900",
    inlineRp: "text-emerald-800",
    inlineInputBg: "bg-emerald-50/40",
    inlineInputBorder: "border-emerald-200",
    inlineInputFocus: "focus:border-emerald-600",
  },
};

export interface WalletCardProps {
  walletId: WalletId;
  badgeText: string;
  title: string;
  description: React.ReactNode;
  icon: LucideIcon;
  cardBg: string;
  cardBorder: string;
  textColor: string;
  isOverbudget?: boolean;

  // Status & 2-column highlight metrics
  statusLabel: string;
  statusBadgeClass: string;
  primaryLabel: string;
  primaryFormatted: string;
  primaryDanger?: boolean;
  limitLabel: string;
  limitFormatted: string;

  // Progress bar
  progressPercent: number;
  progressBarClass: string;
  progressLeftText: string;
  progressRightText: string;

  // Inline limit editor
  isEditingLimit: boolean;
  inlineLimitTitle: string;
  inlineLimitValue: string;
  isSavingInlineLimit: boolean;
  onStartEditLimit: () => void;
  onChangeInlineLimit: (val: string) => void;
  onSaveInlineLimit: () => void;
  onCancelInlineLimit: () => void;

  // Secondary insight slot (DailyCycleBox or Portfolio box)
  insightSlot: React.ReactNode;

  // Actions & expandable detail list
  ctaLabel: string;
  onCtaClick: () => void;
  detailsLabel: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
  detailsSlot: React.ReactNode;
}

export const WalletCard: React.FC<WalletCardProps> = ({
  walletId,
  badgeText,
  title,
  description,
  icon: Icon,
  cardBg,
  cardBorder,
  textColor,
  isOverbudget = false,
  statusLabel,
  statusBadgeClass,
  primaryLabel,
  primaryFormatted,
  primaryDanger = false,
  limitLabel,
  limitFormatted,
  progressPercent,
  progressBarClass,
  progressLeftText,
  progressRightText,
  isEditingLimit,
  inlineLimitTitle,
  inlineLimitValue,
  isSavingInlineLimit,
  onStartEditLimit,
  onChangeInlineLimit,
  onSaveInlineLimit,
  onCancelInlineLimit,
  insightSlot,
  ctaLabel,
  onCtaClick,
  detailsLabel,
  isExpanded,
  onToggleExpand,
  detailsSlot,
}) => {
  const p = WALLET_PALETTE[walletId];

  return (
    <div
      className="rounded-3xl border p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm transition-all"
      style={{
        backgroundColor: cardBg,
        borderColor: isOverbudget ? "#FECDD3" : cardBorder,
      }}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${p.iconBox}`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <span
              className={`text-[10px] font-black uppercase tracking-wider border px-2 py-0.5 rounded-full ${p.badge}`}
            >
              {badgeText}
            </span>
            <h2
              className="text-base sm:text-lg font-black mt-1 leading-tight"
              style={{ color: textColor }}
            >
              {title}
            </h2>
          </div>
        </div>

        <p className="text-xs text-stone-500 leading-relaxed">{description}</p>

        <div className={`p-3.5 rounded-2xl border space-y-3 ${p.highlightBox}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${statusBadgeClass}`}>
              {statusLabel}
            </span>

            {!isEditingLimit && (
              <button
                type="button"
                onClick={onStartEditLimit}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border text-[10px] font-bold transition cursor-pointer ${p.editBtn}`}
              >
                <Pencil className="w-3 h-3" />
                <span>Atur Batas</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                {primaryLabel}
              </span>
              <p
                className={`text-lg sm:text-xl font-black font-mono tracking-tight mt-0.5 truncate ${
                  primaryDanger ? "text-rose-600" : p.primaryText
                }`}
              >
                {primaryFormatted}
              </p>
            </div>

            <div className={`min-w-0 text-right border-l pl-2.5 ${p.limitDivider}`}>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider block ${p.limitLabel}`}
              >
                {limitLabel}
              </span>
              <p className="text-base sm:text-lg font-black font-mono tracking-tight text-stone-800 mt-0.5 truncate">
                {limitFormatted}
              </p>
            </div>
          </div>

          {isEditingLimit && (
            <div className={`p-2.5 rounded-xl bg-white border ${p.inlineBorder} shadow-2xs space-y-2`}>
              <label className={`text-[10px] font-bold block ${p.inlineLabel}`}>
                {inlineLimitTitle}
              </label>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span
                    className={`absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black ${p.inlineRp}`}
                  >
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={inlineLimitValue}
                    onChange={(e) => onChangeInlineLimit(formatInputRupiah(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onSaveInlineLimit();
                      } else if (e.key === "Escape") {
                        onCancelInlineLimit();
                      }
                    }}
                    placeholder="0"
                    className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg ${p.inlineInputBg} border ${p.inlineInputBorder} text-xs font-black text-stone-900 outline-none ${p.inlineInputFocus}`}
                  />
                </div>
                <button
                  type="button"
                  disabled={isSavingInlineLimit}
                  onClick={onSaveInlineLimit}
                  className={`p-1.5 rounded-lg ${p.ctaBtn} text-white cursor-pointer disabled:opacity-50`}
                  title="Simpan Batas"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCancelInlineLimit}
                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                  title="Batal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className={`w-full h-2 rounded-full bg-white border overflow-hidden ${p.barBorder}`}>
              <div
                className={`h-full rounded-full transition-all duration-500 ${progressBarClass}`}
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
              <span>{progressLeftText}</span>
              <span>{progressRightText}</span>
            </div>
          </div>
        </div>

        {insightSlot}
      </div>

      <div
        className="mt-4 pt-3 border-t space-y-2.5"
        style={{ borderColor: cardBorder }}
      >
        <button
          type="button"
          onClick={onCtaClick}
          className={`w-full py-2.5 px-4 rounded-xl text-white text-xs font-bold shadow-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer ${p.ctaBtn}`}
        >
          <Plus className="w-4 h-4" />
          <span>{ctaLabel}</span>
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E8E2D8] text-xs font-bold text-stone-600 flex items-center justify-between cursor-pointer transition"
        >
          <span>{detailsLabel}</span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        {isExpanded && (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">{detailsSlot}</div>
        )}
      </div>
    </div>
  );
};
