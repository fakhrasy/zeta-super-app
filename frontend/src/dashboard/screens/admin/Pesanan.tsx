/**
 * Pesanan — peta status pesanan (hitung per status, klik memfilter),
 * live order feed, dan daftar pesanan lengkap dengan pencarian,
 * filter status/tanggal, dan detail sekali klik + aksi cepat admin.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDashboard, cariAkun } from "../../DashboardContext";
import { LiveOrderFeed } from "../../LiveOrderFeed";
import { DataTable } from "../../../components/dashboard/DataTable";
import { ExportXlsxPdfButtons } from "../../../components/dashboard/ExportXlsxPdfButtons";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, LABEL_STATUS } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";

const SEMUA_STATUS = [
  "pending",
  "kitchen_preparing",
  "food_ready",
  "seller_confirmed",
  "packed",
  "driver_assigned",
  "driver_arrived",
  "in_transit",
  "completed",
  "cancelled",
] as const;

export const PesananAdmin: React.FC = () => {
  const { data, accounts, newOrderIds, clearNew } = useDashboard();
  const [tab, setTab] = useState("semua");
  const [detailId, setDetailId] = useState<string | null>(null);
  // v2.6.20: buka drawer detail langsung dari notifikasi (`?order=<id>`).
  // Sekali saja per mount — polling tidak boleh membuka ulang drawer
  // yang sudah ditutup pengguna.
  const orderParamDibuka = useRef(false);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  useEffect(() => {
    if (orderParamDibuka.current) return;
    const id = new URLSearchParams(window.location.search).get("order");
    if (!id) return;
    if (semuaOrder.some((o) => String(o.id) === id)) {
      orderParamDibuka.current = true;
      setDetailId(id);
    }
  }, [semuaOrder]);

  const hitungStatus = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of semuaOrder) m.set(String(o.status), (m.get(String(o.status)) ?? 0) + 1);
    return m;
  }, [semuaOrder]);

  const tampil = useMemo(
    () =>
      [...semuaOrder]
        .filter((o) => tab === "semua" || String(o.status) === tab)
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? ""))),
    [semuaOrder, tab],
  );

  const tabs = [
    { value: "semua", label: "Semua", count: semuaOrder.length },
    ...SEMUA_STATUS.map((s) => ({
      value: s,
      label: LABEL_STATUS[s] ?? s,
      count: hitungStatus.get(s) ?? 0,
    })),
  ];

  // Baris yang sedang tampil (tab + pencarian di dalam tabel) — inilah
  // yang diekspor; DataTable melaporkannya lewat onFilteredRowsChange.
  const [tampilEkspor, setTampilEkspor] = useState(tampil);
  const onTampilBerubah = useCallback(
    (rows: typeof tampil) => setTampilEkspor(rows),
    [],
  );
  const kolomEkspor = useMemo(
    () => [
      { key: "code", label: "Kode", format: (_v: unknown, r: (typeof tampil)[number]) => String(r.code ?? r.id) },
      { key: "type", label: "Layanan", format: (_v: unknown, r: (typeof tampil)[number]) => labelLayanan(r.type) },
      { key: "customerId", label: "Pembeli", format: (_v: unknown, r: (typeof tampil)[number]) => namaAkun(accounts, r.customerId) },
      { key: "storeIds", label: "Merchant", format: (_v: unknown, r: (typeof tampil)[number]) => namaTokoOrder(accounts, r) },
      { key: "driverId", label: "Driver", format: (_v: unknown, r: (typeof tampil)[number]) => (r.driverId ? namaAkun(accounts, r.driverId) : "—") },
      {
        key: "status",
        label: "Status",
        format: (_v: unknown, r: (typeof tampil)[number]) => LABEL_STATUS[String(r.status)] ?? String(r.status),
      },
      {
        key: "paymentState",
        label: "Bayar",
        format: (_v: unknown, r: (typeof tampil)[number]) => {
          const s = String(r.paymentState ?? "pending");
          return (
            LABEL_STATUS[s] ??
            (s === "paid"
              ? "Lunas"
              : s === "cod"
                ? "COD"
                : s === "held"
                  ? "Ditahan"
                  : s === "refunded"
                    ? "Dikembalikan"
                    : s.replace(/_/g, " "))
          );
        },
      },
      { key: "fare", label: "Total", format: (v: unknown) => formatRupiah(Number(v) || 0) },
      { key: "createdAt", label: "Waktu", format: (v: unknown) => formatTanggalJam(v) },
    ],
    [accounts],
  );

  return (
    <div className="space-y-5">
      <LiveOrderFeed
        orders={semuaOrder}
        newOrderIds={newOrderIds}
        onClearNew={clearNew}
        getBuyerName={(o) => cariAkun(accounts, o.customerId)?.name}
        onSelect={(o) => setDetailId(String(o.id))}
        limit={5}
      />

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Peta status pesanan</h2>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Klik satu status untuk memfilter daftar di bawah.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {SEMUA_STATUS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTab(tab === s ? "semua" : s)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                tab === s
                  ? "border-[var(--dash-accent)] bg-[var(--dash-accent)] text-white"
                  : "border-[#E5E7EB] bg-white text-[#1A1A1A] hover:bg-[var(--dash-page)]"
              }`}
            >
              {LABEL_STATUS[s] ?? s} · {hitungStatus.get(s) ?? 0}
            </button>
          ))}
        </div>
      </section>

      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--dash-label)]">
          {tampilEkspor.length} pesanan tampil — file berisi baris ini saja.
        </p>
        <ExportXlsxPdfButtons
          data={tampilEkspor}
          columns={kolomEkspor}
          fileBase="Pesanan"
          judulPdf="Pesanan — Admin ZETA"
        />
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          { key: "driverId", label: "Driver", render: (r) => (r.driverId ? namaAkun(accounts, r.driverId) : "—") },
          { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
          { key: "paymentState", label: "Bayar", render: (r) => <StatusBadge status={String(r.paymentState ?? "pending")} /> },
          { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
          { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
        ]}
        rows={tampil}
        searchFields={["code", "customerName", "id"]}
        searchPlaceholder="Cari kode, pembeli, atau id pesanan…"
        onFilteredRowsChange={onTampilBerubah}
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle="Belum ada pesanan"
        emptyMessage={
          tab === "semua"
            ? "Pesanan yang masuk akan muncul di sini."
            : "Tidak ada pesanan dengan status ini."
        }
      />

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
