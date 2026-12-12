import { test } from "node:test";
import assert from "node:assert/strict";
import type { MarketProduct, UnifiedOrder } from "../types";
import {
  applyCatalogFilters,
  catalogCities,
  formatCountdown,
  msUntilEndOfDayWib,
  parsePriceInput,
  todayWibDate,
  todaysFlashItems,
  DEFAULT_CATALOG_FILTERS,
  type CatalogFilters,
} from "./catalogFilters";

const prod = (over: Partial<MarketProduct> & { id: string }): MarketProduct => ({
  sellerId: "seller-1",
  sellerName: "Toko Pagi",
  name: over.id,
  description: "",
  price: 10000,
  stock: 5,
  category: "Kopi",
  rating: 4.9,
  salesCount: 10,
  city: "Jakarta Pusat",
  ...over,
});

const order = (over: Partial<UnifiedOrder> & { id: string }): UnifiedOrder => ({
  code: over.id.toUpperCase(),
  type: "market",
  title: "Order",
  pickupLocation: "Toko",
  destinationLocation: "Rumah",
  distanceKm: 0,
  fare: 10000,
  status: "completed",
  createdAt: "2026-11-07",
  customerName: "Fakhri Rasyid",
  customerPhone: "0812",
  ...over,
});

const products = [
  prod({ id: "p1", name: "Kopi Gayo", price: 25000, category: "Kopi", salesCount: 50, city: "Jakarta Pusat" }),
  prod({ id: "p2", name: "Madu Hutan", price: 120000, category: "Kesehatan & Madu", salesCount: 30, city: "Bogor" }),
  prod({ id: "p3", name: "Kopi Robusta", price: 15000, category: "Kopi", salesCount: 80, city: "Jakarta Pusat" }),
  prod({ id: "p4", name: "Teh Melati", price: 8000, category: "Kopi", salesCount: 5, city: "Bandung" }),
];
// p1 avg 4.5 (5 + 4), p2 avg 3, p3/p4 tanpa ulasan.
const orders: UnifiedOrder[] = [
  order({ id: "o1", review: { rating: 5, comment: "Mantap", productId: "p1", submittedAt: "2026-12-01T10:00:00Z" }, marketDetails: { sellerName: "s1", items: [{ name: "Kopi Gayo", quantity: 1, price: 25000, productId: "p1" }], paymentMethod: "qris" } }),
  order({ id: "o2", review: { rating: 4, comment: "Enak", productId: "p1", submittedAt: "2026-12-01T10:00:00Z" }, marketDetails: { sellerName: "s1", items: [{ name: "Kopi Gayo", quantity: 1, price: 25000, productId: "p1" }], paymentMethod: "qris" } }),
  order({ id: "o3", review: { rating: 3, comment: "Biasa", productId: "p2", submittedAt: "2026-12-01T10:00:00Z" }, marketDetails: { sellerName: "s1", items: [{ name: "Madu Hutan", quantity: 1, price: 120000, productId: "p2" }], paymentMethod: "qris" } }),
];

const run = (over: Partial<CatalogFilters> = {}) =>
  applyCatalogFilters(products, orders, [], { ...DEFAULT_CATALOG_FILTERS, ...over });

test("tanpa filter, semua produk kembali dalam urutan asal (Pilihan Zeta)", () => {
  assert.deepEqual(run().map((p) => p.id), ["p1", "p2", "p3", "p4"]);
});

test("filter harga min-maks, dan rentang terbalik ditukar bukan dikosongkan", () => {
  assert.deepEqual(run({ minPrice: 10000, maxPrice: 30000 }).map((p) => p.id), ["p1", "p3"]);
  assert.deepEqual(run({ minPrice: 30000, maxPrice: 10000 }).map((p) => p.id), ["p1", "p3"]);
  assert.deepEqual(run({ maxPrice: 10000 }).map((p) => p.id), ["p4"]);
});

test("parsePriceInput: kosong/invalid/negatif jadi null", () => {
  assert.equal(parsePriceInput(""), null);
  assert.equal(parsePriceInput("  "), null);
  assert.equal(parsePriceInput("abc"), null);
  assert.equal(parsePriceInput("-5000"), null);
  assert.equal(parsePriceInput("25000"), 25000);
});

test("rating minimum memakai ulasan nyata; produk tanpa ulasan ikut tersaring", () => {
  assert.deepEqual(run({ minRating: 4 }).map((p) => p.id), ["p1"]);
  assert.deepEqual(run({ minRating: 4.5 }).map((p) => p.id), ["p1"]);
  assert.deepEqual(run({ minRating: 5 }).map((p) => p.id), []);
});

test("filter kota hanya dari kota yang ada di katalog", () => {
  assert.deepEqual(catalogCities(products), ["Bandung", "Bogor", "Jakarta Pusat"]);
  assert.deepEqual(run({ city: "Bogor" }).map((p) => p.id), ["p2"]);
});

test("sort Rating tertinggi: rating turun, produk tanpa ulasan paling akhir", () => {
  assert.deepEqual(run({ sort: "Rating tertinggi" }).map((p) => p.id), ["p1", "p2", "p3", "p4"]);
});

test("filter bergabung: teks + kategori + harga + kota", () => {
  assert.deepEqual(
    run({ searchText: "kopi", category: "Kopi", minPrice: 20000, city: "Jakarta Pusat" }).map((p) => p.id),
    ["p1"],
  );
  assert.deepEqual(
    applyCatalogFilters(products, orders, ["p3"], { ...DEFAULT_CATALOG_FILTERS, onlyFavorites: true }).map((p) => p.id),
    ["p3"],
  );
});

test("tanggal WIB: 17:00 UTC adalah 00:00 WIB keesokan harinya", () => {
  assert.equal(todayWibDate(new Date("2026-11-07T17:00:00Z")), "2026-11-08");
  assert.equal(todayWibDate(new Date("2026-11-07T16:00:00Z")), "2026-11-07");
});

test("countdown berakhir 23:59:59 WIB; format HH:MM:SS", () => {
  assert.equal(msUntilEndOfDayWib(new Date("2026-11-07T16:00:00Z")), 3599000);
  assert.equal(msUntilEndOfDayWib(new Date("2026-11-07T16:59:59Z")), 0); // 23:59:59 WIB
  assert.equal(formatCountdown(3661000), "01:01:01");
  assert.equal(formatCountdown(0), "00:00:00");
  assert.equal(formatCountdown(-5000), "00:00:00");
});

test("todaysFlashItems hanya item hari ini (WIB) yang kuotanya masih ada", () => {
  const now = new Date("2026-11-07T10:00:00Z"); // 17:00 WIB 7 Nov
  const items = [
    { id: "f1", productId: "p1", promoPrice: 15000, quotaTotal: 10, quotaLeft: 3, day: "2026-11-07" },
    { id: "f2", productId: "p2", promoPrice: 90000, quotaTotal: 5, quotaLeft: 0, day: "2026-11-07" },
    { id: "f3", productId: "p3", promoPrice: 10000, quotaTotal: 5, quotaLeft: 5, day: "2026-11-08" },
  ];
  assert.deepEqual(todaysFlashItems(items, now).map((f) => f.id), ["f1"]);
});
