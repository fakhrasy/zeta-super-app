/**
 * Pencarian terpopuler (Fase 4) — query terbanyak dari
 * zeta-search-log-v1, dikelompokkan case-insensitive dengan jumlah
 * dan waktu terakhir dicari.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar } from "./helpers";

export const PencarianTerpopulerAdmin: React.FC = () => {
  const { data, lastUpdated } = useDashboard();

  const agregat = useMemo(() => {
    const m = new Map<string, { query: string; jumlah: number; terakhir: string }>();
    for (const l of daftar(data, "zeta-search-log-v1")) {
      const q = String(l.query ?? "").trim().toLowerCase();
      if (!q) continue;
      const cur = m.get(q) ?? { query: String(l.query ?? "").trim(), jumlah: 0, terakhir: "" };
      cur.jumlah += 1;
      if (String(l.createdAt ?? "") > cur.terakhir) cur.terakhir = String(l.createdAt);
      m.set(q, cur);
    }
    return [...m.values()].sort((a, b) => b.jumlah - a.jumlah);
  }, [data]);

  const total = useMemo(() => agregat.reduce((s, a) => s + a.jumlah, 0), [agregat]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total pencarian tercatat" value={formatAngka(total)} subtext="sepanjang log tersimpan" updatedAt={lastUpdated} />
        <KpiCard label="Query berbeda" value={formatAngka(agregat.length)} subtext="setelah dikelompokkan (tanpa beda huruf besar)" updatedAt={lastUpdated} />
        <KpiCard label="Query teratas" value={agregat[0] ? agregat[0].query : "—"} subtext={agregat[0] ? `${formatAngka(agregat[0].jumlah)} pencarian` : "belum ada data"} updatedAt={lastUpdated} />
      </div>

      <ChartCard
        title="10 pencarian terpopuler"
        subtitle="Jumlah pencarian per query"
        data={agregat.slice(0, 10).map((a) => ({ label: a.query, value: a.jumlah }))}
        type="bar"
        formatValue={(v) => `${formatAngka(v)} kali`}
        emptyTitle="Belum ada log pencarian"
        emptyMessage="Pencarian pengguna akan tercatat dan mengisi grafik ini."
      />

      <DataTable
        columns={[
          { key: "query", label: "Query", render: (r) => <span className="font-semibold">{r.query}</span> },
          { key: "jumlah", label: "Jumlah", align: "right", render: (r) => formatAngka(r.jumlah) },
          { key: "terakhir", label: "Terakhir dicari", render: (r) => formatTanggalJam(r.terakhir) },
        ]}
        rows={agregat.map((a, i) => ({ id: `${a.query}-${i}`, ...a }))}
        searchFields={["query"]}
        searchPlaceholder="Cari query…"
        emptyTitle="Belum ada log pencarian"
        emptyMessage="Pencarian pengguna (produk, makanan, atau toko) tercatat di sini."
      />
    </div>
  );
};
