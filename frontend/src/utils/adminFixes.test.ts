import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validasiFlashSale,
  hitungDriverAkun,
  hitungDriverOnline,
  hitungDriverDokumenPending,
  payoutManualLayak,
} from "./adminFixes";

// ---------- flash sale ----------

const buatBaru = {
  productId: "prod-1",
  promoPrice: 50000,
  quotaTotal: 20,
  hargaNormal: 78000,
  isEdit: false,
};

test("validasiFlashSale: form buat baru yang benar lolos", () => {
  assert.equal(validasiFlashSale(buatBaru), null);
});

test("validasiFlashSale: produk wajib dipilih", () => {
  assert.equal(
    validasiFlashSale({ ...buatBaru, productId: "  " }),
    "Pilih produk dulu.",
  );
});

test("validasiFlashSale: harga promo harus bulat positif", () => {
  assert.equal(
    validasiFlashSale({ ...buatBaru, promoPrice: 0 }),
    "Harga promo harus bilangan bulat lebih dari 0.",
  );
  assert.equal(
    validasiFlashSale({ ...buatBaru, promoPrice: 50000.5 }),
    "Harga promo harus bilangan bulat lebih dari 0.",
  );
});

test("validasiFlashSale: harga promo harus di bawah harga normal", () => {
  assert.equal(
    validasiFlashSale({ ...buatBaru, promoPrice: 78000 }),
    "Harga promo harus di bawah harga normal.",
  );
  assert.equal(
    validasiFlashSale({ ...buatBaru, promoPrice: 90000 }),
    "Harga promo harus di bawah harga normal.",
  );
});

test("validasiFlashSale: kuota total harus bulat positif", () => {
  assert.equal(
    validasiFlashSale({ ...buatBaru, quotaTotal: 0 }),
    "Kuota total harus bilangan bulat lebih dari 0.",
  );
});

test("validasiFlashSale: ubah tidak boleh ganti produk", () => {
  assert.equal(
    validasiFlashSale({
      ...buatBaru,
      isEdit: true,
      productId: "prod-2",
      productIdLama: "prod-1",
    }),
    "Produk flash sale tidak boleh diganti; hapus lalu buat baru.",
  );
});

test("validasiFlashSale: ubah memeriksa sisa kuota", () => {
  assert.equal(
    validasiFlashSale({
      ...buatBaru,
      isEdit: true,
      productIdLama: "prod-1",
      quotaLeft: 25,
    }),
    "Sisa kuota harus 0 sampai kuota total.",
  );
  assert.equal(
    validasiFlashSale({
      ...buatBaru,
      isEdit: true,
      productIdLama: "prod-1",
      quotaLeft: 5,
    }),
    null,
  );
});

// ---------- hitung driver ----------

test("hitungDriverAkun: menghitung akun driver saja, bukan roster", () => {
  const accounts = [
    { role: "buyer" },
    { role: "driver" },
    { role: "driver" },
    { role: "merchant" },
    { role: "admin" },
    { role: "driver" },
  ];
  assert.equal(hitungDriverAkun(accounts), 3);
  assert.equal(hitungDriverAkun([]), 0);
});

test("hitungDriverOnline: menghitung entri roster yang isOnline true", () => {
  const roster = [
    { isOnline: true },
    { isOnline: false },
    { isOnline: true },
    {},
  ];
  assert.equal(hitungDriverOnline(roster), 2);
  assert.equal(hitungDriverOnline([]), 0);
});

test("hitungDriverDokumenPending: menghitung driver berbeda dengan dokumen pending", () => {
  // Satu driver dengan 2 dokumen pending tetap dihitung 1.
  const docs = [
    { driverId: "driver-4", status: "pending" },
    { driverId: "driver-4", status: "pending" },
    { driverId: "driver-7", status: "approved" },
    { driverId: "driver-9", status: "pending" },
    { driverId: "driver-9", status: "rejected" },
  ];
  assert.equal(hitungDriverDokumenPending(docs), 2);
  assert.equal(hitungDriverDokumenPending([]), 0);
  assert.equal(
    hitungDriverDokumenPending([{ driverId: "driver-4", status: "approved" }]),
    0,
  );
});

// ---------- payout manual ----------

test("payoutManualLayak: pesanan selesai + lunas + belum dikredit boleh dicairkan", () => {
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "paid", payoutMerchantCredited: false },
      "merchant",
    ),
    true,
  );
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "cod", payoutMerchantCredited: false },
      "merchant",
    ),
    true,
  );
  assert.equal(
    payoutManualLayak(
      {
        status: "completed",
        paymentState: "paid",
        payoutDriverCredited: false,
        driverId: "user-driver-1",
      },
      "driver",
    ),
    true,
  );
});

test("payoutManualLayak: belum selesai / belum bayar / sudah dikredit tidak layak", () => {
  assert.equal(
    payoutManualLayak(
      { status: "in_transit", paymentState: "paid", payoutMerchantCredited: false },
      "merchant",
    ),
    false,
  );
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "pending", payoutMerchantCredited: false },
      "merchant",
    ),
    false,
  );
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "paid", payoutMerchantCredited: true },
      "merchant",
    ),
    false,
  );
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "paid", payoutDriverCredited: true, driverId: "d1" },
      "driver",
    ),
    false,
  );
});

test("payoutManualLayak: driver wajib punya driverId", () => {
  assert.equal(
    payoutManualLayak(
      { status: "completed", paymentState: "paid", payoutDriverCredited: false },
      "driver",
    ),
    false,
  );
});
