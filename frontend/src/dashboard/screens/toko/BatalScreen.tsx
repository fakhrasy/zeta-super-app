/**
 * Pesanan batal & reversal payout — Fase 1.
 * Daftar pesanan batal yang sudah dibayar: kredit subtotal yang dibalik
 * dan status refund ke pembeli (dari walletTx kind refund/reversal).
 */
import React, { useMemo, useState } from "react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatRupiah, formatTanggalJam } from "../../format";
import { useToko } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";

export const BatalScreen: React.FC = () => {
  const toko = useToko();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);

  const batal = useMemo(
    () => toko.orders.filter((o) => o.status === "cancelled"),
    [toko.orders],
  );

  const refundUntuk = (orderId: string) =>
    toko.walletTx.find((t) => String(t.orderId) === orderId && t.kind === "refund");
  const reversalUntuk = (orderId: string) =>
    toko.walletTx.find(
      (t) => String(t.orderId) === orderId && t.kind === "payout_reversal_merchant",
    );

  const totalDibalik = batal
    .filter((o) => o.payoutMerchantReversed)
    .reduce((s, o) => s + Number(o.payoutMerchantAmount ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Pesanan batal</p>
          <p className="mt-1 text-3xl font-bold">{batal.length}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Batal berbayar (sudah lunas)</p>
          <p className="mt-1 text-3xl font-bold">
            {batal.filter((o) => o.paymentState === "paid").length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Kredit toko yang dibalik</p>
          <p className="mt-1 text-3xl font-bold text-[#DC2626]">-{formatRupiah(totalDibalik)}</p>
          <p className="mt-1 text-xs text-[var(--dash-label)]">Dana kembali ke pembeli via server.</p>
        </div>
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "customerName", label: "Pembeli", render: (r) => String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—") },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          {
            key: "cancelReason",
            label: "Alasan",
            render: (r) => String(r.rejectReason ?? r.cancelReason ?? "—"),
          },
          {
            key: "payoutMerchantAmount",
            label: "Kredit dibalik",
            align: "right",
            render: (r) =>
              r.payoutMerchantReversed
                ? `-${formatRupiah(Number(r.payoutMerchantAmount ?? 0))}`
                : "—",
          },
          {
            key: "refund",
            label: "Refund ke pembeli",
            render: (r) => {
              const rf = refundUntuk(String(r.id));
              return rf ? (
                <span className="font-medium text-[#15803D]">{formatRupiah(Math.abs(Number(rf.amount ?? 0)))}</span>
              ) : r.paymentState === "paid" ? (
                <StatusBadge status="pending" label="Menunggu" tone="wait" />
              ) : (
                "—"
              );
            },
          },
          {
            key: "reversal",
            label: "Reversal tercatat",
            render: (r) => (reversalUntuk(String(r.id)) ? "Ya" : "—"),
          },
        ]}
        rows={batal as Array<ZetaRecord & { id: string }>}
        searchFields={["code", "customerName", "cancelReason", "rejectReason"]}
        searchPlaceholder="Cari kode, pembeli, atau alasan…"
        onSelect={(r) => setDetail(r)}
        emptyTitle="Belum ada pesanan batal"
        emptyMessage="Pesanan yang dibatalkan akan muncul di sini beserta status refundnya."
      />
      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
