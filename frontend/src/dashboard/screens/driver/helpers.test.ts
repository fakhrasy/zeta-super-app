import { test } from "node:test";
import assert from "node:assert/strict";
import { bagiHasil, tarifDriver } from "./helpers";

// ---------- tarif driver (perbaikan cek 11, v2.6.26) ----------
// Aturan tampil: pesanan yang SUDAH dikredit menampilkan nominal
// tersimpan (payoutDriverAmount); hitung ulang bagiHasil hanya untuk
// pesanan yang masih diproses. Sebelum perbaikan, kartu pesanan memakai
// bagiHasil untuk semua order — order lama yang dikredit Rp0 (selesai
// sebelum aturan minimum fee live) tampil Rp8.000 di kartu padahal
// rincian, Penghasilan, dan leaderboard menunjukkan Rp0.

const orderMarketGratisOngkir = {
  type: "market",
  fare: 48000,
  subtotal: 48000,
  driverId: "driver-3",
  checkout: { shippingType: "reguler" },
};

test("tarifDriver: order sudah dikredit tampil sebesar nominal tersimpan, bukan hitung ulang", () => {
  // Bentuk persis order MKT-261208-8355 (live): market, ongkir gratis,
  // fare 48000, sudah dikredit Rp0 karena selesai sebelum aturan
  // minimum fee live — kartunya sempat tampil Rp8.000 (salah).
  const order = {
    ...orderMarketGratisOngkir,
    payoutDriverCredited: true,
    payoutDriverAmount: 0,
  };
  assert.equal(tarifDriver(order).jumlah, 0);
  assert.equal(tarifDriver(order).sudahDikredit, true);
  // ...sementara hitung ulang bagiHasil untuk order yang sama = 8000.
  assert.equal(bagiHasil(order).driver, 8000);
});

test("tarifDriver: order sudah dikredit Rp8.000 tetap tampil Rp8.000", () => {
  const order = {
    ...orderMarketGratisOngkir,
    payoutDriverCredited: true,
    payoutDriverAmount: 8000,
  };
  assert.equal(tarifDriver(order).jumlah, 8000);
});

test("tarifDriver: order belum dikredit memakai hitung bagiHasil (minimum fee berlaku)", () => {
  // Order baru, market ongkir gratis, driver sudah ditugaskan:
  // driver mendapat minimal Rp8.000 dari bagian merchant.
  const order = { ...orderMarketGratisOngkir, payoutDriverCredited: false };
  assert.equal(tarifDriver(order).jumlah, 8000);
  assert.equal(tarifDriver(order).sudahDikredit, false);
});

test("tarifDriver: order tanpa driver tidak kena minimum fee", () => {
  const order = {
    type: "market",
    fare: 48000,
    subtotal: 48000,
    checkout: { shippingType: "reguler" },
  };
  assert.equal(tarifDriver(order).jumlah, 0);
});

test("bagiHasil: market ongkir gratis — driver 8000, merchant 40000 (tanpa uang tercipta)", () => {
  const hasil = bagiHasil(orderMarketGratisOngkir);
  assert.equal(hasil.ongkir, 0);
  assert.equal(hasil.driver, 8000);
  assert.equal(hasil.merchant, 40000);
  assert.equal(hasil.driver + hasil.merchant, 48000);
});
