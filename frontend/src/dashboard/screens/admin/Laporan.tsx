/**
 * Laporan berkala & ekspor — ringkasan harian, mingguan, dan bulanan
 * (GMV, order, pengguna baru, top produk, promo, pemasukan, payout,
 * refund, top-up) dihitung dari data asli, dengan tombol ekspor CSV.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, itemPesanan, jumlahFare, parseTanggal, sudahDibayar } from "./helpers";

export const LaporanAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [periode, setPeriode] = useState("hari");

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  const ringkasan = useMemo(() => {
    const now = new Date();
    const dalam = (t: string | undefined, hari: number) => {
      const d = parseTanggal(t);
      if (!d) return false;
      const diffHari = Math.floor((now.getTime() - d.getTime()) / 86400000);
      return diffHari < hari && d.getTime() <= now.getTime();
    };
    const hari = periode === "hari" ? 1 : periode === "minggu" ? 7 : 30;

    const orderPeriode = semuaOrder.filter((o) => dalam(o.createdAt, hari));
    const lunas = orderPeriode.filter((o) => sudahDibayar(o) && o.status !== "cancelled");
    const gmv = jumlahFare(lunas);
    const penggunaBaru = accounts.filter((a) => dalam(a.createdAt, hari)).length;

    const pemasukan = semuaTx
      .filter((t) => t.kind === "payment" && dalam(t.createdAt, hari))
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const payout = semuaTx
      .filter((t) => (t.kind === "payout_merchant" || t.kind === "payout_driver") && dalam(t.createdAt, hari))
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const refund = semuaTx
      .filter((t) => t.kind === "refund" && dalam(t.createdAt, hari))
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const topup = semuaTx
      .filter((t) => t.kind === "topup" && dalam(t.createdAt, hari))
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);

    const qty = new Map<string, { nama: string; qty: number; nilai: number }>();
    for (const o of lunas) {
      for (const it of itemPesanan(o)) {
        const cur = qty.get(String(it.productId)) ?? { nama: String(it.name), qty: 0, nilai: 0 };
        cur.qty += Number(it.quantity) || 0;
        cur.nilai += (Number(it.price) || 0) * (Number(it.quantity) || 0);
        qty.set(String(it.productId), cur);
      }
    }
    const topProduk = [...qty.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
    const diskonPromo = orderPeriode.reduce((s, o) => s + (Number(o.discount) || 0), 0);

    return {
      orderPeriode: orderPeriode.length,
      lunas: lunas.length,
      gmv,
      penggunaBaru,
      pemasukan,
      payout,
      refund,
      topup,
      topProduk,
      diskonPromo,
    };
  }, [periode, semuaOrder, semuaTx, accounts]);

  const labelPeriode = periode === "hari" ? "Hari ini" : periode === "minggu" ? "7 hari terakhir" : "30 hari terakhir";

  return (
    <div className="space-y-5">
      <Tabs
        tabs={[
          { value: "hari", label: "Harian" },
          { value: "minggu", label: "Mingguan" },
          { value: "bulan", label: "Bulanan" },
        ]}
        value={periode}
        onChange={setPeriode}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={`GMV (${labelPeriode})`} value={formatRupiah(ringkasan.gmv)} subtext={`${formatAngka(ringkasan.lunas)} pesanan lunas`} updatedAt={lastUpdated} />
        <KpiCard label={`Pesanan (${labelPeriode})`} value={formatAngka(ringkasan.orderPeriode)} subtext={`${formatAngka(ringkasan.penggunaBaru)} pengguna baru`} updatedAt={lastUpdated} />
        <KpiCard label={`Pemasukan (${labelPeriode})`} value={formatRupiah(ringkasan.pemasukan)} subtext="transaksi payment" updatedAt={lastUpdated} />
        <KpiCard label={`Payout keluar (${labelPeriode})`} value={formatRupiah(ringkasan.payout)} subtext="merchant + driver" updatedAt={lastUpdated} />
        <KpiCard label={`Refund (${labelPeriode})`} value={formatRupiah(ringkasan.refund)} subtext="ke ZetaPay pembeli" updatedAt={lastUpdated} />
        <KpiCard label={`Top-up (${labelPeriode})`} value={formatRupiah(ringkasan.topup)} subtext="uang masuk dari top-up" updatedAt={lastUpdated} />
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Top 5 produk ({labelPeriode})</h2>
        {ringkasan.topProduk.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dash-label)]">Belum ada penjualan pada periode ini.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {ringkasan.topProduk.map((p, i) => (
              <li key={p.nama} className="flex items-center justify-between text-sm">
                <span>
                  {i + 1}. <span className="font-semibold">{p.nama}</span>
                </span>
                <span className="text-[var(--dash-label)]">
                  {formatAngka(p.qty)} terjual · {formatRupiah(p.nilai)}
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-4 text-sm text-[var(--dash-label)]">
          Total diskon promo pada periode ini:{" "}
          <strong className="text-[#1A1A1A]">{formatRupiah(ringkasan.diskonPromo)}</strong>
        </p>
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="mb-4 text-base font-semibold text-[#1A1A1A]">Ekspor laporan</h2>
        <div className="flex flex-wrap gap-3">
          <ExportButton
            data={semuaOrder}
            columns={[
              { key: "id", label: "ID" },
              { key: "code", label: "Kode" },
              { key: "type", label: "Layanan" },
              { key: "status", label: "Status" },
              { key: "paymentState", label: "Pembayaran" },
              { key: "customerName", label: "Pembeli" },
              { key: "fare", label: "Total (Rp)" },
              { key: "createdAt", label: "Dibuat" },
            ]}
            fileName="zeta-laporan-orders"
            label="Ekspor pesanan (CSV)"
          />
          <ExportButton
            data={semuaTx}
            columns={[
              { key: "id", label: "ID" },
              { key: "kind", label: "Jenis" },
              { key: "userId", label: "Pengguna" },
              { key: "orderId", label: "Pesanan" },
              { key: "amount", label: "Jumlah (Rp)" },
              { key: "createdAt", label: "Dibuat" },
            ]}
            fileName="zeta-laporan-wallet-tx"
            label="Ekspor transaksi dompet (CSV)"
          />
        </div>
        <p className="mt-3 text-sm text-[var(--dash-label)]">
          Laporan ini dihitung dari data yang sedang dimuat (bootstrap
          terfilter admin). Perlu diunduh ulang bila data berubah.
        </p>
      </div>
    </div>
  );
};
