/**
 * Ringkasan admin — 6 kartu KPI (GMV hari ini, pesanan hari ini,
 * top-up hari ini, merchant aktif & driver online, pesanan bermasalah,
 * saldo ZetaPay beredar) + arus kas 12 bulan + live order feed +
 * panel pesanan bermasalah + pesanan terbaru. Semua angka dari data
 * bootstrap asli; kosong → EmptyState.
 */
import React, { useMemo, useState } from "react";
import {
  Banknote,
  ShoppingBag,
  Wallet,
  Store,
  AlertTriangle,
  Coins,
} from "lucide-react";
import { useDashboard, koleksiArray, cariAkun } from "../../DashboardContext";
import { LiveOrderFeed } from "../../LiveOrderFeed";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatRupiah, formatAngka, formatTanggalJam } from "../../format";
import {
  bulanTerakhir,
  daftar,
  isHariIni,
  jumlahFare,
  labelBulan,
  labelLayanan,
  namaAkun,
  namaTokoOrder,
  pesananGmv,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import {
  hitungDriverAkun,
  hitungDriverOnline,
  hitungDriverDokumenPending,
} from "../../../utils/adminFixes";

export const RingkasanAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, newOrderIds, clearNew, navigate } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaTx = useMemo(() => daftar(data, "zeta-wallet-tx-v2"), [data]);
  const semuaReturns = useMemo(() => daftar(data, "zeta-returns-v2"), [data]);
  const semuaIssues = useMemo(() => daftar(data, "zeta-delivery-issues-v1"), [data]);
  const semuaTiket = useMemo(() => daftar(data, "zeta-tickets-v2"), [data]);
  const roster = useMemo(() => daftar(data, "zeta-drivers-v2"), [data]);
  const semuaDokumen = useMemo(() => daftar(data, "zeta-driver-docs-v1"), [data]);

  const orderHariIni = useMemo(() => semuaOrder.filter((o) => isHariIni(o.createdAt)), [semuaOrder]);
  const gmvHariIni = useMemo(() => jumlahFare(pesananGmv(orderHariIni)), [orderHariIni]);
  const topupHariIni = useMemo(
    () =>
      semuaTx
        .filter((t) => t.kind === "topup" && isHariIni(t.createdAt))
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    [semuaTx],
  );
  const merchantAktif = useMemo(
    () => accounts.filter((a) => a.role === "merchant").length,
    [accounts],
  );
  // v2.6.26 (perbaikan cek 4): angka UTAMA kartu ini adalah jumlah AKUN
  // terdaftar (sumber yang sama dengan layar Pengguna) — sebelumnya
  // headline menampilkan jumlah driver ONLINE dari roster, sehingga
  // tampil 9 padahal Pengguna menghitung 10 akun (selisih 1 driver
  // offline, mis. dokumennya belum di-acc). Angka online + dokumen
  // pending pindah ke subteks supaya alasannya tetap terlihat.
  const driverOnline = useMemo(() => hitungDriverOnline(roster), [roster]);
  const driverTerdaftar = useMemo(() => hitungDriverAkun(accounts), [accounts]);
  const dokumenPending = useMemo(
    () => hitungDriverDokumenPending(semuaDokumen),
    [semuaDokumen],
  );
  const bermasalah = useMemo(() => {
    const macet = semuaOrder.filter(
      (o) =>
        (o.paymentState === "paid" || o.paymentState === "cod") &&
        !["completed", "cancelled"].includes(o.status),
    );
    const returBuka = semuaReturns.filter((r) => r.status === "open").length;
    const isuBuka = semuaIssues.filter((i) => i.status !== "resolved").length;
    const tiketBuka = semuaTiket.filter((t) => t.status === "open").length;
    return { jumlah: macet.length + returBuka + isuBuka + tiketBuka, macet };
  }, [semuaOrder, semuaReturns, semuaIssues, semuaTiket]);
  const saldoBeredar = useMemo(
    () => accounts.reduce((s, a) => s + (Number(a.zetaPayBalance) || 0), 0),
    [accounts],
  );

  const arusKas = useMemo(() => {
    const bulan = bulanTerakhir(12);
    return bulan.map((b) => ({
      label: labelBulan(b),
      value: jumlahFare(
        pesananGmv(semuaOrder).filter(
          (o) => typeof o.createdAt === "string" && o.createdAt.slice(0, 7) === b,
        ),
      ),
    }));
  }, [semuaOrder]);

  const arusKasKeluar = useMemo(() => {
    const bulan = bulanTerakhir(12);
    return bulan.map((b) => ({
      label: labelBulan(b),
      value: semuaTx
        .filter(
          (t) =>
            (t.kind === "payout_merchant" ||
              t.kind === "payout_driver" ||
              t.kind === "refund") &&
            typeof t.createdAt === "string" &&
            t.createdAt.slice(0, 7) === b,
        )
        .reduce((s, t) => s + (Number(t.amount) || 0), 0),
    }));
  }, [semuaTx]);

  const terbaru = useMemo(
    () =>
      [...semuaOrder]
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
        .slice(0, 10),
    [semuaOrder],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="GMV hari ini"
          value={formatRupiah(gmvHariIni)}
          subtext={`dari ${formatAngka(pesananGmv(orderHariIni).length)} pesanan lunas`}
          icon={Banknote}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan hari ini"
          value={formatAngka(orderHariIni.length)}
          subtext={`nilai ${formatRupiah(jumlahFare(orderHariIni))}`}
          icon={ShoppingBag}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Top-up ZetaPay hari ini"
          value={formatRupiah(topupHariIni)}
          subtext={
            topupHariIni > 0
              ? `${formatAngka(semuaTx.filter((t) => t.kind === "topup" && isHariIni(t.createdAt)).length)} kali top-up`
              : "Belum ada top-up hari ini"
          }
          icon={Wallet}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Merchant & driver terdaftar"
          value={`${formatAngka(merchantAktif)} merchant · ${formatAngka(driverTerdaftar)} driver`}
          subtext={`${formatAngka(driverOnline)} dari ${formatAngka(driverTerdaftar)} driver sedang online${dokumenPending > 0 ? ` · ${formatAngka(dokumenPending)} driver menunggu persetujuan dokumen` : ""}`}
          icon={Store}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Pesanan bermasalah"
          value={formatAngka(bermasalah.jumlah)}
          subtext="bayar belum selesai, retur, komplain & laporan terbuka"
          icon={AlertTriangle}
          tone={bermasalah.jumlah > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
          onClick={() => navigate("/dashboard/admin/pesanan-bermasalah")}
        />
        <KpiCard
          label="Saldo ZetaPay beredar"
          value={formatRupiah(saldoBeredar)}
          subtext={`dititip ${formatAngka(accounts.length)} akun`}
          icon={Coins}
          updatedAt={lastUpdated}
          onClick={() => navigate("/dashboard/admin/saldo-beredar")}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ChartCard
          title="Arus kas 12 bulan"
          subtitle="Pemasukan dari pesanan lunas versus payout & refund per bulan"
          series={[
            { label: "Masuk", data: arusKas, color: "var(--dash-accent)" },
            { label: "Keluar", data: arusKasKeluar, color: "#DC2626" },
          ]}
          type="line"
          formatValue={formatRupiah}
          emptyTitle="Belum ada arus kas"
          emptyMessage="Arus kas dari pesanan lunas akan muncul di grafik ini."
        />
        <LiveOrderFeed
          orders={semuaOrder}
          newOrderIds={newOrderIds}
          onClearNew={clearNew}
          getBuyerName={(o) => cariAkun(accounts, o.customerId)?.name}
          onSelect={(o) => setDetailId(String(o.id))}
        />
      </div>

      {bermasalah.jumlah > 0 ? (
        <section className="rounded-xl border border-[#DC2626]/30 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#1A1A1A]">Perlu tindakan</h2>
            <button
              type="button"
              onClick={() => navigate("/dashboard/admin/pesanan-bermasalah")}
              className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
            >
              Lihat semua
            </button>
          </div>
          <ul className="mt-3 divide-y divide-[#E5E7EB]">
            {bermasalah.macet.slice(0, 5).map((o) => (
              <li key={String(o.id)}>
                <button
                  type="button"
                  onClick={() => setDetailId(String(o.id))}
                  className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm hover:bg-[var(--dash-page)]"
                >
                  <span>
                    <span className="font-semibold">{String(o.code ?? o.id)}</span>
                    <span className="block text-xs text-[var(--dash-label)]">
                      {labelLayanan(o.type)} · {namaTokoOrder(accounts, o)} · {formatTanggalJam(o.createdAt)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={String(o.status)} />
                    <span className="font-semibold">{formatRupiah(Number(o.fare) || 0)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Pesanan terbaru</h2>
        {terbaru.length === 0 ? (
          <EmptyState
            title="Belum ada pesanan"
            message="Pesanan yang masuk akan muncul di sini."
          />
        ) : (
          <DataTable
            columns={[
              { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
              { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
              { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
              { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
              { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
              { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
              { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
            ]}
            rows={terbaru}
            searchFields={["code", "customerName"]}
            searchPlaceholder="Cari kode atau pembeli…"
            onSelect={(r) => setDetailId(String(r.id))}
            emptyTitle="Belum ada pesanan"
          />
        )}
      </section>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
