/**
 * AlertBanner — spanduk peringatan di atas konten (mis. "Audit hanya
 * menampilkan 50 event terbaru", "Pesanan belum lunas kedaluwarsa
 * 30 menit"). Keterbatasan sistem harus ditampilkan jujur di UI
 * (API-CONTRACT §6.7), bukan disembunyikan.
 *
 * WARNA TEKS (v2.6.20, perbaikan kontras): judul + pesan memakai warna
 * GELAP eksplisit per tone di <p>-nya sendiri — JANGAN mengandalkan
 * warna warisan dari kotak. Reset/prose Astryx (`:where(p)`) menimpa
 * warna warisan dengan --color-text-primary, dan token itu memakai
 * light-dark() sehingga di perangkat dark-mode teks banner jadi PUTIH
 * di atas latar muda (tidak terbaca; laporan fakhri 11:14 WIB dari
 * halaman SLA). Kelas text-* eksplisit di <p> mengunci warna gelap
 * di kedua skema. Pasangan tone: info #0A4A36, warning #854D0E,
 * error #B91C1C — semuanya ≥ 4.5:1 di atas latar mudanya.
 */
import React from "react";
import { AlertTriangle, Info, XCircle, X } from "lucide-react";

export type AlertTone = "info" | "warning" | "error";

const TONE: Record<
  AlertTone,
  { box: string; text: string; icon: React.ReactNode; label: string }
> = {
  info: {
    box: "border-[var(--dash-accent)]/30 bg-[var(--dash-accent)]/5 text-[var(--dash-accent)]",
    text: "text-[#0A4A36]",
    icon: <Info className="h-5 w-5 shrink-0" aria-hidden="true" />,
    label: "Info",
  },
  warning: {
    box: "border-[#EAB308]/40 bg-[#EAB308]/10 text-[#854D0E]",
    text: "text-[#854D0E]",
    icon: <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />,
    label: "Perhatian",
  },
  error: {
    box: "border-[#DC2626]/30 bg-[#DC2626]/5 text-[#B91C1C]",
    text: "text-[#B91C1C]",
    icon: <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />,
    label: "Bermasalah",
  },
};

export interface AlertBannerProps {
  tone?: AlertTone;
  title?: string;
  message: string;
  onClose?: () => void;
  className?: string;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  tone = "info",
  title,
  message,
  onClose,
  className = "",
}) => {
  const t = TONE[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${t.box} ${className}`}
    >
      {t.icon}
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold ${t.text}`}>
          {title ?? t.label}
        </p>
        <p className={`mt-0.5 text-sm leading-relaxed opacity-90 ${t.text}`}>{message}</p>
      </div>
      {onClose ? (
        <button
          type="button"
          aria-label="Tutup peringatan"
          onClick={onClose}
          className="shrink-0 rounded-full p-1 hover:bg-black/5"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};
