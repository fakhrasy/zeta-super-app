/**
 * Label promo di kartu produk (v2.6.7): jangan tampilkan label yang
 * menduplikasi info lain di kartu yang sama.
 * - "Gratis Ongkir" menduplikasi pill hijau "Gratis ongkir" (freeShipping).
 * - "Diskon N%" menduplikasi badge "-N%" di foto produk.
 * Yang dipertahankan: "Beli 2/3 Lebih Hemat" (info tambahan yang nyata).
 */
export function showCashbackTag(p: {
  freeShipping?: boolean;
  cashbackTag?: string | null;
  discountPercent?: number | null;
}): boolean {
  const tag = (p.cashbackTag || "").trim();
  if (!tag) return false;
  if (p.freeShipping && /gratis\s*ongkir/i.test(tag)) return false;
  if (/^diskon\s*\d+\s*%$/i.test(tag)) return false;
  return true;
}
