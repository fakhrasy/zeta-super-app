import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  calculateFare,
  formatRupiah,
  validateBooking,
  generateBookingCode,
  applyPromoCode,
  slotAfterStoreVoucher,
  slotAfterPlatformCode,
  EMPTY_DISCOUNT_SLOT,
  JAKARTA_LOCATIONS,
  locationToCatalogCity,
} from './pricing.ts';

test('calculateDistanceKm returns positive distance with road factor', () => {
  const sudirman = JAKARTA_LOCATIONS.find((l) => l.id === 'sudirman')!;
  const monas = JAKARTA_LOCATIONS.find((l) => l.id === 'monas')!;
  const dist = calculateDistanceKm(sudirman.lat, sudirman.lng, monas.lat, monas.lng);
  
  assert.ok(dist >= 1.0, 'Distance must be at least 1.0 km');
  assert.ok(dist <= 15.0, 'Sudirman to Monas should be reasonable (< 15 km in Jakarta)');
});

test('calculateFare computes correct pricing for ZetaRide and ZetaCar', () => {
  // ZetaRide: 2 km base is Rp 9.000
  assert.equal(calculateFare('ride', 2), 9000);
  // 4 km ride: 9.000 + (2 * 2.500) = 14.000
  assert.equal(calculateFare('ride', 4), 14000);

  // ZetaCar: 2 km base is Rp 18.000
  assert.equal(calculateFare('car', 2), 18000);
  // 5 km car: 18.000 + (3 * 5.000) = 33.000
  assert.equal(calculateFare('car', 5), 33000);
});

test('calculateFare computes correct pricing for ZetaCar XL', () => {
  // ZetaCar XL: 2 km base is Rp 27.000
  assert.equal(calculateFare('car', 2, 1, 'xl'), 27000);
  // 6.2 km XL: 27.000 + (4.2 * 7.500) = 58.500
  assert.equal(calculateFare('car', 6.2, 1, 'xl'), 58500);
  // Standard tetap sama tanpa argumen kelas
  assert.equal(calculateFare('car', 5), 33000);
  assert.equal(calculateFare('car', 5, 1, 'standard'), 33000);
});

test('calculateFare computes correct pricing for ZetaFood and ZetaSend', () => {
  // ZetaFood: 3 km is flat 8.000
  assert.equal(calculateFare('food', 3), 8000);
  // 5 km: 8.000 + (2 * 2.000) = 12.000
  assert.equal(calculateFare('food', 5), 12000);

  // ZetaSend: 3 km, 1 kg is 10.000
  assert.equal(calculateFare('send', 3, 1), 10000);
  // 5 km, 3 kg: 10.000 + (2 * 2.500) + (2 * 2.000) = 19.000
  assert.equal(calculateFare('send', 5, 3), 19000);
});

test('formatRupiah formats currency with dots correctly', () => {
  assert.equal(formatRupiah(15000), 'Rp 15.000');
  assert.equal(formatRupiah(1250500), 'Rp 1.250.500');
  assert.equal(formatRupiah(0), 'Rp 0');
});

test('validateBooking validates empty and identical locations', () => {
  assert.equal(validateBooking('', 'monas').valid, false);
  assert.equal(validateBooking('sudirman', '').valid, false);
  assert.equal(validateBooking('sudirman', 'sudirman').valid, false);
  assert.equal(validateBooking('sudirman', 'monas').valid, true);
});

test('generateBookingCode creates valid prefix and length', () => {
  const code = generateBookingCode('RIDE');
  assert.ok(code.startsWith('RIDE-'));
  assert.ok(code.length >= 12);
});

test('applyPromoCode validates coupons and calculates discounts', () => {
  const res1 = applyPromoCode('ZETAPROMO', 25000);
  assert.equal(res1.valid, true);
  assert.equal(res1.discountAmount, 10000);

  const res2 = applyPromoCode('DISKON50', 20000);
  assert.equal(res2.valid, true);
  assert.equal(res2.discountAmount, 10000);

  const resInvalid = applyPromoCode('KODEPALSU', 20000);
  assert.equal(resInvalid.valid, false);
  assert.equal(resInvalid.discountAmount, 0);
});

