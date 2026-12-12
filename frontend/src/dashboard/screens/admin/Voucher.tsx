/**
 * Manajemen voucher & kampanye promo — daftar voucher (kode, nilai,
 * min. belanja, masa berlaku, diklaim/dipakai, toko) + buat voucher
 * baru (platform atau toko). Aturan server: aturan voucher lama tidak
 * boleh diubah setelah dibuat — KECUALI flag nonaktif darurat yang
 * hanya boleh diubah admin (v2.6.25). Voucher nonaktif tidak memberi
 * diskon; voucher yang sudah lewat masa berlaku otomatis tidak berlaku.
 */
import React, { useMemo, useState } from "react";
import { useDashboard } from "../../DashboardContext";
import { useToast } from "../../../components/dashboard/Toast";
import { DataTable } from "../../../components/dashboard/DataTable";
import { KpiCard } from "../../../components/dashboard/KpiCard";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { ConfirmDialog } from "../../../components/dashboard/ConfirmDialog";
import { formatRupiah, formatAngka } from "../../format";
import { daftar, idBaru, namaToko, patchAdmin } from "./helpers";
import type { ZetaRecord } from "../../types";

export const VoucherAdmin: React.FC = () => {
  const { data, accounts, refresh, setSnapshot, lastUpdated } = useDashboard();
  const toast = useToast();
  const [kode, setKode] = useState("");
  const [nilai, setNilai] = useState("");
  const [minimum, setMinimum] = useState("0");
  const [berlaku, setBerlaku] = useState("");
  const [toko, setToko] = useState("");
  const [memproses, setMemproses] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<ZetaRecord | null>(null);
  const [memprosesToggle, setMemprosesToggle] = useState(false);

  const vouchers = useMemo(
    () =>
      [...daftar(data, "zeta-vouchers-v2")].sort((a, b) =>
        String(b.expires ?? "").localeCompare(String(a.expires ?? "")),
      ),
    [data],
  );

  const merchants = useMemo(
    () => accounts.filter((a) => a.role === "merchant"),
    [accounts],
  );

  const hariIni = new Date().toISOString().slice(0, 10);
  const aktif = useMemo(
    () => vouchers.filter((v) => v.disabled !== true && String(v.expires ?? "") >= hariIni),
    [vouchers, hariIni],
  );
  const diklaim = useMemo(
    () => vouchers.reduce((s, v) => s + ((v.savedBy as string[] | undefined)?.length ?? 0), 0),
    [vouchers],
  );
  const dipakai = useMemo(
    () => vouchers.reduce((s, v) => s + ((v.usedBy as string[] | undefined)?.length ?? 0), 0),
    [vouchers],
  );

  async function buatVoucher() {
    const code = kode.trim().toUpperCase();
    const amount = Number(nilai);
    const min = Number(minimum);
    if (code.length < 3) {
      toast.error("Kode voucher minimal 3 karakter.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Nilai diskon harus lebih dari 0.");
      return;
    }
    if (!Number.isFinite(min) || min < 0) {
      toast.error("Minimal belanja tidak valid.");
      return;
    }
    if (!berlaku || berlaku < hariIni) {
      toast.error("Masa berlaku harus tanggal hari ini atau sesudahnya.");
      return;
    }
    if (vouchers.some((v) => String(v.code ?? "").toUpperCase() === code)) {
      toast.error("Kode voucher sudah dipakai.");
      return;
    }
    setMemproses(true);
    const idVoucher = idBaru("vch");
    const ok = await patchAdmin(
      [
        {
          key: "zeta-vouchers-v2",
          id: idVoucher,
          before: null,
          after: {
            id: idVoucher,
            code,
            amount,
            minimum: min,
            expires: berlaku,
            storeId: toko,
            merchantId: toko,
            disabled: false,
          },
        },
      ],
      { setSnapshot, refresh },
      toast,
      `Voucher ${code} dibuat.`,
    );
    setMemproses(false);
    if (ok) {
      setKode("");
      setNilai("");
      setMinimum("0");
      setBerlaku("");
      setToko("");
    }
  }

  async function alihkanNonaktif() {
    if (!toggleTarget) return;
    const nonaktif = toggleTarget.disabled !== true;
    setMemprosesToggle(true);
    const ok = await patchAdmin(
      [
        {
          key: "zeta-vouchers-v2",
          id: String(toggleTarget.id),
          before: toggleTarget,
          after: { ...toggleTarget, disabled: nonaktif },
        },
      ],
      { setSnapshot, refresh },
      toast,
      nonaktif
        ? `Voucher ${String(toggleTarget.code ?? "")} dinonaktifkan — tidak bisa dipakai lagi.`
        : `Voucher ${String(toggleTarget.code ?? "")} diaktifkan kembali.`,
    );
    setMemprosesToggle(false);
    if (ok) setToggleTarget(null);
  }

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Aturan voucher tidak bisa diubah setelah dibuat"
        message="Server menolak perubahan kode, nilai, minimal belanja, masa berlaku, dan pemilik voucher yang sudah ada. Satu-satunya yang bisa diubah admin adalah menonaktifkan voucher darurat (dan mengaktifkannya lagi). Voucher nonaktif tidak memberi diskon; voucher yang masa berlakunya habis otomatis tidak bisa dipakai lagi."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Voucher aktif" value={formatAngka(aktif.length)} subtext={`dari ${formatAngka(vouchers.length)} voucher`} updatedAt={lastUpdated} />
        <KpiCard label="Total diklaim" value={formatAngka(diklaim)} subtext="pengguna menyimpan voucher" updatedAt={lastUpdated} />
        <KpiCard label="Total dipakai" value={formatAngka(dipakai)} subtext="pemakaian tercatat di usedBy" updatedAt={lastUpdated} />
      </div>

      <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
        <h2 className="text-base font-semibold text-[#1A1A1A]">Buat voucher baru</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="v-kode" className="mb-1 block text-sm font-medium">Kode</label>
            <input id="v-kode" value={kode} onChange={(e) => setKode(e.target.value.toUpperCase())} placeholder="MIS. HEMAT10" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="v-nilai" className="mb-1 block text-sm font-medium">Nilai diskon (Rp)</label>
            <input id="v-nilai" type="number" min={1} value={nilai} onChange={(e) => setNilai(e.target.value)} placeholder="10000" className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="v-min" className="mb-1 block text-sm font-medium">Min. belanja (Rp)</label>
            <input id="v-min" type="number" min={0} value={minimum} onChange={(e) => setMinimum(e.target.value)} className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="v-exp" className="mb-1 block text-sm font-medium">Berlaku sampai</label>
            <input id="v-exp" type="date" value={berlaku} onChange={(e) => setBerlaku(e.target.value)} className="w-full rounded-lg border border-[#E5E7EB] px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="v-toko" className="mb-1 block text-sm font-medium">Pemilik</label>
            <select id="v-toko" value={toko} onChange={(e) => setToko(e.target.value)} className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-sm">
              <option value="">Platform (semua toko)</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.storeId ?? ""}>
                  {m.storeName ?? m.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="button"
          disabled={memproses}
          onClick={() => void buatVoucher()}
          className="mt-4 rounded-lg bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Buat voucher
        </button>
      </section>

      <DataTable
        columns={[
          { key: "code", label: "Kode", render: (r) => <span className="font-semibold">{String(r.code ?? r.id)}</span> },
          { key: "amount", label: "Nilai diskon", align: "right", render: (r) => formatRupiah(Number(r.amount) || 0) },
          { key: "minimum", label: "Min. belanja", align: "right", render: (r) => formatRupiah(Number(r.minimum) || 0) },
          { key: "expires", label: "Berlaku sampai", render: (r) => String(r.expires ?? "—") },
          { key: "savedBy", label: "Diklaim", align: "right", render: (r) => formatAngka(((r.savedBy as string[] | undefined) ?? []).length) },
          { key: "usedBy", label: "Dipakai", align: "right", render: (r) => formatAngka(((r.usedBy as string[] | undefined) ?? []).length) },
          { key: "storeId", label: "Pemilik", render: (r) => (r.storeId || r.merchantId ? namaToko(accounts, String(r.storeId || r.merchantId)) : "Platform") },
          {
            key: "status",
            label: "Status",
            render: (r) => {
              if (r.disabled === true) {
                return <span className="font-semibold text-[#DC2626]">Nonaktif</span>;
              }
              return (
                <span className={`font-semibold ${String(r.expires ?? "") >= hariIni ? "text-[#15803D]" : "text-[#DC2626]"}`}>
                  {String(r.expires ?? "") >= hariIni ? "Aktif" : "Kedaluwarsa"}
                </span>
              );
            },
          },
          {
            key: "aksi",
            label: "Aksi",
            render: (r) => (
              <button
                type="button"
                onClick={() => setToggleTarget(r)}
                className={
                  r.disabled === true
                    ? "rounded-lg border border-[#BBF7D0] bg-white px-3 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#F0FDF4]"
                    : "rounded-lg border border-[#FECACA] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2]"
                }
              >
                {r.disabled === true ? "Aktifkan" : "Nonaktifkan"}
              </button>
            ),
          },
        ]}
        rows={vouchers}
        searchFields={["code"]}
        searchPlaceholder="Cari kode voucher…"
        emptyTitle="Belum ada voucher"
        emptyMessage="Voucher platform dan toko akan muncul di sini."
      />

      <ConfirmDialog
        open={toggleTarget !== null}
        onOpenChange={(b) => { if (!b) setToggleTarget(null); }}
        title={
          toggleTarget?.disabled === true ? "Aktifkan voucher ini?" : "Nonaktifkan voucher ini?"
        }
        message={
          toggleTarget
            ? toggleTarget.disabled === true
              ? `Voucher ${String(toggleTarget.code ?? "")} bisa dipakai lagi oleh pembeli yang menyimpannya.`
              : `Voucher ${String(toggleTarget.code ?? "")} langsung tidak memberi diskon, termasuk untuk pembeli yang sudah menyimpannya.`
            : ""
        }
        confirmLabel={toggleTarget?.disabled === true ? "Ya, aktifkan" : "Ya, nonaktifkan"}
        tone={toggleTarget?.disabled === true ? "primary" : "danger"}
        loading={memprosesToggle}
        onConfirm={() => void alihkanNonaktif()}
      />
    </div>
  );
};
