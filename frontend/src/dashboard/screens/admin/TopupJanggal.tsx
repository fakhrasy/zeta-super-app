/**
 * Monitor top-up janggal — top-up mendekati batas Rp10 juta yang
 * berulang, top-up dari akun baru, atau top-up yang langsung diikuti
 * cancel/refund. Batas dibaca dari pengaturan platform.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import { daftar, namaAkun, parseTanggal, pengaturan } from "./helpers";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const TopupJanggalAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const set = useMemo(() => pengaturan(data), [data]);
  const maksPanggilan = Number(set.topupMaxPerCall ?? 10000000);

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const janggal = useMemo(() => {
    const out: Array<{
      id: string;
      userId: string;
      alasan: string;
      jumlah: number;
      waktu: string;
    }> = [];
    const now = Date.now();

    // A. Top-up ≥90% batas per panggilan.
    for (const t of semuaTx.filter((x) => x.kind === "topup")) {
      if ((Number(t.amount) || 0) >= maksPanggilan * 0.9) {
        out.push({
          id: `batas-${String(t.id)}`,
          userId: String(t.userId),
          alasan: `Top-up ${formatRupiah(Number(t.amount) || 0)} mendekati batas per panggilan ${formatRupiah(maksPanggilan)}.`,
          jumlah: Number(t.amount) || 0,
          waktu: String(t.createdAt ?? ""),
        });
      }
    }

    // B. Top-up dari akun baru (daftar < 7 hari sebelum top-up).
    for (const t of semuaTx.filter((x) => x.kind === "topup")) {
      const akun = accounts.find((a) => a.id === t.userId);
      const daftarPada = parseTanggal(akun?.createdAt);
      const topupPada = parseTanggal(t.createdAt);
      if (daftarPada && topupPada && topupPada.getTime() - daftarPada.getTime() <= 7 * 24 * 3600 * 1000) {
        out.push({
          id: `baru-${String(t.id)}`,
          userId: String(t.userId),
          alasan: `Top-up ${formatRupiah(Number(t.amount) || 0)} dari akun yang baru daftar ${formatTanggalJam(akun?.createdAt)}.`,
          jumlah: Number(t.amount) || 0,
          waktu: String(t.createdAt ?? ""),
        });
      }
    }

    // C. Top-up yang langsung diikuti cancel/refund (dalam 1 jam setelah top-up).
    for (const t of semuaTx.filter((x) => x.kind === "topup")) {
      const topupPada = parseTanggal(t.createdAt);
      if (!topupPada) continue;
      const ikut = semuaTx.some(
        (x) =>
          x.kind === "refund" &&
          String(x.userId) === String(t.userId) &&
          (() => {
            const d = parseTanggal(x.createdAt);
            return d !== null && d.getTime() >= topupPada.getTime() && d.getTime() - topupPada.getTime() <= 3600 * 1000;
          })(),
      );
      if (ikut) {
        out.push({
          id: `ikut-${String(t.id)}`,
          userId: String(t.userId),
          alasan: `Top-up ${formatRupiah(Number(t.amount) || 0)} diikuti refund dalam 1 jam.`,
          jumlah: Number(t.amount) || 0,
          waktu: String(t.createdAt ?? ""),
        });
      }
    }
    return out.sort((a, b) => String(b.waktu).localeCompare(String(a.waktu)));
  }, [semuaTx, semuaOrder, accounts, maksPanggilan]);

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title={`Batas top-up: ${formatRupiah(maksPanggilan)} per panggilan`}
        message="Yang ditandai: top-up ≥ 90% batas, top-up dari akun yang daftarnya < 7 hari, dan top-up yang diikuti refund dalam 1 jam."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <KpiCard label="Top-up janggal" value={formatAngka(janggal.length)} subtext="temuan dari seluruh riwayat top-up" updatedAt={lastUpdated} />
        <KpiCard label="Total nilai top-up janggal" value={formatRupiah(janggal.reduce((s, j) => s + j.jumlah, 0))} subtext="jumlah seluruh temuan (satu top-up bisa masuk beberapa kategori)" updatedAt={lastUpdated} />
      </div>

      <DataTable
        columns={[
          { key: "waktu", label: "Waktu", render: (r) => formatTanggalJam(r.waktu) },
          { key: "userId", label: "Pengguna", render: (r) => <span className="font-semibold">{namaAkun(accounts, r.userId)}</span> },
          { key: "alasan", label: "Alasan ditandai", render: (r) => r.alasan },
          { key: "jumlah", label: "Jumlah", align: "right", render: (r) => formatRupiah(r.jumlah) },
        ]}
        rows={janggal.map((j) => ({ ...j, id: j.id }))}
        searchFields={["alasan"]}
        searchPlaceholder="Cari alasan…"
        emptyTitle="Tidak ada top-up janggal"
        emptyMessage="Top-up yang mendekati batas, dari akun baru, atau diikuti refund akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Klik nama pengguna di tabel lain untuk membuka profilnya; layar ini
        menampilkan temuan per transaksi.
      </p>

      <UserDetailDrawer userId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
