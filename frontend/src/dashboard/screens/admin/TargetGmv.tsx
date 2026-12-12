/**
 * Target GMV & meter pencapaian (Fase 4) — realisasi GMV bulan ini
 * (WIB) dibanding target di pengaturan. Target null → EmptyState
 * "belum diatur", bukan meter 0.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ProgressBar } from "../../../components/dashboard/ProgressBar";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatAngka } from "../../format";
import {
  bulanIniKunci,
  daftar,
  labelBulan,
  parseTanggal,
  pengaturan,
  sudahDibayar,
} from "./helpers";

export const TargetGmvAdmin: React.FC = () => {
  const { data, lastUpdated, navigate } = useDashboard();
  const set = useMemo(() => pengaturan(data), [data]);
  const target = set.targetGmvMonthly === null || set.targetGmvMonthly === undefined
    ? null
    : Number(set.targetGmvMonthly);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const gmvBulanIni = useMemo(() => {
    const kunci = bulanIniKunci();
    return semuaOrder.reduce((s, o) => {
      const d = parseTanggal(o.createdAt);
      if (!d) return s;
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return k === kunci && sudahDibayar(o) && o.status !== "cancelled"
        ? s + (Number(o.fare) || 0)
        : s;
    }, 0);
  }, [semuaOrder]);

  const proyeksi = useMemo(() => {
    const now = new Date();
    const hariBerjalan = now.getDate();
    const hariDalamBulan = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return Math.round((gmvBulanIni / Math.max(1, hariBerjalan)) * hariDalamBulan);
  }, [gmvBulanIni]);

  if (target === null) {
    return (
      <EmptyState
        title="Target GMV belum diatur"
        message="Atur Target GMV bulanan di Pengaturan platform untuk melihat meter pencapaian."
      />
    );
  }

  const persen = target > 0 ? Math.min(100, (gmvBulanIni / target) * 100) : 0;
  const sisa = Math.max(0, target - gmvBulanIni);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label={`GMV ${labelBulan(bulanIniKunci())}`} value={formatRupiah(gmvBulanIni)} subtext="realisasi bulan ini" updatedAt={lastUpdated} />
        <KpiCard label="Target GMV bulanan" value={formatRupiah(target)} subtext="dari Pengaturan platform" updatedAt={lastUpdated} />
        <KpiCard label="Sisa ke target" value={formatRupiah(sisa)} subtext={`${persen.toFixed(1)}% tercapai`} tone={persen >= 100 ? "brand" : undefined} updatedAt={lastUpdated} />
      </div>

      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="mb-4 text-base font-semibold text-[#1A1A1A]">
          Pencapaian GMV {labelBulan(bulanIniKunci())}
        </h2>
        <ProgressBar value={gmvBulanIni} target={target} label="Realisasi" formatValue={(v) => formatRupiah(v)} />
        <p className="mt-4 text-sm text-[var(--dash-label)]">
          Proyeksi akhir bulan (linear dari data berjalan):{" "}
          <strong className="text-[#1A1A1A]">{formatRupiah(proyeksi)}</strong>{" "}
          — {target > 0 ? `${((proyeksi / target) * 100).toFixed(1)}% dari target` : "—"}.
        </p>
        <p className="mt-2 text-sm text-[var(--dash-label)]">
          GMV dihitung dari pesanan yang sudah lunas (paid/COD) dan tidak
          batal. Pesanan batal tidak dihitung.
        </p>
        <button
          type="button"
          onClick={() => navigate("/dashboard/admin/pengaturan")}
          className="mt-4 text-sm font-semibold text-[var(--dash-accent)] hover:underline"
        >
          Ubah target di Pengaturan platform →
        </button>
      </div>

      <p className="text-xs text-[var(--dash-label)]">
        Proyeksi dihitung dari GMV bulan ini dibagi hari yang sudah berjalan,
        dikali jumlah hari dalam bulan — angka linear, bukan janji.
      </p>
    </div>
  );
};
