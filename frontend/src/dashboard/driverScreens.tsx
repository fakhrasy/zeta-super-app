/**
 * Registry layar Dashboard Driver — /dashboard/driver/*.
 *
 * Fase 1–4 (54 fitur) + live layer (polling 30 detik di DashboardApp,
 * LiveOrderFeed + DriverMap di Ringkasan & Pesanan).
 *
 * Aturan registry (dibaca DashboardApp):
 * - `path` diawali "/dashboard/driver/".
 * - `label` sentence case, tanpa huruf kapital berjejer.
 * - `icon` dari lucide-react.
 * - `component` menerima data lewat useDashboard() — jangan fetch
 *   sendiri; semua data sudah ada di context (bootstrap terfilter
 *   per driver di server: hanya order yang ditugaskan ke dia).
 * - Urutan array = urutan menu di Sidebar dan BottomNav (maks 5
 *   tampil di BottomNav — driver mobile-first, 5 tombol jempol).
 * - JANGAN tampilkan angka dummy di layar mana pun; data kosong
 *   tampilkan EmptyState.
 * - Tombol status antar dan saklar online/offline minimal 56px.
 *
 * Catatan: saklar online/offline (DriverOnlineSwitch) dirender sebagai
 * elemen pertama di tiap layar — DashboardLayout.topSlot hanya bisa
 * diisi dari Shell DashboardApp (di luar batas file tugas ini).
 */
import {
  Banknote,
  Bell,
  LayoutDashboard,
  Package,
  TrendingUp,
  User,
  Wallet,
} from "lucide-react";
import type { DashboardRoute } from "./types";
import { RingkasanScreen } from "./screens/driver/RingkasanScreen";
import { PesananScreen } from "./screens/driver/PesananScreen";
import { PenghasilanScreen } from "./screens/driver/PenghasilanScreen";
import { PerformaScreen } from "./screens/driver/PerformaScreen";
import { ProfilScreen } from "./screens/driver/ProfilScreen";
import { NotifikasiScreen } from "./screens/driver/NotifikasiScreen";
import { PenarikanScreen } from "./screens/driver/PenarikanScreen";

export const driverBasePath = "/dashboard/driver";

export const driverRoutes: DashboardRoute[] = [
  {
    path: "/dashboard/driver/ringkasan",
    label: "Ringkasan",
    icon: LayoutDashboard,
    component: RingkasanScreen,
  },
  {
    path: "/dashboard/driver/pesanan",
    label: "Pesanan",
    icon: Package,
    component: PesananScreen,
  },
  {
    path: "/dashboard/driver/penghasilan",
    label: "Penghasilan",
    icon: Wallet,
    component: PenghasilanScreen,
  },
  {
    path: "/dashboard/driver/performa",
    label: "Performa",
    icon: TrendingUp,
    component: PerformaScreen,
  },
  {
    path: "/dashboard/driver/profil",
    label: "Profil & kendaraan",
    shortLabel: "Profil",
    icon: User,
    component: ProfilScreen,
  },
  {
    path: "/dashboard/driver/notifikasi",
    label: "Notifikasi",
    icon: Bell,
    component: NotifikasiScreen,
    group: "Lainnya",
  },
  {
    path: "/dashboard/driver/penghasilan/penarikan",
    label: "Penarikan saldo",
    icon: Banknote,
    component: PenarikanScreen,
    group: "Penghasilan",
  },
];
