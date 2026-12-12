/**
 * Ekspor data pengguna & katalog — unduh CSV daftar pengguna,
 * merchant, produk, dan makanan untuk laporan dan arsip. File CSV
 * dibuat dari data bootstrap asli (RFC 4180, BOM UTF-8).
 */
import React, { useMemo } from "react";
import { useDashboard } from "../../DashboardContext";
import { ExportButton } from "../../../components/dashboard/ExportButton";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatAngka, formatTanggal } from "../../format";
import { daftar, formatRupiah } from "./helpers";

export const EksporAdmin: React.FC = () => {
  const { data, accounts, lastUpdated } = useDashboard();

  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);
  const makanan = useMemo(() => daftar(data, "zeta-food-v2"), [data]);
  const merchants = useMemo(() => accounts.filter((a) => a.role === "merchant"), [accounts]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Pengguna" value={formatAngka(accounts.length)} subtext="semua akun" updatedAt={lastUpdated} />
        <KpiCard label="Merchant" value={formatAngka(merchants.length)} subtext="pemilik toko" updatedAt={lastUpdated} />
        <KpiCard label="Produk" value={formatAngka(produk.length)} subtext="katalog market" updatedAt={lastUpdated} />
        <KpiCard label="Makanan" value={formatAngka(makanan.length)} subtext="katalog food" updatedAt={lastUpdated} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Daftar pengguna</h2>
          <p className="mt-1 text-sm text-[var(--dash-label)]">
            Nama, peran, toko, email, HP, saldo, poin, dan tanggal daftar.
            Nomor rekening lengkap tidak pernah disertakan.
          </p>
          <div className="mt-4">
            <ExportButton
              data={accounts}
              fileName="pengguna-zeta"
              label="Unduh CSV pengguna"
              columns={[
                { key: "id", label: "ID" },
                { key: "name", label: "Nama" },
                { key: "role", label: "Peran" },
                { key: "storeName", label: "Toko" },
                { key: "email", label: "Email" },
                { key: "phone", label: "HP" },
                { key: "zetaPayBalance", label: "Saldo (Rp)", format: (v) => String(Number(v) || 0) },
                { key: "zetaPoints", label: "Poin", format: (v) => String(Number(v) || 0) },
                { key: "accountStatus", label: "Status akun" },
                { key: "createdAt", label: "Terdaftar", format: (v) => formatTanggal(v) },
              ]}
            />
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Daftar merchant</h2>
          <p className="mt-1 text-sm text-[var(--dash-label)]">
            Pemilik toko beserta nama toko, jenis toko, dan status buka/tutup.
          </p>
          <div className="mt-4">
            <ExportButton
              data={merchants}
              fileName="merchant-zeta"
              label="Unduh CSV merchant"
              columns={[
                { key: "id", label: "ID" },
                { key: "name", label: "Nama pemilik" },
                { key: "storeId", label: "ID toko" },
                { key: "storeName", label: "Nama toko" },
                { key: "storeType", label: "Jenis toko" },
                { key: "email", label: "Email" },
                { key: "phone", label: "HP" },
                { key: "storeOpen", label: "Toko buka", format: (v) => (v === false ? "Tutup" : "Buka") },
                { key: "createdAt", label: "Terdaftar", format: (v) => formatTanggal(v) },
              ]}
            />
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Katalog produk</h2>
          <p className="mt-1 text-sm text-[var(--dash-label)]">Seluruh produk market beserta merchant, harga, dan stok.</p>
          <div className="mt-4">
            <ExportButton
              data={produk}
              fileName="produk-zeta"
              label="Unduh CSV produk"
              columns={[
                { key: "id", label: "ID" },
                { key: "name", label: "Nama" },
                { key: "sellerName", label: "Merchant" },
                { key: "category", label: "Kategori" },
                { key: "price", label: "Harga (Rp)", format: (v) => String(Number(v) || 0) },
                { key: "stock", label: "Stok", format: (v) => String(Number(v) || 0) },
                { key: "rating", label: "Rating" },
              ]}
            />
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h2 className="text-base font-semibold text-[#1A1A1A]">Katalog makanan</h2>
          <p className="mt-1 text-sm text-[var(--dash-label)]">Seluruh makanan beserta restoran, harga, dan stok.</p>
          <div className="mt-4">
            <ExportButton
              data={makanan}
              fileName="makanan-zeta"
              label="Unduh CSV makanan"
              columns={[
                { key: "id", label: "ID" },
                { key: "name", label: "Nama" },
                { key: "restaurantName", label: "Restoran" },
                { key: "category", label: "Kategori" },
                { key: "price", label: "Harga (Rp)", format: (v) => String(Number(v) || 0) },
                { key: "stock", label: "Stok", format: (v) => String(Number(v) || 0) },
                { key: "rating", label: "Rating" },
              ]}
            />
          </div>
        </section>
      </div>
    </div>
  );
};
