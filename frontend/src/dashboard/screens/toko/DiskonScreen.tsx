/**
 * Diskon toko & harga coret — Fase 4.
 * Atur promoPrice + periode (promoStart/promoEnd) per produk/makanan.
 * Harga coret tampil di katalog. Catatan jujur: hitungan checkout/fare
 * BELUM memakai harga promo (server) — diskon tampil sebagai data.
 */
import React, { useState } from "react";
import { Percent } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { DetailDrawer } from "../../../components/dashboard/DetailDrawer";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggal } from "../../format";
import { patchSatu, useToko } from "./helpers";
import type { ZetaRecord } from "../../types";

function promoAktif(p: ZetaRecord): boolean {
  if (!p.promoPrice) return false;
  const now = Date.now();
  const mulai = p.promoStart ? Date.parse(String(p.promoStart)) : NaN;
  const akhir = p.promoEnd ? Date.parse(String(p.promoEnd)) : NaN;
  if (!Number.isNaN(mulai) && now < mulai) return false;
  if (!Number.isNaN(akhir) && now > akhir + 24 * 3600 * 1000) return false;
  return true;
}

export const DiskonScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [edit, setEdit] = useState<ZetaRecord | null>(null);
  const [hargaPromo, setHargaPromo] = useState("");
  const [mulai, setMulai] = useState("");
  const [akhir, setAkhir] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const kunciKoleksi = (p: ZetaRecord) =>
    p._kind === "food" ? "zeta-food-v2" : "zeta-products-v2";

  const bukaEdit = (p: ZetaRecord) => {
    setEdit(p);
    setHargaPromo(p.promoPrice ? String(p.promoPrice) : "");
    setMulai(p.promoStart ? String(p.promoStart).slice(0, 10) : "");
    setAkhir(p.promoEnd ? String(p.promoEnd).slice(0, 10) : "");
  };

  const simpan = async () => {
    if (!edit) return;
    const promo = hargaPromo === "" ? null : Number(hargaPromo);
    if (promo !== null) {
      if (!Number.isInteger(promo) || promo <= 0) return toast.error("Harga promo harus bilangan bulat lebih dari 0.");
      if (promo >= Number(edit.price ?? 0)) return toast.error("Harga promo harus di bawah harga normal.");
    }
    if (mulai && akhir && mulai > akhir) return toast.error("Tanggal mulai tidak boleh setelah tanggal selesai.");
    setSibuk(true);
    const ok = await patchSatu(
      toko,
      kunciKoleksi(edit),
      edit,
      { ...edit, promoPrice: promo, promoStart: mulai || null, promoEnd: akhir || null },
      promo === null ? "Diskon dihapus." : "Diskon toko disimpan.",
      toast,
    );
    setSibuk(false);
    if (ok) setEdit(null);
  };

  const inputCls =
    "min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title="Harga promo baru tampil sebagai data"
        message="Harga coret tampil di katalog dan di layar ini. Hitungan checkout/fare di server BELUM memakai harga promo — butuh keputusan fakhri sebelum diskon benar-benar memotong pembayaran."
      />
      <DataTable
        columns={[
          { key: "name", label: "Produk", render: (r) => <span className="font-medium">{String(r.name)}</span> },
          { key: "price", label: "Harga normal", align: "right", render: (r) => formatRupiah(Number(r.price ?? 0)) },
          {
            key: "promoPrice",
            label: "Harga promo",
            align: "right",
            render: (r) =>
              r.promoPrice ? (
                <span>
                  <span className="font-bold text-[var(--dash-accent)]">{formatRupiah(Number(r.promoPrice))}</span>{" "}
                  <span className="text-xs text-[var(--dash-label)] line-through">{formatRupiah(Number(r.price))}</span>
                </span>
              ) : (
                "—"
              ),
          },
          {
            key: "periode",
            label: "Periode",
            render: (r) =>
              r.promoStart || r.promoEnd
                ? `${r.promoStart ? formatTanggal(r.promoStart) : "—"} – ${r.promoEnd ? formatTanggal(r.promoEnd) : "—"}`
                : "—",
          },
          { key: "status", label: "Status", render: (r) => (promoAktif(r) ? "Aktif" : r.promoPrice ? "Tidak aktif" : "Tanpa diskon") },
        ]}
        rows={toko.produk as Array<ZetaRecord & { id: string }>}
        searchFields={["name", "category"]}
        searchPlaceholder="Cari produk…"
        onSelect={(r) => bukaEdit(r)}
        emptyTitle="Belum ada produk"
        emptyMessage="Tambahkan produk dulu untuk mengatur diskon."
      />

      <DetailDrawer
        open={Boolean(edit)}
        onClose={() => setEdit(null)}
        title={edit ? `Diskon: ${String(edit.name ?? "")}` : "Diskon"}
        subtitle={edit ? `Harga normal ${formatRupiah(Number(edit.price ?? 0))}` : undefined}
      >
        {edit ? (
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium" htmlFor="harga-promo">Harga promo (Rp)</label>
              <input id="harga-promo" type="number" min={1} step={500} value={hargaPromo} onChange={(e) => setHargaPromo(e.target.value)} placeholder="Kosongkan untuk menghapus diskon" className={inputCls} />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="promo-mulai">Mulai</label>
              <input id="promo-mulai" type="date" value={mulai} onChange={(e) => setMulai(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-sm font-medium" htmlFor="promo-akhir">Selesai</label>
              <input id="promo-akhir" type="date" value={akhir} onChange={(e) => setAkhir(e.target.value)} className={inputCls} />
            </div>
            <button
              type="button"
              disabled={sibuk}
              onClick={() => void simpan()}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Percent className="h-4 w-4" aria-hidden="true" /> {sibuk ? "Menyimpan…" : "Simpan diskon"}
            </button>
          </div>
        ) : null}
      </DetailDrawer>
    </div>
  );
};
