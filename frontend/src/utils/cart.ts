import type { CartItem, MarketProduct, UnifiedOrder } from '../types';
import {
  lineKeyMatches,
  normalizeVariant,
  variantMaxUnits,
} from './variants';

export function addCartProduct(items: CartItem[], product: MarketProduct, quantity = 1, variant?: string): CartItem[] {
  if (product.stock <= 0 || !Number.isFinite(quantity) || quantity < 1) return items;
  const amount = Math.floor(quantity);
  // Varian paket: baris dipisah per produk + varian (bukan per produk saja),
  // jadi Reguler dan Hemat produk yang sama jadi dua baris berbeda.
  const label = normalizeVariant(variant);
  const maxUnits = variantMaxUnits(product.stock, label);
  if (maxUnits <= 0) return items;
  const existing = items.find(
    (item) =>
      item.product.id === product.id &&
      normalizeVariant(item.variant) === label &&
      !item.flashSaleId,
  );
  if (existing)
    return items.map((item) =>
      item === existing
        ? { ...item, quantity: Math.min(maxUnits, item.quantity + amount) }
        : item,
    );
  return [
    ...items,
    {
      product,
      quantity: Math.min(maxUnits, amount),
      selected: true,
      variant: label,
    },
  ];
}

export function updateCartQuantity(items: CartItem[], key: string, quantity: number): CartItem[] {
  if (!Number.isFinite(quantity)) return items;
  if (quantity <= 0)
    return items.filter((item) => !lineKeyMatches(items, item, key));
  return items.map((item) =>
    lineKeyMatches(items, item, key)
      ? {
          ...item,
          quantity: Math.min(
            variantMaxUnits(item.product.stock, item.variant),
            Math.floor(quantity),
          ),
        }
      : item,
  );
}

export function keepUnpurchasedItems(items: CartItem[]): CartItem[] {
  return items.filter(item => item.selected === false);
}

/* ------------------------------------------------------------------ */
/* v2.6 — pemisahan pesanan multi-toko (split per toko)                 */
/* ------------------------------------------------------------------ */

/** Batas subtotal per toko untuk diskon ongkir (v2.6). */
export const FREE_SHIPPING_MIN = 30000;
/** Diskon ongkir per toko bila subtotal mencapai batas (sama dengan server). */
export const FREE_SHIPPING_DISCOUNT = 12000;
/** Ongkir per toko: reguler Rp12.000, instant Rp20.000 (v2.6). */
export const SHIPPING_FEES = { reguler: 12000, instant: 20000 } as const;
export type ShippingType = keyof typeof SHIPPING_FEES;
/** Batas waktu bayar tiap pesanan pecahan: 30 menit sejak dibuat. */
export const PAYMENT_DEADLINE_MINUTES = 30;

/** Ongkir satu toko — rumus yang sama dengan server (ZetaStore::order):
 * tarif dasar dikurangi Rp12.000 bila subtotal toko >= Rp30.000
 * (reguler jadi Rp0 alias gratis, instant jadi Rp8.000). */
export function storeShippingFee(
  subtotal: number,
  shippingType: ShippingType,
): number {
  if (subtotal <= 0) return 0;
  if (subtotal >= FREE_SHIPPING_MIN)
    return Math.max(0, SHIPPING_FEES[shippingType] - FREE_SHIPPING_DISCOUNT);
  return SHIPPING_FEES[shippingType];
}

export interface StoreCartGroup {
  sellerId: string;
  sellerName: string;
  isOfficialStore?: boolean;
  /** Item terpilih dari toko ini (yang akan dipesan). */
  items: CartItem[];
  /** Subtotal item terpilih toko ini. */
  subtotal: number;
  /** Ongkir toko ini (0 bila gratis). */
  shippingFee: number;
  freeShipping: boolean;
  /** Subtotal + ongkir toko ini (sebelum diskon keranjang). */
  total: number;
}

