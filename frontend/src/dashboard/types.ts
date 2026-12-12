/**
 * Tipe bersama Dashboard ZETA v2.6.18.
 *
 * Sumber kebenaran bentuk data: ~/workspace/zeta-dashboards-v2.6.18/API-CONTRACT.md.
 * Data koleksi ZETA adalah JSON schemaless (records(collection, id, payload)),
 * jadi record direpresentasikan sebagai ZetaRecord; layar mengakses field
 * yang sudah dikonfirmasi di API-CONTRACT §1 (storeIds, driverId, type,
 * status, paymentState, escrowState, fare, subtotal, dsb.).
 */
import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

/** Peran yang boleh membuka dashboard (role di profil users). */
export type DashboardRole = "admin" | "merchant" | "driver";

/** Slug rute dashboard — sama dengan yang dipakai POST /api/patch ("dashboard"). */
export type DashboardSlug = "admin" | "toko" | "toko-makanan" | "driver";

export const DASHBOARD_SLUGS: DashboardSlug[] = [
  "admin",
  "toko",
  "toko-makanan",
  "driver",
];

/** Peta slug rute -> role profil yang diizinkan. */
export const SLUG_TO_ROLE: Record<DashboardSlug, DashboardRole> = {
  admin: "admin",
  toko: "merchant",
  "toko-makanan": "merchant",
  driver: "driver",
};

/** Peta role profil -> slug rute dashboard-nya. */
export const ROLE_TO_SLUG: Record<DashboardRole, DashboardSlug> = {
  admin: "admin",
  merchant: "toko",
  driver: "driver",
};

/** Satu baris record dari koleksi ZETA (payload JSON apa adanya). */
export type ZetaRecord = Record<string, any>;

/**
 * Agregat ANONIM driver — GET /api/dashboard/aggregates (v2.6.18 fix).
 * Sengaja TANPA userId/saldo/detail order: hanya nama tampil + angka
 * agregat, supaya driver bisa membandingkan diri tanpa melihat data
 * pribadi driver lain.
 */
export interface DriverLeaderboardRow {
  rank: number;
  /** Nama tampil driver (bukan id). */
  nama: string;
  orderSelesai: number;
  totalPenghasilan: number;
}

export interface DriverAggregates {
  leaderboard: DriverLeaderboardRow[];
  rataRata: {
    rating: number | null;
    tingkatPenyelesaian: number | null;
    kecepatanAntarMenit: number | null;
  };
  /** Posisi & angka driver yang sedang login (null bila admin). */
  saya: {
    rank: number | null;
    orderSelesai: number;
    totalPenghasilan: number;
  } | null;
  jumlahDriver: number;
}

/** Profil pengguna seperti yang dikembalikan bootstrap (tersanitasi server). */
export interface DashboardUser {
  id: string;
  name: string;
  role: DashboardRole | "buyer";
  email?: string;
  phone?: string;
  storeId?: string;
  storeType?: "food" | "retail";
  storeName?: string;
  zetaPayBalance?: number;
  zetaPoints?: number;
  avatarInitials?: string;
  avatarUrl?: string;
  membershipTier?: string;
  isVerified?: boolean;
  storeOpen?: boolean;
  vehicleType?: "motor" | "car";
  vehiclePlate?: string;
  vehicleModel?: string;
  accountStatus?: "aktif" | "ditangguhkan" | "diblokir";
  bankName?: string;
  bankAccountHolder?: string;
  bankAccountLast4?: string;
  salesTargetMonthly?: number | null;
  targetOrdersMonthly?: number | null;
  targetEarningsMonthly?: number | null;
  [key: string]: any;
}

/**
 * Respons GET /api/dashboard/bootstrap (API-CONTRACT §3).
 * Tidak ada kunci `success` pada respons sukses; error berbentuk
 * {success: false, error: "..."} dengan HTTP 401/403.
 */
export interface DashboardBootstrap {
  user: DashboardUser;
  accounts: DashboardUser[];
  /** 25 koleksi terfilter per peran; MAPS berupa object, sisanya array. */
  data: Record<string, ZetaRecord[] | Record<string, ZetaRecord>>;
  csrf: string;
  demo?: boolean;
  dashboardRole: DashboardRole;
}

/** Status order (API-CONTRACT §1g). */
export type OrderStatus =
  | "pending"
  | "kitchen_preparing"
  | "food_ready"
  | "seller_confirmed"
  | "packed"
  | "driver_assigned"
  | "driver_arrived"
  | "in_transit"
  | "completed"
  | "cancelled";

/** Jenis layanan order (field `type`). */
export type OrderType = "food" | "market" | "ride" | "car" | "send";

/** Satu entri rute layar di registry per peran. */
export interface DashboardRoute {
  /** Path lengkap, mis. "/dashboard/admin/pesanan". */
  path: string;
  /** Label menu (sentence case, tanpa huruf kapital berjejer). */
  label: string;
  /**
   * FIX2 BUG-2: label pendek khusus BottomNav (5 tombol di lebar HP).
   * Bila kosong, BottomNav memakai `label`. Wajib diisi bila label
   * panjang (mis. "Profil & kendaraan" -> "Profil") supaya tidak
   * memaksa lebar minimum > viewport 390px pada zoom 150%.
   */
  shortLabel?: string;
  /** Ikon lucide untuk menu. */
  icon: LucideIcon;
  /** Komponen layar; menerima props dari DashboardApp lewat context. */
  component: ComponentType;
  /** Kelompok menu di sidebar (mis. "Keuangan"). Kosong = tanpa kelompok. */
  group?: string;
}

/** Posisi driver aktif untuk DriverMap (dari zeta-delivery-locations-v1). */
export interface DriverPosition {
  driverId: string;
  driverName: string;
  lat: number;
  lng: number;
  vehicleType?: "motor" | "car";
  /** Titik jemput order yang sedang diantar (bila ada). */
  pickup?: { lat: number; lng: number; name?: string; address?: string };
  /** Titik tujuan order yang sedang diantar (bila ada). */
  dropoff?: { lat: number; lng: number; name?: string; address?: string };
  orderId?: string;
  updatedAt?: string;
}
