/**
 * LeaderboardCard — daftar peringkat (produk terlaris, driver terbaik,
 * merchant teratas). Peringkat dihitung pemanggil dari data asli;
 * daftar kosong → EmptyState.
 */
import React from "react";
import { Trophy } from "lucide-react";
import { AvatarCard } from "./AvatarCard";
import { EmptyState } from "./EmptyState";

export interface LeaderboardRow {
  id: string;
  name: string;
  /** Nilai yang diperingkatkan — sudah diformat (mis. "Rp1.200.000"). */
  value: string;
  subtitle?: string;
  avatarUrl?: string | null;
  initials?: string;
}

export interface LeaderboardCardProps {
  title: string;
  subtitle?: string;
  rows: LeaderboardRow[];
  emptyTitle?: string;
  emptyMessage?: string;
  onSelect?: (row: LeaderboardRow) => void;
  className?: string;
}

/* Medali 1–3: hijau aksen, hijau status, kuning status. */
const MEDALI: Record<number, string> = {
  1: "bg-[var(--dash-accent)] text-white",
  2: "bg-[#15803D] text-white", /* v2.6.20: #16A34A+putih hanya 3.3:1 */
  3: "bg-[#B45309] text-white", /* v2.6.20: #EAB308+putih hanya 1.92:1 */
};

export const LeaderboardCard: React.FC<LeaderboardCardProps> = ({
  title,
  subtitle,
  rows,
  emptyTitle = "Belum ada peringkat",
  emptyMessage,
  onSelect,
  className = "",
}) => (
  <section
    className={`rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] p-5 ${className}`}
    aria-label={title}
  >
    <h3 className="text-base font-semibold text-[var(--dash-text)]">{title}</h3>
    {subtitle ? (
      <p className="mt-0.5 text-sm text-[var(--dash-label)]">{subtitle}</p>
    ) : null}
    {rows.length === 0 ? (
      <EmptyState
        icon={Trophy}
        title={emptyTitle}
        message={emptyMessage}
        className="mt-4 border-none py-8"
      />
    ) : (
      <ol className="mt-3 divide-y divide-[var(--dash-border)]">
        {rows.map((row, i) => (
          <li key={row.id}>
            <button
              type="button"
              onClick={onSelect ? () => onSelect(row) : undefined}
              disabled={!onSelect}
              className={`flex w-full items-center gap-3 py-3 text-left ${
                onSelect ? "cursor-pointer hover:bg-[var(--dash-page)] rounded-lg px-2 -mx-2" : ""
              }`}
            >
              <span
                aria-label={`Peringkat ${i + 1}`}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  MEDALI[i + 1] ?? "bg-[var(--dash-page)] text-[var(--dash-label)]"
                }`}
              >
                {i + 1}
              </span>
              <AvatarCard
                name={row.name}
                avatarUrl={row.avatarUrl}
                initials={row.initials}
                subtitle={row.subtitle}
                className="min-w-0 flex-1"
              />
              <span className="shrink-0 text-sm font-bold text-[var(--dash-text)]">
                {row.value}
              </span>
            </button>
          </li>
        ))}
      </ol>
    )}
  </section>
);