/**
 * Kelompokkan item keranjang terpilih per toko beserta subtotal dan
 * ongkir masing-masing. Total keranjang = jumlah total per toko, jadi
 * ongkir tidak pernah terhitung ganda.
 */
export function groupSelectedCartByStore(
  items: CartItem[],
  shippingType: ShippingType,
  unitPrice?: (item: CartItem) => number,
): StoreCartGroup[] {
  const selected = items.filter((i) => i.selected !== false);
  const map = new Map<string, StoreCartGroup>();
  for (const item of selected) {
    const sellerId = item.product.sellerId || item.product.sellerName;
    let group = map.get(sellerId);
    if (!group) {
      group = {
        sellerId,
        sellerName: item.product.sellerName,
        isOfficialStore: item.product.isOfficialStore,
        items: [],
        subtotal: 0,
        shippingFee: 0,
        freeShipping: false,
        total: 0,
      };
      map.set(sellerId, group);
    }
    group.items.push(item);
    group.subtotal +=
      (unitPrice ? unitPrice(item) : item.product.price) * item.quantity;
  }
  for (const group of map.values()) {
    group.shippingFee = storeShippingFee(group.subtotal, shippingType);
    group.freeShipping = group.shippingFee === 0;
    group.total = group.subtotal + group.shippingFee;
  }
  return [...map.values()];
}

/** Jumlah toko berbeda pada item terpilih. */
export function selectedStoreCount(items: CartItem[]): number {
  return new Set(
    items
      .filter((i) => i.selected !== false)
      .map((i) => i.product.sellerId || i.product.sellerName),
  ).size;
}

/**
 * Cari pesanan hasil checkout di snapshot server. Bila pesanan membawa
 * groupId, kembalikan semua saudara segrup (urut groupIndex); bila
 * satu toko, kembalikan pesanan itu sendiri; bila tidak ditemukan,
 * kembalikan [] (pemanggil memakai tampilan sukses lama sebagai cadangan).
 * Pencarian cadangan: grup market terbaru (< 2 menit) bila server
 * mengganti kode saat memecah pesanan.
 */
export function findCheckoutGroup(
  orders: UnifiedOrder[] | undefined,
  code: string,
  nowMs = Date.now(),
): UnifiedOrder[] {
  if (!orders || !code) return [];
  const found = orders.find((o) => o.code === code);
  if (found) {
    if (!found.groupId) return [found];
    return orders
      .filter((o) => o.groupId === found.groupId)
      .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0));
  }
  const recentGroups = new Map<string, UnifiedOrder[]>();
  for (const o of orders) {
    if (!o.groupId) continue;
    const created = Date.parse(o.createdAt || '');
    if (!Number.isFinite(created) || nowMs - created > 120_000) continue;
    const list = recentGroups.get(o.groupId) ?? [];
    list.push(o);
    recentGroups.set(o.groupId, list);
  }
  let newest: UnifiedOrder[] | null = null;
  let newestAt = -Infinity;
  for (const list of recentGroups.values()) {
    const at = Math.max(...list.map((o) => Date.parse(o.createdAt || '') || 0));
    if (at > newestAt) {
      newestAt = at;
      newest = list;
    }
  }
  return (newest ?? []).sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0));
}

export type OrderDisplayGroup =
  | { kind: 'single'; order: UnifiedOrder }
  | {
      kind: 'group';
      groupId: string;
      groupCount: number;
      orders: UnifiedOrder[];
      /** Jumlah fare semua saudara segrup (di seluruh daftar). */
      totalFare: number;
    };

/**
 * Kelompokkan daftar pesanan untuk tampilan riwayat: pesanan yang
 * berbagi groupId (dan groupCount > 1) menjadi satu grup; sisanya
 * tetap satu-satu. Urutan dipertahankan, anggota grup bersebelahan
 * dan terurut groupIndex.
 */
