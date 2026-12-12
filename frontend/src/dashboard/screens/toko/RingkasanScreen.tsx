/**
 * Ringkasan toko — Fase 1.
 * KPI: pesanan hari ini, penghasilan hari ini, saldo toko, pesanan perlu
 * disiapkan, rating toko, produk hampir habis. Di bawahnya: ringkasan
 * harian operasional + feed pesanan masuk live (polling 30 detik).
 */
import React, { useMemo, useState } from "react";
import { Package, Star, Wallet } from "lucide-react";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { useToast } from "../../../components/dashboard/Toast";
import { LiveOrderFeed } from "../../LiveOrderFeed";
import { formatRupiah, formatAngka, formatTanggal } from "../../format";
import {
  hariIniWib,
  orderItems,
  ubahProfilToko,
  useToko,
  wibYmd,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";

export const RingkasanScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [saklarSibuk, setSaklarSibuk] = useState(false);

  const hariIni = hariIniWib();
  const stat = useMemo(() => {
    const hariIniOrders = toko.orders.filter((o) => wibYmd(o.createdAt) === hariIni);
    const penghasilanHariIni = toko.walletTx
      .filter((t) => t.kind === "payout_merchant" && wibYmd(t.createdAt) === hariIni)
      .reduce((s, t) => s + Number(t.amount ?? 0), 0);
    const perluDisiapkan = toko.orders.filter(
      (o) =>
        (o.status === "pending" && (o.paymentState === "paid" || o.paymentState === "cod")) ||
        o.status === "kitchen_preparing" ||
        o.status === "seller_confirmed",
    );
    const sedangDiantar = toko.orders.filter(
      (o) => o.status === "driver_assigned" || o.status === "driver_arrived" || o.status === "in_transit",
    );
    const bermasalah = toko.orders.filter(
      (o) =>
        (o.paymentState === "paid" &&
          (o.status === "pending" || o.status === "kitchen_preparing" || o.status === "seller_confirmed") &&
          Date.now() - (Date.parse(String(o.createdAt ?? "")) || Date.now()) > 30 * 60000) ||
        (o.review && Number(o.review.rating ?? 5) <= 2 && !o.review.reply),
    );
    const ratings = toko.orders
      .filter((o) => o.review && typeof o.review.rating === "number")
      .map((o) => Number(o.review.rating));
    const ratingRata = ratings.length
      ? ratings.reduce((a, b) => a + b, 0) / ratings.length
      : null;
    const hampirHabis = toko.produk.filter((p) => Number(p.stock ?? 0) <= 5);
    return {
      hariIniOrders,
      penghasilanHariIni,
      perluDisiapkan,
      sedangDiantar,
      bermasalah,
      ratingRata,
      jumlahUlasan: ratings.length,
      hampirHabis,
    };
  }, [toko.orders, toko.walletTx, toko.produk, hariIni]);

  const toggleToko = async (buka: boolean) => {
    setSaklarSibuk(true);
    await ubahProfilToko(
      toko,
      { storeOpen: buka },
      buka ? "Toko dibuka." : "Toko ditutup sementara — pesanan baru berhenti masuk.",
      toast,
    );
    setSaklarSibuk(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1A1A1A]">{toko.storeName}</h2>
          <p className="text-sm text-[var(--dash-label)]">
            {formatTanggal(new Date())} · {toko.storeType === "food" ? "Rumah makan" : "Toko retail"}
          </p>
        </div>
        <ToggleSwitch
          label={toko.user.storeOpen === false ? "Toko tutup" : "Toko buka"}
          description={
            toko.user.storeOpen === false
              ? "Toko sedang tutup — pesanan baru berhenti masuk."
              : "Toko sedang buka dan menerima pesanan."
          }
          checked={toko.user.storeOpen !== false}
          onChange={(v) => void toggleToko(v)}
          loading={saklarSibuk}
        />
      </div>

      {stat.bermasalah.length > 0 ? (
        <AlertBanner
          tone="warning"
          title="Ada pesanan yang butuh tindakan"
          message={`${stat.bermasalah.length} pesanan sudah bayar tapi macet atau punya ulasan bintang rendah yang belum dibalas.`}
        />
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Pesanan hari ini"
          value={formatAngka(stat.hariIniOrders.length)}
          subtext={`${formatAngka(stat.hariIniOrders.filter((o) => o.status === "completed").length)} selesai`}
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Penghasilan hari ini"
          value={formatRupiah(stat.penghasilanHariIni)}
          subtext="Subtotal yang dikredit hari ini"
          icon={Wallet}
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Saldo toko"
          value={formatRupiah(Number(toko.user.zetaPayBalance ?? 0))}
          subtext="Saldo ZetaPay toko"
          icon={Wallet}
          updatedAt={toko.lastUpdated}
        />
        <KpiCard
          label="Pesanan perlu disiapkan"
          value={formatAngka(stat.perluDisiapkan.length)}
          subtext="Sudah bayar, menunggu dapur/kemas"
          tone={stat.perluDisiapkan.length > 0 ? "accent" : "brand"}
          onClick={() => toko.navigate(`${toko.base}/pesanan`)}
        />
        <KpiCard
          label="Rating toko"
          value={stat.ratingRata === null ? "—" : stat.ratingRata.toFixed(1)}
          subtext={
            stat.ratingRata === null
              ? "Belum ada ulasan"
              : `dari ${stat.jumlahUlasan} ulasan pembeli`
          }
          icon={Star}
          empty={
            stat.ratingRata === null
              ? { message: "Belum ada ulasan pembeli untuk toko ini." }
              : undefined
          }
        />
        <KpiCard
          label="Produk hampir habis"
          value={formatAngka(stat.hampirHabis.length)}
          subtext="Stok 5 atau kurang"
          icon={Package}
          tone={stat.hampirHabis.length > 0 ? "bad" : "brand"}
          onClick={() => toko.navigate(`${toko.base}/produk/performa`)}
        />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Ringkasan harian operasional</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Pesanan hari ini</dt>
            <dd className="mt-1 text-xl font-bold">{formatAngka(stat.hariIniOrders.length)}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Perlu disiapkan</dt>
            <dd className="mt-1 text-xl font-bold">{formatAngka(stat.perluDisiapkan.length)}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Sedang diantar</dt>
            <dd className="mt-1 text-xl font-bold">{formatAngka(stat.sedangDiantar.length)}</dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Bermasalah</dt>
            <dd className="mt-1 text-xl font-bold text-[#DC2626]">{formatAngka(stat.bermasalah.length)}</dd>
          </div>
        </dl>
        {stat.perluDisiapkan.length === 0 && stat.sedangDiantar.length === 0 ? (
          <EmptyState
            title="Belum ada pesanan hari ini"
            message="Pesanan baru akan muncul di feed di bawah secara otomatis."
            className="mt-4"
          />
        ) : null}
      </section>

      <LiveOrderFeed
        orders={toko.orders}
        newOrderIds={toko.newOrderIds}
        onClearNew={toko.clearNew}
        getBuyerName={(o) => toko.namaAkun(o.customerId) ?? o.customerName}
        onSelect={setDetail}
      />

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="text-base font-semibold text-[#1A1A1A]">Produk hampir habis</h3>
        {stat.hampirHabis.length === 0 ? (
          <EmptyState
            title="Semua stok aman"
            message="Tidak ada produk dengan stok 5 atau kurang."
            className="mt-4 border-none py-6"
          />
        ) : (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {stat.hampirHabis.slice(0, 5).map((p) => (
              <li key={String(p.id)} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{String(p.name)}</span>
                <span className="shrink-0 font-semibold text-[#DC2626]">
                  Stok {formatAngka(Number(p.stock ?? 0))}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-[var(--dash-label)]">
          Daftar lengkap ada di Produk & Promo → Performa produk. Item terjual hari ini:{" "}
          {formatAngka(
            stat.hariIniOrders.reduce((s, o) => s + orderItems(o).reduce((a, it) => a + it.quantity, 0), 0),
          )}{" "}
          item.
        </p>
      </section>

      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
