/**
 * ProgressBar — meter target vs realisasi (Fase 4: target GMV/omzet/
 * order driver). Target yang BELUM DIATUR (null) TIDAK BOLEH dirender
 * sebagai meter 0 — pemanggil wajib memakai EmptyState; komponen ini
 * hanya menerima target angka yang sudah ada.
 */
import React from "react";
import { formatAngka } from "../../dashboard/format";

export interface ProgressBarProps {
  /** Nilai realisasi (mis. GMV bulan ini, Rp). */
  value: number;
  /** Nilai target (wajib angka; null = belum diatur → jangan render). */
  target: number;
  /** Format angka (default: angka titik ribuan). */
  formatValue?: (v: number) => string;
  label?: string;
  /** Warna bar: "brand" hijau Zeta | "accent" hijau status. */
  tone?: "brand" | "accent";
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  target,
  formatValue = formatAngka,
  label,
  tone = "brand",
  className = "",
}) => {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const sisa = Math.max(0, target - value);
  return (
    <div className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        {label ? (
          <p className="text-sm font-medium text-[var(--dash-text)]">{label}</p>
        ) : null}
        <p className="text-sm text-[var(--dash-label)]">
          <span className="font-semibold text-[var(--dash-text)]">
            {formatValue(value)}
          </span>
          {" dari "}
          {formatValue(target)}
          {` (${pct}%)`}
        </p>
      </div>
      <div
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--dash-border)]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Pencapaian target"}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${
            tone === "accent" ? "bg-[#16A34A]" : "bg-[var(--dash-accent)]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {sisa > 0 ? (
        <p className="mt-1.5 text-xs text-[var(--dash-label)]">
          Sisa {formatValue(sisa)} lagi menuju target
        </p>
      ) : (
        <p className="mt-1.5 text-xs font-semibold text-[var(--dash-accent)]">
          Target tercapai
        </p>
      )}
    </div>
  );
};
