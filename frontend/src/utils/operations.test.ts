import { test } from "node:test";
import assert from "node:assert/strict";
import { ownsOrder, decideOrder, voucherDiscount, findStoreVoucherByCode } from "./operations";
import type { Voucher } from "./operations";
import {
  INITIAL_DEMO_ACCOUNTS,
  toUserProfile,
  editAccount,
  saveStoredAccounts,
  saveActiveSession,
  getActiveSession,
  getStoredAccounts,
  loginWithCredentials,
} from "./auth";
import type { UnifiedOrder } from "../types";
const buyer = toUserProfile(INITIAL_DEMO_ACCOUNTS[0]),
  merchant = toUserProfile(INITIAL_DEMO_ACCOUNTS[1]),
  driver = toUserProfile(INITIAL_DEMO_ACCOUNTS[2]),
  admin = toUserProfile(INITIAL_DEMO_ACCOUNTS[3]);
const order: UnifiedOrder = {
  id: "test-order",
  code: "QA-1",
  customerId: buyer.id,
  customerName: buyer.name,
  customerPhone: buyer.phone,
  storeIds: ["resto-1"],
  type: "food",
  title: "QA",
  pickupLocation: "Toko",
  destinationLocation: "Rumah",
  distanceKm: 2,
  fare: 50000,
  status: "pending",
  paymentState: "paid",
  createdAt: new Date().toISOString(),
};
test("order data is scoped to buyer and merchant, with absolute admin access", () => {
  assert.equal(ownsOrder(buyer, order), true);
  assert.equal(ownsOrder(merchant, order), true);
  assert.equal(
    ownsOrder({ ...merchant, id: "other", storeId: "other" }, order),
    false,
  );
  assert.equal(ownsOrder({ ...buyer, id: "other" }, order), false);
  assert.equal(
    ownsOrder(admin, { ...order, customerId: "other", storeIds: ["other"] }),
    true,
  );
});
test("all participants accept/reject; driver offer rejection does not cancel customer order", () => {
  for (const u of [buyer, merchant, driver, admin])
    assert.equal(decideOrder(order, u, true).decisions?.[u.id], "accepted");
  assert.equal(decideOrder(order, buyer, false).status, "cancelled");
  assert.equal(decideOrder(order, merchant, false).status, "cancelled");
  const rejected = decideOrder(order, driver, false);
  assert.equal(rejected.status, "pending");
  assert.equal(rejected.decisions?.[driver.id], "rejected");
  const assigned = decideOrder(order, driver, true);
  assert.equal(assigned.driverId, driver.id);
  assert.equal(decideOrder(assigned, driver, false).status, "cancelled");
});
test("merchant accepting a paid market order confirms it (seller_confirmed)", () => {
  const marketOrder: UnifiedOrder = {
    ...order,
    type: "market",
    storeIds: [merchant.storeId || "store-1"],
  };
  const confirmed = decideOrder(
    { ...marketOrder, storeIds: [merchant.storeId || merchant.id] },
    { ...merchant, storeId: (marketOrder.storeIds as string[])[0] },
    true,
  );
  assert.equal(confirmed.status, "seller_confirmed");
  assert.equal(
    decideOrder({ ...marketOrder, type: "food" }, merchant, true).status,
    "kitchen_preparing",
  );
  // Admin melihat panel yang sama dan server membebaskannya mengikuti
  // tabel transisi, jadi konfirmasi market oleh admin juga berlaku.
  assert.equal(decideOrder(marketOrder, admin, true).status, "seller_confirmed");
});
test("unpaid, completed, or foreign orders cannot be accepted", () => {
  assert.throws(() =>
    decideOrder({ ...order, paymentState: "pending" }, buyer, true),
  );
  assert.throws(() =>
    decideOrder({ ...order, status: "completed" }, buyer, false),
  );
  assert.throws(() => decideOrder(order, { ...buyer, id: "outsider" }, true));
});
test("voucher eligibility checks saved, used, expiry, scope, minimum, and discount cap", () => {
  const v = {
    id: "v",
    code: "FOOD",
    storeId: "resto-1",
    amount: 10000,
    minimum: 20000,
    expires: "2099-01-01",
    savedBy: [buyer.id],
    usedBy: [],
  };
  assert.equal(voucherDiscount(v, buyer.id, ["resto-1"], 50000), 10000);
  for (const bad of [
    { ...v, savedBy: [] },
    { ...v, usedBy: [buyer.id] },
    { ...v, expires: "2000-01-01" },
    { ...v, minimum: 60000 },
    { ...v, disabled: true },
  ])
    assert.equal(voucherDiscount(bad, buyer.id, ["resto-1"], 50000), 0);
  assert.equal(voucherDiscount(v, buyer.id, ["resto-1", "other"], 50000), 0);
  assert.equal(
    voucherDiscount(
      { ...v, storeId: undefined, amount: 90000 },
      buyer.id,
      ["other"],
      50000,
    ),
    50000,
  );
});
import { settleOrder } from "./operations";
test("QRIS and bank settle once; repeated confirmation never discounts twice", () => {
  for (const method of ["qris", "transfer"] as const) {
    const pending = { ...order, paymentState: "pending" as const };
    const v = {
      id: "v",
      code: "QA",
      amount: 5000,
      minimum: 0,
      expires: "2099-01-01",
      savedBy: [buyer.id],
      usedBy: [],
    };
    const paid = settleOrder(pending, buyer, method, v);
    assert.equal(paid.fare, 45000);
    assert.equal(paid.paymentState, "paid");
    assert.equal(paid.paymentMethod, method);
    assert.deepEqual(settleOrder(paid, buyer, method, v), paid);
  }
});
test("cancelled or foreign orders cannot be paid; admin can pay another buyer order", () => {
  assert.throws(() =>
    settleOrder(
      { ...order, status: "cancelled", paymentState: "pending" },
      buyer,
      "qris",
    ),
  );
  assert.throws(() =>
    settleOrder(
      { ...order, paymentState: "pending" },
      { ...buyer, id: "other" },
      "transfer",
    ),
  );
  assert.equal(
    settleOrder({ ...order, paymentState: "pending" }, admin, "transfer")
      .paymentState,
    "paid",
  );
});


