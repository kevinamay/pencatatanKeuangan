import * as XLSX from "xlsx";
import {
  IncomeItem,
  ExpenseItem,
  SavingsAllocation,
  MoneyMarketProduct,
  PlannedItem,
  FinancialGoal,
  DebtItem,
  DebtType,
  IncomeCategory,
  ExpenseCategory,
  SavingsTargetType,
  SavingsFundingSource,
  PlannedItemUrgency,
  PlannedItemType,
  GoalCategory,
} from "@/types/finance";
import { FinanceStorage, getLocalDateString, getLocalMonthString } from "./storage";

export interface ExportDataPayload {
  month: string;
  incomes: IncomeItem[];
  expenses: ExpenseItem[];
  savings: SavingsAllocation[];
  moneyMarket: MoneyMarketProduct[];
  plannedItems: PlannedItem[];
  financialGoals?: FinancialGoal[];
  debts?: DebtItem[];
}

/**
 * Format angka ke format Rupiah standar untuk teks Excel
 */
function formatRupiah(num: number): string {
  return "Rp " + (num || 0).toLocaleString("id-ID");
}

/**
 * Ekspor data keuangan ke file Excel (.xlsx) dengan multi-sheet rapi
 */
export function exportToExcel(payload: ExportDataPayload): void {
  const { month, incomes, expenses, savings, moneyMarket, plannedItems, debts = [] } = payload;

  // Filter transaksi & gaji secara konsisten berdasarkan bulan yang dipilih jika ada
  const matchMonth = (itemMonth?: string, itemDate?: string) =>
    !month || itemMonth === month || Boolean(itemDate && itemDate.startsWith(month));

  const filteredIncomes = incomes.filter((i) => matchMonth(i.month, i.date));
  const filteredExpenses = expenses.filter((e) => matchMonth(e.month, e.date));
  const filteredSavings = savings.filter((s) => matchMonth(s.month, s.date));

  const totalIncome = filteredIncomes.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const totalExpense = filteredExpenses.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const salarySavings = filteredSavings
    .filter((s) => s.fundingSource !== "external")
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const externalSavings = filteredSavings
    .filter((s) => s.fundingSource === "external")
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);

  const sisaGajiBersih = totalIncome - totalExpense - salarySavings;

  const workbook = XLSX.utils.book_new();

  // --- SHEET 1: RINGKASAN REKONSILIASI GAJI ---
  const summaryRows = [
    ["LAPORAN REKONSILIASI KEUANGAN - TOKYO NEKO FINPLAN"],
    ["Periode Bulan", month || "Semua Waktu"],
    ["Tanggal Cetak / Ekspor", new Date().toLocaleString("id-ID")],
    [],
    ["METRIK REKONSILIASI GAJI", "NOMINAL (RP)", "KETERANGAN"],
    ["Total Pemasukan Gaji Pokok", totalIncome, formatRupiah(totalIncome)],
    ["Total Belanja Pengeluaran", totalExpense, formatRupiah(totalExpense)],
    ["Total Tabungan dari Gaji", salarySavings, formatRupiah(salarySavings)],
    ["SISA GAJI BERSIH TERSEDIA", sisaGajiBersih, formatRupiah(sisaGajiBersih)],
    ["Status Keuangan", sisaGajiBersih >= 0 ? "Surplus Aman" : "Defisit (Perlu Evaluasi)"],
    [],
    ["TABUNGAN DILUAR GAJI POKOK", "NOMINAL (RP)", "KETERANGAN"],
    ["Tabungan dari Luar Gaji (Bonus/Side Income)", externalSavings, formatRupiah(externalSavings)],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Ringkasan Gaji");

  // --- SHEET 2: RIWAYAT BELANJA (EXPENSES) ---
  const expenseHeaders = [
    "ID Transaksi",
    "Tanggal",
    "Kategori Pos Belanja",
    "Keterangan / Keperluan",
    "Nominal Riil (Rp)",
  ];
  const expenseRows = filteredExpenses.map((exp) => [
    exp.id,
    exp.date,
    exp.category,
    exp.title || exp.note || "-",
    exp.amount,
  ]);
  const expenseSheet = XLSX.utils.aoa_to_sheet([
    ["RIWAYAT PENGELUARAN & BELANJA HARIAN"],
    expenseHeaders,
    ...expenseRows,
  ]);
  XLSX.utils.book_append_sheet(workbook, expenseSheet, "Transaksi Belanja");

  // --- SHEET 3: TABUNGAN & PASAR UANG ---
  const savingsHeaders = [
    "Nama Akun / Alokasi",
    "Tipe Alokasi",
    "Sumber Dana",
    "Tanggal Alokasi",
    "Nominal Tersimpan (Rp)",
  ];
  const savingsRows = filteredSavings.map((sav) => [
    sav.accountName,
    sav.targetType,
    sav.fundingSource === "external" ? "Luar Gaji" : "Potong Gaji",
    sav.date,
    sav.amount,
  ]);

  const mmHeaders = [
    "Produk Pasar Uang",
    "Platform Sekuritas",
    "Modal Pokok (Rp)",
    "Imbal Hasil / Return (% / thn)",
    "Estimasi Profit Harian (Rp)",
    "Total Akumulasi Keuntungan (Rp)",
    "Nilai Aset Sekarang (Rp)",
  ];
  const mmRows = moneyMarket.map((m) => {
    const dailyProfit = ((m.initialCapital || 0) * ((m.returnRatePa || 0) / 100)) / 365;
    const totalProfit = m.accumulatedReturn || 0;
    const totalAsset = (m.initialCapital || 0) + totalProfit;
    return [
      m.name,
      m.platform || "Bibit",
      m.initialCapital || 0,
      (m.returnRatePa || 0) + "%",
      Math.round(dailyProfit),
      Math.round(totalProfit),
      Math.round(totalAsset),
    ];
  });

  const portfolioSheet = XLSX.utils.aoa_to_sheet([
    ["DAFTAR ALOKASI TABUNGAN"],
    savingsHeaders,
    ...savingsRows,
    [],
    ["PORTOFOLIO REKSA DANA PASAR UANG"],
    mmHeaders,
    ...mmRows,
  ]);
  XLSX.utils.book_append_sheet(workbook, portfolioSheet, "Tabungan & Pasar Uang");

  // --- SHEET 4: RENCANA / WACANA BELANJA ---
  const plannedHeaders = [
    "Nama Rencana / Wacana",
    "Kategori Pos",
    "Estimasi Nominal (Rp)",
    "Tipe Rencana",
    "Status Realisasi",
    "Tanggal Realisasi",
  ];
  const plannedRows = plannedItems.map((p) => [
    p.title,
    p.category,
    p.estimatedAmount,
    p.itemType === "savings" ? "Alokasi Tabungan" : "Belanja Kebutuhan",
    p.isPaid ? "Sudah Terealisasi" : "Belum Direalisasikan",
    p.paidDate || "-",
  ]);
  const plannedSheet = XLSX.utils.aoa_to_sheet([
    ["DAFTAR RENCANA & WACANA KEUANGAN"],
    plannedHeaders,
    ...plannedRows,
  ]);
  XLSX.utils.book_append_sheet(workbook, plannedSheet, "Rencana Wacana");

  // --- SHEET 5: HUTANG & PIUTANG ---
  const activeReceivables = debts
    .filter((d) => d.type === "receivable" && !d.isSettled)
    .reduce((acc, d) => acc + Math.max(0, d.amount - (d.paidAmount || 0)), 0);
  const activePayables = debts
    .filter((d) => d.type === "payable" && !d.isSettled)
    .reduce((acc, d) => acc + Math.max(0, d.amount - (d.paidAmount || 0)), 0);

  const debtHeaders = [
    "No",
    "Jenis",
    "Nama Orang / Pihak",
    "Tanggal Catat",
    "Nominal Pokok (Rp)",
    "Sudah Dibayar (Rp)",
    "Sisa Tagihan (Rp)",
    "Status",
    "Jumlah Cicilan",
    "Keterangan",
  ];
  const debtRows = debts.map((d, idx) => {
    const remaining = Math.max(0, (d.amount || 0) - (d.paidAmount || 0));
    return [
      idx + 1,
      d.type === "receivable" ? "Piutang (Orang Hutang ke Kita)" : "Hutang (Kita Hutang ke Orang)",
      d.personName,
      d.date,
      d.amount || 0,
      d.paidAmount || 0,
      remaining,
      d.isSettled ? `Lunas (${d.settledDate || "-"})` : "Belum Lunas",
      (d.payments || []).length,
      d.note || "-",
    ];
  });

  const debtSheet = XLSX.utils.aoa_to_sheet([
    ["BUKU CATATAN HUTANG & PIUTANG (MANDIRI)"],
    ["Total Piutang Aktif (Orang Hutang ke Kita)", formatRupiah(activeReceivables)],
    ["Total Hutang Aktif (Kita Hutang ke Orang)", formatRupiah(activePayables)],
    ["Posisi Bersih (Piutang - Hutang)", formatRupiah(activeReceivables - activePayables)],
    [""],
    debtHeaders,
    ...debtRows,
  ]);
  debtSheet["!cols"] = [
    { wch: 5 },
    { wch: 30 },
    { wch: 24 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 20 },
    { wch: 14 },
    { wch: 32 },
  ];
  XLSX.utils.book_append_sheet(workbook, debtSheet, "Hutang & Piutang");

  // Unduh file ke komputer / HP
  const filename = `Tokyo_Neko_Keuangan_${month || getLocalDateString()}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

/**
 * Ekspor seluruh data Firebase ke file JSON cadangan (Backup)
 */
export function exportBackupJson(payload: ExportDataPayload): void {
  const backupData = {
    app: "Tokyo Neko FinPlan",
    version: "2.0",
    exportDate: new Date().toISOString(),
    ...payload,
  };

  const jsonString = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `Tokyo_Neko_Backup_${getLocalDateString()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Membaca dan memvalidasi file JSON cadangan untuk dipulihkan ke database (dengan deduplikasi)
 */
export async function restoreBackupJson(file: File): Promise<{ success: boolean; message: string; count?: number }> {
  try {
    const text = await file.text();
    const data = JSON.parse(text);

    if (!data || typeof data !== "object") {
      throw new Error("File backup tidak valid.");
    }

    const todayStr = getLocalDateString();
    const currentMonthStr = getLocalMonthString();

    const existingIncomes = FinanceStorage.getIncomes();
    const existingExpenses = FinanceStorage.getExpenses();
    const existingSavings = FinanceStorage.getSavings();
    const existingMM = FinanceStorage.getMoneyMarket();
    const existingPlanned = FinanceStorage.getPlannedItems();
    const existingGoals = FinanceStorage.getGoals();
    const existingDebts = FinanceStorage.getDebts();

    let restoredCount = 0;
    let skippedCount = 0;

    // 1. Incomes
    if (Array.isArray(data.incomes)) {
      for (const item of data.incomes) {
        if (item.amount) {
          const date = item.date || todayStr;
          const amount = Number(item.amount);
          const source = item.source || "Gaji Utama";
          const isDup = existingIncomes.some(
            (e) =>
              (item.id && e.id === item.id) ||
              (e.date === date && e.amount === amount && e.source === source && (e.note || "") === (item.note || ""))
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addIncome({
            date,
            month: item.month || date.slice(0, 7) || currentMonthStr,
            amount,
            category: (item.category as IncomeCategory) || "Gaji Pokok",
            source,
            note: item.note || "",
          });
          restoredCount++;
        }
      }
    }

    // 2. Expenses
    if (Array.isArray(data.expenses)) {
      for (const item of data.expenses) {
        if (item.amount) {
          const date = item.date || todayStr;
          const amount = Number(item.amount);
          const category = (item.category as ExpenseCategory) || "Belanja Bulanan";
          const isDup = existingExpenses.some(
            (e) =>
              (item.id && e.id === item.id) ||
              (e.date === date &&
                e.amount === amount &&
                e.category === category &&
                (e.title || "") === (item.title || "") &&
                (e.note || "") === (item.note || ""))
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addExpense({
            date,
            month: item.month || date.slice(0, 7) || currentMonthStr,
            amount,
            category,
            title: item.title,
            note: item.note || "",
          });
          restoredCount++;
        }
      }
    }

    // 3. Savings
    if (Array.isArray(data.savings)) {
      for (const item of data.savings) {
        if (item.amount) {
          const date = item.date || todayStr;
          const amount = Number(item.amount);
          const accountName = item.accountName || item.name || "Tabungan";
          const isDup = existingSavings.some(
            (e) =>
              (item.id && e.id === item.id) ||
              (e.date === date && e.amount === amount && e.accountName === accountName)
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addSavings({
            accountName,
            targetType: (item.targetType as SavingsTargetType) || "goal",
            fundingSource: (item.fundingSource as SavingsFundingSource) || "salary",
            amount,
            date,
            month: item.month || date.slice(0, 7) || currentMonthStr,
            note: item.note,
          });
          restoredCount++;
        }
      }
    }

    // 4. Money Market
    if (Array.isArray(data.moneyMarket)) {
      for (const item of data.moneyMarket) {
        if (item.name) {
          const isDup = existingMM.some(
            (e) =>
              (item.id && e.id === item.id) ||
              e.name.trim().toLowerCase() === String(item.name).trim().toLowerCase()
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addMoneyMarketProduct({
            name: item.name,
            platform: item.platform || "Bibit",
            initialCapital: Number(item.initialCapital || item.principalAmount || 0),
            returnRatePa: Number(item.returnRatePa || item.annualReturnRate || 5.5),
            startDate: item.startDate || todayStr,
            accumulatedReturn: Number(item.accumulatedReturn || item.accumulatedProfit || 0),
            notes: item.notes,
          });
          restoredCount++;
        }
      }
    }

    // 5. Planned Items
    if (Array.isArray(data.plannedItems)) {
      for (const item of data.plannedItems) {
        if (item.title) {
          const estimatedAmount = Number(item.estimatedAmount || 0);
          const targetMonth = item.targetMonth || item.month || currentMonthStr;
          const isDup = existingPlanned.some(
            (e) =>
              (item.id && e.id === item.id) ||
              (e.title.trim().toLowerCase() === String(item.title).trim().toLowerCase() &&
                e.estimatedAmount === estimatedAmount &&
                e.targetMonth === targetMonth)
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addPlannedItem({
            title: item.title,
            estimatedAmount,
            category: (item.category as any) || "Belanja Bulanan",
            urgency: (item.urgency as PlannedItemUrgency) || "penting",
            targetMonth,
            itemType: (item.itemType as PlannedItemType) || "expense",
            savingsTargetType: item.savingsTargetType,
            note: item.note,
          });
          restoredCount++;
        }
      }
    }

    // 6. Financial Goals (Celengan Impian)
    const goalsArray = Array.isArray(data.financialGoals)
      ? data.financialGoals
      : Array.isArray(data.goals)
      ? data.goals
      : [];
    for (const item of goalsArray) {
      if (item.title && item.targetAmount) {
        const targetAmount = Number(item.targetAmount);
        const isDup = existingGoals.some(
          (e) =>
            (item.id && e.id === item.id) ||
            (e.title.trim().toLowerCase() === String(item.title).trim().toLowerCase() &&
              e.targetAmount === targetAmount)
        );
        if (isDup) {
          skippedCount++;
          continue;
        }
        await FinanceStorage.addGoal({
          title: item.title,
          targetAmount,
          currentAmount: Number(item.currentAmount || 0),
          targetDate: item.targetDate || currentMonthStr,
          category: (item.category as GoalCategory) || "lainnya",
          iconEmoji: item.iconEmoji || "🎯",
          note: item.note,
          linkedMoneyMarketId: item.linkedMoneyMarketId,
          linkedAccountName: item.linkedAccountName,
        });
        restoredCount++;
      }
    }

    // 7. Debts (Hutang & Piutang)
    if (Array.isArray(data.debts)) {
      for (const item of data.debts) {
        if (item.personName && item.amount) {
          const type = (item.type === "payable" ? "payable" : "receivable") as DebtType;
          const amount = Number(item.amount);
          const date = item.date || todayStr;
          const isDup = existingDebts.some(
            (e) =>
              (item.id && e.id === item.id) ||
              (e.type === type &&
                e.personName.trim().toLowerCase() === String(item.personName).trim().toLowerCase() &&
                e.amount === amount &&
                e.date === date)
          );
          if (isDup) {
            skippedCount++;
            continue;
          }
          await FinanceStorage.addDebt({
            type,
            personName: item.personName,
            amount,
            paidAmount: Number(item.paidAmount || 0),
            date,
            note: item.note,
            isSettled: Boolean(item.isSettled),
            settledDate: item.settledDate,
            payments: Array.isArray(item.payments) ? item.payments : [],
          });
          restoredCount++;
        }
      }
    }

    const skipInfo = skippedCount > 0 ? ` (${skippedCount} data duplikat dilewati)` : "";
    return {
      success: true,
      message: `Berhasil memulihkan ${restoredCount} catatan baru ke database${skipInfo}.`,
      count: restoredCount,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || "Gagal memproses file cadangan.",
    };
  }
}
