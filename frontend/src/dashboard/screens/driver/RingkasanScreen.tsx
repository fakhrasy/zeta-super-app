/**
 * Ringkasan driver — layar utama (Fase 1 + live layer).
 *
 * Saklar online/offline besar di paling atas, 4 kartu KPI vertikal
 * (penghasilan hari ini, pesanan hari ini, rating, status online),
 * ringkasan harian, antrean pesanan masuk (LiveOrderFeed + badge Baru),
 * grafik penghasilan 7 hari, peta posisi driver, notifikasi terbaru.
 */
import React, { useMemo, useState } from "react";
import { Bell, Star, Wallet } from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { LiveOrderFeed } from "../../LiveOrderFeed";
import { DriverMap } from "../../DriverMap";
import { formatAngka, formatRupiah, formatTanggalJam, formatJam } from "../../format";
import {
  DRIVER_BASE,
  hariIniWib,
  isAktif,
  isBatal,
  isSelesai,
  tujuhHariTerakhir,
  ulasanOrder,
  useDriver,
  wibYmd,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import { ChatDrawer } from "./ChatDrawer";
import type { DriverPosition, ZetaRecord } from "../../types";

export const RingkasanScreen: React.FC = () => {
  const d = useDriver();
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [chatOtherId, setChatOtherId] = useState<string | null>(null);

  const hariIni = hariIniWib();

  const kpi = useMemo(() => {
    const hariIniTx = d.walletTx.filter(
      (t) => t.kind === "payout_driver" && wibYmd(t.createdAt) === hariIni,
    );
    const penghasilanHariIni = hariIniTx.reduce(
      (s, t) => s + Number(t.amount ?? 0),
      0,
    );
    const pesananHariIni = d.orders.filter(
      (o) => wibYmd(o.createdAt) === hariIni,
    );
    const ulasan = d.orders
      .map((o) => ulasanOrder(o))
      .filter((r): r is NonNullable<ReturnType<typeof ulasanOrder>> => r !== null);
    const rating =
      ulasan.length > 0
        ? ulasan.reduce((s, r) => s + r.rating, 0) / ulasan.length
        : null;
    return {
      penghasilanHariIni,
      pesananHariIni: pesananHariIni.length,
      selesaiHariIni: pesananHariIni.filter(isSelesai).length,
      aktifHariIni: pesananHariIni.filter(isAktif).length,
      batalHariIni: pesananHariIni.filter(isBatal).length,
      rating,
      jumlahUlasan: ulasan.length,
    };
  }, [d.walletTx, d.orders, hariIni]);

  const grafik7Hari = useMemo(() => {
    const hari = tujuhHariTerakhir();
    return hari.map(({ ymd, label }) => ({
      label,
      value: d.walletTx
        .filter((t) => t.kind === "payout_driver" && wibYmd(t.createdAt) === ymd)
        .reduce((s, t) => s + Number(t.amount ?? 0), 0),
    }));
  }, [d.walletTx]);

  const posisiDriver: DriverPosition[] = useMemo(() => {
    const aktif = d.aktif[0];
    const titik = d.myLocation;
    if (!titik || typeof titik.lat !== "number" || typeof titik.lng !== "number") {
      return [];
    }
    const jemput =
      aktif && aktif.pickupCoordinates
        ? {
            lat: Number((aktif.pickupCoordinates as { lat: number }).lat),
            lng: Number((aktif.pickupCoordinates as { lng: number }).lng),
            name: d.namaToko(aktif),
          }
        : undefined;
    const antar =
      aktif && aktif.destinationCoordinates
        ? {
            lat: Number((aktif.destinationCoordinates as { lat: number }).lat),
            lng: Number((aktif.destinationCoordinates as { lng: number }).lng),
            name: "Tujuan antar",
          }
        : undefined;
    return [
      {
        driverId: d.user.id,
        driverName: d.user.name,
        lat: Number(titik.lat),
        lng: Number(titik.lng),
        vehicleType: (d.user.vehicleType ?? "motor") as "motor" | "car",
        pickup: jemput,
        dropoff: antar,
        orderId: aktif ? String(aktif.code ?? aktif.id) : undefined,
        updatedAt: titik.updatedAt
          ? formatJam(titik.updatedAt)
          : undefined,
      },
    ];
  }, [d.myLocation, d.aktif, d.user, d.namaToko]);

  const notifTerbaru = d.notifications.slice(0, 3);
  const belumVerifikasi = d.roster?.isVerified !== true;

  return (
    <div className="space-y-5">
      {belumVerifikasi ? (
        <AlertBanner
          tone="warning"
          title="Akun belum disetujui admin"
          message="Status kemitraan Anda masih menunggu verifikasi admin — order tetap bisa ditugaskan, tapi pastikan dokumen SIM/STNK sudah diunggah di Profil & Kendaraan."
        />
      ) : null}
      {d.user.accountStatus && d.user.accountStatus !== "aktif" ? (
        <AlertBanner
          tone="error"
          title={`Akun ${d.user.accountStatus}`}
          message="Akun Anda sedang ditangguhkan/diblokir — hubungi admin ZETA untuk penjelasan. Order tidak akan ditugaskan selama status ini."
        />
      ) : null}

      {/* Kartu KPI — vertikal satu kolom (mobile-first) */}
      <div className="space-y-3">
        <KpiCard
          label="Penghasilan hari ini"
          value={formatRupiah(kpi.penghasilanHariIni)}
          subtext={
            kpi.penghasilanHariIni > 0
              ? `dari ${kpi.selesaiHariIni} pesanan selesai`
              : "Belum ada transaksi hari ini"
          }
          icon={Wallet}
          updatedAt={d.lastUpdated}
        />
        <KpiCard
          label="Pesanan hari ini"
          value={formatAngka(kpi.pesananHariIni)}
          subtext={`${kpi.aktifHariIni} sedang diantar · ${kpi.selesaiHariIni} selesai · ${kpi.batalHariIni} batal`}
          updatedAt={d.lastUpdated}
        />
        <KpiCard
          label="Rating driver"
          value={
            kpi.rating === null ? "—" : kpi.rating.toFixed(1).replace(".", ",")
          }
          subtext={
            kpi.rating === null
              ? "Belum ada ulasan"
              : `dari ${kpi.jumlahUlasan} ulasan pembeli`
          }
          icon={Star}
          empty={
            kpi.rating === null
              ? { message: "Belum ada ulasan pembeli untuk Anda." }
              : undefined
          }
        />
        <KpiCard
          label="Status online"
          value={d.isOnline ? "Online" : "Offline"}
          subtext={
            d.isOnline
              ? "Siap menerima order"
              : "Aktifkan saklar di atas untuk menerima order"
          }
          tone={d.isOnline ? "brand" : "bad"}
          updatedAt={d.lastUpdated}
        />
      </div>

      {/* Ringkasan harian */}
      <section
        aria-label="Ringkasan harian"
        className="rounded-xl border border-[#E5E7EB] bg-white p-5"
      >
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Ringkasan hari ini
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Pesanan masuk</dt>
            <dd className="mt-0.5 text-lg font-bold text-[#1A1A1A]">
              {formatAngka(kpi.pesananHariIni)}
            </dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Sedang diantar</dt>
            <dd className="mt-0.5 text-lg font-bold text-[#1A1A1A]">
              {formatAngka(kpi.aktifHariIni)}
            </dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Selesai</dt>
            <dd className="mt-0.5 text-lg font-bold text-[#15803D]">
              {formatAngka(kpi.selesaiHariIni)}
            </dd>
          </div>
          <div className="rounded-lg bg-[var(--dash-page)] p-3">
            <dt className="text-[var(--dash-label)]">Penghasilan</dt>
            <dd className="mt-0.5 text-lg font-bold text-[#15803D]">
              {formatRupiah(kpi.penghasilanHariIni)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Antrean pesanan masuk (live) */}
      <LiveOrderFeed
        orders={d.aktif}
        newOrderIds={d.newOrderIds}
        onClearNew={d.clearNew}
        getBuyerName={(o) => d.namaPembeli(o)}
        onSelect={setDetail}
      />

      {/* Grafik penghasilan 7 hari */}
      <ChartCard
        title="Penghasilan 7 hari terakhir"
        subtitle="Ongkir/tarif yang sudah dikredit ke saldo Anda"
        data={grafik7Hari}
        type="bar"
        formatValue={formatRupiah}
        emptyTitle="Belum ada penghasilan 7 hari terakhir"
        emptyMessage="Penghasilan dari pesanan yang selesai akan muncul di sini."
      />

      {/* Peta posisi driver */}
      <DriverMap drivers={posisiDriver} />

      {/* Notifikasi terbaru */}
      <section
        aria-label="Notifikasi terbaru"
        className="rounded-xl border border-[#E5E7EB] bg-white p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
            <Bell className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" />
            Notifikasi terbaru
          </h2>
          <button
            type="button"
            onClick={() => d.navigate(`${DRIVER_BASE}/notifikasi`)}
            className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
          >
            Lihat semua
          </button>
        </div>
        {notifTerbaru.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="Belum ada notifikasi"
            message="Pemberitahuan order baru, payout, dan perubahan pesanan akan muncul di sini."
            className="mt-4 border-none py-8"
          />
        ) : (
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {notifTerbaru.map((n) => (
              <li key={String(n.id)} className="py-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#1A1A1A]">
                  {String(n.title ?? "Notifikasi")}
                  {n.read !== true ? (
                    <span className="rounded-full bg-[var(--dash-accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                      Baru
                    </span>
                  ) : null}
                </p>
                <p className="mt-0.5 text-sm text-[var(--dash-label)]">
                  {String(n.body ?? "")}
                </p>
                <p className="mt-0.5 text-xs text-[var(--dash-label)]">
                  {n.createdAt ? formatTanggalJam(n.createdAt) : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <OrderDetailDrawer
        orderId={detail?.id ?? null}
        onClose={() => setDetail(null)}
        onChat={(otherId) => {
          setDetail(null);
          setChatOtherId(otherId);
        }}
      />
      <ChatDrawer otherId={chatOtherId} onClose={() => setChatOtherId(null)} />
    </div>
  );
};
