/**
 * Keranjang terbengkalai & konversi — keranjang belanja dan makanan
 * per pengguna (nilai & jumlah item), dan rasio keranjang yang menjadi
 * order. Catatan jujur: keranjang tidak punya stempel waktu, jadi
 * “terbengkalai” diartikan sebagai keranjang berisi item yang
 * pemiliknya belum pernah checkout (tidak ada pesanan tercatat).
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, namaAkun, peta } from "./helpers";
import type { ZetaRecord } from "../../types";

interface Keranjang {
  userId: string;
  jenis: string;
  jumlahItem: number;
  nilai: number;
  pernahOrder: boolean;
}

function nilaiKeranjangMarket(items: unknown): { n: number; nilai: number } {
  const arr = Array.isArray(items) ? items : [];
  let nilai = 0;
  for (const it of arr as ZetaRecord[]) {
    const p = (it.product ?? it.item ?? {}) as ZetaRecord;
    nilai += (Number(p.price) || 0) * (Number(it.quantity) || 0);
  }
  return { n: arr.length, nilai };
}

export const KeranjangAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const keranjang: Keranjang[] = useMemo(() => {
    const pernahOrder = new Set(semuaOrder.map((o) => String(o.customerId)));
    const out: Keranjang[] = [];
    const market = peta(data, "zeta-carts-v2");
    for (const [uid, items] of Object.entries(market)) {
      const { n, nilai } = nilaiKeranjangMarket(items);
      if (n === 0) continue;
      out.push({ userId: uid, jenis: "Belanja", jumlahItem: n, nilai, pernahOrder: pernahOrder.has(uid) });
    }
    const food = peta(data, "zeta-food-carts-v1");
    for (const [uid, items] of Object.entries(food)) {
      const { n, nilai } = nilaiKeranjangMarket(items);
      if (n === 0) continue;
      out.push({ userId: uid, jenis: "Makanan", jumlahItem: n, nilai, pernahOrder: pernahOrder.has(uid) });
    }
    return out;
  }, [data, semuaOrder]);

  const totalNilai = useMemo(() => keranjang.reduce((s, k) => s + k.nilai, 0), [keranjang]);
  const terbengkalai = useMemo(() => keranjang.filter((k) => !k.pernahOrder), [keranjang]);
  const pemilikUnik = useMemo(() => new Set(keranjang.map((k) => k.userId)).size, [keranjang]);
  const konversi = useMemo(() => {
    const unik = new Set(keranjang.map((k) => k.userId));
    if (unik.size === 0) return null;
    const pernah = [...unik].filter((u) =>
      semuaOrder.some((o) => String(o.customerId) === u),
    ).length;
    return Math.round((pernah / unik.size) * 100);
  }, [keranjang, semuaOrder]);

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Definisi yang dipakai"
        message="Keranjang tidak menyimpan waktu dibuat, jadi “terbengkalai” diartikan sebagai keranjang berisi item yang pemiliknya belum pernah membuat pesanan sama sekali."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Keranjang aktif"
          value={formatAngka(keranjang.length)}
          subtext={`${formatAngka(pemilikUnik)} pengguna`}
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Nilai keranjang aktif"
          value={formatRupiah(totalNilai)}
          subtext="total harga item di keranjang"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Rata-rata nilai keranjang"
          value={keranjang.length ? formatRupiah(Math.round(totalNilai / keranjang.length)) : "—"}
          subtext="per keranjang aktif"
          updatedAt={lastUpdated}
        />
        <KpiCard
          label="Konversi keranjang → order"
          value={konversi === null ? "—" : `${formatAngka(konversi)}%`}
          subtext="pemilik keranjang yang pernah memesan"
          updatedAt={lastUpdated}
        />
      </div>

      <DataTable
        columns={[
          { key: "userId", label: "Pengguna", render: (r) => <span className="font-semibold">{namaAkun(accounts, r.userId)}</span> },
          { key: "jenis", label: "Jenis", render: (r) => r.jenis },
          { key: "jumlahItem", label: "Item", align: "right", render: (r) => formatAngka(r.jumlahItem) },
          { key: "nilai", label: "Nilai keranjang", align: "right", render: (r) => formatRupiah(r.nilai) },
          {
            key: "pernahOrder",
            label: "Status",
            render: (r) => (
              <span className={`font-semibold ${r.pernahOrder ? "text-[#15803D]" : "text-[#DC2626]"}`}>
                {r.pernahOrder ? "Pernah checkout" : "Terbengkalai"}
              </span>
            ),
          },
        ]}
        rows={keranjang.map((k, i) => ({ id: `${k.userId}-${k.jenis}-${i}`, ...k }))}
        searchFields={["userId"]}
        searchPlaceholder="Cari id pengguna…"
        emptyTitle="Belum ada keranjang aktif"
        emptyMessage="Keranjang berisi item akan muncul di sini beserta nilainya."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Nilai keranjang terbengkalai: {formatRupiah(terbengkalai.reduce((s, k) => s + k.nilai, 0))} dari{" "}
        {formatAngka(terbengkalai.length)} keranjang.
      </p>
    </div>
  );
};
