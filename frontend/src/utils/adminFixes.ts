/**
 * Helper murni perbaikan admin (8 Des 2026) — flash sale, payout manual,
 * hitung driver. Dipakai layar admin + diuji unit (adminFixes.test.ts);
 * server tetap penegak aturan terakhir.
 */

export interface ValidasiFlashSaleInput {
  productId: string;
  promoPrice: number;
  quotaTotal: number;
  /** Sisa kuota — hanya divalidasi saat ubah. */
  quotaLeft?: number;
  /** Harga normal produk (Rp). */
  hargaNormal: number;
  /** True saat mengubah item yang sudah ada (produk tidak boleh ganti). */
  isEdit: boolean;
  /** Id produk lama saat ubah — produk baru harus sama. */
  productIdLama?: string;
}

/**
 * Validasi form flash sale (cermin aturan server ZetaStore::flashSale):
 * produk wajib ada, harga promo bilangan bulat > 0 dan di bawah harga
 * normal, kuota total bilangan bulat > 0; saat ubah, produk tidak boleh
 * ganti dan sisa kuota 0..kuota total. Mengembalikan pesan error atau null.
 */
export function validasiFlashSale(input: ValidasiFlashSaleInput): string | null {
  if (!input.productId.trim()) return "Pilih produk dulu.";
  if (input.isEdit && input.productIdLama && input.productId !== input.productIdLama) {
    return "Produk flash sale tidak boleh diganti; hapus lalu buat baru.";
  }
  if (!Number.isInteger(input.promoPrice) || input.promoPrice <= 0) {
    return "Harga promo harus bilangan bulat lebih dari 0.";
  }
  if (input.promoPrice >= input.hargaNormal) {
    return "Harga promo harus di bawah harga normal.";
  }
  if (!Number.isInteger(input.quotaTotal) || input.quotaTotal <= 0) {
    return "Kuota total harus bilangan bulat lebih dari 0.";
  }
  if (input.isEdit && input.quotaLeft !== undefined) {
    if (
      !Number.isInteger(input.quotaLeft) ||
      input.quotaLeft < 0 ||
      input.quotaLeft > input.quotaTotal
    ) {
      return "Sisa kuota harus 0 sampai kuota total.";
    }
  }
  return null;
}

/**
 * Jumlah driver terdaftar = jumlah AKUN berperan driver (sumber yang sama
 * dengan layar Pengguna) — BUKAN jumlah entri roster, supaya angka di
 * Ringkasan dan Pengguna selalu sama.
 */
export function hitungDriverAkun(accounts: Array<{ role?: string }>): number {
  return accounts.filter((a) => a.role === "driver").length;
}

/**
 * Jumlah driver yang sedang online = jumlah entri roster dengan
 * isOnline true. Dipakai subteks Ringkasan — angka headline Ringkasan
 * adalah jumlah AKUN (hitungDriverAkun) supaya sama dengan Pengguna;
 * angka online hanya penjelas, bukan angka utama.
 */
export function hitungDriverOnline(roster: Array<Record<string, unknown>>): number {
  return roster.filter((d) => d.isOnline === true).length;
}

/**
 * Jumlah driver yang dokumennya masih menunggu persetujuan admin =
 * jumlah driverId BERBEDA pada dokumen berstatus "pending" (satu
 * driver bisa punya 2 dokumen pending, tetap dihitung 1). Dipakai
 * subteks Ringkasan untuk menjelaskan selisih online vs terdaftar —
 * mis. 1 driver offline karena SIM/STNK-nya belum di-acc.
 */
export function hitungDriverDokumenPending(
  docs: Array<Record<string, unknown>>,
): number {
  const pending = new Set<string>();
  for (const d of docs) {
    if (d.status === "pending" && d.driverId) pending.add(String(d.driverId));
  }
  return pending.size;
}

export interface PayoutManualInput {
  status?: string;
  paymentState?: string;
  payoutMerchantCredited?: boolean;
  payoutDriverCredited?: boolean;
  driverId?: string;
  [key: string]: unknown;
}

/**
 * Apakah tombol "Cairkan manual" boleh tampil untuk pesanan ini: pesanan
 * selesai, sudah dibayar, flag kredit jenis itu masih false; untuk driver
 * harus ada driverId. Nominal > 0 tetap diputuskan server (server yang
 * menghitung bagi payout).
 */
export function payoutManualLayak(o: PayoutManualInput, kind: "merchant" | "driver"): boolean {
  if (o.status !== "completed") return false;
  if (o.paymentState !== "paid" && o.paymentState !== "cod") return false;
  if (kind === "merchant") return !o.payoutMerchantCredited;
  return Boolean(o.driverId) && !o.payoutDriverCredited;
}
