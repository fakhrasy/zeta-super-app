/**
 * Export Excel (.xlsx) + PDF client-side untuk dashboard ZETA v2.6.19.
 *
 * Prinsip (sama seperti ExportButton CSV): yang diekspor HARUS sama
 * dengan yang tampil — pemanggil mengoper baris yang sudah terfilter
 * (tab + pencarian + filter tanggal/status aktif) beserta kolom yang
 * sama dengan tabel, termasuk format Rupiah yang sama persis.
 *
 * Library berat (xlsx, jsPDF) dimuat DINAMIS di sini, jadi tidak
 * masuk bundle aplikasi user `/` dan tidak masuk chunk utama
 * DashboardApp — hanya diunduh saat pengguna menekan tombol export.
 * Tidak ada endpoint backend baru; semua dari data bootstrap yang
 * sudah dimuat (scoping peran tetap berlaku karena datanya memang
 * sudah terfilter server).
 */
import type { ExportColumn } from "../components/dashboard/ExportButton";

export type KolomEkspor<T> = ExportColumn<T>;

/** Tanggal hari ini (WIB) sebagai YYYY-MM-DD — untuk nama file. */
export function tanggalWibHariIni(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Nama file tanpa ekstensi: `ZETA-<Dasar>-YYYY-MM-DD`. */
export function namaFileExport(dasar: string): string {
  const bersih = dasar
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9-]/g, "");
  return `ZETA-${bersih}-${tanggalWibHariIni()}`;
}

/** Nilai satu sel, memakai format kolom yang sama seperti CSV/tabel. */
export function nilaiSel<T>(baris: T, kolom: ExportColumn<T>): string {
  const mentah = (baris as Record<string, unknown>)[kolom.key as string];
  if (kolom.format) return kolom.format(mentah, baris);
  if (mentah === null || mentah === undefined) return "";
  if (typeof mentah === "object") return JSON.stringify(mentah);
  return String(mentah);
}

/** Matriks header + baris (dipakai xlsx dan PDF — satu sumber). */
export function matriksEkspor<T>(
  data: T[],
  columns: ExportColumn<T>[],
): string[][] {
  return [
    columns.map((c) => c.label),
    ...data.map((row) => columns.map((c) => nilaiSel(row, c))),
  ];
}

/** Bangun file .xlsx (SheetJS) — kembalikan byte siap unduh. */
export async function bangunXlsx<T>(
  data: T[],
  columns: ExportColumn<T>[],
  namaSheet = "Data",
): Promise<Uint8Array> {
  const XLSX = await import("xlsx");
  const matriks = matriksEkspor(data, columns);
  const ws = XLSX.utils.aoa_to_sheet(matriks);
  // Lebar kolom mengikuti isi terpanjang (dibatasi supaya rapi).
  ws["!cols"] = columns.map((_, i) => {
    const terpanjang = matriks.reduce(
      (m, r) => Math.max(m, String(r[i] ?? "").length),
      0,
    );
    return { wch: Math.min(48, Math.max(12, terpanjang + 2)) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, namaSheet.slice(0, 31));
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Uint8Array(out as ArrayBuffer);
}

export interface OpsiPdf {
  /** Judul di atas tabel (mis. "Pesanan — Admin"). */
  judul: string;
  /** Baris kecil di bawah judul (mis. "12 baris · diekspor 15 Nov 2026"). */
  subjudul?: string;
}

/** Bangun file PDF (jsPDF + autotable) — kembalikan byte siap unduh. */
export async function bangunPdf<T>(
  data: T[],
  columns: ExportColumn<T>[],
  opsi: OpsiPdf,
): Promise<Uint8Array> {
  const { jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const lebar = columns.length > 6;
  const doc = new jsPDF({
    orientation: lebar ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
    compress: false,
  });
  const tanggal = tanggalWibHariIni();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor("#0F172A");
  doc.text(opsi.judul, 40, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor("#64748B");
  doc.text(
    opsi.subjudul ?? `Diekspor ${tanggal} (WIB) · ZETA Dashboard`,
    40,
    58,
  );
  autoTable(doc, {
    head: [columns.map((c) => c.label)],
    body: data.map((row) => columns.map((c) => nilaiSel(row, c))),
    startY: 72,
    styles: { font: "helvetica", fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: "#0E6B4F", textColor: "#FFFFFF", fontStyle: "bold" },
    alternateRowStyles: { fillColor: "#FAF6EF" },
    margin: { left: 40, right: 40 },
    didDrawPage: (d) => {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor("#94A3B8");
      doc.text(
        `ZETA · ${tanggal} · halaman ${d.pageNumber}`,
        40,
        doc.internal.pageSize.getHeight() - 20,
      );
    },
  });
  return new Uint8Array(doc.output("arraybuffer"));
}

/** Unduh byte sebagai file (dipakai tombol export). */
export function unduhFile(bytes: Uint8Array, namaFile: string, tipe: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: tipe });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
