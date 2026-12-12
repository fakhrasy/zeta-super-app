import test from 'node:test';
import assert from 'node:assert/strict';
import { addCartProduct, updateCartQuantity, keepUnpurchasedItems } from './cart.ts';
import { INITIAL_MARKET_PRODUCTS } from '../data/mockData.ts';

test('adding the same product merges quantities and respects stock', () => {
  const product = { ...INITIAL_MARKET_PRODUCTS[0], stock: 3 };
  const cart = addCartProduct(addCartProduct([], product, 2), product, 5);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);
  assert.equal(cart[0].selected, true);
});
test('unavailable products and invalid quantities cannot enter the cart', () => {
  assert.deepEqual(addCartProduct([], { ...INITIAL_MARKET_PRODUCTS[0], stock: 0 }), []);
  assert.deepEqual(addCartProduct([], INITIAL_MARKET_PRODUCTS[0], NaN), []);
});
test('checkout preserves only unselected items', () => {
  const first = addCartProduct([], INITIAL_MARKET_PRODUCTS[0]);
  const items = [...first, { product: INITIAL_MARKET_PRODUCTS[1], quantity: 2, selected: false }];
  assert.deepEqual(keepUnpurchasedItems(items), [items[1]]);
});
test('quantity updates respect stock and zero removes the product', () => {
  const product = { ...INITIAL_MARKET_PRODUCTS[0], stock: 4 };
  const cart = addCartProduct([], product);
  assert.equal(updateCartQuantity(cart, product.id, 99)[0].quantity, 4);
  assert.deepEqual(updateCartQuantity(cart, product.id, 0), []);
});

/* Varian paket (8 Des 2026): baris terpisah per varian, stok dihitung pcs */
test('varian yang sama digabung, varian berbeda jadi baris terpisah', () => {
  const product = INITIAL_MARKET_PRODUCTS[0]; // harga 78000, stok 35
  let cart = addCartProduct([], product, 1, 'Paket Hemat (2x)');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].variant, 'Paket Hemat (2x)');
  assert.equal(cart[0].quantity, 1);
  cart = addCartProduct(cart, product, 2, 'Paket Hemat (2x)');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 3);
  cart = addCartProduct(cart, product, 1, 'Gift Box Spesial');
  assert.equal(cart.length, 2);
  assert.equal(cart[1].variant, 'Gift Box Spesial');
  cart = addCartProduct(cart, product, 1);
  assert.equal(cart.length, 3);
  assert.equal(cart[2].variant, 'Paket Reguler');
});
test('jumlah Hemat dibatasi stok pcs (2 pcs per paket)', () => {
  const product = INITIAL_MARKET_PRODUCTS[0]; // stok 35 pcs
  const cart = addCartProduct([], product, 99, 'Paket Hemat (2x)');
  assert.equal(cart[0].quantity, 17); // 34 pcs
  assert.deepEqual(addCartProduct([], { ...product, stock: 1 }, 1, 'Paket Hemat (2x)'), []);
});
test('update jumlah memakai kunci baris dan tidak merusak baris lain', () => {
  const product = INITIAL_MARKET_PRODUCTS[0]; // stok 35 pcs
  let cart = addCartProduct([], product, 1, 'Paket Hemat (2x)');
  cart = addCartProduct(cart, product, 2, 'Paket Reguler');
  // Kunci baris Hemat: batas 17 paket; kunci lama tidak cocok bila dua baris
  assert.equal(updateCartQuantity(cart, 'prod-1|Paket Hemat (2x)|', 99)[0].quantity, 17);
  assert.equal(updateCartQuantity(cart, 'prod-1|Paket Hemat (2x)|', 99)[1].quantity, 2);
  assert.deepEqual(updateCartQuantity(cart, 'prod-1', 1), cart);
  // Hapus baris Hemat lewat kunci baris, baris Reguler tetap ada
  const rest = updateCartQuantity(cart, 'prod-1|Paket Hemat (2x)|', 0);
  assert.equal(rest.length, 1);
  assert.equal(rest[0].variant, 'Paket Reguler');
});

