/**
 * Produk & makanan toko — Fase 2 (+ foto produk Fase 4 di drawer edit).
 * Daftar + tambah baru + edit harga & stok cepat (termasuk edit massal)
 * + aktif/nonaktif (stok 0 otomatis Habis). Foto diunggah via /api/upload.
 */
import React, { useMemo, useState } from "react";
import { ImagePlus, PackagePlus } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatRupiah } from "../../format";
import {
  buatRecord,
  idBaru,
  patchSatu,
  uploadFoto,
  useToko,
} from "./helpers";
import type { ZetaRecord } from "../../types";

function produkAktif(p: ZetaRecord): boolean {
  return p.isActive !== false;
}

function statusProduk(p: ZetaRecord): { label: string; tone: "ok" | "bad" | "draft" } {
  if (!produkAktif(p)) return { label: "Nonaktif", tone: "draft" };
  if (Number(p.stock ?? 0) <= 0) return { label: "Habis", tone: "bad" };
  return { label: "Aktif", tone: "ok" };
}

export const ProdukScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [edit, setEdit] = useState<ZetaRecord | null>(null);
  const [tambahTerbuka, setTambahTerbuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [uploadSibuk, setUploadSibuk] = useState(false);

  // Form tambah
  const [fNama, setFNama] = useState("");
  const [fHarga, setFHarga] = useState("");
  const [fStok, setFStok] = useState("");
  const [fKategori, setFKategori] = useState("");
  const [fDeskripsi, setFDeskripsi] = useState("");

  // Form edit
  const [eHarga, setEHarga] = useState("");
  const [eStok, setEStok] = useState("");
  const [eNama, setENama] = useState("");
  const [eKategori, setEKategori] = useState("");
  const [eDeskripsi, setEDeskripsi] = useState("");

  // Edit massal
  const [dipilih, setDipilih] = useState<Set<string>>(new Set());
  const [mHarga, setMHarga] = useState("");
  const [mStok, setMStok] = useState("");
  const [massalSibuk, setMassalSibuk] = useState(false);

  const kunciKoleksi = toko.storeType === "food" ? "zeta-food-v2" : "zeta-products-v2";
  const fieldOwner = toko.storeType === "food" ? "restaurantId" : "sellerId";
  const fieldNamaOwner = toko.storeType === "food" ? "restaurantName" : "sellerName";

  const kategoriTersedia = useMemo(() => {
    const s = new Set(toko.produk.map((p) => String(p.category ?? "")).filter(Boolean));
    return [...s].map((k) => ({ value: k, label: k }));
  }, [toko.produk]);

  const bukaEdit = (p: ZetaRecord) => {
    setEdit(p);
    setEHarga(String(p.price ?? ""));
    setEStok(String(p.stock ?? ""));
    setENama(String(p.name ?? ""));
    setEKategori(String(p.category ?? ""));
    setEDeskripsi(String(p.description ?? ""));
  };

  const tambahProduk = async () => {
    const harga = Number(fHarga);
    const stok = Number(fStok);
    if (!fNama.trim()) return toast.error("Nama produk wajib diisi.");
    if (!Number.isInteger(harga) || harga <= 0) return toast.error("Harga harus bilangan bulat lebih dari 0.");
    if (!Number.isInteger(stok) || stok < 0) return toast.error("Stok harus bilangan bulat 0 atau lebih.");
    setSibuk(true);
    const baru: ZetaRecord = {
      id: idBaru(toko.storeType === "food" ? "food" : "prod"),
      [fieldOwner]: toko.storeId,
      [fieldNamaOwner]: toko.storeName,
      name: fNama.trim(),
      description: fDeskripsi.trim(),
      price: harga,
      stock: stok,
      category: fKategori.trim() || "Umum",
      isActive: true,
    };
    const ok = await buatRecord(toko, kunciKoleksi, baru, "Produk baru ditambahkan.", toast);
    setSibuk(false);
    if (ok) {
      setFNama(""); setFHarga(""); setFStok(""); setFKategori(""); setFDeskripsi("");
      setTambahTerbuka(false);
    }
  };

  const simpanEdit = async () => {
    if (!edit) return;
    const harga = Number(eHarga);
    const stok = Number(eStok);
    if (!eNama.trim()) return toast.error("Nama produk wajib diisi.");
    if (!Number.isInteger(harga) || harga <= 0) return toast.error("Harga harus bilangan bulat lebih dari 0.");
    if (!Number.isInteger(stok) || stok < 0) return toast.error("Stok harus bilangan bulat 0 atau lebih.");
    setSibuk(true);
    const ok = await patchSatu(
      toko,
      kunciKoleksi,
      edit,
      { ...edit, name: eNama.trim(), price: harga, stock: stok, category: eKategori.trim() || edit.category, description: eDeskripsi.trim() },
      "Produk diperbarui.",
      toast,
    );
    setSibuk(false);
    if (ok) setEdit(null);
  };

  const toggleAktif = async (p: ZetaRecord, aktif: boolean) => {
    // FIX2 BUG-3 (lanjutan): sesudah patch sukses, segarkan baris `edit`
    // di drawer — kalau tidak, klik kedua mengirim `before` basi (record
    // lama tanpa isActive baru) dan server menolak 409. Pola yang sama
    // sudah dipakai unggahFoto di bawah.
    const ok = await patchSatu(
      toko,
      kunciKoleksi,
      p,
      { ...p, isActive: aktif },
      aktif ? "Produk diaktifkan." : "Produk dinonaktifkan (disembunyikan, data tidak dihapus).",
      toast,
    );
    if (ok) setEdit({ ...p, isActive: aktif });
  };

  const unggahFoto = async (file: File) => {
    if (!edit) return;
    setUploadSibuk(true);
    const hasil = await uploadFoto(file, "product");
    if (!hasil.ok) {
      toast.error(hasil.error);
      setUploadSibuk(false);
      return;
    }
    const ok = await patchSatu(
      toko,
      kunciKoleksi,
      edit,
      { ...edit, imageUrl: hasil.url },
      "Foto produk diperbarui.",
      toast,
    );
    setUploadSibuk(false);
    if (ok) setEdit({ ...edit, imageUrl: hasil.url });
  };

  const terapkanMassal = async () => {
    const harga = mHarga === "" ? null : Number(mHarga);
    const stok = mStok === "" ? null : Number(mStok);
    if (harga !== null && (!Number.isInteger(harga) || harga <= 0)) return toast.error("Harga massal harus bilangan bulat lebih dari 0.");
    if (stok !== null && (!Number.isInteger(stok) || stok < 0)) return toast.error("Stok massal harus bilangan bulat 0 atau lebih.");
    if (harga === null && stok === null) return toast.info("Isi harga atau stok baru dulu.");
    const target = toko.produk.filter((p) => dipilih.has(String(p.id)));
    if (target.length === 0) return toast.info("Pilih dulu produk yang mau diubah.");
    setMassalSibuk(true);
    let berhasil = 0;
    for (const p of target) {
      const after = { ...p };
      if (harga !== null) after.price = harga;
      if (stok !== null) after.stock = stok;
      const ok = await patchSatu(toko, kunciKoleksi, p, after);
      if (ok) berhasil += 1;
    }
    setMassalSibuk(false);
    setDipilih(new Set());
    setMHarga(""); setMStok("");
    if (berhasil > 0) toast.success(`${berhasil} produk diperbarui.`);
    else toast.error("Tidak ada produk yang berhasil diperbarui.");
  };

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTambahTerbuka((v) => !v)}
          className="flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)]"
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" /> Tambah produk/makanan baru
        </button>
      </div>

      {tambahTerbuka ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Produk baru</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input type="text" value={fNama} onChange={(e) => setFNama(e.target.value)} placeholder="Nama produk *" aria-label="Nama produk" className={inputCls} />
            <input type="text" value={fKategori} onChange={(e) => setFKategori(e.target.value)} placeholder="Kategori (mis. Makanan Utama)" aria-label="Kategori" className={inputCls} list="kategori-toko" />
            <datalist id="kategori-toko">
              {kategoriTersedia.map((k) => <option key={k.value} value={k.value} />)}
            </datalist>
            <input type="number" min={1} step={500} value={fHarga} onChange={(e) => setFHarga(e.target.value)} placeholder="Harga (Rp) *" aria-label="Harga" className={inputCls} />
            <input type="number" min={0} step={1} value={fStok} onChange={(e) => setFStok(e.target.value)} placeholder="Stok *" aria-label="Stok" className={inputCls} />
            <textarea value={fDeskripsi} onChange={(e) => setFDeskripsi(e.target.value)} placeholder="Deskripsi" aria-label="Deskripsi" rows={2} className={`${inputCls} sm:col-span-2`} />
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sibuk} onClick={() => void tambahProduk()} className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {sibuk ? "Menyimpan…" : "Simpan produk"}
            </button>
            <button type="button" onClick={() => setTambahTerbuka(false)} className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold">
              Batal
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--dash-label)]">Foto bisa ditambahkan setelah produk dibuat, dari drawer edit.</p>
        </section>
      ) : null}

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-4">
        <h3 className="text-sm font-semibold text-[#1A1A1A]">Edit harga & stok massal</h3>
        <p className="mt-0.5 text-sm text-[var(--dash-label)]">
          Pilih produk di daftar bawah (kotak centang), lalu isi harga atau stok baru — kosong
          berarti tidak diubah.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input type="number" min={1} step={500} value={mHarga} onChange={(e) => setMHarga(e.target.value)} placeholder="Harga baru (Rp)" aria-label="Harga baru massal" className="min-h-11 w-44 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)]" />
          <input type="number" min={0} step={1} value={mStok} onChange={(e) => setMStok(e.target.value)} placeholder="Stok baru" aria-label="Stok baru massal" className="min-h-11 w-36 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)]" />
          <button type="button" disabled={massalSibuk || dipilih.size === 0} onClick={() => void terapkanMassal()} className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {massalSibuk ? "Menyimpan…" : `Terapkan ke ${dipilih.size} produk`}
          </button>
        </div>
      </section>

      <DataTable
        columns={[
          {
            key: "pilih",
            label: "",
            render: (r) => (
              <input
                type="checkbox"
                aria-label={`Pilih ${r.name}`}
                checked={dipilih.has(String(r.id))}
                onChange={() => {
                  setDipilih((cur) => {
                    const next = new Set(cur);
                    if (next.has(String(r.id))) next.delete(String(r.id));
                    else next.add(String(r.id));
                    return next;
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                className="h-4 w-4 accent-[var(--dash-accent)]"
              />
            ),
          },
          {
            key: "name",
            label: "Produk",
            render: (r) => (
              <span>
                <span className="block font-medium">{String(r.name)}</span>
                <span className="block text-xs text-[var(--dash-label)]">{String(r.category ?? "—")}</span>
              </span>
            ),
          },
          {
            key: "price",
            label: "Harga",
            align: "right",
            render: (r) =>
              r.promoPrice ? (
                <span>
                  <span className="font-bold text-[var(--dash-accent)]">{formatRupiah(Number(r.promoPrice))}</span>{" "}
                  <span className="text-xs text-[var(--dash-label)] line-through">{formatRupiah(Number(r.price))}</span>
                </span>
              ) : (
                formatRupiah(Number(r.price ?? 0))
              ),
          },
          { key: "stock", label: "Stok", align: "right", render: (r) => formatAngka(Number(r.stock ?? 0)) },
          { key: "salesCount", label: "Terjual", align: "right", render: (r) => formatAngka(Number(r.salesCount ?? 0)) },
          {
            key: "status",
            label: "Status",
            render: (r) => {
              const s = statusProduk(r);
              return <StatusBadge status={s.label.toLowerCase()} label={s.label} tone={s.tone} />;
            },
          },
        ]}
        rows={toko.produk as Array<ZetaRecord & { id: string }>}
        searchFields={["name", "category"]}
        searchPlaceholder="Cari nama atau kategori produk…"
        onSelect={(r) => bukaEdit(r)}
        emptyTitle="Belum ada produk"
        emptyMessage="Tambahkan produk atau makanan pertama toko Anda."
        emptyActionLabel="Tambah produk"
        onEmptyAction={() => setTambahTerbuka(true)}
      />
      <p className="text-xs text-[var(--dash-label)]">
        Produk otomatis berstatus Habis saat stok 0. Menonaktifkan produk hanya menyembunyikannya —
        data tidak dihapus. Klik baris untuk edit cepat (harga, stok, foto).
      </p>

      <DetailDrawer
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title={edit ? String(edit.name ?? "Edit produk") : "Edit produk"}
        subtitle="Edit harga & stok cepat, aktif/nonaktif, dan foto produk."
      >
        {edit ? (
          <div className="space-y-4">
            {edit.imageUrl ? (
              <img src={String(edit.imageUrl)} alt={String(edit.name)} className="h-40 w-full rounded-xl object-cover" />
            ) : (
              <EmptyState icon={ImagePlus} title="Belum ada foto" message="Unggah foto produk (maks 5 MB, JPG/PNG)." className="py-6" />
            )}
            <div>
              <label className="text-sm font-medium" htmlFor="upload-foto">Ganti foto produk</label>
              <input
                id="upload-foto"
                type="file"
                accept="image/jpeg,image/png"
                disabled={uploadSibuk}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void unggahFoto(f);
                  e.target.value = "";
                }}
                className="mt-1 block w-full text-sm"
              />
              {uploadSibuk ? <p className="mt-1 text-sm text-[var(--dash-label)]">Mengunggah…</p> : null}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="edit-nama">Nama</label>
              <input id="edit-nama" type="text" value={eNama} onChange={(e) => setENama(e.target.value)} className={inputCls} />
              <label className="text-sm font-medium" htmlFor="edit-kategori">Kategori</label>
              <input id="edit-kategori" type="text" value={eKategori} onChange={(e) => setEKategori(e.target.value)} className={inputCls} list="kategori-toko" />
              <label className="text-sm font-medium" htmlFor="edit-harga">Harga (Rp)</label>
              <input id="edit-harga" type="number" min={1} step={500} value={eHarga} onChange={(e) => setEHarga(e.target.value)} className={inputCls} />
              <label className="text-sm font-medium" htmlFor="edit-stok">Stok</label>
              <input id="edit-stok" type="number" min={0} step={1} value={eStok} onChange={(e) => setEStok(e.target.value)} className={inputCls} />
              <label className="text-sm font-medium" htmlFor="edit-deskripsi">Deskripsi</label>
              <textarea id="edit-deskripsi" value={eDeskripsi} onChange={(e) => setEDeskripsi(e.target.value)} rows={3} className={inputCls} />
            </div>
            <ToggleSwitch
              label={produkAktif(edit) ? "Produk aktif" : "Produk nonaktif"}
              description="Produk nonaktif disembunyikan dari katalog, datanya tidak dihapus."
              checked={produkAktif(edit)}
              onChange={(v) => void toggleAktif(edit, v)}
            />
            <button
              type="button"
              disabled={sibuk}
              onClick={() => void simpanEdit()}
              className="min-h-11 w-full rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {sibuk ? "Menyimpan…" : "Simpan perubahan"}
            </button>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};
