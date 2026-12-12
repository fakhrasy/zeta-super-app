/**
 * Saldo beredar (liabilitas platform) — total saldo ZetaPay semua
 * pengguna yang dititip di platform, plus daftar pemegang saldo
 * terbesar.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { LeaderboardCard } from "../../../components/dashboard/LeaderboardCard";
import { formatRupiah, formatAngka } from "../../format";

export const SaldoBeredarAdmin: React.FC = () => {
  const { accounts, lastUpdated } = useDashboard();

  const total = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.zetaPayBalance) || 0), 0),
    [accounts],
  );
  const pemegang = useMemo(
    () =>
      [...accounts]
        .map((a) => ({ id: a.id, nama: a.name, peran: a.role, saldo: Number(a.zetaPayBalance) || 0 }))
        .sort((a, b) => b.saldo - a.saldo),
    [accounts],
  );
  const tanpaSaldo = useMemo(() => pemegang.filter((p) => p.saldo <= 0).length, [pemegang]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total saldo beredar"
          value={formatRupiah(total)}
          subtext="liabilitas platform ke pengguna"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pemegang saldo"
          value={formatAngka(pemegang.filter((p) => p.saldo > 0).length)}
          subtext={`${formatAngka(tanpaSaldo)} akun bersaldo nol`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Saldo terbesar satu akun"
          value={pemegang.length ? formatRupiah(pemegang[0].saldo) : "—"}
          subtext={pemegang.length ? pemegang[0].nama : ""}
          updatedAt={lastUpdated}
        />
      </div>

      <LeaderboardCard
        title="Pemegang saldo terbesar"
        subtitle="Saldo ZetaPay per akun"
        rows={pemegang
          .filter((p) => p.saldo > 0)
          .slice(0, 10)
          .map((p) => ({
            id: p.id,
            name: p.nama,
            value: formatRupiah(p.saldo),
            subtitle: p.peran,
          }))}
        emptyTitle="Belum ada saldo beredar"
        emptyMessage="Saldo ZetaPay pengguna akan muncul di sini."
      />

      <DataTable
        columns={[
          { key: "nama", label: "Pengguna", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "peran", label: "Peran", render: (r) => String(r.peran) },
          { key: "saldo", label: "Saldo ZetaPay", align: "right", render: (r) => formatRupiah(r.saldo) },
        ]}
        rows={pemegang}
        searchFields={["nama"]}
        searchPlaceholder="Cari nama pengguna…"
        emptyTitle="Belum ada akun"
      />
    </div>
  );
};
