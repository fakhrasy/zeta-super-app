/**
 * Monitor pembatalan & refund — pesanan batal yang sudah dibayar,
 * lengkap dengan status refund otomatis ke ZetaPay (ada/tidaknya
 * walletTx kind refund untuk pesanan itu + reversal payout).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

export const PembatalanAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  const batal = useMemo(
    () =>
      semuaOrder
        .filter((o) => o.status === "cancelled")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  const batalBayar = useMemo(() => batal.filter((o) => o.paymentState === "paid"), [batal]);

  const refundPerOrder = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of semuaTx) {
      if (t.kind === "refund" && t.orderId) {
        m.set(String(t.orderId), (m.get(String(t.orderId)) ?? 0) + (Number(t.amount) || 0));
      }
    }
    return m;
  }, [semuaTx]);

  const totalRefund = useMemo(
    () => batalBayar.reduce((s, o) => s + (refundPerOrder.get(String(o.id)) ?? 0), 0),
    [batalBayar, refundPerOrder],
  );
  const belumRefund = useMemo(
    () => batalBayar.filter((o) => !(refundPerOrder.get(String(o.id)) ?? 0)).length,
    [batalBayar, refundPerOrder],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Pesanan batal"
          value={formatAngka(batal.length)}
          subtext={`${formatAngka(batalBayar.length)} di antaranya sudah dibayar`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total refund ke ZetaPay"
          value={formatRupiah(totalRefund)}
          subtext="refund tercatat di dompet pembeli"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Batal bayar belum ada refund"
          value={formatAngka(belumRefund)}
          subtext="perlu dicek — refund seharusnya otomatis saat batal"
          tone={belumRefund > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "paymentState", label: "Bayar", render: (r) => <StatusBadge status={String(r.paymentState ?? "pending")} /> },
          { key: "cancelReason", label: "Alasan batal", render: (r) => String(r.cancelReason ?? r.rejectReason ?? "—") },
          {
            key: "refund",
            label: "Refund",
            align: "right",
            render: (r) => {
              const v = refundPerOrder.get(String(r.id)) ?? 0;
              return r.paymentState === "paid"
                ? v > 0
                  ? <span className="font-semibold text-[#15803D]">{formatRupiah(v)}</span>
                  : <span className="font-semibold text-[#DC2626]">Belum ada</span>
                : "—";
            },
          },
          { key: "fare", label: "Nilai pesanan", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
        ]}
        rows={batal}
        searchFields={["code", "customerName", "cancelReason"]}
        searchPlaceholder="Cari kode, pembeli, atau alasan…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle="Belum ada pesanan batal"
        emptyMessage="Pesanan yang dibatalkan akan muncul di sini beserta status refundnya."
      />

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
