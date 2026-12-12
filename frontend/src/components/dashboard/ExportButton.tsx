/**
 * ExportButton — unduh CSV dari array data (desain gerbang Fase 3:
 * ekspor CSV isinya harus cocok dengan data). Tombol Astryx Button
 * + pembuat CSV murni (tanpa dependency baru).
 *
 * Kolom: [{key, label}] — nilai diambil dari record; nilai null
 * jadi string kosong; koma/kutip/baris baru di-escape sesuai RFC 4180.
 * Nama file default: "zeta-<label>-YYYY-MM-DD.csv".
 */
import React, { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Download } from "lucide-react";

export interface ExportColumn<T> {
  key: keyof T | string;
  label: string;
  /** Format nilai sebelum ditulis (mis. formatRupiah). */
  format?: (value: any, row: T) => string;
}

export interface ExportButtonProps<T> {
  data: T[];
  columns: ExportColumn<T>[];
  /** Nama file tanpa ekstensi; tanggal ditambah otomatis bila kosong. */
  fileName?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

function nilaiCsv(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function escapeCsv(s: string): string {
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function bangunCsv<T>(data: T[], columns: ExportColumn<T>[]): string {
  const header = columns.map((c) => escapeCsv(c.label)).join(",");
  const lines = data.map((row) =>
    columns
      .map((c) => {
        const raw = (row as Record<string, any>)[c.key as string];
        const v = c.format ? c.format(raw, row) : nilaiCsv(raw);
        return escapeCsv(v);
      })
      .join(","),
  );
  return ["\ufeff" + header, ...lines].join("\r\n");
}

export function ExportButton<T>({
  data,
  columns,
  fileName = "zeta-ekspor",
  label = "Ekspor CSV",
  disabled = false,
  className = "",
}: ExportButtonProps<T>) {
  const [baruSaja, setBaruSaja] = useState(false);
  const kosong = data.length === 0;
  const unduh = () => {
    if (kosong) return;
    const csv = bangunCsv(data, columns);
    const tanggal = new Date().toISOString().slice(0, 10);
    const nama = fileName.endsWith(".csv")
      ? fileName
      : `${fileName}-${tanggal}.csv`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBaruSaja(true);
    window.setTimeout(() => setBaruSaja(false), 2000);
  };
  return (
    <span className={className}>
      <Button
        label={baruSaja ? "Terunduh" : label}
        variant="secondary"
        icon={<Download className="h-4 w-4" aria-hidden="true" />}
        isDisabled={disabled || kosong}
        onClick={unduh}
      />
    </span>
  );
}
