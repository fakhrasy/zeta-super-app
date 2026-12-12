/**
 * Moderasi review & rating — semua ulasan dalam satu daftar, filter
 * bintang rendah dan ulasan tanpa balasan, lengkap dengan konteks
 * pesanannya. Balasan merchant ditulis dari detail pesanan. FIX2 BUG-4:
 * admin bisa menyembunyikan / menampilkan lagi ulasan (flag hidden di
 * review order, hanya admin — server menolak non-admin). Menyembunyikan
 * TIDAK menghapus data; ulasan tersembunyi tidak tampil di katalog /
 * ulasan pembeli (utils/reviews.ts) tapi tetap ada di sini.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { Tabs } from "../../../components/dashboard/Tabs";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder, patchAdmin } from "./helpers";
import { useToast } from "../../../components/dashboard/Toast";
import type { Baris } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { ZetaRecord } from "../../types";

export const UlasanAdmin: React.FC = () => {
  const { data, accounts, lastUpdated, setSnapshot, refresh } = useDashboard();
  const toast = useToast();
  const [tab, setTab] = useState("semua");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sibukId, setSibukId] = useState<string | null>(null);

  /** FIX2 BUG-4: sembunyikan / tampilkan lagi ulasan (moderasi, bukan hapus). */
  const toggleSembunyi = async (orderId: string) => {
    const o = semuaOrder.find((x) => String(x.id) === orderId);
    const r = o?.review as ZetaRecord | undefined;
    if (!o || !r) return;
    const hidden = !(r.hidden === true);
    setSibukId(orderId);
    await patchAdmin(
      [
        {
          key: "zeta-orders-v2",
          id: orderId,
          before: o,
          after: { ...o, review: { ...r, hidden } },
        },
      ],
      { setSnapshot, refresh },
      toast,
      hidden
        ? "Ulasan disembunyikan dari katalog pembeli (data tidak dihapus)."
        : "Ulasan ditampilkan lagi di katalog pembeli.",
    );
    setSibukId(null);
  };

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const ulasan = useMemo(() => {
    const out: Array<{ o: ZetaRecord; r: ZetaRecord }> = [];
    for (const o of semuaOrder) {
      const r = o.review as ZetaRecord | undefined;
      if (r && typeof r.rating === "number") out.push({ o, r });
    }
    return out.sort((a, b) =>
      String(b.o.createdAt ?? "").localeCompare(String(a.o.createdAt ?? "")),
    );
  }, [semuaOrder]);

  const rataRata = useMemo(
    () =>
      ulasan.length
        ? (ulasan.reduce((s, x) => s + Number(x.r.rating), 0) / ulasan.length).toFixed(1)
        : null,
    [ulasan],
  );
  const rendah = useMemo(() => ulasan.filter((x) => Number(x.r.rating) <= 2).length, [ulasan]);
  const tanpaBalasan = useMemo(
    () => ulasan.filter((x) => !x.r.reply).length,
    [ulasan],
  );

  const tersembunyi = useMemo(
    () => ulasan.filter((x) => x.r.hidden === true).length,
    [ulasan],
  );

  const tampil = useMemo(() => {
    const list =
      tab === "rendah"
        ? ulasan.filter((x) => Number(x.r.rating) <= 2)
        : tab === "tanpa-balasan"
          ? ulasan.filter((x) => !x.r.reply)
          : tab === "tersembunyi"
            ? ulasan.filter((x) => x.r.hidden === true)
            : ulasan;
    return list.map((x) => ({ ...x.o, id: String(x.o.id), _rating: x.r.rating, _comment: x.r.comment, _reply: x.r.reply, _hidden: x.r.hidden === true }) as Baris);
  }, [tab, ulasan]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total ulasan" value={formatAngka(ulasan.length)} subtext={rataRata ? `rata-rata ${rataRata} / 5` : "belum ada ulasan"} updatedAt={lastUpdated} />
        <KpiCard label="Bintang rendah (1–2)" value={formatAngka(rendah)} subtext="perlu dibina / dicek" tone={rendah > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Belum dibalas" value={formatAngka(tanpaBalasan)} subtext="ulasan tanpa balasan merchant" updatedAt={lastUpdated} />
      </div>

      <Tabs
        tabs={[
          { value: "semua", label: "Semua", count: ulasan.length },
          { value: "rendah", label: "Bintang rendah", count: rendah },
          { value: "tanpa-balasan", label: "Belum dibalas", count: tanpaBalasan },
          { value: "tersembunyi", label: "Disembunyikan", count: tersembunyi },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DataTable
        columns={[
          { key: "code", label: "Pesanan", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
          { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
          { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r) },
          {
            key: "_rating",
            label: "Rating",
            render: (r) => (
              <span className={`font-semibold ${Number(r._rating) <= 2 ? "text-[#DC2626]" : ""}`}>
                {"★".repeat(Number(r._rating) || 0)} ({Number(r._rating) || 0})
              </span>
            ),
          },
          { key: "_comment", label: "Komentar", render: (r) => String(r._comment ?? "") },
          { key: "_reply", label: "Balasan", render: (r) => (r._reply ? "Sudah dibalas" : "Belum dibalas") },
          {
            key: "_hidden",
            label: "Status",
            render: (r) =>
              r._hidden ? (
                <span className="font-semibold text-[#DC2626]">Disembunyikan</span>
              ) : (
                <span className="text-[var(--dash-label)]">Tampil</span>
              ),
          },
          {
            key: "aksi",
            label: "Moderasi",
            render: (r) => (
              <button
                type="button"
                disabled={sibukId === String(r.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  void toggleSembunyi(String(r.id));
                }}
                className="min-h-9 rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-semibold text-[var(--dash-accent)] hover:bg-[var(--dash-page)] disabled:opacity-50"
              >
                {sibukId === String(r.id)
                  ? "Menyimpan…"
                  : r._hidden
                    ? "Tampilkan"
                    : "Sembunyikan"}
              </button>
            ),
          },
          { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
        ]}
        rows={tampil}
        searchFields={["code", "customerName", "_comment"]}
        searchPlaceholder="Cari kode, pembeli, atau isi ulasan…"
        onSelect={(r) => setDetailId(String(r.id))}
        emptyTitle="Belum ada ulasan"
        emptyMessage="Ulasan pembeli pada pesanan selesai akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Klik baris untuk membuka detail pesanan dan menulis balasan ulasan.
        Ulasan tidak bisa dihapus dari dashboard — moderasi hanya
        menyembunyikan (tombol di kolom Moderasi); ulasan tersembunyi tetap
        tersimpan dan bisa ditampilkan lagi.
      </p>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
};
