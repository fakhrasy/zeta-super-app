/**
 * Registry layar Dashboard Admin — /dashboard/admin/*.
 *
 * 62 rute (Fase 1: 28 layar, Fase 3: 25 layar, Fase 4: 8 layar baru
 * di luar yang sudah di Fase 1/3, v2.6.20: +1 Tiket bantuan — total 71 fitur admin).
 *
 * Aturan registry (dibaca DashboardApp):
 * - Rute ringkasan memakai path persis "/dashboard/admin" (tanpa
 *   rute yang cocok, base path menampilkan EmptyState "belum dibangun").
 * - `label` sentence case, tanpa huruf kapital berjejer.
 * - `icon` dari lucide-react.
 * - `component` menerima data lewat useDashboard() — jangan fetch
 *   sendiri; semua data sudah ada di context (bootstrap terfilter).
 * - Urutan array = urutan menu di Sidebar dan BottomNav (5 pertama
 *   tampil di BottomNav; sisanya lewat Sidebar desktop / drawer HP).
 * - JANGAN tampilkan angka dummy di layar mana pun; data kosong
 *   tampilkan EmptyState.
 */
import type { DashboardRoute } from "./types";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Ban,
  Banknote,
  Bell,
  BookOpen,
  Bot,
  Car,
  CarFront,
  CircleDollarSign,
  Clock,
  Coins,
  Copy,
  DatabaseBackup,
  Download,
  FileText,
  Flag,
  Gauge,
  Heart,
  Hourglass,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogIn,
  MapPin,
  Megaphone,
  Package,
  PackageX,
  Percent,
  PlusCircle,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Scale,
  ScrollText,
  Search,
  SearchCheck,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  ShoppingBag,
  ShoppingCart,
  Star,
  StarHalf,
  Store,
  Target,
  Ticket,
  TicketPercent,
  TicketX,
  Timer,
  TrendingUp,
  Trophy,
  Truck,
  Undo2,
  UserCheck,
  UserRound,
  Users,
  Wallet,
  XCircle,
  Zap,
} from "lucide-react";

import { RingkasanAdmin } from "./screens/admin/Ringkasan";
import { PesananAdmin } from "./screens/admin/Pesanan";
import { PesananBermasalahAdmin } from "./screens/admin/PesananBermasalah";
import { ReturAdmin } from "./screens/admin/Retur";
import { DispatchAdmin } from "./screens/admin/Dispatch";
import { PetaDriverAdmin } from "./screens/admin/PetaDriver";
import { JamSibukAdmin } from "./screens/admin/JamSibuk";
import { PembatalanAdmin } from "./screens/admin/Pembatalan";
import { SlaAdmin } from "./screens/admin/Sla";
import { KeuanganAdmin } from "./screens/admin/Keuangan";
import { BukuBesarAdmin } from "./screens/admin/BukuBesar";
import { TopupAdmin } from "./screens/admin/Topup";
import { PayoutMerchantAdmin } from "./screens/admin/PayoutMerchant";
import { PayoutDriverAdmin } from "./screens/admin/PayoutDriver";
import { RefundAdmin } from "./screens/admin/Refund";
import { RekonsiliasiAdmin } from "./screens/admin/Rekonsiliasi";
import { SaldoBeredarAdmin } from "./screens/admin/SaldoBeredar";
import { VoucherPoinAdmin } from "./screens/admin/VoucherPoin";
import { BelumLunasAdmin } from "./screens/admin/BelumLunas";
import { AnomaliUangAdmin } from "./screens/admin/AnomaliUang";
import { KomisiAdmin } from "./screens/admin/Komisi";
import { PenarikanAdmin } from "./screens/admin/Penarikan";
import { KatalogAdmin } from "./screens/admin/Katalog";
import { VoucherAdmin } from "./screens/admin/Voucher";
import { FlashSaleAdmin } from "./screens/admin/FlashSale";
import { UlasanAdmin } from "./screens/admin/Ulasan";
import { TerlarisAdmin } from "./screens/admin/Terlaris";
import { LayananLakuAdmin } from "./screens/admin/LayananLaku";
import { EfektivitasPromoAdmin } from "./screens/admin/EfektivitasPromo";
import { KeranjangAdmin } from "./screens/admin/Keranjang";
import { WishlistAdmin } from "./screens/admin/Wishlist";
import { PenggunaAdmin } from "./screens/admin/Pengguna";
import { PersetujuanAdmin } from "./screens/admin/Persetujuan";
import { PerformaMerchantAdmin } from "./screens/admin/PerformaMerchant";
import { PerformaDriverAdmin } from "./screens/admin/PerformaDriver";
import { PeringatanPenggunaAdmin } from "./screens/admin/PeringatanPengguna";
import { PeranAdmin } from "./screens/admin/Peran";
import { PencarianGlobalAdmin } from "./screens/admin/PencarianGlobal";
import { EksporAdmin } from "./screens/admin/Ekspor";
import { LeaderboardAdmin } from "./screens/admin/Leaderboard";
import { SuspendAdmin } from "./screens/admin/Suspend";
import { RetensiAdmin } from "./screens/admin/Retensi";
import { PertumbuhanMerchantAdmin } from "./screens/admin/PertumbuhanMerchant";
import { RatingAdmin } from "./screens/admin/Rating";
import { AuditAdmin } from "./screens/admin/Audit";
import { KeamananAdmin } from "./screens/admin/Keamanan";
import { LoginGagalAdmin } from "./screens/admin/LoginGagal";
import { FarmingAdmin } from "./screens/admin/Farming";
import { TopupJanggalAdmin } from "./screens/admin/TopupJanggal";
import { VoucherAnehAdmin } from "./screens/admin/VoucherAneh";
import { RefundBerulangAdmin } from "./screens/admin/RefundBerulang";
import { PayoutGandaAdmin } from "./screens/admin/PayoutGanda";
import { ReturBermasalahAdmin } from "./screens/admin/ReturBermasalah";
import { KesehatanAdmin } from "./screens/admin/Kesehatan";
import { BackupAdmin } from "./screens/admin/Backup";
import { PengaturanAdmin } from "./screens/admin/Pengaturan";
import { ProfilSayaAdmin } from "./screens/admin/ProfilSaya";
import { LogPenolakanAdmin } from "./screens/admin/LogPenolakan";
import { TargetGmvAdmin } from "./screens/admin/TargetGmv";
import { PencarianTerpopulerAdmin } from "./screens/admin/PencarianTerpopuler";
import { BroadcastAdmin } from "./screens/admin/Broadcast";
import { LaporanAdmin } from "./screens/admin/Laporan";
import { NotifikasiAdmin } from "./screens/admin/NotifikasiScreen";
import { TiketAdmin } from "./screens/admin/Tiket";

