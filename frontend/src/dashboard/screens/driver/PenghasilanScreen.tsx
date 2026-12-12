/**
 * Penghasilan & dompet driver (Fase 1 + target/insentif/penarikan Fase 4).
 *
 * Semua angka dari walletTx (payout_driver — yang sudah dikredit server)
 * dan order (bagiHasil meniru payoutSplit server untuk yang masih
 * diproses). Dashboard hanya MEMBACA payout — tidak menulis walletTx.
 * Target harian disimpan di perangkat ini (tidak ada field server
 * harian — field server hanya bulanan); insentif dibaca dari settings.
 * Leaderboard dari GET /api/dashboard/aggregates (agregat anonim —
 * tanpa userId/saldo driver lain; v2.6.18 fix).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Trophy, Wallet } from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { ExportXlsxPdfButtons } from "../../../components/dashboard/ExportXlsxPdfButtons";
import { HeatmapCard } from "../../../components/dashboard/HeatmapCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ProgressBar } from "../../../components/dashboard/ProgressBar";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatAngka, formatRupiah, formatTanggal, formatTanggalJam, namaHari } from "../../format";
import {
  DRIVER_BASE,
  LABEL_TIPE,
  bagiHasil,
  bacaTargetHarian,
  bulanIniWib,
  hariIniWib,
  isAktif,
  isSelesai,
  seninMingguIniWib,
  settingBoolean,
  settingNumber,
  simpanTargetHarian,
  statusHistoryAt,
  tambahHariYmd,
  tarifDriver,
  ubahProfil,
  useDriver,
  wibYmd,
} from "./helpers";
import { useToast } from "../../../components/dashboard/Toast";
import { fetchDriverAggregates } from "../../api";
import type { DriverAggregates, ZetaRecord } from "../../types";

const LABEL_JENIS_TX: Record<string, string> = {
  topup: "Top-up",
  payment: "Pembayaran",
  payout_merchant: "Payout merchant",
  payout_driver: "Payout antar",
  payout_reversal_merchant: "Reversal merchant",
  payout_reversal_driver: "Reversal antar",
  refund: "Refund",
  cashback: "Cashback",
  withdrawal: "Penarikan",
};

function jumlahPayout(
  tx: ZetaRecord[],
  dariYmd: string,
  sampaiYmd?: string,
): number {
  return tx
    .filter((t) => {
      if (t.kind !== "payout_driver") return false;
      const ymd = wibYmd(t.createdAt);
      if (ymd < dariYmd) return false;
      if (sampaiYmd && ymd > sampaiYmd) return false;
      return true;
    })
    .reduce((s, t) => s + Number(t.amount ?? 0), 0);
}

export const PenghasilanScreen: React.FC = () => {
  const d = useDriver();
  // FIX 11: ongkir minimum driver dari settings (default Rp8.000).
  // Dideklarasikan di atas, SEBELUM semua useMemo yang memakainya
  // (ringkas, perLayanan, heatmap, hariTerbaik) — sebelumnya deklarasi
  // ini ada di bawah memo-memo itu, dan karena tarifDriver() dipanggil
  // langsung (bukan lewat `??` yang malas dievaluasi), render
  // Penghasilan meledak ReferenceError TDZ begitu ada order selesai.
  const minFeeDriver = settingNumber(d.settings, "driverMinFee", 8000);
  const toast = useToast();
  const [targetHarian, setTargetHarian] = useState<number | null>(() =>
    bacaTargetHarian(d.user.id, "penghasilan"),
  );
  const [inputTargetHarian, setInputTargetHarian] = useState("");
  const [inputTargetBulanan, setInputTargetBulanan] = useState("");
  const [sibukTarget, setSibukTarget] = useState(false);
  const [filterPayout, setFilterPayout] = useState("");
  const [filterJenisTx, setFilterJenisTx] = useState("");
  const [agregat, setAgregat] = useState<DriverAggregates | null>(null);
  const [agregatError, setAgregatError] = useState<string | null>(null);

  // Leaderboard anonim antar driver — v2.6.18 fix.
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
        console.error("Gagal memuat agregat driver (leaderboard):", err);
        setAgregatError(pesan);
      });
    return () => {
      batal = true;
    };
  }, []);

  useEffect(() => muatAgregat(), [muatAgregat]);

  const hariIni = hariIniWib();
  const kemarin = tambahHariYmd(hariIni, -1);
  const seninIni = seninMingguIniWib();
  const seninLalu = tambahHariYmd(seninIni, -7);
  const bulanIni = bulanIniWib();
  const bulanLalu = (() => {
    const [y, m] = bulanIni.split("-").map(Number);
    const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
    return `${prev.y}-${String(prev.m).padStart(2, "0")}`;
  })();

  const ringkas = useMemo(() => {
    const hari = jumlahPayout(d.walletTx, hariIni);
    const hariKemarin = jumlahPayout(d.walletTx, kemarin, kemarin);
    const minggu = jumlahPayout(d.walletTx, seninIni);
    const mingguLalu = jumlahPayout(d.walletTx, seninLalu, tambahHariYmd(seninIni, -1));
    const jumlahBulan = (prefix: string) =>
      d.walletTx
        .filter(
          (t) =>
            t.kind === "payout_driver" &&
            wibYmd(t.createdAt).slice(0, 7) === prefix,
        )
        .reduce((s, t) => s + Number(t.amount ?? 0), 0);
    const bulan = jumlahBulan(bulanIni);
    const bulanKemarin = jumlahBulan(bulanLalu);
    const masihDiproses = d.aktif.reduce(
      (s, o) => s + bagiHasil(o, minFeeDriver).driver,
      0,
    );
    return {
      hari,
      hariKemarin,
      minggu,
      mingguLalu,
      bulan,
      bulanKemarin,
      masihDiproses,
    };
  }, [d.walletTx, d.aktif, hariIni, kemarin, seninIni, seninLalu, bulanIni, bulanLalu]);

  const grafik14Hari = useMemo(() => {
    const out: Array<{ label: string; value: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const ymd = tambahHariYmd(hariIni, -i);
      out.push({
        label: i === 0 ? "Hari ini" : ymd.slice(5),
        value: jumlahPayout(d.walletTx, ymd, ymd),
      });
    }
    return out;
  }, [d.walletTx, hariIni]);

  const barisTarif = useMemo(
    () =>
      d.orders.map((o) => {
        const t = tarifDriver(o);
        return {
          ...o,
          _payout: o.payoutDriverReversed
            ? "dibalik"
            : o.payoutDriverCredited
              ? "dikredit"
              : "menunggu",
          _tarif: t.jumlah,
        };
      }),
    [d.orders],
  );

  // Baris rincian tarif yang sedang tampil (pencarian + filter status
  // payout di dalam tabel) — inilah yang diekspor Excel/PDF.
  // (Ekspor CSV di bagian "Laporan & ekspor" tetap seperti semula:
  // ringkasan pesanan selesai.)
  const [tampilEkspor, setTampilEkspor] = useState(barisTarif);
  const onTampilBerubah = useCallback(
    (rows: typeof barisTarif) => setTampilEkspor(rows),
    [],
  );
  const kolomEkspor = useMemo(
    () => [
      { key: "code", label: "Kode", format: (_v: unknown, r: ZetaRecord) => String(r.code ?? r.id) },
      { key: "type", label: "Layanan", format: (_v: unknown, r: ZetaRecord) => LABEL_TIPE[String(r.type ?? "")] ?? String(r.type ?? "") },
      { key: "_tarif", label: "Tarif antar", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      { key: "fare", label: "Total bayar", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      {
        key: "_payout",
        label: "Status payout",
        format: (_v: unknown, r: ZetaRecord) =>
          r._payout === "dikredit" ? "Dikredit" : r._payout === "dibalik" ? "Dibalik" : "Menunggu",
      },
      { key: "createdAt", label: "Tanggal", format: (v: unknown) => formatTanggal(v) },
    ],
    [],
  );

  const perLayanan = useMemo(() => {
    const map = new Map<string, { jumlah: number; total: number; aktif: number }>();
    d.orders.forEach((o) => {
      const t = String(o.type ?? "");
      const cur = map.get(t) ?? { jumlah: 0, total: 0, aktif: 0 };
      if (isSelesai(o)) {
        cur.jumlah += 1;
        cur.total += tarifDriver(o, minFeeDriver).jumlah;
      } else if (isAktif(o)) {
        cur.aktif += bagiHasil(o, minFeeDriver).driver;
      }
      map.set(t, cur);
    });
    return [...map.entries()].map(([type, v]) => ({ type, ...v }));
  }, [d.orders]);

  const heatmap = useMemo(() => {
    const jam = new Array<number>(24).fill(0);
    let ada = false;
    d.selesai.forEach((o) => {
      const selesaiPada = statusHistoryAt(o, "completed");
      const dtx = selesaiPada ?? null;
      if (!dtx) return;
      const h = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          hour12: false,
        }).format(dtx),
      );
      if (Number.isFinite(h) && h >= 0 && h < 24) {
        jam[h] += tarifDriver(o, minFeeDriver).jumlah;
        ada = true;
      }
    });
    return { data: jam.map((value, hour) => ({ hour, value })), ada };
  }, [d.selesai]);

  const hariTerbaik = useMemo(() => {
    const map = new Map<string, number>();
    d.selesai.forEach((o) => {
      const selesaiPada = statusHistoryAt(o, "completed");
      const ymd = wibYmd(selesaiPada ?? o.createdAt);
      if (!ymd) return;
      map.set(ymd, (map.get(ymd) ?? 0) + tarifDriver(o, minFeeDriver).jumlah);
    });
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [d.selesai]);

  const payoutRingkasan = useMemo(() => {
    let dikredit = 0;
    let menunggu = 0;
    let dibalik = 0;
    d.orders.forEach((o) => {
      if (o.payoutDriverReversed) dibalik += 1;
      else if (o.payoutDriverCredited) dikredit += 1;
      else if (isAktif(o) || isSelesai(o)) menunggu += 1;
    });
    return { dikredit, menunggu, dibalik };
  }, [d.orders]);

  const notifPenghasilan = d.notifications.filter(
    (n) =>
      n.type === "withdrawal" ||
      String(n.title ?? "").includes("antar") ||
      String(n.title ?? "").includes("Penarikan"),
  );
  const batasSaldo = settingNumber(d.settings, "topupMaxBalance", 10000000);
  const saldo = Number(d.user.zetaPayBalance ?? 0);
  const saldoHampirPenuh = saldo >= batasSaldo * 0.9;

  const minTarik = settingNumber(d.settings, "withdrawalMinAmount", 50000);
  const biayaTarik = settingNumber(d.settings, "withdrawalFee", 0);
  const penarikanPending = d.withdrawals.filter((w) => w.status === "pending").length;

  const insentifAktif = settingBoolean(d.settings, "incentiveActive", false);
  const insentifMin = d.settings.incentiveMinOrders as number | null | undefined;
  const insentifBonus = d.settings.incentiveBonusAmount as number | null | undefined;
  const orderHariIni = d.orders.filter(
    (o) => wibYmd(o.createdAt) === hariIni,
  ).length;

  const targetBulanan = d.user.targetEarningsMonthly ?? null;

  const simpanHarian = () => {
    const n = Number(inputTargetHarian.replace(/\D/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("Isi target harian (Rp) dengan angka lebih dari 0.");
      return;
    }
    simpanTargetHarian(d.user.id, "penghasilan", n);
    setTargetHarian(n);
    setInputTargetHarian("");
    toast.success("Target penghasilan harian tersimpan di perangkat ini.");
  };

  const simpanBulanan = async () => {
    const n = Number(inputTargetBulanan.replace(/\D/g, ""));
    if (!Number.isFinite(n) || n <= 0) {
      toast.error("Isi target bulanan (Rp) dengan angka lebih dari 0.");
      return;
    }
    setSibukTarget(true);
    try {
      await ubahProfil(d, { targetEarningsMonthly: n }, "Target bulanan tersimpan.", toast);
      setInputTargetBulanan("");
    } finally {
      setSibukTarget(false);
    }
  };

  const hapusBulanan = async () => {
    setSibukTarget(true);
    try {
      await ubahProfil(d, { targetEarningsMonthly: null }, "Target bulanan dihapus.", toast);
    } finally {
      setSibukTarget(false);
    }
  };

  const barisEkspor = useMemo(
    () =>
      d.selesai.map((o) => ({
        kode: String(o.code ?? o.id),
        tanggal: formatTanggal(o.createdAt),
        layanan: LABEL_TIPE[String(o.type ?? "")] ?? String(o.type ?? ""),
        totalBayar: Number(o.fare ?? 0),
        tarifAntar: tarifDriver(o, minFeeDriver).jumlah,
        statusPayout: o.payoutDriverReversed
          ? "Dibalik"
          : o.payoutDriverCredited
            ? "Dikredit"
            : "Menunggu",
      })),
    [d.selesai],
  );

  return (
    <div className="space-y-5">
      {saldoHampirPenuh ? (
        <AlertBanner
          tone="warning"
          title="Saldo mendekati batas"
          message={`Saldo Anda ${formatRupiah(saldo)} mendekati batas maksimal ${formatRupiah(batasSaldo)}. Pertimbangkan penarikan saldo ke bank.`}
        />
      ) : null}

      {/* Kartu saldo */}
      <div className="space-y-3">
        <KpiCard
          label="Saldo ZetaPay"
          value={formatRupiah(saldo)}
          subtext={
            ringkas.masihDiproses > 0
              ? `Masih diproses: ${formatRupiah(ringkas.masihDiproses)} dari ${d.aktif.length} pesanan aktif`
              : "Tidak ada penghasilan yang masih diproses"
          }
          icon={Wallet}
          updatedAt={d.lastUpdated}
        />
        <KpiCard
          label="Penghasilan hari ini"
          value={formatRupiah(ringkas.hari)}
          subtext={`Kemarin: ${formatRupiah(ringkas.hariKemarin)}`}
          updatedAt={d.lastUpdated}
        />
        <KpiCard
          label="Penghasilan minggu ini"
          value={formatRupiah(ringkas.minggu)}
          subtext={`Minggu lalu: ${formatRupiah(ringkas.mingguLalu)}`}
          updatedAt={d.lastUpdated}
        />
        <KpiCard
          label="Penghasilan bulan ini"
          value={formatRupiah(ringkas.bulan)}
          subtext={`Bulan lalu: ${formatRupiah(ringkas.bulanKemarin)}`}
          updatedAt={d.lastUpdated}
        />
      </div>

      <ChartCard
        title="Penghasilan 14 hari terakhir"
        subtitle="Ongkir/tarif yang sudah dikredit (payout_driver)"
        data={grafik14Hari}
        type="bar"
        formatValue={formatRupiah}
        emptyTitle="Belum ada penghasilan 14 hari terakhir"
        emptyMessage="Penghasilan dari pesanan yang selesai akan muncul di sini."
      />

      {/* Rincian tarif per pesanan */}
      <section aria-label="Rincian tarif per pesanan" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1A1A1A]">
              Rincian tarif per pesanan
            </h2>
            <p className="text-sm text-[var(--dash-label)]">
              Dikredit {payoutRingkasan.dikredit} · Menunggu {payoutRingkasan.menunggu} · Dibalik {payoutRingkasan.dibalik}
            </p>
          </div>
          <ExportXlsxPdfButtons
            data={tampilEkspor}
            columns={kolomEkspor}
            fileBase="Penghasilan-Driver"
            judulPdf="Penghasilan — Driver ZETA"
          />
        </div>
        <p className="text-sm text-[var(--dash-label)]">
          {tampilEkspor.length} pesanan tampil — file berisi baris ini saja.
        </p>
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
              key: "_tarif",
              label: "Tarif antar",
              align: "right",
              render: (r) => formatRupiah(Number(r._tarif ?? 0)),
            },
            {
              key: "fare",
              label: "Total bayar",
              align: "right",
              render: (r) => formatRupiah(Number(r.fare ?? 0)),
            },
            {
              key: "_payout",
              label: "Status payout",
              render: (r) => (
                <StatusBadge
                  status={String(r._payout)}
                  label={
                    r._payout === "dikredit"
                      ? "Dikredit"
                      : r._payout === "dibalik"
                        ? "Dibalik"
                        : "Menunggu"
                  }
                  tone={
                    r._payout === "dikredit"
                      ? "ok"
                      : r._payout === "dibalik"
                        ? "bad"
                        : "wait"
                  }
                />
              ),
            },
          ]}
          rows={barisTarif as unknown as Array<ZetaRecord & { id: string }>}
          searchFields={["code", "id"]}
          searchPlaceholder="Cari kode pesanan…"
          onFilteredRowsChange={onTampilBerubah as unknown as (rows: Array<ZetaRecord & { id: string }>) => void}
          statusFilter={{
            value: filterPayout,
            options: [
              { value: "dikredit", label: "Dikredit" },
              { value: "menunggu", label: "Menunggu" },
              { value: "dibalik", label: "Dibalik" },
            ],
            onChange: setFilterPayout,
            field: "_payout",
          }}
          emptyTitle="Belum ada pesanan"
          emptyMessage="Rincian tarif per pesanan akan tampil di sini."
        />
      </section>

      {/* Penghasilan per layanan */}
      <section aria-label="Penghasilan per layanan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Penghasilan per layanan
        </h2>
        {perLayanan.length === 0 ? (
          <EmptyState
            title="Belum ada penghasilan per layanan"
            message="Setelah ada pesanan selesai, perbandingan antar layanan tampil di sini."
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-2">
            {perLayanan.map((p) => (
              <div
                key={p.type}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <div>
                  <p className="font-semibold text-[#1A1A1A]">
                    {LABEL_TIPE[p.type] ?? p.type}
                  </p>
                  <p className="text-sm text-[var(--dash-label)]">
                    {formatAngka(p.jumlah)} pesanan selesai
                    {p.aktif > 0 ? ` · masih diproses ${formatRupiah(p.aktif)}` : ""}
                  </p>
                </div>
                <p className="shrink-0 font-bold text-[#15803D]">
                  {formatRupiah(p.total)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Masih diproses */}
      <section aria-label="Penghasilan yang masih diproses">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Penghasilan yang masih diproses
        </h2>
        {d.aktif.length === 0 ? (
          <EmptyState
            title="Tidak ada yang masih diproses"
            message="Pesanan yang ditugaskan tapi belum selesai akan tampil di sini beserta perkiraan tarifnya."
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-2">
            {d.aktif.map((o) => (
              <div
                key={String(o.id)}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#1A1A1A]">
                    {String(o.code ?? o.id)}
                  </p>
                  <p className="text-sm text-[var(--dash-label)]">
                    {LABEL_TIPE[String(o.type ?? "")] ?? ""} ·{" "}
                    {formatTanggalJam(o.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-bold text-[#15803D]">
                    {formatRupiah(bagiHasil(o, minFeeDriver).driver)}
                  </p>
                  <StatusBadge status={String(o.status ?? "")} />
                </div>
              </div>
            ))}
            <p className="text-sm text-[var(--dash-label)]">
              Total masih diproses:{" "}
              <strong className="text-[#1A1A1A]">{formatRupiah(ringkas.masihDiproses)}</strong>{" "}
              — dikredit saat tiap pesanan selesai.
            </p>
          </div>
        )}
      </section>

      {/* Jam & hari paling menghasilkan */}
      <section aria-label="Jam dan hari paling menghasilkan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Jam &amp; hari paling menghasilkan
        </h2>
        {heatmap.ada ? (
          <HeatmapCard
            title="Jam tersibuk"
            subtitle="Total tarif yang dikredit per jam (WIB)"
            data={heatmap.data}
            formatValue={formatRupiah}
            className="mt-2"
          />
        ) : (
          <EmptyState
            title="Belum ada data jam sibuk"
            message="Setelah ada pesanan selesai, jam paling menghasilkan tampil di sini."
            className="mt-2"
          />
        )}
        {hariTerbaik.length > 0 ? (
          <div className="mt-2 space-y-2">
            {hariTerbaik.map(([ymd, total]) => (
              <div
                key={ymd}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4"
              >
                <p className="font-medium text-[#1A1A1A]">
                  {namaHari(ymd)}, {formatTanggal(ymd)}
                </p>
                <p className="font-bold text-[#15803D]">{formatRupiah(total)}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Leaderboard — agregat anonim antar driver */}
      <section aria-label="Leaderboard penghasilan driver">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Leaderboard penghasilan driver
        </h2>
        {agregat === null ? (
          <EmptyState
            icon={Trophy}
            title={
              agregatError
                ? "Leaderboard belum bisa dimuat"
                : "Memuat leaderboard…"
            }
            message={
              agregatError
                ? `Leaderboard gagal dimuat — coba muat ulang halaman. Penghasilan Anda sendiri di atas tetap akurat. (${agregatError})`
                : "Mengambil peringkat anonim seluruh driver."
            }
            actionLabel={agregatError ? "Coba lagi" : undefined}
            onAction={agregatError ? muatAgregat : undefined}
            className="mt-2"
          />
        ) : agregat.leaderboard.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="Belum ada peringkat"
            message="Belum ada driver yang menyelesaikan pesanan — leaderboard muncul setelah ada pesanan selesai."
            className="mt-2"
          />
        ) : (
          <div className="mt-2">
            {agregat.saya?.rank !== null && agregat.saya?.rank !== undefined ? (
              <p className="mb-2 text-sm text-[var(--dash-label)]">
                Anda peringkat{" "}
                <strong className="text-[#1A1A1A]">#{agregat.saya.rank}</strong>{" "}
                dari {formatAngka(agregat.leaderboard.length)} driver di
                leaderboard.
              </p>
            ) : (
              <p className="mb-2 text-sm text-[var(--dash-label)]">
                Anda belum masuk leaderboard — selesaikan pesanan untuk
                tampil di sini.
              </p>
            )}
            <ol className="space-y-2">
              {agregat.leaderboard.map((b) => {
                const saya = agregat.saya?.rank === b.rank;
                return (
                  <li
                    key={b.rank}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-4 ${
                      saya
                        ? "border-[var(--dash-accent)] bg-[var(--dash-accent)]/5"
                        : "border-[#E5E7EB] bg-white"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          b.rank === 1
                            ? "bg-[#EAB308] text-[#1A1A1A]" /* v2.6.20: putih di emas 1.92:1 -> teks gelap 9.08:1 */
                            : b.rank === 2
                              ? "bg-[#E5E7EB] text-[#1A1A1A]"
                              : b.rank === 3
                                ? "bg-[#9CA3AF] text-[#1A1A1A]" /* v2.6.20: putih di abu 2.54:1 -> teks gelap */
                                : "bg-[var(--dash-page)] text-[var(--dash-label)]"
                        }`}
                      >
                        {b.rank}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#1A1A1A]">
                          {b.nama}
                          {saya ? " (Anda)" : ""}
                        </p>
                        <p className="text-sm text-[var(--dash-label)]">
                          {formatAngka(b.orderSelesai)} pesanan selesai
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 font-bold text-[#15803D]">
                      {formatRupiah(b.totalPenghasilan)}
                    </p>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-xs text-[var(--dash-label)]">
              Hanya nama tampil dan angka agregat — tanpa data pribadi
              driver lain.
            </p>
          </div>
        )}
      </section>

      {/* Laporan & ekspor */}
      <section aria-label="Laporan dan ekspor penghasilan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Laporan &amp; ekspor penghasilan
        </h2>
        <div className="mt-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">
            Ringkasan pesanan selesai: {formatAngka(d.selesai.length)} pesanan ·{" "}
            total {formatRupiah(ringkas.bulan)} bulan ini ·{" "}
            {payoutRingkasan.dibalik} reversal.
          </p>
          <div className="mt-3">
            <ExportButton
              data={barisEkspor}
              columns={[
                { key: "kode", label: "Kode" },
                { key: "tanggal", label: "Tanggal" },
                { key: "layanan", label: "Layanan" },
                { key: "totalBayar", label: "Total bayar", format: (v) => formatRupiah(Number(v)) },
                { key: "tarifAntar", label: "Tarif antar", format: (v) => formatRupiah(Number(v)) },
                { key: "statusPayout", label: "Status payout" },
              ]}
              fileName="penghasilan-driver"
              label="Ekspor CSV penghasilan"
              disabled={barisEkspor.length === 0}
            />
          </div>
        </div>
      </section>

      {/* Target penghasilan harian (perangkat) & bulanan (server) */}
      <section aria-label="Target penghasilan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Target penghasilan
        </h2>
        <div className="mt-2 space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          {targetHarian === null ? (
            <EmptyState
              icon={Wallet}
              title="Target harian belum diatur"
              message="Pasang target penghasilan harian untuk melihat meter pencapaian. Target harian tersimpan di perangkat ini."
              className="border-none py-6"
            />
          ) : (
            <ProgressBar
              value={ringkas.hari}
              target={targetHarian}
              formatValue={formatRupiah}
              label="Target harian"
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
              <span className="sr-only">Target harian (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                value={inputTargetHarian}
                onChange={(e) => setInputTargetHarian(e.target.value)}
                placeholder="Target harian (Rp)"
                className="min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)]"
              />
            </label>
            <button
              type="submit"
              className="min-h-14 shrink-0 rounded-xl bg-[var(--dash-accent)] px-4 text-sm font-semibold text-white"
            >
              Simpan
            </button>
            {targetHarian !== null ? (
              <button
                type="button"
                onClick={() => {
                  simpanTargetHarian(d.user.id, "penghasilan", null);
                  setTargetHarian(null);
                }}
                className="min-h-14 shrink-0 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold"
              >
                Hapus
              </button>
            ) : null}
          </form>
          {targetBulanan === null || targetBulanan === undefined ? (
            <EmptyState
              icon={Wallet}
              title="Target bulanan belum diatur"
              message="Target penghasilan bulanan tersimpan di profil Anda dan berlaku di semua perangkat."
              className="border-none py-6"
            />
          ) : (
            <ProgressBar
              value={ringkas.bulan}
              target={targetBulanan}
              formatValue={formatRupiah}
              label="Target bulanan"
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
              <span className="sr-only">Target bulanan (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                value={inputTargetBulanan}
                onChange={(e) => setInputTargetBulanan(e.target.value)}
                placeholder="Target bulanan (Rp)"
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
            {targetBulanan !== null && targetBulanan !== undefined ? (
              <button
                type="button"
                disabled={sibukTarget}
                onClick={() => void hapusBulanan()}
                className="min-h-14 shrink-0 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold disabled:opacity-40"
              >
                Hapus
              </button>
            ) : null}
          </form>
        </div>
      </section>

      {/* Insentif & bonus */}
      <section aria-label="Insentif dan bonus">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Insentif &amp; bonus
        </h2>
        {!insentifAktif || insentifMin === null || insentifMin === undefined || insentifBonus === null || insentifBonus === undefined ? (
          <EmptyState
            icon={Trophy}
            title="Insentif belum aktif"
            message="Aturan insentif belum diaktifkan di pengaturan platform — tidak ada bonus yang berlaku saat ini."
            className="mt-2"
          />
        ) : (
          <div className="mt-2 space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
            <p className="text-sm text-[#1A1A1A]">
              Bonus <strong>{formatRupiah(insentifBonus)}</strong> bila
              menyelesaikan <strong>{formatAngka(insentifMin)} order</strong>.
              Periode insentif tidak ditentukan di pengaturan — progres di
              bawah dihitung dari order hari ini.
            </p>
            <ProgressBar
              value={orderHariIni}
              target={insentifMin}
              label="Order hari ini"
              tone="accent"
            />
          </div>
        )}
      </section>

      {/* Penarikan saldo */}
      <section aria-label="Penarikan saldo">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Penarikan saldo ke bank
        </h2>
        <div className="mt-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <p className="text-sm text-[var(--dash-label)]">
            Minimal {formatRupiah(minTarik)} · biaya admin{" "}
            {formatRupiah(biayaTarik)} · saldo berkurang saat admin
            menyetujui.
            {penarikanPending > 0
              ? ` ${penarikanPending} pengajuan menunggu keputusan admin.`
              : " Tidak ada pengajuan yang menunggu."}
          </p>
          <button
            type="button"
            onClick={() => d.navigate(`${DRIVER_BASE}/penghasilan/penarikan`)}
            className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white"
          >
            <Banknote className="h-5 w-5" aria-hidden="true" />
            Ajukan penarikan saldo
          </button>
        </div>
      </section>

      {/* Riwayat dompet */}
      <section aria-label="Riwayat dompet">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Riwayat dompet
        </h2>
        <DataTable
          columns={[
            {
              key: "createdAt",
              label: "Tanggal",
              render: (r) => formatTanggalJam(r.createdAt),
            },
            {
              key: "kind",
              label: "Jenis",
              render: (r) => LABEL_JENIS_TX[String(r.kind ?? "")] ?? String(r.kind ?? ""),
            },
            {
              key: "note",
              label: "Keterangan",
              render: (r) => (
                <span>
                  {String(r.note ?? "")}
                  {r.orderId ? (
                    <span className="block text-xs text-[var(--dash-label)]">
                      {String(r.orderId)}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: "amount",
              label: "Jumlah",
              align: "right",
              render: (r) => (
                <span
                  className={
                    Number(r.amount ?? 0) < 0
                      ? "font-semibold text-[#DC2626]"
                      : "font-semibold text-[#15803D]"
                  }
                >
                  {formatRupiah(Number(r.amount ?? 0))}
                </span>
              ),
            },
          ]}
          rows={d.walletTx as Array<ZetaRecord & { id: string }>}
          searchFields={["orderId", "note"]}
          searchPlaceholder="Cari kode order atau keterangan…"
          statusFilter={{
            value: filterJenisTx,
            options: [
              { value: "payout_driver", label: "Payout antar" },
              { value: "payout_reversal_driver", label: "Reversal antar" },
              { value: "topup", label: "Top-up" },
              { value: "refund", label: "Refund" },
              { value: "cashback", label: "Cashback" },
              { value: "withdrawal", label: "Penarikan" },
              { value: "payment", label: "Pembayaran" },
            ],
            onChange: setFilterJenisTx,
            field: "kind",
          }}
          emptyTitle="Belum ada mutasi dompet"
          emptyMessage="Transaksi dompet Anda (payout, top-up, reversal, penarikan) akan tampil di sini."
        />
      </section>

      {/* Notifikasi penghasilan */}
      <section aria-label="Notifikasi penghasilan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Notifikasi penghasilan
        </h2>
        {notifPenghasilan.length === 0 ? (
          <EmptyState
            title="Belum ada notifikasi penghasilan"
            message="Pemberitahuan payout masuk, reversal, dan penarikan akan tampil di sini."
            className="mt-2"
          />
        ) : (
          <ul className="mt-2 divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white px-4">
            {notifPenghasilan.slice(0, 10).map((n) => (
              <li key={String(n.id)} className="py-3">
                <p className="text-sm font-semibold text-[#1A1A1A]">
                  {String(n.title ?? "Notifikasi")}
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
    </div>
  );
};