/* v2.6 — pemisahan pesanan multi-toko */
import {
  FREE_SHIPPING_MIN,
  groupSelectedCartByStore,
  selectedStoreCount,
  storeShippingFee,
  findCheckoutGroup,
  groupOrdersForDisplay,
  getOrderGroupInfo,
  paymentRemainingMs,
  formatPaymentCountdown,
} from './cart.ts';
import type { UnifiedOrder } from '../types/index.ts';

const storeA = { ...INITIAL_MARKET_PRODUCTS[0], id: 'p-a', sellerId: 'store-a', sellerName: 'Toko A', price: 20000, stock: 10 };
const storeB = { ...INITIAL_MARKET_PRODUCTS[1], id: 'p-b', sellerId: 'store-b', sellerName: 'Toko B', price: 15000, stock: 10 };

test('ongkir per toko: diskon Rp12.000 bila subtotal >= 30000 (reguler jadi gratis, instant jadi 8000)', () => {
  assert.equal(storeShippingFee(29999, 'reguler'), 12000);
  assert.equal(storeShippingFee(29999, 'instant'), 20000);
  assert.equal(storeShippingFee(FREE_SHIPPING_MIN, 'reguler'), 0);
  assert.equal(storeShippingFee(FREE_SHIPPING_MIN, 'instant'), 8000);
  assert.equal(storeShippingFee(0, 'reguler'), 0);
  assert.equal(storeShippingFee(0, 'instant'), 0);
});

test('pengelompokan per toko: subtotal + ongkir tiap toko, total keranjang = jumlah total toko', () => {
  const items = [
    ...addCartProduct([], storeA, 1), // 20000 -> ongkir 12000
    ...addCartProduct([], storeB, 2), // 30000 -> gratis ongkir
  ];
  const groups = groupSelectedCartByStore(items, 'reguler');
  assert.equal(groups.length, 2);
  assert.equal(groups[0].subtotal, 20000);
  assert.equal(groups[0].shippingFee, 12000);
  assert.equal(groups[0].freeShipping, false);
  assert.equal(groups[1].subtotal, 30000);
  assert.equal(groups[1].shippingFee, 0);
  assert.equal(groups[1].freeShipping, true);
  // Jumlah total per toko sama dengan subtotal + total ongkir: tidak ada ongkir ganda.
  const cartTotal = groups.reduce((s, g) => s + g.total, 0);
  assert.equal(cartTotal, 20000 + 12000 + 30000);
  assert.equal(selectedStoreCount(items), 2);
});

test('pengelompokan instant: toko >= 30000 bayar ongkir 8000, bukan gratis', () => {
  const items = [
    ...addCartProduct([], storeA, 1), // 20000 -> ongkir instant 20000
    ...addCartProduct([], storeB, 2), // 30000 -> ongkir instant 8000
  ];
  const groups = groupSelectedCartByStore(items, 'instant');
  assert.equal(groups[0].shippingFee, 20000);
  assert.equal(groups[0].freeShipping, false);
  assert.equal(groups[1].shippingFee, 8000);
  assert.equal(groups[1].freeShipping, false);
  assert.equal(groups.reduce((s, g) => s + g.total, 0), 20000 + 20000 + 30000 + 8000);
});

test('item yang tidak terpilih tidak masuk hitungan per toko', () => {
  const items = [
    { product: storeA, quantity: 1, selected: true },
    { product: storeB, quantity: 1, selected: false },
  ];
  const groups = groupSelectedCartByStore(items, 'reguler');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].sellerId, 'store-a');
  assert.equal(selectedStoreCount(items), 1);
});

test('satu toko berperilaku seperti sebelumnya: ongkir tunggal, tanpa grup', () => {
  const items = addCartProduct([], storeA, 2); // 40000 -> instant diskon ongkir jadi 8000
  const groups = groupSelectedCartByStore(items, 'instant');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].shippingFee, 8000);
  assert.equal(groups[0].total, 48000);
});

