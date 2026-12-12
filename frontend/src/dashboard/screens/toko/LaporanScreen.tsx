/**
 * Laporan keuangan toko — Fase 1.
 * Ringkasan harian, mingguan, dan bulanan (penjualan kotor, refund,
 * penghasilan bersih) + grafik penghasilan 14 hari + unduh CSV.
 */
import React, { useMemo, useState } from "react";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { DateRangePicker } from "../../../components/dashboard/DateRangePicker";
import type { DateRange } from "../../../components/dashboard/DateRangePicker";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { formatAngka, formatRupiah, formatTanggal, formatTanggalJam } from "../../format";
import { tambahHariYmd, hariIniWib, useToko, wibYmd } from "./helpers";

type Periode = "harian" | "mingguan" | "bulanan";

export const LaporanScreen: React.FC = () => {
  const toko = useToko();
  const [periode, setPeriode] = useState<Periode>("harian");
  const [rentang, setRentang] = useState<DateRange>(() => {
    const h = hariIniWib();
    return { from: tambahHariYmd(h, -29), to: h };
  });

  const grafik = useMemo(() => {
    const out: Array<{ label: string; value: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const hari = tambahHariYmd(hariIniWib(), -i);
      const nilai = toko.walletTx
        .filter((t) => t.kind === "payout_merchant" && wibYmd(t.createdAt) === hari)
        .reduce((s, t) => s + Number(t.amount ?? 0), 0);
      out.push({ label: hari.slice(5), value: nilai });
    }
    return out;
  }, [toko.walletTx]);

  const baris = useMemo(() => {
    const kunci = (d: Date | string): string => {
      const ymd = wibYmd(d);
      if (!ymd) return "";
      if (periode === "harian") return ymd;
      if (periode === "mingguan") {
        // Awal minggu (Senin) dari tanggal WIB — aritmetika UTC murni,
        // bukan `new Date(ymd+"T00:00:00+07:00")` + toISOString (geser
        // 1 hari lebih awal karena 00:00 WIB = 17:00 UTC hari sebelumnya).
        const [y, m, d] = ymd.split("-").map(Number);
        const hari = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
        return `Minggu ${tambahHariYmd(ymd, -hari)}`;
      }
      return ymd.slice(0, 7);
    };
    const map = new Map<string, { kotor: number; refund: number; bersih: number; pesanan: number }>();
    const dalamRentang = (v: unknown) => {
      const ymd = wibYmd(v);
      if (!ymd) return false;
      if (rentang.from && ymd < rentang.from) return false;
      if (rentang.to && ymd > rentang.to) return false;
      return true;
    };
    toko.walletTx.forEach((t) => {
      if (!dalamRentang(t.createdAt)) return;
      const k = kunci(t.createdAt);
      if (!k) return;
      const cur = map.get(k) ?? { kotor: 0, refund: 0, bersih: 0, pesanan: 0 };
      if (t.kind === "payout_merchant") {
        cur.kotor += Number(t.amount ?? 0);
        cur.bersih += Number(t.amount ?? 0);
        cur.pesanan += 1;
      } else if (t.kind === "payout_reversal_merchant" || t.kind === "refund") {
        cur.refund += Math.abs(Number(t.amount ?? 0));
        cur.bersih += Number(t.amount ?? 0);
      }
      map.set(k, cur);
    });
    return [...map.entries()]
      .map(([periodeLabel, v]) => ({ id: periodeLabel, periode: periodeLabel, ...v }))
      .sort((a, b) => (a.periode < b.periode ? 1 : -1));
  }, [toko.walletTx, periode, rentang]);

  const total = baris.reduce(
    (s, r) => ({ kotor: s.kotor + r.kotor, refund: s.refund + r.refund, bersih: s.bersih + r.bersih, pesanan: s.pesanan + r.pesanan }),
    { kotor: 0, refund: 0, bersih: 0, pesanan: 0 },
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Periode laporan">
          {(
            [
              { v: "harian", label: "Harian" },
              { v: "mingguan", label: "Mingguan" },
              { v: "bulanan", label: "Bulanan" },
            ] as const
          ).map((p) => (
            <button
              key={p.v}
              type="button"
              aria-pressed={periode === p.v}
              onClick={() => setPeriode(p.v)}
              className={`min-h-11 rounded-lg px-4 text-sm font-semibold ${
                periode === p.v ? "bg-[var(--dash-accent)] text-white" : "border border-[#E5E7EB] bg-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <ExportButton
          data={baris}
          columns={[
            { key: "periode", label: "Periode" },
            { key: "kotor", label: "Penjualan kotor (Rp)", format: (v) => String(v) },
            { key: "refund", label: "Refund (Rp)", format: (v) => String(v) },
            { key: "bersih", label: "Penghasilan bersih (Rp)", format: (v) => String(v) },
            { key: "pesanan", label: "Pesanan" },
          ]}
          fileName="laporan-keuangan-toko"
          label="Unduh CSV"
        />
      </div>

      <DateRangePicker value={rentang} onChange={setRentang} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Penjualan kotor</p>
          <p className="mt-1 text-2xl font-bold">{formatRupiah(total.kotor)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Refund & reversal</p>
          <p className="mt-1 text-2xl font-bold text-[#DC2626]">-{formatRupiah(total.refund)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Penghasilan bersih</p>
          <p className="mt-1 text-2xl font-bold text-[#15803D]">{formatRupiah(total.bersih)}</p>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">Pesanan berbayar</p>
          <p className="mt-1 text-2xl font-bold">{formatAngka(total.pesanan)}</p>
        </div>
      </div>

      <ChartCard
        title="Grafik penghasilan 14 hari"
        subtitle="Subtotal yang dikredit per hari (payout_merchant)"
        data={grafik}
        type="line"
        formatValue={formatRupiah}
      />

      <DataTable
        columns={[
          { key: "periode", label: "Periode", render: (r) => (periode === "harian" ? formatTanggal(r.periode) : r.periode) },
          { key: "kotor", label: "Penjualan kotor", align: "right", render: (r) => formatRupiah(r.kotor) },
          { key: "refund", label: "Refund", align: "right", render: (r) => (r.refund > 0 ? `-${formatRupiah(r.refund)}` : "—") },
          { key: "bersih", label: "Penghasilan bersih", align: "right", render: (r) => formatRupiah(r.bersih) },
          { key: "pesanan", label: "Pesanan", align: "right", render: (r) => formatAngka(r.pesanan) },
        ]}
        rows={baris as Array<{ id: string; periode: string; kotor: number; refund: number; bersih: number; pesanan: number }>}
        searchFields={["periode"]}
        emptyTitle="Belum ada laporan"
        emptyMessage="Pilih rentang tanggal lain atau tunggu transaksi masuk."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Laporan dihitung dari riwayat dompet yang dibuat server (walletTx). Terakhir diperbarui{" "}
        {formatTanggalJam(toko.lastUpdated)} WIB.
      </p>
    </div>
  );
};
