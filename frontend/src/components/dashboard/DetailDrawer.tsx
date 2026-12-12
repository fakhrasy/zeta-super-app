/**
 * DetailDrawer — panel detail yang meluncur dari kanan (dipakai saat
 * baris DataTable diklik). Menutup lewat Escape, tombol tutup, atau
 * klik backdrop. Fokus dikunci di dalam panel selama terbuka
 * (memakai ulang utils/useDialogFocus dari aplikasi user).
 */
import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "../../utils/useDialogFocus";

export interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Aksi di header (mis. tombol status). */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Lebar panel (px) di desktop; di HP selalu selebar layar. */
  width?: number;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  actions,
  children,
  width = 420,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, onClose, title);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Tutup panel detail"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-black/40"
      />
      <div
        ref={panelRef}
        className="absolute right-0 top-0 flex h-full w-full flex-col bg-[var(--dash-card)] shadow-xl sm:max-w-[420px]"
        style={{ maxWidth: width }}
      >
        <header className="flex items-start justify-between gap-3 border-b border-[var(--dash-border)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[var(--dash-text)]">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 truncate text-sm text-[var(--dash-label)]">
                {subtitle}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <button
              type="button"
              aria-label="Tutup"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--dash-label)] hover:bg-[var(--dash-page)] hover:text-[var(--dash-text)]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
};
