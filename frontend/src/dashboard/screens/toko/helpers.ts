/**
 * Helper bersama layar Dashboard Toko — v2.6.18.
 *
 * Satu-satunya sumber data: context bootstrap (GET /api/dashboard/bootstrap,
 * sudah difilter per toko di server). Semua tulis lewat dashboardPatch
 * (kunci "dashboard": slug yang sedang dibuka — "toko" atau
 * "toko-makanan") atau POST /api/account; uang bersifat
 * read-only (dashboard tidak pernah menulis walletTx/payout).
 */
import { useMemo } from "react";
import { useDashboard, koleksiArray, cariAkun } from "../../DashboardContext";
import { dashboardPatch, dashboardPost, getCsrf } from "../../api";
import { parseTanggal } from "../../format";
import type { DashboardSlug, DashboardUser, ZetaRecord } from "../../types";

/** Basis URL dashboard toko yang sedang dibuka — dari slug context
 * ("/dashboard/toko" atau "/dashboard/toko-makanan"). Layar toko
 * dipakai ulang oleh dashboard toko-makanan, jadi jangan hardcode. */
export function baseToko(slug: DashboardSlug): string {
  return `/dashboard/${slug}`;
}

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

export function tambahHariYmd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  // Aritmetika murni di kalender UTC — pola `T00:00:00+07:00` +
  // toISOString mengembalikan satu hari lebih awal (00:00 WIB = 17:00
  // UTC hari sebelumnya). Sama seperti driver/helpers.tambahHariYmd.
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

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

export function orderNamaToko(o: ZetaRecord): string {
  return String(
    o.foodDetails?.restaurantName ?? o.marketDetails?.sellerName ?? "",
  );
}

export const LABEL_TIPE: Record<string, string> = {
  food: "Makanan",
  market: "Belanja",
  ride: "Ojek",
  car: "Mobil",
  send: "Kirim paket",
};

/** Label aksi merchant berikutnya per status (API-CONTRACT §5.1). */
export function aksiMerchantBerikutnya(
  o: ZetaRecord,
): { status: string; label: string } | null {
  const s = String(o.status ?? "");
  const t = String(o.type ?? "");
  if (t === "food") {
    if (s === "pending") return { status: "kitchen_preparing", label: "Mulai masak" };
    if (s === "kitchen_preparing") return { status: "food_ready", label: "Tandai siap diambil" };
  } else if (t === "market") {
    if (s === "pending") return { status: "seller_confirmed", label: "Konfirmasi pesanan" };
    if (s === "seller_confirmed") return { status: "packed", label: "Tandai sudah dikemas" };
  }
  return null;
}