test('applyPromoCode rejects store voucher codes (platform path only)', () => {
  // Kode voucher toko (mis. MADUHEMAT) TIDAK dikenali jalur kode platform —
  // penyelesaiannya harus lewat findStoreVoucherByCode dulu (CartDrawer).
  const res = applyPromoCode('MADUHEMAT', 205000);
  assert.equal(res.valid, false);
  assert.equal(res.discountAmount, 0);
  assert.equal(
    res.message,
    'Kode promo tidak ditemukan atau sudah tidak berlaku',
  );
});

test('discount slot: store voucher clears platform code (one discount)', () => {
  const afterPlatform = slotAfterPlatformCode(EMPTY_DISCOUNT_SLOT, 'ZETAPROMO');
  assert.deepEqual(afterPlatform, {
    platformCode: 'ZETAPROMO',
    storeVoucherId: null,
  });
  // Ketik kode toko saat ZETAPROMO terpasang: platform lepas, toko terpilih.
  const afterStore = slotAfterStoreVoucher(afterPlatform, 'vch-madu');
  assert.deepEqual(afterStore, {
    platformCode: null,
    storeVoucherId: 'vch-madu',
  });
});

test('discount slot: platform code clears store voucher', () => {
  const afterStore = slotAfterStoreVoucher(EMPTY_DISCOUNT_SLOT, 'vch-madu');
  assert.deepEqual(afterStore, {
    platformCode: null,
    storeVoucherId: 'vch-madu',
  });
  // Pilih ZETAPROMO saat voucher toko terpilih: toko lepas.
  const afterPlatform = slotAfterPlatformCode(afterStore, 'DISKON50');
  assert.deepEqual(afterPlatform, {
    platformCode: 'DISKON50',
    storeVoucherId: null,
  });
});

test('discount slot: same store voucher twice stays one discount', () => {
  // Ketik kode yang sama dua kali, atau ketik lalu pilih dari daftar:
  // slot tidak berubah — tetap satu voucherId, tidak pernah dobel.
  const once = slotAfterStoreVoucher(EMPTY_DISCOUNT_SLOT, 'vch-madu');
  const twice = slotAfterStoreVoucher(once, 'vch-madu');
  assert.deepEqual(twice, once);
  assert.equal(twice.storeVoucherId, 'vch-madu');
  assert.equal(twice.platformCode, null);
});

test('discount slot: chained transitions keep exactly one discount', () => {
  // Rantai: platform -> toko -> platform -> toko. Di setiap langkah hanya
  // satu slot yang terisi — tidak pernah dua diskon sekaligus.
  let slot = EMPTY_DISCOUNT_SLOT;
  slot = slotAfterPlatformCode(slot, 'ZETAPROMO');
  assert.deepEqual(slot, { platformCode: 'ZETAPROMO', storeVoucherId: null });
  slot = slotAfterStoreVoucher(slot, 'vch-madu');
  assert.deepEqual(slot, { platformCode: null, storeVoucherId: 'vch-madu' });
  slot = slotAfterPlatformCode(slot, 'DISKON50');
  assert.deepEqual(slot, { platformCode: 'DISKON50', storeVoucherId: null });
  slot = slotAfterStoreVoucher(slot, 'vch-madu');
  assert.deepEqual(slot, { platformCode: null, storeVoucherId: 'vch-madu' });
});

test('lokasi header dipetakan ke kota katalog', () => {
  assert.equal(locationToCatalogCity('Stasiun Sudirman'), 'Jakarta Pusat');
  assert.equal(locationToCatalogCity('Monumen Nasional (Monas)'), 'Jakarta Pusat');
  assert.equal(locationToCatalogCity('Grand Indonesia Mall'), 'Jakarta Pusat');
  assert.equal(locationToCatalogCity('Blok M Hub'), 'Jakarta Selatan');
  assert.equal(locationToCatalogCity('Kuningan City'), 'Jakarta Selatan');
  assert.equal(locationToCatalogCity('Tebet Eco Park'), 'Jakarta Selatan');
  assert.equal(locationToCatalogCity('Menteng, Jakarta Pusat'), 'Jakarta Pusat');
  assert.equal(locationToCatalogCity('Lokasi Tak Dikenal'), 'Semua');
});
