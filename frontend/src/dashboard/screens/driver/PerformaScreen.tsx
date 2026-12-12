/**
 * Performa & reputasi driver (Fase 3 + kecepatan antar & target order Fase 4).
 *
 * Rating & ulasan dari review yang menempel di order; tingkat
 * penyelesaian/pembatalan dari status order; kecepatan antar dari
 * statusHistory (driver_assigned -> completed). Perbandingan dengan
 * driver lain dari GET /api/dashboard/aggregates (agregat anonim —
 * tanpa userId/saldo driver lain; v2.6.18 fix).
 * Ambang peringatan dinyatakan eksplisit di UI (bukan aturan server).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Star, TrendingUp } from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ProgressBar } from "../../../components/dashboard/ProgressBar";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatAngka, formatRupiah, formatTanggal, formatTanggalJam } from "../../format";
import {
  LABEL_TIPE,
  settingNumber,
  tarifDriver,
  bacaTargetHarian,
  bulanIniWib,
  durasiMenit,
  hariIniWib,
  isBatal,
  isSelesai,
  mingguTerakhir,
  seninMingguIniWib,
  simpanTargetHarian,
  statusHistoryAt,
  tambahHariYmd,
  ubahProfil,
  ulasanOrder,
  useDriver,
  wibYmd,
} from "./helpers";
import { useToast } from "../../../components/dashboard/Toast";
import { fetchDriverAggregates } from "../../api";
import type { DateRange } from "../../../components/dashboard/DateRangePicker";
import type { DriverAggregates, ZetaRecord } from "../../types";

/** Ambang peringatan performa (dinyatakan di UI — bukan aturan server). */
const BATAS_RATING = 4.0;
const BATAS_SELESAI = 80;
const BATAS_BATAL = 20;

function tingkat(
  orders: ZetaRecord[],
): { selesai: number; batal: number; final: number; pctSelesai: number; pctBatal: number } {
  const selesai = orders.filter(isSelesai).length;
  const batal = orders.filter(isBatal).length;
  const final = selesai + batal;
  return {
    selesai,
    batal,
    final,
    pctSelesai: final > 0 ? Math.round((selesai / final) * 100) : 0,
    pctBatal: final > 0 ? Math.round((batal / final) * 100) : 0,
  };
}

