/**
 * ExportXlsxPdfButtons — tombol Excel (.xlsx) + PDF di samping ExportButton
 * CSV. Gaya Zeta Hijau: Excel tombol hijau solid, PDF tombol putih teks hijau.
 * Data + kolom yang diterima HARUS baris yang sedang tampil (sudah
 * terfilter) — komponen ini tidak menyaring apa pun sendiri.
 * Library xlsx/jsPDF dimuat dinamis lewat dashboard/export.ts.
 */
import React, { useState } from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import { useToast } from "./Toast";
import type { ExportColumn } from "./ExportButton";
import {
  bangunPdf,
  bangunXlsx,
  namaFileExport,
  tanggalWibHariIni,
  unduhFile,
} from "../../dashboard/export";

export interface ExportXlsxPdfButtonsProps<T> {
  /** Baris yang sedang tampil (sudah mengikuti filter/pencarian aktif). */
  data: T[];
  columns: ExportColumn<T>[];
  /** Dasar nama file, mis. "Pesanan" → ZETA-Pesanan-YYYY-MM-DD.xlsx. */
  fileBase: string;
  /** Judul yang tercetak di atas tabel PDF. */
  judulPdf: string;
  disabled?: boolean;
  className?: string;
}

export function ExportXlsxPdfButtons<T>({
  data,
  columns,
  fileBase,
  judulPdf,
  disabled = false,
  className = "",
}: ExportXlsxPdfButtonsProps<T>) {
  const toast = useToast();
  const [sibuk, setSibuk] = useState<"xlsx" | "pdf" | null>(null);
  const kosong = data.length === 0;
  const nonaktif = disabled || kosong || sibuk !== null;
  const dasar = namaFileExport(fileBase);

  const eksporXlsx = async () => {
    if (nonaktif) return;
    setSibuk("xlsx");
    try {
      const bytes = await bangunXlsx(data, columns);
      unduhFile(
        bytes,
        `${dasar}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      toast.success(`Excel terunduh: ${data.length} baris.`);
    } catch {
      toast.error("Excel gagal dibuat — coba lagi.");
    } finally {
      setSibuk(null);
    }
  };

  const eksporPdf = async () => {
    if (nonaktif) return;
    setSibuk("pdf");
    try {
      const bytes = await bangunPdf(data, columns, {
        judul: judulPdf,
        subjudul: `${data.length} baris · diekspor ${tanggalWibHariIni()} (WIB) · ZETA Dashboard`,
      });
      unduhFile(bytes, `${dasar}.pdf`, "application/pdf");
      toast.success(`PDF terunduh: ${data.length} baris.`);
    } catch {
      toast.error("PDF gagal dibuat — coba lagi.");
    } finally {
      setSibuk(null);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => void eksporXlsx()}
        disabled={nonaktif}
        className="flex min-h-10 items-center gap-2 rounded-lg bg-[var(--dash-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--dash-accent-hover)] disabled:opacity-50"
      >
        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
        {sibuk === "xlsx" ? "Menyiapkan…" : "Excel (.xlsx)"}
      </button>
      <button
        type="button"
        onClick={() => void eksporPdf()}
        disabled={nonaktif}
        className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--dash-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--dash-accent)] transition-colors hover:bg-[var(--dash-page)] disabled:opacity-50"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        {sibuk === "pdf" ? "Menyiapkan…" : "PDF"}
      </button>
    </div>
  );
}
