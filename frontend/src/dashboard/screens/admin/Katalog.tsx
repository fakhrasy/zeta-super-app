/**
 * Moderasi katalog — daftar 100 produk + 100 makanan beserta merchant,
 * harga, dan stok. Admin bisa ubah harga/stok dan menonaktifkan barang
 * bermasalah (stok jadi 0, stok lama disimpan di record supaya bisa
 * dikembalikan) tanpa menghapus data.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { Tabs } from "../../../components/dashboard/Tabs";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, namaToko, patchAdmin } from "./helpers";
import type { Baris } from "./helpers";
import type { ZetaRecord } from "../../types";

/** Baris katalog: record asli + dekorasi jenis/pemilik (spread record saja
 *  kehilangan index signature di mata TS, jadi tipenya ditulis eksplisit). */
type BarisKatalog = Baris & {
  _jenis: string;
  _owner: unknown;
  _ownerNama: unknown;
  _asli: Baris;
};

export const KatalogAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot, lastUpdated } = useDashboard();
  const toast = useToast();
  const [tab, setTab] = useState("semua");
  const [pilih, setPilih] = useState<ZetaRecord | null>(null);
  const [harga, setHarga] = useState("");
  const [stok, setStok] = useState("");
  const [memproses, setMemproses] = useState(false);

  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);
  const makanan = useMemo(() => daftar(data, "zeta-food-v2"), [data]);

  const semua = useMemo(
    () =>
      [
        ...produk.map((p) => ({ ...p, _jenis: "produk", _owner: p.sellerId, _ownerNama: p.sellerName, _asli: p }) as BarisKatalog),
        ...makanan.map((p) => ({ ...p, _jenis: "makanan", _owner: p.restaurantId, _ownerNama: p.restaurantName, _asli: p }) as BarisKatalog),
      ].sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? ""))),
    [produk, makanan],
  );

  const tampil = useMemo(
    () =>
      tab === "semua"
        ? semua
        : tab === "habis"
          ? semua.filter((p) => (Number(p.stock) || 0) <= 0)
          : tab === "nonaktif"
            ? semua.filter((p) => (Number(p.stock) || 0) <= 0 && p.stockSebelumNonaktif !== undefined)
            : semua.filter((p) => p._jenis === tab),
    [semua, tab],
  );

  const habis = useMemo(() => semua.filter((p) => (Number(p.stock) || 0) <= 0).length, [semua]);
  const stokRendah = useMemo(
    () => semua.filter((p) => (Number(p.stock) || 0) > 0 && (Number(p.stock) || 0) <= 5).length,
    [semua],
  );

  function bukaDetail(r: ZetaRecord) {
    setPilih(r);
    setHarga(String(Number(r.price) || 0));
    setStok(String(Number(r.stock) || 0));
  }

  async function simpan() {
    if (!pilih) return;
    const h = Number(harga);
    const s = Number(stok);
    if (!Number.isFinite(h) || h <= 0) {
      toast.error("Harga harus lebih dari 0.");
      return;
    }
    if (!Number.isInteger(s) || s < 0) {
      toast.error("Stok harus bilangan bulat ≥ 0.");
      return;
    }
    const key = pilih._jenis === "produk" ? "zeta-products-v2" : "zeta-food-v2";
    const asli = (pilih._asli as ZetaRecord) ?? pilih;
    setMemproses(true);
    const ok = await patchAdmin(
      [{ key, id: String(pilih.id), before: asli, after: { ...asli, price: h, stock: s } }],
      { setSnapshot, refresh },
      toast,
      "Harga & stok diperbarui.",
    );
    setMemproses(false);
    if (ok) setPilih(null);
  }

  async function nonaktifkan() {
    if (!pilih) return;
    const key = pilih._jenis === "produk" ? "zeta-products-v2" : "zeta-food-v2";
    const asli = (pilih._asli as ZetaRecord) ?? pilih;
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key,
          id: String(pilih.id),
          before: asli,
          after: { ...asli, stock: 0, stockSebelumNonaktif: Number(pilih.stock) || 0 },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Barang dinonaktifkan (stok jadi 0, data tidak dihapus).",
    );
    setMemproses(false);
    if (ok) setPilih(null);
  }

  async function aktifkan() {
    if (!pilih) return;
    const key = pilih._jenis === "produk" ? "zeta-products-v2" : "zeta-food-v2";
    const asli = (pilih._asli as ZetaRecord) ?? pilih;
    const { stockSebelumNonaktif, ...tanpaSimpan } = asli;
    const stokKembali =
      typeof stockSebelumNonaktif === "number" && stockSebelumNonaktif > 0
        ? stockSebelumNonaktif
        : 10;
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key,
          id: String(pilih.id),
          before: asli,
          after: { ...tanpaSimpan, stock: stokKembali },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Barang diaktifkan kembali.",
    );
    setMemproses(false);
    if (ok) setPilih(null);
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Total item katalog" value={formatAngka(semua.length)} subtext={`${formatAngka(produk.length)} produk · ${formatAngka(makanan.length)} makanan`} updatedAt={lastUpdated} />
        <KpiCard label="Stok habis" value={formatAngka(habis)} subtext="stok 0 (termasuk yang dinonaktifkan)" tone={habis > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
        <KpiCard label="Stok menipis (1–5)" value={formatAngka(stokRendah)} subtext="perlu restok" tone={stokRendah > 0 ? "bad" : undefined} updatedAt={lastUpdated} />
      </div>

      <Tabs
        tabs={[
          { value: "semua", label: "Semua", count: semua.length },
          { value: "produk", label: "Produk", count: produk.length },
          { value: "makanan", label: "Makanan", count: makanan.length },
          { value: "habis", label: "Stok habis", count: habis },
          { value: "nonaktif", label: "Dinonaktifkan", count: semua.filter((p) => p.stockSebelumNonaktif !== undefined).length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DataTable
        columns={[
          { key: "name", label: "Nama", render: (r) => <span className="font-semibold">{String(r.name)}</span> },
          { key: "_jenis", label: "Jenis", render: (r) => (r._jenis === "produk" ? "Produk" : "Makanan") },
          { key: "_owner", label: "Merchant", render: (r) => namaToko(accounts, String(r._owner)) || String(r._ownerNama ?? "") },
          { key: "category", label: "Kategori", render: (r) => String(r.category ?? "—") },
          { key: "price", label: "Harga", align: "right", render: (r) => formatRupiah(Number(r.price) || 0) },
          {
            key: "stock",
            label: "Stok",
            align: "right",
            render: (r) => (
              <span className={`font-semibold ${(Number(r.stock) || 0) <= 0 ? "text-[#DC2626]" : (Number(r.stock) || 0) <= 5 ? "text-[#854D0E]" : ""}`}>
                {formatAngka(Number(r.stock) || 0)}
              </span>
            ),
          },
          { key: "rating", label: "Rating", align: "right", render: (r) => (r.rating !== undefined ? String(r.rating) : "—") },
        ]}
        rows={tampil}
        searchFields={["name", "category", "_ownerNama"]}
        searchPlaceholder="Cari nama, kategori, atau merchant…"
        onSelect={(r) => bukaDetail(r)}
        emptyTitle="Belum ada item katalog"
        emptyMessage="Produk dan makanan dari merchant akan muncul di sini."
      />
      <p className="text-xs text-[var(--dash-label)]">
        Moderasi di sini tidak menghapus data: menonaktifkan hanya membuat
        stok 0 (barang tidak bisa dibeli), dan stok lama tersimpan sehingga
        bisa dikembalikan.
      </p>

      <DetailDrawer
        open={pilih !== null}
        onClose={() => setPilih(null)}
        title={pilih ? String(pilih.name) : "Detail item"}
        subtitle={pilih ? `${pilih._jenis === "produk" ? "Produk" : "Makanan"} · ${namaToko(accounts, String(pilih._owner))}` : undefined}
      >
        {pilih ? (
          <div className="space-y-4 text-sm">
            <p><span className="text-[var(--dash-label)]">Kategori: </span>{String(pilih.category ?? "—")}</p>
            <p><span className="text-[var(--dash-label)]">Deskripsi: </span>{String(pilih.description ?? "—")}</p>
            {pilih.promoPrice ? (
              <p><span className="text-[var(--dash-label)]">Harga promo: </span><span className="font-semibold">{formatRupiah(Number(pilih.promoPrice))}</span> ({String(pilih.promoStart ?? "")} s.d. {String(pilih.promoEnd ?? "")})</p>
            ) : null}
            <div>
              <label htmlFor="edit-harga" className="mb-1 block font-medium">Harga (Rp)</label>
              <input id="edit-harga" type="number" min={1} value={harga} onChange={(e) => setHarga(e.target.value)} className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
            </div>
            <div>
              <label htmlFor="edit-stok" className="mb-1 block font-medium">Stok</label>
              <input id="edit-stok" type="number" min={0} step={1} value={stok} onChange={(e) => setStok(e.target.value)} className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={memproses} onClick={() => void simpan()} className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 font-semibold text-white disabled:opacity-50">
                Simpan harga & stok
              </button>
              {(Number(pilih.stock) || 0) > 0 ? (
                <button type="button" disabled={memproses} onClick={() => void nonaktifkan()} className="rounded-lg bg-[#DC2626] px-4 py-2 font-semibold text-white disabled:opacity-50">
                  Nonaktifkan barang
                </button>
              ) : (
                <button type="button" disabled={memproses} onClick={() => void aktifkan()} className="rounded-lg border border-[#E5E7EB] px-4 py-2 font-semibold hover:bg-[var(--dash-page)] disabled:opacity-50">
                  Aktifkan kembali
                </button>
              )}
            </div>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};
