import {
  IncomeItem,
  ExpenseItem,
  SavingsAllocation,
  WalletAllocationConfig,
  resolveExpenseWalletId,
} from "@/types/finance";
import { getLocalDateString } from "@/lib/storage";

export const PAYDAY_CYCLE_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const WALLET_PRESETS: Array<{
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

export interface PaydayCycleInfo {
  paydayDateStr: string | null;
  cycleEndDateStr: string | null;
  source: "custom" | "income" | "none";
  totalDays: number;
  remainingDays: number;
  elapsedDays: number;
  status: "active" | "upcoming" | "ended" | "no_date";
}

export function parseLocalDate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatMonthLabel(monthStr: string): string {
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

export function parseCurrencyInput(raw: string): number {
  return parseInt(raw.replace(/[^0-9]/g, ""), 10) || 0;
}

export function formatInputRupiah(raw: string): string {
  const cleaned = raw.replace(/[^0-9]/g, "");
  return cleaned ? Number(cleaned).toLocaleString("id-ID") : "";
}

/**
 * Menghitung info siklus 30 hari ke depan sejak tanggal gajian (lokal, tanpa shift UTC).
 */
export function getPaydayCycleInfo(
  paydayDateStr: string | null,
  source: "custom" | "income" | "none"
): PaydayCycleInfo {
  const payday = parseLocalDate(paydayDateStr || undefined);
  if (!payday || !paydayDateStr) {
    return {
      paydayDateStr: null,
      cycleEndDateStr: null,
      source: "none",
      totalDays: PAYDAY_CYCLE_DAYS,
      remainingDays: PAYDAY_CYCLE_DAYS,
      elapsedDays: 0,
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
      elapsedDays: 0,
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
      elapsedDays,
      status: "active",
    };
  }

  return {
    paydayDateStr,
    cycleEndDateStr,
    source,
    totalDays: PAYDAY_CYCLE_DAYS,
    remainingDays: 0,
    elapsedDays: PAYDAY_CYCLE_DAYS,
    status: "ended",
  };
}

/**
 * Deteksi tanggal gajian dari pemasukan bulan ini (hanya kategori Gaji Pokok atau Tunjangan,
 * bukan hasil investasi/sampingan agar tidak salah mendeteksi tanggal gajian).
 */
export function detectPaydayDateFromIncomes(monthIncomes: IncomeItem[]): string | null {
  const gajiPokok = monthIncomes
    .filter((i) => i.category === "Gaji Pokok" && !!i.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (gajiPokok) return gajiPokok.date;

  const tunjangan = monthIncomes
    .filter((i) => i.category === "Tunjangan" && !!i.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return tunjangan?.date || null;
}

export interface WalletSummaryResult {
  hasCustomBudget: boolean;
  basePool: number;
  effectivePool: number;
  totalIncome: number;
  totalAllocated: number;
  unallocated: number;
  overAllocated: number;
  allocMakan: number;
  allocKeseharian: number;
  allocInvestasi: number;
  spentMakan: number;
  spentKeseharian: number;
  realizedInvestasiSalary: number;
  externalInvestasi: number;
  remMakan: number;
  remKeseharian: number;
  remInvestasi: number;
  totalUsed: number;
  totalRemainingFromAllocated: number;
  pctMakan: number;
  pctKeseharian: number;
  pctInvestasi: number;
  topKeseharianCat: { name: string; amount: number } | null;
  paydayCycle: PaydayCycleInfo;
  detectedIncomeDate: string | null;
  isCycleFiltered: boolean;
  dailyMakanBudget: number;
  dailyKeseharianBudget: number;
  avgSpentMakanPerDay: number;
  avgSpentKeseharianPerDay: number;
  walletItems: {
    makanExpenses: ExpenseItem[];
    keseharianExpenses: ExpenseItem[];
    investasiExpenses: ExpenseItem[];
    salarySavings: SavingsAllocation[];
    externalSavings: SavingsAllocation[];
  };
}

export function computeWalletSummary(params: {
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  savings: SavingsAllocation[];
  activeConfig: WalletAllocationConfig;
  customPaydayForMonth: string | null;
  selectedMonth: string;
  filterByCycle: boolean;
}): WalletSummaryResult {
  const {
    incomes,
    expenses,
    savings,
    activeConfig,
    customPaydayForMonth,
    selectedMonth,
    filterByCycle,
  } = params;

  const monthIncomes = incomes.filter((i) => i.month === selectedMonth);
  const detectedIncomeDate = detectPaydayDateFromIncomes(monthIncomes);
  const effectivePaydayDate = customPaydayForMonth || detectedIncomeDate;
  const paydaySource: "custom" | "income" | "none" = customPaydayForMonth
    ? "custom"
    : detectedIncomeDate
    ? "income"
    : "none";

  const paydayCycle = getPaydayCycleInfo(effectivePaydayDate, paydaySource);
  const isCycleFiltered = Boolean(
    filterByCycle && paydayCycle.paydayDateStr && paydayCycle.cycleEndDateStr
  );

  // Filter pemasukan, pengeluaran & tabungan mengikuti siklus 30 hari bila tanggal gajian tersedia & aktif,
  // atau bulan kalender sebagai fallback.
  const inPeriod = (dateStr?: string, monthStr?: string): boolean => {
    if (isCycleFiltered && dateStr && paydayCycle.paydayDateStr && paydayCycle.cycleEndDateStr) {
      return (
        dateStr >= paydayCycle.paydayDateStr && dateStr <= paydayCycle.cycleEndDateStr
      );
    }
    return monthStr === selectedMonth;
  };

  const periodIncomes = incomes.filter((i) => inPeriod(i.date, i.month));
  const periodExpenses = expenses.filter((e) => inPeriod(e.date, e.month));
  const periodSavings = savings.filter((s) => inPeriod(s.date, s.month));

  const totalIncome = periodIncomes.reduce((acc, i) => acc + i.amount, 0);

  const makanExpenses: ExpenseItem[] = [];
  const keseharianExpenses: ExpenseItem[] = [];
  const investasiExpenses: ExpenseItem[] = [];

  for (const exp of periodExpenses) {
    const target = resolveExpenseWalletId(exp);
    if (target === "makan") {
      makanExpenses.push(exp);
    } else if (target === "investasi") {
      investasiExpenses.push(exp);
    } else {
      keseharianExpenses.push(exp);
    }
  }

  const salarySavings = periodSavings.filter((s) => s.fundingSource !== "external");
  const externalSavings = periodSavings.filter((s) => s.fundingSource === "external");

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
    activeConfig.mode === "fixed" ? Math.max(basePool, totalAllocated) : basePool;
  const unallocated = Math.max(0, basePool - totalAllocated);
  const overAllocated = Math.max(0, totalAllocated - basePool);

  const spentMakan = makanExpenses.reduce((a, b) => a + b.amount, 0);
  const spentKeseharian = keseharianExpenses.reduce((a, b) => a + b.amount, 0);
  const realizedInvestasiSalary =
    salarySavings.reduce((a, b) => a + b.amount, 0) +
    investasiExpenses.reduce((a, b) => a + b.amount, 0);
  const externalInvestasi = externalSavings.reduce((a, b) => a + b.amount, 0);

  const remMakan = allocMakan - spentMakan;
  const remKeseharian = allocKeseharian - spentKeseharian;
  const remInvestasi = allocInvestasi - realizedInvestasiSalary;

  const totalUsed = spentMakan + spentKeseharian + realizedInvestasiSalary;
  const totalRemainingFromAllocated = totalAllocated - totalUsed;

  const pctOf = (amount: number) =>
    effectivePool > 0 ? Math.round((amount / effectivePool) * 100) : 0;

  // Kategori terbesar di Dompet Keseharian
  const keseharianByCat = new Map<string, number>();
  for (const exp of keseharianExpenses) {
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

  const divisor = Math.max(1, paydayCycle.remainingDays);
  const dailyMakanBudget =
    paydayCycle.status === "ended"
      ? 0
      : remMakan > 0
      ? Math.floor(remMakan / divisor)
      : 0;
  const dailyKeseharianBudget =
    paydayCycle.status === "ended"
      ? 0
      : remKeseharian > 0
      ? Math.floor(remKeseharian / divisor)
      : 0;

  const avgSpentMakanPerDay = Math.round(spentMakan / PAYDAY_CYCLE_DAYS);
  const avgSpentKeseharianPerDay = Math.round(spentKeseharian / PAYDAY_CYCLE_DAYS);

  return {
    hasCustomBudget,
    basePool,
    effectivePool,
    totalIncome,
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
    isCycleFiltered,
    dailyMakanBudget,
    dailyKeseharianBudget,
    avgSpentMakanPerDay,
    avgSpentKeseharianPerDay,
    walletItems: {
      makanExpenses,
      keseharianExpenses,
      investasiExpenses,
      salarySavings,
      externalSavings,
    },
  };
}
