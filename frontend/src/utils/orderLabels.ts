/**
 * Label status pesanan untuk penjual — SATU sumber kebenaran (FIX 9,
 * 8 Des 2026). Status "pending" dibedakan menurut pembayaran: sudah
 * dibayar/COD berarti pesanan menunggu konfirmasi toko, bukan menunggu
 * bayar. Sebelumnya logika ini hanya ada di PesananScreen (dan duplikat
 * di OrderDetail toko) sementara LiveOrderFeed (Ringkasan merchant
 * "Pesanan terbaru"), DapurScreen, dan BermasalahScreen memakai lencana
 * generik StatusBadge — pesanan lunas tampil "Menunggu bayar" padahal
 * daftar Pesanan sudah benar "Menunggu konfirmasi".
 */

/** Label status pesanan (sama seperti StatusBadge) — untuk file export. */
const LABEL_STATUS_TOKO: Record<string, string> = {
  pending: "Menunggu bayar",
  kitchen_preparing: "Disiapkan",
  food_ready: "Siap diambil",
  seller_confirmed: "Dikonfirmasi",
  packed: "Dikemas",
  driver_assigned: "Driver ditugaskan",
  driver_arrived: "Driver tiba",
  in_transit: "Diantar",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function labelStatusToko(status: string, paymentState: string): string {
  if (status === "pending") {
    return paymentState === "paid" || paymentState === "cod"
      ? "Menunggu konfirmasi"
      : "Menunggu bayar";
  }
  return LABEL_STATUS_TOKO[status] ?? status;
}