function Bintang({ nilai }: { nilai: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${nilai} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`h-4 w-4 ${i <= nilai ? "fill-[#EAB308] text-[#EAB308]" : "text-[#E5E7EB]"}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export const PerformaScreen: React.FC = () => {
  const d = useDriver();
  const toast = useToast();
  const [tabUlasan, setTabUlasan] = useState("semua");
  const [rentang, setRentang] = useState<DateRange>({ from: "", to: "" });
  const [targetOrderHarian, setTargetOrderHarian] = useState<number | null>(() =>
    bacaTargetHarian(d.user.id, "order"),
  );
  const [agregat, setAgregat] = useState<DriverAggregates | null>(null);
  const [agregatError, setAgregatError] = useState<string | null>(null);

  // Agregat anonim antar driver (leaderboard & rata-rata) — v2.6.18 fix.
  // ITEM 2: simpan pesan error asli (bukan boolean) + tombol "Coba lagi".
  const muatAgregat = useCallback(() => {
    setAgregatError(null);
    let batal = false;
    fetchDriverAggregates()
      .then((a) => {
        if (!batal) setAgregat(a);
      })
      .catch((err: unknown) => {
        if (batal) return;
        const pesan =
          err instanceof Error && err.message
            ? err.message
            : "Gagal memuat agregat driver.";
        console.error("Gagal memuat agregat driver (performa):", err);
        setAgregatError(pesan);
      });
    return () => {
      batal = true;
    };
  }, []);

  useEffect(() => muatAgregat(), [muatAgregat]);
  const [inputTargetHarian, setInputTargetHarian] = useState("");
  const [inputTargetBulanan, setInputTargetBulanan] = useState("");
  const [sibukTarget, setSibukTarget] = useState(false);

  const hariIni = hariIniWib();
  const seninIni = seninMingguIniWib();
  const bulanIni = bulanIniWib();

  const ulasan = useMemo(
    () =>
      d.orders
        .map((o) => ({ order: o, review: ulasanOrder(o) }))
        .filter(
          (x): x is { order: ZetaRecord; review: NonNullable<ReturnType<typeof ulasanOrder>> } =>
            x.review !== null,
        ),
    [d.orders],
  );

  const rating = useMemo(() => {
    if (ulasan.length === 0) return null;
    const avg = ulasan.reduce((s, x) => s + x.review.rating, 0) / ulasan.length;
    const distribusi = [5, 4, 3, 2, 1].map((b) => ({
      bintang: b,
      jumlah: ulasan.filter((x) => x.review.rating === b).length,
    }));
    return { avg, distribusi };
  }, [ulasan]);

  const ulasanTampil = useMemo(() => {
    switch (tabUlasan) {
      case "rendah":
        return ulasan.filter((x) => x.review.rating <= 2);
      case "5":
      case "4":
      case "3":
        return ulasan.filter((x) => x.review.rating === Number(tabUlasan));
      default:
        return ulasan;
    }
  }, [ulasan, tabUlasan]);

  const keseluruhan = useMemo(() => tingkat(d.orders), [d.orders]);
  const mingguIni = useMemo(
    () => tingkat(d.orders.filter((o) => wibYmd(o.createdAt) >= seninIni)),
    [d.orders, seninIni],
  );
  const bulanIniT = useMemo(
    () =>
      tingkat(
        d.orders.filter((o) => wibYmd(o.createdAt).slice(0, 7) === bulanIni),
      ),
    [d.orders, bulanIni],
  );

  const kecepatan = useMemo(() => {
    const durasi = d.selesai
      .map((o) => durasiMenit(o, "driver_assigned", "completed"))
      .filter((x): x is number => x !== null);
    if (durasi.length === 0) return null;
    const rata = Math.round(durasi.reduce((s, x) => s + x, 0) / durasi.length);
    const tercepat = Math.min(...durasi);
    const terlama = Math.max(...durasi);
    return { rata, tercepat, terlama, jumlah: durasi.length };
  }, [d.selesai]);

  const tren = useMemo(() => {
    const minggu = mingguTerakhir(8);
    const ratingPerMinggu = minggu.map(({ awal, label }) => {
      const akhir = tambahHariYmd(awal, 6);
      const u = ulasan.filter((x) => {
        const ymd = wibYmd(x.order.createdAt);
        return ymd >= awal && ymd <= akhir;
      });
      return {
        label,
        value:
          u.length > 0
            ? Math.round(
                (u.reduce((s, x) => s + x.review.rating, 0) / u.length) * 10,
              ) / 10
            : 0,
      };
    });
    const selesaiPerMinggu = minggu.map(({ awal, label }) => {
      const akhir = tambahHariYmd(awal, 6);
      const t = tingkat(
        d.orders.filter((o) => {
          const ymd = wibYmd(o.createdAt);
          return ymd >= awal && ymd <= akhir;
        }),
      );
      return { label, value: t.pctSelesai };
    });
    return { ratingPerMinggu, selesaiPerMinggu };
  }, [ulasan, d.orders]);

  const peringatan: string[] = [];
  if (rating !== null && rating.avg < BATAS_RATING) {
    peringatan.push(
      `Rating Anda ${rating.avg.toFixed(1)} di bawah batas peringatan ${BATAS_RATING.toFixed(1)} — perhatikan ulasan bintang rendah di bawah.`,
    );
  }
  if (keseluruhan.final > 0 && keseluruhan.pctSelesai < BATAS_SELESAI) {
    peringatan.push(
      `Tingkat penyelesaian ${keseluruhan.pctSelesai}% di bawah batas peringatan ${BATAS_SELESAI}% — selesaikan pesanan yang sudah diterima.`,
    );
  }
  if (keseluruhan.final > 0 && keseluruhan.pctBatal > BATAS_BATAL) {
    peringatan.push(
      `Tingkat pembatalan ${keseluruhan.pctBatal}% di atas batas peringatan ${BATAS_BATAL}% — kurangi penolakan order yang sudah ditugaskan.`,
    );
  }

  const targetOrderBulanan = d.user.targetOrdersMonthly ?? null;
  const selesaiHariIni = d.orders.filter(
    (o) => isSelesai(o) && wibYmd(statusHistoryAt(o, "completed") ?? o.createdAt) === hariIni,
  ).length;
  const selesaiBulanIni = d.orders.filter(
    (o) =>
      isSelesai(o) &&
      wibYmd(statusHistoryAt(o, "completed") ?? o.createdAt).slice(0, 7) === bulanIni,
  ).length;

  const simpanHarian = () => {
    const n = Number(inputTargetHarian.replace(/\D/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("Isi target order harian dengan angka lebih dari 0.");
      return;
    }
    simpanTargetHarian(d.user.id, "order", n);
    setTargetOrderHarian(n);
    setInputTargetHarian("");
    toast.success("Target order harian tersimpan di perangkat ini.");
  };

  const simpanBulanan = async () => {
    const n = Number(inputTargetBulanan.replace(/\D/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("Isi target order bulanan dengan angka lebih dari 0.");
      return;
    }
    setSibukTarget(true);
    try {
      await ubahProfil(d, { targetOrdersMonthly: n }, "Target order bulanan tersimpan.", toast);
      setInputTargetBulanan("");
    } finally {
      setSibukTarget(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI performa */}
      <div className="space-y-3">
        <KpiCard
          label="Rating driver rata-rata"
          value={rating === null ? "—" : rating.avg.toFixed(1).replace(".", ",")}
          subtext={
            rating === null
              ? "Belum ada ulasan"
              : `dari ${ulasan.length} ulasan pembeli`
          }
          icon={Star}
          empty={
            rating === null
              ? { message: "Belum ada ulasan pembeli untuk Anda." }
              : undefined
          }
        />
        <KpiCard
          label="Tingkat penyelesaian"
          value={`${formatAngka(keseluruhan.pctSelesai)}%`}
          subtext={`${keseluruhan.selesai} selesai dari ${keseluruhan.final} pesanan final`}
        />
        <KpiCard
          label="Tingkat pembatalan"
          value={`${formatAngka(keseluruhan.pctBatal)}%`}
          subtext={`${keseluruhan.batal} batal dari ${keseluruhan.final} pesanan final`}
          tone={keseluruhan.pctBatal > BATAS_BATAL ? "bad" : "brand"}
        />
        <KpiCard
          label="Kecepatan antar rata-rata"
          value={kecepatan === null ? "—" : `${kecepatan.rata} mnt`}
          subtext={
            kecepatan === null
              ? "Belum ada data waktu antar"
              : `dari ${kecepatan.jumlah} pesanan · tercepat ${kecepatan.tercepat} mnt · terlama ${kecepatan.terlama} mnt`
          }
          icon={TrendingUp}
          empty={
            kecepatan === null
              ? { message: "Waktu antar dihitung dari statusHistory (ditugaskan → selesai)." }
              : undefined
          }
        />
      </div>

      {/* Distribusi rating */}
      {rating !== null ? (
        <section
          aria-label="Distribusi rating"
          className="rounded-xl border border-[#E5E7EB] bg-white p-5"
        >
          <h2 className="text-base font-semibold text-[#1A1A1A]">
            Distribusi bintang
          </h2>
          <div className="mt-3 space-y-2">
            {rating.distribusi.map((r) => (
              <div key={r.bintang} className="flex items-center gap-3 text-sm">
                <span className="flex w-10 shrink-0 items-center gap-1 font-medium">
                  {r.bintang}
                  <Star className="h-3.5 w-3.5 fill-[#EAB308] text-[#EAB308]" aria-hidden="true" />
                </span>
                <span className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E5E7EB]">
                  <span
                    className="block h-full rounded-full bg-[var(--dash-accent)]"
                    style={{
                      width: `${ulasan.length > 0 ? Math.round((r.jumlah / ulasan.length) * 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="w-8 shrink-0 text-right text-[var(--dash-label)]">
                  {r.jumlah}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Ulasan pembeli */}
      <section aria-label="Ulasan pembeli">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Ulasan pembeli masuk
        </h2>
        <Tabs
          className="mt-2"
          tabs={[
            { value: "semua", label: "Semua", count: ulasan.length },
            {
              value: "rendah",
              label: "Bintang rendah",
              count: ulasan.filter((x) => x.review.rating <= 2).length,
            },
            { value: "5", label: "5 bintang", count: ulasan.filter((x) => x.review.rating === 5).length },
            { value: "4", label: "4 bintang", count: ulasan.filter((x) => x.review.rating === 4).length },
            { value: "3", label: "3 bintang", count: ulasan.filter((x) => x.review.rating === 3).length },
          ]}
          value={tabUlasan}
          onChange={setTabUlasan}
        />
        {ulasanTampil.length === 0 ? (
          <EmptyState
            icon={Star}
            title={
              tabUlasan === "rendah"
                ? "Tidak ada ulasan bintang rendah"
                : "Belum ada ulasan"
            }
            message={
              tabUlasan === "rendah"
                ? "Tidak ada ulasan 1–2 bintang — pertahankan."
                : "Ulasan pembeli pada pesanan yang Anda antar akan tampil di sini."
            }
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-2">
            {ulasanTampil.map(({ order, review }) => (
              <article
                key={String(order.id)}
                className="rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Bintang nilai={review.rating} />
                  <span className="text-xs text-[var(--dash-label)]">
                    {formatTanggalJam(order.createdAt)}
                  </span>
                </div>
                {review.comment ? (
                  <p className="mt-2 text-sm leading-relaxed text-[#1A1A1A]">
                    {review.comment}
                  </p>
                ) : null}
                <p className="mt-2 text-sm text-[var(--dash-label)]">
                  {d.namaPembeli(order)} · Pesanan {String(order.code ?? order.id)}
                </p>
                {review.reply ? (
                  <p className="mt-2 rounded-lg bg-[var(--dash-page)] p-3 text-sm text-[#1A1A1A]">
                    Balasan toko ({review.reply.by ?? "Merchant"}):{" "}
                    {review.reply.text}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Tingkat penyelesaian & pembatalan */}
      <section aria-label="Tingkat penyelesaian dan pembatalan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Penyelesaian &amp; pembatalan
        </h2>
        <div className="mt-2 space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <ProgressBar
            value={keseluruhan.selesai}
            target={Math.max(1, keseluruhan.final)}
            label={`Penyelesaian keseluruhan (${keseluruhan.selesai} dari ${keseluruhan.final})`}
            tone="brand"
          />
          <ProgressBar
            value={mingguIni.selesai}
            target={Math.max(1, mingguIni.final)}
            label={`Minggu ini (${mingguIni.selesai} dari ${mingguIni.final})`}
            tone="brand"
          />
          <ProgressBar
            value={bulanIniT.selesai}
            target={Math.max(1, bulanIniT.final)}
            label={`Bulan ini (${bulanIniT.selesai} dari ${bulanIniT.final})`}
            tone="brand"
          />
          <p className="text-sm text-[var(--dash-label)]">
            Pembatalan keseluruhan: {keseluruhan.pctBatal}% ({keseluruhan.batal}{" "}
            dari {keseluruhan.final} pesanan final) · minggu ini{" "}
            {mingguIni.pctBatal}% · bulan ini {bulanIniT.pctBatal}%.
          </p>
        </div>
      </section>

      {/* Peringatan performa */}
      <section aria-label="Peringatan performa">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Peringatan performa
        </h2>
        {peringatan.length === 0 ? (
          <EmptyState
            icon={AlertTriangle}
            title="Performa baik — tidak ada peringatan"
            message={`Batas peringatan: rating di bawah ${BATAS_RATING.toFixed(1)}, penyelesaian di bawah ${BATAS_SELESAI}%, pembatalan di atas ${BATAS_BATAL}%.`}
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-2">
            {peringatan.map((p) => (
              <AlertBanner key={p} tone="warning" message={p} />
            ))}
          </div>
        )}
      </section>

      {/* Perbandingan dengan driver lain (agregat anonim) */}
      <section aria-label="Perbandingan dengan driver lain">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Perbandingan dengan driver lain
        </h2>
        {agregat === null ? (
          <EmptyState
            icon={TrendingUp}
            title={
              agregatError
                ? "Perbandingan antar driver belum bisa dimuat"
                : "Memuat perbandingan…"
            }
            message={
              agregatError
                ? `Agregat antar driver gagal dimuat — coba muat ulang halaman. Angka Anda sendiri di atas tetap akurat. (${agregatError})`
                : "Mengambil rata-rata anonim seluruh driver."
            }
            actionLabel={agregatError ? "Coba lagi" : undefined}
            onAction={agregatError ? muatAgregat : undefined}
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[var(--dash-label)]">
              Rata-rata dari {formatAngka(agregat.jumlahDriver)} driver aktif —
              hanya angka rata-rata, tanpa data pribadi driver lain.
            </p>
            {[
              {
                label: "Rating",
                saya:
                  rating === null
                    ? "—"
                    : rating.avg.toFixed(1).replace(".", ","),
                rata:
                  agregat.rataRata.rating === null
                    ? "—"
                    : agregat.rataRata.rating.toFixed(1).replace(".", ","),
              },
              {
                label: "Tingkat penyelesaian",
                saya: `${formatAngka(keseluruhan.pctSelesai)}%`,
                rata:
                  agregat.rataRata.tingkatPenyelesaian === null
                    ? "—"
                    : `${formatAngka(agregat.rataRata.tingkatPenyelesaian)}%`,
              },
              {
                label: "Kecepatan antar rata-rata",
                saya: kecepatan === null ? "—" : `${kecepatan.rata} mnt`,
                rata:
                  agregat.rataRata.kecepatanAntarMenit === null
                    ? "—"
                    : `${agregat.rataRata.kecepatanAntarMenit} mnt`,
              },
            ].map((b) => (
              <div
                key={b.label}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2 text-sm last:border-none last:pb-0"
              >
                <span className="font-medium text-[#1A1A1A]">{b.label}</span>
                <span className="text-[var(--dash-label)]">
                  Anda: <strong className="text-[#1A1A1A]">{b.saya}</strong>
                  {" · "}rata-rata driver:{" "}
                  <strong className="text-[#1A1A1A]">{b.rata}</strong>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tren performa mingguan */}
      <ChartCard
        title="Tren rating mingguan"
        subtitle="Rating rata-rata per minggu (8 minggu terakhir)"
        data={tren.ratingPerMinggu}
        type="line"
        formatValue={(v) => v.toFixed(1).replace(".", ",")}
        emptyTitle="Belum ada tren rating"
        emptyMessage="Tren rating mingguan muncul setelah ada ulasan."
      />
      <ChartCard
        title="Tren penyelesaian mingguan"
        subtitle="Tingkat penyelesaian per minggu (8 minggu terakhir)"
        data={tren.selesaiPerMinggu}
        type="line"
        formatValue={(v) => `${v}%`}
        emptyTitle="Belum ada tren penyelesaian"
        emptyMessage="Tren penyelesaian mingguan muncul setelah ada pesanan final."
      />

      {/* Target order */}
      <section aria-label="Target order">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Target order &amp; pencapaian
        </h2>
        <div className="mt-2 space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          {targetOrderHarian === null ? (
            <EmptyState
              title="Target order harian belum diatur"
              message="Pasang target order harian untuk melihat meter pencapaian. Target harian tersimpan di perangkat ini."
              className="border-none py-6"
            />
          ) : (
            <ProgressBar
              value={selesaiHariIni}
              target={targetOrderHarian}
              label="Target order harian"
              tone="brand"
            />
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              simpanHarian();
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">Target order harian</span>
              <input
                type="text"
                inputMode="numeric"
                value={inputTargetHarian}
                onChange={(e) => setInputTargetHarian(e.target.value)}
                placeholder="Target order harian"
                className="min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)]"
              />
            </label>
            <button
              type="submit"
              className="min-h-14 shrink-0 rounded-xl bg-[var(--dash-accent)] px-4 text-sm font-semibold text-white"
            >
              Simpan
            </button>
            {targetOrderHarian !== null ? (
              <button
                type="button"
                onClick={() => {
                  simpanTargetHarian(d.user.id, "order", null);
                  setTargetOrderHarian(null);
                }}
                className="min-h-14 shrink-0 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold"
              >
                Hapus
              </button>
            ) : null}
          </form>
          {targetOrderBulanan === null || targetOrderBulanan === undefined ? (
            <EmptyState
              title="Target order bulanan belum diatur"
              message="Target order bulanan tersimpan di profil Anda dan berlaku di semua perangkat."
              className="border-none py-6"
            />
          ) : (
            <ProgressBar
              value={selesaiBulanIni}
              target={targetOrderBulanan}
              label="Target order bulanan"
              tone="accent"
            />
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void simpanBulanan();
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">Target order bulanan</span>
              <input
                type="text"
                inputMode="numeric"
                value={inputTargetBulanan}
                onChange={(e) => setInputTargetBulanan(e.target.value)}
                placeholder="Target order bulanan"
                className="min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)]"
              />
            </label>
            <button
              type="submit"
              disabled={sibukTarget}
              className="min-h-14 shrink-0 rounded-xl bg-[var(--dash-accent)] px-4 text-sm font-semibold text-white disabled:opacity-40"
            >
              Simpan
            </button>
          </form>
        </div>
      </section>

      {/* Riwayat pesanan */}
      <section aria-label="Riwayat pesanan driver">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Riwayat pesanan
        </h2>
        <DataTable
          columns={[
            {
              key: "code",
              label: "Kode",
              render: (r) => String(r.code ?? r.id),
            },
            {
              key: "type",
              label: "Layanan",
              render: (r) => LABEL_TIPE[String(r.type ?? "")] ?? String(r.type ?? ""),
            },
            {
              key: "payoutDriverAmount",
              label: "Ongkir diterima",
              align: "right",
              render: (r) =>
                formatRupiah(
                  // v2.6.26 (perbaikan cek 11): pesanan yang sudah
                  // dikredit tampil sebesar nominal tersimpan
                  // (payoutDriverAmount), bukan hasil hitung ulang
                  // bagiHasil — sama seperti OrderCard & Penghasilan.
                  tarifDriver(
                    r,
                    settingNumber(d.settings, "driverMinFee", 8000),
                  ).jumlah,
                ),
            },
            {
              key: "status",
              label: "Status",
              render: (r) => <StatusBadge status={String(r.status ?? "")} />,
            },
            {
              key: "createdAt",
              label: "Tanggal",
              render: (r) => formatTanggal(r.createdAt),
            },
          ]}
          rows={d.orders as Array<ZetaRecord & { id: string }>}
          searchFields={["code", "id"]}
          searchPlaceholder="Cari kode pesanan…"
          dateFilter={{ value: rentang, onChange: setRentang }}
          emptyTitle="Belum ada riwayat pesanan"
          emptyMessage="Pesanan yang pernah Anda antar akan tampil di sini."
        />
      </section>
    </div>
  );
};
