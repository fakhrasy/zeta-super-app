/**
 * Layanan paling laku — Belanja vs Makanan vs Ride vs Kirim: jumlah
 * order, GMV, pesanan selesai/batal, dan rata-rata fare per layanan.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, jumlahFare, labelLayanan, pesananGmv } from "./helpers";

const LAYANAN = ["market", "food", "ride", "car", "send"];

export const LayananLakuAdmin: React.FC = () => {
  const { data, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const gmv = useMemo(() => pesananGmv(semuaOrder), [semuaOrder]);

  const perLayanan = useMemo(
    () =>
      LAYANAN.map((type) => {
        const semua = semuaOrder.filter((o) => o.type === type);
        const lunas = gmv.filter((o) => o.type === type);
        const selesai = semua.filter((o) => o.status === "completed").length;
        const batal = semua.filter((o) => o.status === "cancelled").length;
        const nilai = jumlahFare(lunas);
        return {
          id: type,
          layanan: labelLayanan(type),
          pesanan: semua.length,
          lunas: lunas.length,
          selesai,
          batal,
          gmv: nilai,
          rataFare: lunas.length ? Math.round(nilai / lunas.length) : 0,
        };
      }),
    [semuaOrder, gmv],
  );

  const terlaris = useMemo(
    () => [...perLayanan].sort((a, b) => b.gmv - a.gmv)[0],
    [perLayanan],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard
          label="Layanan paling laku (GMV)"
          value={terlaris ? terlaris.layanan : "—"}
          subtext={terlaris ? `${formatRupiah(terlaris.gmv)} dari ${formatAngka(terlaris.lunas)} pesanan lunas` : ""}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Layanan paling banyak dipesan"
          value={[...perLayanan].sort((a, b) => b.pesanan - a.pesanan)[0]?.layanan ?? "—"}
          subtext={`${formatAngka([...perLayanan].sort((a, b) => b.pesanan - a.pesanan)[0]?.pesanan ?? 0)} pesanan`}
          updatedAt={lastUpdated}
        />
      </div>

      <ChartCard
        title="GMV per layanan"
        subtitle="Total fare pesanan lunas per jenis layanan"
        data={perLayanan.map((p) => ({ label: p.layanan, value: p.gmv }))}
        type="bar"
        formatValue={formatRupiah}
        emptyTitle="Belum ada GMV per layanan"
        emptyMessage="Pesanan lunas per layanan akan muncul di sini."
      />

      <DataTable
        columns={[
          { key: "layanan", label: "Layanan", render: (r) => <span className="font-semibold">{r.layanan}</span> },
          { key: "pesanan", label: "Pesanan", align: "right", render: (r) => formatAngka(r.pesanan) },
          { key: "lunas", label: "Lunas", align: "right", render: (r) => formatAngka(r.lunas) },
          { key: "selesai", label: "Selesai", align: "right", render: (r) => formatAngka(r.selesai) },
          { key: "batal", label: "Batal", align: "right", render: (r) => formatAngka(r.batal) },
          { key: "gmv", label: "GMV", align: "right", render: (r) => formatRupiah(r.gmv) },
          { key: "rataFare", label: "Rata-rata fare", align: "right", render: (r) => (r.rataFare ? formatRupiah(r.rataFare) : "—") },
        ]}
        rows={perLayanan}
        searchFields={["layanan"]}
        searchPlaceholder="Cari layanan…"
        emptyTitle="Belum ada pesanan"
      />
    </div>
  );
};
