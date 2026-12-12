/**
 * Refund & reversal — daftar refund otomatis ke ZetaPay saat pesanan
 * batal bayar, berikut reversal payout merchant dan driver, lengkap
 * dengan pesanan dan alasannya.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

export const RefundAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const kodeOrder = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of semuaOrder) m.set(String(o.id), String(o.code ?? o.id));
    return m;
  }, [semuaOrder]);
  const orderPerId = useMemo(() => {
    const m = new Map<string, (typeof semuaOrder)[number]>();
    for (const o of semuaOrder) m.set(String(o.id), o);
    return m;
  }, [semuaOrder]);

  const refunds = useMemo(
    () =>
      semuaTx
        .filter((t) => t.kind === "refund")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaTx],
  );
  const reversals = useMemo(
    () =>
      semuaTx
        .filter((t) => t.kind === "payout_reversal_merchant" || t.kind === "payout_reversal_driver")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaTx],
  );

  const totalRefund = useMemo(
    () => refunds.reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [refunds],
  );
  const totalReversal = useMemo(
    () => reversals.reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0),
    [reversals],
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total refund"
          value={formatRupiah(totalRefund)}
          subtext={`${formatAngka(refunds.length)} refund tercatat`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total reversal payout"
          value={formatRupiah(totalReversal)}
          subtext={`${formatAngka(reversals.length)} reversal tercatat`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan batal berbayar"
          value={formatAngka(
            semuaOrder.filter((o) => o.status === "cancelled" && o.paymentState === "paid").length,
          )}
          subtext="seharusnya masing-masing punya refund"
          updatedAt={lastUpdated}
        />
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Refund ke ZetaPay pembeli ({refunds.length})
        </h2>
        <DataTable
          columns={[
            { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
            { key: "orderId", label: "Pesanan", render: (r) => <span className="font-semibold">{r.orderId ? kodeOrder.get(String(r.orderId)) ?? String(r.orderId) : "—"}</span> },
            { key: "userId", label: "Pembeli", render: (r) => namaAkun(accounts, r.userId) },
            { key: "note", label: "Alasan", render: (r) => String(r.note ?? "") },
            {
              key: "amount",
              label: "Jumlah",
              align: "right",
              render: (r) => <span className="font-semibold text-[#15803D]">{formatRupiah(Number(r.amount) || 0)}</span>,
            },
          ]}
          rows={refunds}
          searchFields={["note", "orderId"]}
          searchPlaceholder="Cari catatan atau kode pesanan…"
          emptyTitle="Belum ada refund"
          emptyMessage="Refund otomatis saat pesanan batal bayar akan muncul di sini."
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Reversal payout merchant & driver ({reversals.length})
        </h2>
        <DataTable
          columns={[
            { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
            { key: "orderId", label: "Pesanan", render: (r) => <span className="font-semibold">{r.orderId ? kodeOrder.get(String(r.orderId)) ?? String(r.orderId) : "—"}</span> },
            { key: "kind", label: "Jenis", render: (r) => (r.kind === "payout_reversal_merchant" ? "Reversal merchant" : "Reversal driver") },
            { key: "userId", label: "Penerima awal", render: (r) => namaAkun(accounts, r.userId) },
            { key: "note", label: "Alasan", render: (r) => String(r.note ?? "") },
            {
              key: "amount",
              label: "Jumlah",
              align: "right",
              render: (r) => <span className="font-semibold text-[#DC2626]">{formatRupiah(Number(r.amount) || 0)}</span>,
            },
          ]}
          rows={reversals}
          searchFields={["note", "orderId"]}
          searchPlaceholder="Cari catatan atau kode pesanan…"
          emptyTitle="Belum ada reversal payout"
          emptyMessage="Payout yang ditarik kembali karena batal/retur akan muncul di sini."
        />
      </section>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
