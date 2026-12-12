/**
 * Helper bersama layar Dashboard Admin — v2.6.18.
 *
 * Semua angka dihitung dari data bootstrap yang sudah difilter server
 * (API-CONTRACT §3). Tidak ada angka dummy di sini: fungsi mengembalikan
 * data asli apa adanya; layar yang menampilkan memakai EmptyState bila
 * kosong. Tanggal memakai WIB (Asia/Jakarta).
 */
import { dashboardPatch, dashboardPost, getCsrf } from "../../api";
import { parseTanggal } from "../../format";
import { koleksiArray, type DashboardContextValue } from "../../DashboardContext";
import type { DashboardUser, ZetaRecord } from "../../types";

/** Re-export formatter tanggal/rupiah supaya layar cukup import dari "./helpers". */
export {
  parseTanggal,
  formatRupiah,
  formatAngka,
  formatTanggal,
  formatTanggalJam,
  formatJam,
  formatDiperbarui,
  namaHari,
} from "../../format";

/**
 * Satu baris record untuk DataTable: record ZETA selalu punya `id`
 * string (records(collection, id, payload)). Mengetikkan `id` di sini
 * membuat inferensi generik DataTable<T extends {id: string}> bekerja
 * — ZetaRecord polos (Record<string, any>) tidak membawa `id` yang
 * bisa dipakai TS untuk inferensi.
 */
export type Baris = ZetaRecord & { id: string };

/* ------------------------------------------------------------------ */
/* Tanggal WIB                                                         */
/* ------------------------------------------------------------------ */

const BULAN_SINGKAT = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
] as const;

function bagianWib(d: Date): { y: number; m: number; d: number; jam: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    y: Number(get("year")),
    m: Number(get("month")),
    d: Number(get("day")),
    jam: `${get("hour")}:${get("minute")}`,
  };
}

/** "2026-11-15" (WIB). */
export function kunciHari(d: Date): string {
  const w = bagianWib(d);
  return `${w.y}-${String(w.m).padStart(2, "0")}-${String(w.d).padStart(2, "0")}`;
}

/** "2026-11" (WIB). */
export function kunciBulan(d: Date): string {
  const w = bagianWib(d);
  return `${w.y}-${String(w.m).padStart(2, "0")}`;
}

export function hariIniKunci(): string {
  return kunciHari(new Date());
}

export function bulanIniKunci(): string {
  return kunciBulan(new Date());
}

/** "Nov 2026" dari kunci bulan "2026-11". */
export function labelBulan(kunci: string): string {
  const [y, m] = kunci.split("-").map(Number);
  if (!y || !m) return kunci;
  return `${BULAN_SINGKAT[m - 1]} ${y}`;
}

/** Daftar kunci bulan N bulan terakhir (termasuk bulan ini), menaik. */
export function bulanTerakhir(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(kunciBulan(d));
  }
  return out;
}

export function isHariIni(value: unknown): boolean {
  const d = parseTanggal(value);
  return d !== null && kunciHari(d) === hariIniKunci();
}

export function isBulanIni(value: unknown): boolean {
  const d = parseTanggal(value);
  return d !== null && kunciBulan(d) === bulanIniKunci();
}

/** Selisih menit antara dua nilai tanggal (null bila tak terurai). */
export function selisihMenit(a: unknown, b: unknown): number | null {
  const da = parseTanggal(a);
  const db = parseTanggal(b);
  if (!da || !db) return null;
  return Math.round((db.getTime() - da.getTime()) / 60000);
}

/* ------------------------------------------------------------------ */
/* Akses koleksi (bootstrap terfilter)                                 */
/* ------------------------------------------------------------------ */

export function daftar(data: DashboardContextValue["data"], key: string): Baris[] {
  return koleksiArray(data, key) as Baris[];
}

/** MAPS sebagai object key -> record (mis. lokasi, ketersediaan, keranjang). */
export function peta(
  data: DashboardContextValue["data"],
  key: string,
): Record<string, ZetaRecord> {
  const v = data[key];
  if (!v || Array.isArray(v)) return {};
  return v as Record<string, ZetaRecord>;
}

/** Peta pengaturan platform dari zeta-settings-v1: {kunci: nilai}. */
export function pengaturan(data: DashboardContextValue["data"]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const r of daftar(data, "zeta-settings-v1")) {
    if (typeof r.id === "string") out[r.id] = r.value;
  }
  return out;
}

export function orders(data: DashboardContextValue["data"]): Baris[] {
  return daftar(data, "zeta-orders-v2");
}

