/**
 * Pencarian global — satu kolom cari untuk semuanya: nama/email,
 * kode order, atau nama produk. Hasil menampilkan pengguna, merchant,
 * produk, dan pesanan yang cocok. Pencarian dicatat ke log pencarian
 * bila pengguna menekan tombol catat (opsional, lewat /api/search-log).
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { SearchInput } from "../../../components/dashboard/SearchInput";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { formatRupiah, formatTanggalJam } from "../../format";
import { daftar, labelLayanan, namaAkun, namaTokoOrder } from "./helpers";
import type { Baris } from "./helpers";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import { UserDetailDrawer } from "./UserDetailDrawer";

export const PencarianGlobalAdmin: React.FC = () => {
  const { data, accounts } = useDashboard();
  // Query awal dari pencarian header (`?q=` dari DashboardApp);
  // layar di-remount tiap query berubah, jadi initializer cukup.
  const [q, setQ] = useState(
    () => new URLSearchParams(window.location.search).get("q") ?? "",
  );
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);

  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);
  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);
  const makanan = useMemo(() => daftar(data, "zeta-food-v2"), [data]);

  const kata = q.trim().toLowerCase();
  const adaKata = kata.length >= 2;

  const hasilPengguna = useMemo(() => {
    if (!adaKata) return [];
    return accounts.filter((a) =>
      [a.name, a.email, a.phone, a.storeName].some((v) =>
        String(v ?? "").toLowerCase().includes(kata),
      ),
    ).slice(0, 8);
  }, [accounts, kata, adaKata]);

  const hasilPesanan = useMemo(() => {
    if (!adaKata) return [];
    return semuaOrder
      .filter((o) =>
        [o.code, o.id, o.customerName].some((v) =>
          String(v ?? "").toLowerCase().includes(kata),
        ),
      )
      .slice(0, 8);
  }, [semuaOrder, kata, adaKata]);

  const hasilProduk = useMemo(() => {
    if (!adaKata) return [];
    const semua = [
      ...produk.map((p) => ({ ...p, _jenis: "Produk", _toko: p.sellerName }) as Baris),
      ...makanan.map((p) => ({ ...p, _jenis: "Makanan", _toko: p.restaurantName }) as Baris),
    ];
    return semua
      .filter((p) =>
        [p.name, p.category, p._toko].some((v) =>
          String(v ?? "").toLowerCase().includes(kata),
        ),
      )
      .slice(0, 8);
  }, [produk, makanan, kata, adaKata]);

  const total = hasilPengguna.length + hasilPesanan.length + hasilProduk.length;

  return (
    <div className="space-y-5">
      <SearchInput
        value={q}
        onChange={setQ}
        placeholder="Cari nama, email, kode order, atau nama produk…"
        label="Pencarian global"
        autoFocus
      />
      {!adaKata ? (
        <EmptyState
          title="Ketik minimal 2 karakter"
          message="Hasil akan menampilkan pengguna, merchant, produk, dan pesanan yang cocok."
        />
      ) : total === 0 ? (
        <EmptyState
          title={`Tidak ada hasil untuk “${q.trim()}”`}
          message="Coba kata kunci lain — nama pengguna, kode order, atau nama produk."
        />
      ) : (
        <div className="space-y-6">
          {hasilPengguna.length > 0 ? (
            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1A1A1A]">Pengguna ({hasilPengguna.length})</h2>
              <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
                {hasilPengguna.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => setDetailUserId(a.id)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-[var(--dash-page)]">
                      <span>
                        <span className="font-semibold">{a.name}</span>
                        <span className="block text-xs text-[var(--dash-label)]">{a.email ?? ""}{a.storeName ? ` · ${a.storeName}` : ""}</span>
                      </span>
                      <StatusBadge status={String(a.accountStatus ?? "aktif")} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {hasilPesanan.length > 0 ? (
            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1A1A1A]">Pesanan ({hasilPesanan.length})</h2>
              <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
                {hasilPesanan.map((o) => (
                  <li key={String(o.id)}>
                    <button type="button" onClick={() => setDetailOrderId(String(o.id))} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-[var(--dash-page)]">
                      <span>
                        <span className="font-semibold">{String(o.code ?? o.id)}</span>
                        <span className="block text-xs text-[var(--dash-label)]">
                          {labelLayanan(o.type)} · {namaAkun(accounts, o.customerId)} · {namaTokoOrder(accounts, o)}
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

          {hasilProduk.length > 0 ? (
            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1A1A1A]">Produk & makanan ({hasilProduk.length})</h2>
              <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
                {hasilProduk.map((p) => (
                  <li key={String(p.id)} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
                    <span>
                      <span className="font-semibold">{String(p.name)}</span>
                      <span className="block text-xs text-[var(--dash-label)]">{String(p._jenis)} · {String(p._toko ?? "")}</span>
                    </span>
                    <span className="font-semibold">{formatRupiah(Number(p.price) || 0)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}

      <OrderDetailDrawer orderId={detailOrderId} onClose={() => setDetailOrderId(null)} />
      <UserDetailDrawer userId={detailUserId} onClose={() => setDetailUserId(null)} />
    </div>
  );
};
