import type { CartItem } from '../types';

/**
 * Varian paket produk (Belanja) — aturan harga disetujui pemilik 8 Des 2026:
 * - Paket Reguler: 1 pcs per paket, harga satuan = harga katalog.
 * - Paket Hemat (2x): 2 pcs per paket, harga satuan = 2 × harga katalog − 10%.
 * - Gift Box Spesial: 1 pcs per paket, harga satuan = harga katalog + Rp15.000.
 * Jumlah di keranjang dihitung per PAKET; stok dihitung per PCS.
 */
export const PRODUCT_VARIANTS = [
  'Paket Reguler',
  'Paket Hemat (2x)',
  'Gift Box Spesial',
] as const;
export type ProductVariant = (typeof PRODUCT_VARIANTS)[number];
export const DEFAULT_VARIANT: ProductVariant = 'Paket Reguler';
export const GIFT_BOX_FEE = 15000;
export const HEMAT_DISCOUNT_RATE = 0.1;

/** Label apa pun yang tidak dikenal (termasuk item lama tanpa varian) = Reguler. */
export function normalizeVariant(variant?: string | null): ProductVariant {
  return (PRODUCT_VARIANTS as readonly string[]).includes(variant ?? '')
    ? (variant as ProductVariant)
    : DEFAULT_VARIANT;
}

/** Jumlah pcs dalam satu paket varian ini. */
export function variantPcsPerUnit(variant?: string | null): number {
  return normalizeVariant(variant) === 'Paket Hemat (2x)' ? 2 : 1;
}

/** Harga SATU PAKET untuk varian ini (harga katalog = harga 1 pcs Reguler). */
export function variantUnitPrice(
  basePrice: number,
  variant?: string | null,
): number {
  const v = normalizeVariant(variant);
  if (v === 'Paket Hemat (2x)')
    return Math.round(2 * basePrice * (1 - HEMAT_DISCOUNT_RATE));
  if (v === 'Gift Box Spesial') return basePrice + GIFT_BOX_FEE;
  return basePrice;
}

/** Harga satuan "asli" sebelum diskon varian — untuk harga coret. */
export function variantOriginalUnitPrice(
  basePrice: number,
  variant?: string | null,
  originalPrice?: number,
): number {
  const v = normalizeVariant(variant);
  if (v === 'Paket Hemat (2x)') return 2 * basePrice;
  if (v === 'Gift Box Spesial') return basePrice + GIFT_BOX_FEE;
  return originalPrice && originalPrice > basePrice ? originalPrice : basePrice;
}

/** Hemat per paket varian ini (0 bila bukan Hemat). */
export function variantSavingPerUnit(
  basePrice: number,
  variant?: string | null,
): number {
  return Math.max(
    0,
    variantOriginalUnitPrice(basePrice, variant) -
      variantUnitPrice(basePrice, variant),
  );
}

/** Jumlah paket maksimum dari stok pcs yang tersedia. */
export function variantMaxUnits(
  stock: number,
  variant?: string | null,
): number {
  return Math.max(0, Math.floor(stock / variantPcsPerUnit(variant)));
}

/** Kunci unik satu baris keranjang: produk + varian + flash sale. */
export function cartLineKey(item: CartItem): string {
  return `${item.product.id}|${normalizeVariant(item.variant)}|${item.flashSaleId ?? ''}`;
}

/**
 * Apakah kunci ini menunjuk ke baris ini? Kunci baris penuh selalu cocok
 * tepat. Kunci lama (id produk saja, tanpa '|') — dipakai test lama dan
 * stepper di kartu produk — cocok bila baris itu satu-satunya baris produk
 * tersebut; bila produk punya beberapa baris (varian berbeda), kunci lama
 * TIDAK cocok supaya stepper kartu tidak merusak semua baris sekaligus.
 */
export function lineKeyMatches(
  items: CartItem[],
  item: CartItem,
  key: string,
): boolean {
  if (key === cartLineKey(item)) return true;
  if (!key.includes('|') && key === item.product.id) {
    return items.filter((i) => i.product.id === item.product.id).length === 1;
  }
  return false;
}
