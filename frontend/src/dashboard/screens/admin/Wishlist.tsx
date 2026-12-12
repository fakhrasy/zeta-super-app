/**
 * Wishlist & sinyal permintaan — produk paling banyak di-wishlist,
 * dan apakah produk itu akhirnya dibeli (ada di pesanan) atau belum —
 * sinyal untuk stok atau promo.
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, itemPesanan, peta } from "./helpers";

export const WishlistAdmin: React.FC = () => {
  const { data, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);

  const katalog = useMemo(() => {
    const m = new Map<string, { nama: string; toko: string; harga: number }>();
    for (const p of produk) {
      m.set(String(p.id), { nama: String(p.name), toko: String(p.sellerName ?? ""), harga: Number(p.price) || 0 });
    }
    return m;
  }, [produk]);

  const dibeli = useMemo(() => {
    const s = new Set<string>();
    for (const o of semuaOrder) {
      for (const it of itemPesanan(o)) s.add(it.productId);
    }
    return s;
  }, [semuaOrder]);

  const agregat = useMemo(() => {
    const m = new Map<string, number>();
    const wish = peta(data, "zeta-wishlist-v1");
    for (const [, ids] of Object.entries(wish)) {
      const arr = Array.isArray(ids) ? ids : [];
      for (const pid of arr as string[]) {
        m.set(String(pid), (m.get(String(pid)) ?? 0) + 1);
      }
    }
    return [...m.entries()]
      .map(([pid, jumlah]) => {
        const k = katalog.get(pid);
        return {
          id: pid,
          nama: k?.nama ?? pid,
          toko: k?.toko ?? "—",
          harga: k?.harga ?? 0,
          jumlah,
          sudahDibeli: dibeli.has(pid),
        };
      })
      .sort((a, b) => b.jumlah - a.jumlah);
  }, [data, katalog, dibeli]);

  const belumDibeli = useMemo(() => agregat.filter((a) => !a.sudahDibeli).length, [agregat]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Produk di-wishlist"
          value={formatAngka(agregat.length)}
          subtext="produk berbeda yang disimpan pengguna"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Total entri wishlist"
          value={formatAngka(agregat.reduce((s, a) => s + a.jumlah, 0))}
          subtext="jumlah pengguna yang menyimpan"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Di-wishlist tapi belum dibeli"
          value={formatAngka(belumDibeli)}
          subtext="sinyal permintaan untuk stok/promo"
          tone={belumDibeli > 0 ? "bad" : undefined}
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "nama", label: "Produk", render: (r) => <span className="font-semibold">{r.nama}</span> },
          { key: "toko", label: "Merchant", render: (r) => r.toko },
          { key: "harga", label: "Harga", align: "right", render: (r) => (r.harga ? formatRupiah(r.harga) : "—") },
          { key: "jumlah", label: "Di-wishlist", align: "right", render: (r) => formatAngka(r.jumlah) },
          {
            key: "sudahDibeli",
            label: "Status",
            render: (r) => (
              <span className={`font-semibold ${r.sudahDibeli ? "text-[#15803D]" : "text-[#DC2626]"}`}>
                {r.sudahDibeli ? "Sudah pernah dibeli" : "Belum dibeli"}
              </span>
            ),
          },
        ]}
        rows={agregat}
        searchFields={["nama", "toko"]}
        searchPlaceholder="Cari produk atau merchant…"
        emptyTitle="Belum ada wishlist"
        emptyMessage="Produk yang disimpan pengguna ke wishlist akan muncul di sini."
      />
    </div>
  );
};
