/**
 * StatusBadge — lencana status dengan warna + teks (desain §4.1).
 * Warna status SAMA di ketiga dashboard: hijau lunas/selesai,
 * kuning menunggu, merah bermasalah, abu belum bayar/draft.
 * Warna selalu dipasangkan dengan teks, jangan hanya warna saja.
 */
import React from "react";

export type StatusTone = "ok" | "wait" | "bad" | "draft" | "info";

const TONE_CLASS: Record<StatusTone, string> = {
  ok: "bg-[#16A34A]/10 text-[#15803D] ring-[#16A34A]/30",
  wait: "bg-[#EAB308]/15 text-[#854D0E] ring-[#EAB308]/40",
  bad: "bg-[#DC2626]/10 text-[#B91C1C] ring-[#DC2626]/30",
  draft: "bg-[#9CA3AF]/15 text-[#4B5563] ring-[#9CA3AF]/40",
  info: "bg-[var(--dash-accent)]/10 text-[var(--dash-accent)] ring-[var(--dash-accent)]/30",
};

/** Label + tone untuk status order (API-CONTRACT §1g). */
const ORDER_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: "Menunggu bayar", tone: "wait" },
  kitchen_preparing: { label: "Disiapkan", tone: "wait" },
  food_ready: { label: "Siap diambil", tone: "wait" },
  seller_confirmed: { label: "Dikonfirmasi", tone: "wait" },
  packed: { label: "Dikemas", tone: "wait" },
  driver_assigned: { label: "Driver ditugaskan", tone: "info" },
  driver_arrived: { label: "Driver tiba", tone: "info" },
  in_transit: { label: "Diantar", tone: "info" },
  completed: { label: "Selesai", tone: "ok" },
  cancelled: { label: "Dibatalkan", tone: "bad" },
};

/** Label + tone untuk status pembayaran & escrow. */
const MONEY_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  paid: { label: "Lunas", tone: "ok" },
  cod: { label: "COD", tone: "wait" },
  held: { label: "Ditahan", tone: "wait" },
  released: { label: "Diteruskan", tone: "ok" },
  refunded: { label: "Dikembalikan", tone: "bad" },
  none: { label: "Tidak ditahan", tone: "draft" },
  approved: { label: "Disetujui", tone: "ok" },
  rejected: { label: "Ditolak", tone: "bad" },
  open: { label: "Terbuka", tone: "bad" },
  in_progress: { label: "Diproses", tone: "wait" },
  resolved: { label: "Selesai", tone: "ok" },
  aktif: { label: "Aktif", tone: "ok" },
  ditangguhkan: { label: "Ditangguhkan", tone: "wait" },
  diblokir: { label: "Diblokir", tone: "bad" },
  online: { label: "Online", tone: "ok" },
  offline: { label: "Offline", tone: "draft" },
  pending_verification: { label: "Menunggu verifikasi", tone: "wait" },
  verified: { label: "Terverifikasi", tone: "ok" },
};

function humanize(raw: string): string {
  return raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface StatusBadgeProps {
  /** Nilai status mentah (mis. "in_transit", "paid"). */
  status: string;
  /** Label tampilan — bila kosong, diambil dari peta status. */
  label?: string;
  /** Tone paksa — bila kosong, diambil dari peta status. */
  tone?: StatusTone;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  tone,
  className = "",
}) => {
  const meta = ORDER_STATUS[status] ?? MONEY_STATUS[status];
  const text = label ?? meta?.label ?? humanize(status);
  const t = tone ?? meta?.tone ?? "draft";
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${TONE_CLASS[t]} ${className}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
      />
      {text}
    </span>
  );
};
