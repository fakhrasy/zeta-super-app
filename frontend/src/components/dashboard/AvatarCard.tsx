/**
 * AvatarCard — avatar bundar dengan inisial/foto + nama + subteks.
 * Dipakai di Sidebar, ProfileCard, LeaderboardCard, dan daftar chat.
 */
import React from "react";

export interface AvatarCardProps {
  name: string;
  avatarUrl?: string | null;
  /** Inisial (mis. "BS") — bila kosong, diambil dari nama. */
  initials?: string;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  /** Titik status kecil di pojok avatar ("online" hijau, "offline" abu). */
  status?: "online" | "offline";
  /** "dark" = teks putih (dipakai di Sidebar hijau gelap). */
  tone?: "light" | "dark";
  className?: string;
}

const SIZE: Record<NonNullable<AvatarCardProps["size"]>, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-14 w-14 text-lg",
};

export function inisialDariNama(name: string): string {
  const kata = name.trim().split(/\s+/).filter(Boolean);
  if (!kata.length) return "?";
  return (kata[0][0] + (kata[1]?.[0] ?? "")).toUpperCase();
}

export const AvatarCard: React.FC<AvatarCardProps> = ({
  name,
  avatarUrl,
  initials,
  subtitle,
  size = "md",
  status,
  tone = "light",
  className = "",
}) => {
  const teks = initials ?? inisialDariNama(name);
  const nameCls = tone === "dark" ? "text-white" : "text-[var(--dash-text)]";
  const subCls = tone === "dark" ? "text-white/70" : "text-[var(--dash-label)]";
  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      <span className="relative shrink-0">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt=""
            className={`${SIZE[size]} rounded-full object-cover ring-1 ring-[var(--dash-border)]`}
          />
        ) : (
          <span
            aria-hidden="true"
            className={`${SIZE[size]} flex items-center justify-center rounded-full bg-[var(--dash-accent)] font-bold text-white`}
          >
            {teks}
          </span>
        )}
        {status ? (
          <span
            aria-label={status === "online" ? "Online" : "Offline"}
            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-[var(--dash-card)] ${
              status === "online" ? "bg-[#16A34A]" : "bg-[#9CA3AF]"
            }`}
          />
        ) : null}
      </span>
      <span className="min-w-0 text-left">
        <span className={`block truncate text-sm font-semibold ${nameCls}`}>
          {name}
        </span>
        {subtitle ? (
          <span className={`block truncate text-xs ${subCls}`}>
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
};
