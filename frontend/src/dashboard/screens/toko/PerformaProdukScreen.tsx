/**
 * Performa per produk + stok menipis & produk tidak laku — Fase 2.
 * Terjual & omzet dihitung dari item pesanan toko (data asli); rating
 * dari katalog. Stok menipis = stok ≤ 5. Tidak laku = tidak ada penjualan
 * dalam 30 hari terakhir.
 */
import React, { useMemo } from "react";
import { TrendingDown } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { LeaderboardCard } from "../../../components/dashboard/LeaderboardCard";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { formatAngka, formatRupiah, formatTanggal } from "../../format";
import { orderItems, tambahHariYmd, hariIniWib, useToko, wibYmd } from "./helpers";
import type { ZetaRecord } from "../../types";

export const PerformaProdukScreen: React.FC = () => {
  const toko = useToko();

  const performa: Array<ZetaRecord & { _qty: number; _omzet: number; _terakhir: string }> =
    useMemo(() => {
    const map = new Map<string, { qty: number; omzet: number; terakhir: string }>();
    toko.orders.forEach((o) => {
      if (o.status === "cancelled") return;
      orderItems(o).forEach((it) => {
        const cur = map.get(it.productId) ?? { qty: 0, omzet: 0, terakhir: "" };
        cur.qty += it.quantity;
        cur.omzet += it.price * it.quantity;
        const ymd = wibYmd(o.createdAt);
        if (ymd && (!cur.terakhir || ymd > cur.terakhir)) cur.terakhir = ymd;
        map.set(it.productId, cur);
      });
    });
    return toko.produk.map((p) => {
      const s = map.get(String(p.id)) ?? { qty: 0, omzet: 0, terakhir: "" };
      return { ...p, _qty: s.qty, _omzet: s.omzet, _terakhir: s.terakhir };
    });
  }, [toko.produk, toko.orders]);

  const batasTidakLaku = tambahHariYmd(hariIniWib(), -30);
  const stokMenipis = performa.filter((p) => Number(p.stock ?? 0) <= 5 && Number(p.stock ?? 0) > 0);
  const habis = performa.filter((p) => Number(p.stock ?? 0) <= 0);
  const tidakLaku = performa.filter((p) => !p._terakhir || p._terakhir < batasTidakLaku);
  const terlaris = [...performa]
    .filter((p) => p._qty > 0)
    .sort((a, b) => b._qty - a._qty)
    .slice(0, 10);

  return (
    <div className="space-y-5">
      <LeaderboardCard
        title="Produk terlaris toko"
        subtitle="Berdasarkan jumlah terjual dari pesanan toko (data asli)"
        rows={terlaris.map((p) => ({
          id: String(p.id),
          name: String(p.name),
          value: `${formatAngka(p._qty)} terjual · ${formatRupiah(p._omzet)}`,
          subtitle: `Rating ${Number(p.rating ?? 0).toFixed(1)} · stok ${formatAngka(Number(p.stock ?? 0))}`,
          initials: String(p.name ?? "?").slice(0, 2).toUpperCase(),
        }))}
        emptyTitle="Belum ada penjualan"
        emptyMessage="Produk yang terjual akan muncul di peringkat ini."
      />

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Performa per produk</h3>
        <DataTable
          columns={[
            { key: "name", label: "Produk", render: (r) => <span className="font-medium">{String(r.name)}</span> },
            { key: "price", label: "Harga", align: "right", render: (r) => formatRupiah(Number(r.price ?? 0)) },
            { key: "stock", label: "Stok", align: "right", render: (r) => formatAngka(Number(r.stock ?? 0)) },
            { key: "_qty", label: "Terjual", align: "right", render: (r) => formatAngka(Number(r._qty ?? 0)) },
            { key: "_omzet", label: "Omzet", align: "right", render: (r) => formatRupiah(Number(r._omzet ?? 0)) },
            { key: "rating", label: "Rating", align: "right", render: (r) => Number(r.rating ?? 0).toFixed(1) },
            {
              key: "_terakhir",
              label: "Terakhir terjual",
              render: (r) => (r._terakhir ? formatTanggal(r._terakhir) : "Belum pernah"),
            },
          ]}
          rows={performa as Array<ZetaRecord & { id: string; _qty: number; _omzet: number; _terakhir: string }>}
          searchFields={["name", "category"]}
          searchPlaceholder="Cari produk…"
          emptyTitle="Belum ada produk"
          emptyMessage="Tambahkan produk dulu di layar Produk & makanan."
        />
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Stok menipis (stok 1–5) & habis
        </h3>
        {stokMenipis.length === 0 && habis.length === 0 ? (
          <EmptyState title="Stok aman" message="Tidak ada produk dengan stok 5 atau kurang." />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
            {[...habis, ...stokMenipis].map((p) => (
              <li key={String(p.id)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0 truncate font-medium">{String(p.name)}</span>
                <span className={`shrink-0 font-bold ${Number(p.stock ?? 0) <= 0 ? "text-[#DC2626]" : "text-[#854D0E]"}`}>
                  {Number(p.stock ?? 0) <= 0 ? "Habis" : `Stok ${formatAngka(Number(p.stock ?? 0))}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <TrendingDown className="h-5 w-5 text-[#EAB308]" aria-hidden="true" />
          Produk tidak laku (tidak terjual 30 hari terakhir)
        </h3>
        {tidakLaku.length === 0 ? (
          <EmptyState title="Semua produk laku" message="Setiap produk terjual setidaknya sekali dalam 30 hari terakhir." />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
            {tidakLaku.map((p) => (
              <li key={String(p.id)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{String(p.name)}</span>
                  <span className="block text-xs text-[var(--dash-label)]">
                    {p._terakhir ? `Terakhir terjual ${formatTanggal(p._terakhir)}` : "Belum pernah terjual"}
                  </span>
                </span>
                <span className="shrink-0 text-[var(--dash-label)]">Stok {formatAngka(Number(p.stock ?? 0))}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-[var(--dash-label)]">
          Sinyal untuk didiskon: atur harga promo dari layar Diskon & harga coret.
        </p>
      </section>
    </div>
  );
};
