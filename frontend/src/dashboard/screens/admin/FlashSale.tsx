/**
 * Manajemen & jadwal flash sale — item flash sale hari ini (harga
 * promo, kuota total/sisa) dan pesanan yang masuk memakai harga flash
 * sale. Admin membuat/mengubah/menghapus item dari layar ini lewat
 * PATCH (v2.6.18 fix). Server memaksa hari = hari ini (WIB) dan kuota
 * penuh saat buat baru; item lama direset server tiap pergantian hari.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatAngka, formatTanggalJam, wibYmd } from "../../format";
import { daftar, idBaru, labelLayanan, namaAkun, patchAdmin } from "./helpers";
import { validasiFlashSale } from "../../../utils/adminFixes";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import type { ZetaRecord } from "../../types";

export const FlashSaleAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot, lastUpdated } = useDashboard();
  const toast = useToast();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [produkId, setProdukId] = useState("");
  const [promoPrice, setPromoPrice] = useState("");
  const [quotaTotal, setQuotaTotal] = useState("");
  const [quotaLeft, setQuotaLeft] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [hapusTarget, setHapusTarget] = useState<ZetaRecord | null>(null);
  const [memproses, setMemproses] = useState(false);

  const flash = useMemo(() => daftar(data, "zeta-flash-sale-v1"), [data]);
  const produk = useMemo(() => daftar(data, "zeta-products-v2"), [data]);
  const makanan = useMemo(() => daftar(data, "zeta-food-v2"), [data]);
  const semuaOrder = useMemo(() => daftar(data, "zeta-orders-v2"), [data]);

  const hariIni = wibYmd(new Date());

  const katalog = useMemo(() => {
    const m = new Map<string, { nama: string; harga: number }>();
    for (const p of [...produk, ...makanan]) {
      m.set(String(p.id), { nama: String(p.name), harga: Number(p.price) || 0 });
    }
    return m;
  }, [produk, makanan]);

  const orderFlash = useMemo(() => {
    const ids = new Set(flash.map((f) => String(f.id)));
    return semuaOrder.filter((o) => {
      const items = (o.marketDetails?.items as Array<{ flashSaleId?: string }> | undefined) ?? [];
      return items.some((it) => it.flashSaleId && ids.has(String(it.flashSaleId)));
    });
  }, [semuaOrder, flash]);

  const totalKuota = useMemo(
    () => flash.reduce((s, f) => s + (Number(f.quotaTotal) || 0), 0),
    [flash],
  );
  const sisaKuota = useMemo(
    () => flash.reduce((s, f) => s + (Number(f.quotaLeft) || 0), 0),
    [flash],
  );

  const itemEdit = useMemo(
    () => (editId ? flash.find((f) => String(f.id) === editId) : undefined),
    [flash, editId],
  );

  function mulaiUbah(r: ZetaRecord) {
    setEditId(String(r.id));
    setProdukId(String(r.productId ?? ""));
    setPromoPrice(String(Number(r.promoPrice) || ""));
    setQuotaTotal(String(Number(r.quotaTotal) || ""));
    setQuotaLeft(String(Number(r.quotaLeft) || ""));
  }

  function batalForm() {
    setEditId(null);
    setProdukId("");
    setPromoPrice("");
    setQuotaTotal("");
    setQuotaLeft("");
  }

  async function simpan() {
    const hargaNormal = katalog.get(produkId)?.harga ?? 0;
    const err = validasiFlashSale({
      productId: produkId,
      promoPrice: Number(promoPrice),
      quotaTotal: Number(quotaTotal),
      quotaLeft: editId ? Number(quotaLeft) : undefined,
      hargaNormal,
      isEdit: editId !== null,
      productIdLama: editId ? String(itemEdit?.productId ?? "") : undefined,
    });
    if (err) {
      toast.error(err);
      return;
    }
    setMemproses(true);
    if (editId && itemEdit) {
      const ok = await patchAdmin(
        [
          {
            key: "zeta-flash-sale-v1",
            id: editId,
            before: itemEdit,
            after: {
              ...itemEdit,
              promoPrice: Number(promoPrice),
              quotaTotal: Number(quotaTotal),
              quotaLeft: Number(quotaLeft),
            },
          },
        ],
        { setSnapshot, refresh },
        toast,
        "Flash sale diperbarui.",
      );
      setMemproses(false);
      if (ok) batalForm();
      return;
    }
    const idFlash = idBaru("flash");
    const ok = await patchAdmin(
      [
        {
          key: "zeta-flash-sale-v1",
          id: idFlash,
          before: null,
          after: {
            id: idFlash,
            productId: produkId,
            promoPrice: Number(promoPrice),
            quotaTotal: Number(quotaTotal),
            quotaLeft: Number(quotaTotal),
            day: hariIni,
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Item flash sale dibuat.",
    );
    setMemproses(false);
    if (ok) batalForm();
  }

  async function hapus() {
    if (!hapusTarget) return;
    setMemproses(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-flash-sale-v1",
          id: String(hapusTarget.id),
          before: hapusTarget,
          after: null,
        },
      ],
      { setSnapshot, refresh },
      toast,
      "Item flash sale dihapus.",
    );
    setMemproses(false);
    if (ok) setHapusTarget(null);
  }

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Flash sale dikelola admin di layar ini"
        message="Buat, ubah, atau hapus item flash sale. Harga promo selalu di bawah harga normal; hari berlaku selalu hari ini dan kuota kembali penuh tiap pergantian hari (diatur server)."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Item flash sale" value={formatAngka(flash.length)} subtext="item yang terdaftar hari ini" updatedAt={lastUpdated} />
        <KpiCard label="Kuota tersisa" value={`${formatAngka(sisaKuota)} / ${formatAngka(totalKuota)}`} subtext="kuota kembali penuh tiap hari" updatedAt={lastUpdated} />
        <KpiCard label="Pesanan memakai flash sale" value={formatAngka(orderFlash.length)} subtext="pesanan dengan item flash sale" updatedAt={lastUpdated} />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          {editId ? "Ubah flash sale" : "Buat flash sale baru"}
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="f-produk" className="mb-1 block text-sm font-medium">Produk</label>
            <select
              id="f-produk"
              value={produkId}
              disabled={editId !== null}
              onChange={(e) => setProdukId(e.target.value)}
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm disabled:bg-[#F3F4F6]"
            >
              <option value="">Pilih produk…</option>
              {[...katalog.entries()].map(([id, p]) => (
                <option key={id} value={id}>
                  {p.nama} — {formatRupiah(p.harga)}
                </option>
              ))}
            </select>
            {editId !== null ? (
              <p className="mt-1 text-xs text-[var(--dash-label)]">Produk tidak bisa diganti; hapus lalu buat baru.</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="f-harga" className="mb-1 block text-sm font-medium">Harga promo (Rp)</label>
            <input
              id="f-harga"
              type="number"
              min={1}
              value={promoPrice}
              onChange={(e) => setPromoPrice(e.target.value)}
              placeholder="59000"
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
            {produkId && katalog.get(produkId) ? (
              <p className="mt-1 text-xs text-[var(--dash-label)]">
                Harga normal {formatRupiah(katalog.get(produkId)?.harga ?? 0)}.
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="f-kuota" className="mb-1 block text-sm font-medium">Kuota total</label>
            <input
              id="f-kuota"
              type="number"
              min={1}
              value={quotaTotal}
              onChange={(e) => setQuotaTotal(e.target.value)}
              placeholder="20"
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="f-sisa" className="mb-1 block text-sm font-medium">Sisa kuota</label>
            <input
              id="f-sisa"
              type="number"
              min={0}
              value={editId ? quotaLeft : quotaTotal}
              disabled={editId === null}
              onChange={(e) => setQuotaLeft(e.target.value)}
              className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm disabled:bg-[#F3F4F6]"
            />
            {editId === null ? (
              <p className="mt-1 text-xs text-[var(--dash-label)]">Sisa kuota = kuota total saat dibuat.</p>
            ) : null}
          </div>
        </div>
        <p className="mt-3 text-xs text-[var(--dash-label)]">
          Hari berlaku: {hariIni} (otomatis — server selalu memakai hari ini).
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={memproses}
            onClick={() => void simpan()}
            className="rounded-lg bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {editId ? "Simpan perubahan" : "Buat flash sale"}
          </button>
          {editId !== null ? (
            <button
              type="button"
              disabled={memproses}
              onClick={batalForm}
              className="rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              Batal ubah
            </button>
          ) : null}
        </div>
      </section>

      <DataTable
        columns={[
          { key: "productId", label: "Produk", render: (r) => <span className="font-semibold">{katalog.get(String(r.productId))?.nama ?? String(r.productId)}</span> },
          { key: "harga", label: "Harga normal", align: "right", render: (r) => formatRupiah(katalog.get(String(r.productId))?.harga ?? 0) },
          { key: "promoPrice", label: "Harga promo", align: "right", render: (r) => <span className="font-semibold text-[var(--dash-accent)]">{formatRupiah(Number(r.promoPrice) || 0)}</span> },
          { key: "quotaLeft", label: "Sisa kuota", align: "right", render: (r) => `${formatAngka(Number(r.quotaLeft) || 0)} / ${formatAngka(Number(r.quotaTotal) || 0)}` },
          { key: "day", label: "Hari berlaku", render: (r) => String(r.day ?? "—") },
          {
            key: "aksi",
            label: "Aksi",
            render: (r) => (
              <span className="flex gap-2">
                <button
                  type="button"
                  onClick={() => mulaiUbah(r)}
                  className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#F3F4F6]"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => setHapusTarget(r)}
                  className="rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  Hapus
                </button>
              </span>
            ),
          },
        ]}
        rows={flash}
        searchFields={["productId"]}
        searchPlaceholder="Cari id produk…"
        emptyTitle="Belum ada item flash sale"
        emptyMessage="Item flash sale yang terdaftar akan muncul di sini beserta sisa kuotanya."
      />

      <section>
        <h2 className="mb-3 text-base font-semibold text-[#1A1A1A]">
          Pesanan selama promo ({orderFlash.length})
        </h2>
        <DataTable
          columns={[
            { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
            { key: "type", label: "Layanan", render: (r) => labelLayanan(r.type) },
            { key: "customerId", label: "Pembeli", render: (r) => namaAkun(accounts, r.customerId) },
            { key: "status", label: "Status", render: (r) => <StatusBadge status={String(r.status)} /> },
            { key: "fare", label: "Total", align: "right", render: (r) => formatRupiah(Number(r.fare) || 0) },
            { key: "createdAt", label: "Waktu", render: (r) => formatTanggalJam(r.createdAt) },
          ]}
          rows={orderFlash}
          searchFields={["code", "customerName"]}
          searchPlaceholder="Cari kode atau pembeli…"
          onSelect={(r) => setDetailId(String(r.id))}
          emptyTitle="Belum ada pesanan flash sale"
          emptyMessage="Pesanan yang memakai harga flash sale akan muncul di sini."
        />
      </section>

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />

      <ConfirmDialog
        open={hapusTarget !== null}
        onOpenChange={(b) => { if (!b) setHapusTarget(null); }}
        title="Hapus item flash sale?"
        message={
          hapusTarget
            ? `Produk ${katalog.get(String(hapusTarget.productId))?.nama ?? String(hapusTarget.productId)} tidak lagi memakai harga promo.`
            : ""
        }
        confirmLabel="Ya, hapus"
        tone="danger"
        loading={memproses}
        onConfirm={() => void hapus()}
      />
    </div>
  );
};
