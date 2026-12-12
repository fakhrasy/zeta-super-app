/**
 * Pantau retur & komplain bermasalah — agregat per merchant (retur
 * berulang) dan per pembeli (komplain terbanyak), retur yang melewati
 * batas wajar, plus antrean retur terbuka yang belum diputuskan.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatAngka, formatRupiah, formatTanggalJam } from "../../format";
import { daftar, namaAkun, parseTanggal } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const ReturBermasalahAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const perMerchant = useMemo(() => {
    const m = new Map<string, { jumlah: number; terbuka: number; nilai: number }>();
    for (const r of semuaReturns) {
      const k = String(r.sellerId);
      const cur = m.get(k) ?? { jumlah: 0, terbuka: 0, nilai: 0 };
      cur.jumlah += 1;
      if (r.status === "open") cur.terbuka += 1;
      cur.nilai += Number(r.refundAmount) || 0;
      m.set(k, cur);
    }
    return [...m.entries()]
      .map(([sid, v]) => {
        const owner = accounts.find((a) => a.storeId === sid);
        return { id: sid, nama: owner?.storeName ?? sid, ownerId: owner?.id ?? "", ...v };
      })
      .filter((v) => v.jumlah >= 3)
      .sort((a, b) => b.jumlah - a.jumlah);
  }, [semuaReturns, accounts]);

  const perPembeli = useMemo(() => {
    const m = new Map<string, { jumlah: number; nilai: number }>();
    for (const r of semuaReturns) {
      const k = String(r.buyerId);
      const cur = m.get(k) ?? { jumlah: 0, nilai: 0 };
      cur.jumlah += 1;
      cur.nilai += Number(r.refundAmount) || 0;
      m.set(k, cur);
    }
    return [...m.entries()]
      .map(([uid, v]) => ({ id: uid, nama: namaAkun(accounts, uid), ...v }))
      .filter((v) => v.jumlah >= 3)
      .sort((a, b) => b.jumlah - a.jumlah);
  }, [semuaReturns, accounts]);

  const melewatiWajar = useMemo(() => {
    const now = Date.now();
    return semuaReturns
      .filter((r) => r.status === "open")
      .filter((r) => {
        const d = parseTanggal(r.createdAt);
        return d !== null && now - d.getTime() > 3 * 24 * 3600 * 1000;
      })
      .map((r) => {
        const o = semuaOrder.find((x) => String(x.id) === String(r.orderId));
        return {
          id: String(r.id),
          code: o ? String(o.code ?? r.orderId) : String(r.orderId),
          buyer: namaAkun(accounts, r.buyerId),
          seller: accounts.find((a) => a.storeId === String(r.sellerId))?.storeName ?? String(r.sellerId),
          reason: String(r.reason ?? ""),
          nilai: Number(r.refundAmount) || 0,
          dibuat: String(r.createdAt ?? ""),
        };
      });
  }, [semuaReturns, semuaOrder, accounts]);

  const returTerbuka = useMemo(() => semuaReturns.filter((r) => r.status === "open"), [semuaReturns]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Retur terbuka" value={formatAngka(returTerbuka.length)} subtext="belum diputuskan admin" tone={returTerbuka.length > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Terbuka >3 hari" value={formatAngka(melewatiWajar.length)} subtext="melewati batas wajar" tone={melewatiWajar.length > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Total retur" value={formatAngka(semuaReturns.length)} subtext="sepanjang waktu" updatedAt={lastUpdated} />
      </div>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Merchant dengan retur berulang (≥3)</h2>
        <DataTable
          columns={[
            { key: "nama", label: "Merchant", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "jumlah", label: "Retur", align: "right", render: (r) => formatAngka(r.jumlah) },
            { key: "terbuka", label: "Terbuka", align: "right", render: (r) => formatAngka(r.terbuka) },
            { key: "nilai", label: "Nilai retur", align: "right", render: (r) => formatRupiah(r.nilai) },
          ]}
          rows={perMerchant}
          searchFields={["nama"]}
          searchPlaceholder="Cari merchant…"
          onSelect={(r) => { if (r.ownerId) setDetailId(r.ownerId); }}
          emptyTitle="Tidak ada merchant dengan retur berulang"
          emptyMessage="Merchant dengan ≥3 pengajuan retur akan muncul di sini."
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Pembeli dengan komplain terbanyak (≥3 retur)</h2>
        <DataTable
          columns={[
            { key: "nama", label: "Pembeli", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "jumlah", label: "Retur diajukan", align: "right", render: (r) => formatAngka(r.jumlah) },
            { key: "nilai", label: "Nilai retur", align: "right", render: (r) => formatRupiah(r.nilai) },
          ]}
          rows={perPembeli}
          searchFields={["nama"]}
          searchPlaceholder="Cari nama pembeli…"
          onSelect={(r) => setDetailId(r.id)}
          emptyTitle="Tidak ada pembeli dengan retur berulang"
          emptyMessage="Pembeli dengan ≥3 pengajuan retur akan muncul di sini."
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Retur terbuka melewati 3 hari</h2>
        <DataTable
          columns={[
            { key: "code", label: "Pesanan", render: (r) => <span className="font-semibold">{r.code}</span> },
            { key: "buyer", label: "Pembeli", render: (r) => r.buyer },
            { key: "seller", label: "Merchant", render: (r) => r.seller },
            { key: "reason", label: "Alasan", render: (r) => r.reason },
            { key: "nilai", label: "Nilai", align: "right", render: (r) => formatRupiah(r.nilai) },
            { key: "dibuat", label: "Diajukan", render: (r) => formatTanggalJam(r.dibuat) },
          ]}
          rows={melewatiWajar}
          searchFields={["code", "buyer", "seller", "reason"]}
          searchPlaceholder="Cari pesanan, pembeli, atau merchant…"
          emptyTitle="Tidak ada retur terbuka yang melewati 3 hari"
          emptyMessage="Retur terbuka lebih dari 3 hari tanpa keputusan akan muncul di sini."
        />
      </section>

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
