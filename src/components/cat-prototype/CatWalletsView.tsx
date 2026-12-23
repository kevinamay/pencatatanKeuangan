"use client";

import React, { useState, useMemo } from "react";
import {
  Wallet,
  Utensils,
  ShoppingBag,
  TrendingUp,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  ArrowRightLeft,
  Sparkles,
  Calendar,
  PiggyBank,
  RotateCcw,
  Check,
  X,
} from "lucide-react";
import {
  IncomeItem,
  ExpenseItem,
  SavingsAllocation,
  WalletId,
  WalletAllocationConfig,
  WalletAllocationMode,
} from "@/types/finance";
import {
  FinanceStorage,
  formatRupiah,
  formatTanggalIndo,
  getLocalDateString,
} from "@/lib/storage";
import {
  WALLET_PRESETS,
  PaydayCycleInfo,
  computeWalletSummary,
  formatMonthLabel,
  formatInputRupiah,
  parseCurrencyInput,
} from "@/lib/walletCalculations";
import { getCatThemeConfig } from "./catThemeConfig";
import { InteractiveCatMascot } from "./InteractiveCatMascot";
import { WalletCard } from "./WalletCard";
import {
  EditTransactionModal,
  EditableTransaction,
} from "@/components/EditTransactionModal";

interface CatWalletsViewProps {
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  savings: SavingsAllocation[];
  walletConfigs: Record<string, WalletAllocationConfig>;
  selectedMonth: string;
  variantId: number;
  isBalanceHidden?: boolean;
  onOpenQuickAddForWallet: (walletId: WalletId) => void;
  onNavigateToSavings?: () => void;
}

interface DailyCycleBoxProps {
  paydayCycle: PaydayCycleInfo;
  dailyBudget: number;
  avgSpentPerDay: number;
  mask: (val: number) => string;
  accentColorClass: string;
  onEditPayday: () => void;
}

const DailyCycleBox: React.FC<DailyCycleBoxProps> = ({
  paydayCycle,
  dailyBudget,
  avgSpentPerDay,
  mask,
  accentColorClass,
  onEditPayday,
}) => {
  const isEnded = paydayCycle.status === "ended";
  const headerLabel =
    paydayCycle.status === "active"
      ? `Jatah Aman / Hari (${paydayCycle.remainingDays} hari lagi)`
      : paydayCycle.status === "upcoming"
      ? `Jatah Aman / Hari (${paydayCycle.totalDays} hari ke depan)`
      : isEnded
      ? "Siklus 30 Hari Selesai • Rata-rata Terpakai / Hari"
      : "Jatah Aman / Hari (30 hari ke depan)";

  return (
    <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
            {headerLabel}
          </p>
          <p className="text-sm font-black font-mono text-stone-800 mt-0.5">
            {mask(isEnded ? avgSpentPerDay : dailyBudget)}
            <span className="text-[10px] font-sans font-semibold text-stone-400">
              {" "}
              / hari
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onEditPayday}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E8E2D8] text-[10px] font-bold text-stone-600 shrink-0 cursor-pointer transition"
          title="Ubah tanggal gajian untuk siklus 30 hari ke depan"
        >
          <Calendar className={`w-3 h-3 ${accentColorClass}`} />
          <span>Tgl Gajian</span>
        </button>
      </div>

      <p className="text-[10px] text-stone-500 leading-snug">
        {paydayCycle.paydayDateStr && paydayCycle.cycleEndDateStr ? (
          <>
            Gajian{" "}
            <strong className="text-stone-700">
              {formatTanggalIndo(paydayCycle.paydayDateStr)}
            </strong>{" "}
            • 30 hari s/d{" "}
            <strong className="text-stone-700">
              {formatTanggalIndo(paydayCycle.cycleEndDateStr)}
            </strong>
          </>
        ) : (
          <>
            Belum ada tanggal gajian tercatat (dihitung 30 hari penuh). Klik{" "}
            <strong>Tgl Gajian</strong> untuk mengatur.
          </>
        )}
      </p>
    </div>
  );
};

