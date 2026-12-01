"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  HandCoins,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Search,
  List,
  Users,
  CheckCircle2,
  Coins,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  History,
  Check,
} from "lucide-react";
import { DebtItem, DebtType } from "@/types/finance";
import { FinanceStorage, formatRupiah, formatTanggalIndo } from "@/lib/storage";
import { getCatThemeConfig } from "./catThemeConfig";
import { InteractiveCatMascot } from "./InteractiveCatMascot";
import { DebtModal } from "./DebtModal";
import { DebtPaymentModal } from "./DebtPaymentModal";

interface CatDebtsViewProps {
  debts: DebtItem[];
  variantId: number;
  isBalanceHidden?: boolean;
}

interface PersonGroup {
  key: string;
  displayName: string;
  items: DebtItem[];
  activeReceivable: number;
  activePayable: number;
  netBalance: number; // receivable - payable
  activeCount: number;
  settledCount: number;
}

export const CatDebtsView: React.FC<CatDebtsViewProps> = ({
  debts,
  variantId,
  isBalanceHidden = false,
}) => {
  const theme = getCatThemeConfig(variantId);

  // Filter & View Mode States
  const [viewMode, setViewMode] = useState<"list" | "person">("list");
  const [typeFilter, setTypeFilter] = useState<"all" | DebtType>("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "settled" | "all">("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [expandedPersonKeys, setExpandedPersonKeys] = useState<Record<string, boolean>>({});

  // Modal States
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [modalDefaultType, setModalDefaultType] = useState<DebtType>("receivable");
  const [paymentDebt, setPaymentDebt] = useState<DebtItem | null>(null);

  const mask = (val: number, prefix: string = "") =>
    isBalanceHidden ? "Rp ••••••" : `${prefix}${formatRupiah(val)}`;

  // Ringkasan Global (selalu dari seluruh catatan aktif)
  const summary = useMemo(() => {
    const active = debts.filter((d) => !d.isSettled);
    const settled = debts.filter((d) => d.isSettled);
    const totalReceivable = active
      .filter((d) => d.type === "receivable")
      .reduce((acc, d) => acc + Math.max(0, d.amount - (d.paidAmount || 0)), 0);
    const totalPayable = active
      .filter((d) => d.type === "payable")
      .reduce((acc, d) => acc + Math.max(0, d.amount - (d.paidAmount || 0)), 0);
    const receivableCount = active.filter((d) => d.type === "receivable").length;
    const payableCount = active.filter((d) => d.type === "payable").length;

    return {
      totalReceivable,
      totalPayable,
      netPosition: totalReceivable - totalPayable,
      receivableCount,
      payableCount,
      activeCount: active.length,
      settledCount: settled.length,
    };
  }, [debts]);

  // Daftar tersaring
  const filteredDebts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return debts.filter((d) => {
      if (typeFilter !== "all" && d.type !== typeFilter) return false;
      if (statusFilter === "active" && d.isSettled) return false;
      if (statusFilter === "settled" && !d.isSettled) return false;
      if (q) {
        const matchName = d.personName.toLowerCase().includes(q);
        const matchNote = (d.note || "").toLowerCase().includes(q);
        if (!matchName && !matchNote) return false;
      }
      return true;
    });
  }, [debts, typeFilter, statusFilter, searchQuery]);

  // Pengelompokan per Nama Orang
  const personGroups = useMemo<PersonGroup[]>(() => {
    const map = new Map<string, PersonGroup>();
    for (const item of filteredDebts) {
      const key = item.personName.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          displayName: item.personName.trim(),
          items: [],
          activeReceivable: 0,
          activePayable: 0,
          netBalance: 0,
          activeCount: 0,
          settledCount: 0,
        });
      }
      const group = map.get(key)!;
      group.items.push(item);
      const remaining = Math.max(0, item.amount - (item.paidAmount || 0));
      if (item.isSettled) {
        group.settledCount++;
      } else {
        group.activeCount++;
        if (item.type === "receivable") {
          group.activeReceivable += remaining;
        } else {
          group.activePayable += remaining;
        }
      }
      group.netBalance = group.activeReceivable - group.activePayable;
    }

    return Array.from(map.values()).sort((a, b) => {
      const aTotal = a.activeReceivable + a.activePayable;
      const bTotal = b.activeReceivable + b.activePayable;
      if (bTotal !== aTotal) return bTotal - aTotal;
      return a.displayName.localeCompare(b.displayName);
    });
  }, [filteredDebts]);

  const existingNames = useMemo(
    () => Array.from(new Set(debts.map((d) => d.personName.trim()))),
    [debts]
  );

  const openAddModal = (defaultType: DebtType = "receivable") => {
    setEditingDebt(null);
    setModalDefaultType(defaultType);
    setIsDebtModalOpen(true);
  };

  const openEditModal = (debt: DebtItem) => {
    setEditingDebt(debt);
    setIsDebtModalOpen(true);
  };

  const handleQuickSettle = async (debt: DebtItem) => {
    const remaining = Math.max(0, debt.amount - (debt.paidAmount || 0));
    const label = debt.type === "receivable" ? "piutang dari" : "hutang ke";
    if (
      confirm(
        `Tandai ${label} "${debt.personName}" lunas sekarang? Sisa sebesar ${formatRupiah(remaining)} akan dicatat sebagai pelunasan penuh.`
      )
    ) {
      await FinanceStorage.settleDebt(debt.id);
    }
  };

  const handleDeleteDebt = async (debt: DebtItem) => {
    if (
      confirm(
        `Hapus catatan ${debt.type === "receivable" ? "Piutang" : "Hutang"} "${debt.personName}" senilai ${formatRupiah(debt.amount)}?`
      )
    ) {
      await FinanceStorage.deleteDebt(debt.id);
    }
  };

  const handleDeletePayment = async (debtId: string, paymentId: string, amount: number) => {
    if (confirm(`Hapus riwayat pembayaran cicilan sebesar ${formatRupiah(amount)}?`)) {
      await FinanceStorage.deleteDebtPayment(debtId, paymentId);
    }
  };

  const toggleHistory = (id: string) => {
    setExpandedHistoryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const togglePerson = (key: string) => {
    setExpandedPersonKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Render kartu 1 catatan Hutang/Piutang (dipakai di mode list maupun di dalam expand grup per orang)
  const renderDebtCard = (debt: DebtItem, compact: boolean = false) => {
    const isReceivable = debt.type === "receivable";
    const paid = debt.paidAmount || 0;
    const remaining = Math.max(0, debt.amount - paid);
    const percent = debt.amount > 0 ? Math.min(100, Math.round((paid / debt.amount) * 100)) : 0;
    const payments = debt.payments || [];
    const isHistoryOpen = !!expandedHistoryIds[debt.id];

    return (
      <div
        key={debt.id}
        className={`rounded-2xl border transition-all ${
          compact ? "bg-[#FAF7F2]/70 p-4" : "bg-white p-4 sm:p-5 shadow-2xs hover:shadow-sm"
        } ${
          debt.isSettled
            ? "border-stone-200/80 opacity-85"
            : isReceivable
            ? "border-[#E8E2D8] hover:border-emerald-300/80"
            : "border-[#E8E2D8] hover:border-rose-300/80"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          {/* Left: Info Utama */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                debt.isSettled
                  ? "bg-stone-100 text-stone-500 border-stone-200"
                  : isReceivable
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-rose-50 text-rose-700 border-rose-200"
              }`}
            >
              {debt.isSettled ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : isReceivable ? (
                <ArrowDownLeft className="w-5 h-5" />
              ) : (
                <ArrowUpRight className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-black text-sm sm:text-base text-stone-900 truncate">
                  {debt.personName}
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    isReceivable
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  {isReceivable ? "Piutang • Orang ke Kita" : "Hutang • Kita ke Orang"}
                </span>
                {debt.isSettled && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-800 text-white">
                    ✓ Lunas {debt.settledDate ? `(${formatTanggalIndo(debt.settledDate)})` : ""}
                  </span>
                )}
              </div>

              <p className="text-xs text-stone-500">
                <span>Dicatat {formatTanggalIndo(debt.date)}</span>
                {debt.note && <span className="text-stone-700 font-medium"> • {debt.note}</span>}
              </p>
            </div>
          </div>

          {/* Right: Nominal & Sisa */}
          <div className="flex sm:flex-col items-end justify-between sm:justify-start gap-1 text-right shrink-0">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                {debt.isSettled ? "Total Lunas" : "Sisa Tagihan"}
              </span>
              <span
                className={`text-base sm:text-lg font-black font-mono ${
                  debt.isSettled
                    ? "text-stone-500 line-through"
                    : isReceivable
                    ? "text-emerald-700"
                    : "text-rose-700"
                }`}
              >
                {debt.isSettled ? mask(debt.amount) : mask(remaining)}
              </span>
            </div>
            {!debt.isSettled && paid > 0 && (
              <span className="text-[11px] font-semibold text-stone-500 font-mono">
                dari {mask(debt.amount)}
              </span>
            )}
          </div>
        </div>

        {/* Progress Bar Pelunasan */}
        <div className="mt-3.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
            <span>
              Terbayar: <strong className="text-stone-800 font-mono">{mask(paid)}</strong> /{" "}
              <span className="font-mono">{mask(debt.amount)}</span>
            </span>
            <span className="font-mono font-bold text-[#854D0E]">{percent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-stone-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                debt.isSettled
                  ? "bg-emerald-600"
                  : isReceivable
                  ? "bg-emerald-500"
                  : "bg-rose-500"
              }`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {/* Footer Aksi */}
        <div className="mt-4 pt-3 border-t border-[#E8E2D8]/80 flex flex-wrap items-center justify-between gap-2">
          {/* Kiri: Riwayat Cicilan */}
          <button
            type="button"
            onClick={() => toggleHistory(debt.id)}
            className="text-xs font-bold text-stone-500 hover:text-[#854D0E] transition flex items-center gap-1 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat Cicilan ({payments.length})</span>
            {isHistoryOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {/* Kanan: Tombol Bayar / Lunasi / Edit / Hapus */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {!debt.isSettled && (
              <>
                <button
                  type="button"
                  onClick={() => setPaymentDebt(debt)}
                  className="px-3 py-1.5 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white font-bold text-xs shadow-2xs active:scale-95 transition flex items-center gap-1 cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Bayar / Cicil</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickSettle(debt)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs active:scale-95 transition flex items-center gap-1 cursor-pointer"
                  title="Langsung lunasi sisa tagihan"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Lunasi</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => openEditModal(debt)}
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer"
              title="Edit Catatan"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteDebt(debt)}
              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
              title="Hapus Catatan"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panel Riwayat Cicilan (Expandable) */}
        {isHistoryOpen && (
          <div className="mt-3 pt-3 border-t border-dashed border-[#E8E2D8] space-y-2 animate-fade-in">
            {payments.length === 0 ? (
              <p className="text-[11px] text-stone-400 italic">
                Belum ada riwayat cicilan pembayaran. Klik &quot;Bayar / Cicil&quot; untuk mencatat pembayaran pertama.
              </p>
            ) : (
              <div className="space-y-1.5">
                {payments.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-stone-800">
                        Cicilan #{idx + 1} • {formatTanggalIndo(p.date)}
                      </span>
                      {p.note && (
                        <span className="text-stone-500 block text-[11px] truncate">{p.note}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-black text-emerald-700">
                        +{mask(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(debt.id, p.id, p.amount)}
                        className="p-1 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Hapus cicilan ini"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8 animate-fade-in">
      {/* 1. Hero Header Card */}
      <div className="rounded-3xl bg-white border border-[#E8E2D8] p-6 sm:p-8 shadow-sm relative overflow-hidden">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          <div className="space-y-3 text-center lg:text-left max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF7F2] text-[#854D0E] text-xs font-bold border border-[#E8E2D8]">
              <HandCoins className="w-3.5 h-3.5" />
              <span>Buku Catatan Mandiri • Sinkron Firebase Cloud</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              Pencatatan Hutang & Piutang
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 leading-relaxed">
              Pantau uang yang dipinjam orang lain (<strong className="text-emerald-700">Piutang</strong>) dan
              kewajiban pinjaman kamu (<strong className="text-rose-700">Hutang</strong>) lintas bulan lengkap
              dengan progress cicilan — terpisah dari saldo gaji bulanan.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
              <button
                type="button"
                onClick={() => openAddModal("receivable")}
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black shadow-xs active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Piutang (Orang Hutang)</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal("payable")}
                className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black shadow-xs active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Catat Hutang (Kita Hutang)</span>
              </button>
            </div>
          </div>

          <div className="hidden sm:block shrink-0">
            <InteractiveCatMascot
              animation={theme.pageAnimations.transactions}
              theme={theme}
              size="lg"
              quotes={[
                "Meow~ Catat hutang & piutang biar silaturahmi tetap lancar!",
                "Jangan lupa klik Bayar / Cicil setiap kali ada pelunasan ya 🐾",
                "Mode Grup per Orang memudahkanmu cek total tagihan per teman!",
              ]}
            />
          </div>
        </div>
      </div>

      {/* 2. 3 Kartu Ringkasan Utama */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
        {/* Card 1: Total Piutang Aktif */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8E2D8] shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Total Piutang Aktif
            </span>
            <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
              <ArrowDownLeft className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-black font-mono text-emerald-700 tracking-tight">
            {mask(summary.totalReceivable)}
          </h3>
          <p className="text-xs text-stone-500 font-medium">
            Orang lain hutang ke kita • <strong>{summary.receivableCount}</strong> catatan aktif
          </p>
        </div>

        {/* Card 2: Total Hutang Aktif */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8E2D8] shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Total Hutang Aktif
            </span>
            <div className="w-9 h-9 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center border border-rose-200">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <h3 className="text-2xl sm:text-3xl font-black font-mono text-rose-700 tracking-tight">
            {mask(summary.totalPayable)}
          </h3>
          <p className="text-xs text-stone-500 font-medium">
            Kita hutang ke orang lain • <strong>{summary.payableCount}</strong> catatan aktif
          </p>
        </div>

        {/* Card 3: Posisi Bersih */}
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E8E2D8] shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Posisi Bersih (Net)
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#FAF7F2] text-[#854D0E] flex items-center justify-center border border-[#E8E2D8]">
              <Scale className="w-5 h-5" />
            </div>
          </div>
          <h3
            className={`text-2xl sm:text-3xl font-black font-mono tracking-tight ${
              summary.netPosition > 0
                ? "text-emerald-700"
                : summary.netPosition < 0
                ? "text-rose-700"
                : "text-stone-900"
            }`}
          >
            {mask(summary.netPosition, summary.netPosition > 0 ? "+" : "")}
          </h3>
          <p className="text-xs text-stone-500 font-medium">
            Piutang dikurangi Hutang • <strong>{summary.settledCount}</strong> riwayat lunas
          </p>
        </div>
      </div>

      {/* 3. Bar Kontrol: Toggle Dual-View, Filter & Pencarian */}
      <div className="rounded-3xl bg-white border border-[#E8E2D8] p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Toggle View Mode */}
          <div className="inline-flex p-1 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] self-start">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                viewMode === "list"
                  ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <List className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Per Catatan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("person")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                viewMode === "person"
                  ? "bg-white text-stone-900 shadow-2xs border border-[#E8E2D8]"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#854D0E]" />
              <span>Grup per Orang</span>
            </button>
          </div>

          {/* Pencarian */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama orang atau keterangan..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] text-xs font-semibold text-stone-800 outline-none focus:border-[#854D0E] transition"
            />
          </div>
        </div>

        {/* Filter Chips: Jenis & Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E2D8]/70">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-full">
            {(
              [
                { id: "all", label: "Semua Jenis" },
                { id: "receivable", label: "Piutang (Orang ke Kita)" },
                { id: "payable", label: "Hutang (Kita ke Orang)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === opt.id
                    ? "bg-[#854D0E] text-white border-[#854D0E]"
                    : "bg-[#FAF7F2] text-stone-600 border-[#E8E2D8] hover:bg-stone-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-full">
            {(
              [
                { id: "active", label: `Belum Lunas (${summary.activeCount})` },
                { id: "settled", label: `Lunas (${summary.settledCount})` },
                { id: "all", label: "Semua Status" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.id
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-600 border-[#E8E2D8] hover:bg-stone-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Daftar Catatan (Mode List vs Mode Grup per Orang) */}
      {filteredDebts.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E8E2D8] p-10 sm:p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] mx-auto flex items-center justify-center text-2xl">
            🤝
          </div>
          <h3 className="text-base font-black text-stone-900">
            {debts.length === 0
              ? "Belum Ada Catatan Hutang atau Piutang"
              : "Tidak Ada Catatan yang Cocok dengan Filter"}
          </h3>
          <p className="text-xs text-stone-500 max-w-sm mx-auto">
            {debts.length === 0
              ? "Mulai catat piutang (uang yang dipinjam orang lain) atau hutang pribadimu agar semuanya rapi dan tersimpan aman di Firebase."
              : "Coba ubah filter status, jenis, atau kata kunci pencarian kamu."}
          </p>
          {debts.length === 0 && (
            <button
              type="button"
              onClick={() => openAddModal("receivable")}
              className="mt-2 px-4 py-2.5 rounded-xl bg-[#854D0E] hover:bg-[#713F12] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Hutang / Piutang Pertama</span>
            </button>
          )}
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-3.5">{filteredDebts.map((debt) => renderDebtCard(debt, false))}</div>
      ) : (
        /* Mode Grup per Orang */
        <div className="space-y-4">
          {personGroups.map((group) => {
            const isExpanded = !!expandedPersonKeys[group.key];
            return (
              <div
                key={group.key}
                className="rounded-3xl bg-white border border-[#E8E2D8] shadow-2xs overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => togglePerson(group.key)}
                  className="w-full p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-[#FAF7F2]/60 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#FAF7F2] border border-[#E8E2D8] flex items-center justify-center font-black text-base text-[#854D0E] shrink-0">
                      {group.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-black text-base text-stone-900 truncate">
                        {group.displayName}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-stone-500 mt-0.5">
                        <span>{group.activeCount} aktif</span>
                        {group.settledCount > 0 && <span>• {group.settledCount} lunas</span>}
                        {group.activeReceivable > 0 && (
                          <span className="text-emerald-700 font-mono">
                            • Piutang: {mask(group.activeReceivable)}
                          </span>
                        )}
                        {group.activePayable > 0 && (
                          <span className="text-rose-700 font-mono">
                            • Hutang: {mask(group.activePayable)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                        {group.netBalance > 0
                          ? "Dia Hutang ke Kita"
                          : group.netBalance < 0
                          ? "Kita Hutang ke Dia"
                          : "Status Bersih"}
                      </span>
                      <span
                        className={`text-base font-black font-mono ${
                          group.netBalance > 0
                            ? "text-emerald-700"
                            : group.netBalance < 0
                            ? "text-rose-700"
                            : "text-stone-600"
                        }`}
                      >
                        {group.netBalance === 0
                          ? "Rp 0 (Lunas)"
                          : mask(Math.abs(group.netBalance), group.netBalance > 0 ? "+" : "-")}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF7F2] border border-[#E8E2D8] text-stone-500">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-[#E8E2D8] space-y-3 animate-fade-in">
                    {group.items.map((debt) => renderDebtCard(debt, true))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <DebtModal
        isOpen={isDebtModalOpen}
        onClose={() => {
          setIsDebtModalOpen(false);
          setEditingDebt(null);
        }}
        editingDebt={editingDebt}
        defaultType={modalDefaultType}
        existingNames={existingNames}
      />

      <DebtPaymentModal
        isOpen={!!paymentDebt}
        onClose={() => setPaymentDebt(null)}
        debt={paymentDebt}
      />
    </div>
  );
};
