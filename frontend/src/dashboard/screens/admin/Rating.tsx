/**
 * Ringkasan rating & kepuasan — rata-rata rating platform, distribusi
 * bintang 1–5, ulasan terbaru, dan merchant dengan rating terendah
 * yang perlu dibina.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { DataTable } from "../../../components/dashboard/DataTable";
import { formatAngka, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaToko, namaTokoOrder } from "./helpers";

export const RatingAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const ulasan = useMemo(() => {
    const out: Array<{ o: (typeof semuaOrder)[number]; rating: number; comment: string }> = [];
    for (const o of semuaOrder) {
      const r = o.review as { rating?: number; comment?: string } | undefined;
      if (r && typeof r.rating === "number") {
        out.push({ o, rating: r.rating, comment: String(r.comment ?? "") });
      }
    }
    return out.sort((a, b) => String(b.o.createdAt ?? "").localeCompare(String(a.o.createdAt ?? "")));
  }, [semuaOrder]);

  const rataRata = useMemo(
    () =>
      ulasan.length
        ? (ulasan.reduce((s, x) => s + x.rating, 0) / ulasan.length).toFixed(1)
        : null,
    [ulasan],
  );

  const distribusi = useMemo(() => {
    const hitung = [0, 0, 0, 0, 0];
    for (const u of ulasan) {
      if (u.rating >= 1 && u.rating <= 5) hitung[u.rating - 1] += 1;
    }
    return hitung.map((value, i) => ({ label: `${i + 1} bintang`, value }));
  }, [ulasan]);

  const merchantTerendah = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const { o, rating } of ulasan) {
      for (const sid of (o.storeIds as string[] | undefined) ?? []) {
        if (!m.has(sid)) m.set(sid, []);
        m.get(sid)!.push(rating);
      }
    }
    return [...m.entries()]
      .map(([sid, list]) => ({
        id: sid,
        nama: namaToko(accounts, sid),
        rating: Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(1)),
        jumlah: list.length,
      }))
      .filter((v) => v.jumlah >= 2)
      .sort((a, b) => a.rating - b.rating);
  }, [ulasan, accounts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Rata-rata rating" value={rataRata ? `${rataRata} / 5` : "—"} subtext={`${formatAngka(ulasan.length)} ulasan`} updatedAt={lastUpdated} />
        <KpiCard label="Ulasan bintang 5" value={formatAngka(ulasan.filter((u) => u.rating === 5).length)} subtext="dari seluruh ulasan" updatedAt={lastUpdated} />
        <KpiCard label="Ulasan bintang 1–2" value={formatAngka(ulasan.filter((u) => u.rating <= 2).length)} subtext="perlu dibina" tone={ulasan.some((u) => u.rating <= 2) ? "bad" : undefined} updatedAt={lastUpdated} />
      </div>

      <ChartCard
        title="Distribusi bintang"
        subtitle="Jumlah ulasan per rating 1–5"
        data={distribusi}
        type="bar"
        formatValue={(v) => `${formatAngka(v)} ulasan`}
        emptyTitle="Belum ada ulasan"
        emptyMessage="Ulasan pembeli akan mengisi distribusi ini."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Ulasan terbaru</h2>
        <DataTable
          columns={[
            { key: "code", label: "Pesanan", render: (r) => <span className="font-semibold">{String(r.o.code ?? r.o.id)}</span> },
            { key: "type", label: "Layanan", render: (r) => labelLayanan(r.o.type) },
            { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.o.customerId) },
            { key: "storeIds", label: "Merchant", render: (r) => namaTokoOrder(accounts, r.o) },
            { key: "rating", label: "Rating", render: (r) => <span className="font-semibold">{"★".repeat(r.rating)} ({r.rating})</span> },
            { key: "comment", label: "Komentar", render: (r) => r.comment },
            { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.o.createdAt) },
          ]}
          rows={ulasan.slice(0, 20).map((u, i) => ({ id: `${String(u.o.id)}-${i}`, ...u }))}
          searchFields={["comment"]}
          searchPlaceholder="Cari isi ulasan…"
          emptyTitle="Belum ada ulasan"
          emptyMessage="Ulasan pembeli pada pesanan selesai akan muncul di sini."
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Merchant dengan rating terendah (min. 2 ulasan)
        </h2>
        <DataTable
          columns={[
            { key: "nama", label: "Merchant", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "rating", label: "Rating rata-rata", align: "right", render: (r) => `${r.rating} / 5` },
            { key: "jumlah", label: "Ulasan", align: "right", render: (r) => formatAngka(r.jumlah) },
          ]}
          rows={merchantTerendah}
          searchFields={["nama"]}
          searchPlaceholder="Cari merchant…"
          emptyTitle="Belum ada merchant yang perlu dibina"
          emptyMessage="Merchant dengan minimal 2 ulasan dan rating rendah akan muncul di sini."
        />
      </section>
    </div>
  );
};
