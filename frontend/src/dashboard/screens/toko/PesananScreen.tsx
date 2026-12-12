/**
 * Pesanan toko — Fase 1 (+ terima/tolak Fase 4 di drawer detail).
 * Tab per status ala Shopee Seller Centre. Detail sekali klik memakai
 * DetailDrawer; aksi massal untuk konfirmasi & tandai siap sekaligus;
 * feed live: badge pesanan baru dari polling 30 detik.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { DataTable } from "../../../components/dashboard/DataTable";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { ExportXlsxPdfButtons } from "../../../components/dashboard/ExportXlsxPdfButtons";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { Tabs } from "../../../components/dashboard/Tabs";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import { labelStatusToko } from "../../../utils/orderLabels";
import {
  aksiMerchantBerikutnya,
  patchSatu,
  useToko,
} from "./helpers";
import { OrderDetailDrawer } from "./OrderDetail";
import type { ZetaRecord } from "../../types";
import type { DateRange } from "../../../components/dashboard/DateRangePicker";

type TabKey =
  | "semua"
  | "belum-bayar"
  | "perlu-disiapkan"
  | "perlu-dikirim"
  | "dikirim"
  | "selesai"
  | "dibatalkan"
  | "retur";

const TAB_FILTER: Record<TabKey, (o: ZetaRecord, returOrderIds: Set<string>) => boolean> = {
  semua: () => true,
  "belum-bayar": (o) => o.status === "pending" && o.paymentState === "pending",
  "perlu-disiapkan": (o) =>
    (o.paymentState === "paid" || o.paymentState === "cod") &&
    (o.status === "pending" || o.status === "kitchen_preparing" || o.status === "seller_confirmed"),
  "perlu-dikirim": (o) => o.status === "food_ready" || o.status === "packed",
  dikirim: (o) =>
    o.status === "driver_assigned" || o.status === "driver_arrived" || o.status === "in_transit",
  selesai: (o) => o.status === "completed",
  dibatalkan: (o) => o.status === "cancelled",
  retur: (o, returOrderIds) => returOrderIds.has(String(o.id)),
};

// FIX 9: labelStatusToko kini di utils/orderLabels (satu sumber kebenaran,
// dipakai juga LiveOrderFeed, DapurScreen, BermasalahScreen, OrderDetail).
export { labelStatusToko } from "../../../utils/orderLabels";

const LABEL_BAYAR_TOKO: Record<string, string> = {
  paid: "Lunas",
  cod: "COD",
  pending: "Menunggu bayar",
  held: "Ditahan",
  refunded: "Dikembalikan",
};

export const PesananScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>("semua");
  // Query awal dari pencarian header (`?q=` dari DashboardApp).
  const qAwal = useMemo(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
    [],
  );
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  // v2.6.20: buka drawer detail langsung dari notifikasi (`?order=<id>`).
  // Sekali saja per mount — polling tidak boleh membuka ulang drawer
  // yang sudah ditutup pengguna.
  const orderParamDibuka = useRef(false);
  useEffect(() => {
    if (orderParamDibuka.current) return;
    const id = new URLSearchParams(window.location.search).get("order");
    if (!id) return;
    const o = toko.orders.find((x) => String(x.id) === id);
    if (o) {
      orderParamDibuka.current = true;
      setDetail(o);
    }
  }, [toko.orders]);
  const [rentang, setRentang] = useState<DateRange>({ from: "", to: "" });
  const [dipilih, setDipilih] = useState<Set<string>>(new Set());
  const [massalSibuk, setMassalSibuk] = useState(false);

  const returOrderIds = useMemo(
    () => new Set(toko.returns.map((r) => String(r.orderId ?? ""))),
    [toko.returns],
  );

  const tabs = useMemo(() => {
    const defs: Array<{ value: TabKey; label: string }> = [
      { value: "semua", label: "Semua" },
      { value: "belum-bayar", label: "Belum bayar" },
      { value: "perlu-disiapkan", label: "Perlu disiapkan" },
      { value: "perlu-dikirim", label: "Perlu dikirim" },
      { value: "dikirim", label: "Dikirim" },
      { value: "selesai", label: "Selesai" },
      { value: "dibatalkan", label: "Dibatalkan" },
      { value: "retur", label: "Retur" },
    ];
    return defs.map((d) => ({
      value: d.value,
      label: d.label,
      count: toko.orders.filter((o) => TAB_FILTER[d.value](o, returOrderIds)).length,
    }));
  }, [toko.orders, returOrderIds]);

  const baris = useMemo(
    () => toko.orders.filter((o) => TAB_FILTER[tab](o, returOrderIds)),
    [toko.orders, tab, returOrderIds],
  );

  // Baris yang sedang tampil (tab + pencarian + filter tanggal di dalam
  // tabel) — inilah yang diekspor; DataTable melaporkannya lewat
  // onFilteredRowsChange. Scoping toko tetap berlaku: `toko.orders`
  // memang hanya berisi pesanan toko ini (bootstrap terfilter server).
  const [tampilEkspor, setTampilEkspor] = useState(baris);
  const onTampilBerubah = useCallback(
    (rows: typeof baris) => setTampilEkspor(rows),
    [],
  );
  const kolomEkspor = useMemo(
    () => [
      { key: "code", label: "Kode", format: (_v: unknown, r: (typeof baris)[number]) => String(r.code ?? r.id) },
      { key: "customerName", label: "Pembeli", format: (_v: unknown, r: (typeof baris)[number]) => String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—") },
      { key: "createdAt", label: "Waktu", format: (v: unknown) => formatTanggalJam(v) },
      { key: "type", label: "Layanan", format: (_v: unknown, r: (typeof baris)[number]) => String(r.type === "food" ? "Makanan" : r.type === "market" ? "Belanja" : r.type ?? "—") },
      { key: "fare", label: "Total", format: (_v: unknown, r: (typeof baris)[number]) => formatRupiah(Number(r.fare ?? r.subtotal ?? 0)) },
      { key: "paymentState", label: "Bayar", format: (_v: unknown, r: (typeof baris)[number]) => LABEL_BAYAR_TOKO[String(r.paymentState ?? "pending")] ?? String(r.paymentState ?? "") },
      { key: "status", label: "Status", format: (_v: unknown, r: (typeof baris)[number]) => labelStatusToko(String(r.status ?? "pending"), String(r.paymentState ?? "pending")) },
      { key: "driverName", label: "Driver", format: (_v: unknown, r: (typeof baris)[number]) => String(r.driverName ?? "—") },
    ],
    [toko],
  );

  const bisaMassal = useMemo(
    () =>
      toko.orders.filter((o) => {
        const aksi = aksiMerchantBerikutnya(o);
        return aksi && (o.paymentState === "paid" || o.paymentState === "cod");
      }),
    [toko.orders],
  );

  const togglePilih = (id: string) => {
    setDipilih((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const jalankanMassal = async () => {
    const target = bisaMassal.filter((o) => dipilih.has(String(o.id)));
    if (target.length === 0) {
      toast.info("Pilih dulu pesanan yang mau diproses.");
      return;
    }
    setMassalSibuk(true);
    let berhasil = 0;
    for (const o of target) {
      const aksi = aksiMerchantBerikutnya(o);
      if (!aksi) continue;
      const ok = await patchSatu(toko, "zeta-orders-v2", o, { ...o, status: aksi.status });
      if (ok) berhasil += 1;
    }
    setMassalSibuk(false);
    setDipilih(new Set());
    if (berhasil > 0) toast.success(`${berhasil} pesanan dimajukan.`);
    else toast.error("Tidak ada pesanan yang berhasil dimajukan.");
  };

  return (
    <div className="space-y-5">
      {toko.newOrderIds.length > 0 ? (
        <AlertBanner
          tone="info"
          title={`${toko.newOrderIds.length} pesanan baru masuk`}
          message="Daftar di bawah sudah diperbarui otomatis (polling 30 detik)."
          onClose={toko.clearNew}
        />
      ) : null}

      <Tabs tabs={tabs} value={tab} onChange={(v) => setTab(v as TabKey)} />

      {bisaMassal.length > 0 ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <h3 className="text-sm font-semibold text-[#1A1A1A]">Aksi massal</h3>
          <p className="mt-0.5 text-sm text-[var(--dash-label)]">
            Konfirmasi atau tandai siap untuk banyak pesanan sekaligus. Hanya pesanan yang sudah
            dibayar yang bisa dimajukan.
          </p>
          <ul className="mt-3 space-y-1.5">
            {bisaMassal.slice(0, 10).map((o) => (
              <li key={String(o.id)} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  id={`massal-${o.id}`}
                  checked={dipilih.has(String(o.id))}
                  onChange={() => togglePilih(String(o.id))}
                  className="h-4 w-4 accent-[var(--dash-accent)]"
                />
                <label htmlFor={`massal-${o.id}`} className="min-w-0 flex-1 cursor-pointer truncate">
                  {String(o.code ?? o.id)} · {o.customerName ?? toko.namaAkun(o.customerId) ?? "Pembeli"} ·{" "}
                  {formatRupiah(Number(o.fare ?? o.subtotal ?? 0))}
                </label>
                <StatusBadge status={String(o.status ?? "pending")} label={labelStatusToko(String(o.status ?? "pending"), String(o.paymentState ?? "pending"))} />
              </li>
            ))}
          </ul>
          {bisaMassal.length > 10 ? (
            <p className="mt-2 text-xs text-[var(--dash-label)]">
              Menampilkan 10 dari {bisaMassal.length} pesanan yang bisa diproses massal.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={massalSibuk || dipilih.size === 0}
              onClick={() => void jalankanMassal()}
              className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
            >
              {massalSibuk ? "Memproses…" : `Majukan ${dipilih.size} pesanan terpilih`}
            </button>
            {dipilih.size > 0 ? (
              <button
                type="button"
                onClick={() => setDipilih(new Set())}
                className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold text-[#1A1A1A]"
              >
                Batalkan pilihan
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--dash-label)]">
          {tampilEkspor.length} pesanan tampil — file berisi baris ini saja.
        </p>
        <ExportXlsxPdfButtons
          data={tampilEkspor}
          columns={kolomEkspor}
          fileBase="Pesanan-Toko"
          judulPdf={`Pesanan — ${toko.storeName ?? "Toko"}`}
        />
      </div>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          {
            key: "customerName",
            label: "Pembeli",
            render: (r) => (
              <span>
                {String(r.customerName ?? toko.namaAkun(r.customerId) ?? "—")}
                <span className="block text-xs text-[var(--dash-label)]">{formatTanggalJam(r.createdAt)}</span>
              </span>
            ),
          },
          {
            key: "type",
            label: "Layanan",
            render: (r) => String(r.type === "food" ? "Makanan" : r.type === "market" ? "Belanja" : r.type ?? "—"),
          },
          {
            key: "fare",
            label: "Total",
            align: "right",
            render: (r) => formatRupiah(Number(r.fare ?? r.subtotal ?? 0)),
          },
          {
            key: "paymentState",
            label: "Bayar",
            render: (r) => <StatusBadge status={String(r.paymentState ?? "pending")} />,
          },
          {
            key: "status",
            label: "Status",
            render: (r) => <StatusBadge status={String(r.status ?? "pending")} label={labelStatusToko(String(r.status ?? "pending"), String(r.paymentState ?? "pending"))} />,
          },
          {
            key: "driverName",
            label: "Driver",
            render: (r) => String(r.driverName ?? "—"),
          },
        ]}
        rows={baris as Array<ZetaRecord & { id: string }>}
        searchFields={["code", "customerName"]}
        searchPlaceholder="Cari kode atau nama pembeli…"
        initialSearch={qAwal}
        dateFilter={{ value: rentang, onChange: setRentang }}
        onFilteredRowsChange={onTampilBerubah}
        onSelect={(r) => setDetail(r)}
        emptyTitle="Belum ada pesanan di tab ini"
        emptyMessage="Pesanan dengan status ini akan muncul di sini."
      />

      {baris.length === 0 && tab === "semua" ? (
        <EmptyState
          title="Belum ada pesanan"
          message="Pesanan toko Anda akan muncul di sini setelah pembeli checkout."
        />
      ) : null}

      <OrderDetailDrawer orderId={detail?.id ?? null} onClose={() => setDetail(null)} />
    </div>
  );
};
