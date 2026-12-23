"use client";

import React, { useState, useMemo } from "react";
import {
  Wallet,
  Utensils,
  ShoppingBag,
  TrendingUp,
  SlidersHorizontal,
  Plus,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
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
  resolveExpenseWalletId,
} from "@/types/finance";
import {
  FinanceStorage,
  formatRupiah,
  formatTanggalIndo,
  getLocalDateString,
} from "@/lib/storage";
import { getCatThemeConfig } from "./catThemeConfig";
import { InteractiveCatMascot } from "./InteractiveCatMascot";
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

const PRESETS: Array<{
  id: string;
  label: string;
  desc: string;
  percentages: { makan: number; keseharian: number; investasi: number };
}> = [
  {
    id: "seimbang",
    label: "Seimbang",
    desc: "35% • 35% • 30%",
    percentages: { makan: 35, keseharian: 35, investasi: 30 },
  },
  {
    id: "agresif",
    label: "Fokus Investasi",
    desc: "30% • 20% • 50%",
    percentages: { makan: 30, keseharian: 20, investasi: 50 },
  },
  {
    id: "fleksibel",
    label: "Fleksibel",
    desc: "40% • 40% • 20%",
    percentages: { makan: 40, keseharian: 40, investasi: 20 },
  },
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PAYDAY_CYCLE_DAYS = 30;

function parseLocalDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getPaydayCycleInfo(
  paydayDateStr: string | null,
  source: "custom" | "income" | "none"
): {
  paydayDateStr: string | null;
  cycleEndDateStr: string | null;
  source: "custom" | "income" | "none";
  totalDays: number;
  remainingDays: number;
  status: "active" | "upcoming" | "ended" | "no_date";
} {
  const payday = parseLocalDate(paydayDateStr || undefined);
  if (!payday || !paydayDateStr) {
    return {
      paydayDateStr: null,
      cycleEndDateStr: null,
      source: "none",
      totalDays: PAYDAY_CYCLE_DAYS,
      remainingDays: PAYDAY_CYCLE_DAYS,
      status: "no_date",
    };
  }

  const today = parseLocalDate(getLocalDateString())!;
  const elapsedDays = Math.round((today.getTime() - payday.getTime()) / MS_PER_DAY);
  const cycleEnd = new Date(
    payday.getFullYear(),
    payday.getMonth(),
    payday.getDate() + (PAYDAY_CYCLE_DAYS - 1)
  );
  const cycleEndDateStr = toLocalDateStr(cycleEnd);

  if (elapsedDays < 0) {
    return {
      paydayDateStr,
      cycleEndDateStr,
      source,
      totalDays: PAYDAY_CYCLE_DAYS,
      remainingDays: PAYDAY_CYCLE_DAYS,
      status: "upcoming",
    };
  }

  if (elapsedDays < PAYDAY_CYCLE_DAYS) {
    return {
      paydayDateStr,
      cycleEndDateStr,
      source,
      totalDays: PAYDAY_CYCLE_DAYS,
      remainingDays: PAYDAY_CYCLE_DAYS - elapsedDays,
      status: "active",
    };
  }

  return {
    paydayDateStr,
    cycleEndDateStr,
    source,
    totalDays: PAYDAY_CYCLE_DAYS,
    remainingDays: 0,
    status: "ended",
  };
}

function formatMonthLabel(monthStr: string): string {
  const months = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];
  const [y, m] = monthStr.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return monthStr;
  return `${months[m - 1]} ${y}`;
}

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

  // Ambil konfigurasi dompet aktif untuk bulan terpilih
  const activeConfig = useMemo<WalletAllocationConfig>(() => {
    const specific = walletConfigs[selectedMonth];
    if (specific && specific.percentages && specific.fixedAmounts) {
      return specific;
    }
    const fallback = walletConfigs["default"];
    if (fallback && fallback.percentages && fallback.fixedAmounts) {
      return { ...fallback, month: selectedMonth };
    }
    return FinanceStorage.getWalletConfigForMonth(selectedMonth);
  }, [walletConfigs, selectedMonth]);

  // Editor state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editMode, setEditMode] = useState<WalletAllocationMode>(activeConfig.mode);
  const [editCustomBudget, setEditCustomBudget] = useState<string>(
    activeConfig.customBudget && activeConfig.customBudget > 0
      ? activeConfig.customBudget.toLocaleString("id-ID")
      : ""
  );
  const [editPct, setEditPct] = useState(activeConfig.percentages);
  const [editFixed, setEditFixed] = useState({
    makan: activeConfig.fixedAmounts.makan.toLocaleString("id-ID"),
    keseharian: activeConfig.fixedAmounts.keseharian.toLocaleString("id-ID"),
    investasi: activeConfig.fixedAmounts.investasi.toLocaleString("id-ID"),
  });
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Inline edit batas maksimal langsung per dompet (berlaku khusus bulan terpilih)
  const [editingLimitWallet, setEditingLimitWallet] = useState<WalletId | null>(null);
  const [inlineLimitValue, setInlineLimitValue] = useState<string>("");
  const [isSavingInlineLimit, setIsSavingInlineLimit] = useState<boolean>(false);

  // Inline edit tanggal gajian untuk siklus 30 hari ke depan
  const [isEditingPayday, setIsEditingPayday] = useState<boolean>(false);
  const [inlinePaydayValue, setInlinePaydayValue] = useState<string>("");
  const [isSavingPayday, setIsSavingPayday] = useState<boolean>(false);

  // Expand rincian per dompet & edit transaksi
  const [expandedWallets, setExpandedWallets] = useState<Record<WalletId, boolean>>({
    makan: false,
    keseharian: false,
    investasi: false,
  });
  const [editingTx, setEditingTx] = useState<EditableTransaction | null>(null);

  // Data keuangan bulan terpilih
  const monthIncomes = useMemo(
    () => incomes.filter((i) => i.month === selectedMonth),
    [incomes, selectedMonth]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.month === selectedMonth),
    [expenses, selectedMonth]
  );
  const monthSavings = useMemo(
    () => savings.filter((s) => s.month === selectedMonth),
    [savings, selectedMonth]
  );

  const totalIncome = useMemo(
    () => monthIncomes.reduce((acc, i) => acc + i.amount, 0),
    [monthIncomes]
  );

  // Pengelompokan transaksi ke 3 dompet
  const walletItems = useMemo(() => {
    const makanExpenses: ExpenseItem[] = [];
    const keseharianExpenses: ExpenseItem[] = [];
    const investasiExpenses: ExpenseItem[] = [];

    for (const exp of monthExpenses) {
      const target = resolveExpenseWalletId(exp);
      if (target === "makan") {
        makanExpenses.push(exp);
      } else if (target === "investasi") {
        investasiExpenses.push(exp);
      } else {
        keseharianExpenses.push(exp);
      }
    }

    const salarySavings = monthSavings.filter((s) => s.fundingSource !== "external");
    const externalSavings = monthSavings.filter((s) => s.fundingSource === "external");

    return {
      makanExpenses,
      keseharianExpenses,
      investasiExpenses,
      salarySavings,
      externalSavings,
    };
  }, [monthExpenses, monthSavings]);

  // Perhitungan alokasi, realisasi, dan sisa tiap dompet
  const calculation = useMemo(() => {
    const hasCustomBudget =
      typeof activeConfig.customBudget === "number" && activeConfig.customBudget > 0;
    const basePool = hasCustomBudget ? activeConfig.customBudget! : totalIncome;

    let allocMakan = 0;
    let allocKeseharian = 0;
    let allocInvestasi = 0;

    if (activeConfig.mode === "percentage") {
      allocMakan = Math.round((basePool * (activeConfig.percentages.makan || 0)) / 100);
      allocKeseharian = Math.round(
        (basePool * (activeConfig.percentages.keseharian || 0)) / 100
      );
      allocInvestasi = Math.round(
        (basePool * (activeConfig.percentages.investasi || 0)) / 100
      );
    } else {
      allocMakan = activeConfig.fixedAmounts.makan || 0;
      allocKeseharian = activeConfig.fixedAmounts.keseharian || 0;
      allocInvestasi = activeConfig.fixedAmounts.investasi || 0;
    }

    const totalAllocated = allocMakan + allocKeseharian + allocInvestasi;
    const effectivePool =
      activeConfig.mode === "fixed"
        ? Math.max(basePool, totalAllocated)
        : basePool;
    const unallocated = Math.max(0, basePool - totalAllocated);
    const overAllocated = Math.max(0, totalAllocated - basePool);

    const spentMakan = walletItems.makanExpenses.reduce((a, b) => a + b.amount, 0);
    const spentKeseharian = walletItems.keseharianExpenses.reduce(
      (a, b) => a + b.amount,
      0
    );
    const realizedInvestasiSalary =
      walletItems.salarySavings.reduce((a, b) => a + b.amount, 0) +
      walletItems.investasiExpenses.reduce((a, b) => a + b.amount, 0);
    const externalInvestasi = walletItems.externalSavings.reduce(
      (a, b) => a + b.amount,
      0
    );

    const remMakan = allocMakan - spentMakan;
    const remKeseharian = allocKeseharian - spentKeseharian;
    const remInvestasi = allocInvestasi - realizedInvestasiSalary;

    const totalUsed = spentMakan + spentKeseharian + realizedInvestasiSalary;
    const totalRemainingFromAllocated = totalAllocated - totalUsed;

    const pctOf = (amount: number) =>
      effectivePool > 0 ? Math.round((amount / effectivePool) * 100) : 0;

    // Kategori terbesar di Dompet Keseharian
    const keseharianByCat = new Map<string, number>();
    for (const exp of walletItems.keseharianExpenses) {
      keseharianByCat.set(
        exp.category,
        (keseharianByCat.get(exp.category) || 0) + exp.amount
      );
    }
    let topKeseharianCat: { name: string; amount: number } | null = null;
    for (const [name, amount] of keseharianByCat.entries()) {
      if (!topKeseharianCat || amount > topKeseharianCat.amount) {
        topKeseharianCat = { name, amount };
      }
    }

    // Tentukan tanggal gajian untuk siklus 30 hari ke depan:
    // 1. Jika user mengatur tanggal gajian manual di bulan ini, pakai itu.
    // 2. Jika tidak, otomatis cari tanggal Gaji Pokok (atau pemasukan terbesar/terbaru) bulan ini.
    const autoGajiPokok = monthIncomes
      .filter((i) => i.category === "Gaji Pokok" && i.date)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const autoAnyIncome = monthIncomes
      .filter((i) => !!i.date)
      .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date))[0];
    const detectedIncomeDate = autoGajiPokok?.date || autoAnyIncome?.date || null;

    const customPaydayForMonth = walletConfigs[selectedMonth]?.paydayDate || null;
    const effectivePaydayDate = customPaydayForMonth || detectedIncomeDate;
    const paydaySource: "custom" | "income" | "none" = customPaydayForMonth
      ? "custom"
      : detectedIncomeDate
      ? "income"
      : "none";

    const paydayCycle = getPaydayCycleInfo(effectivePaydayDate, paydaySource);
    const dailyMakanBudget =
      paydayCycle.status === "ended"
        ? allocMakan > 0
          ? Math.floor(allocMakan / PAYDAY_CYCLE_DAYS)
          : 0
        : remMakan > 0
        ? Math.floor(remMakan / Math.max(1, paydayCycle.remainingDays))
        : 0;

    return {
      hasCustomBudget,
      basePool,
      effectivePool,
      totalAllocated,
      unallocated,
      overAllocated,
      allocMakan,
      allocKeseharian,
      allocInvestasi,
      spentMakan,
      spentKeseharian,
      realizedInvestasiSalary,
      externalInvestasi,
      remMakan,
      remKeseharian,
      remInvestasi,
      totalUsed,
      totalRemainingFromAllocated,
      pctMakan:
        activeConfig.mode === "percentage"
          ? activeConfig.percentages.makan
          : pctOf(allocMakan),
      pctKeseharian:
        activeConfig.mode === "percentage"
          ? activeConfig.percentages.keseharian
          : pctOf(allocKeseharian),
      pctInvestasi:
        activeConfig.mode === "percentage"
          ? activeConfig.percentages.investasi
          : pctOf(allocInvestasi),
      topKeseharianCat,
      paydayCycle,
      detectedIncomeDate,
      dailyMakanBudget,
    };
  }, [activeConfig, totalIncome, walletItems, selectedMonth, monthIncomes, walletConfigs]);

  // Kalkulasi live preview di panel editor
  const parseCurrencyInput = (raw: string) =>
    parseInt(raw.replace(/[^0-9]/g, ""), 10) || 0;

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

  const handleQuickMoveExpense = async (expense: ExpenseItem, targetWallet: WalletId) => {
    await FinanceStorage.updateExpense(expense.id, { walletId: targetWallet });
  };

  const toggleExpand = (id: WalletId) => {
    setExpandedWallets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatInputRupiah = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    return cleaned ? Number(cleaned).toLocaleString("id-ID") : "";
  };

  // Sinkronkan form editor setiap kali panel pengaturan dibuka
  const handleToggleEditor = () => {
    if (!isEditorOpen) {
      setEditMode(activeConfig.mode);
      setEditCustomBudget(
        activeConfig.customBudget && activeConfig.customBudget > 0
          ? activeConfig.customBudget.toLocaleString("id-ID")
          : ""
      );
      setEditPct({ ...activeConfig.percentages });
      setEditFixed({
        makan: calculation.allocMakan.toLocaleString("id-ID"),
        keseharian: calculation.allocKeseharian.toLocaleString("id-ID"),
        investasi: calculation.allocInvestasi.toLocaleString("id-ID"),
      });
      setSaveAsDefault(false);
      setSaveSuccess(null);
      setIsEditorOpen(true);
    } else {
      setIsEditorOpen(false);
    }
  };

  // Mulai edit batas maksimal langsung di kartu dompet (khusus bulan terpilih)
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
      const nextFixed = {
        makan: calculation.allocMakan,
        keseharian: calculation.allocKeseharian,
        investasi: calculation.allocInvestasi,
        [walletId]: parsedLimit,
      };
      await FinanceStorage.saveWalletConfig(
        selectedMonth,
        {
          mode: "fixed",
          customBudget: activeConfig.customBudget,
          paydayDate: walletConfigs[selectedMonth]?.paydayDate,
          percentages: activeConfig.percentages,
          fixedAmounts: nextFixed,
        },
        false
      );
      setEditingLimitWallet(null);
      setInlineLimitValue("");
    } finally {
      setIsSavingInlineLimit(false);
    }
  };

  // Mulai / simpan / reset tanggal gajian (siklus 30 hari ke depan)
  const startPaydayEdit = () => {
    setInlinePaydayValue(
      calculation.paydayCycle.paydayDateStr || getLocalDateString()
    );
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

  // Status progress bar pengeluaran
  const getExpenseProgressColor = (pct: number) => {
    if (pct > 100) return "bg-rose-600";
    if (pct >= 80) return "bg-amber-500";
    return "bg-emerald-600";
  };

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

  // Bar proporsi 3 dompet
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

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      {/* ============================================================== */}
      {/* HEADER PEMBAGIAN DOMPET                                        */}
      {/* ============================================================== */}
      <div
        className="rounded-3xl border p-4 sm:p-6 shadow-2xs transition-colors"
        style={{
          backgroundColor: theme.cardBg,
          borderColor: theme.cardBorder,
        }}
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
                  {formatMonthLabel(selectedMonth)}
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Bagi dana ke 3 pos utama: <strong>Makan</strong>,{" "}
                <strong>Keseharian/Keinginan</strong>, dan <strong>Investasi</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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

        {/* Ringkasan Global 3 Metrik */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
          {/* Metrik 1: Basis Dana */}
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
                ? `Gaji tercatat: ${mask(totalIncome)}`
                : activeConfig.mode === "percentage"
                ? `Mode Persentase (${activeConfig.percentages.makan}/${activeConfig.percentages.keseharian}/${activeConfig.percentages.investasi}%)`
                : `Mode Nominal Tetap (${mask(calculation.totalAllocated)})`}
            </p>
          </div>

          {/* Metrik 2: Total Terpakai / Terealisasi */}
          <div
            className="rounded-2xl border p-3.5 sm:p-4"
            style={{
              backgroundColor: theme.isDark ? "#0F172A" : "#FAF7F2",
              borderColor: theme.cardBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Terpakai & Diinvestasikan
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

          {/* Metrik 3: Sisa Dana di Dompet */}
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
                ? `Alokasi melebihi pemasukan sebesar ${mask(calculation.overAllocated)}`
                : "Seluruh dana 100% terbagi ke 3 dompet"}
            </p>
          </div>
        </div>

        {/* Visual Bar Proporsi Pembagian 3 Dompet */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-stone-500">
            <span>Porsi Pembagian 3 Dompet</span>
            <span className="font-mono text-stone-600">
              Total Alokasi: {mask(calculation.totalAllocated)}
            </span>
          </div>
          <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-stone-200/80 border border-stone-200/80">
            {barMakanW > 0 && (
              <div
                style={{ width: `${barMakanW}%` }}
                className="bg-amber-600 transition-all duration-500"
                title={`Dompet Makan: ${mask(calculation.allocMakan)}`}
              />
            )}
            {barKeseharianW > 0 && (
              <div
                style={{ width: `${barKeseharianW}%` }}
                className="bg-indigo-600 transition-all duration-500"
                title={`Dompet Keseharian/Keinginan: ${mask(calculation.allocKeseharian)}`}
              />
            )}
            {barInvestasiW > 0 && (
              <div
                style={{ width: `${barInvestasiW}%` }}
                className="bg-emerald-600 transition-all duration-500"
                title={`Dompet Investasi: ${mask(calculation.allocInvestasi)}`}
              />
            )}
            {barUnallocW > 0 && (
              <div
                style={{ width: `${barUnallocW}%` }}
                className="bg-stone-300 transition-all duration-500"
                title={`Belum teralokasi: ${mask(calculation.unallocated)}`}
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

        {/* Notice jika belum ada pemasukan sama sekali */}
        {calculation.basePool === 0 && activeConfig.mode === "percentage" && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 leading-relaxed">
                Belum ada pemasukan tercatat di bulan{" "}
                <strong>{formatMonthLabel(selectedMonth)}</strong>. Catat gaji terlebih
                dahulu atau klik <strong>Atur Pembagian</strong> untuk mengisi nominal
                jatah masing-masing dompet secara langsung.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleEditor}
              className="px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shrink-0 cursor-pointer transition"
            >
              Atur Jatah Dompet
            </button>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* PANEL EDITOR PENGATURAN PEMBAGIAN DOMPET                       */}
      {/* ============================================================== */}
      {isEditorOpen && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-3xl border p-4 sm:p-6 shadow-sm space-y-5 animate-fade-in"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.cardBorder,
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4" style={{ borderColor: theme.cardBorder }}>
            <div>
              <h2 className="text-base sm:text-lg font-black" style={{ color: theme.textColor }}>
                Atur Porsi 3 Dompet ({formatMonthLabel(selectedMonth)})
              </h2>
              <p className="text-xs text-stone-500">
                Pilih pembagian otomatis berdasarkan persentase gaji atau tentukan nominal Rupiah langsung.
              </p>
            </div>

            {/* Switch Mode Batas Maksimal vs Persentase */}
            <div className="flex items-center p-1 rounded-2xl bg-stone-100 border border-[#E8E2D8] self-start">
              <button
                type="button"
                onClick={() => {
                  setEditMode("fixed");
                  setEditFixed({
                    makan: calculation.allocMakan.toLocaleString("id-ID"),
                    keseharian: calculation.allocKeseharian.toLocaleString("id-ID"),
                    investasi: calculation.allocInvestasi.toLocaleString("id-ID"),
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
              {/* Preset Cepat */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Preset Populer
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PRESETS.map((preset) => {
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

              {/* Basis Dana Opsional */}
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
                <p className="text-[11px] text-stone-400">
                  Biarkan kosong agar otomatis mengikuti total pemasukan bulan ini.
                </p>
              </div>

              {/* 3 Slider & Input Persentase */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Makan */}
                <div className="p-3.5 rounded-2xl border border-amber-200/80 bg-amber-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                      <Utensils className="w-3.5 h-3.5 text-amber-700" />
                      1. Dompet Makan
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editPct.makan}
                        onChange={(e) =>
                          setEditPct((p) => ({
                            ...p,
                            makan: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-amber-200 text-right text-xs font-black text-amber-900 outline-none focus:border-amber-600"
                      />
                      <span className="text-xs font-bold text-amber-800">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editPct.makan}
                    onChange={(e) =>
                      setEditPct((p) => ({ ...p, makan: Number(e.target.value) }))
                    }
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                  <p className="text-xs font-mono font-bold text-amber-900">
                    = {formatRupiah(Math.round((editorBasePool * editPct.makan) / 100))}
                  </p>
                </div>

                {/* Keseharian */}
                <div className="p-3.5 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-indigo-900 flex items-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 text-indigo-700" />
                      2. Keseharian / Keinginan
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editPct.keseharian}
                        onChange={(e) =>
                          setEditPct((p) => ({
                            ...p,
                            keseharian: Math.max(
                              0,
                              Math.min(100, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-indigo-200 text-right text-xs font-black text-indigo-900 outline-none focus:border-indigo-600"
                      />
                      <span className="text-xs font-bold text-indigo-800">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editPct.keseharian}
                    onChange={(e) =>
                      setEditPct((p) => ({ ...p, keseharian: Number(e.target.value) }))
                    }
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                  <p className="text-xs font-mono font-bold text-indigo-900">
                    = {formatRupiah(Math.round((editorBasePool * editPct.keseharian) / 100))}
                  </p>
                </div>

                {/* Investasi */}
                <div className="p-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                      3. Dompet Investasi
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editPct.investasi}
                        onChange={(e) =>
                          setEditPct((p) => ({
                            ...p,
                            investasi: Math.max(
                              0,
                              Math.min(100, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="w-14 px-2 py-1 rounded-lg bg-white border border-emerald-200 text-right text-xs font-black text-emerald-900 outline-none focus:border-emerald-600"
                      />
                      <span className="text-xs font-bold text-emerald-800">%</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={editPct.investasi}
                    onChange={(e) =>
                      setEditPct((p) => ({ ...p, investasi: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <p className="text-xs font-mono font-bold text-emerald-900">
                    = {formatRupiah(Math.round((editorBasePool * editPct.investasi) / 100))}
                  </p>
                </div>
              </div>

              {/* Indikator Total Persentase */}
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
            /* MODE NOMINAL LANGSUNG */
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Makan Fixed */}
                <div className="p-3.5 rounded-2xl border border-amber-200/80 bg-amber-50/40 space-y-2">
                  <label className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-amber-700" />
                    1. Batas Maksimal Makan
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-amber-800">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editFixed.makan}
                      onChange={(e) =>
                        setEditFixed((f) => ({
                          ...f,
                          makan: formatInputRupiah(e.target.value),
                        }))
                      }
                      placeholder="1.500.000"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-amber-200 text-sm font-black text-amber-950 outline-none focus:border-amber-600"
                    />
                  </div>
                </div>

                {/* Keseharian Fixed */}
                <div className="p-3.5 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 space-y-2">
                  <label className="text-xs font-black text-indigo-900 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-indigo-700" />
                    2. Batas Maksimal Keseharian
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-indigo-800">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editFixed.keseharian}
                      onChange={(e) =>
                        setEditFixed((f) => ({
                          ...f,
                          keseharian: formatInputRupiah(e.target.value),
                        }))
                      }
                      placeholder="1.500.000"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-indigo-200 text-sm font-black text-indigo-950 outline-none focus:border-indigo-600"
                    />
                  </div>
                </div>

                {/* Investasi Fixed */}
                <div className="p-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/40 space-y-2">
                  <label className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                    3. Batas / Target Investasi
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-emerald-800">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={editFixed.investasi}
                      onChange={(e) =>
                        setEditFixed((f) => ({
                          ...f,
                          investasi: formatInputRupiah(e.target.value),
                        }))
                      }
                      placeholder="1.000.000"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-emerald-200 text-sm font-black text-emerald-950 outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-[#E8E2D8] bg-[#FAF7F2] text-xs font-bold text-stone-700 flex flex-wrap items-center justify-between gap-2">
                <span>Total Jatah 3 Dompet: {formatRupiah(editorTotalFixed)}</span>
                <span className="text-stone-500 font-mono">
                  Pemasukan bulan ini: {formatRupiah(totalIncome)}
                </span>
              </div>
            </div>
          )}

          {/* Opsi simpan sebagai default & tombol submit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: theme.cardBorder }}>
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

      {/* ============================================================== */}
      {/* 3 KARTU DOMPET UTAMA                                           */}
      {/* ============================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* ==================== DOMPET 1: MAKAN ==================== */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm transition-all"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: calculation.remMakan < 0 ? "#FECDD3" : theme.cardBorder,
          }}
        >
          <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200/90 text-amber-700 flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                    Dompet 1 • {calculation.pctMakan}%
                  </span>
                  <h2
                    className="text-base sm:text-lg font-black mt-1 leading-tight"
                    style={{ color: theme.textColor }}
                  >
                    Dompet Makan
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs text-stone-500 leading-relaxed">
              Otomatis menangkap pengeluaran yang judul atau catatannya mengandung kata{" "}
              <strong>&quot;makan&quot;</strong> (atau dipilih langsung ke Dompet Makan).
            </p>

            {/* Saldo Sisa & Batas Maksimal Utama */}
            <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    calculation.remMakan < 0
                      ? "bg-rose-100 text-rose-700"
                      : makanUsagePct >= 80
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {calculation.remMakan < 0
                    ? "Overbudget"
                    : makanUsagePct >= 80
                    ? "Hampir Habis"
                    : "Aman"}
                </span>

                {editingLimitWallet !== "makan" && (
                  <button
                    type="button"
                    onClick={() => startInlineLimitEdit("makan", calculation.allocMakan)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-200 text-[10px] font-bold text-amber-900 transition cursor-pointer"
                    title={`Ubah batas maksimal Dompet Makan untuk ${formatMonthLabel(selectedMonth)}`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Atur Batas</span>
                  </button>
                )}
              </div>

              {/* 2 Kolom: Sisa Dompet & Batas Maksimal */}
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                    Sisa Dompet
                  </span>
                  <p
                    className={`text-lg sm:text-xl font-black font-mono tracking-tight mt-0.5 truncate ${
                      calculation.remMakan < 0 ? "text-rose-600" : "text-amber-900"
                    }`}
                  >
                    {mask(calculation.remMakan)}
                  </p>
                </div>

                <div className="min-w-0 text-right border-l border-amber-200/70 pl-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800/80 block">
                    Batas Maksimal
                  </span>
                  <p className="text-base sm:text-lg font-black font-mono tracking-tight text-stone-800 mt-0.5 truncate">
                    {mask(calculation.allocMakan)}
                  </p>
                </div>
              </div>

              {/* Form Input Cepat Batas Maksimal (Inline) */}
              {editingLimitWallet === "makan" && (
                <div className="p-2.5 rounded-xl bg-white border border-amber-300 shadow-2xs space-y-2">
                  <label className="text-[10px] font-bold text-amber-900 block">
                    Batas Maksimal Makan ({formatMonthLabel(selectedMonth)}):
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-amber-800">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={inlineLimitValue}
                        onChange={(e) => setInlineLimitValue(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveInlineLimit("makan");
                          } else if (e.key === "Escape") {
                            cancelInlineLimitEdit();
                          }
                        }}
                        placeholder="0"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-amber-50/40 border border-amber-200 text-xs font-black text-stone-900 outline-none focus:border-amber-600"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isSavingInlineLimit}
                      onClick={() => handleSaveInlineLimit("makan")}
                      className="p-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white cursor-pointer disabled:opacity-50"
                      title="Simpan Batas"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelInlineLimitEdit}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-white border border-amber-200/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getExpenseProgressColor(
                      makanUsagePct
                    )}`}
                    style={{ width: `${Math.min(100, Math.max(0, makanUsagePct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                  <span>Terpakai: {mask(calculation.spentMakan)}</span>
                  <span>{makanUsagePct}% dari batas</span>
                </div>
              </div>
            </div>

            {/* Info Harian Praktis (Siklus 30 Hari dari Tanggal Gajian) */}
            <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    {calculation.paydayCycle.status === "active"
                      ? `Jatah Aman / Hari (${calculation.paydayCycle.remainingDays} hari lagi)`
                      : calculation.paydayCycle.status === "upcoming"
                      ? `Jatah Aman / Hari (${calculation.paydayCycle.totalDays} hari ke depan)`
                      : calculation.paydayCycle.status === "ended"
                      ? `Siklus 30 Hari Selesai • Rata-rata / Hari`
                      : `Jatah Aman / Hari (30 hari ke depan)`}
                  </p>
                  <p className="text-sm font-black font-mono text-stone-800 mt-0.5">
                    {mask(calculation.dailyMakanBudget)}
                    <span className="text-[10px] font-sans font-semibold text-stone-400">
                      {" "}
                      / hari
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={startPaydayEdit}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-amber-50 border border-[#E8E2D8] text-[10px] font-bold text-stone-600 shrink-0 cursor-pointer transition"
                  title="Ubah tanggal gajian untuk hitungan 30 hari ke depan"
                >
                  <Calendar className="w-3 h-3 text-amber-700" />
                  <span>Tgl Gajian</span>
                </button>
              </div>

              <p className="text-[10px] text-stone-500 leading-snug">
                {calculation.paydayCycle.paydayDateStr &&
                calculation.paydayCycle.cycleEndDateStr ? (
                  <>
                    Gajian{" "}
                    <strong className="text-stone-700">
                      {formatTanggalIndo(calculation.paydayCycle.paydayDateStr)}
                    </strong>{" "}
                    • 30 hari s/d{" "}
                    <strong className="text-stone-700">
                      {formatTanggalIndo(calculation.paydayCycle.cycleEndDateStr)}
                    </strong>
                  </>
                ) : (
                  <>
                    Belum ada tanggal gajian tercatat (dihitung 30 hari penuh). Klik{" "}
                    <strong>Tgl Gajian</strong> untuk mengatur.
                  </>
                )}
              </p>

              {/* Form Inline Ubah Tanggal Gajian */}
              {isEditingPayday && (
                <div className="pt-2 border-t border-[#E8E2D8] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-bold text-stone-700">
                      Pilih Tanggal Gajian (Siklus 30 Hari):
                    </label>
                    {calculation.paydayCycle.source === "custom" &&
                      calculation.detectedIncomeDate && (
                        <button
                          type="button"
                          disabled={isSavingPayday}
                          onClick={() => handleSavePaydayDate(undefined)}
                          className="text-[10px] font-bold text-amber-800 hover:underline cursor-pointer"
                        >
                          Reset Otomatis
                        </button>
                      )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={inlinePaydayValue}
                      onChange={(e) => setInlinePaydayValue(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold text-stone-800 outline-none focus:border-amber-600"
                    />
                    <button
                      type="button"
                      disabled={isSavingPayday || !inlinePaydayValue}
                      onClick={() => handleSavePaydayDate(inlinePaydayValue)}
                      className="p-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white cursor-pointer disabled:opacity-50"
                      title="Simpan Tanggal Gajian"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditingPayday(false)}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Aksi & Rincian */}
          <div className="mt-4 pt-3 border-t space-y-2.5" style={{ borderColor: theme.cardBorder }}>
            <button
              type="button"
              onClick={() => onOpenQuickAddForWallet("makan")}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold shadow-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Pengeluaran Makan</span>
            </button>

            <button
              type="button"
              onClick={() => toggleExpand("makan")}
              className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E8E2D8] text-xs font-bold text-stone-600 flex items-center justify-between cursor-pointer transition"
            >
              <span>Rincian Transaksi ({walletItems.makanExpenses.length})</span>
              {expandedWallets.makan ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {expandedWallets.makan && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {walletItems.makanExpenses.length === 0 ? (
                  <p className="text-[11px] text-stone-400 text-center py-3">
                    Belum ada transaksi makan di bulan ini.
                  </p>
                ) : (
                  walletItems.makanExpenses.map((exp) => (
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
                        <span className="text-xs font-black font-mono text-amber-900">
                          {mask(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickMoveExpense(exp, "keseharian")}
                          className="p-1 rounded-lg text-stone-400 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          title="Pindahkan ke Dompet Keseharian"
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
                              walletId: exp.walletId || "makan",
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
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* ==================== DOMPET 2: KESEHARIAN / KEINGINAN ==================== */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm transition-all"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: calculation.remKeseharian < 0 ? "#FECDD3" : theme.cardBorder,
          }}
        >
          <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200/90 text-indigo-700 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-full">
                    Dompet 2 • {calculation.pctKeseharian}%
                  </span>
                  <h2
                    className="text-base sm:text-lg font-black mt-1 leading-tight"
                    style={{ color: theme.textColor }}
                  >
                    Keseharian & Keinginan
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs text-stone-500 leading-relaxed">
              Otomatis menampung seluruh total pengeluaran selain yang bertuliskan{" "}
              <strong>&quot;makan&quot;</strong> (belanja, baju, transport, tagihan, keinginan, dll).
            </p>

            {/* Saldo Sisa & Batas Maksimal Utama */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-200/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    calculation.remKeseharian < 0
                      ? "bg-rose-100 text-rose-700"
                      : keseharianUsagePct >= 80
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {calculation.remKeseharian < 0
                    ? "Overbudget"
                    : keseharianUsagePct >= 80
                    ? "Hampir Habis"
                    : "Aman"}
                </span>

                {editingLimitWallet !== "keseharian" && (
                  <button
                    type="button"
                    onClick={() =>
                      startInlineLimitEdit("keseharian", calculation.allocKeseharian)
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-indigo-100/70 border border-indigo-200 text-[10px] font-bold text-indigo-900 transition cursor-pointer"
                    title={`Ubah batas maksimal Dompet Keseharian untuk ${formatMonthLabel(selectedMonth)}`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Atur Batas</span>
                  </button>
                )}
              </div>

              {/* 2 Kolom: Sisa Dompet & Batas Maksimal */}
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                    Sisa Dompet
                  </span>
                  <p
                    className={`text-lg sm:text-xl font-black font-mono tracking-tight mt-0.5 truncate ${
                      calculation.remKeseharian < 0 ? "text-rose-600" : "text-indigo-950"
                    }`}
                  >
                    {mask(calculation.remKeseharian)}
                  </p>
                </div>

                <div className="min-w-0 text-right border-l border-indigo-200/70 pl-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800/80 block">
                    Batas Maksimal
                  </span>
                  <p className="text-base sm:text-lg font-black font-mono tracking-tight text-stone-800 mt-0.5 truncate">
                    {mask(calculation.allocKeseharian)}
                  </p>
                </div>
              </div>

              {/* Form Input Cepat Batas Maksimal (Inline) */}
              {editingLimitWallet === "keseharian" && (
                <div className="p-2.5 rounded-xl bg-white border border-indigo-300 shadow-2xs space-y-2">
                  <label className="text-[10px] font-bold text-indigo-900 block">
                    Batas Maksimal Keseharian ({formatMonthLabel(selectedMonth)}):
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-indigo-800">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={inlineLimitValue}
                        onChange={(e) => setInlineLimitValue(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveInlineLimit("keseharian");
                          } else if (e.key === "Escape") {
                            cancelInlineLimitEdit();
                          }
                        }}
                        placeholder="0"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-indigo-50/40 border border-indigo-200 text-xs font-black text-stone-900 outline-none focus:border-indigo-600"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isSavingInlineLimit}
                      onClick={() => handleSaveInlineLimit("keseharian")}
                      className="p-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white cursor-pointer disabled:opacity-50"
                      title="Simpan Batas"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelInlineLimitEdit}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-white border border-indigo-200/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getExpenseProgressColor(
                      keseharianUsagePct
                    )}`}
                    style={{ width: `${Math.min(100, Math.max(0, keseharianUsagePct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                  <span>Terpakai: {mask(calculation.spentKeseharian)}</span>
                  <span>{keseharianUsagePct}% dari batas</span>
                </div>
              </div>
            </div>

            {/* Info Kategori Terbesar */}
            <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Pos Terbesar Bulan Ini
                </p>
                <p className="text-xs font-black text-stone-800 truncate mt-0.5">
                  {calculation.topKeseharianCat
                    ? `${calculation.topKeseharianCat.name} (${mask(
                        calculation.topKeseharianCat.amount
                      )})`
                    : "Belum ada pengeluaran"}
                </p>
              </div>
              <span className="text-xs font-bold text-indigo-800 bg-indigo-100/70 px-2.5 py-1 rounded-xl shrink-0">
                {keseharianUsagePct}% terpakai
              </span>
            </div>
          </div>

          {/* Aksi & Rincian */}
          <div className="mt-4 pt-3 border-t space-y-2.5" style={{ borderColor: theme.cardBorder }}>
            <button
              type="button"
              onClick={() => onOpenQuickAddForWallet("keseharian")}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold shadow-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Keseharian / Keinginan</span>
            </button>

            <button
              type="button"
              onClick={() => toggleExpand("keseharian")}
              className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E8E2D8] text-xs font-bold text-stone-600 flex items-center justify-between cursor-pointer transition"
            >
              <span>Rincian Transaksi ({walletItems.keseharianExpenses.length})</span>
              {expandedWallets.keseharian ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {expandedWallets.keseharian && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {walletItems.keseharianExpenses.length === 0 ? (
                  <p className="text-[11px] text-stone-400 text-center py-3">
                    Belum ada transaksi keseharian / keinginan di bulan ini.
                  </p>
                ) : (
                  walletItems.keseharianExpenses.map((exp) => (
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
                        <span className="text-xs font-black font-mono text-indigo-950">
                          {mask(exp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickMoveExpense(exp, "makan")}
                          className="p-1 rounded-lg text-stone-400 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                          title="Pindahkan ke Dompet Makan"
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
                              walletId: exp.walletId || "keseharian",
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
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* ==================== DOMPET 3: INVESTASI ==================== */}
        <div
          className="rounded-3xl border p-5 flex flex-col justify-between shadow-2xs hover:shadow-sm transition-all"
          style={{
            backgroundColor: theme.cardBg,
            borderColor: theme.cardBorder,
          }}
        >
          <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200/90 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                    Dompet 3 • {calculation.pctInvestasi}%
                  </span>
                  <h2
                    className="text-base sm:text-lg font-black mt-1 leading-tight"
                    style={{ color: theme.textColor }}
                  >
                    Dompet Investasi
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs text-stone-500 leading-relaxed">
              Dana masa depan: Reksa Dana Pasar Uang, tabungan reguler, dana darurat, dan celengan target.
            </p>

            {/* Pencapaian & Batas / Target Investasi */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    investasiProgressPct >= 100
                      ? "bg-emerald-100 text-emerald-800"
                      : investasiProgressPct > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-stone-100 text-stone-600"
                  }`}
                >
                  {investasiProgressPct >= 100
                    ? "Target Tercapai!"
                    : `${investasiProgressPct}% Tercapai`}
                </span>

                {editingLimitWallet !== "investasi" && (
                  <button
                    type="button"
                    onClick={() =>
                      startInlineLimitEdit("investasi", calculation.allocInvestasi)
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-emerald-100/70 border border-emerald-200 text-[10px] font-bold text-emerald-900 transition cursor-pointer"
                    title={`Ubah batas/target Dompet Investasi untuk ${formatMonthLabel(selectedMonth)}`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Atur Batas</span>
                  </button>
                )}
              </div>

              {/* 2 Kolom: Sudah Diinvestasikan & Batas / Target */}
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                    Sudah Disetor
                  </span>
                  <p className="text-lg sm:text-xl font-black font-mono tracking-tight text-emerald-800 mt-0.5 truncate">
                    {mask(calculation.realizedInvestasiSalary)}
                  </p>
                </div>

                <div className="min-w-0 text-right border-l border-emerald-200/70 pl-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800/80 block">
                    Batas / Target
                  </span>
                  <p className="text-base sm:text-lg font-black font-mono tracking-tight text-stone-800 mt-0.5 truncate">
                    {mask(calculation.allocInvestasi)}
                  </p>
                </div>
              </div>

              {/* Form Input Cepat Batas / Target Investasi (Inline) */}
              {editingLimitWallet === "investasi" && (
                <div className="p-2.5 rounded-xl bg-white border border-emerald-300 shadow-2xs space-y-2">
                  <label className="text-[10px] font-bold text-emerald-900 block">
                    Batas / Target Investasi ({formatMonthLabel(selectedMonth)}):
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-emerald-800">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={inlineLimitValue}
                        onChange={(e) => setInlineLimitValue(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveInlineLimit("investasi");
                          } else if (e.key === "Escape") {
                            cancelInlineLimitEdit();
                          }
                        }}
                        placeholder="0"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-emerald-50/40 border border-emerald-200 text-xs font-black text-stone-900 outline-none focus:border-emerald-600"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isSavingInlineLimit}
                      onClick={() => handleSaveInlineLimit("investasi")}
                      className="p-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-50"
                      title="Simpan Batas"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelInlineLimitEdit}
                      className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 cursor-pointer"
                      title="Batal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Progress Bar Target Investasi */}
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-white border border-emerald-200/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(0, investasiProgressPct))}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
                  <span>
                    {calculation.remInvestasi > 0
                      ? `Kurang: ${mask(calculation.remInvestasi)}`
                      : `Surplus: ${mask(Math.abs(calculation.remInvestasi))}`}
                  </span>
                  <span>{investasiProgressPct}% dari batas</span>
                </div>
              </div>
            </div>

            {/* Info Tambahan Tabungan Eksternal / Link Portofolio */}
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
          </div>

          {/* Aksi & Rincian */}
          <div className="mt-4 pt-3 border-t space-y-2.5" style={{ borderColor: theme.cardBorder }}>
            <button
              type="button"
              onClick={() => onOpenQuickAddForWallet("investasi")}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Setor ke Dompet Investasi</span>
            </button>

            <button
              type="button"
              onClick={() => toggleExpand("investasi")}
              className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] hover:bg-stone-100 border border-[#E8E2D8] text-xs font-bold text-stone-600 flex items-center justify-between cursor-pointer transition"
            >
              <span>
                Rincian Setoran (
                {walletItems.salarySavings.length + walletItems.investasiExpenses.length})
              </span>
              {expandedWallets.investasi ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {expandedWallets.investasi && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {walletItems.salarySavings.length === 0 &&
                walletItems.investasiExpenses.length === 0 ? (
                  <p className="text-[11px] text-stone-400 text-center py-3">
                    Belum ada setoran investasi dari gaji di bulan ini.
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
                                walletId: exp.walletId || "investasi",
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
                )}
              </div>
            )}
          </div>
        </div>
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
