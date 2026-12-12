import {cached,save} from './server';
import { useEffect, useState } from "react";
import type { EscrowState, MarketProduct, ReturnCase, UnifiedOrder, UserProfile } from "../types";
export function useSaved<T>(key:string,initial:T){
 const [value,set]=useState<T>(()=>cached(key,initial));
 useEffect(()=>{const sync=()=>set(cached(key,initial));window.addEventListener('zeta-server-data',sync);return()=>window.removeEventListener('zeta-server-data',sync);},[key]);
 const update:React.Dispatch<React.SetStateAction<T>>=(next)=>{const current=cached(key,initial);const result=typeof next==='function'?(next as (v:T)=>T)(current):next;save(key,result);};
 return [value,update] as const;
}
export interface Voucher {
  id: string;
  code: string;
  storeId?: string;
  amount: number;
  minimum: number;
  expires: string;
  savedBy: string[];
  usedBy: string[];
  /** Dinonaktifkan darurat oleh admin — tidak memberi diskon apa pun. */
  disabled?: boolean;
}
export interface Conversation {
  id: string;
  members: string[];
  messages: {
    id: string;
    sender: string;
    text: string;
    image?: string;
    at: string;
  }[];
}
export const ownsOrder = (u: UserProfile, o: UnifiedOrder) =>
  u.role === "admin" ||
  o.customerId === u.id ||
  (u.role === "merchant" && !!o.storeIds?.includes(u.storeId || u.id)) ||
  (u.role === "driver" &&
    (o.driverId === u.id ||
      (!o.driverId &&
        !["completed", "cancelled"].includes(o.status) &&
        o.paymentState !== "pending")));
/**
 * FIX 6 (8 Des 2026): retur yang terlihat oleh pengguna di /akun.
 * Pembeli melihat retur yang IA ajukan (buyerId === id sendiri);
 * merchant melihat retur tokonya (sellerId === storeId); admin semua.
 * Sebelumnya filter hanya `admin || sellerId === storeId` — selalu
 * false untuk pembeli, jadi retur yang ia ajukan tidak pernah tampil.
 */
export function returTerlihat(returns: ReturnCase[], user: UserProfile, admin: boolean): ReturnCase[] {
  return returns.filter((r) => admin || r.buyerId === user.id || r.sellerId === user.storeId);
}

/**
 * FIX 6 (8 Des 2026): bangun pesanan ulang dari pesanan lama — diekstrak
 * dari handleReorder di useOrderActions agar bisa diuji. Id & kode baru,
 * status pending, ulasan & keputusan lama dibuang, promo lama tidak ikut
 * disalin (divalidasi ulang saat checkout baru).
 */
