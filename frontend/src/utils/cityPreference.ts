/** Preferensi kota header — disimpan LANGSUNG di localStorage, bukan
 * lewat useSaved/server, supaya pilihan TAMU pun bertahan setelah reload.
 *
 * useSaved menyimpan ke state.data di memori (utils/server.ts) yang
 * hanya tahan lewat flush() POST ke server; flush() tamu sengaja kembali
 * tanpa POST (guard banner 8 Des 2026), jadi kota tamu hilang tiap
 * reload. Kunci localStorage sengaja sama dengan kunci useSaved lama
 * ("zeta-selected-city-v1") supaya tidak ada dua sumber kebenaran.
 *
 * MIGRASI KUNCI 8 Des 2026 (patch v3): kunci dinaikkan ke v2 karena
 * kunci v1 TERCEMAR — patch kota v1 (live 18:48–19:03, 8 Des 2026)
 * menulis nilai default "Menteng, Jakarta Pusat" ke localStorage
 * lewat useEffect yang jalan saat mount, jadi setiap pemuatan halaman
 * di jendela itu menyimpan default sebagai "pilihan". Kode v2 tidak
 * bisa membedakan nilai default hasil tulis-otomatis itu dari pilihan
 * pengguna yang sesungguhnya, sehingga katalog tetap ter-filter
 * "Jakarta Pusat" padahal pengguna belum pernah memilih. Kunci v2
 * dimulai bersih: browser yang memegang nilai v1 lama akan
 * diperlakukan sebagai "belum memilih" (katalog default "Semua"). */
export const CITY_STORAGE_KEY = "zeta-selected-city-v2";
export const DEFAULT_CITY = "Menteng, Jakarta Pusat";

export function readSelectedCity(): string {
  return readSavedCity() ?? DEFAULT_CITY;
}

/** Preferensi kota yang TERSIMPAN, atau null bila pengguna belum pernah
 * memilih. Dipakai App untuk membedakan "belum memilih" (katalog
 * default "Semua") dari "sudah memilih" (katalog ikut pilihan). */
export function readSavedCity(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const stored = window.localStorage.getItem(CITY_STORAGE_KEY);
    return stored ? stored : null;
  } catch {
    return null;
  }
}

export function writeSelectedCity(city: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(CITY_STORAGE_KEY, city);
  } catch {
    // localStorage tidak tersedia (mis. mode privat ketat) — kota tetap
    // jalan di sesi ini, hanya tidak bertahan setelah reload.
  }
}