const storeVouchers: Voucher[] = [
  {
    id: "vch-madu",
    code: "MADUHEMAT",
    storeId: "seller-madu",
    amount: 10000,
    minimum: 0,
    expires: "2099-11-21",
    savedBy: [],
    usedBy: [],
  },
  {
    id: "vch-global",
    code: "HEMATSEMUA",
    amount: 5000,
    minimum: 50000,
    expires: "2099-12-31",
    savedBy: ["buyer-1"],
    usedBy: [],
  },
  {
    id: "vch-expired",
    code: "KADALUARSA",
    amount: 20000,
    minimum: 0,
    expires: "2000-01-01",
    savedBy: [],
    usedBy: [],
  },
  {
    id: "vch-used",
    code: "SUDAHDIPAKAI",
    amount: 15000,
    minimum: 0,
    expires: "2099-12-31",
    savedBy: ["buyer-1"],
    usedBy: ["buyer-1"],
  },
  {
    id: "vch-min",
    code: "MINBESAR",
    amount: 20000,
    minimum: 500000,
    expires: "2099-12-31",
    savedBy: [],
    usedBy: [],
  },
  {
    id: "vch-other-store",
    code: "TOKOLAIN",
    storeId: "seller-lain",
    amount: 8000,
    minimum: 0,
    expires: "2099-12-31",
    savedBy: [],
    usedBy: [],
  },
];
const NOW = Date.parse("2026-11-19T00:00:00Z");

test("findStoreVoucherByCode resolves typed store code case-insensitively", () => {
  const v = findStoreVoucherByCode(
    storeVouchers,
    "maduhemat",
    "buyer-1",
    ["seller-madu"],
    205000,
    NOW,
  );
  assert.equal(v?.id, "vch-madu");
});

test("findStoreVoucherByCode resolves unsaved vouchers (typing auto-saves)", () => {
  // MADUHEMAT belum tersimpan (savedBy kosong) tapi tetap ditemukan —
  // mengetik kode yang valid otomatis menyimpan voucher untuk pembeli.
  const v = findStoreVoucherByCode(
    storeVouchers,
    "MADUHEMAT",
    "buyer-1",
    ["seller-madu"],
    205000,
    NOW,
  );
  assert.equal(v?.id, "vch-madu");
  // voucherDiscount yang sama MENOLAK voucher belum tersimpan — bedakan:
  assert.equal(
    voucherDiscount(v!, "buyer-1", ["seller-madu"], 205000, NOW),
    0,
  );
});