export function groupOrdersForDisplay(orders: UnifiedOrder[]): OrderDisplayGroup[] {
  const result: OrderDisplayGroup[] = [];
  const placed = new Set<string>();
  for (const order of orders) {
    if (placed.has(order.id)) continue;
    if (order.groupId && (order.groupCount ?? 0) > 1) {
      const siblings = orders
        .filter((o) => o.groupId === order.groupId)
        .sort((a, b) => (a.groupIndex ?? 0) - (b.groupIndex ?? 0));
      siblings.forEach((o) => placed.add(o.id));
      result.push({
        kind: 'group',
        groupId: order.groupId,
        groupCount: order.groupCount ?? siblings.length,
        orders: siblings,
        totalFare: siblings.reduce((sum, o) => sum + (o.fare || 0), 0),
      });
    } else {
      placed.add(order.id);
      result.push({ kind: 'single', order });
    }
  }
  return result;
}

/** Info grup untuk satu pesanan (null bila bukan anggota grup pecahan). */
export function getOrderGroupInfo(
  orders: UnifiedOrder[],
  order: UnifiedOrder,
): { groupIndex: number; groupCount: number; groupTotal: number } | null {
  if (!order.groupId || (order.groupCount ?? 0) <= 1) return null;
  const siblings = orders.filter((o) => o.groupId === order.groupId);
  if (siblings.length <= 1) return null;
  return {
    groupIndex: order.groupIndex ?? siblings.findIndex((o) => o.id === order.id) + 1,
    groupCount: order.groupCount ?? siblings.length,
    groupTotal: siblings.reduce((sum, o) => sum + (o.fare || 0), 0),
  };
}

/** Sisa waktu bayar (ms) dari createdAt + batas 30 menit; <= 0 bila habis. */
export function paymentRemainingMs(order: UnifiedOrder, nowMs = Date.now()): number {
  const created = Date.parse(order.createdAt || '');
  if (!Number.isFinite(created)) return 0;
  return created + PAYMENT_DEADLINE_MINUTES * 60_000 - nowMs;
}

/** Format sisa waktu bayar sebagai MM:SS; "Habis" bila batas lewat. */
export function formatPaymentCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return 'Habis';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/* ------------------------------------------------------------------ */
/* v2.6.24 — paket bundling sisi pembeli (audit 19 Nov 2026 §1)        */
/* ------------------------------------------------------------------ */

/** Satu isi paket bundel (koleksi zeta-bundles-v1, dibuat seller). */
export interface ZetaBundleItem {
  productId: string;
  quantity: number;
}

/** Paket bundel dari koleksi zeta-bundles-v1 (aturan baca server
 * mengizinkan pembeli; snapshot bootstrap sudah memuatnya). */
export interface ZetaBundle {
  id: string;
  storeId: string;
  name: string;
  description?: string;
  items: ZetaBundleItem[];
  bundlePrice: number;
  originalPrice?: number;
  isActive?: boolean;
}

/** Awalan id produk sintetis untuk satu baris keranjang bundel. */
export const BUNDLE_CART_ID_PREFIX = 'bundle:';

/** Id produk sintetis untuk bundel ini (satu baris keranjang). */
export function bundleCartProductId(bundleId: string): string {
  return `${BUNDLE_CART_ID_PREFIX}${bundleId}`;
}

/** True bila baris keranjang ini adalah satu paket bundel. */
export function isBundleCartItem(item: CartItem): boolean {
  return item.product.id.startsWith(BUNDLE_CART_ID_PREFIX);
}

/** bundleId dari baris keranjang bundel; null bila bukan bundel. */
export function bundleIdOfCartItem(item: CartItem): string | null {
  return isBundleCartItem(item)
    ? item.product.id.slice(BUNDLE_CART_ID_PREFIX.length)
    : null;
}

/** Bundel mentah dari snapshot server menjadi daftar bundel valid
 * (id + toko + nama + harga bundel > 0 + minimal satu isi). */
