import { test } from "node:test";
import assert from "node:assert/strict";
import type { MarketProduct, UnifiedOrder } from "../types";
import { productReviews, productRating, storeRating, storeProducts, driverReviews, driverRating, driverCompletedTrips, restaurantReviews, restaurantRating } from "./reviews";

const prod = (id: string, sellerId: string): MarketProduct => ({
  id,
  sellerId,
  sellerName: sellerId,
  name: id,
  description: "",
  price: 10000,
  stock: 5,
  category: "Kopi",
  rating: 4.9,
  salesCount: 10,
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

const products = [prod("prod-1", "seller-1"), prod("prod-2", "seller-1"), prod("prod-3", "seller-2")];
const orders: UnifiedOrder[] = [
  order({
    id: "o1",
    review: { rating: 5, comment: "Mantap", productId: "prod-1", submittedAt: "2026-12-01T10:00:00Z" },
    marketDetails: {
      sellerName: "s1",
      items: [{ name: "Kopi", quantity: 1, price: 10000, productId: "prod-1" }],
      paymentMethod: "qris",
    },
  }),
  order({
    id: "o2",
    review: { rating: 3, comment: "Biasa saja", productId: "prod-2", submittedAt: "2026-12-01T10:00:00Z" },
    marketDetails: {
      sellerName: "s1",
      items: [{ name: "Teh", quantity: 1, price: 10000, productId: "prod-2" }],
      paymentMethod: "qris",
    },
  }),
  // Ulasan lama tanpa productId tetap terhubung lewat item pesanan.
  order({
    id: "o3",
    review: { rating: 4, comment: "Lumayan", submittedAt: "2026-12-01T10:00:00Z" },
    marketDetails: {
      sellerName: "s1",
      items: [{ name: "Kopi", quantity: 1, price: 10000, productId: "prod-1" }],
      paymentMethod: "qris",
    },
  }),
  // FIX 8: hantu bintang-5 — order selesai tapi ulasan tanpa submittedAt
  // tidak dihitung (dulu ikut terhitung dan menggelembungkan rata-rata).
  order({
    id: "o5",
    review: { rating: 5, comment: "" },
    marketDetails: {
      sellerName: "s1",
      items: [{ name: "Kopi", quantity: 1, price: 10000, productId: "prod-1" }],
      paymentMethod: "qris",
    },
  }),
  // Order belum selesai: ulasannya tidak dihitung.
  order({
    id: "o4",
    status: "in_transit",
    review: { rating: 1, comment: "Belum selesai" },
    marketDetails: {
      sellerName: "s1",
      items: [{ name: "Kopi", quantity: 1, price: 10000, productId: "prod-1" }],
      paymentMethod: "qris",
    },
  }),
];

test("productReviews hanya mengambil ulasan order selesai untuk produk itu", () => {
  assert.equal(productReviews(orders, "prod-1").length, 2);
  assert.equal(productReviews(orders, "prod-2").length, 1);
  assert.equal(productReviews(orders, "prod-3").length, 0);
});

test("productRating menghitung rata-rata ulasan nyata", () => {
  assert.deepEqual(productRating(orders, "prod-1"), { count: 2, avg: 4.5 });
  assert.deepEqual(productRating(orders, "prod-3"), { count: 0, avg: null });
});

test("storeRating menggabungkan ulasan produk toko tanpa menghitung ganda satu order", () => {
  assert.deepEqual(storeRating(orders, products, "seller-1"), { count: 3, avg: 4 });
  assert.deepEqual(storeRating(orders, products, "seller-2"), { count: 0, avg: null });
});

test("storeProducts memfilter produk per toko", () => {
  assert.equal(storeProducts(products, "seller-1").length, 2);
});

const rideOrder = (over: Partial<UnifiedOrder> & { id: string }): UnifiedOrder =>
  order({ type: "ride", ...over });
const foodOrder = (over: Partial<UnifiedOrder> & { id: string }): UnifiedOrder =>
  order({
    type: "food",
    storeIds: ["resto-1"],
    foodDetails: {
      restaurantName: "Dapur Zeta Spesial",
      items: [{ name: "Nasi Goreng", quantity: 1, price: 15000 }],
    },
    ...over,
  });

const serviceOrders: UnifiedOrder[] = [
  // Ulasan driver eksplisit (ride).
  rideOrder({
    id: "r1",
    driverId: "driver-1",
    review: { rating: 5, comment: "Ramah", driverId: "driver-1", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Ulasan lama tanpa driverId tetap terhubung lewat driver order ride/car/send.
  rideOrder({
    id: "r2",
    type: "car",
    driverId: "driver-1",
    review: { rating: 4, comment: "Lancar", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Ulasan driver lain.
  rideOrder({
    id: "r3",
    driverId: "driver-2",
    review: { rating: 3, comment: "Biasa", driverId: "driver-2", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Order ride belum selesai: ulasannya tidak dihitung.
  rideOrder({
    id: "r4",
    status: "in_transit",
    driverId: "driver-1",
    review: { rating: 1, comment: "Belum selesai", driverId: "driver-1" },
  }),
  // Ulasan resto eksplisit (food).
  foodOrder({
    id: "f1",
    review: { rating: 5, comment: "Enak", restaurantId: "resto-1", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Ulasan food lama tanpa restaurantId terhubung lewat storeIds[0].
  foodOrder({
    id: "f2",
    review: { rating: 3, comment: "Lumayan", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Ulasan food resto lain.
  foodOrder({
    id: "f3",
    storeIds: ["resto-2"],
    review: { rating: 4, comment: "Mantap", restaurantId: "resto-2", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Ulasan food tidak dihitung ke driver, walau order food punya driver.
  foodOrder({
    id: "f4",
    driverId: "driver-1",
    review: { rating: 2, comment: "Dingin", restaurantId: "resto-1", submittedAt: "2026-12-01T10:00:00Z" },
  }),
  // Order food dibatalkan: ulasannya tidak dihitung.
  foodOrder({
    id: "f5",
    status: "cancelled",
    review: { rating: 1, comment: "Batal", restaurantId: "resto-1" },
  }),
];

test("driverReviews hanya mengambil ulasan order ride/car/send selesai untuk driver itu", () => {
  assert.equal(driverReviews(serviceOrders, "driver-1").length, 2);
  assert.equal(driverReviews(serviceOrders, "driver-2").length, 1);
  assert.equal(driverReviews(serviceOrders, "driver-9").length, 0);
});

test("driverRating menghitung rata-rata ulasan nyata driver", () => {
  assert.deepEqual(driverRating(serviceOrders, "driver-1"), { count: 2, avg: 4.5 });
  assert.deepEqual(driverRating(serviceOrders, "driver-9"), { count: 0, avg: null });
});

test("driverCompletedTrips menghitung order selesai nyata milik driver", () => {
  assert.equal(driverCompletedTrips(serviceOrders, "driver-1"), 3);
  assert.equal(driverCompletedTrips(serviceOrders, "driver-2"), 1);
});

test("restaurantReviews hanya mengambil ulasan order food selesai untuk resto itu", () => {
  assert.equal(restaurantReviews(serviceOrders, "resto-1").length, 3);
  assert.equal(restaurantReviews(serviceOrders, "resto-2").length, 1);
  assert.equal(restaurantReviews(serviceOrders, "resto-9").length, 0);
});

test("restaurantRating menghitung rata-rata ulasan nyata resto", () => {
  assert.deepEqual(restaurantRating(serviceOrders, "resto-1"), { count: 3, avg: 10 / 3 });
  assert.deepEqual(restaurantRating(serviceOrders, "resto-9"), { count: 0, avg: null });
});

// ---------- FIX 8: stempel pengiriman ulasan ----------

import { adaUlasanTerkirim, ratingDariForm } from "./reviews";

test("FIX 8: ulasan tanpa submittedAt dianggap belum terkirim (hantu)", () => {
  assert.equal(adaUlasanTerkirim(undefined), false);
  assert.equal(adaUlasanTerkirim(null), false);
  assert.equal(adaUlasanTerkirim({ rating: 5, comment: "" }), false);
  assert.equal(adaUlasanTerkirim({ rating: 5, comment: "", submittedAt: "" }), false);
  assert.equal(
    adaUlasanTerkirim({ rating: 4, comment: "Enak", submittedAt: "2026-12-08T10:00:00Z" }),
    true,
  );
});

test("FIX 8: hantu bintang-5 tidak masuk agregat produk walau order selesai", () => {
  // o5 pada fixture di atas adalah hantu (rating 5 tanpa submittedAt).
  assert.equal(productReviews(orders, "prod-1").length, 2);
  assert.deepEqual(productRating(orders, "prod-1"), { count: 2, avg: 4.5 });
});

test("FIX 8: rating form hanya menerima bintang yang dipilih eksplisit", () => {
  assert.equal(ratingDariForm("5"), 5);
  assert.equal(ratingDariForm(3), 3);
  assert.equal(ratingDariForm(""), null);
  assert.equal(ratingDariForm("0"), null);
  assert.equal(ratingDariForm(0), null);
  assert.equal(ratingDariForm(undefined), null);
  assert.equal(ratingDariForm(null), null);
  assert.equal(ratingDariForm("6"), null);
  assert.equal(ratingDariForm("bintang"), null);
});
