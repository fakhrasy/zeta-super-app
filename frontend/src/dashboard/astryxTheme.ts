/**
 * Tema Astryx "Zeta Hijau" untuk dashboard (v2.6.20, dulu "Kosku") —
 * dipakai HANYA di dalam DashboardApp (chunk dashboard, tidak pernah
 * dimuat aplikasi user).
 *
 * Astryx (Meta, MIT, Beta) adalah toolkit komponen React baru yang
 * dipakai fakhri untuk UI React baru; Hallmark tetap lapisan rasa.
 *
 * CSS Astryx (reset + komponen) + CSS tema hasil build (zeta-theme-built.css,
 * lihat zetaThemeDef.ts) diimpor di sini supaya hanya masuk bundle
 * dashboard — aplikasi user di / tidak pernah memuatnya. Tema hasil build
 * dimuat sebagai <link> stylesheet (style-src-elem 'self'), bukan
 * <style> runtime — lihat FIX2 BUG-5.
 */
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "./zeta-theme-built.css";
import "./astryx-layer-rules.css";

export { zetaTheme } from "./zetaThemeDef";
