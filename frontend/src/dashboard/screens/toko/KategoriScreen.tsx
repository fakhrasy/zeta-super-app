/**
 * Kategori & etalase toko — Fase 4.
 * Kelompokkan produk ke etalase buatan sendiri (storeCategories di profil
 * merchant). Kategori produk diubah dari layar Produk; layar ini mengatur
 * daftar etalase dan menampilkan isinya.
 */
import React, { useMemo, useState } from "react";
import { LayoutGrid } from "lucide-react";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka } from "../../format";
import { ubahProfilToko, useToko } from "./helpers";

export const KategoriScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [baru, setBaru] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const etalase: string[] = Array.isArray(toko.user.storeCategories)
    ? (toko.user.storeCategories as string[])
    : [];
  const kategoriProduk = useMemo(() => {
    const s = new Set(toko.produk.map((p) => String(p.category ?? "")).filter(Boolean));
    return [...s];
  }, [toko.produk]);

  const simpan = async (daftar: string[]) => {
    setSibuk(true);
    await ubahProfilToko(toko, { storeCategories: daftar }, "Etalase toko diperbarui.", toast);
    setSibuk(false);
  };

  const tambah = () => {
    const nama = baru.trim();
    if (!nama) return;
    if (etalase.includes(nama)) {
      toast.info("Etalase itu sudah ada.");
      return;
    }
    setBaru("");
    void simpan([...etalase, nama]);
  };

  const hapus = (nama: string) => {
    void simpan(etalase.filter((e) => e !== nama));
  };

  const isiEtalase = (nama: string) =>
    toko.produk.filter((p) => String(p.category ?? "") === nama);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <LayoutGrid className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Etalase toko
        </h3>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Etalase adalah kelompok buatan sendiri (mis. Minuman, Paket Hemat, Best Seller). Kategori
          tiap produk diatur dari layar Produk & makanan.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={baru}
            onChange={(e) => setBaru(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") tambah();
            }}
            placeholder="Nama etalase baru"
            aria-label="Nama etalase baru"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
          />
          <button
            type="button"
            disabled={sibuk || !baru.trim()}
            onClick={tambah}
            className="min-h-11 shrink-0 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Tambah
          </button>
        </div>
        {etalase.length === 0 ? (
          <EmptyState
            title="Belum ada etalase"
            message="Buat etalase pertama toko Anda di atas. Kategori yang sudah dipakai produk tercantum di bawah sebagai saran."
            className="mt-4 border-none py-6"
          />
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {etalase.map((e) => (
              <li key={e} className="flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[var(--dash-page)] py-1.5 pl-3 pr-1.5 text-sm">
                <span className="font-medium">{e}</span>
                <span className="text-xs text-[var(--dash-label)]">({formatAngka(isiEtalase(e).length)})</span>
                <button
                  type="button"
                  aria-label={`Hapus etalase ${e}`}
                  disabled={sibuk}
                  onClick={() => hapus(e)}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--dash-label)] hover:bg-white hover:text-[#DC2626]"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {etalase.length > 0 ? (
        <section className="space-y-4">
          {etalase.map((e) => {
            const isi = isiEtalase(e);
            return (
              <div key={e} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                <h3 className="text-base font-semibold text-[#1A1A1A]">
                  {e} ({formatAngka(isi.length)} produk)
                </h3>
                {isi.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--dash-label)]">
                    Belum ada produk berkategori ini — ubah kategori produk dari layar Produk &
                    makanan.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[#E5E7EB]">
                    {isi.map((p) => (
                      <li key={String(p.id)} className="flex justify-between gap-3 py-2 text-sm">
                        <span className="min-w-0 truncate">{String(p.name)}</span>
                        <span className="shrink-0 text-[var(--dash-label)]">Stok {formatAngka(Number(p.stock ?? 0))}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      ) : null}

      {kategoriProduk.length > 0 ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Kategori yang dipakai produk</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {kategoriProduk.map((k) => (
              <li key={k}>
                <button
                  type="button"
                  disabled={sibuk || etalase.includes(k)}
                  onClick={() => void simpan([...etalase, k])}
                  className="min-h-9 rounded-full border border-[#E5E7EB] px-3 text-xs font-semibold hover:border-[var(--dash-accent)] hover:text-[var(--dash-accent)] disabled:opacity-40"
                >
                  + {k}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
};
