import { test } from "node:test";
import assert from "node:assert/strict";
import { labelStatusToko } from "./orderLabels";

// FIX 9: pesanan lunas tampil "Menunggu konfirmasi", bukan "Menunggu bayar".

test("FIX 9: pending + lunas/COD = Menunggu konfirmasi", () => {
  assert.equal(labelStatusToko("pending", "paid"), "Menunggu konfirmasi");
  assert.equal(labelStatusToko("pending", "cod"), "Menunggu konfirmasi");
});

test("FIX 9: pending + belum bayar tetap Menunggu bayar", () => {
  assert.equal(labelStatusToko("pending", "pending"), "Menunggu bayar");
  assert.equal(labelStatusToko("pending", ""), "Menunggu bayar");
});

test("FIX 9: status lain tidak berubah", () => {
  assert.equal(labelStatusToko("kitchen_preparing", "paid"), "Disiapkan");
  assert.equal(labelStatusToko("in_transit", "paid"), "Diantar");
  assert.equal(labelStatusToko("completed", "paid"), "Selesai");
  assert.equal(labelStatusToko("cancelled", "paid"), "Dibatalkan");
  assert.equal(labelStatusToko("status_tak_dikenal", "paid"), "status_tak_dikenal");
});
