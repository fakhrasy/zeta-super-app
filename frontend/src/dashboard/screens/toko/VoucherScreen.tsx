/**
 * Voucher toko — Fase 4.
 * Buat voucher sendiri (kode, potongan nominal, min. belanja, kuota
 * tersirat dari usedBy, masa berlaku) dengan merchantId = toko ini.
 * Aturan voucher lama tidak boleh diubah (server 422) — layar ini hanya
 * membuat baru dan memantau pemakaian.
 */
import React, { useMemo, useState } from "react";
import { TicketPercent } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatAngka, formatRupiah, formatTanggal } from "../../format";
import { buatRecord, idBaru, useToko } from "./helpers";

export const VoucherScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [terbuka, setTerbuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [kode, setKode] = useState("");
  const [jumlah, setJumlah] = useState("");
  const [minimum, setMinimum] = useState("");
  const [berlaku, setBerlaku] = useState("");

  const voucherToko = useMemo(
    () => toko.vouchers.filter((v) => (v.merchantId ?? v.storeId) === toko.storeId),
    [toko.vouchers, toko.storeId],
  );

  const buat = async () => {
    const amount = Number(jumlah);
    const min = Number(minimum || 0);
    if (!kode.trim()) return toast.error("Kode voucher wajib diisi.");
    if (!Number.isInteger(amount) || amount <= 0) return toast.error("Potongan harus bilangan bulat lebih dari 0.");
    if (!Number.isInteger(min) || min < 0) return toast.error("Minimal belanja harus 0 atau lebih.");
    if (!berlaku || Number.isNaN(Date.parse(berlaku))) return toast.error("Tanggal berlaku tidak valid.");
    if (voucherToko.some((v) => String(v.code ?? "").toUpperCase() === kode.trim().toUpperCase())) {
      return toast.error("Kode voucher sudah dipakai toko ini.");
    }
    setSibuk(true);
    const ok = await buatRecord(
      toko,
      "zeta-vouchers-v2",
      {
        id: idBaru("vch"),
        code: kode.trim().toUpperCase(),
        amount,
        minimum: min,
        expires: berlaku,
        storeId: toko.storeId,
        merchantId: toko.storeId,
        savedBy: [],
        usedBy: [],
      },
      "Voucher toko dibuat.",
      toast,
    );
    setSibuk(false);
    if (ok) {
      setKode(""); setJumlah(""); setMinimum(""); setBerlaku("");
      setTerbuka(false);
    }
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
        <TicketPercent className="h-4 w-4" aria-hidden="true" /> Buat voucher toko
      </button>

      {terbuka ? (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Voucher baru</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input type="text" value={kode} onChange={(e) => setKode(e.target.value)} placeholder="Kode (mis. HEMAT10) *" aria-label="Kode voucher" className={inputCls} />
            <input type="number" min={1} step={500} value={jumlah} onChange={(e) => setJumlah(e.target.value)} placeholder="Potongan (Rp) *" aria-label="Potongan" className={inputCls} />
            <input type="number" min={0} step={1000} value={minimum} onChange={(e) => setMinimum(e.target.value)} placeholder="Minimal belanja (Rp, 0 = tanpa minimum)" aria-label="Minimal belanja" className={inputCls} />
            <input type="date" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} aria-label="Berlaku sampai" className={inputCls} />
          </div>
          <p className="mt-2 text-xs text-[var(--dash-label)]">
            Voucher hanya berlaku untuk pesanan toko ini. Kuota: satu pembeli hanya bisa memakai
            sekali (usedBy). Aturan voucher yang sudah dibuat tidak bisa diubah.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={sibuk} onClick={() => void buat()} className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              {sibuk ? "Menyimpan…" : "Simpan voucher"}
            </button>
            <button type="button" onClick={() => setTerbuka(false)} className="min-h-11 rounded-lg border border-[#E5E7EB] px-4 py-2.5 text-sm font-semibold">
              Batal
            </button>
          </div>
        </section>
      ) : null}

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? "—")}</span> },
          { key: "amount", label: "Potongan", align: "right", render: (r) => formatRupiah(Number(r.amount ?? 0)) },
          { key: "minimum", label: "Min. belanja", align: "right", render: (r) => formatRupiah(Number(r.minimum ?? 0)) },
          { key: "expires", label: "Berlaku sampai", render: (r) => formatTanggal(r.expires) },
          { key: "savedBy", label: "Disimpan", align: "right", render: (r) => formatAngka((r.savedBy as unknown[] | undefined)?.length ?? 0) },
          { key: "usedBy", label: "Dipakai", align: "right", render: (r) => formatAngka((r.usedBy as unknown[] | undefined)?.length ?? 0) },
          {
            key: "status",
            label: "Status",
            render: (r) => {
              const kedaluwarsa = r.expires && Date.parse(`${String(r.expires)} 23:59:59`) < Date.now();
              return kedaluwarsa ? "Kedaluwarsa" : "Aktif";
            },
          },
        ]}
        rows={voucherToko as Array<Record<string, unknown> & { id: string }>}
        searchFields={["code"]}
        searchPlaceholder="Cari kode voucher…"
        emptyTitle="Belum ada voucher toko"
        emptyMessage="Voucher platform tetap terlihat di katalog pembeli; voucher toko Anda akan muncul di sini."
      />
      {voucherToko.length === 0 ? (
        <EmptyState
          icon={TicketPercent}
          title="Belum ada voucher toko"
          message="Buat voucher pertama toko Anda dengan tombol di atas."
        />
      ) : null}
    </div>
  );
};
