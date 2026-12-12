/**
 * Registry layar Dashboard Toko — /dashboard/toko/*.
 *
 * Menu utama (6): Ringkasan, Pesanan, Keuangan, Produk & Promo, Ulasan,
 * Pengaturan Toko. Sub-rute memakai `group` agar Sidebar mengelompokkan
 * menu. Semua layar memakai useDashboard() (bootstrap terfilter server);
 * tidak ada fetch sendiri dan tidak ada angka dummy.
 *
 * Cakupan: 58 fitur toko (Fase 1: 24, Fase 2: 7, Fase 3: 12, Fase 4: 15)
 * — lihat ~/workspace/zeta-dashboards-v2.6.18/toko.txt.
 */
import {
  BarChart3,
  Bell,
  Boxes,
  ChefHat,
  FileText,
  History,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  MessageSquare,
  Package,
  Percent,
  RotateCcw,
  Settings,
  ShoppingBag,
  Star,
  TicketPercent,
  TrendingUp,
  Truck,
  Wallet,
  AlertTriangle,
  Zap,
  Receipt,
} from "lucide-react";
import type { DashboardRoute } from "./types";
import { RingkasanScreen } from "./screens/toko/RingkasanScreen";
import { PesananScreen } from "./screens/toko/PesananScreen";
import { DapurScreen } from "./screens/toko/DapurScreen";
import { LacakScreen } from "./screens/toko/LacakScreen";
import { ChatScreen } from "./screens/toko/ChatScreen";
import { BermasalahScreen } from "./screens/toko/BermasalahScreen";
import { BatalScreen } from "./screens/toko/BatalScreen";
import { KeuanganScreen } from "./screens/toko/KeuanganScreen";
import { MutasiScreen } from "./screens/toko/MutasiScreen";
import { LaporanScreen } from "./screens/toko/LaporanScreen";
import { PenarikanScreen } from "./screens/toko/PenarikanScreen";
import { KomisiScreen } from "./screens/toko/KomisiScreen";
import { ProdukScreen } from "./screens/toko/ProdukScreen";
import { PerformaProdukScreen } from "./screens/toko/PerformaProdukScreen";
import { FlashSaleScreen } from "./screens/toko/FlashSaleScreen";
import { VoucherScreen } from "./screens/toko/VoucherScreen";
import { DiskonScreen } from "./screens/toko/DiskonScreen";
import { BundlingScreen } from "./screens/toko/BundlingScreen";
import { KategoriScreen } from "./screens/toko/KategoriScreen";
import { UlasanScreen } from "./screens/toko/UlasanScreen";
import { AnalitikScreen } from "./screens/toko/AnalitikScreen";
import { PengaturanScreen } from "./screens/toko/PengaturanScreen";
import { NotifikasiScreen } from "./screens/toko/NotifikasiScreen";

export const tokoBasePath = "/dashboard/toko";

export const tokoRoutes: DashboardRoute[] = [
  // Menu utama: Ringkasan
  { path: "/dashboard/toko/ringkasan", label: "Ringkasan", icon: LayoutDashboard, component: RingkasanScreen },
  // Menu utama: Pesanan
  { path: "/dashboard/toko/pesanan", label: "Pesanan", icon: ShoppingBag, component: PesananScreen, group: "Pesanan" },
  { path: "/dashboard/toko/pesanan/dapur", label: "Alur pesanan", icon: ChefHat, component: DapurScreen, group: "Pesanan" },
  { path: "/dashboard/toko/pesanan/lacak", label: "Lacak pengiriman", shortLabel: "Lacak", icon: Truck, component: LacakScreen, group: "Pesanan" },
  { path: "/dashboard/toko/pesanan/chat", label: "Chat pembeli & driver", shortLabel: "Chat", icon: MessageSquare, component: ChatScreen, group: "Pesanan" },
  { path: "/dashboard/toko/pesanan/bermasalah", label: "Pesanan bermasalah", icon: AlertTriangle, component: BermasalahScreen, group: "Pesanan" },
  { path: "/dashboard/toko/pesanan/batal", label: "Pesanan batal", icon: RotateCcw, component: BatalScreen, group: "Pesanan" },
  // Menu utama: Keuangan
  { path: "/dashboard/toko/keuangan", label: "Keuangan", icon: Wallet, component: KeuanganScreen, group: "Keuangan" },
  { path: "/dashboard/toko/keuangan/mutasi", label: "Riwayat saldo", icon: History, component: MutasiScreen, group: "Keuangan" },
  { path: "/dashboard/toko/keuangan/laporan", label: "Laporan keuangan", icon: FileText, component: LaporanScreen, group: "Keuangan" },
  { path: "/dashboard/toko/keuangan/penarikan", label: "Penarikan saldo", icon: Landmark, component: PenarikanScreen, group: "Keuangan" },
  { path: "/dashboard/toko/keuangan/komisi", label: "Komisi & ongkir", icon: Receipt, component: KomisiScreen, group: "Keuangan" },
  // Menu utama: Produk & Promo
  { path: "/dashboard/toko/produk", label: "Produk & promo", icon: Package, component: ProdukScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/performa", label: "Performa produk", icon: TrendingUp, component: PerformaProdukScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/flash-sale", label: "Flash sale", icon: Zap, component: FlashSaleScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/voucher", label: "Voucher toko", icon: TicketPercent, component: VoucherScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/diskon", label: "Diskon & harga coret", icon: Percent, component: DiskonScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/bundling", label: "Paket bundling", icon: Boxes, component: BundlingScreen, group: "Produk & promo" },
  { path: "/dashboard/toko/produk/kategori", label: "Kategori & etalase", icon: LayoutGrid, component: KategoriScreen, group: "Produk & promo" },
  // Menu utama: Ulasan
  { path: "/dashboard/toko/ulasan", label: "Ulasan", icon: Star, component: UlasanScreen, group: "Ulasan" },
  { path: "/dashboard/toko/ulasan/analitik", label: "Analitik & reputasi", icon: BarChart3, component: AnalitikScreen, group: "Ulasan" },
  // Menu utama: Pengaturan Toko
  { path: "/dashboard/toko/pengaturan", label: "Pengaturan toko", icon: Settings, component: PengaturanScreen, group: "Pengaturan toko" },
  { path: "/dashboard/toko/pengaturan/notifikasi", label: "Notifikasi", icon: Bell, component: NotifikasiScreen, group: "Pengaturan toko" },
];
