/**
 * Ikut flash sale — Fase 2 (v2.6.18 fix: merchant bisa mendaftarkan
 * produk tokonya sendiri lewat PATCH — server mengizinkan tambah/ubah/
 * hapus entri yang productId-nya produk toko ini, admin boleh semua,
 * merchant lain ditolak).
 *
 * Daftar flash sale untuk produk toko ini (sudah difilter server) +
 * pesanan yang masuk selama promo berjalan. Hari promo selalu hari ini
 * (WIB, diisi server) dan kuota kembali penuh tiap hari.
 */
import React, { useMemo, useState } from "react";
import { Zap } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatRupiah, formatTanggalJam } from "../../format";
import {
  buatRecord,
  idBaru,
  orderItems,
  patchSatu,
  simpanPatch,
  useToko,
} from "./helpers";
import type { ZetaRecord } from "../../types";

const inputCls =
  "min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm text-[#1A1A1A] outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20";

export const FlashSaleScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [produkId, setProdukId] = useState("");
  const [hargaPromo, setHargaPromo] = useState("");
  const [kuota, setKuota] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const item = useMemo(
    () =>
      toko.flashSales.map((f) => {
        const produk = toko.cariProduk(String(f.productId ?? ""));
        return { ...f, _produk: produk };
      }),
    [toko.flashSales, toko.produk],
  );

  const orderFlash = useMemo(() => {
    const flashIds = new Set(toko.flashSales.map((f) => String(f.id)));
    return toko.orders.filter((o) =>
      orderItems(o).some((it) => it.flashSaleId && flashIds.has(it.flashSaleId)),
    );
  }, [toko.orders, toko.flashSales]);

  const produkDipilih = produkId ? toko.cariProduk(produkId) : undefined;
  const entriLama = produkId
    ? toko.flashSales.find((f) => String(f.productId) === produkId)
    : undefined;

  const simpan = async () => {
    if (!produkDipilih) {
      toast.error("Pilih produk toko Anda dulu.");
      return;
    }
    const promo = Number(hargaPromo.replace(/\D/g, ""));
    const quotaTotal = Number(kuota.replace(/\D/g, ""));
    const hargaNormal = Number(produkDipilih.price ?? 0);
    if (!Number.isInteger(promo) || promo <= 0 || promo >= hargaNormal) {
      toast.error(
        `Harga promo harus bilangan bulat lebih dari 0 dan di bawah harga normal (${formatRupiah(hargaNormal)}).`,
      );
      return;
    }
    if (!Number.isInteger(quotaTotal) || quotaTotal <= 0) {
      toast.error("Kuota harus bilangan bulat lebih dari 0.");
      return;
    }
    setSibuk(true);
    try {
      if (entriLama) {
        // Ubah entri yang sudah ada: harga + kuota total; sisa kuota
        // dijepit ke kuota total baru (tidak mengembalikan kuota terjual).
        const ok = await patchSatu(
          toko,
          "zeta-flash-sale-v1",
          entriLama,
          {
            ...entriLama,
            promoPrice: promo,
            quotaTotal,
            quotaLeft: Math.min(Number(entriLama.quotaLeft ?? 0), quotaTotal),
          },
          "Flash sale diperbarui.",
          toast,
        );
        if (ok) {
          setHargaPromo("");
          setKuota("");
        }
      } else {
        const ok = await buatRecord(
          toko,
          "zeta-flash-sale-v1",
          {
            id: idBaru("flash"),
            productId: produkId,
            promoPrice: promo,
            quotaTotal,
            quotaLeft: quotaTotal,
            day: "",
          },
          "Produk didaftarkan ke flash sale hari ini.",
          toast,
        );
        if (ok) {
          setProdukId("");
          setHargaPromo("");
          setKuota("");
        }
      }
    } finally {
      setSibuk(false);
    }
  };

  const hapus = async (f: ZetaRecord) => {
    await simpanPatch(
      toko,
      [{ key: "zeta-flash-sale-v1", id: String(f.id), before: f, after: null }],
      "Item flash sale dihapus.",
      toast,
    );
  };

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title="Daftarkan produk toko Anda ke flash sale hari ini"
        message="Harga promo harus di bawah harga normal. Hari promo selalu hari ini (WIB) dan kuota kembali penuh tiap hari. Hanya produk toko Anda sendiri yang bisa didaftarkan."
      />

      {/* Form daftar / ubah flash sale */}
      <section aria-label="Daftarkan produk ke flash sale">
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          {entriLama ? "Ubah flash sale produk ini" : "Ikut flash sale"}
        </h3>
        <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Produk</span>
            <select
              value={produkId}
              onChange={(e) => setProdukId(e.target.value)}
              className={`${inputCls} mt-1`}
            >
              <option value="">— Pilih produk —</option>
              {toko.produk.map((p) => (
                <option key={String(p.id)} value={String(p.id)}>
                  {String(p.name ?? p.id)} — {formatRupiah(Number(p.price ?? 0))}
                  {toko.flashSales.some((f) => String(f.productId) === String(p.id))
                    ? " (sudah ikut)"
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium text-[#1A1A1A]">Harga promo (Rp)</span>
              <input
                type="text"
                inputMode="numeric"
                value={hargaPromo}
                onChange={(e) => setHargaPromo(e.target.value)}
                placeholder={
                  produkDipilih
                    ? `Di bawah ${formatRupiah(Number(produkDipilih.price ?? 0))}`
                    : "Mis. 25000"
                }
                className={`${inputCls} mt-1`}
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#1A1A1A]">Kuota hari ini</span>
              <input
                type="text"
                inputMode="numeric"
                value={kuota}
                onChange={(e) => setKuota(e.target.value)}
                placeholder="Mis. 20"
                className={`${inputCls} mt-1`}
              />
            </label>
          </div>
          <button
            type="button"
            disabled={sibuk}
            onClick={() => void simpan()}
            className="min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
          >
            {entriLama ? "Perbarui flash sale" : "Daftarkan ke flash sale"}
          </button>
        </div>
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
          <Zap className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Flash sale produk toko ini
        </h3>
        <DataTable
          columns={[
            {
              key: "productId",
              label: "Produk",
              render: (r) => String(r._produk?.name ?? r.productId ?? "—"),
            },
            { key: "promoPrice", label: "Harga promo", align: "right", render: (r) => formatRupiah(Number(r.promoPrice ?? 0)) },
            {
              key: "hargaNormal",
              label: "Harga normal",
              align: "right",
              render: (r) => formatRupiah(Number(r._produk?.price ?? 0)),
            },
            { key: "quotaLeft", label: "Sisa kuota", align: "right", render: (r) => `${formatAngka(Number(r.quotaLeft ?? 0))} / ${formatAngka(Number(r.quotaTotal ?? 0))}` },
            { key: "day", label: "Hari promo", render: (r) => String(r.day ?? "—") },
            {
              key: "hapus",
              label: "",
              render: (r) => (
                <button
                  type="button"
                  onClick={() => void hapus(r as unknown as ZetaRecord)}
                  className="text-sm font-semibold text-[#DC2626] hover:underline"
                >
                  Hapus
                </button>
              ),
            },
          ]}
          rows={item as Array<Record<string, unknown> & { id: string; _produk?: Record<string, unknown> }>}
          searchFields={["productId"]}
          emptyTitle="Belum ada flash sale"
          emptyMessage="Tidak ada produk toko ini yang sedang ikut flash sale."
        />
      </section>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">
          Pesanan yang masuk selama flash sale ({orderFlash.length})
        </h3>
        {orderFlash.length === 0 ? (
          <EmptyState title="Belum ada pesanan flash sale" message="Pesanan pembeli yang memakai harga flash sale akan muncul di sini." />
        ) : (
          <ul className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
            {orderFlash.map((o) => (
              <li key={String(o.id)} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-semibold">{String(o.code ?? o.id)}</span>
                <span className="text-[var(--dash-label)]">
                  {orderItems(o).map((it) => `${it.quantity}x ${it.name}`).join(", ")}
                </span>
                <span className="text-[var(--dash-label)]">{formatTanggalJam(o.createdAt)}</span>
                <span className="font-bold">{formatRupiah(Number(o.fare ?? o.subtotal ?? 0))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
