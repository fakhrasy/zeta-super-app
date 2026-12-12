/**
 * Produk, makanan & kategori terlaris — Top 10 berdasarkan jumlah
 * terjual dan nilai rupiah, dihitung dari item pesanan yang benar-benar
 * terjual (bukan angka katalog). Kategori diambil dari data katalog.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { ChartCard } from "../../../components/dashboard/ChartCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, itemPesanan, pesananGmv } from "./helpers";

interface Agregat {
  id: string;
  nama: string;
  toko: string;
  kategori: string;
  qty: number;
  nilai: number;
}

export const TerlarisAdmin: React.FC = () => {
  const { data } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);
  const makanan = useMemo(() => daftar(data, "zeta-food-v2"), [data]);

  const katalog = useMemo(() => {
    const m = new Map<string, { nama: string; toko: string; kategori: string; jenis: string }>();
    for (const p of produk) {
      m.set(String(p.id), { nama: String(p.name), toko: String(p.sellerName ?? ""), kategori: String(p.category ?? "—"), jenis: "produk" });
    }
    for (const p of makanan) {
      m.set(String(p.id), { nama: String(p.name), toko: String(p.restaurantName ?? ""), kategori: String(p.category ?? "—"), jenis: "makanan" });
    }
    return m;
  }, [produk, makanan]);

  const agregat = useMemo(() => {
    const m = new Map<string, Agregat>();
    for (const o of pesananGmv(semuaOrder)) {
      for (const it of itemPesanan(o)) {
        const k = katalog.get(it.productId);
        const cur = m.get(it.productId) ?? {
          id: it.productId,
          nama: k?.nama ?? it.name,
          toko: k?.toko ?? "—",
          kategori: k?.kategori ?? "—",
          qty: 0,
          nilai: 0,
        };
        cur.qty += it.quantity;
        cur.nilai += it.price * it.quantity;
        m.set(it.productId, cur);
      }
    }
    return [...m.values()].sort((a, b) => b.qty - a.qty);
  }, [semuaOrder, katalog]);

  const perKategori = useMemo(() => {
    const m = new Map<string, { qty: number; nilai: number }>();
    for (const a of agregat) {
      const cur = m.get(a.kategori) ?? { qty: 0, nilai: 0 };
      cur.qty += a.qty;
      cur.nilai += a.nilai;
      m.set(a.kategori, cur);
    }
    return [...m.entries()]
      .map(([nama, v]) => ({ nama, ...v }))
      .sort((a, b) => b.qty - a.qty);
  }, [agregat]);

  const top10 = agregat.slice(0, 10);

  return (
    <div className="space-y-5">
      <ChartCard
        title="Top 10 terlaris (jumlah terjual)"
        subtitle="Dari item pesanan lunas"
        data={top10.map((a) => ({ label: a.nama.length > 18 ? `${a.nama.slice(0, 18)}…` : a.nama, value: a.qty }))}
        type="bar"
        formatValue={(v) => `${formatAngka(v)} terjual`}
        emptyTitle="Belum ada penjualan tercatat"
        emptyMessage="Item yang terjual dari pesanan lunas akan muncul di sini."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Top 10 produk & makanan terlaris</h2>
        <DataTable
          columns={[
            { key: "nama", label: "Nama", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "toko", label: "Merchant", render: (r) => r.toko },
            { key: "kategori", label: "Kategori", render: (r) => r.kategori },
            { key: "qty", label: "Terjual", align: "right", render: (r) => formatAngka(r.qty) },
            { key: "nilai", label: "Nilai", align: "right", render: (r) => formatRupiah(r.nilai) },
          ]}
          rows={top10}
          searchFields={["nama", "toko", "kategori"]}
          searchPlaceholder="Cari nama, merchant, atau kategori…"
          emptyTitle="Belum ada penjualan tercatat"
        />
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">Kategori terlaris</h2>
        <DataTable
          columns={[
            { key: "nama", label: "Kategori", render: (r) => <span className="font-semibold">{r.nama}</span> },
            { key: "qty", label: "Terjual", align: "right", render: (r) => formatAngka(r.qty) },
            { key: "nilai", label: "Nilai", align: "right", render: (r) => formatRupiah(r.nilai) },
          ]}
          rows={perKategori.map((k, i) => ({ id: `kat-${i}`, ...k }))}
          searchFields={["nama"]}
          searchPlaceholder="Cari kategori…"
          emptyTitle="Belum ada penjualan tercatat"
        />
      </section>
    </div>
  );
};
