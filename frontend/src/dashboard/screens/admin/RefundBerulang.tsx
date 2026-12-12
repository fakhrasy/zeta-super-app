/**
 * Monitor refund & cancel berulang — pembeli atau merchant dengan pola
 * batal bayar + refund berulang, lengkap dengan total rupiah yang
 * sudah dikembalikan.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, namaAkun, namaTokoOrder, parseTanggal } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const RefundBerulangAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [tab, setTab] = useState("pembeli");
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const perPembeli = useMemo(() => {
    const m = new Map<string, { refund: number; total: number; batal: number }>();
    for (const t of semuaTx.filter((x) => x.kind === "refund")) {
      const k = String(t.userId);
      const cur = m.get(k) ?? { refund: 0, total: 0, batal: 0 };
      cur.refund += 1;
      cur.total += Number(t.amount) || 0;
      m.set(k, cur);
    }
    for (const o of semuaOrder.filter((x) => x.status === "cancelled")) {
      const k = String(o.customerId);
      const cur = m.get(k) ?? { refund: 0, total: 0, batal: 0 };
      cur.batal += 1;
      m.set(k, cur);
    }
    return [...m.entries()]
      .map(([uid, v]) => ({ id: uid, nama: namaAkun(accounts, uid), ...v }))
      .filter((v) => v.refund >= 3 || v.batal >= 5)
      .sort((a, b) => b.total - a.total);
  }, [semuaTx, semuaOrder, accounts]);

  const perMerchant = useMemo(() => {
    const m = new Map<string, { batal: number; refund: number; total: number }>();
    const refundPerOrder = new Map<string, number>();
    for (const t of semuaTx.filter((x) => x.kind === "refund" && x.orderId)) {
      refundPerOrder.set(String(t.orderId), (refundPerOrder.get(String(t.orderId)) ?? 0) + (Number(t.amount) || 0));
    }
    for (const o of semuaOrder.filter((x) => x.status === "cancelled")) {
      const sid = (o.storeIds as string[] | undefined)?.[0];
      if (!sid) continue;
      const cur = m.get(sid) ?? { batal: 0, refund: 0, total: 0 };
      cur.batal += 1;
      const rf = refundPerOrder.get(String(o.id)) ?? 0;
      if (rf > 0) {
        cur.refund += 1;
        cur.total += rf;
      }
      m.set(sid, cur);
    }
    return [...m.entries()]
      .map(([sid, v]) => ({
        id: sid,
        nama: namaTokoOrder(accounts, { storeIds: [sid] } as never),
        ownerId: accounts.find((a) => a.storeId === sid)?.id ?? "",
        ...v,
      }))
      .filter((v) => v.batal >= 3)
      .sort((a, b) => b.batal - a.batal);
  }, [semuaTx, semuaOrder, accounts]);

  const totalRefund = useMemo(
    () => semuaTx.filter((t) => t.kind === "refund").reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [semuaTx],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total refund tercatat" value={formatRupiah(totalRefund)} subtext={`${formatAngka(semuaTx.filter((t) => t.kind === "refund").length)} refund`} updatedAt={lastUpdated} />
        <KpiCard label="Pembeli berulang" value={formatAngka(perPembeli.length)} subtext="refund ≥3 atau batal ≥5" updatedAt={lastUpdated} />
        <KpiCard label="Merchant berulang" value={formatAngka(perMerchant.length)} subtext="batal ≥3" updatedAt={lastUpdated} />
      </div>

      <Tabs
        tabs={[
          { value: "pembeli", label: "Pembeli", count: perPembeli.length },
          { value: "merchant", label: "Merchant", count: perMerchant.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "pembeli" ? (
        <DataTable
          columns={[
            { key: "nama", label: "Pembeli", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "refund", label: "Refund", align: "right", render: (r) => formatAngka(r.refund) },
            { key: "batal", label: "Pesanan batal", align: "right", render: (r) => formatAngka(r.batal) },
            { key: "total", label: "Total dikembalikan", align: "right", render: (r) => <span className="font-semibold text-[#DC2626]">{formatRupiah(r.total)}</span> },
          ]}
          rows={perPembeli}
          searchFields={["nama"]}
          searchPlaceholder="Cari nama pembeli…"
          onSelect={(r) => setDetailId(r.id)}
          emptyTitle="Tidak ada pembeli dengan refund/cancel berulang"
          emptyMessage="Pembeli dengan ≥3 refund atau ≥5 pembatalan akan muncul di sini."
        />
      ) : (
        <DataTable
          columns={[
            { key: "nama", label: "Merchant", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "batal", label: "Pesanan batal", align: "right", render: (r) => formatAngka(r.batal) },
            { key: "refund", label: "Refund terkait", align: "right", render: (r) => formatAngka(r.refund) },
            { key: "total", label: "Total dikembalikan", align: "right", render: (r) => <span className="font-semibold text-[#DC2626]">{formatRupiah(r.total)}</span> },
          ]}
          rows={perMerchant}
          searchFields={["nama"]}
          searchPlaceholder="Cari merchant…"
          onSelect={(r) => {
            if (r.ownerId) setDetailId(r.ownerId);
          }}
          emptyTitle="Tidak ada merchant dengan cancel berulang"
          emptyMessage="Merchant dengan ≥3 pesanan batal akan muncul di sini."
        />
      )}

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
