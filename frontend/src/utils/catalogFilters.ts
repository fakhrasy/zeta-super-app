import type { FlashSaleItem, MarketProduct, UnifiedOrder } from "../types";
import { productRating } from "./reviews";

/** Filter lanjutan katalog. Semua nilai "Semua"/kosong berarti tidak memfilter. */
export interface CatalogFilters {
  searchText: string;
  category: string;
  onlyFavorites: boolean;
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  city: string;
  sort: string;
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = {
  searchText: "",
  category: "Semua",
  onlyFavorites: false,
  minPrice: null,
  maxPrice: null,
  minRating: null,
  city: "Semua",
  sort: "Pilihan Zeta",
};

export const CATALOG_SORTS = ["Pilihan Zeta", "Harga terendah", "Paling laris", "Rating tertinggi"];

/** Kota-kota yang memang ada di katalog (urut abjad), untuk opsi filter kota. */
export function catalogCities(products: MarketProduct[]): string[] {
  return [...new Set(products.map((p) => (p.city || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "id-ID"),
  );
}

/** Input harga dari kolom angka: kosong/invalid/negatif -> null (tidak memfilter). */
export function parsePriceInput(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

export function applyCatalogFilters(
  products: MarketProduct[],
  orders: UnifiedOrder[],
  favorites: string[],
  filters: CatalogFilters,
): MarketProduct[] {
  const ratings = new Map<string, number | null>();
  const ratingOf = (id: string): number | null => {
    if (!ratings.has(id)) ratings.set(id, productRating(orders, id).avg);
    return ratings.get(id)!;
  };
  const needle = filters.searchText.trim().toLowerCase();
  // Rentang harga terbalik (min > maks) ditukar saja, bukan mengosongkan hasil.
  let lo = filters.minPrice;
  let hi = filters.maxPrice;
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  const filtered = products.filter((p) => {
    if (filters.category !== "Semua" && p.category !== filters.category) return false;
    if (filters.onlyFavorites && !favorites.includes(p.id)) return false;
    if (needle && !`${p.name} ${p.sellerName} ${p.category}`.toLowerCase().includes(needle)) return false;
    if (lo !== null && p.price < lo) return false;
    if (hi !== null && p.price > hi) return false;
    if (filters.city !== "Semua" && (p.city || "") !== filters.city) return false;
    if (filters.minRating !== null) {
      const avg = ratingOf(p.id);
      // Produk tanpa ulasan tidak punya rating nyata, jadi ikut tersaring.
      if (avg === null || avg < filters.minRating) return false;
    }
    return true;
  });
  const out = [...filtered];
  if (filters.sort === "Harga terendah") out.sort((a, b) => a.price - b.price);
  else if (filters.sort === "Paling laris") out.sort((a, b) => b.salesCount - a.salesCount);
  else if (filters.sort === "Rating tertinggi")
    out.sort((a, b) => (ratingOf(b.id) ?? -1) - (ratingOf(a.id) ?? -1) || b.salesCount - a.salesCount);
  return out;
}

/* ---------- Flash sale harian (WIB) ---------- */

const wibDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Tanggal hari ini di Asia/Jakarta, format YYYY-MM-DD (cocok dengan FlashSaleItem.day). */
export function todayWibDate(now: Date = new Date()): string {
  return wibDate.format(now);
}

/** Milidetik tersisa sampai 23:59:59 WIB hari ini; 0 kalau sudah lewat. */
export function msUntilEndOfDayWib(now: Date = new Date()): number {
  const end = Date.parse(`${todayWibDate(now)}T23:59:59+07:00`);
  return Math.max(0, end - now.getTime());
}

/** "04:12:33" untuk countdown; nilai negatif/nol jadi "00:00:00". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Item flash sale hari ini (WIB) yang kuotanya masih ada. */
export function todaysFlashItems(items: FlashSaleItem[], now: Date = new Date()): FlashSaleItem[] {
  const today = todayWibDate(now);
  return items.filter((f) => f.day === today && f.quotaLeft > 0);
}
