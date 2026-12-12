/** Kalimat template yang diucapkan driver/kurir begitu panggilan simulasi
 * tersambung (speech synthesis bawaan peramban, tanpa file audio).
 * Baris driver dari pemilik; baris kurir titipan pemilik. */

/** Transportasi (ride/car): orang yang diantar. */
export const DRIVER_CALL_LINE = "Oke kak, saya menuju ke lokasi.";

/** Antar barang/makanan (food/send/market): paket yang diantar. */
export const COURIER_CALL_LINE =
  "Oke kak, pesanannya sudah saya ambil, saya antar ke lokasi sekarang.";

/** Pilih kalimat menurut tipe pesanan; tipe tak dikenal -> baris driver. */
export function callLineForOrderType(type?: string): string {
  if (type === "food" || type === "send" || type === "market")
    return COURIER_CALL_LINE;
  return DRIVER_CALL_LINE;
}

/** Jenis suara untuk kalimat template. */
export type DriverVoiceGender = "male" | "female";

/** Nama depan perempuan yang dipakai untuk menebak gender dari nama driver.
 * PENANDA SEMENTARA (8 Des 2026): tidak ada kolom gender di seed maupun
 * API — satu-satunya driver perempuan saat ini adalah Siti Rahmawati,
 * jadi nama depan "Siti" dipakai sebagai penanda. Ganti fungsi ini dengan
 * pembacaan kolom gender begitu kolom itu ada; jangan tambah nama lain di
 * sini tanpa konfirmasi pemilik. */
const FEMALE_FIRST_NAMES = ["siti"];

/** Tebak apakah nama driver ini perempuan dari nama depannya saja.
 * Pencocokan tidak peka huruf besar/kecil dan spasi di ujung; nama kosong
 * atau tak dikenal dianggap laki-laki (mayoritas armada). */
export function isFemaleDriverName(name: string): boolean {
  const first = (name || "").trim().toLowerCase().split(/\s+/)[0] || "";
  return FEMALE_FIRST_NAMES.includes(first);
}

/** Gender suara untuk seorang driver berdasarkan namanya. */
export function driverVoiceGender(name: string): DriverVoiceGender {
  return isFemaleDriverName(name) ? "female" : "male";
}

/** Petunjuk gender di nama suara speechSynthesis (tidak peka huruf).
 * Mencakup kata umum (id/en) dan nama suara neural Microsoft untuk
 * Bahasa Indonesia: Andika + Gadis (perempuan), Ardi (laki-laki). */
const FEMALE_VOICE_HINTS = [
  "female",
  "woman",
  "women",
  "perempuan",
  "wanita",
  "cewek",
  "andika",
  "gadis",
];
const MALE_VOICE_HINTS = [
  "male",
  "man",
  "men",
  "pria",
  "laki",
  "cowok",
  "ardi",
];

/** Pilih suara Indonesia yang paling cocok dengan gender yang diminta.
 * Bila ada suara Indonesia yang namanya mengisyaratkan gender tersebut,
 * pakai itu; bila tidak ada, pakai suara Indonesia pertama (apa adanya) —
 * yang penting tetap berbahasa Indonesia. Mengembalikan null bila tidak
 * ada satu pun suara Indonesia di perangkat. */
export function pickIndonesianVoice<T extends { lang?: string; name?: string }>(
  voices: T[],
  gender: DriverVoiceGender,
): T | null {
  const idVoices = (voices || []).filter((v) =>
    (v.lang || "").toLowerCase().startsWith("id"),
  );
  if (idVoices.length === 0) return null;
  const hints = gender === "female" ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS;
  const gendered = idVoices.find((v) =>
    hints.some((h) => (v.name || "").toLowerCase().includes(h)),
  );
  return gendered ?? idVoices[0];
}

/** Kecepatan bicara untuk kalimat template — sedikit di bawah normal agar
 * terdengar lembut, mengikuti contoh suara yang dipilih pemilik. */
const SOFT_RATE = 0.95;
/** Nada suara menurut gender (contoh yang dipilih pemilik 8 Des 2026:
 * laki-laki rendah dan tenang, perempuan hangat). */
const GENDER_PITCH: Record<DriverVoiceGender, number> = {
  male: 0.85,
  female: 1.1,
};

/** Ucapkan satu kalimat template sekali via window.speechSynthesis.
 * Bahasa Indonesia saja (perintah pemilik 8 Des 2026): hanya bicara bila
 * ada suara berbahasa Indonesia (lang id-ID) di perangkat; bila tidak ada,
 * kalimat tidak diucapkan sama sekali — jangan bicara dengan suara
 * asing/default. Suara dipilih sesuai gender driver bila perangkat
 * menyediakan suara Indonesia bergender; bila perangkat hanya punya satu
 * suara Indonesia, suara itu dipakai dengan nada disesuaikan (0.85 untuk
 * laki-laki, 1.1 untuk perempuan) dan kecepatan 0.95 agar tetap lembut.
 * Contoh suara yang dipilih pemilik adalah referensi TTS eksternal dan
 * TIDAK bisa dipakai di peramban — yang dipakai selalu suara bawaan
 * perangkat. Suara sering dimuat asinkron (Chrome) — ditunggu lewat
 * event voiceschanged, dengan batas 1 detik. Mengembalikan fungsi stop
 * (speechSynthesis.cancel) untuk dipanggil saat panggilan berakhir /
 * komponen dilepas. Bila speechSynthesis tidak ada, diam-diam tidak
 * melakukan apa-apa — layar panggilan tetap jalan. */
export function speakTemplateLine(
  line: string,
  gender: DriverVoiceGender = "male",
): () => void {
  const noop = () => {};
  if (typeof window === "undefined" || !("speechSynthesis" in window))
    return noop;
  const synth = window.speechSynthesis;
  try {
    const speakIfIndonesian = (): boolean => {
      const voice = pickIndonesianVoice(synth.getVoices(), gender);
      if (!voice) return false;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(line);
      utterance.lang = "id-ID";
      utterance.rate = SOFT_RATE;
      utterance.pitch = GENDER_PITCH[gender];
      utterance.voice = voice;
      synth.speak(utterance);
      return true;
    };
    if (synth.getVoices().length > 0) {
      speakIfIndonesian();
    } else {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        synth.removeEventListener("voiceschanged", finish);
        speakIfIndonesian();
      };
      synth.addEventListener("voiceschanged", finish);
      window.setTimeout(finish, 1000);
    }
    return () => {
      try {
        synth.cancel();
      } catch {
        /* abaikan */
      }
    };
  } catch {
    return noop;
  }
}