export const adminBasePath = "/dashboard/admin";

export const adminRoutes: DashboardRoute[] = [
  // Menu utama (5 pertama tampil di BottomNav).
  { path: "/dashboard/admin", label: "Ringkasan", icon: LayoutDashboard, component: RingkasanAdmin, group: "Ringkasan" },
  { path: "/dashboard/admin/pesanan", label: "Pesanan", icon: ShoppingBag, component: PesananAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/keuangan", label: "Keuangan", icon: Wallet, component: KeuanganAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/katalog", label: "Katalog", icon: Package, component: KatalogAdmin, group: "Katalog" },
  { path: "/dashboard/admin/pengguna", label: "Pengguna", icon: Users, component: PenggunaAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/audit", label: "Log aktivitas", icon: ScrollText, component: AuditAdmin, group: "Sistem" },

  // Pesanan.
  { path: "/dashboard/admin/pesanan-bermasalah", label: "Pesanan bermasalah", icon: AlertTriangle, component: PesananBermasalahAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/retur", label: "Retur & komplain", icon: RotateCcw, component: ReturAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/tiket", label: "Tiket bantuan", icon: Ticket, component: TiketAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/dispatch", label: "Dispatch & penugasan driver", icon: Truck, component: DispatchAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/peta-driver", label: "Peta live driver", icon: MapPin, component: PetaDriverAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/jam-sibuk", label: "Jam sibuk & antrian dapur", icon: Clock, component: JamSibukAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/pembatalan", label: "Pembatalan & refund", icon: XCircle, component: PembatalanAdmin, group: "Pesanan" },
  { path: "/dashboard/admin/sla", label: "Pesanan terlambat (SLA)", icon: Timer, component: SlaAdmin, group: "Pesanan" },

  // Keuangan.
  { path: "/dashboard/admin/buku-besar", label: "Buku besar ZetaPay", icon: BookOpen, component: BukuBesarAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/topup", label: "Monitor top-up", icon: PlusCircle, component: TopupAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/payout-merchant", label: "Payout merchant", icon: Store, component: PayoutMerchantAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/payout-driver", label: "Payout driver", icon: Car, component: PayoutDriverAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/refund", label: "Refund & reversal", icon: Undo2, component: RefundAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/rekonsiliasi", label: "Rekonsiliasi saldo", icon: Scale, component: RekonsiliasiAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/saldo-beredar", label: "Saldo beredar", icon: Coins, component: SaldoBeredarAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/voucher-poin", label: "Voucher, poin & koin", icon: Ticket, component: VoucherPoinAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/belum-lunas", label: "Belum lunas & gagal bayar", icon: Hourglass, component: BelumLunasAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/anomali-uang", label: "Anomali uang", icon: ShieldAlert, component: AnomaliUangAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/komisi", label: "Komisi platform", icon: Percent, component: KomisiAdmin, group: "Keuangan" },
  { path: "/dashboard/admin/penarikan", label: "Penarikan dana", icon: Banknote, component: PenarikanAdmin, group: "Keuangan" },

  // Katalog.
  { path: "/dashboard/admin/voucher", label: "Manajemen voucher", icon: TicketPercent, component: VoucherAdmin, group: "Katalog" },
  { path: "/dashboard/admin/flash-sale", label: "Flash sale", icon: Zap, component: FlashSaleAdmin, group: "Katalog" },
  { path: "/dashboard/admin/ulasan", label: "Ulasan & rating", icon: Star, component: UlasanAdmin, group: "Katalog" },
  { path: "/dashboard/admin/terlaris", label: "Produk & makanan terlaris", icon: TrendingUp, component: TerlarisAdmin, group: "Katalog" },
  { path: "/dashboard/admin/layanan-laku", label: "Layanan paling laku", icon: Gauge, component: LayananLakuAdmin, group: "Katalog" },
  { path: "/dashboard/admin/efektivitas-promo", label: "Efektivitas promo", icon: Megaphone, component: EfektivitasPromoAdmin, group: "Katalog" },
  { path: "/dashboard/admin/keranjang", label: "Keranjang terbengkalai", icon: ShoppingCart, component: KeranjangAdmin, group: "Katalog" },
  { path: "/dashboard/admin/wishlist", label: "Wishlist & sinyal permintaan", icon: Heart, component: WishlistAdmin, group: "Katalog" },

  // Pengguna.
  { path: "/dashboard/admin/persetujuan", label: "Antrean persetujuan", icon: UserCheck, component: PersetujuanAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/performa-merchant", label: "Performa merchant", icon: CircleDollarSign, component: PerformaMerchantAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/performa-driver", label: "Performa driver", icon: CarFront, component: PerformaDriverAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/peringatan-pengguna", label: "Peringatan pengguna", icon: Flag, component: PeringatanPenggunaAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/peran", label: "Peran & hak akses", icon: KeyRound, component: PeranAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/pencarian-global", label: "Pencarian global", icon: Search, component: PencarianGlobalAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/ekspor", label: "Ekspor data", icon: Download, component: EksporAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/leaderboard", label: "Leaderboard", icon: Trophy, component: LeaderboardAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/suspend", label: "Suspend / ban pengguna", icon: Ban, component: SuspendAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/retensi", label: "Pengguna baru & retensi", icon: Repeat, component: RetensiAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/pertumbuhan-merchant", label: "Pertumbuhan merchant", icon: Layers, component: PertumbuhanMerchantAdmin, group: "Pengguna" },
  { path: "/dashboard/admin/rating", label: "Rating & kepuasan", icon: StarHalf, component: RatingAdmin, group: "Pengguna" },

  // Sistem.
  { path: "/dashboard/admin/keamanan", label: "Pusat peringatan keamanan", icon: ShieldCheck, component: KeamananAdmin, group: "Sistem" },
  { path: "/dashboard/admin/login-gagal", label: "Monitor login gagal", icon: LogIn, component: LoginGagalAdmin, group: "Sistem" },
  { path: "/dashboard/admin/farming", label: "Deteksi farming bonus", icon: Bot, component: FarmingAdmin, group: "Sistem" },
  { path: "/dashboard/admin/topup-janggal", label: "Top-up janggal", icon: AlertOctagon, component: TopupJanggalAdmin, group: "Sistem" },
  { path: "/dashboard/admin/voucher-aneh", label: "Penyalahgunaan voucher", icon: TicketX, component: VoucherAnehAdmin, group: "Sistem" },
  { path: "/dashboard/admin/refund-berulang", label: "Refund & cancel berulang", icon: RefreshCw, component: RefundBerulangAdmin, group: "Sistem" },
  { path: "/dashboard/admin/payout-ganda", label: "Payout ganda", icon: Copy, component: PayoutGandaAdmin, group: "Sistem" },
  { path: "/dashboard/admin/retur-bermasalah", label: "Retur bermasalah", icon: PackageX, component: ReturBermasalahAdmin, group: "Sistem" },
  { path: "/dashboard/admin/kesehatan", label: "Kesehatan sistem", icon: Activity, component: KesehatanAdmin, group: "Sistem" },
  { path: "/dashboard/admin/backup", label: "Backup & ekspor data", icon: DatabaseBackup, component: BackupAdmin, group: "Sistem" },
  { path: "/dashboard/admin/pengaturan", label: "Pengaturan platform", icon: Settings, component: PengaturanAdmin, group: "Sistem" },
  { path: "/dashboard/admin/profil-saya", label: "Profil saya", icon: UserRound, component: ProfilSayaAdmin, group: "Sistem" },
  { path: "/dashboard/admin/log-penolakan", label: "Log penolakan", icon: ShieldX, component: LogPenolakanAdmin, group: "Sistem" },
  { path: "/dashboard/admin/target-gmv", label: "Target GMV", icon: Target, component: TargetGmvAdmin, group: "Sistem" },
  { path: "/dashboard/admin/pencarian-terpopuler", label: "Pencarian terpopuler", icon: SearchCheck, component: PencarianTerpopulerAdmin, group: "Sistem" },
  { path: "/dashboard/admin/broadcast", label: "Broadcast & pengumuman", icon: Radio, component: BroadcastAdmin, group: "Sistem" },
  { path: "/dashboard/admin/notifikasi", label: "Notifikasi", icon: Bell, component: NotifikasiAdmin, group: "Sistem" },
  { path: "/dashboard/admin/laporan", label: "Laporan berkala", icon: FileText, component: LaporanAdmin, group: "Sistem" },
];
