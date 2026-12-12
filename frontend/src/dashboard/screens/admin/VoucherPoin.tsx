/**
 * Voucher, poin & koin — voucher yang diklaim dan dipakai, poin yang
 * diberikan (cashback) dan dipakai, serta nilai diskon yang keluar.
 * Aturan yang berlaku: poin dan voucher terpakai tidak kembali saat
 * pesanan batal.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, jumlahFare, pesananGmv } from "./helpers";

export const VoucherPoinAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const vouchers = useMemo(() => daftar(data, "zeta-vouchers-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);

  const diklaim = useMemo(
    () => vouchers.reduce((s, v) => s + ((v.savedBy as string[] | undefined)?.length ?? 0), 0),
    [vouchers],
  );
  const dipakai = useMemo(
    () => vouchers.reduce((s, v) => s + ((v.usedBy as string[] | undefined)?.length ?? 0), 0),
    [vouchers],
  );
  const nilaiDiskon = useMemo(
    () =>
      pesananGmv(semuaOrder).reduce((s, o) => s + (Number(o.discount) || 0), 0),
    [semuaOrder],
  );
  const cashbackDiberi = useMemo(
    () =>
      semuaTx
        .filter((t) => t.kind === "cashback")
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [semuaTx],
  );
  // Poin (koin Zeta) yang kini dimiliki semua akun — dari profil akun.
  const poinBerdedar = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.zetaPoints) || 0), 0),
    [accounts],
  );

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Aturan yang berlaku"
        message="Poin dan voucher yang sudah terpakai tidak kembali saat pesanan dibatalkan — hanya uang (fare) yang direfund ke ZetaPay."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Voucher diklaim"
          value={formatAngka(diklaim)}
          subtext={`${formatAngka(vouchers.length)} voucher di platform`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Voucher dipakai"
          value={formatAngka(dipakai)}
          subtext="pemakaian tercatat di usedBy"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Nilai diskon keluar"
          value={formatRupiah(nilaiDiskon)}
          subtext="total diskon pesanan lunas"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Cashback (koin) diberikan"
          value={`${formatAngka(cashbackDiberi)} koin`}
          subtext="1% dari pesanan selesai yang dibayar"
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "amount", label: "Nilai diskon", align: "right", render: (r) => formatRupiah(Number(r.amount) || 0) },
          { key: "minimum", label: "Min. belanja", align: "right", render: (r) => formatRupiah(Number(r.minimum) || 0) },
          { key: "expires", label: "Berlaku sampai", render: (r) => String(r.expires ?? "—") },
          { key: "savedBy", label: "Diklaim", align: "right", render: (r) => formatAngka(((r.savedBy as string[] | undefined) ?? []).length) },
          { key: "usedBy", label: "Dipakai", align: "right", render: (r) => formatAngka(((r.usedBy as string[] | undefined) ?? []).length) },
          { key: "storeId", label: "Toko", render: (r) => String(r.storeId || r.merchantId || "Platform") },
        ]}
        rows={vouchers}
        searchFields={["code"]}
        searchPlaceholder="Cari kode voucher…"
        emptyTitle="Belum ada voucher"
        emptyMessage="Voucher platform dan toko akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Poin beredar saat ini: {formatAngka(poinBerdedar)} — angka poin per
        akun tampil di layar Pengguna; totalnya dihitung dari profil akun.
      </p>
    </div>
  );
};
