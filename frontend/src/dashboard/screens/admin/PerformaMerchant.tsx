/**
 * Performa merchant — peringkat merchant: total penjualan (GMV),
 * jumlah pesanan selesai, rata-rata rating, dan kecepatan memasak
 * (pending → food_ready / packed dari statusHistory). Bisa diurutkan
 * lewat kolom; data dari pesanan & ulasan asli.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, durasiStatus, jumlahFare, namaToko, pesananGmv } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const PerformaMerchantAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const baris = useMemo(() => {
    const m = new Map<string, {
      storeId: string;
      nama: string;
      ownerId: string;
      gmv: number;
      selesai: number;
      batal: number;
      ratings: number[];
      masak: number[];
    }>();
    for (const o of semuaOrder) {
      if (o.type !== "food" && o.type !== "market") continue;
      const sid = (o.storeIds as string[] | undefined)?.[0];
      if (!sid) continue;
      if (!m.has(sid)) {
        const owner = accounts.find((a) => a.storeId === sid);
        m.set(sid, {
          storeId: sid,
          nama: namaToko(accounts, sid),
          ownerId: owner?.id ?? "",
          gmv: 0,
          selesai: 0,
          batal: 0,
          ratings: [],
          masak: [],
        });
      }
      const cur = m.get(sid)!;
      if (o.status === "completed") {
        cur.selesai += 1;
        if (o.paymentState === "paid" || o.paymentState === "cod") cur.gmv += Number(o.fare) || 0;
      }
      if (o.status === "cancelled") cur.batal += 1;
      const r = o.review as { rating?: number } | undefined;
      if (r && typeof r.rating === "number") cur.ratings.push(r.rating);
      const d = durasiStatus(o, "pending", o.type === "food" ? "food_ready" : "packed");
      if (d !== null && d >= 0) cur.masak.push(d);
    }
    return [...m.values()]
      .map((v) => ({
        id: v.storeId,
        nama: v.nama,
        ownerId: v.ownerId,
        gmv: v.gmv,
        selesai: v.selesai,
        batal: v.batal,
        rating:
          v.ratings.length > 0
            ? Number((v.ratings.reduce((a, b) => a + b, 0) / v.ratings.length).toFixed(1))
            : null,
        ulasan: v.ratings.length,
        masakRata:
          v.masak.length > 0
            ? Math.round(v.masak.reduce((a, b) => a + b, 0) / v.masak.length)
            : null,
      }))
      .sort((a, b) => b.gmv - a.gmv);
  }, [semuaOrder, accounts]);

  const totalGmv = useMemo(() => baris.reduce((s, b) => s + b.gmv, 0), [baris]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Merchant dengan pesanan" value={formatAngka(baris.length)} subtext="food & market" updatedAt={lastUpdated} />
        <KpiCard label="Total GMV merchant" value={formatRupiah(totalGmv)} subtext="pesanan selesai yang dibayar" updatedAt={lastUpdated} />
        <KpiCard label="Merchant terbaik (GMV)" value={baris[0]?.nama ?? "—"} subtext={baris[0] ? formatRupiah(baris[0].gmv) : ""} updatedAt={lastUpdated} />
      </div>

      <DataTable
        columns={[
          { key: "nama", label: "Merchant", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "gmv", label: "Penjualan", align: "right", render: (r) => formatRupiah(r.gmv) },
          { key: "selesai", label: "Selesai", align: "right", render: (r) => formatAngka(r.selesai) },
          { key: "batal", label: "Batal", align: "right", render: (r) => formatAngka(r.batal) },
          { key: "rating", label: "Rating", align: "right", render: (r) => (r.rating === null ? "—" : `${r.rating} (${formatAngka(r.ulasan)})`) },
          { key: "masakRata", label: "Rata-rata masak", align: "right", render: (r) => (r.masakRata === null ? "—" : `${formatAngka(r.masakRata)} mnt`) },
        ]}
        rows={baris}
        searchFields={["nama"]}
        searchPlaceholder="Cari merchant…"
        onSelect={(r) => {
          if (r.ownerId) setDetailId(r.ownerId);
        }}
        emptyTitle="Belum ada performa merchant"
        emptyMessage="Pesanan food/market yang selesai akan mengisi peringkat ini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Kecepatan memasak dihitung dari riwayat status (pending → siap);
        merchant tanpa riwayat tampil tanpa angka, bukan perkiraan.
      </p>

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