export function walletTx(data: DashboardContextValue["data"]): Baris[] {
  return daftar(data, "zeta-wallet-tx-v2");
}

export function semuaAkun(accounts: DashboardUser[]): DashboardUser[] {
  return accounts;
}

export function namaAkun(accounts: DashboardUser[], id: string | undefined | null): string {
  if (!id) return "—";
  return accounts.find((a) => a.id === id)?.name ?? id;
}

/** Nama toko dari storeId (cari akun merchant pemilik storeId itu). */
export function namaToko(accounts: DashboardUser[], storeId: string | undefined | null): string {
  if (!storeId) return "—";
  const m = accounts.find((a) => a.storeId === storeId);
  return m?.storeName ?? storeId;
}

/** Nama toko pertama dari sebuah order. */
export function namaTokoOrder(accounts: DashboardUser[], o: ZetaRecord): string {
  const sid = (o.storeIds as string[] | undefined)?.[0];
  return namaToko(accounts, sid);
}

/* ------------------------------------------------------------------ */
/* Pesanan & uang                                                       */
/* ------------------------------------------------------------------ */

export const LABEL_LAYANAN: Record<string, string> = {
  food: "Makanan",
  market: "Belanja",
  ride: "Ojek",
  car: "Mobil",
  send: "Kirim paket",
};

export const LABEL_STATUS: Record<string, string> = {
  pending: "Menunggu bayar",
  kitchen_preparing: "Disiapkan",
  food_ready: "Siap diambil",
  seller_confirmed: "Dikonfirmasi",
  packed: "Dikemas",
  driver_assigned: "Driver ditugaskan",
  driver_arrived: "Driver tiba",
  in_transit: "Diantar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function labelLayanan(type: string | undefined): string {
  return LABEL_LAYANAN[type ?? ""] ?? (type || "Pesanan");
}

/** Sudah dibayar (paid/cod) — dipakai GMV & pemasukan. */
export function sudahDibayar(o: ZetaRecord): boolean {
  return o.paymentState === "paid" || o.paymentState === "cod";
}

/** Pesanan yang masuk GMV: sudah dibayar dan tidak dibatalkan. */
export function pesananGmv(semua: ZetaRecord[]): ZetaRecord[] {
  return semua.filter((o) => sudahDibayar(o) && o.status !== "cancelled");
}

export function jumlahFare(semua: ZetaRecord[]): number {
  return semua.reduce((s, o) => s + (Number(o.fare) || 0), 0);
}

export function jumlahSubtotal(semua: ZetaRecord[]): number {
  return semua.reduce((s, o) => s + (Number(o.subtotal) || 0), 0);
}

/** Item pesanan (food/market) dengan nama, harga, jumlah. */
export function itemPesanan(o: ZetaRecord): Array<{
  productId: string;
  name: string;
  price: number;
  quantity: number;
}> {
  const items =
    (o.foodDetails?.items as ZetaRecord[] | undefined) ??
    (o.marketDetails?.items as ZetaRecord[] | undefined) ??
    [];
  return items.map((it) => ({
    productId: String(it.productId ?? ""),
    name: String(it.name ?? "Item"),
    price: Number(it.price) || 0,
    quantity: Number(it.quantity) || 0,
  }));
}

/** Jam kedaluwarsa bayar: createdAt + 30 menit (null bila tak terurai). */
export function jamKedaluarsa(o: ZetaRecord): Date | null {
  const d = parseTanggal(o.createdAt);
  if (!d) return null;
  return new Date(d.getTime() + 30 * 60 * 1000);
}

/** Waktu (Date) saat order terakhir kali berada di status tertentu. */
export function statusSejak(o: ZetaRecord, status: string): Date | null {
  const h = (o.statusHistory as Array<{ status: string; at: string }> | undefined) ?? [];
  const entri = [...h].reverse().find((e) => e.status === status);
  return entri ? parseTanggal(entri.at) : null;
}

