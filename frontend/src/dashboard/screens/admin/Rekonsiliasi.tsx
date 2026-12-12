/**
 * Rekonsiliasi saldo — saldo ZetaPay di profil vs jumlah seluruh
 * transaksi dompet tercatat per pengguna. Selisih ditandai “perlu
 * dicek”. Catatan jujur: saldo awal dari seed/demo tidak tercatat
 * sebagai transaksi, jadi selisih pada akun tanpa riwayat transaksi
 * lengkap belum tentu anomali — yang dihitung di sini adalah angka
 * tercatat apa adanya.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka } from "../../format";
import { daftar } from "./helpers";

export const RekonsiliasiAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  const baris = useMemo(() => {
    const jumlahTx = new Map<string, { total: number; n: number }>();
    for (const t of semuaTx) {
      const k = String(t.userId);
      const cur = jumlahTx.get(k) ?? { total: 0, n: 0 };
      cur.total += Number(t.amount) || 0;
      cur.n += 1;
      jumlahTx.set(k, cur);
    }
    return accounts
      .map((a) => {
        const tx = jumlahTx.get(a.id) ?? { total: 0, n: 0 };
        const saldo = Number(a.zetaPayBalance) || 0;
        return {
          id: a.id,
          nama: a.name,
          peran: a.role,
          saldo,
          totalTx: tx.total,
          jumlahTx: tx.n,
          selisih: saldo - tx.total,
        };
      })
      .sort((a, b) => Math.abs(b.selisih) - Math.abs(a.selisih));
  }, [accounts, semuaTx]);

  const perluDicek = useMemo(
    () => baris.filter((b) => b.jumlahTx > 0 && b.selisih !== 0).length,
    [baris],
  );
  const tanpaTx = useMemo(() => baris.filter((b) => b.jumlahTx === 0).length, [baris]);

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Cara membaca tabel ini"
        message="Selisih = saldo profil − jumlah transaksi dompet tercatat. Saldo awal akun (mis. dari seed/demo) tidak tercatat sebagai transaksi, jadi selisih pada akun yang transaksinya belum lengkap belum tentu anomali. “Perlu dicek” hanya dihitung untuk akun yang punya transaksi tercatat."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Akun diperiksa"
          value={formatAngka(baris.length)}
          subtext={`${formatAngka(tanpaTx)} akun belum punya transaksi tercatat`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Perlu dicek"
          value={formatAngka(perluDicek)}
          subtext="saldo ≠ jumlah transaksi tercatat"
          tone={perluDicek > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Cocok"
          value={formatAngka(baris.filter((b) => b.selisih === 0).length)}
          subtext="saldo sama dengan jumlah transaksi tercatat"
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "nama", label: "Pengguna", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "peran", label: "Peran", render: (r) => String(r.peran) },
          { key: "saldo", label: "Saldo profil", align: "right", render: (r) => formatRupiah(r.saldo) },
          { key: "totalTx", label: "Jumlah transaksi", align: "right", render: (r) => formatRupiah(r.totalTx) },
          { key: "jumlahTx", label: "Banyak tx", align: "right", render: (r) => formatAngka(r.jumlahTx) },
          {
            key: "selisih",
            label: "Selisih",
            align: "right",
            render: (r) =>
              r.selisih === 0 ? (
                <span className="font-semibold text-[#15803D]">Cocok</span>
              ) : (
                <span className={`font-semibold ${r.jumlahTx > 0 ? "text-[#DC2626]" : "text-[var(--dash-label)]"}`}>
                  {formatRupiah(r.selisih)}
                  {r.jumlahTx > 0 ? " · perlu dicek" : " · saldo awal"}
                </span>
              ),
          },
        ]}
        rows={baris}
        searchFields={["nama"]}
        searchPlaceholder="Cari nama pengguna…"
        emptyTitle="Belum ada akun"
        emptyMessage="Akun pengguna akan muncul di sini beserta hasil rekonsiliasinya."
      />
    </div>
  );
};
