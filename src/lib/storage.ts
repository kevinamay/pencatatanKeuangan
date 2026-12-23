import { rtdb } from "./firebase";
import {
  ref,
  onValue,
  set,
  push,
  remove,
  update,
} from "firebase/database";
import {
  IncomeItem,
  ExpenseItem,
  ExpenseCategory,
  SavingsAllocation,
  SavingsTargetType,
  MoneyMarketProduct,
  PlannedItem,
  FinancialGoal,
  DebtItem,
  DebtPayment,
  WalletAllocationConfig,
  DEFAULT_WALLET_CONFIG,
  isSavingsMatchingMMProduct,
} from "@/types/finance";

// Storage keys untuk fallback lokal (v6 - Clean Slate Fresh Start)
const LOCAL_STORAGE_KEYS = {
  INCOMES: "keuangan_incomes_v6",
  EXPENSES: "keuangan_expenses_v6",
  SAVINGS: "keuangan_savings_v6",
  MONEY_MARKET: "keuangan_money_market_v6",
  PLANNED_ITEMS: "keuangan_planned_v2",
  GOALS: "keuangan_goals_v2",
  DEBTS: "keuangan_debts_v1",
  WALLET_CONFIGS: "keuangan_wallet_configs_v1",
};

// Helper sanitasi objek untuk Firebase RTDB (menghapus undefined agar set / update tidak crash)
export function cleanForFirebase<T extends Record<string, any>>(obj: T): any {
  if (!obj || typeof obj !== "object") return obj;
  const cleaned: any = Array.isArray(obj) ? [] : {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      if (val !== null && typeof val === "object" && !(val instanceof Date)) {
        cleaned[key] = cleanForFirebase(val);
      } else {
        cleaned[key] = val;
      }
    }
  }
  return cleaned;
}

// Data Awal Bersih (Clean Empty State)
const DEFAULT_INCOMES: IncomeItem[] = [];
const DEFAULT_EXPENSES: ExpenseItem[] = [];
const DEFAULT_SAVINGS: SavingsAllocation[] = [];
const DEFAULT_MONEY_MARKET: MoneyMarketProduct[] = [];
const DEFAULT_PLANNED_ITEMS: PlannedItem[] = [];
const DEFAULT_GOALS: FinancialGoal[] = [];
const DEFAULT_DEBTS: DebtItem[] = [];
const DEFAULT_WALLET_CONFIGS: Record<string, WalletAllocationConfig> = {};

// Helper: Format Rupiah
export function formatRupiah(value: number | string | undefined | null): string {
  const num = typeof value === "string" ? parseFloat(value) : (value ?? 0);
  if (isNaN(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

// Helper: Tanggal Lokal YYYY-MM-DD (hindari pergeseran H-1 akibat UTC pada 00:00-06:59 WIB)
export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Helper: Bulan Lokal YYYY-MM
export function getLocalMonthString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

// Helper: Daftar Opsi Bulan Terurut Kronologis Terbaru ke Terlama (dinamis mengikuti bulan saat ini)
const ID_MONTHS_LONG = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const ID_MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export function getMonthOptions(): Array<{ value: string; label: string; shortLabel: string }> {
  const now = new Date();
  const options: Array<{ value: string; label: string; shortLabel: string }> = [];
  const seen = new Set<string>();

  // Mulai dari bulan saat ini mundur 12 bulan ke belakang (kronologis menurun)
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const mIdx = d.getMonth();
    const value = `${y}-${String(mIdx + 1).padStart(2, "0")}`;
    if (!seen.has(value)) {
      seen.add(value);
      options.push({
        value,
        label: `${ID_MONTHS_LONG[mIdx]} ${y}`,
        shortLabel: `${ID_MONTHS_SHORT[mIdx]} '${String(y).slice(-2)}`,
      });
    }
  }
  return options;
}

// Helper: Format Tanggal Indonesia
export function formatTanggalIndo(dateStr: string): string {
  if (!dateStr) return "-";
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

// Hitung estimasi keuntungan pasar uang secara dinamis
export function calculateMoneyMarketProfit(
  initialCapital: number = 0,
  ratePa: number = 5.5,
  startDateStr: string = "",
  manualAccumulatedProfit?: number
): {
  estimatedProfit: number;
  totalValue: number;
  daysActive: number;
  dailyReturn: number;
  monthlyReturn: number;
} {
  const capital = isNaN(Number(initialCapital)) ? 0 : Number(initialCapital);
  const rate = isNaN(Number(ratePa)) ? 5.5 : Number(ratePa);

  let daysActive = 1;
  if (startDateStr && !isNaN(Date.parse(startDateStr))) {
    const start = new Date(startDateStr);
    const now = new Date();
    const diffTime = Math.max(0, now.getTime() - start.getTime());
    daysActive = Math.max(1, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
  }

  // Keuntungan berbasis compound / prorate harian:
  // p.a. (per annum) = 365 hari
  const dailyRate = rate / 100 / 365;
  const theoreticalProfit = capital * dailyRate * daysActive;

  // Jika ada manual profit yang lebih tinggi atau diisi manual, gunakan yang lebih besar
  const estimatedProfit = Math.max(
    Math.round(theoreticalProfit),
    manualAccumulatedProfit || 0
  );

  const totalValue = capital + estimatedProfit;
  const dailyReturn = Math.round(capital * dailyRate);
  const monthlyReturn = Math.round(capital * (rate / 100 / 12));

  return {
    estimatedProfit,
    totalValue,
    daysActive,
    dailyReturn,
    monthlyReturn,
  };
}

// In-Memory Fast Cache (0ms Access, No redundant JSON.parse)
let memoryCache: Record<string, any> = {};

// Helper deduplikasi murni in-memory (0 side-effects, tidak pernah memicu loop Firebase)
function deduplicateMMList(list: MoneyMarketProduct[]): MoneyMarketProduct[] {
  if (!list || list.length <= 1) return list || [];
  const uniqueMap = new Map<string, MoneyMarketProduct>();
  for (const item of list) {
    const key = (item.name || "").trim().toLowerCase();
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, { ...item });
    } else {
      const existing = uniqueMap.get(key)!;
      existing.history = [
        ...(existing.history || []),
        ...(item.history || []),
      ];
    }
  }
  return Array.from(uniqueMap.values());
}

// Local Storage Helper with High-Speed In-Memory Cache
function getLocalData<T>(key: string, defaultValue: T): T {
  if (memoryCache[key] !== undefined) {
    return memoryCache[key];
  }
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(defaultValue));
      memoryCache[key] = defaultValue;
      return defaultValue;
    }
    const parsed = JSON.parse(raw);
    memoryCache[key] = parsed;
    return parsed;
  } catch {
    memoryCache[key] = defaultValue;
    return defaultValue;
  }
}

