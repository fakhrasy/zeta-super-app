/**
 * Penarikan saldo ke bank (Fase 4) — sub-rute /penghasilan/penarikan.
 *
 * Alur server (API-CONTRACT B.6): pengajuan (pending) -> admin menyetujui
 * (saldo berkurang TEPAT SEKALI di sini) -> completed; pending ->
 * rejected tanpa potongan. Dashboard TIDAK mengurangi saldo dari client.
 * Rekening diambil server dari profil — hanya 4 digit terakhir yang
 * tampil di sini.
 */
import React, { useState } from "react";
import { Banknote } from "lucide-react";
import { AlertBanner } from "../../../components/dashboard/AlertBanner";
import { EmptyState } from "../../../components/dashboard/EmptyState";
import { StatusBadge } from "../../../components/dashboard/StatusBadge";
import { useToast } from "../../../components/dashboard/Toast";
import { formatRupiah, formatTanggalJam } from "../../format";
import {
  DRIVER_BASE,
  buatRecord,
  idBaru,
  settingNumber,
  useDriver,
} from "./helpers";

const LABEL_STATUS: Record<string, { label: string; tone: "ok" | "wait" | "bad" | "draft" }> = {
  pending: { label: "Menunggu keputusan admin", tone: "wait" },
  approved: { label: "Disetujui — saldo berkurang", tone: "ok" },
  completed: { label: "Selesai — dana dikirim", tone: "ok" },
  rejected: { label: "Ditolak", tone: "bad" },
};

export const PenarikanScreen: React.FC = () => {
  const d = useDriver();
  const toast = useToast();
  const [jumlah, setJumlah] = useState("");
  const [sibuk, setSibuk] = useState(false);

  const saldo = Number(d.user.zetaPayBalance ?? 0);
  const minTarik = settingNumber(d.settings, "withdrawalMinAmount", 50000);
  const biaya = settingNumber(d.settings, "withdrawalFee", 0);
  const adaRekening = Boolean(d.user.bankName && d.user.bankAccountLast4);

  const ajukan = async () => {
    const n = Number(jumlah.replace(/\D/g, ""));
    if (!adaRekening) {
      toast.error("Isi rekening bank di Profil & Kendaraan dulu.");
      return;
    }
    if (!Number.isFinite(n) || n < minTarik) {
      toast.error(`Minimal penarikan ${formatRupiah(minTarik)}.`);
      return;
    }
    if (n <= biaya) {
      toast.error("Jumlah penarikan harus lebih besar dari biaya admin.");
      return;
    }
    if (n > saldo) {
      toast.error("Saldo tidak mencukupi.");
      return;
    }
    setSibuk(true);
    try {
      const ok = await buatRecord(
        d,
        "zeta-withdrawals-v1",
        { id: idBaru("wd"), userId: d.user.id, amount: n },
        "Pengajuan penarikan terkirim — menunggu keputusan admin.",
        toast,
      );
      if (ok) setJumlah("");
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="space-y-4">
      <AlertBanner
        tone="info"
        title="Saldo berkurang saat admin menyetujui"
        message="Pengajuan ini belum mengurangi saldo. Saldo berkurang tepat sekali saat admin menyetujui; bila ditolak, tidak ada potongan."
      />

      {/* Form pengajuan */}
      <section
        aria-label="Ajukan penarikan"
        className="rounded-xl border border-[#E5E7EB] bg-white p-5"
      >
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Ajukan penarikan
        </h2>
        <p className="mt-1 text-sm text-[var(--dash-label)]">
          Saldo saat ini:{" "}
          <strong className="text-[#1A1A1A]">{formatRupiah(saldo)}</strong>
        </p>
        {adaRekening ? (
          <p className="mt-1 text-sm text-[var(--dash-label)]">
            Rekening tujuan: {d.user.bankName} ·{" "}
            {d.user.bankAccountHolder ?? ""} · ••••{d.user.bankAccountLast4}
          </p>
        ) : (
          <EmptyState
            icon={Banknote}
            title="Rekening bank belum diisi"
            message="Isi rekening bank di Profil & Kendaraan sebelum mengajukan penarikan."
            actionLabel="Buka Profil & Kendaraan"
            onAction={() => d.navigate(`${DRIVER_BASE}/profil`)}
            className="mt-3 border-none py-6"
          />
        )}
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ajukan();
          }}
        >
          <label className="block text-sm">
            <span className="font-medium text-[#1A1A1A]">Jumlah penarikan (Rp)</span>
            <input
              type="text"
              inputMode="numeric"
              value={jumlah}
              onChange={(e) => setJumlah(e.target.value)}
              placeholder={`Minimal ${formatRupiah(minTarik)}`}
              className="mt-1 min-h-14 w-full rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm outline-none placeholder:text-[var(--dash-label)] focus:border-[var(--dash-accent)] focus:ring-2 focus:ring-[var(--dash-accent)]/20"
            />
          </label>
          <p className="text-sm text-[var(--dash-label)]">
            Biaya admin: {formatRupiah(biaya)} · yang diterima:{" "}
            {formatRupiah(
              Math.max(0, (Number(jumlah.replace(/\D/g, "")) || 0) - biaya),
            )}
          </p>
          <button
            type="submit"
            disabled={sibuk || !adaRekening}
            className="min-h-14 w-full rounded-xl bg-[var(--dash-accent)] text-base font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-40"
          >
            Ajukan penarikan
          </button>
        </form>
      </section>

      {/* Riwayat penarikan */}
      <section aria-label="Riwayat penarikan">
        <h2 className="text-base font-semibold text-[#1A1A1A]">
          Riwayat penarikan
        </h2>
        {d.withdrawals.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title="Belum ada pengajuan penarikan"
            message="Pengajuan, status keputusan admin, dan riwayat penarikan Anda akan tampil di sini."
            className="mt-2"
          />
        ) : (
          <ul className="mt-2 space-y-2">
            {d.withdrawals.map((w) => {
              const meta = LABEL_STATUS[String(w.status ?? "pending")] ?? {
                label: String(w.status ?? ""),
                tone: "draft" as const,
              };
              return (
                <li
                  key={String(w.id)}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-bold text-[#1A1A1A]">
                      {formatRupiah(Number(w.amount ?? 0))}
                    </p>
                    <StatusBadge status={String(w.status ?? "pending")} label={meta.label} tone={meta.tone} />
                  </div>
                  <p className="mt-1 text-sm text-[var(--dash-label)]">
                    {w.bankName ? `${String(w.bankName)} · ••••${String(w.bankAccountLast4 ?? "")}` : ""}
                    {w.fee ? ` · biaya ${formatRupiah(Number(w.fee))}` : " · tanpa biaya admin"}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--dash-label)]">
                    Diajukan {w.createdAt ? formatTanggalJam(w.createdAt) : "—"}
                    {w.decidedAt ? ` · diputuskan ${formatTanggalJam(w.decidedAt)}` : ""}
                  </p>
                  {w.note ? (
                    <p className="mt-1 text-sm text-[#1A1A1A]">
                      Catatan admin: {String(w.note)}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
