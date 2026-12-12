/**
 * KpiCard — kartu angka ringkasan (desain §4.2, §4.5).
 * Label abu, angka besar, subteks, ikon, dan waktu pembaruan kecil
 * ("diperbarui HH:MM") untuk angka yang berubah-ubah.
 *
 * TIDAK PERNAH menampilkan angka dummy: `value` sudah diformat oleh
 * pemanggil dari data asli. Bila datanya belum tersedia sama sekali,
 * isi `empty` — kartu menampilkan EmptyState, bukan nol.
 */
import React from "react";
import type { LucideIcon } from "lucide-react";
import { formatDiperbarui } from "../../dashboard/format";

export interface KpiCardProps {
  /** Label abu di atas angka (sentence case). */
  label: string;
  /** Angka yang sudah diformat (mis. "Rp1.868.000", "12"). */
  value: string;
  /** Subteks di bawah angka (mis. "dari 8 pesanan"). */
  subtext?: string;
  icon?: LucideIcon;
  /** Waktu pembaruan terakhir — tampil "diperbarui HH:MM". */
  updatedAt?: unknown;
  /** Warna aksen ikon: "brand" (hijau) | "accent" (abu) | "bad" (merah). */
  tone?: "brand" | "accent" | "bad";
  /** Bila data belum tersedia: tampilkan pesan kosong, bukan angka. */
  empty?: { message: string; actionLabel?: string; onAction?: () => void };
  onClick?: () => void;
}

/* Chip ikon ala Zeta Hijau: kotak abu muda membulat, ikon hijau/abu/merah. */
const TONE_ICON: Record<NonNullable<KpiCardProps["tone"]>, string> = {
  brand: "bg-[var(--dash-page)] text-[var(--dash-accent)]",
  accent: "bg-[var(--dash-page)] text-[var(--dash-muted)]",
  bad: "bg-[#DC2626]/10 text-[#DC2626]",
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  updatedAt,
  tone = "brand",
  empty,
  onClick,
}) => {
  const diperbarui = updatedAt ? formatDiperbarui(updatedAt) : "";
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-[var(--dash-label)]">{label}</p>
        {Icon ? (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${TONE_ICON[tone]}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      {empty ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dash-label)]">
          {empty.message}
        </p>
      ) : (
        <p className="mt-2 text-3xl font-bold leading-none tracking-tight text-[var(--dash-text)]">
          {value}
        </p>
      )}
      {empty?.actionLabel && empty.onAction ? (
        <button
          type="button"
          onClick={empty.onAction}
          className="mt-3 text-sm font-semibold text-[var(--dash-accent)] hover:underline"
        >
          {empty.actionLabel}
        </button>
      ) : null}
      {subtext && !empty ? (
        <p className="mt-2 text-sm text-[var(--dash-label)]">{subtext}</p>
      ) : null}
      {diperbarui ? (
        <p className="mt-1.5 text-xs text-[var(--dash-label)]">{diperbarui}</p>
      ) : null}
    </>
  );
  const cls =
    "rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 shadow-[0_1px_2px_rgba(26,26,26,0.04)]";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${cls} w-full text-left transition-shadow hover:shadow-md`}>
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
};