test("findStoreVoucherByCode returns null for unknown codes", () => {
  assert.equal(
    findStoreVoucherByCode(
      storeVouchers,
      "SALAH123",
      "buyer-1",
      ["seller-madu"],
      205000,
      NOW,
    ),
    null,
  );
  assert.equal(
    findStoreVoucherByCode(storeVouchers, "  ", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
});

test("findStoreVoucherByCode rejects expired, used, below-minimum, wrong-store", () => {
  assert.equal(
    findStoreVoucherByCode(storeVouchers, "KADALUARSA", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
  assert.equal(
    findStoreVoucherByCode(storeVouchers, "SUDAHDIPAKAI", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
  assert.equal(
    findStoreVoucherByCode(storeVouchers, "MINBESAR", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
  assert.equal(
    findStoreVoucherByCode(storeVouchers, "TOKOLAIN", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
});

test("findStoreVoucherByCode rejects disabled vouchers", () => {
  const nonaktif: Voucher[] = [
    {
      id: "vch-off",
      code: "MATI",
      storeId: "seller-madu",
      amount: 10000,
      minimum: 0,
      expires: "2099-11-21",
      savedBy: [],
      usedBy: [],
      disabled: true,
    },
  ];
  assert.equal(
    findStoreVoucherByCode(nonaktif, "MATI", "buyer-1", ["seller-madu"], 205000, NOW),
    null,
  );
});

test("findStoreVoucherByCode accepts global vouchers for multi-store carts", () => {
  const v = findStoreVoucherByCode(
    storeVouchers,
    "HEMATSEMUA",
    "buyer-1",
    ["seller-madu", "seller-lain"],
    205000,
    NOW,
  );
  assert.equal(v?.id, "vch-global");
});

// ---------- FIX 6: retur terlihat + pesan lagi ----------

import {
  returTerlihat,
  buatPesananUlang,
  produkWishlist,
  wishlistMilik,
  cariOrderTerbaru,
} from "./operations";
import type { MarketProduct, ReturnCase } from "../types";

const returSaya: ReturnCase = {
  id: "ret-1",
  orderId: "test-order",
  buyerId: buyer.id,
  sellerId: "resto-1",
  reason: "Barang rusak/cacat",
  description: "Pecah saat sampai",
  status: "open",
  refundAmount: 50000,
  createdAt: new Date().toISOString(),
};
const returOrangLain: ReturnCase = {
  ...returSaya,
  id: "ret-2",
  orderId: "order-lain",
  buyerId: "user-buyer-lain",
  sellerId: "toko-2",
};

test("FIX 6: pembeli melihat retur yang ia ajukan, bukan retur pembeli lain", () => {
  const terlihat = returTerlihat([returSaya, returOrangLain], buyer, false);
  assert.deepEqual(terlihat.map((r) => r.id), ["ret-1"]);
});

test("FIX 6: merchant melihat retur tokonya; admin melihat semua", () => {
  assert.deepEqual(
    returTerlihat([returSaya, returOrangLain], merchant, false).map((r) => r.id),
    ["ret-1"],
  );
  assert.deepEqual(
    returTerlihat([returSaya, returOrangLain], buyer, true).map((r) => r.id),
    ["ret-1", "ret-2"],
  );
});

test("FIX 6: pesan lagi membuat pesanan baru yang valid", () => {
  const lama: UnifiedOrder = {
    ...order,
    status: "completed",
    review: { rating: 5, comment: "Enak", submittedAt: new Date().toISOString() },
    checkout: { shippingType: "reguler", promoCode: "VERIF10" },
  };
  const baru = buatPesananUlang(lama, buyer);
  assert.notEqual(baru.id, lama.id);
  assert.notEqual(baru.code, lama.code);
  assert.equal(baru.status, "pending");
  assert.equal(baru.review, undefined);
  assert.equal(baru.checkout?.promoCode, undefined);
  assert.equal(baru.customerId, buyer.id);
  // item & harga ikut tersalin
  assert.equal(baru.fare, lama.fare);
  assert.deepEqual(baru.storeIds, lama.storeIds);
});

// ---------- FIX 7: wishlist ----------

const katalog: MarketProduct[] = [
  { id: "prod-1", sellerId: "toko-1", sellerName: "Toko A", name: "Kopi", description: "", price: 78000, stock: 5, category: "Minuman", rating: 5, salesCount: 10, imageUrl: "https://contoh.test/kopi.jpg" },
  { id: "prod-2", sellerId: "toko-1", sellerName: "Toko A", name: "Teh", description: "", price: 20000, stock: 0, category: "Minuman", rating: 4, salesCount: 3 },
];

test("FIX 7: wishlist memetakan id favorit ke produk (duplikat & id hilang dilewati)", () => {
  assert.deepEqual(
    produkWishlist(katalog, ["prod-1", "prod-2", "prod-1", "prod-hilang"]).map((p) => p.id),
    ["prod-1", "prod-2"],
  );
  assert.deepEqual(produkWishlist(katalog, []), []);
});

test("FIX 7: pembeli tidak pernah melihat wishlist pembeli lain", () => {
  const peta = { [buyer.id]: ["prod-1"], "user-buyer-lain": ["prod-2"] };
  assert.deepEqual(wishlistMilik(peta, buyer.id), ["prod-1"]);
  assert.deepEqual(produkWishlist(katalog, wishlistMilik(peta, buyer.id)).map((p) => p.id), ["prod-1"]);
  assert.deepEqual(wishlistMilik(peta, "user-tak-ada"), []);
});

// ---------- FIX 10: order terbaru dari data live ----------

test("FIX 10: panel detail memakai order terbaru, bukan snapshot lama", () => {
  const lama = { id: "o-1", status: "pending" };
  const baru = { id: "o-1", status: "completed" };
  const lain = { id: "o-2", status: "pending" };
  // data live hanya berisi versi baru — panel harus menampilkan completed
  assert.equal(cariOrderTerbaru([baru, lain], "o-1")?.status, "completed");
  assert.equal(cariOrderTerbaru([baru, lain], "o-2")?.status, "pending");
  assert.equal(cariOrderTerbaru([baru, lain], "o-tak-ada"), null);
  assert.equal(cariOrderTerbaru([baru, lain], null), null);
  void lama;
});
