/**
 * Monitor payout & cegah pembayaran ganda — daftar payout merchant dan
 * driver per pesanan dengan statusnya, plus payout yang ditolak sistem
 * (double-pay → 409 tercatat di audit sebagai “ditolak”). Payout ganda
 * yang lolos akan tampil sebagai temuan kritis.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, sudahDibayar } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

export const PayoutGandaAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const hitungPerOrder = useMemo(() => {
    const m = new Map<string, { merchant: number; driver: number }>();
    for (const t of semuaTx) {
      if (!t.orderId) continue;
      const k = String(t.orderId);
      const cur = m.get(k) ?? { merchant: 0, driver: 0 };
      if (t.kind === "payout_merchant") cur.merchant += 1;
      if (t.kind === "payout_driver") cur.driver += 1;
      m.set(k, cur);
    }
    return m;
  }, [semuaTx]);

  const ganda = useMemo(() => {
    const out: Array<{ id: string; code: string; merchant: number; driver: number; dibuat: string }> = [];
    for (const [oid, c] of hitungPerOrder) {
      if (c.merchant > 1 || c.driver > 1) {
        const o = semuaOrder.find((x) => String(x.id) === oid);
        out.push({
          id: oid,
          code: o ? String(o.code ?? oid) : oid,
          merchant: c.merchant,
          driver: c.driver,
          dibuat: String(o?.createdAt ?? ""),
        });
      }
    }
    return out;
  }, [hitungPerOrder, semuaOrder]);

  const relevan = useMemo(
    () =>
      semuaOrder
        .filter((o) => sudahDibayar(o))
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Payout ganda terdeteksi"
          value={formatAngka(ganda.length)}
          subtext="lebih dari satu payout sejenis per pesanan"
          tone={ganda.length > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan lunas dipantau"
          value={formatAngka(relevan.length)}
          subtext="payout merchant & driver per pesanan"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Payout merchant terkredit"
          value={formatAngka(relevan.filter((o) => o.payoutMerchantCredited).length)}
          subtext="dari pesanan lunas"
          updatedAt={lastUpdated}
        />
      </div>

      {ganda.length > 0 ? (
        <AlertBanner
          tone="error"
          title={`${formatAngka(ganda.length)} pesanan dengan payout ganda`}
          message="Server seharusnya mencegah payout ganda lewat flag idempotency — temuan ini perlu ditindaklanjuti manual."
        />
      ) : (
        <AlertBanner
          tone="info"
          title="Tidak ada payout ganda"
          message="Setiap pesanan tercatat maksimal satu payout merchant dan satu payout driver. Pembayaran ganda ditolak sistem (double-pay → 409) dan tercatat di Log penolakan."
        />
      )}

      {ganda.length > 0 ? (
        <DataTable
          columns={[
            { key: "code", label: "Pesanan", render: (r) => <span className="font-semibold">{r.code}</span> },
            { key: "merchant", label: "Payout merchant", align: "right", render: (r) => formatAngka(r.merchant) },
            { key: "driver", label: "Payout driver", align: "right", render: (r) => formatAngka(r.driver) },
            { key: "dibuat", label: "Dibuat", render: (r) => formatTanggalJam(r.dibuat) },
          ]}
          rows={ganda}
          searchFields={["code"]}
          searchPlaceholder="Cari kode pesanan…"
          emptyTitle="Tidak ada payout ganda"
        />
      ) : null}

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "driverId", label: "Driver", render: (r) => (r.driverId ? namaAkun(accounts, r.driverId) : "—") },
          {
            key: "merchant",
            label: "Payout merchant",
            render: (r) => (
              <StatusBadge
                status={r.payoutMerchantReversed ? "refunded" : r.payoutMerchantCredited ? "paid" : "pending"}
                label={r.payoutMerchantReversed ? `Dibalik (${formatRupiah(Number(r.payoutMerchantAmount) || 0)})` : r.payoutMerchantCredited ? formatRupiah(Number(r.payoutMerchantAmount) || 0) : "Belum"}
              />
            ),
          },
          {
            key: "driver",
            label: "Payout driver",
            render: (r) => (
              <StatusBadge
                status={r.payoutDriverReversed ? "refunded" : r.payoutDriverCredited ? "paid" : "pending"}
                label={r.payoutDriverReversed ? `Dibalik (${formatRupiah(Number(r.payoutDriverAmount) || 0)})` : r.payoutDriverCredited ? formatRupiah(Number(r.payoutDriverAmount) || 0) : "Belum"}
              />
            ),
          },
          {
            key: "ganda",
            label: "Payout tercatat",
            render: (r) => {
              const c = hitungPerOrder.get(String(r.id)) ?? { merchant: 0, driver: 0 };
              return `${formatAngka(c.merchant)} merchant · ${formatAngka(c.driver)} driver`;
            },
          },
        ]}
        rows={relevan}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari kode atau pembeli…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle="Belum ada pesanan lunas"
        emptyMessage="Payout per pesanan akan muncul di sini beserta statusnya."
      />

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