export function buatPesananUlang(order: UnifiedOrder, user: UserProfile | null): UnifiedOrder {
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} WIB`;
  const typePrefix = order.type ? order.type.toUpperCase() : "REORDER";
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return {
    ...order,
    id: `ord-${Date.now()}`,
    code: `${typePrefix}-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${randomSuffix}`,
    status: "pending",
    createdAt: `${timeStr} (Reorder)`,
    customerId: user?.id || order.customerId,
    customerName: user?.name || order.customerName,
    customerPhone: user?.phone || order.customerPhone,
    review: undefined,
    decisions: undefined,
    checkout: order.checkout ? { ...order.checkout, promoCode: undefined } : undefined,
  };
}

/**
 * FIX 7 (8 Des 2026): produk wishlist pembeli — id favorit dipetakan ke
 * produk katalog, duplikat dibuang, id yang produknya sudah tidak ada
 * dilewati. Isolasi per pembeli dijamin pemanggil (favorites milik user
 * yang login saja; lihat wishlistMilik).
 */
export function produkWishlist(products: MarketProduct[], favorites: string[]): MarketProduct[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const out: MarketProduct[] = [];
  const seen = new Set<string>();
  for (const id of favorites) {
    if (seen.has(id)) continue;
    seen.add(id);
    const p = byId.get(id);
    if (p) out.push(p);
  }
  return out;
}

/** Daftar wishlist milik satu pengguna dari peta userId -> id produk. */
export function wishlistMilik(wishlists: Record<string, string[]>, userId: string): string[] {
  return wishlists[userId] || [];
}

/**
 * FIX 10 (8 Des 2026): ambil order TERBARU dari data live berdasarkan id.
 * Panel detail harus memakai ini (bukan objek order yang ditangkap saat
 * drawer dibuka) supaya status yang sudah maju langsung tampil tanpa
 * reload — sama seperti admin OrderDetailDrawer (useMemo [data, orderId]).
 */
export function cariOrderTerbaru<T extends { id?: string }>(items: T[], orderId: string | null | undefined): T | null {
  if (!orderId) return null;
  return items.find((x) => x.id === orderId) ?? null;
}


/** Status escrow demo; order lama tanpa field ini diturunkan dari paymentState/status. */
export function escrowStateOf(o: UnifiedOrder): EscrowState {
  if (o.escrowState) return o.escrowState;
  if (o.paymentState === "paid" && o.status === "completed") return "released";
  if (o.paymentState === "paid") return "held";
  if (o.paymentState === "cod" && o.status === "completed") return "released";
  return "none";
}
export function escrowLabel(o: UnifiedOrder): string | null {
  switch (escrowStateOf(o)) {
    case "held": return "Dana ditahan";
    case "released": return "Dana diteruskan ke penjual";
    case "refunded": return "Dana dikembalikan ke pembeli";
    default: return null;
  }
}
export function voucherDiscount(
  v: Voucher,
  userId: string,
  storeIds: string[],
  total: number,
  now = Date.now(),
) {
  return v.savedBy.includes(userId) &&
    !v.usedBy.includes(userId) &&
    !v.disabled &&
    Date.parse(v.expires + "T23:59:59") >= now &&
    total >= v.minimum &&
    (!v.storeId || (storeIds.length === 1 && storeIds[0] === v.storeId))
    ? Math.min(total, v.amount)
    : 0;
}

/**
 * Cari voucher toko berdasarkan kode yang diketik pembeli di kolom
 * "Masukkan Kode Promo" (19 Nov 2026). Aturan kelayakan sama seperti
 * voucherDiscount — belum dipakai, belum kedaluwarsa, total memenuhi
 * minimum, toko cocok — KECUALI savedBy: mengetik kode yang valid
 * OTOMATIS menyimpan voucher itu untuk pembeli (sama seperti tombol
 * "Simpan voucher" di VouchersPanel), jadi voucher yang belum tersimpan
 * tetap bisa ditemukan di sini. Kode dicocokkan case-insensitive.
 * Mengembalikan voucher pertama yang cocok, atau null bila tidak ada.
 */
export function findStoreVoucherByCode(
  vouchers: Voucher[],
  code: string,
  userId: string,
  storeIds: string[],
  total: number,
  now = Date.now(),
): Voucher | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  return (
    vouchers.find(
      (v) =>
        v.code.trim().toUpperCase() === normalized &&
        !v.disabled &&
        !v.usedBy.includes(userId) &&
        Date.parse(v.expires + "T23:59:59") >= now &&
        total >= v.minimum &&
        (!v.storeId || (storeIds.length === 1 && storeIds[0] === v.storeId)),
    ) ?? null
  );
}
export function decideOrder(
  o: UnifiedOrder,
  u: UserProfile,
  accept: boolean,
): UnifiedOrder {
  if (!ownsOrder(u, o) || ["completed", "cancelled"].includes(o.status))
    throw new Error("Pesanan tidak dapat diubah oleh akun ini.");
  if (accept && o.paymentState === "pending")
    throw new Error("Selesaikan pembayaran dahulu.");
  // Rejecting a driver offer leaves it available to other drivers.
  const driverOffer = u.role === "driver" && !o.driverId;
  return {
    ...o,
    ...(accept && u.role === "merchant" && o.type === "food"
      ? { status: "kitchen_preparing" as const }
      : {}),
    ...(accept && (u.role === "merchant" || u.role === "admin") && o.type === "market"
      ? { status: "seller_confirmed" as const }
      : {}),
    ...(accept && u.role === "driver"
      ? {
          driverId: u.id,
          driverName: u.name,
          driverVehicle: u.vehicleInfo,
          status: "driver_assigned" as const,
        }
      : {}),
    ...(!accept && !driverOffer ? { status: "cancelled" as const } : {}),
    decisions: { ...o.decisions, [u.id]: accept ? "accepted" : "rejected" },
    events: [
      ...(o.events || []),
      {
        at: new Date().toISOString(),
        actor: u.name,
        action: accept ? "Menerima pesanan" : "Menolak pesanan",
      },
    ],
  };
}
export async function imageData(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  )
    throw new Error("Pilih foto JPG, PNG, atau WebP maksimal 8 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.72);
}

/** Idempotent simulated settlement. Never charges a cancelled or already-paid order.
 * HIGH-3: hanya helper lokal / dipakai test — pembayaran nyata TIDAK lagi
 * lewat sini, melainkan POST /api/pay (ZetaStore::payOrder); patch tidak
 * boleh mengubah paymentState/escrowState. */
export function settleOrder(
  order: UnifiedOrder,
  actor: UserProfile,
  method: UnifiedOrder["paymentMethod"],
  voucher?: Voucher,
): UnifiedOrder {
  if (actor.role !== "admin" && order.customerId !== actor.id)
    throw Error(
      "Pembayaran hanya dapat diselesaikan pemilik pesanan atau Admin.",
    );
  if (order.status === "cancelled") throw Error("Pesanan sudah dibatalkan.");
  if (order.paymentState !== "pending") return order;
  const discount = voucher
    ? voucherDiscount(
        voucher,
        order.customerId || actor.id,
        order.storeIds || [],
        order.fare,
      )
    : 0;
  return {
    ...order,
    paymentMethod: method,
    paymentState: method === "cod" ? "cod" : "paid",
    fare: order.fare - discount,
    discount,
    voucherId: discount ? voucher?.id : undefined,
    events: [
      ...(order.events || []),
      {
        at: new Date().toISOString(),
        actor: actor.name,
        action:
          method === "cod"
            ? "COD dikonfirmasi"
            : "Pembayaran Berhasil (" + method + ")",
      },
    ],
  };
}