export function readBundles(raw: unknown): ZetaBundle[] {
  if (!Array.isArray(raw)) return [];
  const out: ZetaBundle[] = [];
  for (const r of raw as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object') continue;
    const id = typeof r.id === 'string' ? r.id : '';
    const storeId = typeof r.storeId === 'string' ? r.storeId : '';
    const name = typeof r.name === 'string' ? r.name : '';
    const bundlePrice = Number(r.bundlePrice);
    const items = (
      Array.isArray(r.items)
        ? (r.items as Array<Record<string, unknown>>)
        : []
    )
      .filter(
        (it) =>
          it &&
          typeof it.productId === 'string' &&
          Number(it.quantity) > 0,
      )
      .map((it) => ({
        productId: it.productId as string,
        quantity: Math.floor(Number(it.quantity)),
      }));
    if (
      !id ||
      !storeId ||
      !name ||
      !Number.isFinite(bundlePrice) ||
      bundlePrice <= 0 ||
      items.length === 0
    )
      continue;
    out.push({
      id,
      storeId,
      name,
      description:
        typeof r.description === 'string' ? r.description : undefined,
      items,
      bundlePrice: Math.floor(bundlePrice),
      originalPrice:
        r.originalPrice === undefined
          ? undefined
          : Math.floor(Number(r.originalPrice)),
      isActive: r.isActive === undefined ? true : r.isActive !== false,
    });
  }
  return out;
}

/** Bundel aktif milik satu toko (untuk seksi "Paket Bundling"). */
export function storeBundles(raw: unknown, storeId: string): ZetaBundle[] {
  return readBundles(raw).filter(
    (b) => b.storeId === storeId && b.isActive !== false,
  );
}

/** Harga coret bundel: originalPrice bila ada, kalau tidak jumlah harga
 * satuan isi paket (mengikuti aturan seller: originalPrice >= bundlePrice). */
export function bundleOriginalPrice(
  bundle: ZetaBundle,
  products: Array<{ id: string; price: number }>,
): number {
  if (bundle.originalPrice !== undefined && bundle.originalPrice > 0)
    return bundle.originalPrice;
  return bundle.items.reduce((sum, it) => {
    const p = products.find((x) => x.id === it.productId);
    return sum + (p ? p.price : 0) * it.quantity;
  }, 0);
}

/** Isi paket dengan nama + harga satuan dari katalog (untuk tampilan). */
export function bundleContents(
  bundle: ZetaBundle,
  products: Array<{ id: string; name: string; price: number }>,
): Array<{ productId: string; name: string; quantity: number; price: number }> {
  return bundle.items.map((it) => {
    const p = products.find((x) => x.id === it.productId);
    return {
      productId: it.productId,
      name: p ? p.name : it.productId,
      quantity: it.quantity,
      price: p ? p.price : 0,
    };
  });
}

/**
 * Produk sintetis untuk satu baris keranjang bundel: "Beli paket" menambah
 * SATU baris ini (bukan item satuan) dengan harga bundlePrice. Bentuknya
 * tetap CartItem biasa, jadi keranjang, ongkir per toko, dan voucher yang
 * sudah ada tidak berubah; penanda bundelnya ada di awalan id
 * ("bundle:<bundleId>") dan dikirim sebagai field bundleId saat checkout.
 */
export function makeBundleCartProduct(
  bundle: ZetaBundle,
  sellerName: string,
  products: Array<{ id: string; name: string; price: number }>,
  city?: string,
): MarketProduct {
  const original = bundleOriginalPrice(bundle, products);
  return {
    id: bundleCartProductId(bundle.id),
    sellerId: bundle.storeId,
    sellerName,
    name: bundle.name,
    description: bundle.description ?? '',
    price: bundle.bundlePrice,
    originalPrice: original > bundle.bundlePrice ? original : undefined,
    discountPercent:
      original > bundle.bundlePrice
        ? Math.round((1 - bundle.bundlePrice / original) * 100)
        : undefined,
    // Stok sintetis: batas qty per baris bundel (stok tiap isi paket
    // divalidasi server saat checkout, bukan di sini).
    stock: 99,
    category: 'Paket Bundling',
    rating: 0,
    salesCount: 0,
    city,
  };
}
