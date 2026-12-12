/**
 * Keuangan — KPI keuangan harian (GMV, pemasukan lunas, payout keluar,
 * refund keluar), arus kas 12 bulan (pemasukan vs payout vs refund),
 * dan pemasukan per layanan (Belanja vs Makanan vs Ride vs Kirim).
 * Semua angka dari orders + walletTx asli.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { ExportXlsxPdfButtons } from "../../../components/dashboard/ExportXlsxPdfButtons";
import { formatRupiah, formatAngka } from "../../format";
import {
  bulanTerakhir,
  daftar,
  isHariIni,
  jumlahFare,
  labelBulan,
  labelLayanan,
  pesananGmv,
} from "./helpers";

export const KeuanganAdmin: React.FC = () => {
  const { data, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  const orderHariIni = useMemo(() => semuaOrder.filter((o) => isHariIni(o.createdAt)), [semuaOrder]);
  const gmvHariIni = useMemo(() => jumlahFare(pesananGmv(orderHariIni)), [orderHariIni]);

  const txHariIni = useMemo(() => semuaTx.filter((t) => isHariIni(t.createdAt)), [semuaTx]);
  const payoutKeluar = useMemo(
    () =>
      txHariIni
        .filter((t) => t.kind === "payout_merchant" || t.kind === "payout_driver")
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [txHariIni],
  );
  const refundKeluar = useMemo(
    () =>
      txHariIni
        .filter((t) => t.kind === "refund")
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [txHariIni],
  );

  const bulanan = useMemo(() => {
    const bulan = bulanTerakhir(12);
    return bulan.map((b) => {
      const pemasukan = jumlahFare(
        pesananGmv(semuaOrder).filter(
          (o) => typeof o.createdAt === "string" && o.createdAt.slice(0, 7) === b,
        ),
      );
      const payout = semuaTx
        .filter(
          (t) =>
            (t.kind === "payout_merchant" || t.kind === "payout_driver") &&
            typeof t.createdAt === "string" &&
            t.createdAt.slice(0, 7) === b,
        )
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const refund = semuaTx
        .filter(
          (t) =>
            t.kind === "refund" &&
            typeof t.createdAt === "string" &&
            t.createdAt.slice(0, 7) === b,
        )
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      return { bulan: b, pemasukan, payout, refund, bersih: pemasukan - payout - refund };
    });
  }, [semuaOrder, semuaTx]);

  const perLayanan = useMemo(() => {
    const gmv = pesananGmv(semuaOrder);
    return ["market", "food", "ride", "car", "send"].map((type) => ({
      label: labelLayanan(type),
      value: jumlahFare(gmv.filter((o) => o.type === type)),
    }));
  }, [semuaOrder]);

  // Baris tabel rincian (urutan tampil: bulan terbaru dulu) — inilah
  // yang diekspor; kolom & Rupiah sama persis dengan yang tampil.
  const barisEkspor = useMemo(() => [...bulanan].reverse(), [bulanan]);
  const kolomEkspor = useMemo(
    () => [
      { key: "bulan", label: "Bulan", format: (_v: unknown, r: (typeof barisEkspor)[number]) => labelBulan(r.bulan) },
      { key: "pemasukan", label: "Pemasukan", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      { key: "payout", label: "Payout", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      { key: "refund", label: "Refund", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      { key: "bersih", label: "Bersih", format: (v: unknown) => formatRupiah(Number(v) || 0) },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="GMV hari ini"
          value={formatRupiah(gmvHariIni)}
          subtext={`dari ${formatAngka(pesananGmv(orderHariIni).length)} pesanan lunas`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pemasukan dari pesanan lunas hari ini"
          value={formatRupiah(gmvHariIni)}
          subtext="total fare pesanan paid/COD yang tidak batal"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Payout keluar hari ini"
          value={formatRupiah(payoutKeluar)}
          subtext="kredit merchant + driver hari ini"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Refund keluar hari ini"
          value={formatRupiah(refundKeluar)}
          subtext="refund ke ZetaPay pembeli hari ini"
          tone={refundKeluar > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Arus kas 12 bulan"
          subtitle="Pemasukan dari pesanan lunas versus payout & refund"
          series={[
            {
              label: "Masuk",
              data: bulanan.map((b) => ({ label: labelBulan(b.bulan), value: b.pemasukan })),
              color: "var(--dash-accent)",
            },
            {
              label: "Keluar",
              data: bulanan.map((b) => ({
                label: labelBulan(b.bulan),
                value: b.payout + b.refund,
              })),
              color: "#DC2626",
            },
          ]}
          type="line"
          formatValue={formatRupiah}
          emptyTitle="Belum ada arus kas"
          emptyMessage="Arus kas dari pesanan lunas akan muncul di grafik ini."
        />
        <ChartCard
          title="Pemasukan per layanan"
          subtitle="Total fare pesanan lunas per jenis layanan"
          data={perLayanan}
          type="bar"
          formatValue={formatRupiah}
          emptyTitle="Belum ada pemasukan per layanan"
          emptyMessage="Pesanan lunas per layanan akan muncul di sini."
        />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Rincian arus kas per bulan</h2>
          <ExportXlsxPdfButtons
            data={barisEkspor}
            columns={kolomEkspor}
            fileBase="Laporan-Keuangan"
            judulPdf="Laporan Keuangan — Admin ZETA"
          />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead>
              <tr className="bg-[var(--dash-page)] text-left">
                <th className="px-4 py-3 text-xs font-semibold text-[var(--dash-label)]">Bulan</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--dash-label)]">Pemasukan</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--dash-label)]">Payout</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--dash-label)]">Refund</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-[var(--dash-label)]">Bersih</th>
              </tr>
            </thead>
            <tbody>
              {[...bulanan].reverse().map((b) => (
                <tr key={b.bulan} className="border-t border-[#E5E7EB]">
                  <td className="px-4 py-3 font-medium">{labelBulan(b.bulan)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(b.pemasukan)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(b.payout)}</td>
                  <td className="px-4 py-3 text-right">{formatRupiah(b.refund)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatRupiah(b.bersih)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-[var(--dash-label)]">
          Pemasukan = total fare pesanan lunas (paid/COD, tidak batal) pada bulan itu.
          Payout & refund = transaksi dompet pada bulan itu. Angka bersih hanya
          selisih ketiganya, bukan laba platform — komisi platform saat ini 0%.
        </p>
      </section>
    </div>
  );
};
