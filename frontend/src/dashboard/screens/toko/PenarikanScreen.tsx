/**
 * Penarikan saldo ke bank — Fase 4.
 * Rekening bank di profil (hanya 4 digit terakhir yang tampil — nomor
 * lengkap tidak pernah dikembalikan server). Pengajuan → status →
 * riwayat. Minimal & biaya dibaca dari settings. Saldo berkurang saat
 * admin menyetujui — dashboard tidak pernah mengurangi saldo sendiri.
 */
import React, { useState } from "react";
import { Landmark } from "lucide-react";
import { DataTable } from "../../../components/dashboard/DataTable";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import {
  buatRecord,
  idBaru,
  settingNumber,
  ubahProfilToko,
  useToko,
} from "./helpers";

export const PenarikanScreen: React.FC = () => {
  const toko = useToko();
  const toast = useToast();
  const [jumlah, setJumlah] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [bankNama, setBankNama] = useState("");
  const [bankPemegang, setBankPemegang] = useState("");
  const [bankNomor, setBankNomor] = useState("");
  const [simpanBankSibuk, setSimpanBankSibuk] = useState(false);

  const minTarik = settingNumber(toko.settings, "withdrawalMinAmount", 50000);
  const fee = settingNumber(toko.settings, "withdrawalFee", 0);
  const saldo = Number(toko.user.zetaPayBalance ?? 0);
  const adaRekening = Boolean(toko.user.bankName && toko.user.bankAccountLast4);
  const pending = toko.withdrawals.filter((w) => w.status === "pending");

  const ajukan = async () => {
    const amount = Number(jumlah);
    if (!Number.isInteger(amount) || amount <= 0) {
      toast.error("Jumlah penarikan harus bilangan bulat lebih dari 0.");
      return;
    }
    if (amount < minTarik) {
      toast.error(`Minimal penarikan ${formatRupiah(minTarik)}.`);
      return;
    }
    if (amount <= fee) {
      toast.error("Jumlah penarikan harus lebih besar dari biaya admin.");
      return;
    }
    if (amount > saldo) {
      toast.error("Saldo tidak mencukupi.");
      return;
    }
    if (!adaRekening) {
      toast.error("Isi rekening bank di profil dulu.");
      return;
    }
    setSibuk(true);
    const ok = await buatRecord(
      toko,
      "zeta-withdrawals-v1",
      { id: idBaru("wd"), userId: toko.user.id, amount },
      "Pengajuan penarikan terkirim — menunggu persetujuan admin.",
      toast,
    );
    setSibuk(false);
    if (ok) setJumlah("");
  };

  const simpanBank = async () => {
    if (!bankNama.trim() || !bankNomor.trim()) {
      toast.error("Nama bank dan nomor rekening wajib diisi.");
      return;
    }
    setSimpanBankSibuk(true);
    const ok = await ubahProfilToko(
      toko,
      {
        bankName: bankNama.trim(),
        bankAccountHolder: bankPemegang.trim() || toko.user.name,
        bankAccountNumber: bankNomor.replace(/\s/g, ""),
      },
      "Rekening bank tersimpan.",
      toast,
    );
    setSimpanBankSibuk(false);
    if (ok) {
      setBankNama("");
      setBankPemegang("");
      setBankNomor("");
    }
  };

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Cara kerja penarikan"
        message={`Minimal penarikan ${formatRupiah(minTarik)}, biaya admin ${formatRupiah(fee)}. Saldo BELUM berkurang saat mengajukan — saldo berkurang tepat sekali saat admin menyetujui. Transfer bank nyata dilakukan manual di luar sistem.`}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#1A1A1A]">
            <Landmark className="h-5 w-5 text-[var(--dash-accent)]" aria-hidden="true" /> Rekening bank
          </h3>
          {adaRekening ? (
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-[var(--dash-label)]">Bank</dt>
                <dd className="font-medium">{toko.user.bankName}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-[var(--dash-label)]">Pemegang</dt>
                <dd className="font-medium">{toko.user.bankAccountHolder ?? "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-[var(--dash-label)]">Nomor</dt>
                <dd className="font-medium">•••• {toko.user.bankAccountLast4}</dd>
              </div>
            </dl>
          ) : (
            <EmptyState
              icon={Landmark}
              title="Belum ada rekening bank"
              message="Isi rekening di bawah ini sebelum mengajukan penarikan. Nomor lengkap tidak pernah ditampilkan kembali."
              className="mt-3 border-none py-6"
            />
          )}
          <div className="mt-4 space-y-2">
            <input
              type="text"
              value={bankNama}
              onChange={(e) => setBankNama(e.target.value)}
              placeholder="Nama bank (mis. BCA)"
              aria-label="Nama bank"
              className="min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
            <input
              type="text"
              value={bankPemegang}
              onChange={(e) => setBankPemegang(e.target.value)}
              placeholder="Nama pemegang rekening"
              aria-label="Nama pemegang rekening"
              className="min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={bankNomor}
              onChange={(e) => setBankNomor(e.target.value)}
              placeholder="Nomor rekening"
              aria-label="Nomor rekening"
              className="min-h-11 w-full rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
            <button
              type="button"
              disabled={simpanBankSibuk}
              onClick={() => void simpanBank()}
              className="min-h-11 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
            >
              {simpanBankSibuk ? "Menyimpan…" : "Simpan rekening"}
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7EB] bg-white p-5">
          <h3 className="text-base font-semibold text-[#1A1A1A]">Ajukan penarikan</h3>
          <p className="mt-1 text-sm text-[var(--dash-label)]">
            Saldo saat ini: <span className="font-bold text-[#1A1A1A]">{formatRupiah(saldo)}</span>
            {pending.length > 0 ? ` · ${pending.length} pengajuan menunggu persetujuan` : ""}
          </p>
          <div className="mt-4 flex gap-2">
            <input
              type="number"
              min={minTarik}
              step={1000}
              value={jumlah}
              onChange={(e) => setJumlah(e.target.value)}
              placeholder={`Minimal ${formatRupiah(minTarik)}`}
              aria-label="Jumlah penarikan"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#E5E7EB] px-3 py-2.5 text-sm outline-none focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
            <button
              type="button"
              disabled={sibuk || !adaRekening}
              onClick={() => void ajukan()}
              className="min-h-11 shrink-0 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
            >
              {sibuk ? "Mengajukan…" : "Ajukan"}
            </button>
          </div>
          <p className="mt-2 text-xs text-[var(--dash-label)]">
            Yang diterima: {jumlah ? formatRupiah(Math.max(0, Number(jumlah) - fee)) : "—"} (jumlah −
            biaya {formatRupiah(fee)}). Penarikan tidak mengubah payout pesanan mana pun.
          </p>
        </section>
      </div>

      <section>
        <h3 className="mb-2 text-base font-semibold text-[#1A1A1A]">Riwayat penarikan</h3>
        <DataTable
          columns={[
            { key: "createdAt", label: "Diajukan", render: (r) => formatTanggalJam(r.createdAt) },
            { key: "amount", label: "Jumlah", align: "right", render: (r) => formatRupiah(Number(r.amount ?? 0)) },
            { key: "fee", label: "Biaya", align: "right", render: (r) => formatRupiah(Number(r.fee ?? 0)) },
            {
              key: "bank",
              label: "Tujuan",
              render: (r) => `${String(r.bankName ?? "")} •••• ${String(r.bankAccountLast4 ?? "")}`,
            },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <StatusBadge
                  status={String(r.status ?? "pending")}
                  label={
                    r.status === "pending"
                      ? "Menunggu persetujuan"
                      : r.status === "approved"
                        ? "Disetujui (saldo terpotong)"
                        : r.status === "completed"
                          ? "Dana dikirim"
                          : r.status === "rejected"
                            ? "Ditolak"
                            : String(r.status)
                  }
                />
              ),
            },
            { key: "deducted", label: "Saldo terpotong", render: (r) => (r.deducted ? "Ya" : "Belum") },
          ]}
          rows={toko.withdrawals as Array<Record<string, unknown> & { id: string }>}
          searchFields={["bankName", "status"]}
          emptyTitle="Belum ada pengajuan penarikan"
          emptyMessage="Pengajuan penarikan saldo akan tercatat di sini."
        />
      </section>
    </div>
  );
};