export const CatWalletsView: React.FC<CatWalletsViewProps> = ({
  incomes,
  expenses,
  savings,
  walletConfigs,
  selectedMonth,
  variantId,
  isBalanceHidden = false,
  onOpenQuickAddForWallet,
  onNavigateToSavings,
}) => {
  const theme = getCatThemeConfig(variantId);
  const mask = (val: number, prefix: string = "") =>
    isBalanceHidden ? "Rp ••••••" : `${prefix}${formatRupiah(val)}`;

  const activeConfig = useMemo<WalletAllocationConfig>(() => {
    const specific = walletConfigs[selectedMonth];
    if (specific && specific.percentages && specific.fixedAmounts) {
      return specific;
    }
    return FinanceStorage.getWalletConfigForMonth(selectedMonth);
  }, [walletConfigs, selectedMonth]);

  const [filterByCycle, setFilterByCycle] = useState<boolean>(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editMode, setEditMode] = useState<WalletAllocationMode>(activeConfig.mode);
  const [editCustomBudget, setEditCustomBudget] = useState<string>("");
  const [editPct, setEditPct] = useState(activeConfig.percentages);
  const [editFixed, setEditFixed] = useState({
    makan: activeConfig.fixedAmounts.makan.toLocaleString("id-ID"),
    keseharian: activeConfig.fixedAmounts.keseharian.toLocaleString("id-ID"),
    investasi: activeConfig.fixedAmounts.investasi.toLocaleString("id-ID"),
  });
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const [editingLimitWallet, setEditingLimitWallet] = useState<WalletId | null>(null);
  const [inlineLimitValue, setInlineLimitValue] = useState<string>("");
  const [isSavingInlineLimit, setIsSavingInlineLimit] = useState<boolean>(false);

  const [isEditingPayday, setIsEditingPayday] = useState<boolean>(false);
  const [inlinePaydayValue, setInlinePaydayValue] = useState<string>("");
  const [isSavingPayday, setIsSavingPayday] = useState<boolean>(false);

  const [expandedWallets, setExpandedWallets] = useState<Record<WalletId, boolean>>({
    makan: false,
    keseharian: false,
    investasi: false,
  });
  const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null);

  const calculation = useMemo(
    () =>
      computeWalletSummary({
        incomes,
        expenses,
        savings,
        activeConfig,
        customPaydayForMonth: walletConfigs[selectedMonth]?.paydayDate || null,
        selectedMonth,
        filterByCycle,
      }),
    [
      incomes,
      expenses,
      savings,
      activeConfig,
      walletConfigs,
      selectedMonth,
      filterByCycle,
    ]
  );

  const { walletItems, totalIncome } = calculation;

  const getSafeCurrentLimits = () => ({
    makan:
      activeConfig.mode === "fixed"
        ? activeConfig.fixedAmounts.makan
        : calculation.allocMakan > 0
        ? calculation.allocMakan
        : activeConfig.fixedAmounts.makan,
    keseharian:
      activeConfig.mode === "fixed"
        ? activeConfig.fixedAmounts.keseharian
        : calculation.allocKeseharian > 0
        ? calculation.allocKeseharian
        : activeConfig.fixedAmounts.keseharian,
    investasi:
      activeConfig.mode === "fixed"
        ? activeConfig.fixedAmounts.investasi
        : calculation.allocInvestasi > 0
        ? calculation.allocInvestasi
        : activeConfig.fixedAmounts.investasi,
  });

  const handleToggleEditor = () => {
    if (!isEditorOpen) {
      const safeLimits = getSafeCurrentLimits();
      setEditMode(activeConfig.mode);
      setEditCustomBudget(
        activeConfig.customBudget && activeConfig.customBudget > 0
          ? activeConfig.customBudget.toLocaleString("id-ID")
          : ""
      );
      setEditPct({ ...activeConfig.percentages });
      setEditFixed({
        makan: safeLimits.makan.toLocaleString("id-ID"),
        keseharian: safeLimits.keseharian.toLocaleString("id-ID"),
        investasi: safeLimits.investasi.toLocaleString("id-ID"),
      });
      setSaveAsDefault(false);
      setSaveSuccess(null);
      setIsEditorOpen(true);
    } else {
      setIsEditorOpen(false);
    }
  };

  const editorCustomBudgetNum = parseCurrencyInput(editCustomBudget);
  const editorBasePool = editorCustomBudgetNum > 0 ? editorCustomBudgetNum : totalIncome;
  const editorTotalPct =
    (Number(editPct.makan) || 0) +
    (Number(editPct.keseharian) || 0) +
    (Number(editPct.investasi) || 0);
  const editorFixedNums = {
    makan: parseCurrencyInput(editFixed.makan),
    keseharian: parseCurrencyInput(editFixed.keseharian),
    investasi: parseCurrencyInput(editFixed.investasi),
  };
  const editorTotalFixed =
    editorFixedNums.makan + editorFixedNums.keseharian + editorFixedNums.investasi;

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editMode === "percentage" && editorTotalPct > 100) {
      alert("Total persentase ketiga dompet tidak boleh melebihi 100%.");
      return;
    }

    setIsSaving(true);
    try {
      await FinanceStorage.saveWalletConfig(
        selectedMonth,
        {
          mode: editMode,
          customBudget: editorCustomBudgetNum > 0 ? editorCustomBudgetNum : undefined,
          paydayDate: walletConfigs[selectedMonth]?.paydayDate,
          percentages: {
            makan: Math.max(0, Math.min(100, Number(editPct.makan) || 0)),
            keseharian: Math.max(0, Math.min(100, Number(editPct.keseharian) || 0)),
            investasi: Math.max(0, Math.min(100, Number(editPct.investasi) || 0)),
          },
          fixedAmounts: editorFixedNums,
        },
        saveAsDefault
      );
      setSaveSuccess("Pembagian dompet berhasil disimpan & tersinkron!");
      setTimeout(() => {
        setSaveSuccess(null);
        setIsEditorOpen(false);
      }, 900);
    } finally {
      setIsSaving(false);
    }
  };

  const startInlineLimitEdit = (walletId: WalletId, currentLimit: number) => {
    setEditingLimitWallet(walletId);
    setInlineLimitValue(currentLimit > 0 ? currentLimit.toLocaleString("id-ID") : "");
  };

  const cancelInlineLimitEdit = () => {
    setEditingLimitWallet(null);
    setInlineLimitValue("");
  };

  const handleSaveInlineLimit = async (walletId: WalletId) => {
    const parsedLimit = parseCurrencyInput(inlineLimitValue);
    setIsSavingInlineLimit(true);
    try {
      const safeLimits = getSafeCurrentLimits();
      await FinanceStorage.saveWalletConfig(
        selectedMonth,
        {
          mode: "fixed",
          customBudget: activeConfig.customBudget,
          paydayDate: walletConfigs[selectedMonth]?.paydayDate,
          percentages: activeConfig.percentages,
          fixedAmounts: { ...safeLimits, [walletId]: parsedLimit },
        },
        false
      );
      setEditingLimitWallet(null);
      setInlineLimitValue("");
    } finally {
      setIsSavingInlineLimit(false);
    }
  };

  const startPaydayEdit = () => {
    setInlinePaydayValue(calculation.paydayCycle.paydayDateStr || getLocalDateString());
    setIsEditingPayday(true);
  };

  const handleSavePaydayDate = async (nextDate?: string) => {
    setIsSavingPayday(true);
    try {
      await FinanceStorage.saveWalletConfig(
        selectedMonth,
        {
          mode: activeConfig.mode,
          customBudget: activeConfig.customBudget,
          paydayDate: nextDate || undefined,
          percentages: activeConfig.percentages,
          fixedAmounts: activeConfig.fixedAmounts,
        },
        false
      );
      setIsEditingPayday(false);
    } finally {
      setIsSavingPayday(false);
    }
  };

  const handleQuickMoveExpense = async (expense: ExpenseItem, targetWallet: WalletId) => {
    await FinanceStorage.updateExpense(expense.id, { walletId: targetWallet });
  };

  const toggleExpand = (id: WalletId) => {
    setExpandedWallets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getExpenseProgressColor = (pct: number) =>
    pct > 100 ? "bg-rose-600" : pct >= 80 ? "bg-amber-500" : "bg-emerald-600";

  const getExpenseStatus = (rem: number, pct: number) =>
    rem < 0
      ? { label: "Overbudget", badge: "bg-rose-100 text-rose-700" }
      : pct >= 80
      ? { label: "Hampir Habis", badge: "bg-amber-100 text-amber-800" }
      : { label: "Aman", badge: "bg-emerald-100 text-emerald-700" };

  const makanUsagePct =
    calculation.allocMakan > 0
      ? Math.round((calculation.spentMakan / calculation.allocMakan) * 100)
      : calculation.spentMakan > 0
      ? 100
      : 0;

  const keseharianUsagePct =
    calculation.allocKeseharian > 0
      ? Math.round((calculation.spentKeseharian / calculation.allocKeseharian) * 100)
      : calculation.spentKeseharian > 0
      ? 100
      : 0;

  const investasiProgressPct =
    calculation.allocInvestasi > 0
      ? Math.round(
          (calculation.realizedInvestasiSalary / calculation.allocInvestasi) * 100
        )
      : calculation.realizedInvestasiSalary > 0
      ? 100
      : 0;

  const makanStatus = getExpenseStatus(calculation.remMakan, makanUsagePct);
  const keseharianStatus = getExpenseStatus(
    calculation.remKeseharian,
    keseharianUsagePct
  );
  const investasiStatus =
    investasiProgressPct >= 100
      ? { label: "Target Tercapai!", badge: "bg-emerald-100 text-emerald-800" }
      : investasiProgressPct > 0
      ? { label: `${investasiProgressPct}% Tercapai`, badge: "bg-amber-100 text-amber-800" }
      : { label: "0% Tercapai", badge: "bg-stone-100 text-stone-600" };

  const barDenom = Math.max(
    1,
    calculation.allocMakan +
      calculation.allocKeseharian +
      calculation.allocInvestasi +
      calculation.unallocated
  );
  const barMakanW = (calculation.allocMakan / barDenom) * 100;
  const barKeseharianW = (calculation.allocKeseharian / barDenom) * 100;
  const barInvestasiW = (calculation.allocInvestasi / barDenom) * 100;
  const barUnallocW = (calculation.unallocated / barDenom) * 100;

  const renderExpenseList = (
    list: ExpenseItem[],
    walletId: "makan" | "keseharian",
    emptyText: string
  ) => {
    const moveTarget: WalletId = walletId === "makan" ? "keseharian" : "makan";
    const moveTitle =
      walletId === "makan"
        ? "Pindahkan ke Dompet Keseharian"
        : "Pindahkan ke Dompet Makan";
    const amountColor = walletId === "makan" ? "text-amber-900" : "text-indigo-950";
    const moveHover =
      walletId === "makan"
        ? "hover:text-indigo-700 hover:bg-indigo-50"
        : "hover:text-amber-700 hover:bg-amber-50";

    if (list.length === 0) {
      return <p className="text-[11px] text-stone-400 text-center py-3">{emptyText}</p>;
    }
    return list.map((exp) => (
      <div
        key={exp.id}
        className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-between gap-2"
      >
        <div className="min-w-0">
          <p className="text-xs font-bold text-stone-800 truncate">
            {exp.title || exp.note || exp.category}
          </p>
          <p className="text-[10px] text-stone-400">
            {formatTanggalIndo(exp.date)} • {exp.category}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`text-xs font-black font-mono ${amountColor}`}>
            {mask(exp.amount)}
          </span>
          <button
            type="button"
            onClick={() => handleQuickMoveExpense(exp, moveTarget)}
            className={`p-1 rounded-lg text-stone-400 ${moveHover} cursor-pointer`}
            title={moveTitle}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              setEditingTx({
                id: exp.id,
                txType: "expense",
                date: exp.date,
                month: exp.month,
                amount: exp.amount,
                category: exp.category,
                walletId: exp.walletId,
                title: exp.title,
                note: exp.note,
              })
            }
            className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 cursor-pointer"
            title="Edit Transaksi"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    ));
  };

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* HEADER PEMBAGIAN DOMPET */}
      <div
        className="rounded-3xl border p-4 sm:p-6 shadow-2xs transition-colors"
        style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border flex items-center justify-center shrink-0 shadow-2xs"
              style={{
                backgroundColor: theme.isDark ? "#1E293B" : theme.bgPage,
                borderColor: theme.cardBorder,
              }}
            >
              <InteractiveCatMascot
                animation={theme.pageAnimations.dashboard}
                theme={theme}
                size="sm"
                quotes={[
                  "Meow~ Pisahkan dompet makan, harian & investasi biar selalu aman!",
                  "Purr~ Jatah makan harian terjaga, investasi pun makin lancar!",
                  "Ingat aturan 3 dompet: kenyang, tenang, dan masa depan cerah!",
                ]}
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="text-lg sm:text-2xl font-black tracking-tight truncate"
                  style={{ color: theme.textColor }}
                >
                  Pembagian Dompet
                </h1>
                <span
                  className="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold border inline-flex items-center gap-1"
                  style={{
                    backgroundColor: `${theme.accent}14`,
                    borderColor: `${theme.accent}35`,
                    color: theme.accent,
                  }}
                >
                  <Calendar className="w-3 h-3" />
                  {calculation.isCycleFiltered &&
                  calculation.paydayCycle.paydayDateStr &&
                  calculation.paydayCycle.cycleEndDateStr
                    ? `Siklus 30 Hari: ${formatTanggalIndo(
                        calculation.paydayCycle.paydayDateStr
                      )} – ${formatTanggalIndo(calculation.paydayCycle.cycleEndDateStr)}`
                    : formatMonthLabel(selectedMonth)}
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Bagi dana ke 3 pos utama: <strong>Makan</strong>,{" "}
                <strong>Keseharian/Keinginan</strong>, dan <strong>Investasi</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {calculation.paydayCycle.paydayDateStr && (
              <div className="flex items-center p-1 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8]">
                <button
                  type="button"
                  onClick={() => setFilterByCycle(true)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    filterByCycle
                      ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  Siklus 30 Hari
                </button>
                <button
                  type="button"
                  onClick={() => setFilterByCycle(false)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    !filterByCycle
                      ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  Bulan Kalender
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleEditor}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: isEditorOpen
                  ? theme.accent
                  : theme.isDark
                  ? "#1E293B"
                  : "#FAF7F2",
                borderColor: isEditorOpen ? theme.accent : theme.cardBorder,
                color: isEditorOpen ? "#FFFFFF" : theme.textColor,
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{isEditorOpen ? "Tutup Pengaturan" : "Atur Batas & Porsi"}</span>
            </button>
          </div>
        </div>

        {/* Form Global Edit Tanggal Gajian */}
        {isEditingPayday && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                Tanggal Gajian untuk Siklus 30 Hari ({formatMonthLabel(selectedMonth)})
              </label>
              {calculation.paydayCycle.source === "custom" &&
                calculation.detectedIncomeDate && (
                  <button
                    type="button"
                    disabled={isSavingPayday}
                    onClick={() => handleSavePaydayDate(undefined)}
                    className="text-[11px] font-bold text-amber-800 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset ke Tanggal Gaji Masuk ({formatTanggalIndo(calculation.detectedIncomeDate)})
                  </button>
                )}
            </div>
            <div className="flex items-center gap-2 max-w-sm">
              <input
                type="date"
                value={inlinePaydayValue}
                onChange={(e) => setInlinePaydayValue(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-amber-300 text-xs font-bold text-stone-800 outline-none focus:border-amber-600"
              />
              <button
                type="button"
                disabled={isSavingPayday || !inlinePaydayValue}
                onClick={() => handleSavePaydayDate(inlinePaydayValue)}
                className="px-3 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Simpan
              </button>
              <button
                type="button"
                onClick={() => setIsEditingPayday(false)}
                className="p-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-stone-600 cursor-pointer"
                title="Batal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Ringkasan Global 3 Metrik */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
          <div
            className="rounded-2xl border p-3.5 sm:p-4"
            style={{
              backgroundColor: theme.isDark ? "#0F172A" : "#FAF7F2",
              borderColor: theme.cardBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                {calculation.hasCustomBudget ? "Basis Dana Kustom" : "Total Pemasukan"}
              </span>
              <Wallet className="w-4 h-4 text-[#854D0E]" />
            </div>
            <p
              className="text-lg sm:text-xl font-black mt-1 font-mono tracking-tight"
              style={{ color: theme.textColor }}
            >
              {mask(calculation.basePool)}
            </p>
            <p className="text-[10px] text-stone-400 mt-0.5">
              {calculation.hasCustomBudget
                ? `Pemasukan periode: ${mask(totalIncome)}`
                : activeConfig.mode === "percentage"
                ? `Mode Persentase (${activeConfig.percentages.makan}/${activeConfig.percentages.keseharian}/${activeConfig.percentages.investasi}%)`
                : `Total Batas 3 Dompet: ${mask(calculation.totalAllocated)}`}
            </p>
          </div>

          <div
            className="rounded-2xl border p-3.5 sm:p-4"
            style={{
              backgroundColor: theme.isDark ? "#0F172A" : "#FAF7F2",
              borderColor: theme.cardBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Terpakai &amp; Diinvestasikan
              </span>
              <Sparkles className="w-4 h-4 text-amber-600" />
            </div>
            <p
              className="text-lg sm:text-xl font-black mt-1 font-mono tracking-tight"
              style={{ color: theme.textColor }}
            >
              {mask(calculation.totalUsed)}
            </p>
            <p className="text-[10px] text-stone-400 mt-0.5">
              Makan + Keseharian + Investasi dari gaji
            </p>
          </div>

          <div
            className="rounded-2xl border p-3.5 sm:p-4"
            style={{
              backgroundColor: theme.isDark ? "#0F172A" : "#FAF7F2",
              borderColor: theme.cardBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Sisa Jatah Dompet
              </span>
              {calculation.totalRemainingFromAllocated >= 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              )}
            </div>
            <p
              className={`text-lg sm:text-xl font-black mt-1 font-mono tracking-tight ${
                calculation.totalRemainingFromAllocated >= 0
                  ? "text-emerald-700"
                  : "text-rose-600"
              }`}
            >
              {mask(calculation.totalRemainingFromAllocated)}
            </p>
            <p className="text-[10px] text-stone-400 mt-0.5">
              {calculation.unallocated > 0
                ? `+ ${mask(calculation.unallocated)} dana cadangan belum dibagi`
                : calculation.overAllocated > 0
                ? `Total batas melebihi pemasukan sebesar ${mask(calculation.overAllocated)}`
                : "Seluruh dana 100% terbagi ke 3 dompet"}
            </p>
          </div>
        </div>

        {/* Visual Bar Proporsi Pembagian 3 Dompet */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-stone-500">
            <span>Porsi Pembagian 3 Dompet</span>
            <span className="font-mono text-stone-600">
              Total Batas: {mask(calculation.totalAllocated)}
            </span>
          </div>
          <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-stone-200/80 border border-stone-200/80">
            {barMakanW > 0 && (
              <div
                style={{ width: `${barMakanW}%` }}
                className="bg-amber-600 transition-all duration-500"
              />
            )}
            {barKeseharianW > 0 && (
              <div
                style={{ width: `${barKeseharianW}%` }}
                className="bg-indigo-600 transition-all duration-500"
              />
            )}
            {barInvestasiW > 0 && (
              <div
                style={{ width: `${barInvestasiW}%` }}
                className="bg-emerald-600 transition-all duration-500"
              />
            )}
            {barUnallocW > 0 && (
              <div
                style={{ width: `${barUnallocW}%` }}
                className="bg-stone-300 transition-all duration-500"
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
              Makan ({calculation.pctMakan}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
              Keseharian / Keinginan ({calculation.pctKeseharian}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              Investasi ({calculation.pctInvestasi}%)
            </span>
            {calculation.unallocated > 0 && (
              <span className="inline-flex items-center gap-1.5 text-stone-400">
                <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                Cadangan ({mask(calculation.unallocated)})
              </span>
            )}
          </div>
        </div>

        {calculation.basePool === 0 && activeConfig.mode === "percentage" && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 leading-relaxed">
                Belum ada pemasukan tercatat di periode{" "}
                <strong>{formatMonthLabel(selectedMonth)}</strong>. Catat gaji terlebih
                dahulu atau klik <strong>Atur Batas &amp; Porsi</strong> untuk mengisi batas
                maksimal masing-masing dompet secara langsung.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleEditor}
              className="px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shrink-0 cursor-pointer transition"
            >
              Atur Batas Dompet
            </button>
          </div>
        )}
      </div>

      {/* PANEL EDITOR PENGATURAN PEMBAGIAN DOMPET */}
      {isEditorOpen && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-3xl border p-4 sm:p-6 shadow-sm space-y-5 animate-fade-in"
          style={{ backgroundColor: theme.cardBg, borderColor: theme.cardBorder }}
        >
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4"
            style={{ borderColor: theme.cardBorder }}
          >
            <div>
              <h2
                className="text-base sm:text-lg font-black"
                style={{ color: theme.textColor }}
              >
                Atur Batas &amp; Porsi 3 Dompet ({formatMonthLabel(selectedMonth)})
              </h2>
              <p className="text-xs text-stone-500">
                Tentukan batas maksimal Rupiah langsung per periode gajian atau gunakan persentase otomatis.
              </p>
            </div>

            <div className="flex items-center p-1 rounded-2xl bg-stone-100 border border-[#E8E2D8] self-start">
              <button
                type="button"
                onClick={() => {
                  const safeLimits = getSafeCurrentLimits();
                  setEditMode("fixed");
                  setEditFixed({
                    makan: safeLimits.makan.toLocaleString("id-ID"),
                    keseharian: safeLimits.keseharian.toLocaleString("id-ID"),
                    investasi: safeLimits.investasi.toLocaleString("id-ID"),
                  });
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  editMode === "fixed"
                    ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Batas Maksimal (Rp)
              </button>
              <button
                type="button"
                onClick={() => setEditMode("percentage")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  editMode === "percentage"
                    ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                Persentase (%)
              </button>
            </div>
          </div>

          {editMode === "percentage" ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Preset Populer
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {WALLET_PRESETS.map((preset) => {
                    const isSelected =
                      editPct.makan === preset.percentages.makan &&
                      editPct.keseharian === preset.percentages.keseharian &&
                      editPct.investasi === preset.percentages.investasi;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEditPct({ ...preset.percentages })}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                          isSelected
                            ? "bg-amber-50 border-[#854D0E] text-stone-900 shadow-2xs"
                            : "bg-[#FAF7F2] border-[#E8E2D8] text-stone-700 hover:bg-white"
                        }`}
                      >
                        <p className="text-xs font-black">{preset.label}</p>
                        <p className="text-[11px] text-stone-500 font-mono mt-0.5">
                          {preset.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-stone-700">
                    Basis Dana Pembagian (Opsional)
                  </label>
                  {editCustomBudget && (
                    <button
                      type="button"
                      onClick={() => setEditCustomBudget("")}
                      className="text-[11px] font-bold text-[#854D0E] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Pakai Total Pemasukan ({formatRupiah(totalIncome)})
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-black text-stone-500">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editCustomBudget}
                    onChange={(e) => setEditCustomBudget(formatInputRupiah(e.target.value))}
                    placeholder={`Otomatis dari Pemasukan (${totalIncome.toLocaleString("id-ID")})`}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E8E2D8] text-sm font-bold text-stone-800 outline-none focus:border-[#854D0E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    {
                      key: "makan",
                      title: "1. Dompet Makan",
                      Icon: Utensils,
                      box: "border-amber-200/80 bg-amber-50/40",
                      text: "text-amber-900",
                      iconColor: "text-amber-700",
                      inputBorder: "border-amber-200 focus:border-amber-600",
                      rangeAccent: "accent-amber-600",
                    },
                    {
                      key: "keseharian",
                      title: "2. Keseharian / Keinginan",
                      Icon: ShoppingBag,
                      box: "border-indigo-200/80 bg-indigo-50/40",
                      text: "text-indigo-900",
                      iconColor: "text-indigo-700",
                      inputBorder: "border-indigo-200 focus:border-indigo-600",
                      rangeAccent: "accent-indigo-600",
                    },
                    {
                      key: "investasi",
                      title: "3. Dompet Investasi",
                      Icon: TrendingUp,
                      box: "border-emerald-200/80 bg-emerald-50/40",
                      text: "text-emerald-900",
                      iconColor: "text-emerald-700",
                      inputBorder: "border-emerald-200 focus:border-emerald-600",
                      rangeAccent: "accent-emerald-600",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className={`p-3.5 rounded-2xl border ${item.box} space-y-2.5`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-black ${item.text} flex items-center gap-1.5`}
                      >
                        <item.Icon className={`w-3.5 h-3.5 ${item.iconColor}`} />
                        {item.title}
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={editPct[item.key]}
                          onChange={(e) =>
                            setEditPct((p) => ({
                              ...p,
                              [item.key]: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0)
                              ),
                            }))
                          }
                          className={`w-14 px-2 py-1 rounded-lg bg-white border ${item.inputBorder} text-right text-xs font-black ${item.text} outline-none`}
                        />
                        <span className={`text-xs font-bold ${item.text}`}>%</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={editPct[item.key]}
                      onChange={(e) =>
                        setEditPct((p) => ({ ...p, [item.key]: Number(e.target.value) }))
                      }
                      className={`w-full ${item.rangeAccent} cursor-pointer`}
                    />
                    <p className={`text-xs font-mono font-bold ${item.text}`}>
                      = {formatRupiah(Math.round((editorBasePool * editPct[item.key]) / 100))}
                    </p>
                  </div>
                ))}
              </div>

              <div
                className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  editorTotalPct === 100
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : editorTotalPct > 100
                    ? "bg-rose-50 border-rose-200 text-rose-700"
                    : "bg-amber-50 border-amber-200 text-amber-800"
                }`}
              >
                <span>Total Persentase 3 Dompet:</span>
                <span className="font-mono">
                  {editorTotalPct}%{" "}
                  {editorTotalPct === 100
                    ? "(Pas 100%)"
                    : editorTotalPct > 100
                    ? `(Kelebihan ${editorTotalPct - 100}%)`
                    : `(Sisa ${100 - editorTotalPct}% jadi cadangan)`}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    {
                      key: "makan",
                      title: "1. Batas Maksimal Makan",
                      Icon: Utensils,
                      box: "border-amber-200/80 bg-amber-50/40",
                      text: "text-amber-900",
                      iconColor: "text-amber-700",
                      rp: "text-amber-800",
                      inputClass: "border-amber-200 text-amber-950 focus:border-amber-600",
                      placeholder: "1.500.000",
                    },
                    {
                      key: "keseharian",
                      title: "2. Batas Maksimal Keseharian",
                      Icon: ShoppingBag,
                      box: "border-indigo-200/80 bg-indigo-50/40",
                      text: "text-indigo-900",
                      iconColor: "text-indigo-700",
                      rp: "text-indigo-800",
                      inputClass: "border-indigo-200 text-indigo-950 focus:border-indigo-600",
                      placeholder: "1.500.000",
                    },
                    {
                      key: "investasi",
                      title: "3. Batas / Target Investasi",
                      Icon: TrendingUp,
                      box: "border-emerald-200/80 bg-emerald-50/40",
                      text: "text-emerald-900",
                      iconColor: "text-emerald-700",
                      rp: "text-emerald-800",
                      inputClass: "border-emerald-200 text-emerald-950 focus:border-emerald-600",
                      placeholder: "1.000.000",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className={`p-3.5 rounded-2xl border ${item.box} space-y-2`}
                  >
                    <label
                      className={`text-xs font-black ${item.text} flex items-center gap-1.5`}
                    >
                      <item.Icon className={`w-3.5 h-3.5 ${item.iconColor}`} />
                      {item.title}
                    </label>
                    <div className="relative">
                      <span
                        className={`absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black ${item.rp}`}
                      >
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editFixed[item.key]}
                        onChange={(e) =>
                          setEditFixed((f) => ({
                            ...f,
                            [item.key]: formatInputRupiah(e.target.value),
                          }))
                        }
                        placeholder={item.placeholder}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border ${item.inputClass} text-sm font-black outline-none`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl border border-[#E8E2D8] bg-[#FAF7F2] text-xs font-bold text-stone-700 flex flex-wrap items-center justify-between gap-2">
                <span>Total Batas 3 Dompet: {formatRupiah(editorTotalFixed)}</span>
                <span className="text-stone-500 font-mono">
                  Pemasukan periode ini: {formatRupiah(totalIncome)}
                </span>
              </div>
            </div>
          )}

          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t"
            style={{ borderColor: theme.cardBorder }}
          >
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 cursor-pointer">
              <input
                type="checkbox"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
                className="w-4 h-4 rounded accent-[#854D0E]"
              />
              <span>Gunakan pembagian ini sebagai bawaan bulan berikutnya</span>
            </label>

            <div className="flex items-center gap-2">
              {saveSuccess && (
                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {saveSuccess}
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-stone-500 hover:text-stone-800 bg-stone-100 cursor-pointer transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving || (editMode === "percentage" && editorTotalPct > 100)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs active:scale-95 transition cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: theme.accent }}
              >
                {isSaving ? "Menyimpan..." : "Simpan Pembagian"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 3 KARTU DOMPET UTAMA (MENGGUNAKAN WalletCard REUSABLE) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <WalletCard
          walletId="makan"
          badgeText={`Dompet 1 • ${calculation.pctMakan}%`}
          title="Dompet Makan"
          description={
            <>
              Otomatis menangkap pengeluaran yang judul atau catatannya mengandung kata{" "}
              <strong>&quot;makan&quot;</strong> (atau dipilih langsung ke Dompet Makan).
            </>
          }
          icon={Utensils}
          cardBg={theme.cardBg}
          cardBorder={theme.cardBorder}
          textColor={theme.textColor}
          isOverbudget={calculation.remMakan < 0}
          statusLabel={makanStatus.label}
          statusBadgeClass={makanStatus.badge}
          primaryLabel="Sisa Dompet"
          primaryFormatted={mask(calculation.remMakan)}
          primaryDanger={calculation.remMakan < 0}
          limitLabel="Batas Maksimal"
          limitFormatted={mask(calculation.allocMakan)}
          progressPercent={makanUsagePct}
          progressBarClass={getExpenseProgressColor(makanUsagePct)}
          progressLeftText={`Terpakai: ${mask(calculation.spentMakan)}`}
          progressRightText={`${makanUsagePct}% dari batas`}
          isEditingLimit={editingLimitWallet === "makan"}
          inlineLimitTitle={`Batas Maksimal Makan (${formatMonthLabel(selectedMonth)}):`}
          inlineLimitValue={inlineLimitValue}
          isSavingInlineLimit={isSavingInlineLimit}
          onStartEditLimit={() => startInlineLimitEdit("makan", calculation.allocMakan)}
          onChangeInlineLimit={setInlineLimitValue}
          onSaveInlineLimit={() => handleSaveInlineLimit("makan")}
          onCancelInlineLimit={cancelInlineLimitEdit}
          insightSlot={
            <DailyCycleBox
              paydayCycle={calculation.paydayCycle}
              dailyBudget={calculation.dailyMakanBudget}
              avgSpentPerDay={calculation.avgSpentMakanPerDay}
              mask={mask}
              accentColorClass="text-amber-700"
              onEditPayday={startPaydayEdit}
            />
          }
          ctaLabel="Catat Pengeluaran Makan"
          onCtaClick={() => onOpenQuickAddForWallet("makan")}
          detailsLabel={`Rincian Transaksi (${walletItems.makanExpenses.length})`}
          isExpanded={expandedWallets.makan}
          onToggleExpand={() => toggleExpand("makan")}
          detailsSlot={renderExpenseList(
            walletItems.makanExpenses,
            "makan",
            "Belum ada transaksi makan di periode ini."
          )}
        />

        <WalletCard
          walletId="keseharian"
          badgeText={`Dompet 2 • ${calculation.pctKeseharian}%`}
          title="Keseharian & Keinginan"
          description={
            <>
              Otomatis menampung seluruh total pengeluaran selain yang bertuliskan{" "}
              <strong>&quot;makan&quot;</strong> (belanja, baju, transport, tagihan, keinginan, dll).
            </>
          }
          icon={ShoppingBag}
          cardBg={theme.cardBg}
          cardBorder={theme.cardBorder}
          textColor={theme.textColor}
          isOverbudget={calculation.remKeseharian < 0}
          statusLabel={keseharianStatus.label}
          statusBadgeClass={keseharianStatus.badge}
          primaryLabel="Sisa Dompet"
          primaryFormatted={mask(calculation.remKeseharian)}
          primaryDanger={calculation.remKeseharian < 0}
          limitLabel="Batas Maksimal"
          limitFormatted={mask(calculation.allocKeseharian)}
          progressPercent={keseharianUsagePct}
          progressBarClass={getExpenseProgressColor(keseharianUsagePct)}
          progressLeftText={`Terpakai: ${mask(calculation.spentKeseharian)}`}
          progressRightText={`${keseharianUsagePct}% dari batas`}
          isEditingLimit={editingLimitWallet === "keseharian"}
          inlineLimitTitle={`Batas Maksimal Keseharian (${formatMonthLabel(selectedMonth)}):`}
          inlineLimitValue={inlineLimitValue}
          isSavingInlineLimit={isSavingInlineLimit}
          onStartEditLimit={() =>
            startInlineLimitEdit("keseharian", calculation.allocKeseharian)
          }
          onChangeInlineLimit={setInlineLimitValue}
          onSaveInlineLimit={() => handleSaveInlineLimit("keseharian")}
          onCancelInlineLimit={cancelInlineLimitEdit}
          insightSlot={
            <DailyCycleBox
              paydayCycle={calculation.paydayCycle}
              dailyBudget={calculation.dailyKeseharianBudget}
              avgSpentPerDay={calculation.avgSpentKeseharianPerDay}
              mask={mask}
              accentColorClass="text-indigo-700"
              onEditPayday={startPaydayEdit}
            />
          }
          ctaLabel="Catat Keseharian / Keinginan"
          onCtaClick={() => onOpenQuickAddForWallet("keseharian")}
          detailsLabel={`Rincian Transaksi (${walletItems.keseharianExpenses.length})`}
          isExpanded={expandedWallets.keseharian}
          onToggleExpand={() => toggleExpand("keseharian")}
          detailsSlot={renderExpenseList(
            walletItems.keseharianExpenses,
            "keseharian",
            "Belum ada transaksi keseharian / keinginan di periode ini."
          )}
        />

        <WalletCard
          walletId="investasi"
          badgeText={`Dompet 3 • ${calculation.pctInvestasi}%`}
          title="Dompet Investasi"
          description="Dana masa depan: Reksa Dana Pasar Uang, tabungan reguler, dana darurat, dan celengan target."
          icon={TrendingUp}
          cardBg={theme.cardBg}
          cardBorder={theme.cardBorder}
          textColor={theme.textColor}
          statusLabel={investasiStatus.label}
          statusBadgeClass={investasiStatus.badge}
          primaryLabel="Sudah Disetor"
          primaryFormatted={mask(calculation.realizedInvestasiSalary)}
          limitLabel="Batas / Target"
          limitFormatted={mask(calculation.allocInvestasi)}
          progressPercent={investasiProgressPct}
          progressBarClass="bg-emerald-600"
          progressLeftText={
            calculation.remInvestasi > 0
              ? `Kurang: ${mask(calculation.remInvestasi)}`
              : `Surplus: ${mask(Math.abs(calculation.remInvestasi))}`
          }
          progressRightText={`${investasiProgressPct}% dari batas`}
          isEditingLimit={editingLimitWallet === "investasi"}
          inlineLimitTitle={`Batas / Target Investasi (${formatMonthLabel(selectedMonth)}):`}
          inlineLimitValue={inlineLimitValue}
          isSavingInlineLimit={isSavingInlineLimit}
          onStartEditLimit={() =>
            startInlineLimitEdit("investasi", calculation.allocInvestasi)
          }
          onChangeInlineLimit={setInlineLimitValue}
          onSaveInlineLimit={() => handleSaveInlineLimit("investasi")}
          onCancelInlineLimit={cancelInlineLimitEdit}
          insightSlot={
            <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  {calculation.externalInvestasi > 0
                    ? "Tambahan Dana Di Luar Gaji"
                    : "Sinkron Portofolio"}
                </p>
                <p className="text-xs font-black text-stone-800 truncate mt-0.5">
                  {calculation.externalInvestasi > 0
                    ? `+ ${mask(calculation.externalInvestasi)}`
                    : "Otomatis terhubung ke Tabungan"}
                </p>
              </div>
              {onNavigateToSavings && (
                <button
                  type="button"
                  onClick={onNavigateToSavings}
                  className="text-[11px] font-bold text-emerald-800 bg-emerald-100/70 hover:bg-emerald-100 px-2.5 py-1 rounded-xl shrink-0 flex items-center gap-1 cursor-pointer transition"
                >
                  <PiggyBank className="w-3.5 h-3.5" />
                  Portofolio
                </button>
              )}
            </div>
          }
          ctaLabel="Setor ke Dompet Investasi"
          onCtaClick={() => onOpenQuickAddForWallet("investasi")}
          detailsLabel={`Rincian Setoran (${
            walletItems.salarySavings.length + walletItems.investasiExpenses.length
          })`}
          isExpanded={expandedWallets.investasi}
          onToggleExpand={() => toggleExpand("investasi")}
          detailsSlot={
            walletItems.salarySavings.length === 0 &&
            walletItems.investasiExpenses.length === 0 ? (
              <p className="text-[11px] text-stone-400 text-center py-3">
                Belum ada setoran investasi dari gaji di periode ini.
              </p>
            ) : (
              <>
                {walletItems.salarySavings.map((sav) => (
                  <div
                    key={sav.id}
                    className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-800 truncate">
                        {sav.accountName}
                      </p>
                      <p className="text-[10px] text-stone-400">
                        {formatTanggalIndo(sav.date)} •{" "}
                        {sav.targetType === "money_market"
                          ? "Pasar Uang"
                          : sav.targetType === "emergency"
                          ? "Dana Darurat"
                          : sav.targetType === "goal"
                          ? "Target Impian"
                          : "Tabungan Reguler"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-black font-mono text-emerald-800">
                        {mask(sav.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTx({
                            id: sav.id,
                            txType: "savings",
                            date: sav.date,
                            month: sav.month,
                            amount: sav.amount,
                            targetType: sav.targetType,
                            accountName: sav.accountName,
                            fundingSource: sav.fundingSource || "salary",
                            note: sav.note,
                          })
                        }
                        className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 cursor-pointer"
                        title="Edit Setoran"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {walletItems.investasiExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-stone-800 truncate">
                        {exp.title || exp.note || exp.category}
                      </p>
                      <p className="text-[10px] text-stone-400">
                        {formatTanggalIndo(exp.date)} • Pos Investasi
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-black font-mono text-emerald-800">
                        {mask(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingTx({
                            id: exp.id,
                            txType: "expense",
                            date: exp.date,
                            month: exp.month,
                            amount: exp.amount,
                            category: exp.category,
                            walletId: exp.walletId,
                            title: exp.title,
                            note: exp.note,
                          })
                        }
                        className="p-1 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 cursor-pointer"
                        title="Edit Transaksi"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )
          }
        />
      </div>

      {/* Modal Edit Transaksi */}
      <EditTransactionModal
        isOpen={!!editingTx}
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />
    </div>
  );
};
