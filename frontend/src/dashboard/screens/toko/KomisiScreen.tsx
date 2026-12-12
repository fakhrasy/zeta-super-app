/**
 * Biaya layanan / komisi platform — Fase 4.
 * Aturan saat ini: komisi 0% (merchant menerima subtotal penuh, driver
 * 100% ongkir). Layar ini menampilkan aturan dari settings dan TIDAK
 * menghitung komisi palsu. Promo gratis ongkir toko: merchant menanggung
 * HANYA bila mengaktifkan saklar; payout driver tetap 100% ongkir.
 */
import React, { useMemo, useState } from "react";
import { Percent } from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { DataTable } from "../../../components/dashboard/DataTable";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggal } from "../../format";
import { bulanIniWib, settingNumber, ubahProfilToko, useToko, wibYmd } from "./helpers";

export const KomisiScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);

  const komisi = settingNumber(toko.settings, "commissionPercent", 0);
  const bulanIni = useMemo(() => {
    const prefix = bulanIniWib();
    return toko.orders.filter(
      (o) => o.paymentState === "paid" && wibYmd(o.createdAt).slice(0, 7) === prefix,
    );
  }, [toko.orders]);

  const subtotalBulanIni = bulanIni.reduce((s, o) => s + Number(o.subtotal ?? 0), 0);

  const toggleSubsidi = async (aktif: boolean) => {
    setSibuk(true);
    await ubahProfilToko(
      toko,
      { shippingSubsidyActive: aktif },
      aktif
        ? "Promo gratis ongkir diaktifkan. Aturan fare/checkout belum menerapkan subsidi — payout driver tetap 100% ongkir."
        : "Promo gratis ongkir dimatikan.",
      toast,
    );
    setSibuk(false);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <Percent className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Komisi platform saat ini
        </h3>
        <p className="mt-3 text-3xl font-bold text-[var(--dash-accent)]">{komisi}%</p>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Merchant menerima subtotal penuh; driver menerima 100% ongkir/tarif. Tidak ada potongan
          komisi per pesanan dan tidak ada biaya layanan bulan berjalan.
        </p>
        <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Subtotal bulan ini</dt>
            <dd className="mt-1 text-lg font-bold">{formatRupiah(subtotalBulanIni)}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Komisi dipotong</dt>
            <dd className="mt-1 text-lg font-bold">{formatRupiah(0)}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Pesanan berbayar bulan ini</dt>
            <dd className="mt-1 text-lg font-bold">{bulanIni.length}</dd>
          </div>
        </dl>
        {komisi !== 0 ? (
          <AlertBanner
            tone="warning"
            title="Komisi bukan 0%"
            message={`Settings mencatat komisi ${komisi}%, padahal aturan yang disetujui adalah 0%. Laporkan ke admin — dashboard tidak menghitung komisi sendiri.`}
            className="mt-4"
          />
        ) : null}
      </section>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Promo gratis ongkir toko</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dash-label)]">
          Bila diaktifkan, merchant menanggung ongkir sebagai promo. Perhatian: hitungan
          fare/checkout di server BELUM menerapkan subsidi ini (butuh aturan payout baru dari
          fakhri) — saklar ini baru menandai toko ikut promo. Payout driver tetap 100% ongkir apa
          pun posisi saklar ini.
        </p>
        <div className="mt-4">
          <ToggleSwitch
            label="Toko menanggung ongkir (gratis ongkir)"
            description={
              toko.user.shippingSubsidyActive
                ? "Aktif — toko menanggung ongkir sebagai promo."
                : "Nonaktif — pembeli membayar ongkir seperti biasa."
            }
            checked={Boolean(toko.user.shippingSubsidyActive)}
            onChange={(v) => void toggleSubsidi(v)}
            loading={sibuk}
            fullWidth
          />
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Pesanan berbayar bulan ini (komisi 0% — tidak ada potongan)
        </h3>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "createdAt", label: "Tanggal", render: (r) => formatTanggal(r.createdAt) },
            { key: "subtotal", label: "Subtotal", align: "right", render: (r) => formatRupiah(Number(r.subtotal ?? 0)) },
            { key: "komisi", label: "Komisi", align: "right", render: () => formatRupiah(0) },
            {
              key: "diterima",
              label: "Diterima toko",
              align: "right",
              render: (r) => formatRupiah(Number(r.payoutMerchantAmount ?? r.subtotal ?? 0)),
            },
          ]}
          rows={bulanIni as Array<Record<string, unknown> & { id: string }>}
          searchFields={["code"]}
          emptyTitle="Belum ada pesanan berbayar bulan ini"
          emptyMessage="Pesanan berbayar bulan berjalan akan muncul di sini."
        />
      </section>
    </div>
  );
};
