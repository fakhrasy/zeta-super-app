/**
 * Pusat pesanan bermasalah — satu layar untuk semua yang butuh
 * tindakan: sudah bayar tapi belum selesai, laporan pengiriman
 * terbuka, dan komplain (tiket) terbuka. Klik baris pesanan membuka
 * detail + aksi cepat; laporan/komplain diselesaikan dari layar Retur.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, parseTanggal } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

const ISSUE_LABEL: Record<string, string> = {
  alamat_salah: "Alamat salah",
  penerima_tidak_ada: "Penerima tidak ada",
  barang_rusak: "Barang rusak",
  kendaraan_mogok: "Kendaraan mogok",
  cuaca: "Cuaca",
  lainnya: "Lainnya",
};

export const PesananBermasalahAdmin: React.FC = () => {
  const { data, accounts, navigate } = useDashboard();
  const [detailId, setDetailId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const semuaIssues = useMemo(() => daftar(data, "zeta-delivery-issues-v1"), [data]);
  const semuaTiket = useMemo(() => daftar(data, "zeta-tickets-v2"), [data]);

  /** Sudah bayar tapi belum selesai — diurutkan dari yang paling lama. */
  const macet = useMemo(() => {
    const now = Date.now();
    return semuaOrder
      .filter(
        (o) =>
          (o.paymentState === "paid" || o.paymentState === "cod") &&
          !["completed", "cancelled"].includes(o.status),
      )
      .map((o) => {
        const d = parseTanggal(o.createdAt);
        return { o, menit: d ? Math.round((now - d.getTime()) / 60000) : 0 };
      })
      .sort((a, b) => b.menit - a.menit)
      .map((x) => x.o);
  }, [semuaOrder]);

  const isuBuka = useMemo(
    () =>
      semuaIssues
        .filter((i) => i.status !== "resolved")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaIssues],
  );

  const tiketBuka = useMemo(
    () =>
      semuaTiket
        .filter((t) => t.status === "open")
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaTiket],
  );

  const total = macet.length + isuBuka.length + tiketBuka.length;

  return (
    <div className="space-y-6">
      {total === 0 ? (
        <EmptyState
          title="Tidak ada pesanan bermasalah"
          message="Semua pesanan berbayar sudah selesai atau dibatalkan, dan tidak ada laporan maupun komplain terbuka."
        />
      ) : (
        <AlertBanner
          tone="warning"
          title={`${total} hal butuh tindakan`}
          message={`${macet.length} pesanan sudah bayar tapi belum selesai · ${isuBuka.length} laporan pengiriman terbuka · ${tiketBuka.length} komplain terbuka.`}
        />
      )}

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Sudah bayar tapi belum selesai ({macet.length})
        </h2>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
            { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
            { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
            { key: "driverId", label: "Driver", render: (r) => (r.driverId ? namaAkun(accounts, r.driverId) : "Belum ada") },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
            { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={macet}
          searchFields={["code", "customerName"]}
          searchPlaceholder="Cari kode atau pembeli…"
          onSelect={(r) => setDetailId(String(r.id))}
          emptyTitle="Tidak ada pesanan macet"
          emptyMessage="Pesanan berbayar yang belum selesai akan muncul di sini."
        />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1A1A1A]">
            Laporan pengiriman terbuka ({isuBuka.length})
          </h2>
          <button
            type="button"
            onClick={() => navigate("/dashboard/admin/retur")}
            className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
          >
            Kelola di layar Retur
          </button>
        </div>
        <DataTable
          columns={[
            { key: "orderId", label: "Pesanan", render: (r) => String(r.orderId ?? "—") },
            { key: "type", label: "Jenis", render: (r) => ISSUE_LABEL[String(r.type)] ?? String(r.type) },
            { key: "reporterId", label: "Pelapor", render: (r) => namaAkun(accounts, r.reporterId) },
            { key: "description", label: "Deskripsi", render: (r) => String(r.description ?? "") },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "createdAt", label: "Dilaporkan", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={isuBuka}
          searchFields={["orderId", "description"]}
          searchPlaceholder="Cari kode pesanan atau deskripsi…"
          emptyTitle="Tidak ada laporan terbuka"
        />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#1A1A1A]">
            Komplain terbuka ({tiketBuka.length})
          </h2>
          <button
            type="button"
            onClick={() => navigate("/dashboard/admin/retur")}
            className="text-sm font-semibold text-[var(--dash-accent)] hover:underline"
          >
            Kelola di layar Retur
          </button>
        </div>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "subject", label: "Subjek", render: (r) => String(r.subject ?? "") },
            { key: "userId", label: "Pelapor", render: (r) => namaAkun(accounts, r.userId) },
            { key: "category", label: "Kategori", render: (r) => String(r.category ?? "") },
            { key: "createdAt", label: "Dibuat", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={tiketBuka}
          searchFields={["code", "subject"]}
          searchPlaceholder="Cari kode atau subjek…"
          emptyTitle="Tidak ada komplain terbuka"
        />
      </section>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
