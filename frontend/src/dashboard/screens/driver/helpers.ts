/**
 * Helper bersama layar Dashboard Driver — v2.6.18 (Fase 1–4).
 *
 * Satu-satunya sumber data: context bootstrap (GET /api/dashboard/bootstrap,
 * sudah difilter per driver di server — hanya order yang ditugaskan ke dia).
 * Semua tulis lewat dashboardPatch (kunci "dashboard": "driver") atau
 * POST /api/account; uang bersifat read-only (dashboard tidak pernah
 * menulis walletTx/payout — payout dikredit server saat completed).
 *
 * Rumus bagi hasil di sini MENIRU PERSIS ZetaStore::payoutSplit (server):
 * food -> fare('food', distanceKm); market -> ongkir dari
 * checkout.shippingType + subtotal; ride/car/send -> fare(type,
 * distanceKm, weightKg) + tip; merchant = max(0, fare - ongkir);
 * driver = fare - merchant. Dipakai untuk menampilkan tarif antar yang
 * MASIH DIPROSES; bila sudah dikredit, pakai payoutDriverAmount.
 */
import { useMemo } from "react";
import { useDashboard, koleksiArray, cariAkun } from "../../DashboardContext";
import { dashboardPatch, dashboardPost, getCsrf } from "../../api";
import { parseTanggal } from "../../format";
import type {
  DashboardBootstrap,
  DashboardUser,
  ZetaRecord,
} from "../../types";

export const DRIVER_BASE = "/dashboard/driver";

/* ------------------------------------------------------------------ */
/* Label                                                               */
/* ------------------------------------------------------------------ */

export const LABEL_TIPE: Record<string, string> = {
  food: "Makanan",
  market: "Belanja",
  ride: "Ojek motor",
  car: "Mobil",
  send: "Kirim paket",
};

export const LABEL_LAYANAN: Record<string, string> = {
  kurir: "Kurir",
  gosend: "GoSend",
  motor: "Motor",
  mobil: "Mobil",
};

export const LAYANAN_OPSI = ["kurir", "gosend", "motor", "mobil"] as const;

export const ISSUE_TYPES = [
  "alamat_salah",
  "penerima_tidak_ada",
  "barang_rusak",
  "kendaraan_mogok",
  "cuaca",
  "lainnya",
] as const;

export const LABEL_ISSUE: Record<string, string> = {
  alamat_salah: "Alamat salah / tidak ketemu",
  penerima_tidak_ada: "Penerima tidak ada",
  barang_rusak: "Barang rusak / tumpah",
  kendaraan_mogok: "Kendaraan mogok",
  cuaca: "Cuaca buruk",
  lainnya: "Lainnya",
};

export const LABEL_STATUS_ISSUE: Record<string, string> = {
  open: "Terbuka",
  in_progress: "Diproses",
  resolved: "Selesai",
};

export const HARI_NAMA = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

/* ------------------------------------------------------------------ */
/* Waktu WIB                                                           */
/* ------------------------------------------------------------------ */

/** Tanggal WIB "YYYY-MM-DD" untuk sebuah nilai tanggal. */
export function wibYmd(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Jam WIB "HH:MM" (0-23) untuk sebuah nilai tanggal. */
export function wibJam(value: unknown): number {
  const d = parseTanggal(value);
  if (!d) return -1;
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      hour12: false,
    }).format(d),
  );
}

export function hariIniWib(): string {
  return wibYmd(new Date());
}

export function bulanIniWib(): string {
  return hariIniWib().slice(0, 7);
}

/**
 * Tambah/kurangi hari dari tanggal WIB "YYYY-MM-DD".
 * Aritmetika murni di kalender UTC (bukan Date lokal + toISOString —
 * pola `T00:00:00+07:00` + toISOString mengembalikan satu hari lebih
 * awal karena 00:00 WIB = 17:00 UTC hari sebelumnya).
 */
