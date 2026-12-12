/**
 * Pengguna baru & retensi (Fase 4) — grafik pendaftar baru per bulan
 * (dari createdAt profil) dan pembeli repeat vs pembeli sekali saja
 * (dari pesanan per customerId). Catatan: createdAt seed lama memakai
 * format campur (“Januari 2026”, “2026-01-10”) — yang tidak bisa
 * diurai ke bulan tampil sebagai “tanpa tanggal”.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatAngka, formatTanggal } from "../../format";
import { bulanTerakhir, daftar, kunciBulan, labelBulan, parseTanggal } from "./helpers";

export const RetensiAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const pendaftar = useMemo(() => {
    const bulan = bulanTerakhir(12);
    const hitung = new Map<string, number>();
    let tanpaTanggal = 0;
    for (const a of accounts) {
      const d = parseTanggal(a.createdAt);
      if (!d) {
        tanpaTanggal += 1;
        continue;
      }
      const k = kunciBulan(d);
      hitung.set(k, (hitung.get(k) ?? 0) + 1);
    }
    return {
      data: bulan.map((b) => ({ label: labelBulan(b), value: hitung.get(b) ?? 0 })),
      tanpaTanggal,
    };
  }, [accounts]);

  const retensi = useMemo(() => {
    const perPembeli = new Map<string, number>();
    for (const o of semuaOrder.filter((x) => x.status === "completed")) {
      const k = String(o.customerId);
      perPembeli.set(k, (perPembeli.get(k) ?? 0) + 1);
    }
    const repeat = [...perPembeli.values()].filter((n) => n >= 2).length;
    const sekali = [...perPembeli.values()].filter((n) => n === 1).length;
    return { repeat, sekali, total: perPembeli.size };
  }, [semuaOrder]);

  const pembeliBaruBulanIni = useMemo(() => {
    const b = kunciBulan(new Date());
    return accounts.filter((a) => {
      const d = parseTanggal(a.createdAt);
      return d !== null && kunciBulan(d) === b;
    }).length;
  }, [accounts]);

  const barisPembeli = useMemo(() => {
    const perPembeli = new Map<string, number>();
    for (const o of semuaOrder.filter((x) => x.status === "completed")) {
      const k = String(o.customerId);
      perPembeli.set(k, (perPembeli.get(k) ?? 0) + 1);
    }
    return accounts
      .filter((a) => a.role === "buyer")
      .map((a) => ({ ...a, pesanan: perPembeli.get(a.id) ?? 0, createdAt: a.createdAt }))
      .sort((a, b) => b.pesanan - a.pesanan);
  }, [accounts, semuaOrder]);

  return (
    <div className="space-y-5">
      {pendaftar.tanpaTanggal > 0 ? (
        <AlertBanner
          tone="info"
          title={`${formatAngka(pendaftar.tanpaTanggal)} akun tanpa tanggal daftar yang bisa diurai`}
          message="createdAt akun lama memakai format campur; yang tidak bisa diurai ke bulan tidak masuk grafik."
        />
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Pendaftar baru bulan ini"
          value={formatAngka(pembeliBaruBulanIni)}
          subtext="dari tanggal daftar profil"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pembeli repeat"
          value={formatAngka(retensi.repeat)}
          subtext={`dari ${formatAngka(retensi.total)} pembeli yang pernah selesai memesan`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pembeli sekali saja"
          value={formatAngka(retensi.sekali)}
          subtext="baru 1 pesanan selesai"
          updatedAt={lastUpdated}
        />
      </div>

      <ChartCard
        title="Pendaftar baru per bulan"
        subtitle="12 bulan terakhir, dari createdAt profil"
        data={pendaftar.data}
        type="bar"
        formatValue={(v) => `${formatAngka(v)} akun`}
        emptyTitle="Belum ada data pendaftar"
        emptyMessage="Tanggal daftar akun akan mengisi grafik ini."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Pembeli berdasarkan jumlah pesanan selesai
        </h2>
        <DataTable
          columns={[
            { key: "name", label: "Pembeli", render: (r) => <span className="font-semibold">{r.name}</span> },
            { key: "email", label: "Email", render: (r) => r.email ?? "—" },
            { key: "pesanan", label: "Pesanan selesai", align: "right", render: (r) => formatAngka(r.pesanan) },
            {
              key: "status",
              label: "Retensi",
              render: (r) => (
                <span className={`font-semibold ${r.pesanan >= 2 ? "text-[#15803D]" : "text-[var(--dash-label)]"}`}>
                  {r.pesanan >= 2 ? "Repeat" : "Sekali saja"}
                </span>
              ),
            },
            { key: "createdAt", label: "Terdaftar", render: (r) => formatTanggal(r.createdAt) },
          ]}
          rows={barisPembeli}
          searchFields={["name", "email"]}
          searchPlaceholder="Cari nama atau email…"
          emptyTitle="Belum ada pembeli"
          emptyMessage="Pembeli dengan pesanan selesai akan muncul di sini."
        />
      </section>
    </div>
  );
};
