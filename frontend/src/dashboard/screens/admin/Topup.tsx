/**
 * Monitor top-up — daftar top-up terbaru, total top-up hari ini, dan
 * penanda top-up yang mendekati batas (Rp10 juta per panggilan atau
 * saldo mendekati Rp10 juta). Batas dibaca dari pengaturan platform.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, isHariIni, namaAkun, pengaturan } from "./helpers";

export const TopupAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const set = useMemo(() => pengaturan(data), [data]);
  const maksPanggilan = Number(set.topupMaxPerCall ?? 10000000);
  const maksSaldo = Number(set.topupMaxBalance ?? 10000000);

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const topups = useMemo(
    () =>
      semuaTx
        .filter((t) => t.kind === "topup")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaTx],
  );
  const topupHariIni = useMemo(() => topups.filter((t) => isHariIni(t.createdAt)), [topups]);
  const totalHariIni = useMemo(
    () => topupHariIni.reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [topupHariIni],
  );
  const totalSemua = useMemo(
    () => topups.reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [topups],
  );

  const saldoAkun = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of accounts) m.set(a.id, Number(a.zetaPayBalance) || 0);
    return m;
  }, [accounts]);

  const mendekatiBatas = useMemo(
    () =>
      topups.filter((t) => {
        const dekatPanggilan = (Number(t.amount) || 0) >= maksPanggilan * 0.9;
        const saldo = saldoAkun.get(String(t.userId)) ?? 0;
        return dekatPanggilan || saldo >= maksSaldo * 0.9;
      }).length,
    [topups, saldoAkun, maksPanggilan, maksSaldo],
  );

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title={`Batas top-up: maks ${formatRupiah(maksPanggilan)} per panggilan, saldo maks ${formatRupiah(maksSaldo)}`}
        message="Batas ini dibaca dari pengaturan platform dan dipakai server saat memproses top-up."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total top-up hari ini"
          value={formatRupiah(totalHariIni)}
          subtext={`${formatAngka(topupHariIni.length)} kali top-up`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total top-up tercatat"
          value={formatRupiah(totalSemua)}
          subtext={`${formatAngka(topups.length)} kali top-up`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Top-up mendekati batas"
          value={formatAngka(mendekatiBatas)}
          subtext="≥ 90% batas per panggilan atau saldo ≥ 90% batas saldo"
          tone={mendekatiBatas > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Rata-rata top-up"
          value={topups.length ? formatRupiah(Math.round(totalSemua / topups.length)) : "—"}
          subtext="dari seluruh top-up tercatat"
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
          { key: "userId", label: "Pengguna", render: (r) => namaAkun(accounts, r.userId) },
          {
            key: "amount",
            label: "Jumlah",
            align: "right",
            render: (r) => <span className="font-semibold">{formatRupiah(Number(r.amount) || 0)}</span>,
          },
          {
            key: "saldo",
            label: "Saldo sekarang",
            align: "right",
            render: (r) => formatRupiah(saldoAkun.get(String(r.userId)) ?? 0),
          },
          {
            key: "tanda",
            label: "Penanda",
            render: (r) => {
              const dekatPanggilan = (Number(r.amount) || 0) >= maksPanggilan * 0.9;
              const saldo = saldoAkun.get(String(r.userId)) ?? 0;
              const dekatSaldo = saldo >= maksSaldo * 0.9;
              if (dekatPanggilan && dekatSaldo) return <span className="font-semibold text-[#DC2626]">Mendekati batas panggil & saldo</span>;
              if (dekatPanggilan) return <span className="font-semibold text-[#DC2626]">Mendekati batas per panggilan</span>;
              if (dekatSaldo) return <span className="font-semibold text-[#854D0E]">Saldo mendekati batas</span>;
              return "—";
            },
          },
          { key: "note", label: "Catatan", render: (r) => String(r.note ?? "") },
        ]}
        rows={topups}
        searchFields={["note"]}
        searchPlaceholder="Cari catatan top-up…"
        emptyTitle="Belum ada top-up"
        emptyMessage="Top-up ZetaPay dari pengguna akan muncul di sini."
      />
    </div>
  );
};
