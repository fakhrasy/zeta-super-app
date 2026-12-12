/**
 * EmptyState & LoadingState — keadaan kosong dan memuat (desain §4.5).
 * Data kosong TIDAK PERNAH ditampilkan sebagai angka 0 yang menyesatkan:
 * tampilkan ikon + pesan + tombol aksi yang relevan.
 */
import React from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

export interface EmptyStateProps {
  icon?: LucideIcon;
  /** Judul singkat, mis. "Belum ada pesanan hari ini". */
  title: string;
  /** Penjelasan satu kalimat (opsional). */
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  message,
  actionLabel,
  onAction,
  className = "",
}) => (
  <div
    className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--dash-border)] bg-[var(--dash-card)] px-6 py-10 text-center ${className}`}
    role="status"
  >
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--dash-page)] text-[var(--dash-accent)]">
      <Icon className="h-6 w-6" aria-hidden="true" />
    </span>
    <p className="mt-4 text-base font-semibold text-[var(--dash-text)]">{title}</p>
    {message ? (
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-[var(--dash-label)]">
        {message}
      </p>
    ) : null}
    {actionLabel && onAction ? (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-lg bg-[var(--dash-accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)]"
      >
        {actionLabel}
      </button>
    ) : null}
  </div>
);