/** Waktu (Date) saat order pertama kali masuk status tertentu, dari statusHistory. */
export function statusHistoryAt(o: ZetaRecord, status: string): Date | null {
  const h = (o.statusHistory as Array<{ status: string; at: string }> | undefined) ?? [];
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

/** Menit sejak order dibuat (untuk deteksi macet/SLA). */
export function umurMenit(o: ZetaRecord): number | null {
  const d = parseTanggal(o.createdAt);
  if (!d) return null;
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
}

/** Jam kedaluwarsa pembayaran: dibuat + 30 menit (API-CONTRACT §1g). */
export function kedaluwarsaBayar(o: ZetaRecord): Date | null {
  const d = parseTanggal(o.createdAt);
  if (!d) return null;
  return new Date(d.getTime() + 30 * 60000);
}

export function idBaru(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export interface TokoData {
  user: DashboardUser;
  accounts: DashboardUser[];
  data: Record<string, ZetaRecord[] | Record<string, ZetaRecord>>;
  lastUpdated: Date;
  refreshing: boolean;
  refresh: () => Promise<void>;
  setSnapshot: (b: import("../../types").DashboardBootstrap) => void;
  newOrderIds: string[];
  clearNew: () => void;
  navigate: (path: string) => void;
  /** Slug dashboard yang sedang dibuka ("toko" | "toko-makanan"). */
  slug: DashboardSlug;
  /** Basis URL dashboard yang sedang dibuka ("/dashboard/toko" dst). */
  base: string;
  storeId: string;
  storeType: "food" | "retail";
  storeName: string;
  orders: ZetaRecord[];
  produk: ZetaRecord[];
  walletTx: ZetaRecord[];
  vouchers: ZetaRecord[];
  conversations: ZetaRecord[];
  notifications: ZetaRecord[];
  returns: ZetaRecord[];
  bundles: ZetaRecord[];
  flashSales: ZetaRecord[];
  withdrawals: ZetaRecord[];
  issues: ZetaRecord[];
  settings: Record<string, unknown>;
  namaAkun: (id: string | undefined | null) => string | undefined;
  cariProduk: (id: string) => ZetaRecord | undefined;
}

/** Akses data toko dari context, sudah diurutkan & digabung seperlunya. */
export function useToko(): TokoData {
  const ctx = useDashboard();
  const { user, accounts, data } = ctx;
  return useMemo(() => {
    const orders = [...koleksiArray(data, "zeta-orders-v2")].sort((a, b) => {
      const ta = Date.parse(String(a.createdAt ?? "")) || 0;
      const tb = Date.parse(String(b.createdAt ?? "")) || 0;
      return tb - ta;
    });
    const food: ZetaRecord[] = koleksiArray(data, "zeta-food-v2").map((p) => ({
      ...p,
      _kind: "food" as const,
    }));
    const market: ZetaRecord[] = koleksiArray(data, "zeta-products-v2").map((p) => ({
      ...p,
      _kind: "market" as const,
    }));
    const produk = [...food, ...market].sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? "")),
    );
    const settingsRows = koleksiArray(data, "zeta-settings-v1");
    const settings: Record<string, unknown> = {};
    settingsRows.forEach((r) => {
      settings[String(r.id)] = r.value;
    });
    const namaAkun = (id: string | undefined | null) =>
      cariAkun(accounts, id)?.name;
    const cariProduk = (id: string) => produk.find((p) => p.id === id);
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
      slug: ctx.slug,
      base: baseToko(ctx.slug),
      storeId: String(user.storeId ?? ""),
      storeType: (user.storeType ?? "food") as "food" | "retail",
      storeName: String(user.storeName ?? user.name ?? ""),
      orders,
      produk,
      walletTx: koleksiArray(data, "zeta-wallet-tx-v2"),
      vouchers: koleksiArray(data, "zeta-vouchers-v2"),
      conversations: koleksiArray(data, "zeta-conversations-v2"),
      notifications: [...koleksiArray(data, "zeta-notifications-v2")].sort(
        (a, b) => (Date.parse(String(b.createdAt ?? "")) || 0) - (Date.parse(String(a.createdAt ?? "")) || 0),
      ),
      returns: koleksiArray(data, "zeta-returns-v2"),
      bundles: koleksiArray(data, "zeta-bundles-v1"),
      flashSales: koleksiArray(data, "zeta-flash-sale-v1"),
      withdrawals: [...koleksiArray(data, "zeta-withdrawals-v1")].sort(
        (a, b) => (Date.parse(String(b.createdAt ?? "")) || 0) - (Date.parse(String(a.createdAt ?? "")) || 0),
      ),
      issues: koleksiArray(data, "zeta-delivery-issues-v1"),
      settings,
      namaAkun,
      cariProduk,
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

/** Hasil patch: true bila berhasil & snapshot context diperbarui. */
export async function simpanPatch(
  toko: TokoData,
  changes: Array<{ key: string; id: string; before: unknown; after: unknown }>,
  pesanSukses?: string,
  toast?: { success: (m: string) => void; error: (m: string) => void },
): Promise<boolean> {
  try {
    // Kunci "dashboard" mengikuti slug yang sedang dibuka — server
    // memetakan 'toko' dan 'toko-makanan' sama-sama ke peran merchant
    // (Zeta::patch), dan membalas snapshot terfilter peran itu.
    const res = await dashboardPatch(toko.slug, changes);
    // Snapshot terfilter kembali dari server (API-CONTRACT §4).
    toko.setSnapshot(res);
    if (pesanSukses) toast?.success(pesanSukses);
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Gagal menyimpan.";
    if (/sudah berubah/i.test(msg)) {
      await toko.refresh();
      toast?.error("Data sudah berubah. Muat ulang selesai — silakan ulangi tindakan Anda.");
    } else {
      toast?.error(msg);
    }
    return false;
  }
}

/** Patch satu record (before = data saat ini dari bootstrap). */
export async function patchSatu(
  toko: TokoData,
  key: string,
  before: ZetaRecord,
  after: ZetaRecord,
  pesanSukses?: string,
  toast?: { success: (m: string) => void; error: (m: string) => void },
): Promise<boolean> {
  return simpanPatch(
    toko,
    [{ key, id: String(before.id), before, after }],
    pesanSukses,
    toast,
  );
}

/** Buat record baru (before null). */
export async function buatRecord(
  toko: TokoData,
  key: string,
  record: ZetaRecord,
  pesanSukses?: string,
  toast?: { success: (m: string) => void; error: (m: string) => void },
): Promise<boolean> {
  return simpanPatch(
    toko,
    [{ key, id: String(record.id), before: null, after: record }],
    pesanSukses,
    toast,
  );
}

/** Ubah profil toko sendiri via POST /api/account, lalu muat ulang bootstrap. */
export async function ubahProfilToko(
  toko: TokoData,
  updates: Record<string, unknown>,
  pesanSukses?: string,
  toast?: { success: (m: string) => void; error: (m: string) => void },
): Promise<boolean> {
  try {
    await dashboardPost("account", { id: toko.user.id, updates });
    await toko.refresh();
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

/** Cetak slip packing sederhana di jendela baru (bukan resi kurir). */
export function cetakSlipPacking(
  o: ZetaRecord,
  namaToko: string,
  namaPembeli?: string,
): void {
  const items = orderItems(o);
  const baris = items
    .map(
      (it) =>
        `<tr><td style="padding:4px 0">${it.quantity}x ${escapeHtml(it.name)}</td><td style="text-align:right">Rp${Math.round(
          it.price * it.quantity,
        ).toLocaleString("id-ID")}</td></tr>`,
    )
    .join("");
  const w = window.open("", "_blank", "width=420,height=640");
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Slip packing ${escapeHtml(
    String(o.code ?? o.id ?? ""),
  )}</title><style>body{font-family:system-ui,sans-serif;color:#1A1A1A;padding:16px}h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:8px}td{border-top:1px solid #ddd;font-size:13px}.kecil{font-size:12px;color:#555}</style></head><body>
<h1>${escapeHtml(namaToko)}</h1>
<p class="kecil">Slip packing — bukan resi kurir. Nomor resi kurir belum tersedia di ZETA.</p>
<p><strong>Kode pesanan:</strong> ${escapeHtml(String(o.code ?? o.id ?? ""))}<br>
<strong>Pembeli:</strong> ${escapeHtml(namaPembeli ?? String(o.customerName ?? "-"))}${o.customerPhone ? ` (${escapeHtml(String(o.customerPhone))})` : ""}<br>
<strong>Alamat antar:</strong> ${escapeHtml(String(o.destinationLocation ?? "-"))}<br>
<strong>Alamat jemput:</strong> ${escapeHtml(String(o.pickupLocation ?? "-"))}</p>
<table>${baris}</table>
<p><strong>Subtotal:</strong> Rp${Number(o.subtotal ?? 0).toLocaleString("id-ID")}<br>
<strong>Total bayar:</strong> Rp${Number(o.fare ?? o.subtotal ?? 0).toLocaleString("id-ID")}<br>
<strong>Status bayar:</strong> ${escapeHtml(String(o.paymentState ?? "-"))}</p>
<p class="kecil">Dicetak dari Dashboard Toko ZETA.</p>
<script>window.print()</script></body></html>`);
  w.document.close();
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
