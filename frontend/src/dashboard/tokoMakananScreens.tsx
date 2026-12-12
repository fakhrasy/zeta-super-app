/**
 * Registry layar Dashboard Toko Makanan — /dashboard/toko-makanan/*.
 *
 * v2.6.20: dashboard khusus merchant MAKANAN (storeType 'food').
 * Memakai ulang komponen layar toko (screens/toko/*) apa adanya — layar
 * itu sudah sadar storeType (ProdukScreen memakai zeta-food-v2 untuk
 * makanan, RingkasanScreen menampilkan "Rumah makan", DapurScreen
 * memakai alur dapur pending → kitchen_preparing → food_ready) dan
 * sudah sadar slug (useToko().base/slug: navigasi dalam layar dan
 * kunci "dashboard" pada patch mengikuti slug yang sedang dibuka).
 * Yang berbeda di sini hanya basis URL dan label/sidebar yang
 * berbahasa makanan ("Menu makanan", bukan "Produk").
 *
 * Menu utama (6): Ringkasan, Pesanan, Keuangan, Menu & promo, Ulasan,
 * Pengaturan Toko. Sub-rute memakai `group` agar Sidebar
 * mengelompokkan menu — sama seperti tokoScreens.tsx.
 *
 * Guard server: Zeta::dashboard('toko-makanan') menolak merchant
 * retail (storeType != 'food') dengan 403; bootstrap terfilter
 * merchant hanya berisi data toko sendiri (ZetaStore::dashboardSnapshot).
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

export const tokoMakananBasePath = "/dashboard/toko-makanan";

export const tokoMakananRoutes: DashboardRoute[] = [
  // Menu utama: Ringkasan
  { path: "/dashboard/toko-makanan/ringkasan", label: "Ringkasan", icon: LayoutDashboard, component: RingkasanScreen },
  // Menu utama: Pesanan
  { path: "/dashboard/toko-makanan/pesanan", label: "Pesanan", icon: ShoppingBag, component: PesananScreen, group: "Pesanan" },
  { path: "/dashboard/toko-makanan/pesanan/dapur", label: "Alur dapur", icon: ChefHat, component: DapurScreen, group: "Pesanan" },
  { path: "/dashboard/toko-makanan/pesanan/lacak", label: "Lacak pengiriman", shortLabel: "Lacak", icon: Truck, component: LacakScreen, group: "Pesanan" },
  { path: "/dashboard/toko-makanan/pesanan/chat", label: "Chat pembeli & driver", shortLabel: "Chat", icon: MessageSquare, component: ChatScreen, group: "Pesanan" },
  { path: "/dashboard/toko-makanan/pesanan/bermasalah", label: "Pesanan bermasalah", icon: AlertTriangle, component: BermasalahScreen, group: "Pesanan" },
  { path: "/dashboard/toko-makanan/pesanan/batal", label: "Pesanan batal", icon: RotateCcw, component: BatalScreen, group: "Pesanan" },
  // Menu utama: Keuangan
  { path: "/dashboard/toko-makanan/keuangan", label: "Keuangan", icon: Wallet, component: KeuanganScreen, group: "Keuangan" },
  { path: "/dashboard/toko-makanan/keuangan/mutasi", label: "Riwayat saldo", icon: History, component: MutasiScreen, group: "Keuangan" },
  { path: "/dashboard/toko-makanan/keuangan/laporan", label: "Laporan keuangan", icon: FileText, component: LaporanScreen, group: "Keuangan" },
  { path: "/dashboard/toko-makanan/keuangan/penarikan", label: "Penarikan saldo", icon: Landmark, component: PenarikanScreen, group: "Keuangan" },
  { path: "/dashboard/toko-makanan/keuangan/komisi", label: "Komisi & ongkir", icon: Receipt, component: KomisiScreen, group: "Keuangan" },
  // Menu utama: Menu & promo (komponen yang sama dengan "Produk & promo" toko;
  // untuk makanan, ProdukScreen mengelola katalog zeta-food-v2 = menu)
  { path: "/dashboard/toko-makanan/produk", label: "Menu & promo", icon: Package, component: ProdukScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/performa", label: "Performa menu", icon: TrendingUp, component: PerformaProdukScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/flash-sale", label: "Flash sale", icon: Zap, component: FlashSaleScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/voucher", label: "Voucher toko", icon: TicketPercent, component: VoucherScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/diskon", label: "Diskon & harga coret", icon: Percent, component: DiskonScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/bundling", label: "Paket bundling", icon: Boxes, component: BundlingScreen, group: "Menu & promo" },
  { path: "/dashboard/toko-makanan/produk/kategori", label: "Kategori & etalase", icon: LayoutGrid, component: KategoriScreen, group: "Menu & promo" },
  // Menu utama: Ulasan
  { path: "/dashboard/toko-makanan/ulasan", label: "Ulasan", icon: Star, component: UlasanScreen, group: "Ulasan" },
  { path: "/dashboard/toko-makanan/ulasan/analitik", label: "Analitik & reputasi", icon: BarChart3, component: AnalitikScreen, group: "Ulasan" },
  // Menu utama: Pengaturan Toko
  { path: "/dashboard/toko-makanan/pengaturan", label: "Pengaturan toko", icon: Settings, component: PengaturanScreen, group: "Pengaturan toko" },
  { path: "/dashboard/toko-makanan/pengaturan/notifikasi", label: "Notifikasi", icon: Bell, component: NotifikasiScreen, group: "Pengaturan toko" },
];
