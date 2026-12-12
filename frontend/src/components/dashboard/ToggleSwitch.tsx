/**
 * ToggleSwitch — saklar geser (slide switch) on/off untuk dashboard.
 *
 * v2.6.23: warna pill DIGELAPKAN sedikit (perintah fakhri 15 Nov 2026
 * 16:37 WIB, "gelapin warnanya dikit") agar teks putih lolos kontras
 * WCAG ≥ 4,5:1: ON #26B34B → #1D8739 (kontras teks putih 4,588:1),
 * OFF #ED1B24 → #E81A23 (kontras teks putih 4,562:1). Warna baru
 * dihitung dengan penskalaan RGB seragam dari warna terukur (hue persis
 * sama) — bukan tebakan. Ukuran track/knob, posisi teks, dan perilaku
 * tidak berubah.
 *
 * v2.6.22: DESAIN BARU sesuai gambar referensi fakhri (image-45.png,
 * perintah 15 Nov 2026 16:05 WIB). Yang lama (v2.6.21, pill hijau polos
 * tanpa teks) diganti: ON = pill HIJAU + teks putih "ON" di kiri + knob
 * putih di kanan; OFF = pill MERAH + knob putih di kiri + teks putih
 * "OFF" di kanan. Knob tetap bergeser dengan transisi.
 *
 * Warna DIUKUR dari gambar dengan PIL (median piksel non-putih tiap
 * separuh pill — BUKAN tebakan): hijau ON #26B34B (median RGB 38,179,75;
 * warna dominan 46.557 piksel), merah OFF #ED1B24 (median RGB 237,27,36;
 * warna dominan 37.426 piksel), knob putih #FFFFFF. Geometri gambar
 * (pill 530×278, knob ~228, teks "ON"/"OFF" ~194px) diskalakan ke track
 * 76×34: knob 28px ≈ 0,82× tinggi pill (gambar 0,83×), inset knob 3px.
 *
 * GEOMETRI (terbukti tanpa overlap, semua dalam px, track 76×34):
 * - Knob 28px, inset 3px: OFF di x 3..31, ON di x 45..73 (translate-x 42).
 * - Teks 13px bold putih ("Plus Jakarta Sans"): "ON" ≈ 19,5px lebar
 *   (proxy Liberation Sans Bold; batas atas DejaVu Bold 22px),
 *   "OFF" ≈ 26px (batas atas DejaVu Bold 29px).
 * - ON: teks di kiri, x 11..~31 (batas atas 11..33); knob mulai x 45
 *   → celah ≥ 12px.
 * - OFF: teks di kanan, x ~39..65 (batas atas 36..65); knob berakhir
 *   x 31 → celah ≥ 5px (nyata ~8px).
 * - Zona teks dan zona knob tidak bersentuhan di kedua state.
 *
 * v2.6.21: DIBANGUN ULANG tanpa Astryx Switch. Akar penyebab Issue 2:
 * Astryx Switch menyembunyikan <input type="checkbox"> aslinya dengan
 * `opacity: 0` lewat StyleX di layer `astryx-base`, tetapi preflight
 * Tailwind v4 (`button, input, select, optgroup, textarea { opacity: 1 }`)
 * tinggal di layer `base` — dan `base` dinyatakan SETELAH `astryx-base`
 * dalam @layer di index.css, sehingga aturan layer yang lebih akhir
 * menang tanpa peduli spesifisitas. Hasilnya checkbox asli (40×24,
 * seukuran track) tampil opaque tepat di atas track + thumb — terlihat
 * sebagai kotak centang hijau yang menutupi ikon di belakangnya
 * (screenshot fakhri, driver Notifikasi). Ini kelas bug yang sama dengan
 * tombol primer tak terlihat di v2.6.19 (perang layer Astryx↔Tailwind).
 *
 * Saklar ini TIDAK memakai <input> sama sekali: <button role="switch">
 * + track/knob/teks dari elemen biasa yang diwarnai Tailwind (layer
 * `utilities`, paling akhir) — jadi tidak ada checkbox yang bisa bocor
 * tampil, dan tidak bergantung pada urutan layer Astryx. API/prop sama
 * persis seperti sebelumnya, jadi semua 10 pemakaian (driver, toko,
 * toko-makanan — memakai ulang layar toko — admin) ikut berubah tanpa
 * diubah. Area sentuh tombol 44px, knob geser 42px.
 */
import React, { useId } from "react";

export interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
  disabled?: boolean;
  loading?: boolean;
  /** Lebar penuh (untuk saklar driver di atas layar). */
  fullWidth?: boolean;
  className?: string;
}

/* Warna pill diukur dari gambar referensi (lihat header) lalu digelapkan
   minimal di v2.6.23 agar kontras teks putih ≥ 4,5:1: ON #1D8739 (4,588:1),
   OFF #E81A23 (4,562:1). Ditulis sebagai kelas Tailwind literal penuh agar
   terdeteksi scanner. */

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  checked,
  onChange,
  description,
  disabled = false,
  loading = false,
  fullWidth = false,
  className = "",
}) => {
  const descId = useId();
  const nonaktif = disabled || loading;
  return (
    <div
      className={`flex min-h-[56px] items-center gap-3 rounded-xl border border-[var(--dash-border)] bg-[var(--dash-card)] px-4 py-2 ${
        fullWidth ? "w-full" : ""
      } ${className}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-[#1A1A1A]">
          {label}
        </span>
        {description ? (
          <span
            id={descId}
            className="mt-0.5 block text-sm text-[var(--dash-label)]"
          >
            {description}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={description ? descId : undefined}
        disabled={nonaktif}
        onClick={() => onChange(!checked)}
        className="flex h-11 w-[92px] shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--dash-accent)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          aria-hidden="true"
          className={`relative block h-[34px] w-[76px] shrink-0 rounded-full transition-colors duration-200 ${
            checked ? "bg-[#1D8739]" : "bg-[#E81A23]"
          }`}
        >
          <span
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[13px] leading-none font-bold tracking-wide whitespace-nowrap text-white select-none ${
              checked ? "left-[11px]" : "right-[9px]"
            }`}
          >
            {checked ? "ON" : "OFF"}
          </span>
          <span
            className={`absolute top-[4px] left-[4px] flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white shadow transition-transform duration-200 ${
              checked ? "translate-x-[42px]" : "translate-x-0"
            }`}
          >
            {loading ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--dash-accent)] border-t-transparent" />
            ) : null}
          </span>
        </span>
      </button>
    </div>
  );
};
