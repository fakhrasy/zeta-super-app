/**
 * Format tampilan data dashboard — desain §4.5 + API-CONTRACT §6.6.
 *
 * Rupiah: selalu `Rp` + titik ribuan, tanpa desimal dan tanpa spasi
 * (Rp350.000). Negatif (reversal/refund): minus di depan (-Rp350.000).
 * Tanggal Indonesia: 15 Nov 2026; tanggal+jam: 15 Nov 2026, 14:30 (WIB).
 *
 * Memakai ulang formatRupiah dari utils/pricing hanya untuk logika
 * pengelompokan ribuan tidak mungkin tanpa spasi — fungsi di sini
 * mengikuti ejaan desain secara harfiah, jadi ditulis sendiri.
 */

const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const BULAN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/** "Rp350.000" — tanpa spasi, tanpa desimal; negatif jadi "-Rp350.000". */
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "Rp0";
  }
  const abs = Math.round(Math.abs(amount))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return amount < 0 ? `-Rp${abs}` : `Rp${abs}`;
}

/** "1.868.000" — angka polos dengan titik ribuan (untuk jumlah non-uang). */
export function formatAngka(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "0";
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Mengurai nilai tanggal apa pun dari server menjadi Date, atau null.
 * Seed lama memakai format campur ("Desember 2025", "2026-01-10",
 * ISO UTC dari statusHistory) — Date.parse gagal untuk sebagian, jadi
 * yang tidak terurai dikembalikan apa adanya oleh pemanggil.
 */
export function parseTanggal(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d;
    // Format "Desember 2025" / "10 Desember 2025" dari seed lama.
    const m = value.match(/(\d{1,2})?\s*(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s*(\d{4})/i);
    if (m) {
      const month = BULAN_PANJANG.findIndex((b) =>
        b.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3)),
      );
      if (month >= 0) {
        return new Date(Number(m[3]), month, m[1] ? Number(m[1]) : 1);
      }
    }
    return null;
  }
  return null;
}

/** Bagian tanggal dalam WIB: dipakai semua formatter di bawah. */
function bagianWib(d: Date): { tgl: number; bln: number; thn: number; jam: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    tgl: Number(get("day")),
    bln: Number(get("month")),
    thn: Number(get("year")),
    jam: `${get("hour")}:${get("minute")}`,
  };
}

/**
 * Tanggal WIB "YYYY-MM-DD" untuk sebuah nilai tanggal — dipakai filter
 * tanggal (bandingkan dengan rentang DateRangePicker yang juga WIB).
 * JANGAN pakai `d.toISOString().slice(0, 10)`: itu tanggal UTC, dan
 * 00:00–06:59 WIB masih hari sebelumnya di UTC (geser 1 hari).
 */
export function wibYmd(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** "15 Nov 2026". Nilai tak terurai dikembalikan apa adanya (string). */
export function formatTanggal(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return typeof value === "string" ? value : "—";
  const w = bagianWib(d);
  return `${w.tgl} ${BULAN_SINGKAT[w.bln - 1]} ${w.thn}`;
}

/** "15 Nov 2026, 14:30" (WIB). */
export function formatTanggalJam(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return typeof value === "string" ? value : "—";
  const w = bagianWib(d);
  return `${w.tgl} ${BULAN_SINGKAT[w.bln - 1]} ${w.thn}, ${w.jam}`;
}

/** "14:30" (WIB, 24 jam). */
export function formatJam(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return "—";
  return bagianWib(d).jam;
}

/** "diperbarui 14:30" — subteks kecil di bawah angka yang berubah-ubah. */
export function formatDiperbarui(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return "";
  return `diperbarui ${bagianWib(d).jam}`;
}

/** Nama hari Indonesia untuk sebuah tanggal ("Senin", dst.). */
export function namaHari(value: unknown): string {
  const d = parseTanggal(value);
  if (!d) return "";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
  }).format(d);
}
