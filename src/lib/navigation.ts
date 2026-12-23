import {
  LayoutDashboard,
  ArrowUpDown,
  TrendingUp,
  Wallet,
  ShoppingBag,
  HandCoins,
  FileText,
  LucideIcon,
} from "lucide-react";
import { AppTab } from "@/types/finance";

export interface AppNavTabItem {
  id: AppTab;
  label: string;
  shortLabel: string;
  desc: string;
  icon: LucideIcon;
}

export const APP_NAV_TABS: AppNavTabItem[] = [
  {
    id: "dashboard",
    label: "Ringkasan",
    shortLabel: "Ringkasan",
    desc: "Dashboard & visualisasi grafik",
    icon: LayoutDashboard,
  },
  {
    id: "transactions",
    label: "Transaksi",
    shortLabel: "Transaksi",
    desc: "Pemasukan & pengeluaran kas",
    icon: ArrowUpDown,
  },
  {
    id: "savings",
    label: "Tabungan & Pasar Uang",
    shortLabel: "Tabungan",
    desc: "Celengan impian & pasar uang",
    icon: TrendingUp,
  },
  {
    id: "wallets",
    label: "Pembagian Dompet",
    shortLabel: "Dompet",
    desc: "Makan, keseharian & investasi",
    icon: Wallet,
  },
  {
    id: "planned",
    label: "Rencana & Wishlist",
    shortLabel: "Rencana",
    desc: "Wacana belanja & wishlist",
    icon: ShoppingBag,
  },
  {
    id: "debts",
    label: "Hutang & Piutang",
    shortLabel: "Hutang",
    desc: "Catatan hutang & piutang mandiri",
    icon: HandCoins,
  },
  {
    id: "report",
    label: "Audit Rekonsiliasi",
    shortLabel: "Audit",
    desc: "Rekonsiliasi & ekspor laporan",
    icon: FileText,
  },
];

export function isValidAppTab(value: string | null): value is AppTab {
  return APP_NAV_TABS.some((t) => t.id === value);
}