/** Durasi menit dari status A ke status B menurut statusHistory. */
export function durasiStatus(
  o: ZetaRecord,
  dari: string,
  ke: string,
): number | null {
  const a = statusSejak(o, dari);
  const b = statusSejak(o, ke);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

/** Tabel transisi sah (ZetaStore::TRANSITIONS) — untuk aksi cepat admin. */
export const TRANSITIONS: Record<string, Record<string, string[]>> = {
  market: {
    pending: ["seller_confirmed", "driver_assigned", "cancelled"],
    seller_confirmed: ["packed", "cancelled"],
    packed: ["driver_assigned", "cancelled"],
    driver_assigned: ["driver_arrived", "cancelled"],
    driver_arrived: ["in_transit", "cancelled"],
    in_transit: ["completed", "cancelled"],
  },
  food: {
    pending: ["kitchen_preparing", "driver_assigned", "cancelled"],
    kitchen_preparing: ["food_ready", "cancelled"],
    food_ready: ["driver_assigned", "cancelled"],
    driver_assigned: ["driver_arrived", "cancelled"],
    driver_arrived: ["in_transit", "cancelled"],
    in_transit: ["completed", "cancelled"],
  },
  ride: {
    pending: ["driver_assigned", "cancelled"],
    driver_assigned: ["driver_arrived", "cancelled"],
    driver_arrived: ["in_transit", "cancelled"],
    in_transit: ["completed", "cancelled"],
  },
  car: {
    pending: ["driver_assigned", "cancelled"],
    driver_assigned: ["driver_arrived", "cancelled"],
    driver_arrived: ["in_transit", "cancelled"],
    in_transit: ["completed", "cancelled"],
  },
  send: {
    pending: ["driver_assigned", "cancelled"],
    driver_assigned: ["driver_arrived", "cancelled"],
    driver_arrived: ["in_transit", "cancelled"],
    in_transit: ["completed", "cancelled"],
  },
};

export function statusBerikutnya(o: ZetaRecord): string[] {
  const t = TRANSITIONS[o.type as string] ?? {};
  return (t[o.status as string] ?? []).filter((s) => s !== "cancelled");
}

/* ------------------------------------------------------------------ */
/* Patch admin (tulis) — lewat api.ts, kunci dashboard "admin"         */
/* ------------------------------------------------------------------ */

export interface PatchCtx {
  setSnapshot: DashboardContextValue["setSnapshot"];
  refresh: DashboardContextValue["refresh"];
}

export interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

/**
 * Kirim patch dashboard admin; bila sukses, snapshot context diperbarui
 * dari respons server + toast sukses. 409 (data berubah) → muat ulang
 * lalu minta pengguna mengulang aksinya; jangan menimpa diam-diam.
 */
export async function patchAdmin(
  changes: Array<{ key: string; id: string; before: unknown; after: unknown }>,
  ctx: PatchCtx,
  toast: ToastApi,
  pesanSukses: string,
): Promise<boolean> {
  try {
    const res = await dashboardPatch("admin", changes);
    ctx.setSnapshot(res);
    toast.success(pesanSukses);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Gagal menyimpan.";
    toast.error(msg);
    if (msg.includes("Data sudah berubah")) {
      await ctx.refresh();
      toast.info("Data sudah dimuat ulang — silakan ulangi tindakan Anda.");
    }
    return false;
  }
}

/** Id acak untuk record baru yang dibuat dari dashboard (voucher). */
export function idBaru(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Format ukuran file (byte → KB/MB). */
export function formatUkuran(byte: number): string {
  if (byte >= 1024 * 1024) return `${(byte / (1024 * 1024)).toFixed(2)} MB`;
  if (byte >= 1024) return `${(byte / 1024).toFixed(1)} KB`;
  return `${byte} B`;
}

/* ------------------------------------------------------------------ */
/* Profil admin sendiri (v2.6.20 — paritas toko/driver)                 */
/* ------------------------------------------------------------------ */

/** Ubah profil admin sendiri via POST /api/account, lalu muat ulang bootstrap. */
export async function ubahProfilAdmin(
  userId: string,
  refresh: () => Promise<void>,
  updates: Record<string, unknown>,
  pesanSukses?: string,
  toast?: ToastApi,
): Promise<boolean> {
  try {
    await dashboardPost("account", { id: userId, updates });
    await refresh();
    if (pesanSukses) toast?.success(pesanSukses);
    return true;
  } catch (e) {
    toast?.error(e instanceof Error ? e.message : "Gagal menyimpan profil.");
    return false;
  }
}

/** Upload foto (maks 5 MB, JPG/PNG/PDF) — API-CONTRACT B.7. */
export async function uploadFoto(
  file: File,
  kind: "product" | "delivery-proof" | "driver-doc" | "avatar",
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, error: "Ukuran file maksimal 5 MB." };
  }
  const form = new FormData();
  form.append("file", file);
  form.append("kind", kind);
  try {
    const res = await fetch("/api/upload", {
      method: "POST",
      credentials: "same-origin",
      headers: { "X-Zeta-CSRF": getCsrf() },
      body: form,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        error: typeof data.error === "string" ? data.error : "Upload gagal.",
      };
    }
    return { ok: true, url: String(data.url ?? "") };
  } catch {
    return { ok: false, error: "Server tidak dapat dihubungi." };
  }
}
