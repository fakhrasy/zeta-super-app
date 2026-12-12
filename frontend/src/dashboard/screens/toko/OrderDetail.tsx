/**
 * Drawer detail pesanan toko — dipakai semua layar pesanan.
 * Aksi merchant: majukan status (terima/mulai masak/siap/kemas),
 * tolak dengan alasan (Fase 4 — rejectReason), cetak slip packing.
 * Uang hanya dibaca; pembatalan berbayar dibalik server.
 */
import React, { useMemo, useState } from "react";
import { Printer, X } from "lucide-react";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import { labelStatusToko } from "../../../utils/orderLabels";
import { cariOrderTerbaru } from "../../../utils/operations";
import {
  aksiMerchantBerikutnya,
  cetakSlipPacking,
  orderItems,
  patchSatu,
  useToko,
} from "./helpers";
import type { ZetaRecord } from "../../types";

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-sm">
      <span className="shrink-0 text-[var(--dash-label)]">{label}</span>
      <span className="min-w-0 text-right font-medium text-[#1A1A1A]">{children}</span>
    </div>
  );
}

// FIX 9: labelStatusToko kini di utils/orderLabels (duplikat lokal dihapus —
// impor dari PesananScreen dulu akan sirkular, dari utils tidak).
// FIX 10: drawer menerima orderId dan mengambil order TERBARU dari data
// live (seperti admin OrderDetailDrawer) — sebelumnya menerima objek
// order yang ditangkap saat drawer dibuka, jadi setelah status maju
// panel tetap menampilkan status lama sampai reload.
export const OrderDetailDrawer: React.FC<{
  orderId: string | null;
  onClose: () => void;
}> = ({ orderId, onClose }) => {
  const toko = useToko();
  const toast = useToast();
  const [tolakTerbuka, setTolakTerbuka] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const order = useMemo(() => cariOrderTerbaru(toko.orders, orderId), [toko.orders, orderId]);

  if (!order) return null;
  const items = orderItems(order);
  const aksi = aksiMerchantBerikutnya(order);
  const dibayar = order.paymentState === "paid" || order.paymentState === "cod";
  const bisaMaju = Boolean(aksi) && dibayar && order.status !== "cancelled";
  const bisaTolak = order.status === "pending";
  const history = (order.statusHistory as Array<{ status: string; at: string }> | undefined) ?? [];
  // FIX 8: ulasan hanya ditampilkan bila benar-benar terkirim (ada
  // submittedAt); hantu bintang-5 tidak tampil di sini.
  const review = (order.review as
    | { rating?: number; comment?: string; submittedAt?: string; reply?: { text?: string; by?: string; at?: string } }
    | undefined)?.submittedAt
    ? (order.review as { rating?: number; comment?: string; reply?: { text?: string; by?: string; at?: string } })
    : undefined;

  const majukan = async () => {
    if (!aksi) return;
    setSibuk(true);
    await patchSatu(
      toko,
      "zeta-orders-v2",
      order,
      { ...order, status: aksi.status },
      `Pesanan ${order.code ?? order.id} dimajukan: ${aksi.label}.`,
      toast,
    );
    setSibuk(false);
  };

  const tolak = async () => {
    const r = alasan.trim();
    if (r.length < 3) {
      toast.error("Alasan penolakan minimal 3 karakter.");
      return;
    }
    setSibuk(true);
    const ok = await patchSatu(
      toko,
      "zeta-orders-v2",
      order,
      { ...order, status: "cancelled", rejectReason: r, cancelReason: "ditolak_toko" },
      `Pesanan ${order.code ?? order.id} ditolak.`,
      toast,
    );
    setSibuk(false);
    if (ok) {
      setTolakTerbuka(false);
      setAlasan("");
      onClose();
    }
  };

  return (
    <>
      <DetailDrawer
        open={Boolean(order)}
        onClose={onClose}
        title={`Pesanan ${order.code ?? order.id}`}
        subtitle={`${order.customerName ?? toko.namaAkun(order.customerId) ?? "Pembeli"} · ${formatTanggalJam(order.createdAt)}`}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={String(order.status ?? "pending")} label={labelStatusToko(String(order.status ?? "pending"), String(order.paymentState ?? "pending"))} />
            <StatusBadge status={String(order.paymentState ?? "pending")} />
            <StatusBadge status={String(order.escrowState ?? "none")} />
          </div>

          <section>
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Item pesanan</h3>
            <ul className="mt-2 space-y-1.5">
              {items.map((it, i) => (
                <li key={`${it.productId}-${i}`} className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0 text-[#1A1A1A]">
                    {it.quantity}x {it.name}
                  </span>
                  <span className="shrink-0 font-medium">{formatRupiah(it.price * it.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 divide-y divide-[#E5E7EB] border-t border-[#E5E7EB]">
              <Baris label="Subtotal (masuk toko)">{formatRupiah(Number(order.subtotal ?? 0))}</Baris>
              {Number(order.discount ?? 0) > 0 ? (
                <Baris label="Diskon voucher">−{formatRupiah(Number(order.discount))}</Baris>
              ) : null}
              <Baris label="Total bayar pembeli">{formatRupiah(Number(order.fare ?? order.subtotal ?? 0))}</Baris>
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Pembeli & alamat</h3>
            <div className="mt-1 divide-y divide-[#E5E7EB]">
              <Baris label="Pembeli">{order.customerName ?? toko.namaAkun(order.customerId) ?? "—"}</Baris>
              {order.customerPhone ? <Baris label="Telepon">{String(order.customerPhone)}</Baris> : null}
              <Baris label="Alamat jemput">{String(order.pickupLocation ?? "—")}</Baris>
              <Baris label="Alamat antar">{String(order.destinationLocation ?? "—")}</Baris>
              {order.distanceKm ? <Baris label="Jarak">{Number(order.distanceKm)} km</Baris> : null}
              {order.driverName ? (
                <Baris label="Driver">{`${order.driverName}${order.driverVehicle ? ` · ${order.driverVehicle}` : ""}`}</Baris>
              ) : null}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-[#1A1A1A]">Payout (dibaca saja)</h3>
            <div className="mt-1 divide-y divide-[#E5E7EB]">
              <Baris label="Kredit toko">
                {order.payoutMerchantCredited
                  ? formatRupiah(Number(order.payoutMerchantAmount ?? 0))
                  : "Belum dikredit"}
                {order.payoutMerchantReversed ? " (dibalik)" : ""}
              </Baris>
              <Baris label="Kredit driver">
                {order.payoutDriverCredited
                  ? formatRupiah(Number(order.payoutDriverAmount ?? 0))
                  : "Belum dikredit"}
                {order.payoutDriverReversed ? " (dibalik)" : ""}
              </Baris>
              {order.cancelReason ? <Baris label="Alasan batal">{String(order.cancelReason)}</Baris> : null}
              {order.rejectReason ? <Baris label="Alasan penolakan">{String(order.rejectReason)}</Baris> : null}
            </div>
          </section>

          {history.length > 0 ? (
            <section>
              <h3 className="text-sm font-semibold text-[#1A1A1A]">Riwayat status</h3>
              <ol className="mt-2 space-y-1.5">
                {history.map((h, i) => (
                  <li key={`${h.status}-${i}`} className="flex justify-between gap-3 text-sm">
                    <StatusBadge status={h.status} />
                    <span className="text-[var(--dash-label)]">{formatTanggalJam(h.at)}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {review ? (
            <section>
              <h3 className="text-sm font-semibold text-[#1A1A1A]">Ulasan pembeli</h3>
              <p className="mt-1 text-sm text-[#1A1A1A]">
                {"★".repeat(Number(review.rating ?? 0))}
                {"☆".repeat(Math.max(0, 5 - Number(review.rating ?? 0)))}{review.comment ? ` · ${review.comment}` : ""}
              </p>
              {review.reply?.text ? (
                <p className="mt-1 text-sm text-[var(--dash-label)]">Balasan toko: {review.reply.text}</p>
              ) : (
                <p className="mt-1 text-sm text-[var(--dash-label)]">
                  Belum dibalas — balas dari layar Ulasan.
                </p>
              )}
            </section>
          ) : null}

          <div className="flex flex-wrap gap-2 border-t border-[#E5E7EB] pt-4">
            {bisaMaju && aksi ? (
              <button
                type="button"
                disabled={sibuk}
                onClick={() => void majukan()}
                className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
              >
                {aksi.label}
              </button>
            ) : null}
            {order.status === "pending" && !dibayar ? (
              <p className="w-full text-sm text-[#854D0E]">
                Menunggu pembayaran pembeli — pesanan belum bisa disiapkan. Batas bayar 30 menit.
              </p>
            ) : null}
            {bisaTolak ? (
              <button
                type="button"
                disabled={sibuk}
                onClick={() => setTolakTerbuka(true)}
                className="flex min-h-11 items-center gap-1.5 rounded-lg border border-[#DC2626]/40 px-4 py-2.5 text-sm font-semibold text-[#B91C1C] hover:bg-[#DC2626]/5 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" /> Tolak pesanan
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => cetakSlipPacking(order, toko.storeName, toko.namaAkun(order.customerId) ?? order.customerName)}
              className="flex min-h-11 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold text-[#1A1A1A] hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" /> Cetak slip packing
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[var(--dash-label)]">
            Slip packing hanya berisi data pesanan. ZETA belum punya nomor resi kurir resmi,
            jadi slip tidak mencantumkan resi.
          </p>
        </div>
      </DetailDrawer>

      <ConfirmDialog
        open={tolakTerbuka}
        onOpenChange={setTolakTerbuka}
        title="Tolak pesanan ini?"
        message="Pesanan yang ditolak tidak masuk antrean dapur. Pembeli yang sudah membayar akan direfund otomatis oleh server."
        confirmLabel="Ya, tolak pesanan"
        tone="danger"
        loading={sibuk}
        onConfirm={() => void tolak()}
      >
        <label className="mt-3 block text-sm font-medium text-[#1A1A1A]" htmlFor="alasan-tolak">
          Alasan penolakan
        </label>
        <textarea
          id="alasan-tolak"
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          rows={3}
          maxLength={500}
          placeholder="Contoh: stok bahan habis hari ini"
          className="mt-1 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
        />
      </ConfirmDialog>
    </>
  );
};
