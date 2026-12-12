/**
 * ConfirmDialog — dialog konfirmasi (mis. batalkan pesanan, setujui
 * penarikan). Dibangun di atas Astryx Dialog (fokus ke judul saat
 * dibuka, Escape/backdrop menutup, aria-labelledby).
 */
import React from "react";
import { Dialog } from "@astryxdesign/core/Dialog";
import { DialogHeader } from "@astryxdesign/core/Dialog";
import { Button } from "@astryxdesign/core/Button";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Penjelasan singkat tentang akibat tindakan. */
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" = tombol konfirmasi merah (tindakan merugikan). */
  tone?: "primary" | "danger";
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel = "Ya, lanjutkan",
  cancelLabel = "Batal",
  tone = "primary",
  onConfirm,
  loading = false,
  children,
}) => (
  <Dialog isOpen={open} onOpenChange={onOpenChange} width={420} purpose="form">
    <DialogHeader title={title} />
    <div className="px-5 pb-2">
      {message ? (
        <p className="text-sm leading-relaxed text-[var(--dash-text)]">{message}</p>
      ) : null}
      {children}
    </div>
    <div className="flex justify-end gap-2 px-5 pb-5 pt-3">
      <Button
        label={cancelLabel}
        variant="secondary"
        onClick={() => onOpenChange(false)}
      />
      <Button
        label={confirmLabel}
        variant={tone === "danger" ? "destructive" : "primary"}
        isLoading={loading}
        clickAction={async () => {
          await onConfirm();
          onOpenChange(false);
        }}
      />
    </div>
  </Dialog>
);
