import type { MarketProduct, UnifiedOrder } from "../types";
import type { OrderReview } from "../types";

export interface ProductReview {
  orderId: string;
  customerName: string;
  rating: number;
  comment: string;
  reply?: { text: string; by: string; at: string };
  createdAt: string;
}

type OrderItem = { name: string; quantity: number; price: number; productId?: string };

/**
 * FIX 8 (8 Des 2026): ulasan dianggap benar-benar terkirim hanya bila
 * punya stempel submittedAt dari server. Tanpa stempel, ulasan adalah
 * hantu (bintang-5 default form yang tersimpan tanpa dipilih) — jangan
 * dirender di mana pun, termasuk agregat produk/driver/resto.
 */
export function adaUlasanTerkirim(review: OrderReview | null | undefined): boolean {
  return Boolean(review && typeof review.submittedAt === "string" && review.submittedAt.length > 0);
}

/**
 * Rating dari form ulasan: hanya bintang yang dipilih eksplisit yang
 * sah (1–5). Nilai kosong/0/bukan angka berarti pengguna belum memilih
 * — sebelumnya `|| 5` mengubahnya diam-diam menjadi 5 bintang.
 */
export function ratingDariForm(nilai: unknown): number | null {
  const n = typeof nilai === "string" || typeof nilai === "number" ? Number(nilai) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  return n;
}

export function orderItems(o: UnifiedOrder): OrderItem[] {
  return [...(o.marketDetails?.items || []), ...(o.foodDetails?.items || [])];
}

/**
 * Ulasan nyata untuk satu produk: dari order selesai yang ulasannya menunjuk
 * produk ini (review.productId), atau — untuk ulasan lama tanpa productId —
 * dari order yang itemnya memuat produk ini. Hanya order yang terlihat oleh
 * akun yang login yang bisa dihitung (snapshot server memfilter per peran).
 */
export function productReviews(orders: UnifiedOrder[], productId: string): ProductReview[] {
  return orders
    // FIX2 BUG-4: ulasan yang disembunyikan admin tidak tampil publik.
    // FIX 8: ulasan tanpa stempel pengiriman tidak dihitung.
    .filter((o) => o.status === "completed" && o.review && !o.review.hidden && adaUlasanTerkirim(o.review))
    .filter((o) =>
      o.review!.productId
        ? o.review!.productId === productId
        : orderItems(o).some((i) => i.productId === productId),
    )
    .map((o) => ({
      orderId: o.id,
      customerName: o.customerName,
      rating: o.review!.rating,
      comment: o.review!.comment,
      reply: o.review!.reply,
      createdAt: o.createdAt,
    }));
}

export function productRating(orders: UnifiedOrder[], productId: string): { count: number; avg: number | null } {
  const list = productReviews(orders, productId);
  if (!list.length) return { count: 0, avg: null };
  return { count: list.length, avg: list.reduce((n, r) => n + r.rating, 0) / list.length };
}

