/**
 * Pertumbuhan merchant — merchant baru per bulan (dari createdAt),
 * merchant aktif vs sepi order 30 hari, dan GMV per merchant.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { formatRupiah, formatAngka, formatTanggal, formatTanggalJam } from "../../format";
import { bulanTerakhir, daftar, kunciBulan, labelBulan, namaToko, parseTanggal, pesananGmv } from "./helpers";

export const PertumbuhanMerchantAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const merchants = useMemo(() => accounts.filter((a) => a.role === "merchant"), [accounts]);

  const baruPerBulan = useMemo(() => {
    const bulan = bulanTerakhir(12);
    const hitung = new Map<string, number>();
    for (const m of merchants) {
      const d = parseTanggal(m.createdAt);
      if (!d) continue;
      const k = kunciBulan(d);
      hitung.set(k, (hitung.get(k) ?? 0) + 1);
    }
    return bulan.map((b) => ({ label: labelBulan(b), value: hitung.get(b) ?? 0 }));
  }, [merchants]);

  const baris = useMemo(() => {
    const batasSepi = Date.now() - 30 * 24 * 3600 * 1000;
    return merchants
      .map((m) => {
        const orderToko = semuaOrder.filter((o) =>
          ((o.storeIds as string[] | undefined) ?? []).includes(m.storeId ?? ""),
        );
        const gmv = pesananGmv(orderToko).reduce((s, o) => s + (Number(o.fare) || 0), 0);
        const terakhir = orderToko
          .map((o) => parseTanggal(o.createdAt)?.getTime() ?? 0)
          .reduce((a, b) => Math.max(a, b), 0);
        return {
          id: m.id,
          nama: m.storeName ?? m.name,
          pemilik: m.name,
          gmv,
          pesanan: orderToko.length,
          selesai: orderToko.filter((o) => o.status === "completed").length,
          terakhir: terakhir > 0 ? new Date(terakhir) : null,
          sepi: terakhir === 0 || terakhir < batasSepi,
          terdaftar: m.createdAt,
        };
      })
      .sort((a, b) => b.gmv - a.gmv);
  }, [merchants, semuaOrder]);

  const aktif = useMemo(() => baris.filter((b) => !b.sepi).length, [baris]);
  const sepi = useMemo(() => baris.filter((b) => b.sepi).length, [baris]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total merchant" value={formatAngka(merchants.length)} subtext="akun merchant terdaftar" updatedAt={lastUpdated} />
        <KpiCard label="Merchant aktif (order 30 hari)" value={formatAngka(aktif)} subtext="ada pesanan dalam 30 hari terakhir" updatedAt={lastUpdated} />
        <KpiCard label="Merchant sepi" value={formatAngka(sepi)} subtext="tanpa pesanan 30 hari / belum pernah" tone={sepi > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
      </div>

      <ChartCard
        title="Merchant baru per bulan"
        subtitle="12 bulan terakhir, dari tanggal daftar merchant"
        data={baruPerBulan}
        type="bar"
        formatValue={(v) => `${formatAngka(v)} merchant`}
        emptyTitle="Belum ada data merchant baru"
        emptyMessage="Tanggal daftar merchant akan mengisi grafik ini."
      />

      <DataTable
        columns={[
          { key: "nama", label: "Merchant", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "pemilik", label: "Pemilik", render: (r) => r.pemilik },
          { key: "gmv", label: "GMV", align: "right", render: (r) => formatRupiah(r.gmv) },
          { key: "pesanan", label: "Pesanan", align: "right", render: (r) => formatAngka(r.pesanan) },
          { key: "selesai", label: "Selesai", align: "right", render: (r) => formatAngka(r.selesai) },
          {
            key: "terakhir",
            label: "Order terakhir",
            render: (r) => (r.terakhir ? formatTanggalJam(r.terakhir) : "Belum pernah"),
          },
          {
            key: "sepi",
            label: "Status",
            render: (r) => (
              <span className={`font-semibold ${r.sepi ? "text-[#DC2626]" : "text-[#15803D]"}`}>
                {r.sepi ? "Sepi" : "Aktif"}
              </span>
            ),
          },
          { key: "terdaftar", label: "Terdaftar", render: (r) => formatTanggal(r.terdaftar) },
        ]}
        rows={baris}
        searchFields={["nama", "pemilik"]}
        searchPlaceholder="Cari merchant atau pemilik…"
        emptyTitle="Belum ada merchant"
        emptyMessage="Merchant yang terdaftar akan muncul di sini."
      />
    </div>
  );
};