function setLocalData<T>(key: string, value: T) {
  memoryCache[key] = value;
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error("Gagal simpan ke localStorage", err);
  }
}

// Service Manager
export class FinanceStorage {
  // Subscribers callback
  private static listeners: Array<() => void> = [];
  private static isFirebaseConnected = false;
  private static isInitialized = false;
  private static notifyTimer: ReturnType<typeof setTimeout> | null = null;

  public static subscribe(callback: () => void) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  // 16ms animation frame batching debounce to eliminate cascading re-renders
  private static notify() {
    if (this.notifyTimer) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      this.listeners.forEach((cb) => cb());
    }, 16);
  }

  public static getFirebaseStatus(): boolean {
    return this.isFirebaseConnected;
  }

  // Inisialisasi sinkronisasi Firebase Realtime Database
  public static initSync() {
    if (typeof window === "undefined" || this.isInitialized) return;
    this.isInitialized = true;

    // Bersihkan legacy cache keys versi sebelumnya jika ada
    [
      "keuangan_incomes_v1",
      "keuangan_expenses_v1",
      "keuangan_savings_v1",
      "keuangan_money_market_v1",
      "keuangan_incomes_v2",
      "keuangan_expenses_v2",
      "keuangan_savings_v2",
      "keuangan_money_market_v2",
      "keuangan_incomes_v3",
      "keuangan_expenses_v3",
      "keuangan_savings_v3",
      "keuangan_money_market_v3",
      "keuangan_incomes_v4",
      "keuangan_expenses_v4",
      "keuangan_savings_v4",
      "keuangan_money_market_v4",
      "keuangan_incomes_v5",
      "keuangan_expenses_v5",
      "keuangan_savings_v5",
      "keuangan_money_market_v5",
      "keuangan_planned_v1",
      "keuangan_goals_v1",
    ].forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch { }
    });

    // Pastikan localStorage terisi array kosong jika belum ada
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.INCOMES)) {
      setLocalData(LOCAL_STORAGE_KEYS.INCOMES, DEFAULT_INCOMES);
    }
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.EXPENSES)) {
      setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, DEFAULT_EXPENSES);
    }
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.SAVINGS)) {
      setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, DEFAULT_SAVINGS);
    }
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.MONEY_MARKET)) {
      setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, DEFAULT_MONEY_MARKET);
    }
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.DEBTS)) {
      setLocalData(LOCAL_STORAGE_KEYS.DEBTS, DEFAULT_DEBTS);
    }
    if (!localStorage.getItem(LOCAL_STORAGE_KEYS.WALLET_CONFIGS)) {
      setLocalData(LOCAL_STORAGE_KEYS.WALLET_CONFIGS, DEFAULT_WALLET_CONFIGS);
    }

    // Hubungkan ke Realtime Database
    try {
      // 1. Listener Incomes
      const incomesRef = ref(rtdb, "incomes");
      onValue(
        incomesRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: IncomeItem[] = Object.entries(data).map(([key, val]: [string, any]) => ({
              ...val,
              id: key,
            }));
            list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            setLocalData(LOCAL_STORAGE_KEYS.INCOMES, list);
          } else {
            // Jika Realtime Database kosong, set lokal kosong
            setLocalData(LOCAL_STORAGE_KEYS.INCOMES, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [incomes] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 2. Listener Expenses
      const expensesRef = ref(rtdb, "expenses");
      onValue(
        expensesRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: ExpenseItem[] = Object.entries(data).map(([key, val]: [string, any]) => ({
              ...val,
              id: key,
            }));
            list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, list);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [expenses] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 3. Listener Savings (Murni Read & Sync ke Lokal)
      const savingsRef = ref(rtdb, "savings");
      onValue(
        savingsRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: SavingsAllocation[] = Object.entries(data).map(([key, val]: [string, any]) => ({
              ...val,
              id: key,
            }));
            list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, list);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [savings] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 4. Listener Money Market (Murni Read, Validasi Nama & In-Memory Deduplication)
      const mmRef = ref(rtdb, "money_market");
      onValue(
        mmRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: MoneyMarketProduct[] = Object.entries(data)
              .filter(
                ([_, val]: [string, any]) =>
                  val &&
                  typeof val === "object" &&
                  val.name &&
                  val.name.trim() !== "" &&
                  val.name !== "-"
              )
              .map(([key, val]: [string, any]) => ({
                ...val,
                id: key,
              }));
            const cleaned = deduplicateMMList(list);
            setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, cleaned);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [money_market] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 5. Listener Planned Items (Wacana Belanja / Tagihan Pending)
      const plannedRef = ref(rtdb, "planned_items");
      onValue(
        plannedRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: PlannedItem[] = Object.entries(data).map(
              ([key, val]: [string, any]) => ({
                ...val,
                id: key,
              })
            );
            setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, list);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, []);
          }
          this.reconcileLegacyPlannedSavings();
          this.notify();
        },
        (err) => {
          console.warn("RTDB [planned_items] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 6. Listener Financial Goals (Celengan Impian / Target Tabungan)
      const goalsRef = ref(rtdb, "financial_goals");
      onValue(
        goalsRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: FinancialGoal[] = Object.entries(data).map(
              ([key, val]: [string, any]) => ({
                ...val,
                id: key,
              })
            );
            setLocalData(LOCAL_STORAGE_KEYS.GOALS, list);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.GOALS, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [financial_goals] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 7. Listener Debts (Pencatatan Hutang & Piutang)
      const debtsRef = ref(rtdb, "debts");
      onValue(
        debtsRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            const list: DebtItem[] = Object.entries(data).map(
              ([key, val]: [string, any]) => {
                const rawPayments = val?.payments;
                const payments: DebtPayment[] = Array.isArray(rawPayments)
                  ? rawPayments.filter(Boolean)
                  : rawPayments && typeof rawPayments === "object"
                  ? (Object.values(rawPayments) as DebtPayment[]).filter(Boolean)
                  : [];
                const paidAmount = Number(val?.paidAmount ?? 0);
                const amount = Number(val?.amount ?? 0);
                return {
                  ...val,
                  id: key,
                  amount,
                  paidAmount,
                  isSettled: Boolean(val?.isSettled || (amount > 0 && paidAmount >= amount)),
                  payments,
                };
              }
            );
            list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            setLocalData(LOCAL_STORAGE_KEYS.DEBTS, list);
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.DEBTS, []);
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [debts] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );

      // 8. Listener Wallet Allocations (Pembagian 3 Dompet: Makan, Keseharian, Investasi)
      const walletRef = ref(rtdb, "wallet_allocations");
      onValue(
        walletRef,
        (snapshot) => {
          this.isFirebaseConnected = true;
          if (snapshot.exists()) {
            const data = snapshot.val();
            if (data && typeof data === "object") {
              setLocalData(LOCAL_STORAGE_KEYS.WALLET_CONFIGS, data);
            }
          } else {
            setLocalData(LOCAL_STORAGE_KEYS.WALLET_CONFIGS, {});
          }
          this.notify();
        },
        (err) => {
          console.warn("RTDB [wallet_allocations] error:", err.message);
          this.isFirebaseConnected = false;
          this.notify();
        }
      );
    } catch (e) {
      console.warn("RTDB init error:", e);
      this.isFirebaseConnected = false;
    }
  }

  // Deduplikasi lokal in-memory yang aman
  public static deduplicateMoneyMarket() {
    if (typeof window === "undefined") return;
    const currentMM = getLocalData<MoneyMarketProduct[]>(LOCAL_STORAGE_KEYS.MONEY_MARKET, []);
    const cleaned = deduplicateMMList(currentMM);
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, cleaned);
    this.notify();
  }

  // Sinkronisasi otomatis Money Market dari alokasi Tabungan yang sudah ada
  public static syncMoneyMarketFromSavings(savingsList?: SavingsAllocation[]) {
    const list = savingsList || this.getSavings();
    const mmSavings = list.filter((s) => s.targetType === "money_market");
    if (mmSavings.length === 0) return;

    const currentMM = this.getMoneyMarket();
    if (currentMM.length > 0) {
      this.deduplicateMoneyMarket();
      return;
    }

    if (currentMM.length === 0) {
      const totalAmount = mmSavings.reduce((acc, curr) => acc + curr.amount, 0);
      const earliestDate = mmSavings.reduce(
        (earliest, curr) => (curr.date < earliest ? curr.date : earliest),
        mmSavings[0].date
      );
      const primaryName = mmSavings[0].accountName || "Sucorinvest Pasar Uang";

      const mmRef = ref(rtdb, "money_market");
      const newMMRef = push(mmRef);
      const newMMId = newMMRef.key || "mm-" + Date.now();
      const autoProduct: MoneyMarketProduct = {
        id: newMMId,
        name: primaryName,
        platform: "Bibit",
        initialCapital: totalAmount,
        returnRatePa: 5.5,
        startDate: earliestDate,
        notes: "Sinkronisasi otomatis dari alokasi tabungan",
        history: mmSavings.map((s) => ({
          id: "h-" + s.id,
          date: s.date,
          type: "topup",
          amount: s.amount,
          note: `Alokasi Tabungan (${s.accountName})`,
        })),
        updatedAt: Date.now(),
      };
      setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, [autoProduct]);
      set(newMMRef, autoProduct).catch((err) => {
        console.warn("RTDB sync MM product gagal:", err);
      });
      this.notify();
    }
  }

  // Clear seluruh data (Reset Bersih)
  public static async clearAllData(): Promise<void> {
    memoryCache = {};
    setLocalData(LOCAL_STORAGE_KEYS.INCOMES, []);
    setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, []);
    setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, []);
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, []);
    setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, []);
    setLocalData(LOCAL_STORAGE_KEYS.GOALS, []);
    setLocalData(LOCAL_STORAGE_KEYS.DEBTS, []);
    setLocalData(LOCAL_STORAGE_KEYS.WALLET_CONFIGS, {});
    this.notify();

    remove(ref(rtdb, "incomes")).catch(() => { });
    remove(ref(rtdb, "expenses")).catch(() => { });
    remove(ref(rtdb, "savings")).catch(() => { });
    remove(ref(rtdb, "money_market")).catch(() => { });
    remove(ref(rtdb, "planned_items")).catch(() => { });
    remove(ref(rtdb, "financial_goals")).catch(() => { });
    remove(ref(rtdb, "debts")).catch(() => { });
    remove(ref(rtdb, "wallet_allocations")).catch(() => { });
  }

  // --- INCOMES (GAJI / PEMASUKAN) ---
  public static getIncomes(): IncomeItem[] {
    return getLocalData(LOCAL_STORAGE_KEYS.INCOMES, DEFAULT_INCOMES);
  }

  public static async addIncome(item: Omit<IncomeItem, "id" | "createdAt">): Promise<void> {
    const incomesRef = ref(rtdb, "incomes");
    const newRef = push(incomesRef);
    const newId = newRef.key || "inc-" + Date.now();
    const newItem: IncomeItem = {
      ...item,
      id: newId,
      createdAt: Date.now(),
    };

    // Update Local segera (Instant Local-First)
    const current = this.getIncomes();
    const updated = [newItem, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.INCOMES, updated);
    this.notify();

    // Sync ke Realtime Database
    set(newRef, {
      date: newItem.date,
      month: newItem.month,
      amount: newItem.amount,
      category: newItem.category,
      source: newItem.source,
      note: newItem.note || "",
      createdAt: newItem.createdAt,
    })
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB addIncome gagal:", err.message);
      });
  }

  public static async deleteIncome(id: string): Promise<void> {
    const current = this.getIncomes().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.INCOMES, current);
    this.notify();

    remove(ref(rtdb, `incomes/${id}`)).catch((err) => {
      console.warn("RTDB deleteIncome gagal:", err.message);
    });
  }

  public static async updateIncome(
    id: string,
    updated: Partial<Omit<IncomeItem, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getIncomes();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const merged: IncomeItem = {
      ...current[idx],
      ...updated,
    };
    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.INCOMES, next);
    this.notify();

    update(ref(rtdb, `incomes/${id}`), {
      date: merged.date,
      month: merged.month,
      amount: merged.amount,
      category: merged.category,
      source: merged.source,
      note: merged.note || "",
    })
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB updateIncome gagal:", err.message);
      });
  }

  // --- EXPENSES (PENGELUARAN) ---
  public static getExpenses(): ExpenseItem[] {
    return getLocalData(LOCAL_STORAGE_KEYS.EXPENSES, DEFAULT_EXPENSES);
  }

  public static async addExpense(item: Omit<ExpenseItem, "id" | "createdAt">): Promise<void> {
    const expensesRef = ref(rtdb, "expenses");
    const newRef = push(expensesRef);
    const newId = newRef.key || "exp-" + Date.now();
    const newItem: ExpenseItem = {
      ...item,
      id: newId,
      createdAt: Date.now(),
    };

    // Update Local segera (Instant Local-First)
    const current = this.getExpenses();
    const updated = [newItem, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, updated);
    this.notify();

    // Sync ke Realtime Database
    set(
      newRef,
      cleanForFirebase({
        date: newItem.date,
        month: newItem.month,
        amount: newItem.amount,
        category: newItem.category,
        walletId: newItem.walletId,
        title: newItem.title || "",
        note: newItem.note || "",
        createdAt: newItem.createdAt,
      })
    )
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB addExpense gagal:", err.message);
      });
  }

  public static async deleteExpense(id: string): Promise<void> {
    const current = this.getExpenses().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, current);
    this.notify();

    remove(ref(rtdb, `expenses/${id}`)).catch((err) => {
      console.warn("RTDB deleteExpense gagal:", err.message);
    });
  }

  public static async updateExpense(
    id: string,
    updated: Partial<Omit<ExpenseItem, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getExpenses();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const merged: ExpenseItem = {
      ...current[idx],
      ...updated,
    };
    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.EXPENSES, next);
    this.notify();

    update(
      ref(rtdb, `expenses/${id}`),
      cleanForFirebase({
        date: merged.date,
        month: merged.month,
        amount: merged.amount,
        category: merged.category,
        walletId: merged.walletId,
        title: merged.title || "",
        note: merged.note || "",
      })
    )
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB updateExpense gagal:", err.message);
      });
  }

  // --- SAVINGS (ALOKASI TABUNGAN) ---
  public static getSavings(): SavingsAllocation[] {
    return getLocalData(LOCAL_STORAGE_KEYS.SAVINGS, DEFAULT_SAVINGS);
  }

  public static async addSavings(item: Omit<SavingsAllocation, "id" | "createdAt">): Promise<void> {
    const savingsRef = ref(rtdb, "savings");
    const newRef = push(savingsRef);
    const newId = newRef.key || "sav-" + Date.now();
    const newItem: SavingsAllocation = {
      ...item,
      id: newId,
      createdAt: Date.now(),
    };

    const current = this.getSavings();
    const updated = [newItem, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, updated);

    // Jika jenis alokasi adalah ke pasar uang atau cocok dengan nama produk pasar uang
    const mmList = this.getMoneyMarket();
    const existing = mmList.find(
      (m) =>
        m.id !== "mm-live-sync" &&
        isSavingsMatchingMMProduct(newItem, m)
    );

    if (newItem.targetType === "money_market" || existing) {
      if (existing) {
        existing.initialCapital += newItem.amount;
        existing.history = [
          ...(existing.history || []),
          {
            id: "h-" + Date.now(),
            date: newItem.date,
            type: "topup",
            amount: newItem.amount,
            note: `Alokasi Tabungan (${newItem.accountName})`,
          },
        ];
        existing.updatedAt = Date.now();
        setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, mmList);

        // Simpan objek lengkap ke Firebase agar properti name, returnRatePa, startDate tidak hilang
        set(ref(rtdb, `money_market/${existing.id}`), cleanForFirebase(existing)).catch((err) => {
          console.warn("RTDB update MM product gagal:", err);
        });
      } else {
        // Otomatis buat produk pasar uang jika belum ada produk sebelumnya
        const mmRef = ref(rtdb, "money_market");
        const newMMRef = push(mmRef);
        const newMMId = newMMRef.key || "mm-" + Date.now();
        const autoProduct: MoneyMarketProduct = {
          id: newMMId,
          name: newItem.accountName || "Sucorinvest Pasar Uang",
          platform: "Bibit",
          initialCapital: newItem.amount,
          returnRatePa: 5.5,
          startDate: newItem.date || getLocalDateString(),
          notes: newItem.note || "Otomatis dibuat dari alokasi tabungan",
          history: [
            {
              id: "h-" + Date.now(),
              date: newItem.date,
              type: "topup",
              amount: newItem.amount,
              note: `Setoran Awal Tabungan (${newItem.accountName})`,
            },
          ],
          updatedAt: Date.now(),
        };
        const updatedMMList = [...mmList.filter((m) => m.id !== "mm-live-sync"), autoProduct];
        setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, updatedMMList);
        set(newMMRef, autoProduct).catch((err) => {
          console.warn("RTDB auto-create MM product gagal:", err);
        });
      }
    }

    this.notify();

    // Sync ke Realtime Database
    set(newRef, {
      date: newItem.date,
      month: newItem.month,
      amount: newItem.amount,
      targetType: newItem.targetType,
      accountName: newItem.accountName,
      fundingSource: newItem.fundingSource || "salary",
      note: newItem.note || "",
      createdAt: newItem.createdAt,
    })
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB addSavings gagal:", err.message);
      });
  }

  public static async deleteSavings(id: string): Promise<void> {
    const current = this.getSavings().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, current);
    this.notify();

    remove(ref(rtdb, `savings/${id}`)).catch((err) => {
      console.warn("RTDB deleteSavings gagal:", err.message);
    });
  }

  public static async updateSavings(
    id: string,
    updated: Partial<Omit<SavingsAllocation, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getSavings();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const merged: SavingsAllocation = {
      ...current[idx],
      ...updated,
    };
    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, next);
    this.notify();

    update(ref(rtdb, `savings/${id}`), {
      date: merged.date,
      month: merged.month,
      amount: merged.amount,
      targetType: merged.targetType,
      accountName: merged.accountName,
      fundingSource: merged.fundingSource || "salary",
      note: merged.note || "",
    })
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB updateSavings gagal:", err.message);
      });
  }

  // --- MONEY MARKET (PASAR UANG & PORTOFOLIO) ---
  public static getMoneyMarket(): MoneyMarketProduct[] {
    const raw = getLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, DEFAULT_MONEY_MARKET);
    const valid = (raw || []).filter(
      (item) =>
        item &&
        typeof item === "object" &&
        item.name &&
        item.name.trim() !== "" &&
        item.name !== "-"
    );
    return deduplicateMMList(valid);
  }

  public static async addMoneyMarketProduct(
    product: Omit<MoneyMarketProduct, "id" | "updatedAt">
  ): Promise<string> {
    const mmRef = ref(rtdb, "money_market");
    const newRef = push(mmRef);
    const newId = newRef.key || "mm-" + Date.now();
    const newProduct: MoneyMarketProduct = {
      ...product,
      id: newId,
      updatedAt: Date.now(),
      history: [
        {
          id: "h-" + Date.now(),
          date: product.startDate,
          type: "topup",
          amount: product.initialCapital,
          note: "Setoran Pokok Awal",
        },
      ],
    };

    const current = this.getMoneyMarket();
    const updated = [newProduct, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, updated);
    this.notify();

    set(newRef, newProduct)
      .then(() => {
        this.isFirebaseConnected = true;
        this.notify();
      })
      .catch((err) => {
        console.warn("RTDB addMoneyMarket gagal:", err.message);
      });

    return newId;
  }

  public static async topUpMoneyMarket(
    id: string,
    amount: number,
    date: string,
    note?: string
  ): Promise<void> {
    const current = this.getMoneyMarket();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const existing = current[idx];
    const updatedItem: MoneyMarketProduct = {
      ...existing,
      initialCapital: existing.initialCapital + amount,
      updatedAt: Date.now(),
      history: [
        ...(existing.history || []),
        {
          id: "h-" + Date.now(),
          date: date || getLocalDateString(),
          type: "topup",
          amount,
          note: note || "Top Up Portofolio",
        },
      ],
    };

    const next = current.map((x, i) => (i === idx ? updatedItem : x));
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, next);
    this.notify();

    set(ref(rtdb, `money_market/${id}`), updatedItem).catch((err) => {
      console.warn("RTDB topup gagal:", err.message);
    });
  }

  // Jual / Tarik Dana Investasi (Investasi Keluar)
  public static async withdrawMoneyMarket(
    id: string,
    amount: number,
    date: string,
    note?: string
  ): Promise<void> {
    const current = this.getMoneyMarket();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const existing = current[idx];
    const updatedItem: MoneyMarketProduct = {
      ...existing,
      initialCapital: Math.max(0, existing.initialCapital - amount),
      updatedAt: Date.now(),
      history: [
        ...(existing.history || []),
        {
          id: "h-" + Date.now(),
          date: date || getLocalDateString(),
          type: "tarik",
          amount,
          note: note || "Jual / Tarik Dana Investasi",
        },
      ],
    };

    const next = current.map((x, i) => (i === idx ? updatedItem : x));
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, next);
    this.notify();

    set(ref(rtdb, `money_market/${id}`), updatedItem).catch((err) => {
      console.warn("RTDB withdraw gagal:", err.message);
    });
  }

  public static async deleteMoneyMarket(id: string): Promise<void> {
    const current = this.getMoneyMarket().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, current);
    this.notify();

    if (id && id !== "mm-live-sync") {
      remove(ref(rtdb, `money_market/${id}`)).catch((err) => {
        console.warn("RTDB deleteMoneyMarket gagal:", err.message);
      });
    }
  }

  // --- PLANNED ITEMS (WACANA BELANJA / TAGIHAN PENDING) ---
  public static getPlannedItems(): PlannedItem[] {
    return getLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, DEFAULT_PLANNED_ITEMS);
  }

  public static async addPlannedItem(
    item: Omit<PlannedItem, "id" | "createdAt" | "isPaid">
  ): Promise<string> {
    const plannedRef = ref(rtdb, "planned_items");
    const newRef = push(plannedRef);
    const newId = newRef.key || "plan-" + Date.now();
    const newItem: PlannedItem = {
      ...item,
      id: newId,
      isPaid: false,
      createdAt: Date.now(),
    };

    const current = this.getPlannedItems();
    const updated = [newItem, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, updated);
    this.notify();

    try {
      set(newRef, cleanForFirebase(newItem))
        .then(() => {
          this.isFirebaseConnected = true;
          this.notify();
        })
        .catch((err) => {
          console.warn("RTDB addPlannedItem gagal:", err?.message);
        });
    } catch (err: any) {
      console.warn("RTDB synchronous addPlannedItem error:", err?.message);
    }

    return newId;
  }

  public static async updatePlannedItem(
    id: string,
    updated: Partial<Omit<PlannedItem, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getPlannedItems();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    // Filter out undefined keys so Firebase RTDB doesn't throw
    const cleanUpdated: any = {};
    for (const [k, v] of Object.entries(updated)) {
      if (v !== undefined) {
        cleanUpdated[k] = v;
      }
    }

    const merged: PlannedItem = {
      ...current[idx],
      ...cleanUpdated,
    };
    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, next);
    this.notify();

    try {
      await update(ref(rtdb, `planned_items/${id}`), cleanUpdated);
      this.isFirebaseConnected = true;
      this.notify();
    } catch (err: any) {
      console.warn("RTDB updatePlannedItem gagal:", err?.message);
    }
  }

  public static async deletePlannedItem(id: string): Promise<void> {
    const current = this.getPlannedItems().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.PLANNED_ITEMS, current);
    this.notify();

    remove(ref(rtdb, `planned_items/${id}`)).catch((err) => {
      console.warn("RTDB deletePlannedItem gagal:", err.message);
    });
  }

  // Eksekusi pembayaran wacana: Otomatis potong saldo kas utama (gaji)
  // - Jika wacana Belanja: Buat ExpenseItem & kurangi kas utama
  // - Jika wacana Tabungan: Buat SavingsAllocation (fundingSource="salary") & kurangi kas utama serta update Halaman Tabungan & Celengan secara realtime!
  public static async executePlannedPayment(
    id: string,
    actualAmount: number,
    paidDate: string,
    options?: {
      overrideType?: "expense" | "savings";
      savingsTargetType?: SavingsTargetType;
      accountName?: string;
      goalId?: string;
      moneyMarketId?: string;
    }
  ): Promise<void> {
    const current = this.getPlannedItems();
    const item = current.find((x) => x.id === id);
    if (!item) return;

    const targetMonth = paidDate.slice(0, 7);
    const isSavings =
      options?.overrideType === "savings" ||
      item.itemType === "savings" ||
      item.category === "Tabungan & Investasi" ||
      /menabung|tabung|nabung|investasi|pasar uang|celengan|deposito/i.test(item.title);

    if (isSavings) {
      // 1. Eksekusi sebagai Alokasi Tabungan (Dipotong dari Kas Utama / Gaji)
      let targetType = options?.savingsTargetType || item.savingsTargetType || "regular";
      let targetGoalId = options?.goalId || item.goalId;
      let targetMMId = options?.moneyMarketId || item.moneyMarketId;

      // Cek apakah item ini mengarah ke pasar uang (berdasarkan judul atau produk yang ada)
      const matchingMM = this.getMoneyMarket().find((m) =>
        isSavingsMatchingMMProduct({ accountName: item.title, note: item.note }, m)
      );
      if (matchingMM) {
        targetType = "money_market";
        targetMMId = matchingMM.id;
      } else if (!targetGoalId && /pasar uang|bibit|sucorinvest|danamas/i.test(item.title)) {
        targetType = "money_market";
      }

      // Fallback: Jika pengguna memilih celengan impian tapi belum/tidak memilih targetGoalId
      if (targetType === "goal" && !targetGoalId) {
        const availableGoals = this.getGoals();
        if (availableGoals.length > 0) {
          targetGoalId = availableGoals[0].id;
        } else {
          targetType = "regular";
        }
      }

      const accName =
        options?.accountName ||
        (targetGoalId ? `Celengan: ${this.getGoals().find((g) => g.id === targetGoalId)?.title || item.title}` : null) ||
        (matchingMM ? matchingMM.name : null) ||
        (targetMMId ? this.getMoneyMarket().find((m) => m.id === targetMMId)?.name : null) ||
        item.title ||
        "Tabungan Wacana";

      if (targetGoalId) {
        await this.depositToGoal(
          targetGoalId,
          actualAmount,
          paidDate,
          "salary",
          accName,
          targetMMId
        );
      } else {
        await this.addSavings({
          date: paidDate,
          month: targetMonth,
          amount: actualAmount,
          targetType,
          accountName: accName,
          fundingSource: "salary",
          note: `[Wacana Terealisasi] ${item.note || item.title}`,
        });
      }

      // 2. Tandai wacana sebagai lunas / terealisasi tabungan (hindari nilai undefined ke RTDB)
      const plannedUpdates: any = {
        isPaid: true,
        paidDate,
        paidAmount: actualAmount,
        itemType: "savings",
        savingsTargetType: targetType,
      };
      if (targetGoalId) {
        plannedUpdates.goalId = targetGoalId;
      }
      if (targetMMId) {
        plannedUpdates.moneyMarketId = targetMMId;
      }
      await this.updatePlannedItem(id, plannedUpdates);
    } else {
      // 1. Eksekusi sebagai Pengeluaran Belanja (Memotong Saldo Kas)
      await this.addExpense({
        date: paidDate,
        month: targetMonth,
        amount: actualAmount,
        category: (item.category as ExpenseCategory) || "Belanja Bulanan",
        title: item.title,
        note: `[Wacana Terealisasi] ${item.note || item.title}`,
      });

      // 2. Tandai wacana sebagai lunas / terbeli
      await this.updatePlannedItem(id, {
        isPaid: true,
        paidDate,
        paidAmount: actualAmount,
        itemType: "expense",
      });
    }
  }

  // Rekonsiliasi wacana tabungan legacy (misal "Menabung" Rp 2.000.000) yang sempat masuk ke expenses agar pindah ke savings
  public static reconcileLegacyPlannedSavings() {
    if (typeof window === "undefined") return;
    try {
      const planned = this.getPlannedItems();
      const expenses = this.getExpenses();
      const savings = this.getSavings();

      const savingsPlanned = planned.filter(
        (p) =>
          p.isPaid &&
          (p.itemType === "savings" ||
            p.category === "Tabungan & Investasi" ||
            /menabung|tabung|nabung|investasi|celengan/i.test(p.title))
      );

      let didChange = false;

      for (const sp of savingsPlanned) {
        const amount = sp.paidAmount || sp.estimatedAmount;
        const spDate = sp.paidDate || `${sp.targetMonth || "2026-11"}-25`;
        const spMonth = spDate.slice(0, 7);

        // Cari transaksi pengeluaran keliru yang dibuat untuk item wacana ini
        const wrongExpense = expenses.find(
          (e) =>
            (e.title === sp.title || e.note?.includes(sp.title)) &&
            Math.abs(e.amount - amount) < 1
        );

        // Cek apakah sudah tercatat di savings
        const alreadyInSavings = savings.some(
          (s) =>
            (s.accountName === sp.title || s.note?.includes(sp.title)) &&
            Math.abs(s.amount - amount) < 1
        );

        if (wrongExpense && !alreadyInSavings) {
          console.log("Rekonsiliasi wacana tabungan dari pengeluaran ke alokasi tabungan:", sp.title, amount);
          // Hapus dari expenses
          this.deleteExpense(wrongExpense.id);

          // Masukkan ke savings (fundingSource: salary agar memotong gaji secara tepat)
          this.addSavings({
            date: spDate,
            month: spMonth,
            amount,
            targetType: sp.savingsTargetType || "regular",
            accountName: sp.title || "Tabungan Wacana",
            fundingSource: "salary",
            note: `[Wacana Terealisasi] ${sp.note || sp.title}`,
          });

          // Update itemType di planned item
          this.updatePlannedItem(sp.id, {
            itemType: "savings",
          });

          didChange = true;
        }
      }

      // Rekonsiliasi sinkronisasi Pasar Uang dan Alokasi Tabungan
      const mmList = this.getMoneyMarket();
      const allSavings = this.getSavings();

      for (const mm of mmList) {
        if (!mm || mm.id === "mm-live-sync") continue;
        const matchingSavings = allSavings.filter((s) => isSavingsMatchingMMProduct(s, mm));
        if (matchingSavings.length > 0) {
          let updatedSavings = false;
          for (const s of matchingSavings) {
            if (s.targetType !== "money_market") {
              s.targetType = "money_market";
              updatedSavings = true;
              set(ref(rtdb, `savings/${s.id}`), cleanForFirebase(s)).catch(() => {});
            }
          }
          if (updatedSavings) {
            setLocalData(LOCAL_STORAGE_KEYS.SAVINGS, allSavings);
            didChange = true;
          }

          const totalAllocated = matchingSavings.reduce((sum, s) => sum + s.amount, 0);
          if (totalAllocated > mm.initialCapital) {
            console.log(`[Reconcile] Sinkronisasi modal produk ${mm.name}: ${mm.initialCapital} -> ${totalAllocated}`);
            mm.initialCapital = totalAllocated;
            mm.updatedAt = Date.now();
            setLocalData(LOCAL_STORAGE_KEYS.MONEY_MARKET, mmList);
            set(ref(rtdb, `money_market/${mm.id}`), cleanForFirebase(mm)).catch(() => {});
            didChange = true;
          }
        }
      }

      if (didChange) {
        this.notify();
      }
    } catch (err) {
      console.warn("Gagal reconcileLegacyPlannedSavings:", err);
    }
  }

  // --- FINANCIAL GOALS (CELENGAN IMPIAN & TARGET TABUNGAN) ---
  public static getGoals(): FinancialGoal[] {
    return getLocalData(LOCAL_STORAGE_KEYS.GOALS, DEFAULT_GOALS);
  }

  public static async addGoal(
    item: Omit<FinancialGoal, "id" | "createdAt" | "isCompleted">
  ): Promise<string> {
    const goalsRef = ref(rtdb, "financial_goals");
    const newRef = push(goalsRef);
    const newId = newRef.key || "goal-" + Date.now();
    const newGoal: FinancialGoal = {
      ...item,
      id: newId,
      isCompleted: item.currentAmount >= item.targetAmount,
      createdAt: Date.now(),
    };

    const current = this.getGoals();
    const updated = [newGoal, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.GOALS, updated);
    this.notify();

    try {
      set(newRef, cleanForFirebase(newGoal))
        .then(() => {
          this.isFirebaseConnected = true;
          this.notify();
        })
        .catch((err) => {
          console.warn("RTDB addGoal gagal:", err?.message);
        });
    } catch (err: any) {
      console.warn("RTDB synchronous addGoal error:", err?.message);
    }

    return newId;
  }

  public static async updateGoal(
    id: string,
    updated: Partial<Omit<FinancialGoal, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getGoals();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    // Filter out undefined keys so Firebase RTDB doesn't throw
    const cleanUpdated: any = {};
    for (const [k, v] of Object.entries(updated)) {
      if (v !== undefined) {
        cleanUpdated[k] = v;
      }
    }

    const merged: FinancialGoal = {
      ...current[idx],
      ...cleanUpdated,
    };
    if (merged.currentAmount >= merged.targetAmount && !merged.isCompleted) {
      merged.isCompleted = true;
      merged.completedDate = getLocalDateString();
      cleanUpdated.isCompleted = true;
      cleanUpdated.completedDate = merged.completedDate;
    }

    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.GOALS, next);
    this.notify();

    try {
      await update(ref(rtdb, `financial_goals/${id}`), cleanUpdated);
      this.isFirebaseConnected = true;
      this.notify();
    } catch (err: any) {
      console.warn("RTDB updateGoal gagal:", err?.message);
    }
  }

  public static async deleteGoal(id: string): Promise<void> {
    const current = this.getGoals().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.GOALS, current);
    this.notify();

    remove(ref(rtdb, `financial_goals/${id}`)).catch((err) => {
      console.warn("RTDB deleteGoal gagal:", err.message);
    });
  }

  // Setor ke celengan impian: Menambah saldo celengan & mencatat SavingsAllocation bulanan,
  // serta otomatis sinkron ke produk tabungan / pasar uang yang dipilih
  public static async depositToGoal(
    goalId: string,
    amount: number,
    date: string,
    fundingSource: "salary" | "external" = "salary",
    linkedAccountName?: string,
    linkedMoneyMarketId?: string
  ): Promise<void> {
    const current = this.getGoals();
    const goal = current.find((x) => x.id === goalId);
    if (!goal) return;

    const newCurrent = goal.currentAmount + amount;
    const isCompleted = newCurrent >= goal.targetAmount;

    // 1. Jika terhubung ke produk pasar uang, otomatis top up produk pasar uang tersebut
    const targetMMId = linkedMoneyMarketId || goal.linkedMoneyMarketId;
    if (targetMMId) {
      await this.topUpMoneyMarket(
        targetMMId,
        amount,
        date,
        `Setoran Celengan: ${goal.title}`
      );
    }

    // 2. Tentukan nama akun tabungan
    const targetAccName =
      linkedAccountName ||
      goal.linkedAccountName ||
      (targetMMId ? this.getMoneyMarket().find((m) => m.id === targetMMId)?.name : null) ||
      `Celengan: ${goal.title}`;

    // 3. Catat ke Alokasi Tabungan Bulanan (tampil di Daftar Alokasi Tabungan)
    await this.addSavings({
      date,
      month: date.slice(0, 7),
      amount,
      targetType: targetMMId ? "money_market" : "goal",
      accountName: targetAccName,
      fundingSource,
      note: `Setoran ke celengan impian [${goal.title}]`,
    });

    // 4. Perbarui progres saldo Celengan (hindari undefined ke RTDB)
    const goalUpdates: any = {
      currentAmount: newCurrent,
      isCompleted,
    };
    if (isCompleted && date) {
      goalUpdates.completedDate = date;
    }
    if (targetMMId) {
      goalUpdates.linkedMoneyMarketId = targetMMId;
    }
    if (targetAccName) {
      goalUpdates.linkedAccountName = targetAccName;
    }
    await this.updateGoal(goalId, goalUpdates);
  }

  // Alokasikan saldo dari tabungan/pasar uang yang SUDAH ADA ke Celengan Impian
  public static async allocateExistingSavingsToGoal(
    goalId: string,
    amount: number,
    sourceName: string,
    moneyMarketId?: string,
    isSetExact: boolean = false
  ): Promise<void> {
    const current = this.getGoals();
    const goal = current.find((x) => x.id === goalId);
    if (!goal) return;

    const newCurrent = isSetExact ? amount : goal.currentAmount + amount;
    const isCompleted = newCurrent >= goal.targetAmount;

    await this.updateGoal(goalId, {
      currentAmount: newCurrent,
      isCompleted,
      completedDate: isCompleted ? getLocalDateString() : undefined,
      linkedMoneyMarketId: moneyMarketId || goal.linkedMoneyMarketId,
      linkedAccountName: sourceName,
    });
  }

  // Hubungkan Celengan ke Tabungan / Pasar Uang yang ada, dengan opsi alokasi saldo awal
  public static async linkGoalToSavings(
    goalId: string,
    sourceName: string,
    moneyMarketId?: string,
    allocateAmount: number = 0
  ): Promise<void> {
    const current = this.getGoals();
    const goal = current.find((x) => x.id === goalId);
    if (!goal) return;

    const newCurrent = allocateAmount > 0 ? goal.currentAmount + allocateAmount : goal.currentAmount;
    const isCompleted = newCurrent >= goal.targetAmount;

    await this.updateGoal(goalId, {
      currentAmount: newCurrent,
      isCompleted,
      completedDate: isCompleted ? getLocalDateString() : undefined,
      linkedMoneyMarketId: moneyMarketId || goal.linkedMoneyMarketId,
      linkedAccountName: sourceName,
    });
  }

  // --- DEBTS & RECEIVABLES (PENCATATAN HUTANG & PIUTANG MANDIRI) ---
  public static getDebts(): DebtItem[] {
    return getLocalData(LOCAL_STORAGE_KEYS.DEBTS, DEFAULT_DEBTS);
  }

  public static async addDebt(
    item: Omit<DebtItem, "id" | "createdAt" | "paidAmount" | "isSettled" | "payments"> & {
      paidAmount?: number;
      payments?: DebtPayment[];
      isSettled?: boolean;
      settledDate?: string;
    }
  ): Promise<string> {
    const debtsRef = ref(rtdb, "debts");
    const newRef = push(debtsRef);
    const newId = newRef.key || "debt-" + Date.now();
    const payments = item.payments || [];
    const paidAmount =
      item.paidAmount !== undefined
        ? item.paidAmount
        : payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const isSettled = Boolean(item.isSettled || (item.amount > 0 && paidAmount >= item.amount));

    const newDebt: DebtItem = {
      id: newId,
      type: item.type,
      personName: item.personName.trim(),
      amount: Number(item.amount),
      paidAmount,
      date: item.date,
      note: item.note?.trim() || undefined,
      isSettled,
      settledDate: isSettled ? item.settledDate || item.date : undefined,
      payments,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const current = this.getDebts();
    const updated = [newDebt, ...current.filter((x) => x.id !== newId)];
    setLocalData(LOCAL_STORAGE_KEYS.DEBTS, updated);
    this.notify();

    try {
      await set(newRef, cleanForFirebase(newDebt));
      this.isFirebaseConnected = true;
      this.notify();
    } catch (err: any) {
      console.warn("RTDB addDebt gagal:", err?.message);
    }

    return newId;
  }

  public static async updateDebt(
    id: string,
    updated: Partial<Omit<DebtItem, "id" | "createdAt">>
  ): Promise<void> {
    const current = this.getDebts();
    const idx = current.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const existing = current[idx];
    const nextAmount = updated.amount !== undefined ? Number(updated.amount) : existing.amount;
    const nextPayments = updated.payments !== undefined ? updated.payments : existing.payments || [];
    const nextPaidAmount =
      updated.paidAmount !== undefined ? Number(updated.paidAmount) : existing.paidAmount;
    const nextIsSettled = nextAmount > 0 && nextPaidAmount >= nextAmount;
    const nextSettledDate = nextIsSettled
      ? updated.settledDate || existing.settledDate || getLocalDateString()
      : undefined;

    const merged: DebtItem = {
      ...existing,
      ...updated,
      personName: (updated.personName ?? existing.personName).trim(),
      amount: nextAmount,
      paidAmount: nextPaidAmount,
      payments: nextPayments,
      isSettled: nextIsSettled,
      settledDate: nextSettledDate,
      updatedAt: Date.now(),
    };

    const next = current.map((x, i) => (i === idx ? merged : x));
    setLocalData(LOCAL_STORAGE_KEYS.DEBTS, next);
    this.notify();

    try {
      await set(ref(rtdb, `debts/${id}`), cleanForFirebase(merged));
      this.isFirebaseConnected = true;
      this.notify();
    } catch (err: any) {
      console.warn("RTDB updateDebt gagal:", err?.message);
    }
  }

  public static async deleteDebt(id: string): Promise<void> {
    const current = this.getDebts().filter((x) => x.id !== id);
    setLocalData(LOCAL_STORAGE_KEYS.DEBTS, current);
    this.notify();

    try {
      await remove(ref(rtdb, `debts/${id}`));
    } catch (err: any) {
      console.warn("RTDB deleteDebt gagal:", err?.message);
    }
  }

  public static async addDebtPayment(
    debtId: string,
    payment: { amount: number; date: string; note?: string }
  ): Promise<void> {
    const current = this.getDebts();
    const debt = current.find((x) => x.id === debtId);
    if (!debt || payment.amount <= 0) return;

    const newPayment: DebtPayment = {
      id: "pay-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
      date: payment.date,
      amount: Number(payment.amount),
      note: payment.note?.trim() || undefined,
      createdAt: Date.now(),
    };

    const nextPayments = [...(debt.payments || []), newPayment];
    const nextPaidAmount = nextPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const isSettled = nextPaidAmount >= debt.amount;

    await this.updateDebt(debtId, {
      payments: nextPayments,
      paidAmount: nextPaidAmount,
      isSettled,
      settledDate: isSettled ? payment.date : undefined,
    });
  }

  public static async deleteDebtPayment(debtId: string, paymentId: string): Promise<void> {
    const current = this.getDebts();
    const debt = current.find((x) => x.id === debtId);
    if (!debt) return;

    const nextPayments = (debt.payments || []).filter((p) => p.id !== paymentId);
    const nextPaidAmount = nextPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const isSettled = nextPaidAmount >= debt.amount;

    await this.updateDebt(debtId, {
      payments: nextPayments,
      paidAmount: nextPaidAmount,
      isSettled,
      settledDate: isSettled ? debt.settledDate : undefined,
    });
  }

  public static async settleDebt(
    debtId: string,
    date: string = getLocalDateString(),
    note: string = "Pelunasan penuh"
  ): Promise<void> {
    const current = this.getDebts();
    const debt = current.find((x) => x.id === debtId);
    if (!debt) return;

    const remaining = Math.max(0, debt.amount - debt.paidAmount);
    if (remaining > 0) {
      await this.addDebtPayment(debtId, {
        amount: remaining,
        date,
        note,
      });
    } else if (!debt.isSettled) {
      await this.updateDebt(debtId, {
        isSettled: true,
        settledDate: date,
      });
    }
  }

  // --- WALLET ALLOCATIONS (PEMBAGIAN 3 DOMPET: MAKAN, KESEHARIAN, INVESTASI) ---
  public static getWalletConfigs(): Record<string, WalletAllocationConfig> {
    return getLocalData<Record<string, WalletAllocationConfig>>(
      LOCAL_STORAGE_KEYS.WALLET_CONFIGS,
      DEFAULT_WALLET_CONFIGS
    );
  }

  public static getWalletConfigForMonth(month: string): WalletAllocationConfig {
    const all = this.getWalletConfigs();
    const specific = all[month];
    if (specific && specific.percentages && specific.fixedAmounts) {
      return specific;
    }
    const fallback = all["default"];
    if (fallback && fallback.percentages && fallback.fixedAmounts) {
      return {
        ...fallback,
        month,
      };
    }
    return {
      month,
      ...DEFAULT_WALLET_CONFIG,
      percentages: { ...DEFAULT_WALLET_CONFIG.percentages },
      fixedAmounts: { ...DEFAULT_WALLET_CONFIG.fixedAmounts },
      updatedAt: 0,
    };
  }

  public static async saveWalletConfig(
    month: string,
    config: Omit<WalletAllocationConfig, "month" | "updatedAt">,
    saveAsDefault: boolean = true
  ): Promise<void> {
    const now = Date.now();
    const entry: WalletAllocationConfig = {
      ...config,
      month,
      updatedAt: now,
    };

    const current = { ...this.getWalletConfigs() };
    current[month] = entry;
    if (saveAsDefault) {
      current["default"] = {
        ...entry,
        month: "default",
      };
    }

    setLocalData(LOCAL_STORAGE_KEYS.WALLET_CONFIGS, current);
    this.notify();

    try {
      await set(ref(rtdb, `wallet_allocations/${month}`), cleanForFirebase(entry));
      if (saveAsDefault) {
        await set(
          ref(rtdb, "wallet_allocations/default"),
          cleanForFirebase({ ...entry, month: "default" })
        );
      }
      this.isFirebaseConnected = true;
      this.notify();
    } catch (err: unknown) {
      console.warn(
        "RTDB saveWalletConfig gagal:",
        err instanceof Error ? err.message : String(err)
      );
    }
  }
}