export interface DriverReview {
  orderId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

function isRideLike(o: UnifiedOrder): boolean {
  return o.type === "ride" || o.type === "car" || o.type === "send";
}

/**
 * Ulasan nyata untuk satu driver: dari order selesai yang ulasannya menunjuk
 * driver ini (review.driverId), atau — untuk ulasan lama tanpa driverId —
 * dari order ride/car/send selesai yang drivernya driver ini. Satu ulasan
 * per order dihitung sekali. Ulasan resto (food) tidak dihitung ke driver.
 */
export function driverReviews(orders: UnifiedOrder[], driverId: string): DriverReview[] {
  const seen = new Set<string>();
  const list: DriverReview[] = [];
  for (const o of orders) {
    // FIX2 BUG-4: ulasan yang disembunyikan admin tidak tampil publik.
    // FIX 8: ulasan tanpa stempel pengiriman tidak dihitung.
    if (o.status !== "completed" || !o.review || o.review.hidden || !adaUlasanTerkirim(o.review) || seen.has(o.id)) continue;
    const hit = o.review.driverId
      ? o.review.driverId === driverId
      : isRideLike(o) && o.driverId === driverId && !o.review.restaurantId;
    if (!hit) continue;
    seen.add(o.id);
    list.push({
      orderId: o.id,
      customerName: o.customerName,
      rating: o.review.rating,
      comment: o.review.comment,
      createdAt: o.createdAt,
    });
  }
  return list;
}

export function driverRating(orders: UnifiedOrder[], driverId: string): { count: number; avg: number | null } {
  const list = driverReviews(orders, driverId);
  if (!list.length) return { count: 0, avg: null };
  return { count: list.length, avg: list.reduce((n, r) => n + r.rating, 0) / list.length };
}

/** Jumlah perjalanan selesai nyata milik satu driver (bukan angka seed). */
export function driverCompletedTrips(orders: UnifiedOrder[], driverId: string): number {
  return orders.filter((o) => o.driverId === driverId && o.status === "completed").length;
}

export interface RestaurantReview {
  orderId: string;
  customerName: string;
  rating: number;
  comment: string;
  reply?: { text: string; by: string; at: string };
  createdAt: string;
}

/**
 * Ulasan nyata untuk satu resto: dari order food selesai yang ulasannya
 * menunjuk resto ini (review.restaurantId), atau — untuk ulasan lama tanpa
 * restaurantId — dari order food selesai yang storeIds[0]-nya resto ini.
 * Satu ulasan per order dihitung sekali.
 */
export function restaurantReviews(orders: UnifiedOrder[], restaurantId: string): RestaurantReview[] {
  const seen = new Set<string>();
  const list: RestaurantReview[] = [];
  for (const o of orders) {
    // FIX2 BUG-4: ulasan yang disembunyikan admin tidak tampil publik.
    // FIX 8: ulasan tanpa stempel pengiriman tidak dihitung.
    if (o.status !== "completed" || !o.review || o.review.hidden || !adaUlasanTerkirim(o.review) || o.type !== "food" || seen.has(o.id)) continue;
    const hit = o.review.restaurantId
      ? o.review.restaurantId === restaurantId
      : o.storeIds?.[0] === restaurantId;
    if (!hit) continue;
    seen.add(o.id);
    list.push({
      orderId: o.id,
      customerName: o.customerName,
      rating: o.review.rating,
      comment: o.review.comment,
      reply: o.review.reply,
      createdAt: o.createdAt,
    });
  }
  return list;
}

export function restaurantRating(orders: UnifiedOrder[], restaurantId: string): { count: number; avg: number | null } {
  const list = restaurantReviews(orders, restaurantId);
  if (!list.length) return { count: 0, avg: null };
  return { count: list.length, avg: list.reduce((n, r) => n + r.rating, 0) / list.length };
}

export function storeProducts(products: MarketProduct[], sellerId: string): MarketProduct[] {
  return products.filter((p) => p.sellerId === sellerId);
}

/** Rating toko dari ulasan nyata produk-produknya; satu ulasan per order dihitung sekali. */
export function storeRating(
  orders: UnifiedOrder[],
  products: MarketProduct[],
  sellerId: string,
): { count: number; avg: number | null } {
  const ids = new Set(storeProducts(products, sellerId).map((p) => p.id));
  const seen = new Map<string, number>();
  for (const o of orders) {
    // FIX2 BUG-4: ulasan yang disembunyikan admin tidak tampil publik.
    // FIX 8: ulasan tanpa submittedAt (hantu) tidak dihitung.
    if (o.status !== "completed" || !o.review || o.review.hidden || !adaUlasanTerkirim(o.review)) continue;
    const hit = o.review.productId
      ? ids.has(o.review.productId)
      : orderItems(o).some((i) => i.productId && ids.has(i.productId));
    if (hit && !seen.has(o.id)) seen.set(o.id, o.review.rating);
  }
  const ratings = [...seen.values()];
  if (!ratings.length) return { count: 0, avg: null };
  return { count: ratings.length, avg: ratings.reduce((n, r) => n + r, 0) / ratings.length };
}
