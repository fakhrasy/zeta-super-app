/**
 * Komisi platform (Fase 4) — aturan saat ini: komisi 0%. Merchant
 * menerima subtotal penuh, driver menerima 100% ongkir/tarif. Layar
 * ini menampilkan aturan yang berlaku beserta bukti angka dari
 * payout yang sudah terkredit — dan TIDAK menghitung komisi palsu.
 * Perubahan komisi ditolak server selama nilainya bukan 0.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, jumlahFare, pesananGmv, pengaturan } from "./helpers";

export const KomisiAdmin: React.FC = () => {
  const { data, lastUpdated } = useDashboard();

  const set = useMemo(() => pengaturan(data), [data]);
  const komisi = Number(set.commissionPercent ?? 0);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const gmv = useMemo(() => pesananGmv(semuaOrder), [semuaOrder]);
  const totalFare = useMemo(() => jumlahFare(gmv), [gmv]);
  const payoutMerchant = useMemo(
    () =>
      gmv
        .filter((o) => o.payoutMerchantCredited)
        .reduce((s, o) => s + (Number(o.payoutMerchantAmount) || 0), 0),
    [gmv],
  );
  const payoutDriver = useMemo(
    () =>
      gmv
        .filter((o) => o.payoutDriverCredited)
        .reduce((s, o) => s + (Number(o.payoutDriverAmount) || 0), 0),
    [gmv],
  );

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title={`Komisi platform saat ini: ${komisi}% — belum ditetapkan`}
        message="Selama komisi 0%, seluruh fare pesanan diteruskan ke merchant (subtotal) dan driver (ongkir/tarif). Server menolak nilai komisi selain 0% sampai fakhri menetapkan aturan baru."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Komisi platform"
          value={`${formatAngka(komisi)}%`}
          subtext="aturan yang berlaku di server"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total fare pesanan lunas"
          value={formatRupiah(totalFare)}
          subtext={`${formatAngka(gmv.length)} pesanan lunas`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Diteruskan ke merchant"
          value={formatRupiah(payoutMerchant)}
          subtext="subtotal penuh, tanpa potongan"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Diteruskan ke driver"
          value={formatRupiah(payoutDriver)}
          subtext="100% ongkir/tarif"
          updatedAt={lastUpdated}
        />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Yang terjadi pada tiap rupiah fare</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#1A1A1A]">
          Dari total fare {formatRupiah(totalFare)} pesanan lunas,{" "}
          {formatRupiah(payoutMerchant)} sudah dikredit ke merchant dan{" "}
          {formatRupiah(payoutDriver)} sudah dikredit ke driver. Selisihnya
          adalah fare pesanan yang payout-nya belum terkredit (mis. pesanan
          COD yang merchant/driver-nya dikredit saat selesai, atau pesanan
          yang masih berjalan) — bukan komisi, karena komisi platform saat
          ini {formatAngka(komisi)}%.
        </p>
        <p className="mt-2 text-sm text-[var(--dash-label)]">
          Bila fakhri menetapkan komisi nanti, aturannya harus diputuskan
          dulu (berapa persen, dipotong dari siapa, sejak kapan berlaku),
          baru tampilannya dihitung dari aturan itu.
        </p>
      </section>
    </div>
  );
};