export function tambahHariYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Hari dalam minggu (0 = Minggu) untuk tanggal WIB "YYYY-MM-DD". */
export function hariMingguWib(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return -1;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Awal minggu ini (Senin) dalam WIB "YYYY-MM-DD". */
export function seninMingguIniWib(): string {
  const hariIni = hariIniWib();
  const dow = (hariMingguWib(hariIni) + 6) % 7; // Senin = 0
  return tambahHariYmd(hariIni, -dow);
}

/** Daftar 7 hari terakhir (WIB), terurut naik: [{ymd, label}]. */
export function tujuhHariTerakhir(): Array<{ ymd: string; label: string }> {
  const hariIni = hariIniWib();
  const out: Array<{ ymd: string; label: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const ymd = tambahHariYmd(hariIni, -i);
    out.push({
      ymd,
      label: i === 0 ? "Hari ini" : HARI_NAMA[hariMingguWib(ymd)].slice(0, 3),
    });
  }
  return out;
}

/** Awal N minggu terakhir (Senin tiap minggu), terurut naik. */
export function mingguTerakhir(n: number): Array<{ awal: string; label: string }> {
  const senin = seninMingguIniWib();
  const out: Array<{ awal: string; label: string }> = [];
  for (let i = n - 1; i >= 0; i--) {
    const awal = tambahHariYmd(senin, -7 * i);
    out.push({
      awal,
      label: i === 0 ? "Minggu ini" : `Mgg ${awal.slice(5)}`,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Tarif & bagi hasil (meniru ZetaStore::payoutSplit persis)            */
/* ------------------------------------------------------------------ */

/** ZetaStore::fare — tarif dasar dari jarak (km) & berat (kg). */
export function tarifDasar(
  type: string,
  distanceKm: number,
  weightKg = 1,
): number {
  const d = distanceKm || 0;
  const w = weightKg || 1;
  switch (type) {
    case "ride":
      return 9000 + Math.round(Math.max(0, d - 2) * 2500);
    case "car":
      return 18000 + Math.round(Math.max(0, d - 2) * 5000);
    case "food":
      return 8000 + Math.round(Math.max(0, d - 3) * 2000);
    case "send":
      return (
        10000 +
        Math.round(Math.max(0, d - 3) * 2500) +
        Math.round(Math.max(0, w - 1) * 2000)
      );
    default:
      return 0;
  }
}

/** ZetaStore::marketShippingFee — ongkir market dari checkout + subtotal. */
export function ongkirPasar(o: ZetaRecord): number {
  const ship =
    (o.checkout?.shippingType ?? "reguler") === "instant" ? 20000 : 12000;
  const potongan = (Number(o.subtotal ?? 0) >= 30000 ? 12000 : 0);
  return Math.max(0, ship - potongan);
}

/**
 * Bagi hasil order: { ongkir, merchant, driver }.
 * ongkir = tarif antar kotor (fee); driver = fare - max(0, fare - fee).
 * FIX 11 (8 Des 2026): ongkir minimum driver — sama seperti payoutSplit
 * server. Bila ada driver yang ditugaskan dan bagiannya di bawah minFee,
 * kekurangannya diambil dari bagian merchant; fare kecil tidak pernah
 * membuat merchant negatif. minFee default Rp8.000 (sama dengan default
 * setting driverMinFee server); pemanggil yang punya settings
 * meneruskan nilai sebenarnya.
 */
export function bagiHasil(o: ZetaRecord, minFee = 8000): {
  ongkir: number;
  merchant: number;
  driver: number;
} {
  const fare = Number(o.fare ?? 0);
  const type = String(o.type ?? "");
  const d = Number(o.distanceKm ?? 0);
  const fee =
    type === "food"
      ? tarifDasar("food", d)
      : type === "market"
        ? ongkirPasar(o)
        : type === "ride"
          ? tarifDasar("ride", d) + Number(o.tip ?? 0)
          : type === "car"
            ? tarifDasar("car", d) + Number(o.tip ?? 0)
            : type === "send"
              ? tarifDasar("send", d, Number(o.packageDetails?.weightKg ?? 1)) +
                Number(o.tip ?? 0)
              : 0;
  let merchant = Math.max(0, fare - fee);
  let driver = fare - merchant;
  if (o.driverId && minFee > 0) {
    driver = Math.max(driver, Math.min(minFee, fare));
    merchant = Math.max(0, fare - driver);
  }
  return { ongkir: fee, merchant, driver };
}

/** Tarif antar yang diterima driver untuk order ini. */
export function tarifDriver(o: ZetaRecord, minFee = 8000): {
  jumlah: number;
  sudahDikredit: boolean;
} {
  if (o.payoutDriverCredited) {
    return { jumlah: Number(o.payoutDriverAmount ?? 0), sudahDikredit: true };
  }
  return { jumlah: bagiHasil(o, minFee).driver, sudahDikredit: false };
}

/* ------------------------------------------------------------------ */
/* Field order                                                         */
/* ------------------------------------------------------------------ */

/** Item pesanan (snapshot di foodDetails/marketDetails). */
export function orderItems(o: ZetaRecord): Array<{
  productId: string;
  name: string;
  price: number;
  quantity: number;
  flashSaleId?: string;
}> {
  const items =
    (o.foodDetails?.items as Array<Record<string, unknown>> | undefined) ??
    (o.marketDetails?.items as Array<Record<string, unknown>> | undefined) ??
    [];
  return items.map((it) => ({
    productId: String(it.productId ?? ""),
    name: String(it.name ?? "Produk"),
    price: Number(it.price ?? 0),
    quantity: Number(it.quantity ?? 0),
    flashSaleId: it.flashSaleId ? String(it.flashSaleId) : undefined,
  }));
}

/** Titik koordinat {lat, lng, name?, address?} atau null. */
export function titikKoordinat(
  v: unknown,
): { lat: number; lng: number; name?: string; address?: string } | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    name: typeof r.name === "string" ? r.name : undefined,
    address: typeof r.address === "string" ? r.address : undefined,
  };
}

/** Teks alamat jemput/antar: nama/alamat bila ada, kalau tidak koordinat. */
export function teksTitik(
  v: unknown,
  fallback: string,
): string {
  const t = titikKoordinat(v);
  if (!t) return fallback;
  if (t.address) return t.address;
  if (t.name) return t.name;
  return `${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}`;
}

/** Waktu (Date) saat order pertama kali masuk status tertentu, dari statusHistory. */
export function statusHistoryAt(o: ZetaRecord, status: string): Date | null {
  const h =
    (o.statusHistory as Array<{ status: string; at: string }> | undefined) ??
    [];
  const entri = h.find((e) => e.status === status);
  return entri ? parseTanggal(entri.at) : null;
}

/** Durasi menit dari status A ke status B (null bila salah satu belum tercatat). */
export function durasiMenit(
  o: ZetaRecord,
  dari: string,
  ke: string,
): number | null {
  const a = statusHistoryAt(o, dari);
  const b = statusHistoryAt(o, ke);
  if (!a || !b) return null;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

/** Menit sejak order dibuat. */
export function umurMenit(o: ZetaRecord): number | null {
  const d = parseTanggal(o.createdAt);
  if (!d) return null;
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
}

export const STATUS_AKTIF = ["driver_assigned", "driver_arrived", "in_transit"];

export function isAktif(o: ZetaRecord): boolean {
  return STATUS_AKTIF.includes(String(o.status ?? ""));
}

export function isSelesai(o: ZetaRecord): boolean {
  return String(o.status ?? "") === "completed";
}

export function isBatal(o: ZetaRecord): boolean {
  return String(o.status ?? "") === "cancelled";
}

/** Label + status berikutnya untuk tombol status antar driver (Fase 1). */
export function aksiDriverBerikutnya(
  o: ZetaRecord,
): { status: string; label: string } | null {
  const s = String(o.status ?? "");
  if (s === "driver_assigned")
    return { status: "driver_arrived", label: "Saya tiba di merchant" };
  if (s === "driver_arrived")
    return { status: "in_transit", label: "Mulai antar pesanan" };
  if (s === "in_transit")
    return { status: "completed", label: "Pesanan selesai diantar" };
  return null;
}

/** Ulasan pembeli untuk driver ini di sebuah order (bila ada). */
export function ulasanOrder(
  o: ZetaRecord,
): { rating: number; comment: string; driverId?: string; reply?: { text?: string; by?: string; at?: string } } | null {
  const r = o.review as
    | { rating?: number; comment?: string; driverId?: string; reply?: { text?: string; by?: string; at?: string } }
    | undefined;
  if (!r || typeof r.rating !== "number") return null;
  return {
    rating: r.rating,
    comment: String(r.comment ?? ""),
    driverId: r.driverId ? String(r.driverId) : undefined,
    reply: r.reply,
  };
}

export function idBaru(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

/* ------------------------------------------------------------------ */
/* Data driver dari context                                            */
/* ------------------------------------------------------------------ */

export interface DriverData {
  user: DashboardUser;
  accounts: DashboardUser[];
  data: Record<string, ZetaRecord[] | Record<string, ZetaRecord>>;
  lastUpdated: Date;
  refreshing: boolean;
  refresh: () => Promise<void>;
  setSnapshot: (b: DashboardBootstrap) => void;
  newOrderIds: string[];
  clearNew: () => void;
  navigate: (path: string) => void;
  /** Semua order yang ditugaskan ke driver ini (terbaru dulu). */
  orders: ZetaRecord[];
  aktif: ZetaRecord[];
  selesai: ZetaRecord[];
  batal: ZetaRecord[];
  walletTx: ZetaRecord[];
  notifications: ZetaRecord[];
  conversations: ZetaRecord[];
  issues: ZetaRecord[];
  docs: ZetaRecord[];
  withdrawals: ZetaRecord[];
  settings: Record<string, unknown>;
  /** Entri roster driver ini (zeta-drivers-v2) — sumber isOnline/isVerified. */
  roster: ZetaRecord | undefined;
  /** Peta ketersediaan mentah (zeta-driver-availability-v2). */
  availabilityMap: Record<string, boolean>;
  /** Status online efektif: roster.isOnline && availability !== false. */
  isOnline: boolean;
  /** Nilai availability untuk driver ini (undefined = belum pernah diatur). */
  availabilityValue: boolean | undefined;
  /** Lokasi driver ini (zeta-delivery-locations-v1, key = id sendiri). */
  myLocation: ZetaRecord | undefined;
  /** Nilai mentah lokasi sendiri (tanpa id) — dipakai sebagai `before` saat patch MAP. */
  myLocationRaw: ZetaRecord | null;
  /** Semua lokasi (hanya milik sendiri yang sampai ke driver — lihat scoping). */
  locations: ZetaRecord[];
  namaAkun: (id: string | undefined | null) => string | undefined;
  namaToko: (o: ZetaRecord) => string;
  namaPembeli: (o: ZetaRecord) => string;
  cariPercakapan: (otherId: string) => ZetaRecord | undefined;
}

export function useDriver(): DriverData {
  const ctx = useDashboard();
  const { user, accounts, data } = ctx;
  return useMemo(() => {
    const orders = [...koleksiArray(data, "zeta-orders-v2")].sort((a, b) => {
      const ta = Date.parse(String(a.createdAt ?? "")) || 0;
      const tb = Date.parse(String(b.createdAt ?? "")) || 0;
      return tb - ta;
    });
    const walletTx = [...koleksiArray(data, "zeta-wallet-tx-v2")].sort(
      (a, b) =>
        (Date.parse(String(b.createdAt ?? "")) || 0) -
        (Date.parse(String(a.createdAt ?? "")) || 0),
    );
    const notifications = [...koleksiArray(data, "zeta-notifications-v2")].sort(
      (a, b) =>
        (Date.parse(String(b.createdAt ?? "")) || 0) -
        (Date.parse(String(a.createdAt ?? "")) || 0),
    );
    const conversations = koleksiArray(data, "zeta-conversations-v2");
    const issues = [...koleksiArray(data, "zeta-delivery-issues-v1")].sort(
      (a, b) =>
        (Date.parse(String(b.createdAt ?? "")) || 0) -
        (Date.parse(String(a.createdAt ?? "")) || 0),
    );
    const docs = [...koleksiArray(data, "zeta-driver-docs-v1")].sort(
      (a, b) =>
        (Date.parse(String(b.uploadedAt ?? "")) || 0) -
        (Date.parse(String(a.uploadedAt ?? "")) || 0),
    );
    const withdrawals = [...koleksiArray(data, "zeta-withdrawals-v1")].sort(
      (a, b) =>
        (Date.parse(String(b.createdAt ?? "")) || 0) -
        (Date.parse(String(a.createdAt ?? "")) || 0),
    );
    const settingsRows = koleksiArray(data, "zeta-settings-v1");
    const settings: Record<string, unknown> = {};
    settingsRows.forEach((r) => {
      settings[String(r.id)] = r.value;
    });
    const roster = koleksiArray(data, "zeta-drivers-v2").find(
      (r) => String(r.id) === user.id,
    );
    const availabilityMap = (data["zeta-driver-availability-v2"] ?? {}) as unknown as Record<
      string,
      boolean
    >;
    const availabilityValue = availabilityMap[user.id];
    const isOnline =
      roster?.isOnline === true && availabilityValue !== false;
    const locationsMap = (data["zeta-delivery-locations-v1"] ?? {}) as Record<
      string,
      ZetaRecord
    >;
    // Nilai MAP tidak membawa field id — kunci map adalah id driver.
    const locations = Object.entries(locationsMap).map(([id, v]) => ({
      ...(v as Record<string, unknown>),
      id,
    }));
    const myLocationRaw = locationsMap[user.id];
    const myLocation = myLocationRaw
      ? { ...(myLocationRaw as Record<string, unknown>), id: user.id }
      : undefined;
    const namaAkun = (id: string | undefined | null) =>
      cariAkun(accounts, id)?.name;
    const namaToko = (o: ZetaRecord) => {
      const storeId = (o.storeIds as string[] | undefined)?.[0];
      const akun = storeId ? cariAkun(accounts, storeId) : undefined;
      return (
        akun?.storeName ??
        akun?.name ??
        String(o.foodDetails?.restaurantName ?? o.marketDetails?.sellerName ?? "Toko")
      );
    };
    const namaPembeli = (o: ZetaRecord) =>
      cariAkun(accounts, String(o.customerId ?? ""))?.name ??
      String(o.customerName ?? "Pembeli");
    const cariPercakapan = (otherId: string) =>
      conversations.find(
        (c) =>
          Array.isArray(c.members) &&
          c.members.length === 2 &&
          c.members.includes(user.id) &&
          c.members.includes(otherId),
      );
    return {
      user,
      accounts,
      data,
      lastUpdated: ctx.lastUpdated,
      refreshing: ctx.refreshing,
      refresh: ctx.refresh,
      setSnapshot: ctx.setSnapshot,
      newOrderIds: ctx.newOrderIds,
      clearNew: ctx.clearNew,
      navigate: ctx.navigate,
      orders,
      aktif: orders.filter(isAktif),
      selesai: orders.filter(isSelesai),
      batal: orders.filter(isBatal),
      walletTx,
      notifications,
      conversations,
      issues,
      docs,
      withdrawals,
      settings,
      roster,
      availabilityMap,
      isOnline,
      availabilityValue,
      myLocation,
      myLocationRaw: (myLocationRaw as ZetaRecord | undefined) ?? null,
      locations,
      namaAkun,
      namaToko,
      namaPembeli,
      cariPercakapan,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.bootstrap, ctx.lastUpdated, ctx.newOrderIds]);
}

export function settingNumber(
  settings: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const v = settings[key];
  return typeof v === "number" ? v : fallback;
}

export function settingBoolean(
  settings: Record<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  const v = settings[key];
  return typeof v === "boolean" ? v : fallback;
}

/* ------------------------------------------------------------------ */
/* Tulis (patch / account / upload)                                     */
/* ------------------------------------------------------------------ */

export type ToastApi = {
  success: (m: string) => void;
  error: (m: string) => void;
  info: (m: string) => void;
};

/** Hasil patch: true bila berhasil & snapshot context diperbarui. */
export async function simpanPatch(
  d: DriverData,
  changes: Array<{ key: string; id: string; before: unknown; after: unknown }>,
  pesanSukses?: string,
  toast?: ToastApi,
): Promise<boolean> {
  try {
    const res = await dashboardPatch("driver", changes);
    // Snapshot terfilter kembali dari server (API-CONTRACT §4).
    d.setSnapshot(res);
    if (pesanSukses) toast?.success(pesanSukses);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Gagal menyimpan.";
    if (/sudah berubah/i.test(msg)) {
      await d.refresh();
      toast?.error(
        "Data sudah berubah. Muat ulang selesai — silakan ulangi tindakan Anda.",
      );
    } else {
      toast?.error(msg);
    }
    return false;
  }
}

/** Patch satu record (before = data saat ini dari bootstrap). */
export async function patchSatu(
  d: DriverData,
  key: string,
  before: ZetaRecord,
  after: ZetaRecord,
  pesanSukses?: string,
  toast?: ToastApi,
): Promise<boolean> {
  return simpanPatch(
    d,
    [{ key, id: String(before.id), before, after }],
    pesanSukses,
    toast,
  );
}

/** Buat record baru (before null). */
export async function buatRecord(
  d: DriverData,
  key: string,
  record: ZetaRecord,
  pesanSukses?: string,
  toast?: ToastApi,
): Promise<boolean> {
  return simpanPatch(
    d,
    [{ key, id: String(record.id), before: null, after: record }],
    pesanSukses,
    toast,
  );
}

/** Ubah profil driver sendiri via POST /api/account, lalu muat ulang bootstrap. */
export async function ubahProfil(
  d: DriverData,
  updates: Record<string, unknown>,
  pesanSukses?: string,
  toast?: ToastApi,
): Promise<boolean> {
  try {
    await dashboardPost("account", { id: d.user.id, updates });
    await d.refresh();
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
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      return {
        ok: false,
        error:
          typeof data.error === "string" ? data.error : "Upload gagal.",
      };
    }
    return { ok: true, url: String(data.url ?? "") };
  } catch {
    return { ok: false, error: "Server tidak dapat dihubungi." };
  }
}

/* ------------------------------------------------------------------ */
/* Penyimpanan perangkat (bukan server) — dilabeli jujur di UI          */
/*                                                                      */
/* Tiga hal di bawah ini TIDAK punya field server di v2.6.18, jadi     */
/* disimpan di localStorage perangkat ini dan dilabeli begitu di UI:   */
/* - target harian (penghasilan & order) — field server hanya bulanan  */
/* - preferensi notifikasi order masuk                                 */
/* - mode istirahat (sampai kapan)                                     */
/* ------------------------------------------------------------------ */

function kunciPerangkat(userId: string, nama: string): string {
  return `zeta-driver-${nama}-${userId}`;
}

export function bacaTargetHarian(
  userId: string,
  jenis: "penghasilan" | "order",
): number | null {
  try {
    const v = window.localStorage.getItem(
      kunciPerangkat(userId, `target-harian-${jenis}`),
    );
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function simpanTargetHarian(
  userId: string,
  jenis: "penghasilan" | "order",
  nilai: number | null,
): void {
  try {
    const k = kunciPerangkat(userId, `target-harian-${jenis}`);
    if (nilai === null) window.localStorage.removeItem(k);
    else window.localStorage.setItem(k, String(nilai));
  } catch {
    /* abaikan */
  }
}

export interface NotifPref {
  bunyi: boolean;
  getar: boolean;
  modeSenyap: boolean;
}

export function bacaNotifPref(userId: string): NotifPref {
  try {
    const raw = window.localStorage.getItem(
      kunciPerangkat(userId, "notif-pref"),
    );
    if (!raw) return { bunyi: true, getar: true, modeSenyap: false };
    const j = JSON.parse(raw) as Partial<NotifPref>;
    return {
      bunyi: j.bunyi !== false,
      getar: j.getar !== false,
      modeSenyap: j.modeSenyap === true,
    };
  } catch {
    return { bunyi: true, getar: true, modeSenyap: false };
  }
}

export function simpanNotifPref(userId: string, pref: NotifPref): void {
  try {
    window.localStorage.setItem(
      kunciPerangkat(userId, "notif-pref"),
      JSON.stringify(pref),
    );
  } catch {
    /* abaikan */
  }
}

export function bacaIstirahatSampai(userId: string): string | null {
  try {
    return window.localStorage.getItem(
      kunciPerangkat(userId, "istirahat-sampai"),
    );
  } catch {
    return null;
  }
}

export function simpanIstirahatSampai(userId: string, iso: string | null): void {
  try {
    const k = kunciPerangkat(userId, "istirahat-sampai");
    if (iso === null) window.localStorage.removeItem(k);
    else window.localStorage.setItem(k, iso);
  } catch {
    /* abaikan */
  }
}
