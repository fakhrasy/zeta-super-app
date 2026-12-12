/**
 * Paket bundling — Fase 4.
 * Buat paket hemat dari produk/makanan toko sendiri (items harus produk
 * toko ini — dicek server), harga bundel + harga coret, aktif/nonaktif.
 */
import React, { useState } from "react";
import { Boxes } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { ToggleSwitch } from "../../../components/dashboard/ToggleSwitch";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatRupiah, formatTanggal } from "../../format";
import { buatRecord, idBaru, patchSatu, useToko } from "./helpers";
import type { ZetaRecord } from "../../types";

export const BundlingScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [terbuka, setTerbuka] = useState(false);
  const [detail, setDetail] = useState<ZetaRecord | null>(null);
  const [sibuk, setSibuk] = useState(false);

  const [nama, setNama] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [harga, setHarga] = useState("");
  const [hargaCoret, setHargaCoret] = useState("");
  const [itemDipilih, setItemDipilih] = useState<Record<string, number>>({});

  const buat = async () => {
    const bundlePrice = Number(harga);
    const originalPrice = hargaCoret === "" ? undefined : Number(hargaCoret);
    const items = Object.entries(itemDipilih)
      .filter(([, q]) => q > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    if (!nama.trim()) return toast.error("Nama bundel wajib diisi.");
    if (!Number.isInteger(bundlePrice) || bundlePrice <= 0) return toast.error("Harga bundel harus bilangan bulat lebih dari 0.");
    if (items.length === 0) return toast.error("Pilih minimal satu produk untuk bundel.");
    if (originalPrice !== undefined && (!Number.isInteger(originalPrice) || originalPrice < bundlePrice)) {
      return toast.error("Harga coret harus sama atau lebih besar dari harga bundel.");
    }
    setSibuk(true);
    const ok = await buatRecord(
      toko,
      "zeta-bundles-v1",
      {
        id: idBaru("bnd"),
        storeId: toko.storeId,
        name: nama.trim(),
        description: deskripsi.trim(),
        items,
        bundlePrice,
        ...(originalPrice !== undefined ? { originalPrice } : {}),
        isActive: true,
      },
      "Paket bundling dibuat.",
      toast,
    );
    setSibuk(false);
    if (ok) {
      setNama(""); setDeskripsi(""); setHarga(""); setHargaCoret(""); setItemDipilih({});
      setTerbuka(false);
    }
  };

  const toggleAktif = async (b: ZetaRecord, aktif: boolean) => {
    await patchSatu(
      toko,
      "zeta-bundles-v1",
      b,
      { ...b, isActive: aktif },
      aktif ? "Bundel diaktifkan." : "Bundel dinonaktifkan.",
      toast,
    );
    if (detail && String(detail.id) === String(b.id)) setDetail({ ...b, isActive: aktif });
  };

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setTerbuka((v) => !v)}
        className="flex min-h-11 items-center gap-1.5 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)]"
      >
        <Boxes className="h-4 w-4" aria-hidden="true" /> Buat paket bundling
      </button>

      {terbuka ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Bundel baru</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Nama bundel (mis. Paket Hemat Berdua) *" aria-label="Nama bundel" className={inputCls} />
            <input type="number" min={1} step={500} value={harga} onChange={(e) => setHarga(e.target.value)} placeholder="Harga bundel (Rp) *" aria-label="Harga bundel" className={inputCls} />
            <input type="number" min={1} step={500} value={hargaCoret} onChange={(e) => setHargaCoret(e.target.value)} placeholder="Harga coret (Rp, opsional)" aria-label="Harga coret" className={inputCls} />
            <input type="text" value={deskripsi} onChange={(e) => setDeskripsi(e.target.value)} placeholder="Deskripsi (opsional)" aria-label="Deskripsi bundel" className={inputCls} />
          </div>
          <h4 className="mt-4 text-sm font-semibold text-[#1A1A1A]">Isi paket (produk toko ini)</h4>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">
            {toko.produk.map((p) => (
              <li key={String(p.id)} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Pilih ${p.name}`}
                  checked={(itemDipilih[String(p.id)] ?? 0) > 0}
                  onChange={(e) =>
                    setItemDipilih((cur) => ({ ...cur, [String(p.id)]: e.target.checked ? 1 : 0 }))
                  }
                  className="h-4 w-4 accent-[var(--dash-accent)]"
                />
                <span className="min-w-0 flex-1 truncate">{String(p.name)} · {formatRupiah(Number(p.price ?? 0))}</span>
                {(itemDipilih[String(p.id)] ?? 0) > 0 ? (
                  <input
                    type="number"
                    min={1}
                    value={itemDipilih[String(p.id)]}
                    onChange={(e) =>
                      setItemDipilih((cur) => ({ ...cur, [String(p.id)]: Math.max(1, Number(e.target.value) || 1) }))
                    }
                    aria-label={`Jumlah ${p.name}`}
                    className="w-20 rounded-lg border border-[#E5E7EB] px-2 py-1.5 text-sm"
                  />
                ) : null}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sibuk} onClick={() => void buat()} className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {sibuk ? "Menyimpan…" : "Simpan bundel"}
            </button>
            <button type="button" onClick={() => setTerbuka(false)} className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold">
              Batal
            </button>
          </div>
        </section>
      ) : null}

      <DataTable
        columns={[
          { key: "name", label: "Bundel", render: (r) => <span className="font-medium">{String(r.name)}</span> },
          {
            key: "items",
            label: "Isi",
            render: (r) =>
              ((r.items as Array<{ productId: string; quantity: number }> | undefined) ?? [])
                .map((it) => `${it.quantity}x ${toko.cariProduk(it.productId)?.name ?? it.productId}`)
                .join(", "),
          },
          { key: "bundlePrice", label: "Harga bundel", align: "right", render: (r) => formatRupiah(Number(r.bundlePrice ?? 0)) },
          { key: "originalPrice", label: "Harga coret", align: "right", render: (r) => (r.originalPrice ? formatRupiah(Number(r.originalPrice)) : "—") },
          { key: "createdAt", label: "Dibuat", render: (r) => formatTanggal(r.createdAt) },
          { key: "isActive", label: "Status", render: (r) => (r.isActive === false ? "Nonaktif" : "Aktif") },
        ]}
        rows={toko.bundles as Array<ZetaRecord & { id: string }>}
        searchFields={["name"]}
        searchPlaceholder="Cari nama bundel…"
        onSelect={(r) => setDetail(r)}
        emptyTitle="Belum ada paket bundling"
        emptyMessage="Buat paket hemat dari produk toko Anda, misal beli 2 gratis 1 sebagai satu paket."
      />

      <DetailDrawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? String(detail.name ?? "Bundel") : "Bundel"}
        subtitle={detail?.description ? String(detail.description) : undefined}
      >
        {detail ? (
          <div className="space-y-4">
            <ul className="space-y-1.5 text-sm">
              {((detail.items as Array<{ productId: string; quantity: number }> | undefined) ?? []).map((it) => (
                <li key={it.productId} className="flex justify-between gap-3">
                  <span>{it.quantity}x {toko.cariProduk(it.productId)?.name ?? it.productId}</span>
                  <span className="font-medium">{formatRupiah(Number(toko.cariProduk(it.productId)?.price ?? 0) * it.quantity)}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm">
              Harga bundel: <span className="font-bold">{formatRupiah(Number(detail.bundlePrice ?? 0))}</span>
              {detail.originalPrice ? (
                <span className="ml-2 text-[var(--dash-label)] line-through">{formatRupiah(Number(detail.originalPrice))}</span>
              ) : null}
            </p>
            <p className="text-xs text-[var(--dash-label)]">Terjual: {formatAngka(0)} — penjualan bundel belum dicatat terpisah di order.</p>
            <ToggleSwitch
              label={detail.isActive === false ? "Bundel nonaktif" : "Bundel aktif"}
              checked={detail.isActive !== false}
              onChange={(v) => void toggleAktif(detail, v)}
            />
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};
