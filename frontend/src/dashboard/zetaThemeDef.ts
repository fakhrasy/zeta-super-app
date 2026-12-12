/**
 * Definisi tema Astryx "Zeta Hijau" (v2.6.20, dulu "Kosku" v2.6.19) — MURNI
 * (tanpa import CSS) supaya bisa dipakai skrip build node
 * (scripts/build-astryx-theme.mjs) untuk menghasilkan file CSS tema
 * yang sudah jadi (built).
 *
 * `__built: true` = tema ini memakai CSS hasil build (zeta-theme-built.css),
 * BUKAN injeksi <style> runtime — Theme Astryx melewati writeThemeStyles
 * bila flag ini ada (lihat @astryxdesign/core/dist/theme/Theme.js).
 * Tanpa flag ini Astryx menyuntik 2x <style> tanpa nonce saat mount dan
 * CSP (style-src-elem + nonce) menolaknya -> console error (FIX2 BUG-5).
 * Bila token di sini berubah, jalankan ulang `npm run build` (skrip build
 * menghasilkan ulang zeta-theme-built.css).
 *
 * Nama tema "zeta-hijau" harus sama dengan pemilih @scope di
 * zeta-theme-built.css — keduanya dihasilkan dari definisi ini, jadi
 * jangan ganti nama di satu tempat saja.
 */
import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

export const zetaTheme = defineTheme({
  name: "zeta-hijau",
  extends: neutralTheme,
  tokens: {
    "--color-accent": "#0E6B4F",
    "--color-on-accent": "#ffffff",
    "--color-background-body": "#FAF6EF",
    "--color-background-card": "#ffffff",
    "--color-background-surface": "#ffffff",
    "--color-border": "#E5E7EB",
    "--color-success": "#16A34A",
    "--color-error": "#DC2626",
    "--color-info": "#0E6B4F",
    "--radius-container": "12px",
    "--font-family-body":
      '"Plus Jakarta Sans", system-ui, sans-serif',
    "--font-family-heading":
      '"Plus Jakarta Sans", system-ui, sans-serif',
  },
});

// Flag hasil build (dideklarasi di tipe DefinedTheme sebagai `__built?: true`;
// defineTheme() TIDAK menyalinnya dari input — persis seperti artefak yang
// dihasilkan `npx @astryxdesign/cli theme build`). Tanpa flag ini Theme
// menyuntik <style> runtime (lihat komentar file di atas).
(zetaTheme as { __built?: true }).__built = true;
