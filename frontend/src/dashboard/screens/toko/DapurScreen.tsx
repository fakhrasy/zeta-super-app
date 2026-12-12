/**
 * Alur dapur makanan — Fase 1.
 * Antrean masak: pesanan masuk (pending, sudah bayar) → mulai masak
 * (kitchen_preparing) → siap diambil driver (food_ready). Untuk toko
 * retail: konfirmasi → kemas. Tiap tahap ada tombol konfirmasi.
 */
import React, { useMemo, useState } from "react";
import { ChefHat } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import { labelStatusToko } from "../../../utils/orderLabels";
import {
  aksiMerchantBerikutnya,
  orderItems,
  patchSatu,
  settingNumber,
  umurMenit,
  useToko,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";

export const DapurScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [sibukId, setSibukId] = useState<string | null>(null);

  const sla = settingNumber(toko.settings, "slaPrepareMinutes", 30);
  const antrean = useMemo(() => {
    const dibayar = toko.orders.filter(
      (o) => o.paymentState === "paid" || o.paymentState === "cod",
    );
    const masuk = dibayar.filter((o) => o.status === "pending");
    const disiapkan = dibayar.filter(
      (o) => o.status === "kitchen_preparing" || o.status === "seller_confirmed",
    );
    const siap = dibayar.filter((o) => o.status === "food_ready" || o.status === "packed");
    return { masuk, disiapkan, siap };
  }, [toko.orders]);

  const majukan = async (o: ZetaRecord) => {
    const aksi = aksiMerchantBerikutnya(o);
    if (!aksi) return;
    setSibukId(String(o.id));
    await patchSatu(
      toko,
      "zeta-orders-v2",
      o,
      { ...o, status: aksi.status },
      `Pesanan ${o.code ?? o.id}: ${aksi.label}.`,
      toast,
    );
    setSibukId(null);
  };

  const kolom = (
    judul: string,
    daftar: ZetaRecord[],
    catatan: string,
  ) => (
    <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
      <h3 className="text-base font-semibold text-[#1A1A1A]">
        {judul} ({daftar.length})
      </h3>
      <p className="mt-0.5 text-xs text-[var(--dash-label)]">{catatan}</p>
      {daftar.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="Antrean kosong"
          message="Tidak ada pesanan di tahap ini."
          className="mt-3 border-none py-6"
        />
      ) : (
        <ul className="mt-3 space-y-3">
          {daftar.map((o) => {
            const aksi = aksiMerchantBerikutnya(o);
            const umur = umurMenit(o);
            const telat = umur !== null && umur > sla && o.status !== "food_ready" && o.status !== "packed";
            return (
              <li key={String(o.id)} className="rounded-lg border border-[#E5E7EB] p-3">
                <button
                  type="button"
                  onClick={() => setDetail(o)}
                  className="w-full text-left"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{String(o.code ?? o.id)}</span>
                    {/* FIX 9: label sadar-pembayaran. */}
                    <StatusBadge status={String(o.status ?? "pending")} label={labelStatusToko(String(o.status ?? "pending"), String(o.paymentState ?? "pending"))} />
                    {telat ? (
                      <span className="rounded-full bg-[#DC2626]/10 px-2 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                        Melebihi SLA {sla} mnt
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-sm text-[var(--dash-label)]">
                    {o.customerName ?? toko.namaAkun(o.customerId) ?? "Pembeli"} ·{" "}
                    {formatTanggalJam(o.createdAt)}
                    {umur !== null ? ` · ${umur} mnt lalu` : ""}
                  </span>
                  <span className="mt-1 block text-sm text-[#1A1A1A]">
                    {orderItems(o).map((it) => `${it.quantity}x ${it.name}`).join(", ")}
                  </span>
                  <span className="mt-1 block text-sm font-bold">
                    {formatRupiah(Number(o.fare ?? o.subtotal ?? 0))}
                  </span>
                </button>
                {aksi ? (
                  <button
                    type="button"
                    disabled={sibukId === String(o.id)}
                    onClick={() => void majukan(o)}
                    className="mt-2 min-h-11 w-full rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
                  >
                    {sibukId === String(o.id) ? "Menyimpan…" : aksi.label}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title="Batas disiapkan (SLA)"
        message={`Pesanan ditandai terlambat bila belum siap setelah ${sla} menit sejak masuk. Batas ini diatur admin di pengaturan platform.`}
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {kolom("Pesanan masuk", antrean.masuk, "Sudah bayar, menunggu mulai disiapkan.")}
        {kolom("Sedang disiapkan", antrean.disiapkan, toko.slug === "toko-makanan" ? "Dapur/kemas sedang bekerja." : "Kemas sedang bekerja.")}
        {kolom("Siap diambil", antrean.siap, "Menunggu driver mengambil pesanan.")}
      </div>
      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
