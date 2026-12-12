/**
 * Leaderboard merchant & driver — peringkat bulanan: penjualan
 * terbanyak, rating tertinggi, dan penyelesaian tercepat (waktu
 * antar rata-rata driver dari statusHistory). Semua dari data asli.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { LeaderboardCard } from "../../../components/dashboard/LeaderboardCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, durasiStatus, jumlahFare, namaAkun, namaToko, pesananGmv } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const LeaderboardAdmin: React.FC = () => {
  const { data, accounts } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const merchantGmv = useMemo(() => {
    const m = new Map<string, { nama: string; ownerId: string; gmv: number; selesai: number }>();
    for (const o of pesananGmv(semuaOrder)) {
      if (o.type !== "food" && o.type !== "market") continue;
      const sid = (o.storeIds as string[] | undefined)?.[0];
      if (!sid) continue;
      const cur = m.get(sid) ?? {
        nama: namaToko(accounts, sid),
        ownerId: accounts.find((a) => a.storeId === sid)?.id ?? "",
        gmv: 0,
        selesai: 0,
      };
      cur.gmv += Number(o.fare) || 0;
      if (o.status === "completed") cur.selesai += 1;
      m.set(sid, cur);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.gmv - a.gmv);
  }, [semuaOrder, accounts]);

  const merchantRating = useMemo(() => {
    const m = new Map<string, { nama: string; ownerId: string; ratings: number[] }>();
    for (const o of semuaOrder) {
      const r = o.review as { rating?: number } | undefined;
      if (!r || typeof r.rating !== "number") continue;
      for (const sid of (o.storeIds as string[] | undefined) ?? []) {
        const cur = m.get(sid) ?? {
          nama: namaToko(accounts, sid),
          ownerId: accounts.find((a) => a.storeId === sid)?.id ?? "",
          ratings: [],
        };
        cur.ratings.push(r.rating);
        m.set(sid, cur);
      }
    }
    return [...m.entries()]
      .map(([id, v]) => ({
        id,
        nama: v.nama,
        ownerId: v.ownerId,
        rating: v.ratings.reduce((a, b) => a + b, 0) / v.ratings.length,
        jumlah: v.ratings.length,
      }))
      .filter((v) => v.jumlah >= 3)
      .sort((a, b) => b.rating - a.rating);
  }, [semuaOrder, accounts]);

  const driverSelesai = useMemo(() => {
    const m = new Map<string, { nama: string; selesai: number; payout: number }>();
    for (const o of semuaOrder.filter((x) => x.status === "completed" && x.driverId)) {
      const id = String(o.driverId);
      const cur = m.get(id) ?? { nama: namaAkun(accounts, id), selesai: 0, payout: 0 };
      cur.selesai += 1;
      if (o.payoutDriverCredited) cur.payout += Number(o.payoutDriverAmount) || 0;
      m.set(id, cur);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.selesai - a.selesai);
  }, [semuaOrder, accounts]);

  const driverTercepat = useMemo(() => {
    const m = new Map<string, { nama: string; durasi: number[] }>();
    for (const o of semuaOrder.filter((x) => x.status === "completed" && x.driverId)) {
      const d = durasiStatus(o, "driver_assigned", "completed");
      if (d === null || d < 0) continue;
      const id = String(o.driverId);
      const cur = m.get(id) ?? { nama: namaAkun(accounts, id), durasi: [] };
      cur.durasi.push(d);
      m.set(id, cur);
    }
    return [...m.entries()]
      .map(([id, v]) => ({
        id,
        nama: v.nama,
        rata: Math.round(v.durasi.reduce((a, b) => a + b, 0) / v.durasi.length),
        jumlah: v.durasi.length,
      }))
      .filter((v) => v.jumlah >= 3)
      .sort((a, b) => a.rata - b.rata);
  }, [semuaOrder, accounts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <LeaderboardCard
          title="Merchant — penjualan terbanyak"
          subtitle="GMV pesanan lunas"
          rows={merchantGmv.slice(0, 10).map((m) => ({
            id: m.id,
            name: m.nama,
            value: formatRupiah(m.gmv),
            subtitle: `${formatAngka(m.selesai)} pesanan selesai`,
          }))}
          onSelect={(r) => {
            const m = merchantGmv.find((x) => x.id === r.id);
            if (m?.ownerId) setDetailId(m.ownerId);
          }}
          emptyTitle="Belum ada penjualan merchant"
          emptyMessage="Penjualan merchant akan mengisi peringkat ini."
        />
        <LeaderboardCard
          title="Merchant — rating tertinggi"
          subtitle="Minimal 3 ulasan"
          rows={merchantRating.slice(0, 10).map((m) => ({
            id: m.id,
            name: m.nama,
            value: `${m.rating.toFixed(1)} / 5`,
            subtitle: `${formatAngka(m.jumlah)} ulasan`,
          }))}
          onSelect={(r) => {
            const m = merchantRating.find((x) => x.id === r.id);
            if (m?.ownerId) setDetailId(m.ownerId);
          }}
          emptyTitle="Belum ada rating merchant"
          emptyMessage="Merchant dengan minimal 3 ulasan akan muncul di sini."
        />
        <LeaderboardCard
          title="Driver — penyelesaian terbanyak"
          subtitle="Pesanan selesai"
          rows={driverSelesai.slice(0, 10).map((d) => ({
            id: d.id,
            name: d.nama,
            value: `${formatAngka(d.selesai)} selesai`,
            subtitle: `Total diterima ${formatRupiah(d.payout)}`,
          }))}
          onSelect={(r) => setDetailId(r.id)}
          emptyTitle="Belum ada penyelesaian driver"
          emptyMessage="Pesanan yang diselesaikan driver akan mengisi peringkat ini."
        />
        <LeaderboardCard
          title="Driver — pengantaran tercepat"
          subtitle="Rata-rata driver_assigned → selesai, minimal 3 pesanan"
          rows={driverTercepat.slice(0, 10).map((d) => ({
            id: d.id,
            name: d.nama,
            value: `${formatAngka(d.rata)} menit`,
            subtitle: `${formatAngka(d.jumlah)} pesanan tercatat`,
          }))}
          onSelect={(r) => setDetailId(r.id)}
          emptyTitle="Belum ada data kecepatan antar"
          emptyMessage="Kecepatan antar dihitung dari riwayat status; driver dengan minimal 3 pesanan tercatat akan muncul di sini."
        />
      </div>

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
