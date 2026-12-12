import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRODUCT_VARIANTS,
  cartLineKey,
  lineKeyMatches,
  normalizeVariant,
  variantMaxUnits,
  variantPcsPerUnit,
  variantSavingPerUnit,
  variantUnitPrice,
} from './variants.ts';
import type { CartItem } from '../types/index.ts';

const price = 48000; // Kopi Tubruk Robusta Lampung 250g

test('aturan harga varian yang disetujui pemilik (8 Des 2026)', () => {
  assert.equal(variantUnitPrice(price, 'Paket Reguler'), 48000);
  assert.equal(variantUnitPrice(price, 'Paket Hemat (2x)'), 86400); // 2×48000×0,9
  assert.equal(variantUnitPrice(price, 'Gift Box Spesial'), 63000); // 48000+15000
  assert.equal(variantUnitPrice(price), 48000); // tanpa varian = Reguler
  assert.equal(variantUnitPrice(price, 'Varian Aneh'), 48000);
});

test('hemat membulatkan ke rupiah terdekat', () => {
  assert.equal(variantUnitPrice(999, 'Paket Hemat (2x)'), 1798); // 1798,2
  assert.equal(variantUnitPrice(33333, 'Paket Hemat (2x)'), 59999); // 59999,4
});

test('pcs per paket dan batas jumlah dari stok pcs', () => {
  assert.equal(variantPcsPerUnit('Paket Reguler'), 1);
  assert.equal(variantPcsPerUnit('Paket Hemat (2x)'), 2);
  assert.equal(variantPcsPerUnit('Gift Box Spesial'), 1);
  assert.equal(variantMaxUnits(35, 'Paket Reguler'), 35);
  assert.equal(variantMaxUnits(35, 'Paket Hemat (2x)'), 17); // 34 pcs
  assert.equal(variantMaxUnits(1, 'Paket Hemat (2x)'), 0); // stok tidak cukup
  assert.equal(variantMaxUnits(0, 'Paket Reguler'), 0);
});

test('hemat per paket', () => {
  assert.equal(variantSavingPerUnit(price, 'Paket Hemat (2x)'), 9600); // 96000-86400
  assert.equal(variantSavingPerUnit(price, 'Paket Reguler'), 0);
  assert.equal(variantSavingPerUnit(price, 'Gift Box Spesial'), 0);
});

test('label varian dikenal dan kunci baris keranjang', () => {
  assert.deepEqual([...PRODUCT_VARIANTS], [
    'Paket Reguler',
    'Paket Hemat (2x)',
    'Gift Box Spesial',
  ]);
  assert.equal(normalizeVariant(undefined), 'Paket Reguler');
  assert.equal(normalizeVariant('Edisi Spesial'), 'Paket Reguler');
  const item = {
    product: { id: 'p1' },
    quantity: 1,
    variant: 'Paket Hemat (2x)',
  } as CartItem;
  assert.equal(cartLineKey(item), 'p1|Paket Hemat (2x)|');
  const items = [item];
  assert.equal(lineKeyMatches(items, item, 'p1|Paket Hemat (2x)|'), true);
  assert.equal(lineKeyMatches(items, item, 'p1'), true); // satu baris: kunci lama jalan
  const two = [
    item,
    { product: { id: 'p1' }, quantity: 1, variant: 'Paket Reguler' } as CartItem,
  ];
  assert.equal(lineKeyMatches(two, item, 'p1'), false); // dua baris: kunci lama tidak cocok
  assert.equal(lineKeyMatches(two, two[1], 'p1|Paket Reguler|'), true);
});
