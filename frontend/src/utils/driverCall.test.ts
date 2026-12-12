import test from "node:test";
import assert from "node:assert/strict";
import {
  COURIER_CALL_LINE,
  DRIVER_CALL_LINE,
  callLineForOrderType,
  driverVoiceGender,
  isFemaleDriverName,
  pickIndonesianVoice,
  speakTemplateLine,
} from "./driverCall.ts";

test("kalimat template persis seperti yang dipesan pemilik", () => {
  assert.equal(DRIVER_CALL_LINE, "Oke kak, saya menuju ke lokasi.");
  assert.equal(
    COURIER_CALL_LINE,
    "Oke kak, pesanannya sudah saya ambil, saya antar ke lokasi sekarang.",
  );
});

test("pemilihan kalimat menurut tipe pesanan", () => {
  assert.equal(callLineForOrderType("ride"), DRIVER_CALL_LINE);
  assert.equal(callLineForOrderType("car"), DRIVER_CALL_LINE);
  assert.equal(callLineForOrderType("food"), COURIER_CALL_LINE);
  assert.equal(callLineForOrderType("send"), COURIER_CALL_LINE);
  assert.equal(callLineForOrderType("market"), COURIER_CALL_LINE);
  assert.equal(callLineForOrderType(undefined), DRIVER_CALL_LINE);
  assert.equal(callLineForOrderType("tipe-aneh"), DRIVER_CALL_LINE);
});

test("gender driver ditebak dari nama depan (Siti = perempuan)", () => {
  assert.equal(isFemaleDriverName("Siti Rahmawati"), true);
  assert.equal(isFemaleDriverName("  siti rahmawati  "), true);
  assert.equal(isFemaleDriverName("SITI Rahmawati"), true);
  assert.equal(isFemaleDriverName("Agus Setiawan"), false);
  assert.equal(isFemaleDriverName("Rahmat Hidayat"), false);
  assert.equal(isFemaleDriverName("Budi Santoso"), false);
  assert.equal(isFemaleDriverName("Hendra Wijaya"), false);
  assert.equal(isFemaleDriverName(""), false);
  assert.equal(driverVoiceGender("Siti Rahmawati"), "female");
  assert.equal(driverVoiceGender("Agus Setiawan"), "male");
  assert.equal(driverVoiceGender(""), "male");
});

test("pilih suara Indonesia sesuai gender bila ada yang bernama cocok", () => {
  const idMale = { lang: "id-ID", name: "Microsoft Ardi Online - Indonesian" };
  const idFemale = {
    lang: "id-ID",
    name: "Microsoft Andika Online - Indonesian",
  };
  const idPlain = { lang: "id-ID", name: "Google Bahasa Indonesia" };
  const enVoice = { lang: "en-US", name: "Google US English" };
  assert.equal(
    pickIndonesianVoice([idPlain, idFemale, idMale], "male"),
    idMale,
  );
  assert.equal(
    pickIndonesianVoice([idPlain, idMale, idFemale], "female"),
    idFemale,
  );
  // Petunjuk umum di nama suara juga dikenali.
  const idWoman = { lang: "id-ID", name: "Indonesian Female Voice" };
  assert.equal(pickIndonesianVoice([idPlain, idWoman], "female"), idWoman);
  const idMan = { lang: "id-ID", name: "Indonesian Male Voice" };
  assert.equal(pickIndonesianVoice([idPlain, idMan], "male"), idMan);
});

test("tanpa suara bergender -> suara Indonesia pertama dipakai apa adanya", () => {
  const idPlain = { lang: "id-ID", name: "Google Bahasa Indonesia" };
  const enVoice = { lang: "en-US", name: "Google US English" };
  assert.equal(
    pickIndonesianVoice([enVoice, idPlain], "female"),
    idPlain,
  );
  assert.equal(pickIndonesianVoice([idPlain], "male"), idPlain);
});

test("tanpa suara Indonesia -> tidak ada suara yang dipilih", () => {
  assert.equal(
    pickIndonesianVoice([{ lang: "en-US", name: "Google US English" }], "male"),
    null,
  );
  assert.equal(pickIndonesianVoice([], "female"), null);
});

function installSpeechMocks(voices: { lang: string; name: string }[]) {
  const spoken: Record<string, unknown>[] = [];
  let cancelled = 0;
  const synth = {
    getVoices: () => voices,
    speak: (u: Record<string, unknown>) => void spoken.push(u),
    cancel: () => void cancelled++,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as Record<string, unknown>).window = globalThis;
  (globalThis as Record<string, unknown>).speechSynthesis = synth;
  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance =
    class {
      text: string;
      lang = "";
      rate = 1;
      pitch = 1;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
    };
  return {
    spoken,
    cancelled: () => cancelled,
  };
}

test("speak memakai suara Indonesia bila ada, lang id-ID, rate 0.95, pitch laki-laki 0.85", () => {
  const idVoice = { lang: "id-ID", name: "Google Bahasa Indonesia" };
  const enVoice = { lang: "en-US", name: "Google US English" };
  const { spoken, cancelled } = installSpeechMocks([enVoice, idVoice]);
  const stop = speakTemplateLine(DRIVER_CALL_LINE, "male");
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, DRIVER_CALL_LINE);
  assert.equal(spoken[0].lang, "id-ID");
  assert.equal(spoken[0].rate, 0.95);
  assert.equal(spoken[0].pitch, 0.85);
  assert.equal(spoken[0].voice, idVoice);
  stop();
  assert.equal(cancelled(), 2); // sekali sebelum bicara, sekali saat stop
});

test("speak perempuan: pilih suara Indonesia perempuan, pitch 1.1", () => {
  const idMale = { lang: "id-ID", name: "Microsoft Ardi Online - Indonesian" };
  const idFemale = {
    lang: "id-ID",
    name: "Microsoft Andika Online - Indonesian",
  };
  const { spoken } = installSpeechMocks([idMale, idFemale]);
  const stop = speakTemplateLine(COURIER_CALL_LINE, "female");
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].text, COURIER_CALL_LINE);
  assert.equal(spoken[0].voice, idFemale);
  assert.equal(spoken[0].rate, 0.95);
  assert.equal(spoken[0].pitch, 1.1);
  stop();
});

test("satu-satunya suara Indonesia dipakai apa adanya dengan nada sesuai gender", () => {
  const idVoice = { lang: "id-ID", name: "Google Bahasa Indonesia" };
  const { spoken } = installSpeechMocks([idVoice]);
  speakTemplateLine(DRIVER_CALL_LINE, "female");
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].voice, idVoice);
  assert.equal(spoken[0].pitch, 1.1);
});

test("tanpa suara Indonesia -> kalimat TIDAK diucapkan sama sekali", () => {
  const { spoken } = installSpeechMocks([
    { lang: "en-US", name: "Google US English" },
  ]);
  const stop = speakTemplateLine(COURIER_CALL_LINE, "female");
  assert.equal(spoken.length, 0);
  stop(); // tidak melempar
});

test("tanpa speechSynthesis -> diam-diam tidak melakukan apa-apa", () => {
  (globalThis as Record<string, unknown>).window = globalThis;
  delete (globalThis as Record<string, unknown>).speechSynthesis;
  const stop = speakTemplateLine(DRIVER_CALL_LINE);
  assert.equal(typeof stop, "function");
  stop(); // tidak melempar
});