const baseOrder = (over: Partial<UnifiedOrder>): UnifiedOrder => ({
  id: 'ord-1',
  code: 'MKT-20261107-0001',
  type: 'market',
  title: '1 Produk Belanja',
  pickupLocation: 'Toko A',
  destinationLocation: 'Jl. Kebon Sirih',
  distanceKm: 0,
  fare: 32000,
  status: 'pending',
  createdAt: new Date().toISOString(),
  customerName: 'Fakhri Rasyid',
  customerPhone: '0812-4411-9022',
  ...over,
});

test('findCheckoutGroup mengembalikan semua saudara segrup terurut groupIndex', () => {
  const siblings = [
    baseOrder({ id: 'ord-2', code: 'MKT-20261107-0002', groupId: 'grp-1', groupIndex: 2, groupCount: 2, fare: 45000 }),
    baseOrder({ id: 'ord-1', code: 'MKT-20261107-0001', groupId: 'grp-1', groupIndex: 1, groupCount: 2, fare: 32000 }),
  ];
  assert.deepEqual(findCheckoutGroup(siblings, 'MKT-20261107-0001').map((o) => o.id), ['ord-1', 'ord-2']);
  assert.deepEqual(findCheckoutGroup(siblings, 'MKT-20261107-0002').map((o) => o.id), ['ord-1', 'ord-2']);
});

test('findCheckoutGroup pesanan satu toko mengembalikan pesanan itu sendiri', () => {
  const single = [baseOrder({})];
  assert.deepEqual(findCheckoutGroup(single, 'MKT-20261107-0001').map((o) => o.id), ['ord-1']);
  assert.deepEqual(findCheckoutGroup(single, 'KODE-TIDAK-ADA'), []);
  assert.deepEqual(findCheckoutGroup(undefined, 'MKT-20261107-0001'), []);
});

test('groupOrdersForDisplay mengelompokkan saudara segrup, pesanan lain tetap sendiri', () => {
  const orders = [
    baseOrder({ id: 'ord-1', groupId: 'grp-1', groupIndex: 1, groupCount: 2, fare: 32000 }),
    baseOrder({ id: 'ord-2', groupId: 'grp-1', groupIndex: 2, groupCount: 2, fare: 45000 }),
    baseOrder({ id: 'ord-3', code: 'MKT-20261107-0003', fare: 10000 }),
  ];
  const groups = groupOrdersForDisplay(orders);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].kind, 'group');
  if (groups[0].kind === 'group') {
    assert.equal(groups[0].orders.length, 2);
    assert.equal(groups[0].totalFare, 77000);
  }
  assert.equal(groups[1].kind, 'single');
});

test('getOrderGroupInfo memberi label 1 dari 2 dan total grup', () => {
  const orders = [
    baseOrder({ id: 'ord-1', groupId: 'grp-1', groupIndex: 1, groupCount: 2, fare: 32000 }),
    baseOrder({ id: 'ord-2', groupId: 'grp-1', groupIndex: 2, groupCount: 2, fare: 45000 }),
  ];
  assert.deepEqual(getOrderGroupInfo(orders, orders[0]), { groupIndex: 1, groupCount: 2, groupTotal: 77000 });
  assert.equal(getOrderGroupInfo(orders, baseOrder({ id: 'ord-9' })), null);
});

test('hitung mundur bayar 30 menit dari createdAt', () => {
  const now = Date.now();
  const order = baseOrder({ createdAt: new Date(now - 60_000).toISOString() });
  assert.equal(paymentRemainingMs(order, now), 29 * 60_000);
  assert.equal(formatPaymentCountdown(29 * 60_000 + 30_000), '29:30');
  assert.equal(formatPaymentCountdown(0), 'Habis');
  assert.equal(formatPaymentCountdown(-1000), 'Habis');
  assert.equal(paymentRemainingMs(baseOrder({ createdAt: 'bukan-tanggal' }), now), 0);
});
