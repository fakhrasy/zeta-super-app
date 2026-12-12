/**
 * Pesanan belum lunas & gagal bayar — pesanan yang masih menunggu
 * pembayaran (dengan jam kedaluwarsa 30 menit), yang kedaluwarsa, dan
 * yang batal sebelum bayar.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, jamKedaluarsa, labelLayanan, namaAkun, namaTokoOrder } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

export const BelumLunasAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [tab, setTab] = useState("menunggu");
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const menunggu = useMemo(
    () =>
      semuaOrder
        .filter((o) => o.status === "pending" && o.paymentState === "pending")
        .sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""))),
    [semuaOrder],
  );
  const kedaluwarsa = useMemo(
    () =>
      semuaOrder
        .filter((o) => o.status === "cancelled" && o.cancelReason === "expired")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );
  const batalBelumBayar = useMemo(
    () =>
      semuaOrder
        .filter(
          (o) =>
            o.status === "cancelled" &&
            o.paymentState === "pending" &&
            o.cancelReason !== "expired",
        )
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder],
  );

  const tampil = tab === "menunggu" ? menunggu : tab === "kedaluwarsa" ? kedaluwarsa : batalBelumBayar;
  const nilaiMenunggu = useMemo(
    () => menunggu.reduce((s, o) => s + (Number(o.fare) || 0), 0),
    [menunggu],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Menunggu bayar"
          value={formatAngka(menunggu.length)}
          subtext={`nilai ${formatRupiah(nilaiMenunggu)}`}
          tone={menunggu.length > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Kedaluwarsa (30 menit)"
          value={formatAngka(kedaluwarsa.length)}
          subtext="batal otomatis karena batas bayar habis"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Batal sebelum bayar"
          value={formatAngka(batalBelumBayar.length)}
          subtext="dibatalkan tanpa pembayaran"
          updatedAt={lastUpdated}
        />
      </div>

      <Tabs
        tabs={[
          { value: "menunggu", label: "Menunggu bayar", count: menunggu.length },
          { value: "kedaluwarsa", label: "Kedaluwarsa", count: kedaluwarsa.length },
          { value: "batal", label: "Batal sebelum bayar", count: batalBelumBayar.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
          {
            key: "kedaluwarsa",
            label: "Kedaluarsa",
            render: (r) => {
              if (tab !== "menunggu") return <StatusBadge status={String(r.status)} />;
              const d = jamKedaluarsa(r);
              return d ? formatTanggalJam(d) : "—";
            },
          },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
        ]}
        rows={tampil}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari kode atau pembeli…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle={
          tab === "menunggu"
            ? "Tidak ada pesanan menunggu bayar"
            : tab === "kedaluwarsa"
              ? "Tidak ada pesanan kedaluwarsa"
              : "Tidak ada pesanan batal sebelum bayar"
        }
        emptyMessage="Pesanan yang belum lunas akan muncul di sini beserta jam kedaluwarsanya."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Pesanan yang belum dibayar dibatalkan otomatis 30 menit setelah
        dibuat; stok yang sempat dikurangi dikembalikan server.
      </p>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
